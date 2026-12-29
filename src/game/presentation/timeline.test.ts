import { describe, expect, it } from 'vitest';
import { TIMINGS } from '../../config/constants';
import { expandEvents } from './timeline';
import type { GameEvent } from '../engine/types';

describe('presentation timeline expansion', () => {
  it('maps dice, moves, stomps, finishes, Gauge, and victory into ordered steps', () => {
    const events: GameEvent[] = [
      {
        type: 'DICE_ROLLED',
        seat: 0,
        value: 4,
        baseValue: 4,
        dieType: 'd6',
        bonus: null,
        hidden: false,
        doomPassive: false,
        mindHexCurse: false,
        modifications: [{ tokenId: 's0-t0', type: 'luckHex', dieType: 'd6', value: 2 }],
        turnNumber: 1,
      },
      {
        type: 'TOKEN_MOVED',
        seat: 0,
        tokenId: 's0-t0',
        fromProgress: 2,
        toProgress: 6,
        path: [3, 4, 5, 6],
        exitsBase: false,
      },
      {
        type: 'TOKENS_CAPTURED',
        seat: 0,
        tokenId: 's0-t0',
        victims: [{ tokenId: 's2-t0', seat: 2, fromProgress: 32 }],
        ringIndex: 6,
      },
      { type: 'GAUGE_CHANGED', seat: 2, delta: 1, gauge: 1, reason: 'stomp' },
      { type: 'TOKEN_FINISHED', seat: 0, tokenId: 's0-t0' },
      { type: 'GAME_OVER', winnerSeat: 0, rankings: [] },
    ];

    const steps = expandEvents(events, 'batch');
    expect(steps.map((step) => step.kind)).toEqual([
      'dice',
      'move',
      'capture',
      'gauge',
      'finish',
      'victory',
    ]);
    expect(steps.map((step) => step.id)).toEqual([
      'batch-0',
      'batch-1',
      'batch-2',
      'batch-3',
      'batch-4',
      'batch-5',
    ]);
    expect(steps[0]).toMatchObject({
      kind: 'dice',
      dieType: 'd6',
      hidden: false,
      duration: TIMINGS.dice,
    });
    expect(steps[0]?.kind === 'dice' ? steps[0].modifications : []).toHaveLength(1);
    expect(steps[1]?.duration).toBe(700);
    expect(steps[2]?.duration).toBe(TIMINGS.capture);
    expect(steps[3]).toMatchObject({
      kind: 'gauge',
      seat: 2,
      delta: 1,
      duration: TIMINGS.gauge,
    });
    expect(steps[5]?.duration).toBe(TIMINGS.victory);
  });

  it('maps active skills and ultimates with gauge, status, and cutscene boundary steps', () => {
    const activeEvents: GameEvent[] = [
      {
        type: 'SKILL_ACTIVATED',
        seat: 0,
        factionId: 'scarlet',
        skillId: 'scarlet-luck-hex',
        name: 'LUCK HEX',
        skillType: 'active',
        gaugeCost: 1,
        animationId: 'scarlet-luck-hex',
        audioHandler: 'skill-scarlet',
        effectDuration: 1050,
        targetTokenIds: ['s2-t0'],
      },
      { type: 'GAUGE_CHANGED', seat: 0, delta: -1, gauge: 0, reason: 'activeSkill' },
      {
        type: 'STATUS_APPLIED',
        statusId: 'status-1',
        effectType: 'luckHex',
        sourceSeat: 0,
        targetSeat: 2,
        targetTokenId: 's2-t0',
        focusTokenId: 's2-t0',
      },
    ];
    const activeSteps = expandEvents(activeEvents, 'active');
    expect(activeSteps.map((step) => step.kind)).toEqual(['skill', 'gauge', 'status']);
    expect(activeSteps[0]).toMatchObject({
      kind: 'skill',
      skillType: 'active',
      name: 'LUCK HEX',
      gaugeCost: 1,
      animationId: 'scarlet-luck-hex',
      duration: 1050,
    });
    expect(activeSteps[1]).toMatchObject({ delta: -1, gauge: 0 });
    expect(activeSteps[2]).toMatchObject({
      kind: 'status',
      effectType: 'luckHex',
      targetTokenId: 's2-t0',
    });

    const ultimateEvents: GameEvent[] = [
      {
        type: 'SKILL_ACTIVATED',
        seat: 0,
        factionId: 'doom',
        skillId: 'doom-kneel-before-doom',
        name: 'KNEEL BEFORE DOOM!',
        skillType: 'ultimate',
        gaugeCost: 3,
        animationId: 'doom-kneel-before-doom',
        audioHandler: 'ultimate-doom',
        effectDuration: 2800,
        targetSeats: [2],
      },
      { type: 'GAUGE_CHANGED', seat: 0, delta: -3, gauge: 0, reason: 'ultimateSkill' },
      {
        type: 'STATUS_APPLIED',
        statusId: 'status-2',
        effectType: 'skipNextTurn',
        sourceSeat: 0,
        targetSeat: 2,
      },
      {
        type: 'STATUS_APPLIED',
        statusId: 'status-silent',
        effectType: 'stunned',
        targetSeat: 2,
        targetTokenId: 's2-t0',
        silent: true,
      },
      { type: 'TURN_SKIPPED', seat: 2 },
      {
        type: 'SKILL_ULTIMATE_ENDED',
        seat: 0,
        factionId: 'doom',
        skillId: 'doom-kneel-before-doom',
        name: 'KNEEL BEFORE DOOM!',
      },
    ];
    const ultimateSteps = expandEvents(ultimateEvents, 'ult');
    expect(ultimateSteps.map((step) => step.kind)).toEqual([
      'ultimateCast',
      'gauge',
      'status',
      'notice',
      'ultimateEnd',
    ]);
    expect(ultimateSteps[0]).toMatchObject({
      kind: 'ultimateCast',
      skillType: 'ultimate',
      targetSeats: [2],
      duration: 2800,
    });
    expect(ultimateSteps[2]).toMatchObject({ effectType: 'skipNextTurn' });
    expect(ultimateSteps[3]).toMatchObject({ noticeType: 'turnSkipped', seat: 2 });
    expect(ultimateSteps[4]?.duration).toBe(TIMINGS.ultimateEnd);
  });

  it('maps Thor ultimate D4 rolls and hidden dice steps using the existing dice step', () => {
    const steps = expandEvents(
      [
        {
          type: 'SKILL_DICE_ROLLED',
          seat: 0,
          factionId: 'thor',
          skillId: 'thor-thou-shalt-not-pass',
          skillName: 'THOU SHALT NOT PASS!',
          value: 3,
          dieType: 'd4',
          turnNumber: 2,
        },
        {
          type: 'DICE_ROLLED',
          seat: 2,
          value: 5,
          baseValue: 5,
          dieType: 'd6',
          bonus: null,
          hidden: true,
          doomPassive: false,
          mindHexCurse: false,
          modifications: [],
          turnNumber: 3,
        },
      ],
      'dice',
    );
    expect(steps.map((step) => step.kind)).toEqual(['dice', 'dice']);
    expect(steps[0]).toMatchObject({
      kind: 'dice',
      skillName: 'THOU SHALT NOT PASS!',
      dieType: 'd4',
      value: 3,
      hidden: false,
    });
    expect(steps[1]).toMatchObject({
      kind: 'dice',
      dieType: 'd6',
      value: 5,
      hidden: true,
    });
  });

  it('maps passive defense, pushed-back tokens, Void returns, and notices', () => {
    const steps = expandEvents(
      [
        {
          type: 'PASSIVE_DEFENSE',
          passiveId: 'sentry-strength-of-suns',
          defenderSeat: 2,
          attackerSeat: 0,
          victimTokenId: 's2-t0',
          attackerTokenId: 's0-t0',
          defenderRoll: 5,
          attackerRoll: 2,
          defended: true,
          effectType: 'pushBack',
          ringIndex: 6,
          victimProgress: 32,
        },
        {
          type: 'TOKEN_PUSHED_BACK',
          seat: 0,
          tokenId: 's0-t0',
          fromProgress: 6,
          toProgress: 5,
          path: [5],
        },
        {
          type: 'SKILL_TOKEN_RETURNED',
          seat: 0,
          targetSeat: 2,
          tokenId: 's2-t0',
          fromProgress: 10,
        },
        {
          type: 'NO_VALID_MOVES',
          seat: 0,
          value: 4,
          hidden: true,
        },
        {
          type: 'EXTRA_TURN',
          seat: 2,
          value: 6,
          hidden: false,
          reason: 'six',
        },
      ],
      'fx',
    );
    expect(steps.map((step) => step.kind)).toEqual([
      'passiveDefense',
      'move',
      'skillReturn',
      'notice',
      'notice',
    ]);
    expect(steps[0]).toMatchObject({
      passiveId: 'sentry-strength-of-suns',
      defenderRoll: 5,
      attackerRoll: 2,
      defended: true,
      duration: TIMINGS.passiveDefense,
    });
    expect(steps[1]).toMatchObject({
      kind: 'move',
      tokenId: 's0-t0',
      fromProgress: 6,
      toProgress: 5,
    });
    expect(steps[2]).toMatchObject({
      kind: 'skillReturn',
      tokenId: 's2-t0',
      duration: TIMINGS.voidReturn,
    });
    expect(steps[3]).toMatchObject({ noticeType: 'noMoves', hidden: true });
    expect(steps[4]).toMatchObject({ noticeType: 'extraTurn', value: 6 });
  });

  it('maps the manual Flight of Mjolnir D3 roll into its own step', () => {
    const steps = expandEvents(
      [
        {
          type: 'MJOLNIR_FLIGHT_ROLLED',
          seat: 0,
          tokenId: 's0-t0',
          value: 3,
          dieType: 'd3',
          turnNumber: 2,
        },
      ],
      'mjolnir',
    );
    expect(steps.map((step) => step.kind)).toEqual(['mjolnirRolled']);
    expect(steps[0]).toMatchObject({
      kind: 'mjolnirRolled',
      seat: 0,
      tokenId: 's0-t0',
      value: 3,
      duration: TIMINGS.dice,
    });
  });

  it('carries the finish extra-roll reason onto the extra turn notice', () => {
    const steps = expandEvents(
      [
        { type: 'TOKEN_FINISHED', seat: 0, tokenId: 's0-t0' },
        { type: 'EXTRA_TURN', seat: 0, value: 1, hidden: false, reason: 'finish' },
      ],
      'finish-extra',
    );
    expect(steps.map((step) => step.kind)).toEqual(['finish', 'notice']);
    expect(steps[1]).toMatchObject({
      noticeType: 'extraTurn',
      value: 1,
      extraReason: 'finish',
    });
  });

  it('maps the manual Doom bonus D2 roll and STUN consumption steps', () => {
    const steps = expandEvents(
      [
        {
          type: 'DICE_ROLLED',
          seat: 0,
          value: 5,
          baseValue: 5,
          dieType: 'd6',
          bonus: null,
          hidden: false,
          doomPassive: true,
          mindHexCurse: false,
          bonusPending: true,
          modifications: [],
          turnNumber: 1,
        },
        {
          type: 'DICE_BONUS_ROLLED',
          seat: 0,
          baseValue: 5,
          bonus: { dieType: 'd2', value: 2 },
          value: 7,
          hidden: false,
          turnNumber: 1,
        },
        {
          type: 'STUN_CONSUMED',
          seat: 2,
          tokenId: 's2-t0',
          value: 4,
          hidden: false,
          turnNumber: 2,
        },
      ],
      'bonus',
    );
    expect(steps.map((step) => step.kind)).toEqual(['dice', 'dice', 'stunConsumed']);
    expect(steps[0]).toMatchObject({ bonusPending: true, doomPassive: true });
    expect(steps[1]).toMatchObject({
      dieType: 'd2',
      bonus: { dieType: 'd2', value: 2 },
      value: 7,
      baseValue: 5,
      doomPassive: true,
    });
    expect(steps[2]).toMatchObject({
      seat: 2,
      tokenId: 's2-t0',
      value: 4,
      hidden: false,
    });
  });

  it('gives base-exit moves a fixed hop duration', () => {
    const steps = expandEvents(
      [
        {
          type: 'TOKEN_MOVED',
          seat: 0,
          tokenId: 's0-t0',
          fromProgress: -1,
          toProgress: 0,
          path: [0],
          exitsBase: true,
        },
      ],
      'exit',
    );
    expect(steps[0]?.duration).toBe(TIMINGS.moveExitBase);
  });
});
