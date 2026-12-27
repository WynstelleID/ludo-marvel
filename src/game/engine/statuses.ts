import type { StatusEffectType } from '../status/statusConfig';
import type {
  ActiveStatusEffect,
  GameEvent,
  GameState,
  GaugeReason,
  Seat,
} from './types';

export const MAX_GAUGE = 3;

export interface AddStatusInput {
  type: StatusEffectType;
  targetSeat: Seat;
  targetTokenId?: string;
  secondaryTokenId?: string;
  sourceSeat?: Seat;
  sourceSkillId?: string;
  focusTokenId?: string;
  silent?: boolean;
  data?: ActiveStatusEffect['data'];
}

export function getPlayerStatuses(
  state: GameState,
  seat: Seat,
  type?: StatusEffectType,
): ActiveStatusEffect[] {
  return state.statusEffects.filter(
    (status) =>
      status.targetSeat === seat &&
      status.targetTokenId === undefined &&
      (type === undefined || status.type === type),
  );
}

export function getTokenStatuses(
  state: GameState,
  tokenId: string,
  type?: StatusEffectType,
): ActiveStatusEffect[] {
  return state.statusEffects.filter(
    (status) =>
      (status.targetTokenId === tokenId || status.secondaryTokenId === tokenId) &&
      (type === undefined || status.type === type),
  );
}

export function hasPlayerStatus(
  state: GameState,
  seat: Seat,
  type: StatusEffectType,
): boolean {
  return getPlayerStatuses(state, seat, type).length > 0;
}

export function hasTokenStatus(
  state: GameState,
  tokenId: string,
  type: StatusEffectType,
): boolean {
  return getTokenStatuses(state, tokenId, type).length > 0;
}

export function hasSharedTileProtection(
  state: GameState,
  tokenA: string,
  tokenB: string,
): boolean {
  return state.statusEffects.some(
    (status) =>
      status.type === 'sharedTileProtection' &&
      ((status.targetTokenId === tokenA && status.secondaryTokenId === tokenB) ||
        (status.targetTokenId === tokenB && status.secondaryTokenId === tokenA)),
  );
}

function findDuplicateStatus(
  state: GameState,
  input: AddStatusInput,
): ActiveStatusEffect | undefined {
  if (input.targetTokenId === undefined) {
    return state.statusEffects.find(
      (status) =>
        status.type === input.type &&
        status.targetSeat === input.targetSeat &&
        status.targetTokenId === undefined,
    );
  }
  if (input.type === 'sharedTileProtection' && input.secondaryTokenId) {
    return state.statusEffects.find(
      (status) =>
        status.type === input.type &&
        ((status.targetTokenId === input.targetTokenId &&
          status.secondaryTokenId === input.secondaryTokenId) ||
          (status.targetTokenId === input.secondaryTokenId &&
            status.secondaryTokenId === input.targetTokenId)),
    );
  }
  return state.statusEffects.find(
    (status) =>
      status.type === input.type &&
      status.targetTokenId === input.targetTokenId,
  );
}

export function addStatusEffect(
  state: GameState,
  input: AddStatusInput,
  events: GameEvent[],
): ActiveStatusEffect {
  const existing = findDuplicateStatus(state, input);
  if (existing) return existing;

  const status: ActiveStatusEffect = {
    id: `status-${state.nextStatusId}`,
    type: input.type,
    targetSeat: input.targetSeat,
    targetTokenId: input.targetTokenId,
    secondaryTokenId: input.secondaryTokenId,
    sourceSeat: input.sourceSeat,
    sourceSkillId: input.sourceSkillId,
    createdTurn: state.turnNumber,
    data: input.data,
  };
  state.nextStatusId += 1;
  state.statusEffects.push(status);
  events.push({
    type: 'STATUS_APPLIED',
    statusId: status.id,
    effectType: status.type,
    sourceSeat: status.sourceSeat,
    targetSeat: status.targetSeat,
    targetTokenId: status.targetTokenId,
    secondaryTokenId: status.secondaryTokenId,
    sourceSkillId: status.sourceSkillId,
    focusTokenId: input.focusTokenId ?? status.targetTokenId,
    silent: input.silent,
  });
  return status;
}

