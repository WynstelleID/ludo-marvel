import { create } from 'zustand';
import { audioManager } from '../audio/AudioManager';
import { TIMINGS } from '../config/constants';
import { FACTIONS, type FactionId } from '../config/factions';
import { createMatch } from '../game/engine/createMatch';
import { computeValidMoves, findToken, getActiveSeat } from '../game/engine/moves';
import { reduce } from '../game/engine/reduce';
import { cryptoRng } from '../game/engine/rng';
import {
  getActivePlayer,
  getPendingSkillDefinition,
  getSkillAvailability,
  getSkillTargetSeatIds,
  getSkillTargetTokenIds,
  getTokenStatus,
} from '../game/engine/selectors';
import type { MatchParticipant, ParticipantSlot } from '../game/setup/participants';
import type {
  ActiveSkillType,
  GameAction,
  GameEvent,
  GameState,
  PlayerState,
  RollModification,
  Seat,
  TokenVictim,
} from '../game/engine/types';
import { getPendingDiceActorSeat } from '../game/engine/types';
import {
  expandEvents,
  type ActiveStep,
  type PresentationStep,
  type StatusStep,
} from '../game/presentation/timeline';

export type NotificationTone = 'info' | 'success' | 'danger' | 'skill';
export type ToastTone = 'info' | 'error' | 'success';
export type CutscenePhase = 'cast' | 'impact' | 'restore';

export interface GameNotification {
  id: string;
  text: string;
  tone: NotificationTone;
  factionId?: FactionId;
}

export interface GameToast {
  id: string;
  text: string;
  tone: ToastTone;
}

export interface TokenMotion {
  kind: 'move' | 'return';
  fromProgress: number;
  toProgress: number;
  path: number[];
  startedAt: number;
  delay: number;
  duration: number;
}

export interface TokenVisualOverride {
  progress: number;
  motion: TokenMotion | null;
}

export interface CutsceneState {
  id: string;
  seat: Seat;
  factionId: FactionId;
  skillId: string;
  name: string;
  targetTokenIds?: string[];
  targetSeats?: Seat[];
  phase: CutscenePhase;
  startedAt: number;
  phaseStartedAt: number;
  /** Planned impact length in ms (sum of the timeline steps after the cast). */
  impactMs?: number;
}

export interface SkillSelections {
  tokenIds: string[];
  seats: Seat[];
}

interface GameStore {
  displayedState: GameState | null;
  pendingState: GameState | null;
  activeFactions: FactionId[];
  activeRoster: MatchParticipant[];
  activeStep: ActiveStep | null;
  overrides: Record<string, TokenVisualOverride>;
  locked: boolean;
  selectedTokenId: string | null;
  tokenChooserIds: string[] | null;
  skillSelections: SkillSelections;
  cutscene: CutsceneState | null;
  notifications: GameNotification[];
  toast: GameToast | null;
  showResults: boolean;
  initMatch: (factions: FactionId[], participants?: readonly ParticipantSlot[]) => void;
  clearMatch: () => void;
  restartMatch: () => void;
  rollDice: (automated?: boolean) => void;
  rollPendingDice: (automated?: boolean) => void;
  selectToken: (tokenId: string | null) => void;
  openTokenChooser: (tokenIds: string[]) => void;
  closeTokenChooser: () => void;
  beginSkill: (skillType: ActiveSkillType, automated?: boolean) => void;
  toggleSkillTokenTarget: (tokenId: string, automated?: boolean) => void;
  toggleSkillSeatTarget: (seat: Seat, automated?: boolean) => void;
  confirmSkill: (automated?: boolean) => void;
  cancelSkill: (automated?: boolean) => void;
  moveToken: (tokenId: string, automated?: boolean) => void;
  moveSelectedToken: () => void;
  pushToast: (text: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
}

interface TimelineRuntime {
  steps: PresentationStep[];
  index: number;
  stepStartedAt: number;
  pendingState: GameState;
}

let runtime: TimelineRuntime | null = null;
let rafId: number | null = null;
let timelinePaused = false;
let pausedAt = 0;
let batchCounter = 0;
let toastCounter = 0;
let notificationCounter = 0;
let toastTimer: number | null = null;

const EMPTY_SKILL_SELECTIONS: SkillSelections = { tokenIds: [], seats: [] };

function getActivePlayerFromState(state: GameState | null): PlayerState | null {
  if (!state || state.phase === 'gameOver') return null;
  const seat = getActiveSeat(state);
  return state.players[seat] ?? null;
}

function isComputerActive(state: GameState | null): boolean {
  return getActivePlayerFromState(state)?.participantType === 'computer';
}

function scheduleToastClear(id: string): void {
  if (typeof window === 'undefined') return;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    const current = useGameStore.getState().toast;
    if (current?.id === id) useGameStore.setState({ toast: null });
    toastTimer = null;
  }, TIMINGS.toastDuration);
}

