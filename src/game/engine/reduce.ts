import { FINISH_PROGRESS, getRingGlobalIndex } from '../board/geometry';
import type { FactionId } from '../../config/factions';
import { getSkillDefinition, PASSIVE_SKILL_IDS } from '../skills/config';
import { getSkillEffectHandler } from '../skills/effects';
import {
  allTokensFinished,
  buildTokenMove,
  computeRankings,
  computeValidMoves,
  findCapturableTokens,
  findToken,
  getActivePlayer,
  getActiveSeat,
  movementDiceForToken,
} from './moves';
import { DIE_SIDES, rollDie } from './rng';
import { isDoomPassiveActive } from './selectors';
import {
  getSkillSeatCandidates,
  getSkillTokenCandidates,
  validateSkillTargets,
} from './skillTargets';
import {
  addStatusEffect,
  awardGauge,
  clearRollDataForPlayer,
  getTokenStatuses,
  hasPlayerStatus,
  hasSharedTileProtection,
  hasTokenStatus,
  removePlayerStatuses,
  removeTokenStatuses,
  spendGauge,
} from './statuses';
import type {
  ActiveSkillType,
  DefensePassiveId,
  DieType,
  DiceBonus,
  EngineResult,
  GameAction,
  GameActionBeginSkill,
  GameActionConfirmSkill,
  GameEvent,
  GameState,
  RollModification,
  Rng,
  Seat,
  TokenState,
  TokenVictim,
  ValidMove,
} from './types';
import { errorResult } from './types';

