import { FINISH_PROGRESS, getRingGlobalIndex } from '../board/geometry';
import type { FactionId } from '../../config/factions';
import {
  getSkillDefinition,
  PASSIVE_SKILL_IDS,
} from '../skills/config';
import { getSkillEffectHandler } from '../skills/effects';
import {
  allTokensFinished,
  computeRankings,
  computeValidMoves,
  findCapturableTokens,
  findToken,
  getActivePlayer,
  getActiveSeat,
} from './moves';
import { DIE_SIDES, rollDie } from './rng';
import {
  getSkillSeatCandidates,
  getSkillTokenCandidates,
  validateSkillTargets,
} from './skillTargets';
import {
  addStatusEffect,
  awardGauge,
  clearRollDataForPlayer,
  expireDisabledForPlayer,
  getTokenStatuses,
  hasPlayerStatus,
  hasSharedTileProtection,
  removePlayerStatuses,
  removeTokenStatuses,
  spendGauge,
} from './statuses';
import type {
  ActiveSkillType,
  DieType,
  EngineResult,
  GameAction,
  GameActionBeginSkill,
  GameActionConfirmSkill,
  GameEvent,
  GameState,
  PlayerState,
  RollModification,
  Rng,
  Seat,
  TokenState,
  TokenVictim,
} from './types';
import { errorResult } from './types';

function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

function countTokensOutsideBase(player: PlayerState): number {
  return player.tokens.filter(
    (token) => token.progress >= 0 && token.progress < FINISH_PROGRESS,
  ).length;
}

function getPassedOpponents(
  state: GameState,
  movingSeat: Seat,
  path: number[],
): TokenVictim[] {
  const intermediate = path.slice(0, -1);
  if (intermediate.length === 0) return [];
  const ringIndices = new Set<number>();
  for (const progress of intermediate) {
    const ringIndex = getRingGlobalIndex(movingSeat, progress);
    if (ringIndex !== null) ringIndices.add(ringIndex);
  }
  if (ringIndices.size === 0) return [];

  const passed: TokenVictim[] = [];
  for (const seat of state.order) {
    if (seat === movingSeat) continue;
    const player = state.players[seat];
    if (!player) continue;
    for (const token of player.tokens) {
      if (token.progress < 0 || token.progress > 50) continue;
      const ringIndex = getRingGlobalIndex(seat, token.progress);
      if (ringIndex !== null && ringIndices.has(ringIndex)) {
        passed.push({
          tokenId: token.id,
          seat,
          fromProgress: token.progress,
        });
      }
    }
  }
  return passed;
}

function startNextTurn(
  state: GameState,
  events: GameEvent[],
  rolledSix: boolean,
  hiddenRoll = false,
): void {
  const currentSeat = getActiveSeat(state);
  state.phase = 'roll';
  state.dice = null;
  state.diceType = null;
  state.rollHidden = false;
  state.pendingSkill = null;

  if (rolledSix) {
    events.push({ type: 'EXTRA_TURN', seat: currentSeat, value: 6, hidden: hiddenRoll });
    events.push({ type: 'TURN_STARTED', seat: currentSeat, isExtraTurn: true });
    return;
  }

  events.push({ type: 'TURN_ENDED', seat: currentSeat });
  if (state.players[currentSeat]) {
    expireDisabledForPlayer(state, currentSeat, events);
    clearRollDataForPlayer(state, currentSeat);
  }

  let guard = 0;
  while (guard < state.order.length) {
    guard += 1;
    state.activeIndex = (state.activeIndex + 1) % state.order.length;
    const candidateSeat = getActiveSeat(state);
    const candidate = state.players[candidateSeat];
    if (candidate && hasPlayerStatus(state, candidateSeat, 'skipNextTurn')) {
      removePlayerStatuses(state, candidateSeat, 'skipNextTurn', 'consumed', events);
      events.push({ type: 'TURN_SKIPPED', seat: candidateSeat });
      continue;
    }
    events.push({ type: 'TURN_STARTED', seat: candidateSeat, isExtraTurn: false });
    return;
  }

  const fallbackSeat = getActiveSeat(state);
  events.push({ type: 'TURN_STARTED', seat: fallbackSeat, isExtraTurn: false });
}