function makeNotification(
  text: string,
  tone: NotificationTone,
  factionId?: FactionId,
): GameNotification {
  notificationCounter += 1;
  const id = `notif-${notificationCounter}`;
  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      useGameStore.setState((state) => ({
        notifications: state.notifications.filter((item) => item.id !== id),
      }));
    }, TIMINGS.notificationDuration);
  }
  return { id, text, tone, factionId };
}

function prependNotifications(
  state: GameStore,
  newItems: GameNotification[],
): GameNotification[] {
  if (newItems.length === 0) return state.notifications;
  return [...state.notifications, ...newItems].slice(-TIMINGS.maxNotifications);
}

function describeVictims(state: GameState, victims: TokenVictim[]): string {
  const counts = new Map<FactionId, number>();
  for (const victim of victims) {
    const factionId = state.players[victim.seat]?.factionId;
    if (!factionId) continue;
    counts.set(factionId, (counts.get(factionId) ?? 0) + 1);
  }
  const parts: string[] = [];
  for (const [factionId, count] of counts) {
    const name = FACTIONS[factionId].name;
    parts.push(count === 1 ? `${name}'s token` : `${count} ${name} tokens`);
  }
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} & ${parts[parts.length - 1]}`;
}

function describeTokenLabels(state: GameState, tokenIds: string[] | undefined): string {
  if (!tokenIds || tokenIds.length === 0) return '';
  const parts: string[] = [];
  for (const tokenId of tokenIds) {
    const token = findToken(state, tokenId);
    if (!token) continue;
    const owner = state.players[token.seat];
    if (!owner) continue;
    parts.push(`${FACTIONS[owner.factionId].name} Token ${token.index + 1}`);
  }
  return parts.join(', ');
}

function factionOfSeat(state: GameState, seat: Seat | undefined): FactionId | null {
  if (seat === undefined) return null;
  return state.players[seat]?.factionId ?? null;
}

function describeModification(state: GameState, modification: RollModification): string {
  const token = findToken(state, modification.tokenId);
  const owner = token ? state.players[token.seat] : null;
  const tokenLabel =
    token && owner
      ? `${FACTIONS[owner.factionId].name} Token ${token.index + 1}`
      : 'a token';
  if (modification.type === 'luckHex') {
    return `Luck Hex on ${tokenLabel}: additional D6 rolled ${modification.value} — movement uses the lower result.`;
  }
  return `Flight of Mjolnir on ${tokenLabel}: D3 rolled ${modification.value} — added to its next move.`;
}

function statusMessage(step: StatusStep, state: GameState): string {
  const sourceFaction = factionOfSeat(state, step.sourceSeat ?? step.targetSeat);
  const sourceName = sourceFaction ? FACTIONS[sourceFaction].name : 'A hero';
  const targetFaction = factionOfSeat(state, step.targetSeat);
  const targetPlayerName = targetFaction ? FACTIONS[targetFaction].name : 'the rival';
  const token = step.targetTokenId ? findToken(state, step.targetTokenId) : null;
  const tokenOwner = token ? state.players[token.seat] : null;
  const tokenLabel =
    token && tokenOwner
      ? `${FACTIONS[tokenOwner.factionId].name} Token ${token.index + 1}`
      : targetPlayerName;

  switch (step.effectType) {
    case 'd4NextRoll':
      return `${sourceName}'s Mind Hex curses ${targetPlayerName} — next roll uses D4!`;
    case 'hiddenDiceResult':
      return `${sourceName}'s Solar Blast blinds ${targetPlayerName} — next roll is hidden!`;
    case 'luckHex':
      return `${sourceName}'s Luck Hex curses ${tokenLabel} — next move uses the smaller of two D6 rolls.`;
    case 'twistingHex':
      return `${sourceName}'s Twisting Hex twists ${tokenLabel} — next move goes backward!`;
    case 'mjolnirFlight':
      return `${sourceName}'s Flight of Mjolnir empowers ${tokenLabel} — next move adds D3!`;
    case 'skipNextTurn':
      return `${sourceName} commands ${targetPlayerName} to kneel — next turn skipped!`;
    case 'stunned':
      return `${tokenLabel} is stunned — its next move attempt consumes the roll.`;
    case 'sharedTileProtection':
      return `${tokenLabel} is protected on a shared tile.`;
    case 'stompShield':
      return `${tokenLabel} is shielded — it cannot be stomped until it moves.`;
    case 'chained':
      return `${tokenLabel} is bound by Ghostly Chains — its next move is 2 squares shorter.`;
    case 'disarmed':
      return `${tokenLabel} is caught in a Gale — its next move cannot capture.`;
  }
}

