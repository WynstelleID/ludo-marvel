import type { FactionId } from '../../config/factions';
import type { Seat } from '../board/geometry';
import type { StatusEffectType } from '../status/statusConfig';
import type { ParticipantType } from '../setup/participants';

export type { Seat, StatusEffectType, ParticipantType };

export type DieType = 'd2' | 'd3' | 'd4' | 'd6';
export type GamePhase = 'roll' | 'move' | 'skillTarget' | 'pendingDice' | 'gameOver';
export type SkillType = 'passive' | 'active' | 'ultimate';
export type ActiveSkillType = Exclude<SkillType, 'passive'>;
export type SkillTargetType =
  | 'none'
  | 'enemyToken'
  | 'ownToken'
  | 'enemyPlayer'
  | 'upToEnemyTokens'
  | 'upToOwnTokens'
  | 'ownAndEnemyTokens';

export interface DiceBonus {
  dieType: 'd2';
  value: number;
}

export interface PendingLuckHex {
  kind: 'luckHex';
  tokenId: string;
  seat: Seat;
}

export interface PendingMjolnirFlight {
  kind: 'mjolnirFlight';
  tokenId: string;
  seat: Seat;
}

export interface PendingDoomBonus {
  kind: 'doomBonus';
  seat: Seat;
  baseValue: number;
}

export interface PendingDefenseDuel {
  kind: 'defenseDuel';
  passiveId: DefensePassiveId;
  defenderSeat: Seat;
  attackerSeat: Seat;
  attackerTokenId: string;
  victimTokenId: string;
  victimProgress: number;
  toProgress: number;
  defenderRoll: number | null;
  attackerRoll: number | null;
  queue: TokenVictim[];
  capturedVictims: TokenVictim[];
  mindHexSourceSeat: Seat | null;
}

export type PendingDice =
  PendingLuckHex | PendingMjolnirFlight | PendingDefenseDuel | PendingDoomBonus;

export function getPendingDiceActorSeat(pending: PendingDice): Seat {
  if (
    pending.kind === 'luckHex' ||
    pending.kind === 'mjolnirFlight' ||
    pending.kind === 'doomBonus'
  ) {
    return pending.seat;
  }
  return pending.defenderRoll === null ? pending.defenderSeat : pending.attackerSeat;
}

export interface PendingSkill {
  skillId: string;
  skillType: ActiveSkillType;
  seat: Seat;
  gaugeCost: number;
  targetType: SkillTargetType;
  minTargets: number;
  maxTargets: number;
  rollLimit: number | null;
}

export interface TokenState {
  id: string;
  seat: Seat;
  index: 0 | 1 | 2 | 3;
  progress: number;
}

export interface ActiveStatusEffect {
  id: string;
  type: StatusEffectType;
  targetSeat: Seat;
  targetTokenId?: string;
  secondaryTokenId?: string;
  sourceSeat?: Seat;
  sourceSkillId?: string;
  createdTurn: number;
  data?: {
    extraRoll?: number;
    bonusRoll?: number;
  };
}

export interface PlayerStats {
  captures: number;
  finished: number;
}

export interface PlayerState {
  seat: Seat;
  factionId: FactionId;
  name: string;
  participantType: ParticipantType;
  tokens: TokenState[];
  gauge: number;
  stats: PlayerStats;
}

export interface PlayerRanking {
  seat: Seat;
  factionId: FactionId;
  rank: number;
  tokensFinished: number;
  progressScore: number;
  captures: number;
}

export interface LastRoll {
  seat: Seat;
  value: number;
  baseValue: number;
  dieType: DieType;
  bonus: DiceBonus | null;
  hidden: boolean;
}

export interface GameState {
  matchId: string;
  playerCount: 2 | 3 | 4;
  order: Seat[];
  activeIndex: number;
  phase: GamePhase;
  dice: number | null;
  diceBase: number | null;
  diceType: DieType | null;
  diceBonus: DiceBonus | null;
  rollHidden: boolean;
  lastRoll: LastRoll | null;
  turnNumber: number;
  pendingSkill: PendingSkill | null;
  pendingDice: PendingDice | null;
  skillRollCache: Record<string, number>;
  statusEffects: ActiveStatusEffect[];
  nextStatusId: number;
  players: Record<Seat, PlayerState | null>;
  winnerSeat: Seat | null;
  rankings: PlayerRanking[];
}