function removeStatus(
  state: GameState,
  status: ActiveStatusEffect,
  reason: Extract<
    GameEvent,
    { type: 'STATUS_REMOVED' }
  >['reason'],
  events: GameEvent[] | null,
  silent = true,
): void {
  state.statusEffects = state.statusEffects.filter(
    (candidate) => candidate.id !== status.id,
  );
  if (events) {
    events.push({
      type: 'STATUS_REMOVED',
      statusId: status.id,
      effectType: status.type,
      targetSeat: status.targetSeat,
      targetTokenId: status.targetTokenId,
      reason,
      silent,
    });
  }
}

export function removePlayerStatuses(
  state: GameState,
  seat: Seat,
  type: StatusEffectType,
  reason: Extract<GameEvent, { type: 'STATUS_REMOVED' }>['reason'],
  events: GameEvent[] | null,
): number {
  const targets = state.statusEffects.filter(
    (status) =>
      status.targetSeat === seat &&
      status.targetTokenId === undefined &&
      status.type === type,
  );
  for (const status of targets) removeStatus(state, status, reason, events);
  return targets.length;
}

export function removeTokenStatuses(
  state: GameState,
  tokenId: string,
  reason: Extract<GameEvent, { type: 'STATUS_REMOVED' }>['reason'],
  events: GameEvent[] | null,
  types?: StatusEffectType[],
): number {
  const targets = state.statusEffects.filter(
    (status) =>
      (status.targetTokenId === tokenId || status.secondaryTokenId === tokenId) &&
      (types === undefined || types.includes(status.type)),
  );
  for (const status of targets) removeStatus(state, status, reason, events);
  return targets.length;
}

export function expireDisabledForPlayer(
  state: GameState,
  seat: Seat,
  events: GameEvent[],
): void {
  const targets = state.statusEffects.filter(
    (status) => status.type === 'disabledOneTurn' && status.targetSeat === seat,
  );
  for (const status of targets) removeStatus(state, status, 'expired', events);
}

export function clearRollDataForPlayer(state: GameState, seat: Seat): void {
  for (const status of state.statusEffects) {
    if (
      status.targetSeat === seat &&
      status.targetTokenId !== undefined &&
      status.data &&
      (status.type === 'luckHex' || status.type === 'mjolnirFlight')
    ) {
      delete status.data.extraRoll;
      delete status.data.bonusRoll;
    }
  }
}

export function awardGauge(
  state: GameState,
  seat: Seat,
  amount: number,
  reason: GaugeReason,
  events: GameEvent[],
): number {
  const player = state.players[seat];
  if (!player || amount <= 0) return 0;
  const before = player.gauge;
  const after = Math.min(MAX_GAUGE, before + amount);
  const delta = after - before;
  if (delta <= 0) return 0;
  player.gauge = after;
  events.push({
    type: 'GAUGE_CHANGED',
    seat,
    delta,
    gauge: after,
    reason,
  });
  return delta;
}

export function spendGauge(
  state: GameState,
  seat: Seat,
  amount: number,
  reason: GaugeReason,
  events: GameEvent[],
): number {
  const player = state.players[seat];
  if (!player || amount <= 0) return 0;
  const before = player.gauge;
  const after = Math.max(0, before - amount);
  const delta = after - before;
  if (delta === 0) return 0;
  player.gauge = after;
  events.push({
    type: 'GAUGE_CHANGED',
    seat,
    delta,
    gauge: after,
    reason,
  });
  return -delta;
}

export function isTokenOutsideBase(progress: number): boolean {
  return progress >= 0 && progress < 56;
}