function buildStepPresentation(
  step: PresentationStep,
  now: number,
  displayedState: GameState,
  existingOverrides: Record<string, TokenVisualOverride>,
): {
  overrides: Record<string, TokenVisualOverride>;
  notifications: GameNotification[];
} {
  const overrides: Record<string, TokenVisualOverride> = { ...existingOverrides };
  const notifications: GameNotification[] = [];

  switch (step.kind) {
    case 'dice': {
      const faction = displayedState.players[step.seat]?.factionId ?? 'doom';
      const name = FACTIONS[faction].name;
      if (step.skillName) {
        notifications.push(
          makeNotification(
            `${name} rolls D4 for ${step.skillName}: ${step.value}!`,
            'skill',
            faction,
          ),
        );
      } else if (step.hidden) {
        notifications.push(
          makeNotification(`${name} rolls a hidden die!`, 'skill', faction),
        );
      } else if (step.bonusPending) {
        notifications.push(
          makeNotification(
            `${name} rolls D6: ${step.baseValue}. There Is Only Doom! — roll the bonus D2!`,
            'success',
            faction,
          ),
        );
      } else {
        const baseText =
          step.bonus && step.dieType === 'd2'
            ? `${name} rolls bonus D2: ${step.bonus.value} — total ${step.baseValue} + ${step.bonus.value} = ${step.value}!`
            : step.bonus
              ? `${name} rolls D6 (${step.baseValue}) + D2 (${step.bonus.value}) = ${step.value}!`
              : `${name} rolls D${step.dieType.slice(1)}: ${step.value}.`;
        const tag = step.doomPassive
          ? ' There Is Only Doom!'
          : step.mindHexCurse
            ? ' Mind Hex!'
            : '';
        notifications.push(
          makeNotification(
            `${baseText}${tag}`,
            step.value === 6 || step.doomPassive || step.mindHexCurse
              ? 'success'
              : 'info',
            faction,
          ),
        );
        if (!step.hidden && step.modifications.length > 0) {
          for (const modification of step.modifications) {
            notifications.push(
              makeNotification(
                describeModification(displayedState, modification),
                'skill',
                faction,
              ),
            );
          }
        }
      }
      audioManager.playDice(step.duration);
      break;
    }
    case 'luckHexRolled': {
      const faction = displayedState.players[step.seat]?.factionId ?? 'doom';
      const name = FACTIONS[faction].name;
      const token = findToken(displayedState, step.tokenId);
      const owner = token ? displayedState.players[token.seat] : null;
      const tokenLabel =
        token && owner
          ? `${FACTIONS[owner.factionId].name} Token ${token.index + 1}`
          : 'the hexed token';
      notifications.push(
        makeNotification(
          `${name} rolls Luck Hex D6: ${step.additionalValue} (original ${step.originalValue}) — ${tokenLabel} moves ${step.movementValue}.`,
          'skill',
          faction,
        ),
      );
      audioManager.playDice(step.duration);
      break;
    }
    case 'mjolnirRolled': {
      const faction = displayedState.players[step.seat]?.factionId ?? 'thor';
      const name = FACTIONS[faction].name;
      const token = findToken(displayedState, step.tokenId);
      const owner = token ? displayedState.players[token.seat] : null;
      const tokenLabel =
        token && owner
          ? `${FACTIONS[owner.factionId].name} Token ${token.index + 1}`
          : 'the boosted token';
      notifications.push(
        makeNotification(
          `${name} rolls Flight of Mjolnir D3: ${step.value} — ${tokenLabel}'s next move gains +${step.value}.`,
          'skill',
          faction,
        ),
      );
      audioManager.playDice(step.duration);
      break;
    }
    case 'duelDie': {
      const faction = displayedState.players[step.seat]?.factionId ?? 'doom';
      const name = FACTIONS[faction].name;
      const roleLabel = step.role === 'defender' ? 'defense' : 'attack';
      notifications.push(
        makeNotification(
          `${name} rolls D6 for ${roleLabel}: ${step.value}!`,
          'skill',
          faction,
        ),
      );
      audioManager.playDice(step.duration);
      break;
    }
    case 'stunConsumed': {
      const faction = displayedState.players[step.seat]?.factionId ?? 'doom';
      const name = FACTIONS[faction].name;
      const token = findToken(displayedState, step.tokenId);
      const owner = token ? displayedState.players[token.seat] : null;
      const tokenLabel =
        token && owner
          ? `${FACTIONS[owner.factionId].name} Token ${token.index + 1}`
          : 'the stunned token';
      notifications.push(
        makeNotification(
          step.hidden
            ? `${name} attempts to move ${tokenLabel} — STUN consumes the hidden roll and the token stays put.`
            : `${name} rolls ${step.value} — ${tokenLabel} is stunned; the roll is consumed, STUN is removed and the token stays put.`,
          'skill',
          faction,
        ),
      );
      audioManager.playNoMoves();
      break;
    }
    case 'move': {
      overrides[step.tokenId] = {
        progress: step.toProgress,
        motion: {
          kind: 'move',
          fromProgress: step.fromProgress,
          toProgress: step.toProgress,
          path: step.path,
          startedAt: now,
          delay: 0,
          duration: step.duration,
        },
      };
      audioManager.playMove(step.path.length, step.exitsBase);
      break;
    }
    case 'capture': {
      for (const victim of step.victims) {
        overrides[victim.tokenId] = {
          progress: -1,
          motion: {
            kind: 'return',
            fromProgress: victim.fromProgress,
            toProgress: -1,
            path: [],
            startedAt: now,
            delay: TIMINGS.captureReturnDelay,
            duration: TIMINGS.captureReturn,
          },
        };
      }
      const faction = displayedState.players[step.seat]?.factionId ?? 'doom';
      const name = FACTIONS[faction].name;
      const captured = describeVictims(displayedState, step.victims);
      notifications.push(
        makeNotification(
          captured ? `${name} stomps ${captured}!` : `${name} stomps a token!`,
          'danger',
          faction,
        ),
      );
      audioManager.playCapture(faction);
      break;
    }
    case 'finish': {
      const faction = displayedState.players[step.seat]?.factionId ?? 'doom';
      notifications.push(
        makeNotification(
          `${FACTIONS[faction].name} brought a token home!`,
          'success',
          faction,
        ),
      );
      audioManager.playFinish(faction);
      break;
    }
    case 'skill': {
      notifications.push(
        makeNotification(
          `${FACTIONS[step.factionId].name} activates ${step.name}!`,
          'skill',
          step.factionId,
        ),
      );
      audioManager.playSkill(step.factionId);
      break;
    }
    case 'ultimateCast': {
      const targetLabels = describeTokenLabels(displayedState, step.targetTokenIds);
      const seatLabels = (step.targetSeats ?? [])
        .map((seat) => {
          const faction = factionOfSeat(displayedState, seat);
          return faction ? FACTIONS[faction].name : null;
        })
        .filter((label): label is string => Boolean(label))
        .join(', ');
      const targets = [targetLabels, seatLabels].filter(Boolean).join(', ');
      notifications.push(
        makeNotification(
          `${FACTIONS[step.factionId].name} unleashes ${step.name}!`,
          'skill',
          step.factionId,
        ),
      );
      if (targets) {
        notifications.push(
          makeNotification(`${step.name} targets ${targets}.`, 'skill', step.factionId),
        );
      }
      audioManager.playUltimate(step.factionId);
      break;
    }
    case 'ultimateEnd': {
      break;
    }
    case 'gauge': {
      const faction = displayedState.players[step.seat]?.factionId ?? 'doom';
      const name = FACTIONS[faction].name;
      if (step.delta > 0) {
        notifications.push(
          makeNotification(
            `${name} gains ${step.delta} Gauge ${step.delta === 1 ? 'bar' : 'bars'}!`,
            'success',
            faction,
          ),
        );
        audioManager.playGaugeGain(faction);
      } else {
        notifications.push(
          makeNotification(
            `${name} spends ${-step.delta} Gauge ${-step.delta === 1 ? 'bar' : 'bars'}.`,
            'skill',
            faction,
          ),
        );
        audioManager.playGaugeSpend(faction);
      }
      break;
    }
    case 'status': {
      const faction = factionOfSeat(displayedState, step.sourceSeat ?? step.targetSeat);
      notifications.push(
        makeNotification(
          statusMessage(step, displayedState),
          'skill',
          faction ?? undefined,
        ),
      );
      if (faction) audioManager.playSkillReady(faction);
      break;
    }
    case 'passiveDefense': {
      const defenderFaction =
        displayedState.players[step.defenderSeat]?.factionId ?? 'sentry';
      const attackerFaction =
        displayedState.players[step.attackerSeat]?.factionId ?? 'doom';
      const defenderName = FACTIONS[defenderFaction].name;
      const attackerName = FACTIONS[attackerFaction].name;
      if (step.defended) {
        const detail =
          step.effectType === 'pushBack'
            ? 'stomp prevented — attacker pushed back 1 square!'
            : 'stomp prevented — both tokens share the tile!';
        notifications.push(
          makeNotification(
            `${defenderName} wins the D6 duel ${step.defenderRoll} > ${step.attackerRoll} — ${detail}`,
            'skill',
            defenderFaction,
          ),
        );
        audioManager.playSkillReady(defenderFaction);
      } else {
        const rollText =
          step.defenderRoll === step.attackerRoll
            ? `tie ${step.defenderRoll}–${step.attackerRoll}`
            : `${step.attackerRoll} vs ${step.defenderRoll}`;
        notifications.push(
          makeNotification(
            `${defenderName}'s defense fails (${rollText}) — ${attackerName}'s stomp proceeds!`,
            'danger',
            attackerFaction,
          ),
        );
      }
      break;
    }
    case 'skillReturn': {
      const target = findToken(displayedState, step.tokenId);
      const owner = target ? displayedState.players[target.seat] : null;
      const label =
        target && owner
          ? `${FACTIONS[owner.factionId].name} Token ${target.index + 1}`
          : 'the target token';
      overrides[step.tokenId] = {
        progress: -1,
        motion: {
          kind: 'return',
          fromProgress: step.fromProgress,
          toProgress: -1,
          path: [],
          startedAt: now,
          delay: 250,
          duration: 850,
        },
      };
      const casterFaction = displayedState.players[step.seat]?.factionId ?? 'sentry';
      notifications.push(
        makeNotification(
          `${FACTIONS[casterFaction].name}'s Shadow of the Void consumes ${label} — returned to base!`,
          'skill',
          casterFaction,
        ),
      );
      break;
    }
    case 'victory': {
      const faction = displayedState.players[step.winnerSeat]?.factionId ?? 'doom';
      notifications.push(
        makeNotification(
          `${FACTIONS[faction].name} claims the board!`,
          'success',
          faction,
        ),
      );
      audioManager.playVictory(faction);
      break;
    }
    case 'notice': {
      const faction = displayedState.players[step.seat]?.factionId ?? 'doom';
      const name = FACTIONS[faction].name;
      switch (step.noticeType) {
        case 'noMoves': {
          notifications.push(
            makeNotification(
              step.hidden
                ? `${name} has no legal move with the hidden roll.`
                : `${name} has no legal move with ${step.value}.`,
              'info',
              faction,
            ),
          );
          audioManager.playNoMoves();
          break;
        }
        case 'extraTurn': {
          notifications.push(
            makeNotification(
              step.extraReason === 'stomp'
                ? `${name} stomped a rival and keeps the turn!`
                : step.extraReason === 'finish'
                  ? `${name} brought a token home and gets an extra roll!`
                  : `${name} gets an extra turn.`,
              'success',
              faction,
            ),
          );
          audioManager.playExtraTurn();
          break;
        }
        case 'turnSkipped': {
          notifications.push(
            makeNotification(`${name}'s turn is skipped.`, 'info', faction),
          );
          audioManager.playNoMoves();
          break;
        }
      }
      break;
    }
  }

  return { overrides, notifications };
}

