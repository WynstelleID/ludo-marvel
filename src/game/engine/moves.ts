import {
  FINISH_PROGRESS,
  getRingGlobalIndex,
  isSafeRingIndex,
  TOKENS_PER_PLAYER,
} from '../board/geometry';
import { getTokenStatuses, hasTokenStatus } from './statuses';
import type {
  GameState,
  PlayerRanking,
  PlayerState,
  Seat,
  TokenState,
  TokenVictim,
  ValidMove,
} from './types';

export function getActiveSeat(state: GameState): Seat {
  const seat = state.order[state.activeIndex];
  if (seat === undefined) {
    throw new Error('Match has no active seat');
  }
  return seat;
}

export function getActivePlayer(state: GameState): PlayerState {
  const player = state.players[getActiveSeat(state)];
  if (!player) {
    throw new Error('Active seat has no player');
  }
  return player;
}

export function getPlayer(state: GameState, seat: Seat): PlayerState | null {
  return state.players[seat] ?? null;
}

export interface TokenMovementDice {
  value: number;
  reverse: boolean;
  luckHexPending: boolean;
  flightBonus: number;
  chained: boolean;
}

export function movementDiceForToken(
  state: GameState,
  token: TokenState,
  rolledDice: number,
): TokenMovementDice {
  const statuses = getTokenStatuses(state, token.id);
  let value = rolledDice;
  let luckHexPending = false;
  const luckHex = statuses.find((status) => status.type === 'luckHex');
  if (luckHex) {
    if (luckHex.data?.extraRoll !== undefined) {
      value = Math.min(value, luckHex.data.extraRoll);
    } else {
      luckHexPending = true;
    }
  }
  const flight = statuses.find((status) => status.type === 'mjolnirFlight');
  const flightBonus = flight?.data?.bonusRoll ?? 0;
  if (flightBonus) {
    value += flightBonus;
  }
  const chained = statuses.some((status) => status.type === 'chained');
  if (chained) {
    value = Math.max(1, value - 2);
  }
  const reverse = statuses.some((status) => status.type === 'twistingHex');
  return { value, reverse, luckHexPending, flightBonus, chained };
}

export function isTokenStunned(state: GameState, tokenId: string): boolean {
  return hasTokenStatus(state, tokenId, 'stunned');
}

export function buildTokenMove(
  token: TokenState,
  movementValue: number,
  reverse: boolean,
  canRelease: boolean,
): ValidMove | null {
  if (reverse && token.progress >= 0) {
    const target = Math.max(0, token.progress - movementValue);
    if (target === token.progress) return null;
    const path: number[] = [];
    for (let step = token.progress - 1; step >= target; step -= 1) {
      path.push(step);
    }
    return {
      tokenId: token.id,
      fromProgress: token.progress,
      toProgress: target,
      path,
      exitsBase: false,
      reverse: true,
    };
  }

  if (token.progress < 0) {
    if (!canRelease) return null;
    return {
      tokenId: token.id,
      fromProgress: -1,
      toProgress: 0,
      path: [0],
      exitsBase: true,
    };
  }

  const target = token.progress + movementValue;
  if (target > FINISH_PROGRESS) return null;

  const path: number[] = [];
  for (let step = token.progress + 1; step <= target; step += 1) {
    path.push(step);
  }
  return {
    tokenId: token.id,
    fromProgress: token.progress,
    toProgress: target,
    path,
    exitsBase: false,
  };
}

export function computeValidMoves(
  state: GameState,
  seat: Seat,
  dice: number,
  releaseValue = dice,
): ValidMove[] {
  const player = state.players[seat];
  if (!player || dice < 1) return [];
  // Storm · TAILWIND: Storm tokens deploy from base on a 5 or 6.
  const canRelease =
    player.factionId === 'storm' ? releaseValue >= 5 : releaseValue === 6;

  const moves: ValidMove[] = [];
  for (const token of player.tokens) {
    if (token.progress >= FINISH_PROGRESS) continue;
    if (isTokenStunned(state, token.id)) {
      // A stunned token can be chosen to "attempt to move": the roll is
      // consumed, STUN is removed and the token stays in place.
      moves.push({
        tokenId: token.id,
        fromProgress: token.progress,
        toProgress: token.progress,
        path: [],
        exitsBase: false,
        pendingStun: true,
      });
      continue;
    }

    const movement = movementDiceForToken(state, token, dice);

    if (movement.luckHexPending) {
      // The Luck Hex token needs a manual additional D6 roll before its move is
      // resolved. It is selectable when at least one possible additional result
      // still yields a legal move.
      const possibleValues = new Set<number>();
      for (let extra = 1; extra <= 6; extra += 1) {
        const base = Math.min(dice, extra) + movement.flightBonus;
        possibleValues.add(movement.chained ? Math.max(1, base - 2) : base);
      }
      let sample: ValidMove | null = null;
      for (const value of possibleValues) {
        const candidate = buildTokenMove(token, value, movement.reverse, canRelease);
        if (candidate) {
          sample = candidate;
          break;
        }
      }
      if (sample) {
        moves.push({ ...sample, pendingLuckHex: true });
      }
      continue;
    }

    const move = buildTokenMove(token, movement.value, movement.reverse, canRelease);
    if (move) moves.push(move);
  }
  return moves;
}