export interface ValidMove {
  tokenId: string;
  fromProgress: number;
  toProgress: number;
  path: number[];
  exitsBase: boolean;
  reverse?: boolean;
  pendingLuckHex?: boolean;
  /** Selecting this move consumes the roll to break STUN without moving. */
  pendingStun?: boolean;
}

export interface TokenVictim {
  tokenId: string;
  seat: Seat;
  fromProgress: number;
}

export interface RollModification {
  tokenId: string;
  type: 'luckHex' | 'mjolnirFlight';
  dieType: DieType;
  value: number;
}

export type GaugeReason = 'stomp' | 'shadowOfVoid' | 'activeSkill' | 'ultimateSkill';

export type DefensePassiveId = 'sentry-strength-of-suns' | 'thor-might-of-asgardian';

export type GameEvent =
  | {
      type: 'DICE_ROLLED';
      seat: Seat;
      value: number;
      baseValue: number;
      dieType: DieType;
      bonus: DiceBonus | null;
      hidden: boolean;
      doomPassive: boolean;
      mindHexCurse: boolean;
      /** True when Doom's D2 bonus still requires a manual roll. */
      bonusPending?: boolean;
      modifications: RollModification[];
      turnNumber: number;
    }
  | {
      type: 'DICE_BONUS_ROLLED';
      seat: Seat;
      baseValue: number;
      bonus: DiceBonus;
      value: number;
      hidden: boolean;
      turnNumber: number;
    }
  | {
      type: 'LUCK_HEX_ROLL_REQUIRED';
      seat: Seat;
      tokenId: string;
      turnNumber: number;
    }
  | {
      type: 'LUCK_HEX_ROLLED';
      seat: Seat;
      tokenId: string;
      originalValue: number;
      additionalValue: number;
      movementValue: number;
      turnNumber: number;
    }
  | {
      type: 'MJOLNIR_FLIGHT_ROLLED';
      seat: Seat;
      tokenId: string;
      value: number;
      dieType: 'd3';
      turnNumber: number;
    }
  | {
      type: 'DUEL_DIE_ROLLED';
      passiveId: DefensePassiveId;
      role: 'defender' | 'attacker';
      defenderSeat: Seat;
      attackerSeat: Seat;
      seat: Seat;
      value: number;
      dieType: 'd6';
      turnNumber: number;
    }
  | {
      type: 'SKILL_DICE_ROLLED';
      seat: Seat;
      factionId: FactionId;
      skillId: string;
      skillName: string;
      value: number;
      dieType: 'd4';
      turnNumber: number;
    }
  | {
      type: 'TOKEN_MOVED';
      seat: Seat;
      tokenId: string;
      fromProgress: number;
      toProgress: number;
      path: number[];
      exitsBase: boolean;
    }
  | {
      type: 'TOKENS_CAPTURED';
      seat: Seat;
      tokenId: string;
      victims: TokenVictim[];
      ringIndex: number;
    }
  | {
      type: 'TOKEN_FINISHED';
      seat: Seat;
      tokenId: string;
    }
  | {
      type: 'NO_VALID_MOVES';
      seat: Seat;
      value: number;
      hidden: boolean;
    }
  | {
      type: 'EXTRA_TURN';
      seat: Seat;
      value: number;
      hidden: boolean;
      reason: 'six' | 'stomp' | 'finish';
    }
  | {
      type: 'TURN_ENDED';
      seat: Seat;
    }
  | {
      type: 'TURN_STARTED';
      seat: Seat;
      isExtraTurn: boolean;
    }
  | {
      type: 'TURN_SKIPPED';
      seat: Seat;
    }
  | {
      type: 'SKILL_ACTIVATED';
      seat: Seat;
      factionId: FactionId;
      skillId: string;
      name: string;
      skillType: ActiveSkillType;
      gaugeCost: number;
      animationId: string;
      audioHandler: string;
      effectDuration: number;
      targetTokenIds?: string[];
      targetSeats?: Seat[];
    }
  | {
      type: 'SKILL_ULTIMATE_ENDED';
      seat: Seat;
      factionId: FactionId;
      skillId: string;
      name: string;
    }
  | {
      type: 'GAUGE_CHANGED';
      seat: Seat;
      delta: number;
      gauge: number;
      reason: GaugeReason;
    }
  | {
      type: 'STATUS_APPLIED';
      statusId: string;
      effectType: StatusEffectType;
      sourceSeat?: Seat;
      targetSeat?: Seat;
      targetTokenId?: string;
      secondaryTokenId?: string;
      sourceSkillId?: string;
      focusTokenId?: string;
      silent?: boolean;
    }
  | {
      type: 'STATUS_REMOVED';
      statusId: string;
      effectType: StatusEffectType;
      targetSeat?: Seat;
      targetTokenId?: string;
      reason: 'consumed' | 'expired' | 'captured' | 'tokenMoved' | 'cleaned';
      silent?: boolean;
    }
  | {
      type: 'PASSIVE_DEFENSE';
      passiveId: DefensePassiveId;
      defenderSeat: Seat;
      attackerSeat: Seat;
      victimTokenId: string;
      attackerTokenId: string;
      defenderRoll: number;
      attackerRoll: number;
      defended: boolean;
      effectType: 'pushBack' | 'sharedTile';
      ringIndex: number;
      victimProgress: number;
    }
  | {
      type: 'TOKEN_PUSHED_BACK';
      seat: Seat;
      tokenId: string;
      fromProgress: number;
      toProgress: number;
      path: number[];
    }
  | {
      type: 'STUN_CONSUMED';
      seat: Seat;
      tokenId: string;
      value: number;
      hidden: boolean;
      turnNumber: number;
    }
  | {
      type: 'SKILL_TOKEN_RETURNED';
      seat: Seat;
      targetSeat: Seat;
      tokenId: string;
      fromProgress: number;
    }
  | {
      type: 'GAME_OVER';
      winnerSeat: Seat;
      rankings: PlayerRanking[];
    };