function nextCutsceneState(
  previous: CutsceneState | null,
  step: PresentationStep,
  now: number,
): CutsceneState | null {
  if (step.kind === 'ultimateCast') {
    return {
      id: step.id,
      seat: step.seat,
      factionId: step.factionId,
      skillId: step.skillId,
      name: step.name,
      targetTokenIds: step.targetTokenIds,
      targetSeats: step.targetSeats,
      phase: 'cast',
      startedAt: now,
      phaseStartedAt: now,
    };
  }
  if (!previous) return null;
  if (step.kind === 'ultimateEnd') {
    return { ...previous, phase: 'restore', phaseStartedAt: now };
  }
  if (previous.phase === 'restore') return null;
  // Impact spans multiple timeline steps (gauge, status, movement). Keep the
  // original impact start so per-step animations do not restart mid-effect.
  if (previous.phase === 'impact') return previous;
  return { ...previous, phase: 'impact', phaseStartedAt: now };
}

function impactDurationFor(runtimeState: TimelineRuntime | null): number {
  if (!runtimeState) return 0;
  let total = 0;
  for (let i = runtimeState.index + 1; i < runtimeState.steps.length; i += 1) {
    const nextStep = runtimeState.steps[i]!;
    if (nextStep.kind === 'ultimateEnd') break;
    total += nextStep.duration;
  }
  return Math.max(1, total);
}