export function getValidMoves(state: GameState): ValidMove[] {
  if (state.phase !== 'move' || state.dice === null) return [];
  const seat = getActiveSeat(state);
  return computeValidMoves(state, seat, state.dice, state.diceBase ?? state.dice);
}

export function findCapturableTokens(
  state: GameState,
  movingSeat: Seat,
  toProgress: number,
  movingTokenId?: string,
  disarmedOverride?: boolean,
): TokenVictim[] {
  if (toProgress < 0 || toProgress > 50) return [];
  const targetRingIndex = getRingGlobalIndex(movingSeat, toProgress);
  if (targetRingIndex === null || isSafeRingIndex(targetRingIndex)) return [];
  // Storm · GALE FORCE: a disarmed token cannot capture on its next move.
  const disarmed =
    disarmedOverride ??
    (movingTokenId ? hasTokenStatus(state, movingTokenId, 'disarmed') : false);
  if (disarmed) return [];

  const victims: TokenVictim[] = [];
  for (const seat of state.order) {
    if (seat === movingSeat) continue;
    const player = state.players[seat];
    if (!player) continue;
    for (const token of player.tokens) {
      if (token.progress < 0 || token.progress > 50) continue;
      if (getRingGlobalIndex(seat, token.progress) === targetRingIndex) {
        // Any token protected by a Stomp Shield (Mystic Shield / Eye of the
        // Storm) cannot be stomped until it moves.
        if (hasTokenStatus(state, token.id, 'stompShield')) continue;
        victims.push({
          tokenId: token.id,
          seat,
          fromProgress: token.progress,
        });
      }
    }
  }
  return victims;
}

export function progressScoreOf(player: PlayerState): number {
  return player.tokens.reduce((sum, token) => sum + Math.max(0, token.progress), 0);
}

export function computeRankings(state: GameState): PlayerRanking[] {
  const entries = state.order
    .map((seat) => {
      const player = state.players[seat];
      if (!player) return null;
      return {
        seat,
        factionId: player.factionId,
        tokensFinished: player.tokens.filter((token) => token.progress >= FINISH_PROGRESS)
          .length,
        progressScore: progressScoreOf(player),
        captures: player.stats.captures,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  entries.sort((a, b) => {
    if (state.winnerSeat !== null) {
      if (a.seat === state.winnerSeat && b.seat !== state.winnerSeat) return -1;
      if (b.seat === state.winnerSeat && a.seat !== state.winnerSeat) return 1;
    }
    if (b.tokensFinished !== a.tokensFinished) return b.tokensFinished - a.tokensFinished;
    if (b.progressScore !== a.progressScore) return b.progressScore - a.progressScore;
    if (b.captures !== a.captures) return b.captures - a.captures;
    return a.seat - b.seat;
  });

  return entries.map((entry, index) => ({
    seat: entry.seat,
    factionId: entry.factionId,
    rank: index + 1,
    tokensFinished: entry.tokensFinished,
    progressScore: entry.progressScore,
    captures: entry.captures,
  }));
}

export function tokenCountFinished(player: PlayerState): number {
  return player.tokens.filter((token) => token.progress >= FINISH_PROGRESS).length;
}

export function allTokensFinished(player: PlayerState): boolean {
  return player.tokens.every((token) => token.progress >= FINISH_PROGRESS);
}

export function findToken(state: GameState, tokenId: string): TokenState | null {
  for (const seat of state.order) {
    const player = state.players[seat];
    if (!player) continue;
    const token = player.tokens.find((candidate) => candidate.id === tokenId);
    if (token) return token;
  }
  return null;
}

export function hasAllTokensInBase(player: PlayerState): boolean {
  return player.tokens.every((token) => token.progress < 0);
}

export { TOKENS_PER_PLAYER };