export type GameErrorCode =
  | 'GAME_OVER'
  | 'WRONG_PHASE'
  | 'INVALID_ACTION'
  | 'INVALID_TOKEN'
  | 'INVALID_MOVE'
  | 'NO_DICE'
  | 'SKILL_NOT_AVAILABLE'
  | 'SKILL_WRONG_PHASE'
  | 'SKILL_INSUFFICIENT_GAUGE'
  | 'SKILL_TARGET_REQUIRED'
  | 'SKILL_NO_TARGETS'
  | 'INVALID_SKILL_TARGET'
  | 'NO_PENDING_SKILL'
  | 'NO_PENDING_DICE'
  | 'WRONG_DICE_ACTOR';

export interface GameError {
  code: GameErrorCode;
  message: string;
}

export interface ErrorResult extends GameError {
  ok: false;
}

export interface SuccessResult {
  ok: true;
  state: GameState;
  events: GameEvent[];
}

export interface GameActionRoll {
  type: 'ROLL';
}

export interface GameActionMoveToken {
  type: 'MOVE_TOKEN';
  tokenId: string;
}

export interface GameActionBeginSkill {
  type: 'BEGIN_SKILL';
  skillType: ActiveSkillType;
}

export interface GameActionConfirmSkill {
  type: 'CONFIRM_SKILL';
  targetTokenIds?: string[];
  targetSeats?: Seat[];
}

export interface GameActionCancelSkill {
  type: 'CANCEL_SKILL';
}

export interface GameActionRollPendingDice {
  type: 'ROLL_PENDING_DICE';
}

export type GameAction =
  | GameActionRoll
  | GameActionMoveToken
  | GameActionBeginSkill
  | GameActionConfirmSkill
  | GameActionCancelSkill
  | GameActionRollPendingDice;

export type EngineResult = SuccessResult | ErrorResult;

export type Rng = (sides?: number) => number;

export function errorResult(code: GameErrorCode, message: string): ErrorResult {
  return { ok: false, code, message };
}

export function isGameOverState(state: GameState): boolean {
  return state.phase === 'gameOver';
}
