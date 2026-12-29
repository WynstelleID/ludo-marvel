import { TIMINGS } from '../../config/constants';
import type { FactionId } from '../../config/factions';
import type { StatusEffectType } from '../status/statusConfig';
import type {
  DefensePassiveId,
  DiceBonus,
  GameEvent,
  PlayerRanking,
  RollModification,
  Seat,
  TokenVictim,
} from '../engine/types';

interface StepBase {
  id: string;
  duration: number;
}

export interface DiceStep extends StepBase {
  kind: 'dice';
  seat: Seat;
  value: number;
  baseValue: number;
  turnNumber: number;
  dieType: 'd2' | 'd3' | 'd4' | 'd6';
  bonus: DiceBonus | null;
  hidden: boolean;
  doomPassive: boolean;
  mindHexCurse: boolean;
  /** Doom's extra D2 still awaits a manual roll. */
  bonusPending?: boolean;
  modifications: RollModification[];
  skillId?: string;
  skillName?: string;
}

export interface DuelDieStep extends StepBase {
  kind: 'duelDie';
  passiveId: DefensePassiveId;
  role: 'defender' | 'attacker';
  defenderSeat: Seat;
  attackerSeat: Seat;
  seat: Seat;
  value: number;
  turnNumber: number;
}

export interface LuckHexRolledStep extends StepBase {
  kind: 'luckHexRolled';
  seat: Seat;
  tokenId: string;
  originalValue: number;
  additionalValue: number;
  movementValue: number;
}

export interface MjolnirFlightRolledStep extends StepBase {
  kind: 'mjolnirRolled';
  seat: Seat;
  tokenId: string;
  value: number;
  turnNumber: number;
}

export interface StunConsumedStep extends StepBase {
  kind: 'stunConsumed';
  seat: Seat;
  tokenId: string;
  value: number;
  hidden: boolean;
  turnNumber: number;
}

export interface MoveStep extends StepBase {
  kind: 'move';
  seat: Seat;
  tokenId: string;
  fromProgress: number;
  toProgress: number;
  path: number[];
  exitsBase: boolean;
}

export interface CaptureStep extends StepBase {
  kind: 'capture';
  seat: Seat;
  tokenId: string;
  victims: TokenVictim[];
  ringIndex: number;
}

export interface FinishStep extends StepBase {
  kind: 'finish';
  seat: Seat;
  tokenId: string;
}

export interface SkillStep extends StepBase {
  kind: 'skill';
  seat: Seat;
  factionId: FactionId;
  skillId: string;
  name: string;
  skillType: 'active';
  gaugeCost: number;
  animationId: string;
  audioHandler: string;
  targetTokenIds?: string[];
  targetSeats?: Seat[];
}

export interface UltimateCastStep extends StepBase {
  kind: 'ultimateCast';
  seat: Seat;
  factionId: FactionId;
  skillId: string;
  name: string;
  skillType: 'ultimate';
  gaugeCost: number;
  animationId: string;
  audioHandler: string;
  targetTokenIds?: string[];
  targetSeats?: Seat[];
}

export interface UltimateEndStep extends StepBase {
  kind: 'ultimateEnd';
  seat: Seat;
  factionId: FactionId;
  skillId: string;
  name: string;
}

export interface VictoryStep extends StepBase {
  kind: 'victory';
  winnerSeat: Seat;
  rankings: PlayerRanking[];
}

export type NoticeType = 'noMoves' | 'extraTurn' | 'turnSkipped';

export interface NoticeStep extends StepBase {
  kind: 'notice';
  noticeType: NoticeType;
  seat: Seat;
  factionId?: FactionId;
  value?: number;
  hidden?: boolean;
  extraReason?: 'six' | 'stomp' | 'finish';
}

export interface StatusStep extends StepBase {
  kind: 'status';
  statusId: string;
  effectType: StatusEffectType;
  sourceSeat?: Seat;
  targetSeat?: Seat;
  targetTokenId?: string;
  secondaryTokenId?: string;
  sourceSkillId?: string;
  focusTokenId?: string;
}

export interface GaugeStep extends StepBase {
  kind: 'gauge';
  seat: Seat;
  delta: number;
  gauge: number;
  reason: string;
}

