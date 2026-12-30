import { FINISH_PROGRESS, LANE_START_PROGRESS } from '../board/geometry';
import { FACTIONS, type FactionId } from '../../config/factions';
import { getSkillDefinition } from '../skills/config';
import { getStatusEffectDefinition, type StatusEffectType } from '../status/statusConfig';
import type { ActiveSkillType, SkillDefinition } from '../skills/types';
import {
  computeValidMoves,
  findToken,
  getActivePlayer,
  getActiveSeat,
  progressScoreOf,
  tokenCountFinished,
} from './moves';
import { getSkillTokenCandidates, getSkillTargetCandidates } from './skillTargets';
import { getPlayerStatuses, hasPlayerStatus } from './statuses';
import type {
  DieType,
  GameState,
  PlayerState,
  Seat,
  TokenState,
  ValidMove,
} from './types';

export { getActivePlayer, getActiveSeat };

export type TokenStatusKind = 'base' | 'track' | 'homeLane' | 'finished';

export interface TokenEffectStatus {
  id: StatusEffectType;
  label: string;
  detail: string;
  color: string;
}

export interface TokenStatus {
  kind: TokenStatusKind;
  label: string;
  detail: string;
  progressPercent: number;
  effects: TokenEffectStatus[];
}

const TOKEN_EFFECT_TEXT: Partial<
  Record<StatusEffectType, { label: string; detail: string }>
> = {
  luckHex: { label: 'Luck Hex', detail: 'Next move uses smaller of 2 D6' },
  twistingHex: { label: 'Twisting Hex', detail: 'Next move goes backward' },
  stunned: { label: 'Stunned', detail: 'Move attempt consumes the roll' },
  mjolnirFlight: { label: 'Mjolnir Flight', detail: 'Next move adds D3' },
  sharedTileProtection: { label: 'Shared Tile', detail: 'Protected from stomp' },
  stompShield: { label: 'Stomp Shield', detail: 'Cannot be stomped until it moves' },
  chained: { label: 'Ghostly Chains', detail: 'Next move is 2 squares shorter' },
  disarmed: { label: 'Gale Force', detail: 'Cannot capture on next move' },
};

export function getTokenStatus(state: GameState, token: TokenState): TokenStatus {
  const effects: TokenEffectStatus[] = [];
  const seen = new Set<StatusEffectType>();
  for (const status of state.statusEffects) {
    if (status.targetTokenId !== token.id && status.secondaryTokenId !== token.id) {
      continue;
    }
    const text = TOKEN_EFFECT_TEXT[status.type];
    if (!text || seen.has(status.type)) continue;
    seen.add(status.type);
    effects.push({
      id: status.type,
      label: text.label,
      detail: text.detail,
      color: getStatusEffectDefinition(status.type).color,
    });
  }

  if (token.progress < 0) {
    return {
      kind: 'base',
      label: 'In base',
      detail: 'Roll a 6 to deploy',
      progressPercent: 0,
      effects,
    };
  }
  if (token.progress >= FINISH_PROGRESS) {
    return {
      kind: 'finished',
      label: 'Home',
      detail: 'Safely finished',
      progressPercent: 100,
      effects,
    };
  }
  if (token.progress >= LANE_START_PROGRESS) {
    const remaining = FINISH_PROGRESS - token.progress;
    return {
      kind: 'homeLane',
      label: 'Home lane',
      detail: `${remaining} ${remaining === 1 ? 'step' : 'steps'} to finish`,
      progressPercent: Math.round((token.progress / FINISH_PROGRESS) * 100),
      effects,
    };
  }
  return {
    kind: 'track',
    label: 'On track',
    detail: `${token.progress} / 50 steps`,
    progressPercent: Math.round((token.progress / FINISH_PROGRESS) * 100),
    effects,
  };
}

export interface PlayerEffectStatus {
  type: StatusEffectType;
  label: string;
  detail: string;
  color: string;
}

export function getPlayerEffectStatuses(
  state: GameState,
  seat: Seat,
): PlayerEffectStatus[] {
  return getPlayerStatuses(state, seat).map((status) => {
    const definition = getStatusEffectDefinition(status.type);
    return {
      type: status.type,
      label: definition.name,
      detail: definition.description,
      color: definition.color,
    };
  });
}

export function getValidMovesForState(state: GameState): ValidMove[] {
  if (state.phase !== 'move' || state.dice === null) return [];
  return computeValidMoves(
    state,
    getActiveSeat(state),
    state.dice,
    state.diceBase ?? state.dice,
  );
}

export interface RollDiePreview {
  dieType: DieType;
  doomPassive: boolean;
  mindHexCurse: boolean;
}

/** Counts a player's tokens that are on the board (outside base, not finished). */
export function countTokensOnBoard(player: PlayerState): number {
  return player.tokens.filter(
    (token) => token.progress >= 0 && token.progress < FINISH_PROGRESS,
  ).length;
}

/**
 * Single source of truth for Doom's THERE IS ONLY DOOM! activation.
 * Evaluated before the dice roll: active only when Doom is the rolling player,
 * has exactly one token outside base, and is not cursed by Mind Hex (which
 * forces the roll to D4 and replaces the D6 + D2 roll).
 */
