import type { FactionId } from '../../config/factions';
import type { StatusEffectType } from '../status/statusConfig';
import type {
  ActiveSkillType,
  GameError,
  GameEvent,
  GamePhase,
  GameState,
  PendingDice,
  PlayerState,
  Rng,
  Seat,
  SkillTargetType,
  SkillType,
  TokenState,
} from '../engine/types';

export interface SkillDefinition {
  id: string;
  factionId: FactionId;
  name: string;
  short: string;
  description: string;
  targetingPrompt: string;
  skillType: SkillType;
  gaugeCost: number;
  allowedPhases: GamePhase[];
  targetType: SkillTargetType;
  minTargets: number;
  maxTargets: number;
  effectDuration: number;
  statusEffects: StatusEffectType[];
  effectId: string;
  animationId: string;
  audioHandler: string;
}

export interface SkillContext {
  state: GameState;
  seat: Seat;
  player: PlayerState;
  skill: SkillDefinition;
  targetTokens: TokenState[];
  targetSeats: Seat[];
  rng: Rng;
}

export interface SkillEffectResult {
  state: GameState;
  events: GameEvent[];
  /** Manual dice roll the affected player must resolve before the turn continues. */
  followUpPendingDice?: PendingDice;
}

export interface SkillEffectHandler {
  validate?: (context: SkillContext) => GameError | null;
  apply: (context: SkillContext) => SkillEffectResult;
}

export type SkillSet = Record<SkillType, SkillDefinition>;

export type { ActiveSkillType, SkillType };
