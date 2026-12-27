import type { FactionId } from '../../config/factions';
import type { Seat } from '../board/geometry';
import type { StatusEffectType } from '../status/statusConfig';
import type { ParticipantType } from '../setup/participants';

export type { Seat, StatusEffectType, ParticipantType };

export type DieType = 'd3' | 'd4' | 'd6' | 'd8';
export type GamePhase = 'roll' | 'move' | 'skillTarget' | 'gameOver';
export type SkillType = 'passive' | 'active' | 'ultimate';
export type ActiveSkillType = Exclude<SkillType, 'passive'>;
export type SkillTargetType =
  | 'none'
  | 'enemyToken'
  | 'ownToken'
  | 'enemyPlayer'
  | 'upToEnemyTokens';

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
  dieType: DieType;
  hidden: boolean;
}

export interface GameState {
  matchId: string;
  playerCount: 2 | 3 | 4;
  order: Seat[];
  activeIndex: number;
  phase: GamePhase;
  dice: number | null;
  diceType: DieType | null;
  rollHidden: boolean;
  lastRoll: LastRoll | null;
  turnNumber: number;
  pendingSkill: PendingSkill | null;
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

export type GameEvent =
  | {
      type: 'DICE_ROLLED';
      seat: Seat;
      value: number;
      dieType: DieType;
      hidden: boolean;
      doomPassive: boolean;
      mindHexCurse: boolean;
      modifications: RollModification[];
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
      passiveId: 'sentry-strength-of-suns' | 'thor-might-of-asgardian';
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
  | 'NO_PENDING_SKILL';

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

export type GameAction =
  | GameActionRoll
  | GameActionMoveToken
  | GameActionBeginSkill
  | GameActionConfirmSkill
  | GameActionCancelSkill;

export type EngineResult = SuccessResult | ErrorResult;

export type Rng = (sides?: number) => number;

export function errorResult(code: GameErrorCode, message: string): ErrorResult {
  return { ok: false, code, message };
}

export function isGameOverState(state: GameState): boolean {
  return state.phase === 'gameOver';
}