function applyStepStart(step: PresentationStep, now: number): void {
  const current = useGameStore.getState();
  const displayedState = current.displayedState;
  if (!displayedState) return;

  const { overrides, notifications } = buildStepPresentation(
    step,
    now,
    displayedState,
    current.overrides,
  );

  let cutscene = nextCutsceneState(current.cutscene, step, now);
  if (cutscene && step.kind === 'ultimateCast') {
    cutscene = { ...cutscene, impactMs: impactDurationFor(runtime) };
  }

  useGameStore.setState({
    activeStep: { step, startedAt: now },
    overrides,
    notifications: prependNotifications(current, notifications),
    cutscene,
  });
}

function finishTimeline(): void {
  const finished = runtime;
  runtime = null;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  timelinePaused = false;
  if (!finished) return;

  const pending = finished.pendingState;
  useGameStore.setState({
    displayedState: pending,
    pendingState: null,
    activeStep: null,
    overrides: {},
    locked: false,
    selectedTokenId: null,
    tokenChooserIds: null,
    skillSelections: EMPTY_SKILL_SELECTIONS,
    cutscene: null,
    showResults:
      pending.phase === 'gameOver' ? true : useGameStore.getState().showResults,
  });
}

function startNextStep(now: number): void {
  if (!runtime) return;
  runtime.index += 1;
  const step = runtime.steps[runtime.index];
  if (!step) {
    finishTimeline();
    return;
  }
  runtime.stepStartedAt = now;
  applyStepStart(step, now);
}

function timelineTick(now: number): void {
  rafId = null;
  if (!runtime || timelinePaused) return;

  const step = runtime.steps[runtime.index];
  if (!step) {
    finishTimeline();
    return;
  }
  if (now - runtime.stepStartedAt >= step.duration) {
    startNextStep(now);
    if (!runtime) return;
  }
  rafId = requestAnimationFrame(timelineTick);
}