function handleRoll(state: GameState, rng: Rng): EngineResult {
  if (state.phase === 'gameOver') {
    return errorResult('GAME_OVER', 'The match has already finished.');
  }
  if (state.phase !== 'roll') {
    return errorResult('WRONG_PHASE', 'Roll the dice before moving a token.');
  }

  const seat = getActiveSeat(state);
  const activePlayer = state.players[seat];
  if (!activePlayer) {
    return errorResult('INVALID_ACTION', 'No active player is available.');
  }

  const draft = cloneState(state);
  const draftPlayer = draft.players[seat]!;
  const events: GameEvent[] = [];

  const doomSolo = activePlayer.factionId === 'doom' && countTokensOutsideBase(activePlayer) === 1;
  const mindHexCurse = hasPlayerStatus(draft, seat, 'd4NextRoll');
  const dieType: DieType = mindHexCurse ? 'd4' : doomSolo ? 'd8' : 'd6';
  const doomPassive = !mindHexCurse && doomSolo;

  if (mindHexCurse) {
    removePlayerStatuses(draft, seat, 'd4NextRoll', 'consumed', events);
  }
  const hidden = hasPlayerStatus(draft, seat, 'hiddenDiceResult');
  if (hidden) {
    removePlayerStatuses(draft, seat, 'hiddenDiceResult', 'consumed', events);
  }

  const value = rollDie(rng, DIE_SIDES[dieType]);

  const modifications: RollModification[] = [];
  for (const token of draftPlayer.tokens) {
    if (token.progress < 0 || token.progress >= FINISH_PROGRESS) continue;
    const tokenStatuses = getTokenStatuses(draft, token.id);
    const luckHex = tokenStatuses.find((status) => status.type === 'luckHex');
    if (luckHex) {
      const extra = rollDie(rng, 6);
      luckHex.data = { ...luckHex.data, extraRoll: extra };
      modifications.push({
        tokenId: token.id,
        type: 'luckHex',
        dieType: 'd6',
        value: extra,
      });
    }
    const flight = tokenStatuses.find((status) => status.type === 'mjolnirFlight');
    if (flight) {
      const bonus = rollDie(rng, 3);
      flight.data = { ...flight.data, bonusRoll: bonus };
      modifications.push({
        tokenId: token.id,
        type: 'mjolnirFlight',
        dieType: 'd3',
        value: bonus,
      });
    }
  }

  draft.turnNumber += 1;
  draft.skillRollCache = {};
  draft.lastRoll = { seat, value, dieType, hidden };
  draft.dice = value;
  draft.diceType = dieType;
  draft.rollHidden = hidden;
  draft.pendingSkill = null;
  draft.phase = 'move';
  events.push({
    type: 'DICE_ROLLED',
    seat,
    value,
    dieType,
    hidden,
    doomPassive,
    mindHexCurse,
    modifications,
    turnNumber: draft.turnNumber,
  });

  const moves = computeValidMoves(draft, seat, value);
  if (moves.length === 0) {
    events.push({ type: 'NO_VALID_MOVES', seat, value, hidden });
    startNextTurn(draft, events, value === 6, hidden);
  }

  return { ok: true, state: draft, events };
}

