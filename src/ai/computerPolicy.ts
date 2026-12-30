import {
  FINISH_PROGRESS,
  getRingGlobalIndex,
  isSafeRingIndex,
} from '../game/board/geometry';
import type { ComStrategy } from '../config/constants';
import {
  computeValidMoves,
  findCapturableTokens,
  findToken,
  progressScoreOf,
} from '../game/engine/moves';
import {
  getPendingSkillDefinition,
  getSkillAvailability,
  getSkillTargetOptions,
  type SkillTargetOption,
} from '../game/engine/selectors';
import type { ActiveSkillType, GameState, Seat, ValidMove } from '../game/engine/types';

export type ComputerRollDecision =
  { action: 'useSkill'; skillType: ActiveSkillType } | { action: 'roll' };

export interface ComputerPolicyOptions {
  /**
   * Gauge economy for the computer player.
   * - `save` (default): hold Gauge until the Ultimate is affordable.
   * - `aggressive`: spend Gauge on the Active skill as soon as it is available.
   */
  strategy?: ComStrategy;
  /**
   * Gauge threshold the computer keeps in reserve before spending on Active.
   * Defaults to the faction's Ultimate Gauge cost (3).
   */
  holdGaugeUntil?: number;
}

export function decideComputerRollAction(
  state: GameState,
  seat: Seat,
  skillUsedThisTurn = false,
  options: ComputerPolicyOptions = {},
): ComputerRollDecision {
  if (!skillUsedThisTurn) {
    const ultimate = getSkillAvailability(state, seat, 'ultimate');
    if (ultimate.available) return { action: 'useSkill', skillType: 'ultimate' };

    const strategy = options.strategy ?? 'save';
    if (strategy === 'save') {
      const holdGaugeUntil = options.holdGaugeUntil ?? ultimate.cost;
      const gauge = state.players[seat]?.gauge ?? 0;
      // Hold Gauge until the Ultimate is affordable; only the Ultimate is
      // allowed to spend once the threshold is reached.
      if (gauge < holdGaugeUntil) return { action: 'roll' };
    }

    const active = getSkillAvailability(state, seat, 'active');
    if (active.available) return { action: 'useSkill', skillType: 'active' };
  }
  return { action: 'roll' };
}

function nextOpponentSeat(state: GameState, ownerSeat: Seat): Seat | null {
  const startIndex = state.order.indexOf(ownerSeat);
  for (let offset = 1; offset <= state.order.length; offset += 1) {
    const seat = state.order[(startIndex + offset) % state.order.length];
    if (seat !== undefined && seat !== ownerSeat && state.players[seat]) {
      return seat;
    }
  }
  return null;
}

function targetOptionScore(
  option: SkillTargetOption,
  state: GameState,
  ownerSeat: Seat,
  ownTokenTarget: boolean,
): number {
  if (option.target.kind === 'player') {
    let score = 0;
    if (option.target.seat === nextOpponentSeat(state, ownerSeat)) score += 10000;
    const player = state.players[option.target.seat];
    if (player) {
      score += progressScoreOf(player) * 10;
      score += player.gauge * 30;
    }
    return score;
  }

  const token = findToken(state, option.target.tokenId);
  if (!token) return -Infinity;
  let score = token.progress * 10;
  if (!ownTokenTarget && token.progress >= 0) score += 40;
  if (token.progress < 0) score -= 25;
  if (ownTokenTarget && token.progress >= 0) score += 20;
  score -= token.index;
  return score;
}

export interface ComputerSkillTargets {
  targetTokenIds: string[];
  targetSeats: Seat[];
}

export function chooseComputerSkillTargets(
  state: GameState,
): ComputerSkillTargets | null {
  if (state.phase !== 'skillTarget' || !state.pendingSkill) return null;
  const definition = getPendingSkillDefinition(state);
  if (!definition) return null;
  const options = getSkillTargetOptions(state);
  if (options.length === 0) return null;

  const pending = state.pendingSkill;
  const ownTokenTarget =
    pending.targetType === 'ownToken' || pending.targetType === 'upToOwnTokens';
  const sorted = [...options].sort((a, b) => {
    const scoreDiff =
      targetOptionScore(b, state, pending.seat, ownTokenTarget) -
      targetOptionScore(a, state, pending.seat, ownTokenTarget);
    if (scoreDiff !== 0) return scoreDiff;
    return (a.target.kind === 'token' ? a.target.tokenId : `seat-${a.target.seat}`) >
      (b.target.kind === 'token' ? b.target.tokenId : `seat-${b.target.seat}`)
      ? 1
      : -1;
  });

  if (pending.targetType === 'ownAndEnemyTokens') {
    const own = sorted.find(
      (option) => option.target.kind === 'token' && option.seat === pending.seat,
    );
    const enemy = sorted.find(
      (option) => option.target.kind === 'token' && option.seat !== pending.seat,
    );
    if (!own || !enemy) return null;
    return {
      targetTokenIds: [
        (own.target as { kind: 'token'; tokenId: string }).tokenId,
        (enemy.target as { kind: 'token'; tokenId: string }).tokenId,
      ],
      targetSeats: [],
    };
  }

  const maxTargets = Math.min(pending.maxTargets, sorted.length);
  if (maxTargets < pending.minTargets || maxTargets <= 0) return null;
  const chosen =
    pending.targetType === 'enemyPlayer'
      ? sorted.slice(0, 1)
      : sorted.slice(0, maxTargets);

  const targetTokenIds: string[] = [];
  const targetSeats: Seat[] = [];
  for (const option of chosen) {
    if (option.target.kind === 'token') {
      targetTokenIds.push(option.target.tokenId);
    } else {
      targetSeats.push(option.target.seat);
    }
  }
  return { targetTokenIds, targetSeats };
}

export function scoreComputerMove(state: GameState, seat: Seat, move: ValidMove): number {
  // A STUN move attempt consumes the roll without moving: only pick it when no
  // other legal move exists.
  if (move.pendingStun) return -100000;
  let score = 0;
  if (move.toProgress === FINISH_PROGRESS) score += 10000;
  if (move.exitsBase) score += 220;
  if (move.toProgress >= 0 && move.toProgress <= 50) {
    const captures = findCapturableTokens(
      state,
      seat,
      move.toProgress,
      move.tokenId,
    ).length;
    score += captures * 1800;
    const ringIndex = getRingGlobalIndex(seat, move.toProgress);
    if (ringIndex !== null && isSafeRingIndex(ringIndex)) score += 45;
  }
  score += Math.max(0, move.toProgress) * 4;
  if (move.reverse) score -= 30;
  return score;
}

export function chooseComputerMove(state: GameState, seat: Seat): ValidMove | null {
  if (state.dice === null) return null;
  const moves = computeValidMoves(state, seat, state.dice, state.diceBase ?? state.dice);
  if (moves.length === 0) return null;
  return [...moves].sort((a, b) => {
    const diff = scoreComputerMove(state, seat, b) - scoreComputerMove(state, seat, a);
    if (diff !== 0) return diff;
    return a.tokenId.localeCompare(b.tokenId);
  })[0]!;
}
