import { findToken } from '../engine/moves';
import { addStatusEffect, awardGauge, removeTokenStatuses } from '../engine/statuses';
import type { GameEvent } from '../engine/types';
import type { SkillContext, SkillEffectHandler } from './types';

const DOOMBOTS: SkillEffectHandler = {
  apply: ({ state, targetTokens }) => {
    const events: GameEvent[] = [];
    for (const target of targetTokens) {
      const token = findToken(state, target.id);
      if (!token) continue;
      const fromProgress = token.progress;
      const toProgress = fromProgress - 1;
      token.progress = toProgress;
      removeTokenStatuses(state, token.id, 'tokenMoved', events, [
        'sharedTileProtection',
      ]);
      events.push({
        type: 'TOKEN_MOVED',
        seat: token.seat,
        tokenId: token.id,
        fromProgress,
        toProgress,
        path: [toProgress],
        exitsBase: false,
      });
    }
    return { state, events };
  },
};

const KNEEL_BEFORE_DOOM: SkillEffectHandler = {
  apply: ({ state, seat, skill, targetSeats }) => {
    const events: GameEvent[] = [];
    const targetSeat = targetSeats[0];
    if (targetSeat !== undefined) {
      addStatusEffect(
        state,
        {
          type: 'skipNextTurn',
          targetSeat,
          sourceSeat: seat,
          sourceSkillId: skill.id,
        },
        events,
      );
    }
    return { state, events };
  },
};

const LUCK_HEX: SkillEffectHandler = {
  apply: ({ state, seat, skill, targetTokens }) => {
    const events: GameEvent[] = [];
    const target = targetTokens[0];
    if (target) {
      addStatusEffect(
        state,
        {
          type: 'luckHex',
          targetSeat: target.seat,
          targetTokenId: target.id,
          sourceSeat: seat,
          sourceSkillId: skill.id,
          focusTokenId: target.id,
        },
        events,
      );
    }
    return { state, events };
  },
};

const TWISTING_HEX: SkillEffectHandler = {
  apply: ({ state, seat, skill, targetTokens }) => {
    const events: GameEvent[] = [];
    const target = targetTokens[0];
    if (target) {
      addStatusEffect(
        state,
        {
          type: 'twistingHex',
          targetSeat: target.seat,
          targetTokenId: target.id,
          sourceSeat: seat,
          sourceSkillId: skill.id,
          focusTokenId: target.id,
        },
        events,
      );
    }
    return { state, events };
  },
};

const SOLAR_BLAST: SkillEffectHandler = {
  apply: ({ state, seat, skill, targetSeats }) => {
    const events: GameEvent[] = [];
    const targetSeat = targetSeats[0];
    if (targetSeat !== undefined) {
      addStatusEffect(
        state,
        {
          type: 'hiddenDiceResult',
          targetSeat,
          sourceSeat: seat,
          sourceSkillId: skill.id,
        },
        events,
      );
    }
    return { state, events };
  },
};

const SHADOW_OF_THE_VOID: SkillEffectHandler = {
  apply: ({ state, seat, targetTokens }) => {
    const events: GameEvent[] = [];
    const target = targetTokens[0];
    if (!target) return { state, events };
    const token = findToken(state, target.id);
    if (!token) return { state, events };
    const fromProgress = token.progress;
    const targetSeat = token.seat;
    token.progress = -1;
    removeTokenStatuses(state, token.id, 'captured', events);
    events.push({
      type: 'SKILL_TOKEN_RETURNED',
      seat,
      targetSeat,
      tokenId: token.id,
      fromProgress,
    });
    awardGauge(state, targetSeat, 1, 'shadowOfVoid', events);
    return { state, events };
  },
};

const FLIGHT_OF_MJOLNIR: SkillEffectHandler = {
  apply: ({ state, seat, skill, targetTokens }) => {
    const events: GameEvent[] = [];
    const target = targetTokens[0];
    if (target) {
      addStatusEffect(
        state,
        {
          type: 'mjolnirFlight',
          targetSeat: target.seat,
          targetTokenId: target.id,
          sourceSeat: seat,
          sourceSkillId: skill.id,
          focusTokenId: target.id,
        },
        events,
      );
      // The D3 boost roll is manual: the boosted token's owner must roll it
      // before the turn can continue. The value is applied to that token's
      // next move.
      return {
        state,
        events,
        followUpPendingDice: {
          kind: 'mjolnirFlight',
          tokenId: target.id,
          seat: target.seat,
        },
      };
    }
    return { state, events };
  },
};

const THOU_SHALT_NOT_PASS: SkillEffectHandler = {
  apply: ({ state, seat, skill, targetTokens }) => {
    const events: GameEvent[] = [];
    for (const target of targetTokens) {
      addStatusEffect(
        state,
        {
          type: 'stunned',
          targetSeat: target.seat,
          targetTokenId: target.id,
          sourceSeat: seat,
          sourceSkillId: skill.id,
          focusTokenId: target.id,
          silent: true,
        },
        events,
      );
    }
    return { state, events };
  },
};

const EFFECT_REGISTRY: Record<string, SkillEffectHandler> = {
  'doom-doombots': DOOMBOTS,
  'doom-kneel-before-doom': KNEEL_BEFORE_DOOM,
  'scarlet-luck-hex': LUCK_HEX,
  'scarlet-twisting-hex': TWISTING_HEX,
  'sentry-solar-blast': SOLAR_BLAST,
  'sentry-shadow-of-the-void': SHADOW_OF_THE_VOID,
  'thor-flight-of-mjolnir': FLIGHT_OF_MJOLNIR,
  'thor-thou-shalt-not-pass': THOU_SHALT_NOT_PASS,
};

export function getSkillEffectHandler(effectId: string): SkillEffectHandler | null {
  return EFFECT_REGISTRY[effectId] ?? null;
}

export function registerSkillEffect(effectId: string, handler: SkillEffectHandler): void {
  EFFECT_REGISTRY[effectId] = handler;
}

export type { SkillContext, SkillEffectHandler };