function handleMoveToken(state: GameState, tokenId: string, rng: Rng): EngineResult {
  if (state.phase === 'gameOver') {
    return errorResult('GAME_OVER', 'The match has already finished.');
  }
  if (state.phase !== 'move' || state.dice === null) {
    return errorResult('WRONG_PHASE', 'Roll the dice before moving a token.');
  }

  const seat = getActiveSeat(state);
  const activePlayer = state.players[seat];
  if (!activePlayer) {
    return errorResult('INVALID_ACTION', 'No active player is available.');
  }

  const ownedToken = activePlayer.tokens.find((token) => token.id === tokenId);
  if (!ownedToken) {
    return errorResult('INVALID_TOKEN', 'That token does not belong to the active player.');
  }

  const moves = computeValidMoves(state, seat, state.dice);
  const move = moves.find((candidate) => candidate.tokenId === tokenId);
  if (!move) {
    return errorResult('INVALID_MOVE', 'That token has no legal move with this roll.');
  }

  const dice = state.dice;
  const hiddenRoll = state.rollHidden;
  const draft = cloneState(state);
  const events: GameEvent[] = [];
  const player = draft.players[seat]!;
  const token = findToken(draft, tokenId)!;
  const fromProgress = token.progress;
  const toProgress = move.toProgress;
  token.progress = toProgress;

  removeTokenStatuses(draft, tokenId, 'consumed', events, [
    'luckHex',
    'twistingHex',
    'mjolnirFlight',
  ]);
  removeTokenStatuses(draft, tokenId, 'tokenMoved', events, [
    'sharedTileProtection',
  ]);

  events.push({
    type: 'TOKEN_MOVED',
    seat,
    tokenId,
    fromProgress,
    toProgress,
    path: move.path,
    exitsBase: move.exitsBase,
  });

  const passed = getPassedOpponents(draft, seat, move.path);
  let mindHexSourceSeat: Seat | null = null;
  for (const passedToken of passed) {
    const owner = draft.players[passedToken.seat];
    if (owner?.factionId === 'scarlet') {
      mindHexSourceSeat = passedToken.seat;
      break;
    }
  }

  const candidates = findCapturableTokens(draft, seat, toProgress);
  const capturedVictims: TokenVictim[] = [];

  for (const candidate of candidates) {
    const victimToken = findToken(draft, candidate.tokenId);
    if (!victimToken || victimToken.progress < 0) continue;
    const victimPlayer = draft.players[candidate.seat];
    if (!victimPlayer) continue;
    const victimFaction: FactionId = victimPlayer.factionId;

    let defended = false;

    if (hasSharedTileProtection(draft, candidate.tokenId, tokenId)) {
      defended = true;
    } else if (victimFaction === 'sentry' || victimFaction === 'thor') {
      const defenderRoll = rollDie(rng, 6);
      const attackerRoll = rollDie(rng, 6);
      const wins = defenderRoll > attackerRoll;
      const passiveId =
        victimFaction === 'sentry'
          ? 'sentry-strength-of-suns'
          : 'thor-might-of-asgardian';
      events.push({
        type: 'PASSIVE_DEFENSE',
        passiveId,
        defenderSeat: candidate.seat,
        attackerSeat: seat,
        victimTokenId: candidate.tokenId,
        attackerTokenId: tokenId,
        defenderRoll,
        attackerRoll,
        defended: wins,
        effectType: victimFaction === 'sentry' ? 'pushBack' : 'sharedTile',
        ringIndex: getRingGlobalIndex(seat, toProgress) ?? 0,
        victimProgress: candidate.fromProgress,
      });

      if (wins) {
        defended = true;
        if (victimFaction === 'sentry') {
          const pushedTo = Math.max(0, toProgress - 1);
          if (pushedTo !== toProgress) {
            token.progress = pushedTo;
            events.push({
              type: 'TOKEN_PUSHED_BACK',
              seat,
              tokenId,
              fromProgress: toProgress,
              toProgress: pushedTo,
              path: [pushedTo],
            });
            removeTokenStatuses(draft, tokenId, 'tokenMoved', events, [
              'sharedTileProtection',
            ]);
          }
          break;
        }
        addStatusEffect(
          draft,
          {
            type: 'sharedTileProtection',
            targetSeat: candidate.seat,
            targetTokenId: candidate.tokenId,
            secondaryTokenId: tokenId,
            sourceSeat: candidate.seat,
            focusTokenId: candidate.tokenId,
            silent: true,
          },
          events,
        );
      }
    }

    if (defended) continue;

    victimToken.progress = -1;
    removeTokenStatuses(draft, candidate.tokenId, 'captured', events);
    capturedVictims.push(candidate);
    if (victimFaction === 'scarlet' && mindHexSourceSeat === null) {
      mindHexSourceSeat = candidate.seat;
    }
  }

  if (capturedVictims.length > 0) {
    player.stats.captures += capturedVictims.length;
    events.push({
      type: 'TOKENS_CAPTURED',
      seat,
      tokenId,
      victims: capturedVictims,
      ringIndex: getRingGlobalIndex(seat, toProgress)!,
    });
    const gaugeBySeat = new Map<Seat, number>();
    for (const victim of capturedVictims) {
      gaugeBySeat.set(victim.seat, (gaugeBySeat.get(victim.seat) ?? 0) + 1);
    }
    for (const [victimSeat, count] of gaugeBySeat) {
      awardGauge(draft, victimSeat, count, 'stomp', events);
    }
  }

  if (mindHexSourceSeat !== null) {
    const sourcePlayer = draft.players[mindHexSourceSeat];
    if (sourcePlayer?.factionId === 'scarlet' && !hasPlayerStatus(draft, seat, 'd4NextRoll')) {
      addStatusEffect(
        draft,
        {
          type: 'd4NextRoll',
          targetSeat: seat,
          sourceSeat: mindHexSourceSeat,
          sourceSkillId: PASSIVE_SKILL_IDS.scarlet,
          focusTokenId: tokenId,
          silent: false,
        },
        events,
      );
    }
  }

  if (token.progress === FINISH_PROGRESS) {
    player.stats.finished += 1;
    removeTokenStatuses(draft, tokenId, 'expired', events);
    events.push({
      type: 'TOKEN_FINISHED',
      seat,
      tokenId,
    });
  }

  if (allTokensFinished(player)) {
    draft.phase = 'gameOver';
    draft.dice = null;
    draft.diceType = null;
    draft.rollHidden = false;
    draft.winnerSeat = seat;
    draft.rankings = computeRankings(draft);
    events.push({
      type: 'GAME_OVER',
      winnerSeat: seat,
      rankings: draft.rankings,
    });
    return { ok: true, state: draft, events };
  }

  startNextTurn(draft, events, dice === 6, hiddenRoll);
  return { ok: true, state: draft, events };
}

