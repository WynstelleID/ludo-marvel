import type { FactionId } from '../../config/factions';
import {
  cellToWorld,
  FINISH_PROGRESS,
  getProgressWorld,
  getSeatBaseCenterWorld,
  RING,
} from '../../game/board/geometry';
import type { PresentationStep } from '../../game/presentation/timeline';
import { findToken } from '../../game/engine/moves';
import type { GameState } from '../../game/engine/types';

export type EffectVariant = 'capture' | 'finish' | 'skill' | 'victory' | 'shield' | 'status';

export interface EffectSpec {
  id: string;
  variant: EffectVariant;
  factionId: FactionId;
  x: number;
  y: number;
  z: number;
  duration: number;
  startedAt: number;
}

export function buildEffectSpec(
  step: PresentationStep | null,
  state: GameState | null,
  startedAt: number,
): EffectSpec | null {
  if (!step || !state) return null;

  switch (step.kind) {
    case 'capture': {
      const factionId = state.players[step.seat]?.factionId;
      const cell = RING[step.ringIndex];
      if (!factionId || !cell) return null;
      const [x, z] = cellToWorld(cell);
      return {
        id: step.id,
        variant: 'capture',
        factionId,
        x,
        y: 0.14,
        z,
        duration: step.duration,
        startedAt,
      };
    }
    case 'finish': {
      const factionId = state.players[step.seat]?.factionId;
      if (!factionId) return null;
      let tokenIndex = 0;
      for (const seat of state.order) {
        const token = state.players[seat]?.tokens.find(
          (item) => item.id === step.tokenId,
        );
        if (token) {
          tokenIndex = token.index;
          break;
        }
      }
      const world = getProgressWorld(step.seat, FINISH_PROGRESS, tokenIndex);
      return {
        id: step.id,
        variant: 'finish',
        factionId,
        x: world.x,
        y: 0.09,
        z: world.z,
        duration: step.duration,
        startedAt,
      };
    }
    case 'skill': {
      const factionId = state.players[step.seat]?.factionId ?? step.factionId;
      const [x, z] = getSeatBaseCenterWorld(step.seat);
      return {
        id: step.id,
        variant: 'skill',
        factionId,
        x,
        y: 0.2,
        z,
        duration: step.duration,
        startedAt,
      };
    }
    case 'ultimateCast': {
      if (step.factionId === 'sentry') return null;
      return {
        id: step.id,
        variant: 'victory',
        factionId: step.factionId,
        x: 0,
        y: 0.15,
        z: 0,
        duration: step.duration,
        startedAt,
      };
    }
    case 'status': {
      const focusToken = step.focusTokenId
        ? findToken(state, step.focusTokenId)
        : step.targetTokenId
          ? findToken(state, step.targetTokenId)
          : null;
      const factionId =
        (step.sourceSeat !== undefined
          ? state.players[step.sourceSeat]?.factionId
          : undefined) ??
        (step.targetSeat !== undefined
          ? state.players[step.targetSeat]?.factionId
          : undefined) ??
        undefined;
      if (!factionId) return null;
      if (focusToken) {
        const world = getProgressWorld(focusToken.seat, focusToken.progress, focusToken.index);
        return {
          id: step.id,
          variant: 'status',
          factionId,
          x: world.x,
          y: 0.08,
          z: world.z,
          duration: step.duration,
          startedAt,
        };
      }
      if (step.targetSeat === undefined) return null;
      const [bx, bz] = getSeatBaseCenterWorld(step.targetSeat);
      return {
        id: step.id,
        variant: 'status',
        factionId,
        x: bx,
        y: 0.16,
        z: bz,
        duration: step.duration,
        startedAt,
      };
    }
    case 'passiveDefense': {
      const factionId = state.players[step.defenderSeat]?.factionId;
      const cell = RING[step.ringIndex];
      if (!factionId || !cell) return null;
      const [x, z] = cellToWorld(cell);
      return {
        id: step.id,
        variant: 'shield',
        factionId,
        x,
        y: 0.1,
        z,
        duration: step.duration,
        startedAt,
      };
    }
    case 'victory': {
      const factionId = state.players[step.winnerSeat]?.factionId;
      if (!factionId) return null;
      return {
        id: step.id,
        variant: 'victory',
        factionId,
        x: 0,
        y: 0.15,
        z: 0,
        duration: step.duration,
        startedAt,
      };
    }
    default:
      return null;
  }
}
