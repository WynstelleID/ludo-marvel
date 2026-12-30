import { FINISH_PROGRESS } from '../board/geometry';
import type { SkillDefinition } from '../skills/types';
import type { GameState, PendingSkill, Seat, TokenState } from './types';

function isEnemySeat(ownerSeat: Seat, seat: Seat): boolean {
  return ownerSeat !== seat;
}

/** Skills that move a target token backward: blocked by Vibranium Suit. */
const BACKWARD_SKILL_IDS = new Set([
  'doom-doombots',
  'scarlet-twisting-hex',
  'blackpanther-kinetic-claw',
  'ghostrider-spirit-storm',
]);

function tokenAllowedForSkill(
  token: TokenState,
  ownerSeat: Seat,
  definition: SkillDefinition,
  state?: GameState,
): boolean {
  const enemy = isEnemySeat(ownerSeat, token.seat);
  if (definition.targetType === 'ownToken') {
    if (token.seat !== ownerSeat) return false;
    return token.progress >= 0 && token.progress < FINISH_PROGRESS;
  }
  if (definition.targetType === 'upToOwnTokens') {
    if (token.seat !== ownerSeat) return false;
    return token.progress >= 0 && token.progress < FINISH_PROGRESS;
  }
  if (definition.targetType === 'ownAndEnemyTokens') {
    return token.progress >= 0 && token.progress < FINISH_PROGRESS;
  }

  if (!enemy) return false;

  if (state) {
    const victimFaction = state.players[token.seat]?.factionId;
    // Doctor Strange · MYSTIC WARD: enemy skills cannot target Strange tokens.
    if (victimFaction === 'strange') return false;
    // Black Panther · VIBRANIUM SUIT: immune to forced backward movement.
    if (victimFaction === 'blackpanther' && BACKWARD_SKILL_IDS.has(definition.id)) {
      return false;
    }
  }

  switch (definition.id) {
    case 'doom-doombots':
      return token.progress >= 1 && token.progress < FINISH_PROGRESS;
    case 'scarlet-luck-hex':
      return token.progress >= 0 && token.progress < FINISH_PROGRESS;
    case 'scarlet-twisting-hex':
      return token.progress >= 1 && token.progress < FINISH_PROGRESS;
    case 'sentry-shadow-of-the-void':
      return token.progress >= 0 && token.progress < FINISH_PROGRESS;
    case 'thor-thou-shalt-not-pass':
      return token.progress >= 0 && token.progress < FINISH_PROGRESS;
    case 'blackpanther-kinetic-claw':
      return token.progress >= 1 && token.progress < FINISH_PROGRESS;
    case 'ghostrider-ghostly-chains':
      return token.progress >= 0 && token.progress < FINISH_PROGRESS;
    case 'ghostrider-spirit-storm':
      return token.progress >= 1 && token.progress < FINISH_PROGRESS;
    case 'storm-gale-force':
      return token.progress >= 0 && token.progress < FINISH_PROGRESS;
    default:
      return token.progress >= 0 && token.progress < FINISH_PROGRESS;
  }
}

export function getSkillTokenCandidates(
  state: GameState,
  ownerSeat: Seat,
  definition: SkillDefinition,
): TokenState[] {
  if (
    definition.targetType !== 'enemyToken' &&
    definition.targetType !== 'ownToken' &&
    definition.targetType !== 'upToEnemyTokens' &&
    definition.targetType !== 'upToOwnTokens' &&
    definition.targetType !== 'ownAndEnemyTokens'
  ) {
    return [];
  }
  const candidates: TokenState[] = [];
  for (const seat of state.order) {
    const ownOnly =
      definition.targetType === 'ownToken' || definition.targetType === 'upToOwnTokens';
    if (ownOnly && seat !== ownerSeat) continue;
    if (
      (definition.targetType === 'enemyToken' ||
        definition.targetType === 'upToEnemyTokens') &&
      seat === ownerSeat
    ) {
      continue;
    }
    const player = state.players[seat];
    if (!player) continue;
    for (const token of player.tokens) {
      if (tokenAllowedForSkill(token, ownerSeat, definition, state)) {
        candidates.push(token);
      }
    }
  }
  return candidates;
}