function kickLoop(): void {
  if (rafId !== null) return;
  if (typeof requestAnimationFrame === 'undefined') return;
  rafId = requestAnimationFrame(timelineTick);
}

function beginTimeline(pendingState: GameState, events: GameEvent[]): void {
  batchCounter += 1;
  const steps = expandEvents(events, `batch-${batchCounter}`);
  if (steps.length === 0) {
    useGameStore.setState({
      displayedState: pendingState,
      pendingState: null,
      locked: false,
      selectedTokenId: null,
      tokenChooserIds: null,
      overrides: {},
      activeStep: null,
      skillSelections: EMPTY_SKILL_SELECTIONS,
      cutscene: null,
      showResults:
        pendingState.phase === 'gameOver' ? true : useGameStore.getState().showResults,
    });
    return;
  }

  runtime = {
    steps,
    index: -1,
    stepStartedAt: performance.now(),
    pendingState,
  };
  timelinePaused = false;
  pausedAt = 0;

  useGameStore.setState({
    pendingState,
    locked: true,
    selectedTokenId: null,
    tokenChooserIds: null,
    activeStep: null,
    overrides: {},
    skillSelections: EMPTY_SKILL_SELECTIONS,
  });

  startNextStep(performance.now());
  kickLoop();
}

export function cancelPresentation(): void {
  runtime = null;
  timelinePaused = false;
  pausedAt = 0;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  useGameStore.setState({
    pendingState: null,
    activeStep: null,
    overrides: {},
    locked: false,
    tokenChooserIds: null,
    skillSelections: EMPTY_SKILL_SELECTIONS,
    cutscene: null,
  });
}

