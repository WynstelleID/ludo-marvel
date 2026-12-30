import { FINISH_PROGRESS } from '../board/geometry';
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

const pushBackTokens = (
  state: SkillContext['state'],
  targets: SkillContext['targetTokens'],
  steps: number,
  events: GameEvent[],
): void => {
  for (const target of targets) {
    const token = findToken(state, target.id);
    if (!token || token.progress < 0) continue;
    const fromProgress = token.progress;
    const toProgress = Math.max(0, fromProgress - steps);
    if (toProgress === fromProgress) continue;
    token.progress = toProgress;
    removeTokenStatuses(state, token.id, 'tokenMoved', events, ['sharedTileProtection']);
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
};

const MYSTIC_SHIELD: SkillEffectHandler = {
  apply: ({ state, seat, skill, targetTokens }) => {
    const events: GameEvent[] = [];
    const target = targetTokens[0];
    if (target) {
      addStatusEffect(
        state,
        {
          type: 'stompShield',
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

const MIRROR_DIMENSION: SkillEffectHandler = {
  apply: ({ state, seat, targetTokens }) => {
    const events: GameEvent[] = [];
    const ownTarget = targetTokens.find((token) => token.seat === seat);
    const enemyTarget = targetTokens.find((token) => token.seat !== seat);
    const ownToken = ownTarget ? findToken(state, ownTarget.id) : null;
    const enemyToken = enemyTarget ? findToken(state, enemyTarget.id) : null;
    if (!ownToken || !enemyToken) return { state, events };
    const ownProgress = ownToken.progress;
    const enemyProgress = enemyToken.progress;
    ownToken.progress = enemyProgress;
    enemyToken.progress = ownProgress;
    removeTokenStatuses(state, ownToken.id, 'tokenMoved', events, [
      'sharedTileProtection',
    ]);
    removeTokenStatuses(state, enemyToken.id, 'tokenMoved', events, [
      'sharedTileProtection',
    ]);
    events.push({
      type: 'TOKEN_MOVED',
      seat,
      tokenId: ownToken.id,
      fromProgress: ownProgress,
      toProgress: enemyProgress,
      path: [enemyProgress],
      exitsBase: false,
    });
    events.push({
      type: 'TOKEN_MOVED',
      seat: enemyToken.seat,
      tokenId: enemyToken.id,
      fromProgress: enemyProgress,
      toProgress: ownProgress,
      path: [ownProgress],
      exitsBase: false,
    });
    return { state, events };
  },
};

const KINETIC_CLAW: SkillEffectHandler = {
  apply: ({ state, targetTokens }) => {
    const events: GameEvent[] = [];
    pushBackTokens(state, targetTokens, 2, events);
    return { state, events };
  },
};

const WAKANDA_FOREVER: SkillEffectHandler = {
  apply: ({ state, seat, targetTokens }) => {
    const events: GameEvent[] = [];
    for (const target of targetTokens) {
      const token = findToken(state, target.id);
      if (!token || token.progress < 0) continue;
      const fromProgress = token.progress;
      const toProgress = Math.min(FINISH_PROGRESS, fromProgress + 3);
      if (toProgress === fromProgress) continue;
      token.progress = toProgress;
      const path: number[] = [];
      for (let step = fromProgress + 1; step <= toProgress; step += 1) {
        path.push(step);
      }
      removeTokenStatuses(state, token.id, 'tokenMoved', events, [
        'sharedTileProtection',
      ]);
      events.push({
        type: 'TOKEN_MOVED',
        seat,
        tokenId: token.id,
        fromProgress,
        toProgress,
        path,
        exitsBase: false,
      });
    }
    return { state, events };
  },
};

const GHOSTLY_CHAINS: SkillEffectHandler = {
  apply: ({ state, seat, skill, targetTokens }) => {
    const events: GameEvent[] = [];
    const target = targetTokens[0];
    if (target) {
      addStatusEffect(
        state,
        {
          type: 'chained',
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

const SPIRIT_STORM: SkillEffectHandler = {
  apply: ({ state, targetTokens }) => {
    const events: GameEvent[] = [];
    pushBackTokens(state, targetTokens, 2, events);
    return { state, events };
  },
};

const GALE_FORCE: SkillEffectHandler = {
  apply: ({ state, seat, skill, targetTokens }) => {
    const events: GameEvent[] = [];
    const target = targetTokens[0];
    if (target) {
      addStatusEffect(
        state,
        {
          type: 'disarmed',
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

const EYE_OF_THE_STORM: SkillEffectHandler = {
  apply: ({ state, seat, skill, targetTokens }) => {
    const events: GameEvent[] = [];
    for (const target of targetTokens) {
      addStatusEffect(
        state,
        {
          type: 'stompShield',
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

const EFFECT_REGISTRY: Record<string, SkillEffectHandler> = {
  'doom-doombots': DOOMBOTS,
  'doom-kneel-before-doom': KNEEL_BEFORE_DOOM,
  'scarlet-luck-hex': LUCK_HEX,
  'scarlet-twisting-hex': TWISTING_HEX,
  'sentry-solar-blast': SOLAR_BLAST,
  'sentry-shadow-of-the-void': SHADOW_OF_THE_VOID,
  'thor-flight-of-mjolnir': FLIGHT_OF_MJOLNIR,
  'thor-thou-shalt-not-pass': THOU_SHALT_NOT_PASS,
  'strange-mystic-shield': MYSTIC_SHIELD,
  'strange-mirror-dimension': MIRROR_DIMENSION,
  'blackpanther-kinetic-claw': KINETIC_CLAW,
  'blackpanther-wakanda-forever': WAKANDA_FOREVER,
  'ghostrider-ghostly-chains': GHOSTLY_CHAINS,
  'ghostrider-spirit-storm': SPIRIT_STORM,
  'storm-gale-force': GALE_FORCE,
  'storm-eye-of-the-storm': EYE_OF_THE_STORM,
};

export function getSkillEffectHandler(effectId: string): SkillEffectHandler | null {
  return EFFECT_REGISTRY[effectId] ?? null;
}

export function registerSkillEffect(effectId: string, handler: SkillEffectHandler): void {
  EFFECT_REGISTRY[effectId] = handler;
}

export type { SkillContext, SkillEffectHandler };