function handleBeginSkill(
  state: GameState,
  action: GameActionBeginSkill,
  rng: Rng,
): EngineResult {
  if (state.phase === 'gameOver') {
    return errorResult('GAME_OVER', 'The match has already finished.');
  }
  const seat = getActiveSeat(state);
  const player = state.players[seat];
  if (!player) {
    return errorResult('INVALID_ACTION', 'No active player is available.');
  }
  const definition = getSkillDefinition(player.factionId, action.skillType);

  if (!definition.allowedPhases.includes(state.phase)) {
    return errorResult('SKILL_WRONG_PHASE', `${definition.name} cannot be used right now.`);
  }
  if (player.gauge < definition.gaugeCost) {
    return errorResult(
      'SKILL_INSUFFICIENT_GAUGE',
      `${definition.name} needs ${definition.gaugeCost} Gauge ${definition.gaugeCost === 1 ? 'bar' : 'bars'}.`,
    );
  }
  if (state.pendingSkill) {
    return errorResult('SKILL_WRONG_PHASE', 'Resolve the current skill target first.');
  }

  const tokenCandidates = getSkillTokenCandidates(state, seat, definition);
  const seatCandidates = getSkillSeatCandidates(state, seat, definition);
  const candidateCount =
    definition.targetType === 'enemyPlayer'
      ? seatCandidates.length
      : tokenCandidates.length;
  if (candidateCount === 0) {
    return errorResult('SKILL_NO_TARGETS', `${definition.name} has no valid targets.`);
  }

  const draft = cloneState(state);
  const events: GameEvent[] = [];

  let rollLimit: number | null = null;
  let maxTargets = definition.maxTargets;

  if (action.skillType === 'ultimate' && definition.id === 'thor-thou-shalt-not-pass') {
    const cacheKey = `${definition.id}:${seat}:${draft.turnNumber}:${draft.activeIndex}`;
    const cached = draft.skillRollCache[cacheKey];
    rollLimit = cached ?? rollDie(rng, 4);
    if (cached === undefined) {
      draft.skillRollCache = { ...draft.skillRollCache, [cacheKey]: rollLimit };
    }
    maxTargets = Math.min(rollLimit, tokenCandidates.length);
    events.push({
      type: 'SKILL_DICE_ROLLED',
      seat,
      factionId: player.factionId,
      skillId: definition.id,
      skillName: definition.name,
      value: rollLimit,
      dieType: 'd4',
      turnNumber: draft.turnNumber,
    });
  }

  draft.phase = 'skillTarget';
  draft.dice = null;
  draft.diceType = null;
  draft.rollHidden = false;
  draft.pendingSkill = {
    skillId: definition.id,
    skillType: action.skillType,
    seat,
    gaugeCost: definition.gaugeCost,
    targetType: definition.targetType,
    minTargets: Math.min(definition.minTargets, maxTargets),
    maxTargets,
    rollLimit,
  };

  return { ok: true, state: draft, events };
}

function handleCancelSkill(state: GameState): EngineResult {
  if (state.phase === 'gameOver') {
    return errorResult('GAME_OVER', 'The match has already finished.');
  }
  if (state.phase !== 'skillTarget' || !state.pendingSkill) {
    return errorResult('NO_PENDING_SKILL', 'There is no skill targeting to cancel.');
  }
  const draft = cloneState(state);
  draft.pendingSkill = null;
  draft.phase = 'roll';
  draft.dice = null;
  draft.diceType = null;
  draft.rollHidden = false;
  return { ok: true, state: draft, events: [] };
}