export interface PassiveDefenseStep extends StepBase {
  kind: 'passiveDefense';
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

export interface SkillReturnStep extends StepBase {
  kind: 'skillReturn';
  seat: Seat;
  targetSeat: Seat;
  tokenId: string;
  fromProgress: number;
}

export type PresentationStep =
  | DiceStep
  | DuelDieStep
  | LuckHexRolledStep
  | MjolnirFlightRolledStep
  | StunConsumedStep
  | MoveStep
  | CaptureStep
  | FinishStep
  | SkillStep
  | UltimateCastStep
  | UltimateEndStep
  | VictoryStep
  | NoticeStep
  | StatusStep
  | GaugeStep
  | PassiveDefenseStep
  | SkillReturnStep;

type StepWithoutId<T> = T extends { id: string } ? Omit<T, 'id'> : never;

export interface ActiveStep {
  step: PresentationStep;
  startedAt: number;
}

function moveDuration(step: { exitsBase: boolean; path: number[] }): number {
  if (step.exitsBase) return TIMINGS.moveExitBase;
  return Math.min(
    TIMINGS.moveMax,
    Math.max(TIMINGS.moveMin, TIMINGS.moveBase + step.path.length * TIMINGS.movePerStep),
  );
}

export function expandEvents(events: GameEvent[], idPrefix = 'step'): PresentationStep[] {
  const steps: PresentationStep[] = [];
  let counter = 0;

  const push = (step: StepWithoutId<PresentationStep>) => {
    steps.push({ ...step, id: `${idPrefix}-${counter}` } as PresentationStep);
    counter += 1;
  };

  for (const event of events) {
    switch (event.type) {
      case 'DICE_ROLLED':
        push({
          kind: 'dice',
          duration: TIMINGS.dice,
          seat: event.seat,
          value: event.value,
          baseValue: event.baseValue,
          turnNumber: event.turnNumber,
          dieType: event.dieType,
          bonus: event.bonus,
          hidden: event.hidden,
          doomPassive: event.doomPassive,
          mindHexCurse: event.mindHexCurse,
          bonusPending: event.bonusPending,
          modifications: event.modifications,
        });
        break;
      case 'DICE_BONUS_ROLLED':
        push({
          kind: 'dice',
          duration: TIMINGS.dice,
          seat: event.seat,
          value: event.value,
          baseValue: event.baseValue,
          turnNumber: event.turnNumber,
          dieType: 'd2',
          bonus: event.bonus,
          hidden: event.hidden,
          doomPassive: true,
          mindHexCurse: false,
          modifications: [],
        });
        break;
      case 'LUCK_HEX_ROLL_REQUIRED':
        break;
      case 'STUN_CONSUMED':
        push({
          kind: 'stunConsumed',
          duration: TIMINGS.luckHexNotice,
          seat: event.seat,
          tokenId: event.tokenId,
          value: event.value,
          hidden: event.hidden,
          turnNumber: event.turnNumber,
        });
        break;
      case 'LUCK_HEX_ROLLED':
        push({
          kind: 'luckHexRolled',
          duration: TIMINGS.luckHexNotice,
          seat: event.seat,
          tokenId: event.tokenId,
          originalValue: event.originalValue,
          additionalValue: event.additionalValue,
          movementValue: event.movementValue,
        });
        break;
      case 'MJOLNIR_FLIGHT_ROLLED':
        push({
          kind: 'mjolnirRolled',
          duration: TIMINGS.dice,
          seat: event.seat,
          tokenId: event.tokenId,
          value: event.value,
          turnNumber: event.turnNumber,
        });
        break;
      case 'DUEL_DIE_ROLLED':
        push({
          kind: 'duelDie',
          duration: TIMINGS.dice,
          passiveId: event.passiveId,
          role: event.role,
          defenderSeat: event.defenderSeat,
          attackerSeat: event.attackerSeat,
          seat: event.seat,
          value: event.value,
          turnNumber: event.turnNumber,
        });
        break;
      case 'SKILL_DICE_ROLLED':
        push({
          kind: 'dice',
          duration: TIMINGS.dice,
          seat: event.seat,
          value: event.value,
          baseValue: event.value,
          turnNumber: event.turnNumber,
          dieType: event.dieType,
          bonus: null,
          hidden: false,
          doomPassive: false,
          mindHexCurse: false,
          modifications: [],
          skillId: event.skillId,
          skillName: event.skillName,
        });
        break;
      case 'TOKEN_MOVED':
        push({
          kind: 'move',
          duration: moveDuration(event),
          seat: event.seat,
          tokenId: event.tokenId,
          fromProgress: event.fromProgress,
          toProgress: event.toProgress,
          path: event.path,
          exitsBase: event.exitsBase,
        });
        break;
      case 'TOKEN_PUSHED_BACK':
        push({
          kind: 'move',
          duration: moveDuration({ exitsBase: false, path: event.path }),
          seat: event.seat,
          tokenId: event.tokenId,
          fromProgress: event.fromProgress,
          toProgress: event.toProgress,
          path: event.path,
          exitsBase: false,
        });
        break;
      case 'TOKENS_CAPTURED':
        push({
          kind: 'capture',
          duration: TIMINGS.capture,
          seat: event.seat,
          tokenId: event.tokenId,
          victims: event.victims,
          ringIndex: event.ringIndex,
        });
        break;
      case 'TOKEN_FINISHED':
        push({
          kind: 'finish',
          duration: TIMINGS.finish,
          seat: event.seat,
          tokenId: event.tokenId,
        });
        break;
      case 'SKILL_TOKEN_RETURNED':
        push({
          kind: 'skillReturn',
          duration: TIMINGS.voidReturn,
          seat: event.seat,
          targetSeat: event.targetSeat,
          tokenId: event.tokenId,
          fromProgress: event.fromProgress,
        });
        break;
      case 'SKILL_ACTIVATED':
        if (event.skillType === 'ultimate') {
          push({
            kind: 'ultimateCast',
            duration: event.effectDuration,
            seat: event.seat,
            factionId: event.factionId,
            skillId: event.skillId,
            name: event.name,
            skillType: 'ultimate',
            gaugeCost: event.gaugeCost,
            animationId: event.animationId,
            audioHandler: event.audioHandler,
            targetTokenIds: event.targetTokenIds,
            targetSeats: event.targetSeats,
          });
        } else {
          push({
            kind: 'skill',
            duration: event.effectDuration,
            seat: event.seat,
            factionId: event.factionId,
            skillId: event.skillId,
            name: event.name,
            skillType: 'active',
            gaugeCost: event.gaugeCost,
            animationId: event.animationId,
            audioHandler: event.audioHandler,
            targetTokenIds: event.targetTokenIds,
            targetSeats: event.targetSeats,
          });
        }
        break;
      case 'SKILL_ULTIMATE_ENDED':
        push({
          kind: 'ultimateEnd',
          duration: TIMINGS.ultimateEnd,
          seat: event.seat,
          factionId: event.factionId,
          skillId: event.skillId,
          name: event.name,
        });
        break;
      case 'GAUGE_CHANGED':
        push({
          kind: 'gauge',
          duration: TIMINGS.gauge,
          seat: event.seat,
          delta: event.delta,
          gauge: event.gauge,
          reason: event.reason,
        });
        break;
      case 'STATUS_APPLIED':
        if (!event.silent) {
          push({
            kind: 'status',
            duration: TIMINGS.skillStatus,
            statusId: event.statusId,
            effectType: event.effectType,
            sourceSeat: event.sourceSeat,
            targetSeat: event.targetSeat,
            targetTokenId: event.targetTokenId,
            secondaryTokenId: event.secondaryTokenId,
            sourceSkillId: event.sourceSkillId,
            focusTokenId: event.focusTokenId,
          });
        }
        break;
      case 'PASSIVE_DEFENSE':
        push({
          kind: 'passiveDefense',
          duration: TIMINGS.passiveDefense,
          passiveId: event.passiveId,
          defenderSeat: event.defenderSeat,
          attackerSeat: event.attackerSeat,
          victimTokenId: event.victimTokenId,
          attackerTokenId: event.attackerTokenId,
          defenderRoll: event.defenderRoll,
          attackerRoll: event.attackerRoll,
          defended: event.defended,
          effectType: event.effectType,
          ringIndex: event.ringIndex,
          victimProgress: event.victimProgress,
        });
        break;
      case 'STATUS_REMOVED':
      case 'TURN_ENDED':
      case 'TURN_STARTED':
        break;
      case 'TURN_SKIPPED':
        push({
          kind: 'notice',
          duration: TIMINGS.passiveNotice,
          noticeType: 'turnSkipped',
          seat: event.seat,
        });
        break;
      case 'NO_VALID_MOVES':
        push({
          kind: 'notice',
          duration: TIMINGS.noticeNoMoves,
          noticeType: 'noMoves',
          seat: event.seat,
          value: event.value,
          hidden: event.hidden,
        });
        break;
      case 'EXTRA_TURN':
        push({
          kind: 'notice',
          duration: TIMINGS.noticeExtraTurn,
          noticeType: 'extraTurn',
          seat: event.seat,
          value: event.value,
          hidden: event.hidden,
          extraReason: event.reason,
        });
        break;
      case 'GAME_OVER':
        push({
          kind: 'victory',
          duration: TIMINGS.victory,
          winnerSeat: event.winnerSeat,
          rankings: event.rankings,
        });
        break;
      default:
        break;
    }
  }

  return steps;
}