function cloneState(state: GameState): GameState {
  return structuredClone(state);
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

function resetDiceState(state: GameState): void {
  state.dice = null;
  state.diceBase = null;
  state.diceType = null;
  state.diceBonus = null;
  state.rollHidden = false;
  state.pendingDice = null;
}

function startNextTurn(
  state: GameState,
  events: GameEvent[],
  extraTurn: boolean,
  extraValue: number,
  hiddenRoll = false,
  extraReason: 'six' | 'stomp' | 'finish' = 'six',
): void {
  const currentSeat = getActiveSeat(state);
  state.phase = 'roll';
  resetDiceState(state);
  state.pendingSkill = null;

  if (extraTurn) {
    events.push({
      type: 'EXTRA_TURN',
      seat: currentSeat,
      value: extraValue,
      hidden: hiddenRoll,
      reason: extraReason,
    });
    events.push({ type: 'TURN_STARTED', seat: currentSeat, isExtraTurn: true });
    return;
  }

  events.push({ type: 'TURN_ENDED', seat: currentSeat });
  if (state.players[currentSeat]) {
    // STUN no longer expires at turn end: it stays on the token until its owner
    // attempts to move it (see handleMoveToken's pendingStun branch).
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
  const events: GameEvent[] = [];

  const mindHexCurse = hasPlayerStatus(draft, seat, 'd4NextRoll');
  // Evaluate the passive at the start of the roll phase using the shared rule.
  const doomPassiveFlag = isDoomPassiveActive(draft, seat);
  const dieType: DieType = mindHexCurse ? 'd4' : 'd6';

  if (mindHexCurse) {
    removePlayerStatuses(draft, seat, 'd4NextRoll', 'consumed', events);
  }
  const hidden = hasPlayerStatus(draft, seat, 'hiddenDiceResult');
  if (hidden) {
    removePlayerStatuses(draft, seat, 'hiddenDiceResult', 'consumed', events);
  }

  const baseValue = rollDie(rng, DIE_SIDES[dieType]);
  // Doom's extra D2 must be rolled manually by the player through pendingDice.
  const bonusPending = doomPassiveFlag;
  const bonus: DiceBonus | null = null;
  const value = baseValue;

  // Flight of Mjolnir's D3 is rolled manually through pendingDice when Thor
  // activates the skill, so the main roll never auto-generates it.
  const modifications: RollModification[] = [];

  draft.turnNumber += 1;
  draft.skillRollCache = {};
  draft.lastRoll = { seat, value, baseValue, dieType, bonus, hidden };
  draft.dice = value;
  draft.diceBase = baseValue;
  draft.diceType = dieType;
  draft.diceBonus = bonus;
  draft.rollHidden = hidden;
  draft.pendingSkill = null;
  draft.pendingDice = null;
  draft.phase = 'move';
  events.push({
    type: 'DICE_ROLLED',
    seat,
    value,
    baseValue,
    dieType,
    bonus,
    hidden,
    doomPassive: doomPassiveFlag,
    mindHexCurse,
    bonusPending,
    modifications,
    turnNumber: draft.turnNumber,
  });

  if (bonusPending) {
    draft.phase = 'pendingDice';
    draft.pendingDice = { kind: 'doomBonus', seat, baseValue };
    return { ok: true, state: draft, events };
  }

  const moves = computeValidMoves(draft, seat, value, baseValue);
  if (moves.length === 0) {
    events.push({ type: 'NO_VALID_MOVES', seat, value, hidden });
    startNextTurn(draft, events, baseValue === 6, baseValue === 6 ? 6 : value, hidden);
  }

  return { ok: true, state: draft, events };
}

function handleMoveToken(state: GameState, tokenId: string): EngineResult {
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
    return errorResult(
      'INVALID_TOKEN',
      'That token does not belong to the active player.',
    );
  }

  const moves = computeValidMoves(state, seat, state.dice, state.diceBase ?? state.dice);
  const move = moves.find((candidate) => candidate.tokenId === tokenId);
  if (!move) {
    return errorResult('INVALID_MOVE', 'That token has no legal move with this roll.');
  }

  const draft = cloneState(state);
  const events: GameEvent[] = [];

  if (move.pendingStun) {
    // Attempting to move a stunned token consumes the roll, breaks the STUN and
    // leaves the token exactly where it was. The whole turn is spent: the token
    // cannot move during this turn even on a natural 6, and its owner may move
    // it normally on their next eligible turn.
    const value = draft.dice ?? 0;
    const hidden = draft.rollHidden;
    removeTokenStatuses(draft, tokenId, 'consumed', events, ['stunned']);
    events.push({
      type: 'STUN_CONSUMED',
      seat,
      tokenId,
      value,
      hidden,
      turnNumber: draft.turnNumber,
    });
    startNextTurn(draft, events, false, value, hidden);
    return { ok: true, state: draft, events };
  }

  if (move.pendingLuckHex) {
    draft.phase = 'pendingDice';
    draft.pendingSkill = null;
    draft.pendingDice = { kind: 'luckHex', tokenId, seat };
    events.push({
      type: 'LUCK_HEX_ROLL_REQUIRED',
      seat,
      tokenId,
      turnNumber: draft.turnNumber,
    });
    return { ok: true, state: draft, events };
  }

  return beginMoveResolution(draft, seat, tokenId, move, events);
}

interface MoveResolutionContext {
  toProgress: number;
  candidates: TokenVictim[];
  capturedVictims: TokenVictim[];
  mindHexSourceSeat: Seat | null;
  /** True when a Sentry/Thor passive defense succeeded (defender rolled higher). */
  passiveDefended: boolean;
}

function getDefensePassiveId(factionId: FactionId): DefensePassiveId | null {
  if (factionId === 'sentry') return 'sentry-strength-of-suns';
  if (factionId === 'thor') return 'thor-might-of-asgardian';
  return null;
}

function beginMoveResolution(
  draft: GameState,
  seat: Seat,
  tokenId: string,
  move: ValidMove,
  events: GameEvent[],
): EngineResult {
  const token = findToken(draft, tokenId)!;
  const fromProgress = token.progress;
  const toProgress = move.toProgress;
  // Gale Force is consumed by this move but still suppresses this move's captures.
  const wasDisarmed = hasTokenStatus(draft, tokenId, 'disarmed');
  token.progress = toProgress;

  removeTokenStatuses(draft, tokenId, 'consumed', events, [
    'luckHex',
    'twistingHex',
    'mjolnirFlight',
    'chained',
    'disarmed',
  ]);
  removeTokenStatuses(draft, tokenId, 'tokenMoved', events, [
    'sharedTileProtection',
    'stompShield',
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

  const candidates = findCapturableTokens(draft, seat, toProgress, tokenId, wasDisarmed);
  return continueMoveResolution(
    draft,
    seat,
    tokenId,
    {
      toProgress,
      candidates,
      capturedVictims: [],
      mindHexSourceSeat,
      passiveDefended: false,
    },
    events,
  );
}

function continueMoveResolution(
  draft: GameState,
  seat: Seat,
  tokenId: string,
  ctx: MoveResolutionContext,
  events: GameEvent[],
): EngineResult {
  while (ctx.candidates.length > 0) {
    const candidate = ctx.candidates.shift()!;
    const victimToken = findToken(draft, candidate.tokenId);
    if (!victimToken || victimToken.progress < 0) continue;
    const victimPlayer = draft.players[candidate.seat];
    if (!victimPlayer) continue;

    if (hasSharedTileProtection(draft, candidate.tokenId, tokenId)) {
      continue;
    }

    const passiveId = getDefensePassiveId(victimPlayer.factionId);
    if (passiveId) {
      draft.phase = 'pendingDice';
      draft.pendingSkill = null;
      draft.pendingDice = {
        kind: 'defenseDuel',
        passiveId,
        defenderSeat: candidate.seat,
        attackerSeat: seat,
        attackerTokenId: tokenId,
        victimTokenId: candidate.tokenId,
        victimProgress: candidate.fromProgress,
        toProgress: ctx.toProgress,
        defenderRoll: null,
        attackerRoll: null,
        queue: ctx.candidates.map((item) => ({ ...item })),
        capturedVictims: ctx.capturedVictims.map((item) => ({ ...item })),
        mindHexSourceSeat: ctx.mindHexSourceSeat,
      };
      return { ok: true, state: draft, events };
    }

    victimToken.progress = -1;
    removeTokenStatuses(draft, candidate.tokenId, 'captured', events);
    ctx.capturedVictims.push(candidate);
    if (victimPlayer.factionId === 'scarlet' && ctx.mindHexSourceSeat === null) {
      ctx.mindHexSourceSeat = candidate.seat;
    }
  }

  return finalizeMoveResolution(draft, seat, tokenId, ctx, events);
}

function canReleaseFromBase(state: GameState, seat: Seat, releaseValue: number): boolean {
  const player = state.players[seat];
  if (player?.factionId === 'storm') return releaseValue >= 5;
  return releaseValue === 6;
}

function finalizeMoveResolution(
  draft: GameState,
  seat: Seat,
  tokenId: string,
  ctx: MoveResolutionContext,
  events: GameEvent[],
): EngineResult {
  const player = draft.players[seat]!;
  const token = findToken(draft, tokenId)!;

  if (ctx.capturedVictims.length > 0) {
    player.stats.captures += ctx.capturedVictims.length;
    events.push({
      type: 'TOKENS_CAPTURED',
      seat,
      tokenId,
      victims: ctx.capturedVictims.map((victim) => ({ ...victim })),
      ringIndex: getRingGlobalIndex(seat, ctx.toProgress)!,
    });
    const gaugeBySeat = new Map<Seat, number>();
    for (const victim of ctx.capturedVictims) {
      gaugeBySeat.set(victim.seat, (gaugeBySeat.get(victim.seat) ?? 0) + 1);
    }
    for (const [victimSeat, count] of gaugeBySeat) {
      awardGauge(draft, victimSeat, count, 'stomp', events);
    }
    // Ghost Rider · PENANCE STARE: the attacker is dragged 1 square backward
    // after stomping a Ghost Rider token.
    const punchedGhostRider = ctx.capturedVictims.some(
      (victim) => draft.players[victim.seat]?.factionId === 'ghostrider',
    );
    if (punchedGhostRider && token.progress > 0) {
      const fromProgress = token.progress;
      const toProgress = Math.max(0, fromProgress - 1);
      if (toProgress !== fromProgress) {
        token.progress = toProgress;
        events.push({
          type: 'TOKEN_PUSHED_BACK',
          seat,
          tokenId,
          fromProgress,
          toProgress,
          path: [toProgress],
        });
      }
    }
  }

  if (ctx.mindHexSourceSeat !== null) {
    const sourcePlayer = draft.players[ctx.mindHexSourceSeat];
    if (
      sourcePlayer?.factionId === 'scarlet' &&
      !hasPlayerStatus(draft, seat, 'd4NextRoll')
    ) {
      addStatusEffect(
        draft,
        {
          type: 'd4NextRoll',
          targetSeat: seat,
          sourceSeat: ctx.mindHexSourceSeat,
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
    resetDiceState(draft);
    draft.winnerSeat = seat;
    draft.rankings = computeRankings(draft);
    events.push({
      type: 'GAME_OVER',
      winnerSeat: seat,
      rankings: draft.rankings,
    });
    return { ok: true, state: draft, events };
  }

  const dice = draft.dice;
  const hiddenRoll = draft.rollHidden;
  const baseDie = draft.diceBase ?? dice ?? 0;
  const rolledSix = baseDie === 6;
  const finished = token.progress === FINISH_PROGRESS;
  // After a successful Sentry/Thor passive defense, the turn must advance
  // normally: no rolled-6, stomp, or finish extra turn may skip the opponent's
  // next turn.
  const extraTurn =
    (rolledSix || ctx.capturedVictims.length > 0 || finished) && !ctx.passiveDefended;
  // A move can only earn a single extra turn even if several rules trigger at
  // once; rolled 6 takes priority, then bringing a token home, then a stomp.
  const extraReason = rolledSix ? 'six' : finished ? 'finish' : 'stomp';
  startNextTurn(
    draft,
    events,
    extraTurn,
    rolledSix ? 6 : (dice ?? 6),
    hiddenRoll,
    extraReason,
  );
  return { ok: true, state: draft, events };
}

function handleRollPendingDice(state: GameState, rng: Rng): EngineResult {
  if (state.phase === 'gameOver') {
    return errorResult('GAME_OVER', 'The match has already finished.');
  }
  const pending = state.pendingDice;
  if (state.phase !== 'pendingDice' || !pending) {
    return errorResult('NO_PENDING_DICE', 'There is no pending dice interaction.');
  }

  const draft = cloneState(state);
  const events: GameEvent[] = [];
  const draftPending = draft.pendingDice!;

  if (draftPending.kind === 'doomBonus') {
    const { seat, baseValue } = draftPending;
    const player = draft.players[seat];
    if (!player) {
      draft.pendingDice = null;
      draft.phase = 'roll';
      return { ok: true, state: draft, events };
    }
    const hidden = draft.rollHidden;
    const bonus: DiceBonus = { dieType: 'd2', value: rollDie(rng, DIE_SIDES.d2) };
    const value = baseValue + bonus.value;
    draft.dice = value;
    draft.diceBonus = bonus;
    draft.lastRoll = {
      seat,
      value,
      baseValue,
      dieType: draft.diceType ?? 'd6',
      bonus,
      hidden,
    };
    draft.pendingDice = null;
    draft.phase = 'move';
    events.push({
      type: 'DICE_BONUS_ROLLED',
      seat,
      baseValue,
      bonus,
      value,
      hidden,
      turnNumber: draft.turnNumber,
    });
    const moves = computeValidMoves(draft, seat, value, baseValue);
    if (moves.length === 0) {
      events.push({ type: 'NO_VALID_MOVES', seat, value, hidden });
      startNextTurn(draft, events, baseValue === 6, baseValue === 6 ? 6 : value, hidden);
    }
    return { ok: true, state: draft, events };
  }

  if (draftPending.kind === 'mjolnirFlight') {
    const { seat, tokenId } = draftPending;
    const token = findToken(draft, tokenId);
    draft.pendingDice = null;
    draft.phase = 'roll';
    if (!token) return { ok: true, state: draft, events };

    const value = rollDie(rng, DIE_SIDES.d3);
    const flight = getTokenStatuses(draft, tokenId).find(
      (status) => status.type === 'mjolnirFlight',
    );
    if (flight) {
      flight.data = { ...flight.data, bonusRoll: value };
    }
    events.push({
      type: 'MJOLNIR_FLIGHT_ROLLED',
      seat,
      tokenId,
      value,
      dieType: 'd3',
      turnNumber: draft.turnNumber,
    });
    return { ok: true, state: draft, events };
  }

  if (draftPending.kind === 'luckHex') {
    const { seat, tokenId } = draftPending;
    const token = findToken(draft, tokenId);
    if (!token) {
      draft.phase = 'move';
      draft.pendingDice = null;
      return { ok: true, state: draft, events };
    }

    const additionalValue = rollDie(rng, 6);
    const luckHex = getTokenStatuses(draft, tokenId).find(
      (status) => status.type === 'luckHex',
    );
    if (luckHex) {
      luckHex.data = { ...luckHex.data, extraRoll: additionalValue };
    }

    const rolledDice = draft.dice ?? 1;
    const movement = movementDiceForToken(draft, token, rolledDice);
    const canRelease = canReleaseFromBase(draft, seat, draft.diceBase ?? rolledDice);
    const move = buildTokenMove(token, movement.value, movement.reverse, canRelease);
    if (!move) {
      // The extra roll is valid but this token cannot legally use the resulting
      // smaller value. Keep the roll so the same token cannot re-roll endlessly;
      // the hex itself stays until the token actually moves.
      draft.phase = 'move';
      draft.pendingDice = null;
      return { ok: true, state: draft, events };
    }

    events.push({
      type: 'LUCK_HEX_ROLLED',
      seat,
      tokenId,
      originalValue: rolledDice,
      additionalValue,
      movementValue: movement.value,
      turnNumber: draft.turnNumber,
    });
    draft.pendingDice = null;
    draft.dice = movement.value;
    return beginMoveResolution(draft, seat, tokenId, move, events);
  }

  if (draftPending.defenderRoll === null) {
    const value = rollDie(rng, 6);
    draftPending.defenderRoll = value;
    events.push({
      type: 'DUEL_DIE_ROLLED',
      passiveId: draftPending.passiveId,
      role: 'defender',
      defenderSeat: draftPending.defenderSeat,
      attackerSeat: draftPending.attackerSeat,
      seat: draftPending.defenderSeat,
      value,
      dieType: 'd6',
      turnNumber: draft.turnNumber,
    });
    return { ok: true, state: draft, events };
  }

  const attackerRoll = rollDie(rng, 6);
  events.push({
    type: 'DUEL_DIE_ROLLED',
    passiveId: draftPending.passiveId,
    role: 'attacker',
    defenderSeat: draftPending.defenderSeat,
    attackerSeat: draftPending.attackerSeat,
    seat: draftPending.attackerSeat,
    value: attackerRoll,
    dieType: 'd6',
    turnNumber: draft.turnNumber,
  });

  const defenderRoll = draftPending.defenderRoll;
  const defended = defenderRoll > attackerRoll;
  const effectType =
    draftPending.passiveId === 'sentry-strength-of-suns' ? 'pushBack' : 'sharedTile';

  events.push({
    type: 'PASSIVE_DEFENSE',
    passiveId: draftPending.passiveId,
    defenderSeat: draftPending.defenderSeat,
    attackerSeat: draftPending.attackerSeat,
    victimTokenId: draftPending.victimTokenId,
    attackerTokenId: draftPending.attackerTokenId,
    defenderRoll,
    attackerRoll,
    defended,
    effectType,
    ringIndex:
      getRingGlobalIndex(draftPending.attackerSeat, draftPending.toProgress) ?? 0,
    victimProgress: draftPending.victimProgress,
  });

  const ctx: MoveResolutionContext = {
    toProgress: draftPending.toProgress,
    candidates: draftPending.queue,
    capturedVictims: draftPending.capturedVictims,
    mindHexSourceSeat: draftPending.mindHexSourceSeat,
    passiveDefended: defended,
  };
  draft.pendingDice = null;

  if (defended) {
    if (draftPending.passiveId === 'sentry-strength-of-suns') {
      const attackerToken = findToken(draft, draftPending.attackerTokenId);
      const pushedTo = Math.max(0, draftPending.toProgress - 1);
      if (attackerToken && pushedTo !== draftPending.toProgress) {
        attackerToken.progress = pushedTo;
        events.push({
          type: 'TOKEN_PUSHED_BACK',
          seat: draftPending.attackerSeat,
          tokenId: draftPending.attackerTokenId,
          fromProgress: draftPending.toProgress,
          toProgress: pushedTo,
          path: [pushedTo],
        });
        removeTokenStatuses(draft, draftPending.attackerTokenId, 'tokenMoved', events, [
          'sharedTileProtection',
        ]);
      }
      ctx.candidates = [];
      return finalizeMoveResolution(
        draft,
        draftPending.attackerSeat,
        draftPending.attackerTokenId,
        ctx,
        events,
      );
    }

    addStatusEffect(
      draft,
      {
        type: 'sharedTileProtection',
        targetSeat: draftPending.defenderSeat,
        targetTokenId: draftPending.victimTokenId,
        secondaryTokenId: draftPending.attackerTokenId,
        sourceSeat: draftPending.defenderSeat,
        focusTokenId: draftPending.victimTokenId,
        silent: true,
      },
      events,
    );
    return continueMoveResolution(
      draft,
      draftPending.attackerSeat,
      draftPending.attackerTokenId,
      ctx,
      events,
    );
  }

  const victimToken = findToken(draft, draftPending.victimTokenId);
  if (victimToken && victimToken.progress >= 0) {
    victimToken.progress = -1;
    removeTokenStatuses(draft, draftPending.victimTokenId, 'captured', events);
    ctx.capturedVictims.push({
      tokenId: draftPending.victimTokenId,
      seat: draftPending.defenderSeat,
      fromProgress: draftPending.victimProgress,
    });
    const victimPlayer = draft.players[draftPending.defenderSeat];
    if (victimPlayer?.factionId === 'scarlet' && ctx.mindHexSourceSeat === null) {
      ctx.mindHexSourceSeat = draftPending.defenderSeat;
    }
  }

  return continueMoveResolution(
    draft,
    draftPending.attackerSeat,
    draftPending.attackerTokenId,
    ctx,
    events,
  );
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
    return errorResult(
      'SKILL_WRONG_PHASE',
      `${definition.name} cannot be used right now.`,
    );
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
  resetDiceState(draft);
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
  resetDiceState(draft);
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
    return errorResult(
      'INVALID_ACTION',
      'That skill does not belong to the active player.',
    );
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
    return {
      ok: false,
      code: handlerValidation.code,
      message: handlerValidation.message,
    };
  }
  const result = handler.apply(handlerContext);
  events.push(...result.events);

  const nextState = result.state;
  nextState.pendingSkill = null;
  nextState.phase = result.followUpPendingDice ? 'pendingDice' : 'roll';
  resetDiceState(nextState);
  nextState.pendingDice = result.followUpPendingDice ?? null;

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
      return handleMoveToken(state, action.tokenId);
    case 'ROLL_PENDING_DICE':
      return handleRollPendingDice(state, rng);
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
