import type { FactionId } from '../../config/factions';
import type { StatusEffectType } from '../status/statusConfig';
import type {
  ActiveSkillType,
  GameError,
  GameEvent,
  GamePhase,
  GameState,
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

export interface SkillEffectHandler {
  validate?: (context: SkillContext) => GameError | null;
  apply: (context: SkillContext) => { state: GameState; events: GameEvent[] };
}

export type SkillSet = Record<SkillType, SkillDefinition>;

export type { ActiveSkillType, SkillType };