export function getSkillSeatCandidates(
  state: GameState,
  ownerSeat: Seat,
  definition: SkillDefinition,
): Seat[] {
  if (definition.targetType !== 'enemyPlayer') return [];
  return state.order.filter((seat) => {
    if (seat === ownerSeat) return false;
    return Boolean(state.players[seat]);
  });
}

export interface SkillTargetCandidates {
  tokens: TokenState[];
  seats: Seat[];
}

export function getSkillTargetCandidates(
  state: GameState,
  ownerSeat: Seat,
  definition: SkillDefinition,
): SkillTargetCandidates {
  return {
    tokens: getSkillTokenCandidates(state, ownerSeat, definition),
    seats: getSkillSeatCandidates(state, ownerSeat, definition),
  };
}

export interface ValidatedSkillTargets {
  valid: boolean;
  message?: string;
  targetTokens: TokenState[];
  targetSeats: Seat[];
}

export function validateSkillTargets(
  state: GameState,
  pending: PendingSkill,
  definition: SkillDefinition,
  targetTokenIds: string[] | undefined,
  targetSeats: Seat[] | undefined,
): ValidatedSkillTargets {
  const tokenIds = targetTokenIds ?? [];
  const seats = targetSeats ?? [];
  const invalid = (message: string): ValidatedSkillTargets => ({
    valid: false,
    message,
    targetTokens: [],
    targetSeats: [],
  });

  if (new Set(tokenIds).size !== tokenIds.length) {
    return invalid('Each selected target must be a different token.');
  }
  if (new Set(seats).size !== seats.length) {
    return invalid('Each selected target must be a different player.');
  }

  const candidates = getSkillTargetCandidates(state, pending.seat, definition);
  const maxTargets = pending.maxTargets;
  const minTargets = pending.minTargets;

  if (definition.targetType === 'enemyPlayer') {
    if (tokenIds.length > 0) return invalid('This skill targets a player, not a token.');
    if (seats.length < minTargets || seats.length > maxTargets) {
      return invalid(
        `This skill requires ${minTargets === maxTargets ? minTargets : `between ${minTargets} and ${maxTargets}`} enemy player target${maxTargets === 1 ? '' : 's'}.`,
      );
    }
    const allowedSeats = new Set(candidates.seats);
    if (seats.some((seat) => !allowedSeats.has(seat))) {
      return invalid('That player is not a valid target for this skill.');
    }
    return { valid: true, targetTokens: [], targetSeats: [...seats] };
  }

  if (seats.length > 0) return invalid('This skill targets tokens, not a player.');
  if (tokenIds.length < minTargets || tokenIds.length > maxTargets) {
    return invalid(
      `Select ${minTargets === maxTargets ? minTargets : `between ${minTargets} and ${maxTargets}`} valid token target${maxTargets === 1 ? '' : 's'}.`,
    );
  }
  const allowedTokens = new Map(candidates.tokens.map((token) => [token.id, token]));
  const targetTokens: TokenState[] = [];
  for (const tokenId of tokenIds) {
    const token = allowedTokens.get(tokenId);
    if (!token) {
      return invalid('That token is not a valid target for this skill.');
    }
    targetTokens.push(token);
  }
  if (definition.targetType === 'ownAndEnemyTokens') {
    const ownCount = targetTokens.filter((token) => token.seat === pending.seat).length;
    const enemyCount = targetTokens.length - ownCount;
    if (ownCount !== 1 || enemyCount !== 1) {
      return invalid('Select one of your own tokens and one enemy token.');
    }
  }
  return { valid: true, targetTokens, targetSeats: [] };
}
