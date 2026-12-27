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
}

export function movementDiceForToken(
  state: GameState,
  token: TokenState,
  rolledDice: number,
): TokenMovementDice {
  const statuses = getTokenStatuses(state, token.id);
  let value = rolledDice;
  const luckHex = statuses.find((status) => status.type === 'luckHex');
  if (luckHex?.data?.extraRoll !== undefined) {
    value = Math.min(value, luckHex.data.extraRoll);
  }
  const flight = statuses.find((status) => status.type === 'mjolnirFlight');
  if (flight?.data?.bonusRoll !== undefined) {
    value += flight.data.bonusRoll;
  }
  const reverse = statuses.some((status) => status.type === 'twistingHex');
  return { value, reverse };
}

export function isTokenDisabled(state: GameState, tokenId: string): boolean {
  return hasTokenStatus(state, tokenId, 'disabledOneTurn');
}

export function computeValidMoves(
  state: GameState,
  seat: Seat,
  dice: number,
): ValidMove[] {
  const player = state.players[seat];
  if (!player || dice < 1) return [];

  const moves: ValidMove[] = [];
  for (const token of player.tokens) {
    if (token.progress >= FINISH_PROGRESS) continue;
    if (isTokenDisabled(state, token.id)) continue;

    const movement = movementDiceForToken(state, token, dice);

    if (movement.reverse && token.progress >= 0) {
      const target = Math.max(0, token.progress - movement.value);
      if (target === token.progress) continue;
      const path: number[] = [];
      for (let step = token.progress - 1; step >= target; step -= 1) {
        path.push(step);
      }
      moves.push({
        tokenId: token.id,
        fromProgress: token.progress,
        toProgress: target,
        path,
        exitsBase: false,
        reverse: true,
      });
      continue;
    }

    if (token.progress < 0) {
      if (movement.value === 6) {
        moves.push({
          tokenId: token.id,
          fromProgress: -1,
          toProgress: 0,
          path: [0],
          exitsBase: true,
        });
      }
      continue;
    }

    const target = token.progress + movement.value;
    if (target > FINISH_PROGRESS) continue;

    const path: number[] = [];
    for (let step = token.progress + 1; step <= target; step += 1) {
      path.push(step);
    }
    moves.push({
      tokenId: token.id,
      fromProgress: token.progress,
      toProgress: target,
      path,
      exitsBase: false,
    });
  }
  return moves;
}

export function findCapturableTokens(
  state: GameState,
  movingSeat: Seat,
  toProgress: number,
): TokenVictim[] {
  if (toProgress < 0 || toProgress > 50) return [];
  const targetRingIndex = getRingGlobalIndex(movingSeat, toProgress);
  if (targetRingIndex === null || isSafeRingIndex(targetRingIndex)) return [];

  const victims: TokenVictim[] = [];
  for (const seat of state.order) {
    if (seat === movingSeat) continue;
    const player = state.players[seat];
    if (!player) continue;
    for (const token of player.tokens) {
      if (token.progress < 0 || token.progress > 50) continue;
      if (getRingGlobalIndex(seat, token.progress) === targetRingIndex) {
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