export function pausePresentation(): void {
  if (!runtime || timelinePaused) return;
  timelinePaused = true;
  pausedAt = performance.now();
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

export function resumePresentation(): void {
  if (!runtime || !timelinePaused) return;
  const now = performance.now();
  const delta = now - pausedAt;
  timelinePaused = false;
  runtime.stepStartedAt += delta;

  const current = useGameStore.getState();
  const shiftedActive = current.activeStep
    ? {
        ...current.activeStep,
        startedAt: current.activeStep.startedAt + delta,
      }
    : null;
  const shiftedCutscene = current.cutscene
    ? {
        ...current.cutscene,
        startedAt: current.cutscene.startedAt + delta,
        phaseStartedAt: current.cutscene.phaseStartedAt + delta,
      }
    : null;
  const shiftedOverrides: Record<string, TokenVisualOverride> = {};
  for (const [tokenId, override] of Object.entries(current.overrides)) {
    shiftedOverrides[tokenId] = override.motion
      ? {
          ...override,
          motion: { ...override.motion, startedAt: override.motion.startedAt + delta },
        }
      : override;
  }
  useGameStore.setState({
    activeStep: shiftedActive,
    cutscene: shiftedCutscene,
    overrides: shiftedOverrides,
  });
  kickLoop();
}

function dispatchAction(action: GameAction): void {
  const state = useGameStore.getState();
  if (!state.displayedState) return;
  if (state.locked || state.pendingState) {
    state.pushToast('Wait for the current action to finish.', 'info');
    return;
  }

  const result = reduce(state.displayedState, action, cryptoRng);
  if (!result.ok) {
    state.pushToast(result.message, 'error');
    audioManager.playInvalid();
    return;
  }
  beginTimeline(result.state, result.events);
}

export const useGameStore = create<GameStore>((set, get) => ({
  displayedState: null,
  pendingState: null,
  activeFactions: [],
  activeRoster: [],
  activeStep: null,
  overrides: {},
  locked: false,
  selectedTokenId: null,
  tokenChooserIds: null,
  skillSelections: EMPTY_SKILL_SELECTIONS,
  cutscene: null,
  notifications: [],
  toast: null,
  showResults: false,

  initMatch: (factions, participants) => {
    cancelPresentation();
    const match = createMatch(factions, undefined, participants);
    const activeRoster: MatchParticipant[] = match.order.flatMap((seat) => {
      const player = match.players[seat];
      if (!player) return [];
      return [
        {
          factionId: player.factionId,
          name: player.name,
          participantType: player.participantType,
        },
      ];
    });
    set({
      displayedState: match,
      pendingState: null,
      activeFactions: [...factions],
      activeRoster,
      activeStep: null,
      overrides: {},
      locked: false,
      selectedTokenId: null,
      tokenChooserIds: null,
      skillSelections: EMPTY_SKILL_SELECTIONS,
      cutscene: null,
      notifications: [],
      toast: null,
      showResults: false,
    });
  },

  clearMatch: () => {
    cancelPresentation();
    set({
      displayedState: null,
      pendingState: null,
      activeFactions: [],
      activeRoster: [],
      activeStep: null,
      overrides: {},
      locked: false,
      selectedTokenId: null,
      tokenChooserIds: null,
      skillSelections: EMPTY_SKILL_SELECTIONS,
      cutscene: null,
      notifications: [],
      toast: null,
      showResults: false,
    });
  },

  restartMatch: () => {
    const roster = get().activeRoster;
    if (roster.length >= 2) {
      const factions = roster.map((participant) => participant.factionId);
      get().initMatch(factions, roster);
      return;
    }
    const factions = get().activeFactions;
    if (factions.length >= 2) get().initMatch(factions);
  },

  rollDice: (automated = false) => {
    const state = get();
    if (!state.displayedState) return;
    if (!automated && isComputerActive(state.displayedState)) return;
    if (state.locked) {
      state.pushToast('The dice is already in motion.', 'info');
      return;
    }
    if (state.displayedState.phase === 'gameOver') return;
    if (state.displayedState.phase === 'skillTarget') {
      state.pushToast('Finish or cancel skill targeting first.', 'info');
      return;
    }
    if (state.displayedState.phase === 'pendingDice') {
      state.pushToast('Resolve the pending dice interaction first.', 'info');
      return;
    }
    if (state.displayedState.phase === 'move') {
      state.pushToast('Select a token and a highlighted tile to move.', 'info');
      return;
    }
    dispatchAction({ type: 'ROLL' });
  },

  rollPendingDice: (automated = false) => {
    const state = get();
    const match = state.displayedState;
    if (!match) return;
    if (state.locked) {
      state.pushToast('The dice is already in motion.', 'info');
      return;
    }
    if (match.phase !== 'pendingDice' || !match.pendingDice) return;
    const actorSeat = getPendingDiceActorSeat(match.pendingDice);
    const actor = match.players[actorSeat];
    if (!automated && actor?.participantType === 'computer') return;
    if (automated && actor?.participantType !== 'computer') return;
    audioManager.playClick();
    dispatchAction({ type: 'ROLL_PENDING_DICE' });
  },

  selectToken: (tokenId) => {
    const state = get();
    const match = state.displayedState;
    if (!match) return;
    if (isComputerActive(match)) return;
    if (state.locked) {
      state.pushToast('Wait for the current action to finish.', 'info');
      return;
    }
    if (tokenId === null) {
      if (state.selectedTokenId !== null || state.tokenChooserIds !== null) {
        set({ selectedTokenId: null, tokenChooserIds: null });
      }
      return;
    }
    if (match.phase === 'gameOver') return;
    if (match.phase === 'skillTarget') {
      state.toggleSkillTokenTarget(tokenId);
      return;
    }

    const seat = getActiveSeat(match);
    const player = match.players[seat];
    if (!player) return;
    const owned = player.tokens.find((token) => token.id === tokenId);
    if (!owned) {
      state.pushToast('That token belongs to another hero.', 'error');
      audioManager.playInvalid();
      return;
    }
    if (match.phase === 'roll') {
      state.pushToast('Roll the dice before choosing a token.', 'info');
      return;
    }
    if (match.phase === 'pendingDice') {
      state.pushToast('Roll the pending dice first.', 'info');
      return;
    }
    if (match.phase !== 'move' || match.dice === null) return;

    const moves = computeValidMoves(
      match,
      seat,
      match.dice,
      match.diceBase ?? match.dice,
    );
    if (!moves.some((move) => move.tokenId === tokenId)) {
      state.pushToast('That token has no legal move with this roll.', 'error');
      audioManager.playInvalid();
      return;
    }
    if (state.selectedTokenId === tokenId) {
      set({ selectedTokenId: null, tokenChooserIds: null });
      return;
    }
    set({ selectedTokenId: tokenId, tokenChooserIds: null });
    audioManager.playClick();
  },

  openTokenChooser: (tokenIds) => {
    const state = get();
    if (
      state.locked ||
      !state.displayedState ||
      isComputerActive(state.displayedState) ||
      tokenIds.length < 2
    ) {
      return;
    }
    set({ tokenChooserIds: [...tokenIds] });
  },

  closeTokenChooser: () => {
    if (get().tokenChooserIds !== null) set({ tokenChooserIds: null });
  },

  beginSkill: (skillType, automated = false) => {
    const state = get();
    const match = state.displayedState;
    if (!match) return;
    if (!automated && isComputerActive(match)) return;
    if (state.locked) {
      state.pushToast('Wait for the current action to finish.', 'info');
      return;
    }
    if (match.phase === 'gameOver') return;
    if (match.phase === 'skillTarget') {
      state.pushToast('Resolve the current skill target first.', 'info');
      return;
    }
    const seat = getActiveSeat(match);
    const availability = getSkillAvailability(match, seat, skillType);
    if (!availability.available) {
      state.pushToast(availability.message, 'error');
      audioManager.playInvalid();
      return;
    }
    dispatchAction({ type: 'BEGIN_SKILL', skillType });
  },

  toggleSkillTokenTarget: (tokenId, automated = false) => {
    const state = get();
    const match = state.displayedState;
    if (!match || state.locked) return;
    if (!automated && isComputerActive(match)) return;
    if (match.phase !== 'skillTarget' || !match.pendingSkill) return;
    const validTokens = getSkillTargetTokenIds(match);
    if (!validTokens.includes(tokenId)) return;
    const pending = match.pendingSkill;
    const current = state.skillSelections.tokenIds;
    let next: string[];
    if (current.includes(tokenId)) {
      next = current.filter((id) => id !== tokenId);
    } else if (pending.maxTargets === 1) {
      next = [tokenId];
    } else if (current.length >= pending.maxTargets) {
      state.pushToast(`Choose up to ${pending.maxTargets} targets.`, 'info');
      return;
    } else {
      next = [...current, tokenId];
    }
    set({ skillSelections: { tokenIds: next, seats: [] } });
    if (!automated) audioManager.playClick();
  },

  toggleSkillSeatTarget: (seat, automated = false) => {
    const state = get();
    const match = state.displayedState;
    if (!match || state.locked) return;
    if (!automated && isComputerActive(match)) return;
    if (match.phase !== 'skillTarget' || !match.pendingSkill) return;
    const validSeats = getSkillTargetSeatIds(match);
    if (!validSeats.includes(seat)) return;
    const pending = match.pendingSkill;
    const current = state.skillSelections.seats;
    let next: Seat[];
    if (current.includes(seat)) {
      next = current.filter((item) => item !== seat);
    } else if (pending.maxTargets === 1) {
      next = [seat];
    } else if (current.length >= pending.maxTargets) {
      state.pushToast(`Choose up to ${pending.maxTargets} players.`, 'info');
      return;
    } else {
      next = [...current, seat];
    }
    set({ skillSelections: { tokenIds: [], seats: next } });
    if (!automated) audioManager.playClick();
  },

  confirmSkill: (automated = false) => {
    const state = get();
    const match = state.displayedState;
    if (!match) return;
    if (!automated && isComputerActive(match)) return;
    if (state.locked) {
      state.pushToast('Wait for the current action to finish.', 'info');
      return;
    }
    if (match.phase !== 'skillTarget' || !match.pendingSkill) return;
    const definition = getPendingSkillDefinition(match);
    if (!definition) return;
    const selectedCount =
      match.pendingSkill.targetType === 'enemyPlayer'
        ? state.skillSelections.seats.length
        : state.skillSelections.tokenIds.length;
    if (selectedCount < match.pendingSkill.minTargets) {
      state.pushToast(
        match.pendingSkill.minTargets === 1
          ? 'Select at least one target.'
          : `Select at least ${match.pendingSkill.minTargets} targets.`,
        'error',
      );
      audioManager.playInvalid();
      return;
    }
    if (!automated) audioManager.playClick();
    dispatchAction({
      type: 'CONFIRM_SKILL',
      targetTokenIds:
        match.pendingSkill.targetType === 'enemyPlayer'
          ? undefined
          : state.skillSelections.tokenIds,
      targetSeats:
        match.pendingSkill.targetType === 'enemyPlayer'
          ? state.skillSelections.seats
          : undefined,
    });
  },

  cancelSkill: (automated = false) => {
    const state = get();
    const match = state.displayedState;
    if (!match) return;
    if (!automated && isComputerActive(match)) return;
    if (state.locked) {
      state.pushToast('Wait for the current action to finish.', 'info');
      return;
    }
    if (match.phase !== 'skillTarget' || !match.pendingSkill) return;
    if (!automated) audioManager.playClick();
    dispatchAction({ type: 'CANCEL_SKILL' });
  },

  moveToken: (tokenId, automated = false) => {
    const state = get();
    const match = state.displayedState;
    if (!match) return;
    if (!automated && isComputerActive(match)) return;
    if (state.locked) {
      state.pushToast('Wait for the current action to finish.', 'info');
      return;
    }
    if (match.phase === 'roll') {
      state.pushToast('Roll the dice first.', 'info');
      return;
    }
    if (match.phase === 'pendingDice') return;
    if (match.phase !== 'move' || match.dice === null) return;

    const seat = getActiveSeat(match);
    const moves = computeValidMoves(
      match,
      seat,
      match.dice,
      match.diceBase ?? match.dice,
    );
    if (!moves.some((move) => move.tokenId === tokenId)) {
      state.pushToast('That token has no legal move with this roll.', 'error');
      audioManager.playInvalid();
      return;
    }
    dispatchAction({ type: 'MOVE_TOKEN', tokenId });
  },

  moveSelectedToken: () => {
    const state = get();
    if (!state.selectedTokenId) {
      state.pushToast('Select one of your tokens first.', 'info');
      return;
    }
    state.moveToken(state.selectedTokenId);
  },

  pushToast: (text, tone = 'info') => {
    toastCounter += 1;
    const id = `toast-${toastCounter}`;
    set({ toast: { id, text, tone } });
    scheduleToastClear(id);
  },

  dismissToast: (id) => {
    if (get().toast?.id === id) set({ toast: null });
  },
}));

export type { ActiveStep, GameState };
export { getTokenStatus, getActivePlayer };