function handleConfirmSkill(
  state: GameState,
  action: GameActionConfirmSkill,
  rng: Rng,
): EngineResult {
  if (state.phase === 'gameOver') {
    return errorResult('GAME_OVER', 'The match has already finished.');
  }
  if (state.phase !== 'skillTarget' || !state.pendingSkill) {
    return errorResult('NO_PENDING_SKILL', 'No skill is waiting for targets.');
  }

  const pending = state.pendingSkill;
  const seat = getActiveSeat(state);
  if (pending.seat !== seat) {
    return errorResult('INVALID_ACTION', 'That skill does not belong to the active player.');
  }
  const player = state.players[seat];
  if (!player) {
    return errorResult('INVALID_ACTION', 'No active player is available.');
  }
  const definition = getSkillDefinition(player.factionId, pending.skillType);
  if (definition.id !== pending.skillId) {
    return errorResult('INVALID_ACTION', 'That skill is no longer pending.');
  }
  if (player.gauge < pending.gaugeCost) {
    return errorResult(
      'SKILL_INSUFFICIENT_GAUGE',
      `${definition.name} needs ${pending.gaugeCost} Gauge bars.`,
    );
  }

  const validation = validateSkillTargets(
    state,
    pending,
    definition,
    action.targetTokenIds,
    action.targetSeats,
  );
  if (!validation.valid) {
    return errorResult(
      'INVALID_SKILL_TARGET',
      validation.message ?? 'Invalid skill targets.',
    );
  }

  const handler = getSkillEffectHandler(definition.effectId);
  if (!handler) {
    return errorResult('SKILL_NOT_AVAILABLE', `${definition.name} is not available.`);
  }

  const draft = cloneState(state);
  const draftPlayer = draft.players[seat]!;
  const events: GameEvent[] = [];

  events.push({
    type: 'SKILL_ACTIVATED',
    seat,
    factionId: draftPlayer.factionId,
    skillId: definition.id,
    name: definition.name,
    skillType: pending.skillType,
    gaugeCost: pending.gaugeCost,
    animationId: definition.animationId,
    audioHandler: definition.audioHandler,
    effectDuration: definition.effectDuration,
    targetTokenIds:
      validation.targetTokens.length > 0
        ? validation.targetTokens.map((token) => token.id)
        : undefined,
    targetSeats:
      validation.targetSeats.length > 0 ? [...validation.targetSeats] : undefined,
  });

  spendGauge(
    draft,
    seat,
    pending.gaugeCost,
    pending.skillType === 'ultimate' ? 'ultimateSkill' : 'activeSkill',
    events,
  );

  const targetTokens = validation.targetTokens
    .map((target) => findToken(draft, target.id))
    .filter((target): target is TokenState => target !== null);

  const handlerContext = {
    state: draft,
    seat,
    player: draftPlayer,
    skill: definition,
    targetTokens,
    targetSeats: validation.targetSeats,
    rng,
  };
  const handlerValidation = handler.validate?.(handlerContext) ?? null;
  if (handlerValidation) {
    return { ok: false, code: handlerValidation.code, message: handlerValidation.message };
  }
  const result = handler.apply(handlerContext);
  events.push(...result.events);

  const nextState = result.state;
  nextState.pendingSkill = null;
  nextState.phase = 'roll';
  nextState.dice = null;
  nextState.diceType = null;
  nextState.rollHidden = false;

  if (pending.skillType === 'ultimate') {
    events.push({
      type: 'SKILL_ULTIMATE_ENDED',
      seat,
      factionId: draftPlayer.factionId,
      skillId: definition.id,
      name: definition.name,
    });
  }

  return { ok: true, state: nextState, events };
}

function isActiveSkillType(value: string): value is ActiveSkillType {
  return value === 'active' || value === 'ultimate';
}

export function reduce(state: GameState, action: GameAction, rng: Rng): EngineResult {
  switch (action.type) {
    case 'ROLL':
      return handleRoll(state, rng);
    case 'MOVE_TOKEN':
      return handleMoveToken(state, action.tokenId, rng);
    case 'BEGIN_SKILL':
      return isActiveSkillType(action.skillType)
        ? handleBeginSkill(state, action, rng)
        : errorResult('INVALID_ACTION', 'Unknown skill type.');
    case 'CONFIRM_SKILL':
      return handleConfirmSkill(state, action, rng);
    case 'CANCEL_SKILL':
      return handleCancelSkill(state);
    default:
      return errorResult('INVALID_ACTION', 'Unknown action.');
  }
}

export function getCurrentSeat(state: GameState): Seat {
  return getActiveSeat(state);
}

export { getActivePlayer };