export function isDoomPassiveActive(state: GameState, seat: Seat): boolean {
  const player = state.players[seat];
  if (!player || player.factionId !== 'doom') return false;
  if (hasPlayerStatus(state, seat, 'd4NextRoll')) return false;
  return countTokensOnBoard(player) === 1;
}

export function getNextRollDiePreview(state: GameState, seat: Seat): RollDiePreview {
  const player = state.players[seat];
  if (!player) return { dieType: 'd6', doomPassive: false, mindHexCurse: false };
  const mindHexCurse = hasPlayerStatus(state, seat, 'd4NextRoll');
  if (mindHexCurse) {
    return { dieType: 'd4', doomPassive: false, mindHexCurse: true };
  }
  if (isDoomPassiveActive(state, seat)) {
    return { dieType: 'd6', doomPassive: true, mindHexCurse: false };
  }
  return { dieType: 'd6', doomPassive: false, mindHexCurse: false };
}

export interface PassiveActivation {
  active: boolean;
  /** Short status label, e.g. `Active` / `Inactive`. */
  label: string;
  /** Human readable reason / condition description. */
  detail: string;
}

/**
 * Live activation state for a player's passive, used by the HUD so the passive
 * indicator reflects whether it will actually fire on the next roll.
 * Doom's passive is conditional (exactly one token outside base, no D4 curse);
 * the other passives are triggered by events and stay armed.
 */
export function getPassiveActivation(state: GameState, seat: Seat): PassiveActivation {
  const player = state.players[seat];
  if (!player) {
    return { active: false, label: 'Inactive', detail: 'No active player.' };
  }
  if (player.factionId !== 'doom') {
    return {
      active: true,
      label: 'Active',
      detail: 'Triggers automatically when its condition is met.',
    };
  }
  if (hasPlayerStatus(state, seat, 'd4NextRoll')) {
    return {
      active: false,
      label: 'Inactive',
      detail: 'Mind Hex overrides this roll to D4.',
    };
  }
  const onBoard = countTokensOnBoard(player);
  if (onBoard === 1) {
    return {
      active: true,
      label: 'Active',
      detail: 'Exactly one token outside base — next roll is D6 + D2.',
    };
  }
  return {
    active: false,
    label: 'Inactive',
    detail: `Requires exactly one token outside base (${onBoard} outside).`,
  };
}

/**
 * Returns the single legal token move when auto play may resolve it without a
 * player decision. Only applies to plain movement (never skills or Luck Hex
 * extra rolls) and only when exactly one move exists.
 */
export function getSingleAutoMove(state: GameState): ValidMove | null {
  if (state.phase !== 'move') return null;
  const moves = getValidMovesForState(state);
  if (moves.length !== 1) return null;
  const move = moves[0]!;
  // Luck Hex extra rolls and STUN move attempts always stay deliberate manual
  // interactions.
  if (move.pendingLuckHex || move.pendingStun) return null;
  return move;
}

export type SkillUnavailableReason =
  'game-over' | 'not-active' | 'phase' | 'gauge' | 'no-targets';

export interface SkillAvailability {
  available: boolean;
  definition: SkillDefinition;
  gauge: number;
  cost: number;
  reason: SkillUnavailableReason | null;
  message: string;
}

export function getSkillAvailability(
  state: GameState,
  seat: Seat,
  skillType: ActiveSkillType,
): SkillAvailability {
  const player = state.players[seat];
  if (!player) {
    const fallback = getSkillDefinition('doom', skillType);
    return {
      available: false,
      definition: fallback,
      gauge: 0,
      cost: fallback.gaugeCost,
      reason: 'not-active',
      message: 'No player controls this faction.',
    };
  }
  const definition = getSkillDefinition(player.factionId, skillType);
  const gauge = player.gauge;
  const cost = definition.gaugeCost;

  if (state.phase === 'gameOver') {
    return {
      available: false,
      definition,
      gauge,
      cost,
      reason: 'game-over',
      message: 'The match has ended.',
    };
  }
  if (getActiveSeat(state) !== seat) {
    return {
      available: false,
      definition,
      gauge,
      cost,
      reason: 'not-active',
      message: `Wait for ${FACTIONS[player.factionId].name}'s turn.`,
    };
  }
  if (!definition.allowedPhases.includes(state.phase)) {
    const message =
      state.phase === 'skillTarget'
        ? 'Finish or cancel the current skill targeting first.'
        : `${definition.name} can only be activated before rolling.`;
    return {
      available: false,
      definition,
      gauge,
      cost,
      reason: 'phase',
      message,
    };
  }
  if (gauge < cost) {
    return {
      available: false,
      definition,
      gauge,
      cost,
      reason: 'gauge',
      message: `${definition.name} needs ${cost} Gauge ${cost === 1 ? 'bar' : 'bars'} — you have ${gauge}.`,
    };
  }
  const candidates =
    definition.targetType === 'enemyPlayer'
      ? getSkillTargetCandidates(state, seat, definition).seats
      : getSkillTokenCandidates(state, seat, definition);
  if (candidates.length === 0) {
    return {
      available: false,
      definition,
      gauge,
      cost,
      reason: 'no-targets',
      message: `${definition.name} has no valid targets right now.`,
    };
  }
  return {
    available: true,
    definition,
    gauge,
    cost,
    reason: null,
    message: `${definition.name} is ready.`,
  };
}

export interface PlayerSummary {
  seat: Seat;
  player: PlayerState;
  tokensFinished: number;
  progressPercent: number;
  progressScore: number;
  isActive: boolean;
}

export function getPlayerSummaries(state: GameState): PlayerSummary[] {
  return state.order
    .map((seat) => state.players[seat])
    .filter((player): player is PlayerState => player !== null)
    .map((player) => {
      const finished = tokenCountFinished(player);
      const score = progressScoreOf(player);
      return {
        seat: player.seat,
        player,
        tokensFinished: finished,
        progressPercent: Math.round(
          (score / (FINISH_PROGRESS * player.tokens.length)) * 100,
        ),
        progressScore: score,
        isActive: getActiveSeat(state) === player.seat && state.phase !== 'gameOver',
      };
    });
}

export function getRankingsForState(state: GameState): PlayerSummary[] {
  return getPlayerSummaries(state).sort((a, b) => {
    if (b.tokensFinished !== a.tokensFinished) return b.tokensFinished - a.tokensFinished;
    if (b.progressScore !== a.progressScore) return b.progressScore - a.progressScore;
    if (b.player.stats.captures !== a.player.stats.captures) {
      return b.player.stats.captures - a.player.stats.captures;
    }
    return a.seat - b.seat;
  });
}

export type SkillTargetOptionTarget =
  { kind: 'token'; tokenId: string } | { kind: 'player'; seat: Seat };

export interface SkillTargetOption {
  target: SkillTargetOptionTarget;
  factionId: FactionId;
  title: string;
  subtitle: string;
  seat: Seat;
}

export function getSkillTargetOptions(state: GameState): SkillTargetOption[] {
  if (state.phase !== 'skillTarget' || !state.pendingSkill) return [];
  const pending = state.pendingSkill;
  const owner = state.players[pending.seat];
  if (!owner) return [];
  const definition = getSkillDefinition(owner.factionId, pending.skillType);
  const candidates = getSkillTargetCandidates(state, pending.seat, definition);
  const options: SkillTargetOption[] = [];

  if (definition.targetType === 'enemyPlayer') {
    for (const seat of candidates.seats) {
      const player = state.players[seat];
      if (!player) continue;
      const faction = FACTIONS[player.factionId];
      const onBoard = player.tokens.filter(
        (token) => token.progress >= 0 && token.progress < FINISH_PROGRESS,
      ).length;
      const finished = tokenCountFinished(player);
      options.push({
        target: { kind: 'player', seat },
        factionId: player.factionId,
        seat,
        title: faction.name,
        subtitle: `${faction.heroSubtitle} · ${finished}/4 home · ${onBoard} on board · ${player.gauge}/3 Gauge`,
      });
    }
    return options;
  }

  for (const token of candidates.tokens) {
    const ownerPlayer = state.players[token.seat];
    if (!ownerPlayer) continue;
    const faction = FACTIONS[ownerPlayer.factionId];
    const status = getTokenStatus(state, token);
    const effects =
      status.effects.length > 0
        ? ` · ${status.effects.map((effect) => effect.label).join(', ')}`
        : '';
    options.push({
      target: { kind: 'token', tokenId: token.id },
      factionId: ownerPlayer.factionId,
      seat: token.seat,
      title: `${faction.name} · Token ${token.index + 1}`,
      subtitle: `${status.label} · ${status.detail}${effects}`,
    });
  }
  return options;
}

export function getSkillTargetTokenIds(state: GameState): string[] {
  if (state.phase !== 'skillTarget' || !state.pendingSkill) return [];
  const owner = state.players[state.pendingSkill.seat];
  if (!owner) return [];
  const definition = getSkillDefinition(owner.factionId, state.pendingSkill.skillType);
  if (definition.targetType === 'enemyPlayer') return [];
  return getSkillTokenCandidates(state, state.pendingSkill.seat, definition).map(
    (token) => token.id,
  );
}

export function getSkillTargetSeatIds(state: GameState): Seat[] {
  if (state.phase !== 'skillTarget' || !state.pendingSkill) return [];
  const owner = state.players[state.pendingSkill.seat];
  if (!owner) return [];
  const definition = getSkillDefinition(owner.factionId, state.pendingSkill.skillType);
  if (definition.targetType !== 'enemyPlayer') return [];
  return getSkillTargetCandidates(state, state.pendingSkill.seat, definition).seats;
}

export function getPendingSkillDefinition(state: GameState): SkillDefinition | null {
  if (state.phase !== 'skillTarget' || !state.pendingSkill) return null;
  const owner = state.players[state.pendingSkill.seat];
  if (!owner) return null;
  return getSkillDefinition(owner.factionId, state.pendingSkill.skillType);
}

export function getTokenBySkillTarget(
  state: GameState,
  tokenId: string,
): TokenState | null {
  return findToken(state, tokenId);
}
