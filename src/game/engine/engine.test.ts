import { describe, expect, it } from 'vitest';
import {
  FINISH_PROGRESS,
  getRingGlobalIndex,
  RING,
  START_INDICES,
} from '../board/geometry';
import { createMatch } from './createMatch';
import { computeValidMoves, getActiveSeat } from './moves';
import { reduce } from './reduce';
import { addStatusEffect, getPlayerStatuses, getTokenStatuses } from './statuses';
import type {
  EngineResult,
  GameEvent,
  GameState,
  Seat,
  SuccessResult,
} from './types';

function ok(result: EngineResult): SuccessResult {
  if (!result.ok) {
    throw new Error(`${result.code}: ${result.message}`);
  }
  return result;
}

function scriptedRng(values: number[]) {
  let index = 0;
  return (sides = 6): number => {
    const raw = values[index] ?? 1;
    index += 1;
    const value = Math.max(1, Math.min(sides, raw));
    return (value - 0.5) / sides;
  };
}

function setProgress(
  state: GameState,
  seat: Seat,
  tokenIndex: 0 | 1 | 2 | 3,
  progress: number,
): void {
  const token = state.players[seat]?.tokens[tokenIndex];
  if (!token) throw new Error(`Missing token s${seat}-t${tokenIndex}`);
  token.progress = progress;
}

function eventsOf<K extends GameEvent['type']>(
  events: GameEvent[],
  type: K,
): Extract<GameEvent, { type: K }>[] {
  return events.filter((event): event is Extract<GameEvent, { type: K }> => event.type === type);
}

function captureSetup(victimGauge = 0): GameState {
  const state = createMatch(['doom', 'scarlet'], 'capture-setup');
  state.players[2]!.gauge = victimGauge;
  setProgress(state, 0, 0, 2);
  setProgress(state, 0, 1, 0); // keep Doom D8 passive off
  setProgress(state, 2, 0, 32); // ring index 6, same as Doom progress 6
  return state;
}

describe('match setup and core Ludo rules', () => {
  it('creates 2/3/4 player matches with zero Gauge, empty statuses, and four tokens each', () => {
    for (const factions of [
      ['doom', 'scarlet'],
      ['doom', 'scarlet', 'thor'],
      ['doom', 'scarlet', 'thor', 'sentry'],
    ] as const) {
      const state = createMatch([...factions], 'setup');
      expect(state.playerCount).toBe(factions.length);
      expect(state.phase).toBe('roll');
      expect(state.statusEffects).toEqual([]);
      expect(state.pendingSkill).toBeNull();
      expect(state.diceType).toBeNull();
      for (const seat of state.order) {
        const player = state.players[seat]!;
        expect(player.tokens).toHaveLength(4);
        expect(player.gauge).toBe(0);
        expect(player.tokens.every((token) => token.progress === -1)).toBe(true);
      }
    }
    expect(() => createMatch(['doom', 'doom'])).toThrow();
    expect(() => createMatch(['doom'])).toThrow();
  });

  it('stores participant names and human/computer types from setup metadata', () => {
    const state = createMatch(
      ['doom', 'scarlet', 'thor', 'sentry'],
      'metadata',
      [
        { name: 'Alice', participantType: 'human' },
        { name: 'Bob', participantType: 'human' },
        { name: 'Cara', participantType: 'human' },
        { name: 'COM 1', participantType: 'computer' },
      ],
    );
    expect(state.players[0]).toMatchObject({
      name: 'Alice',
      participantType: 'human',
      factionId: 'doom',
    });
    expect(state.players[1]).toMatchObject({ name: 'Bob', participantType: 'human' });
    expect(state.players[2]).toMatchObject({ name: 'Cara', participantType: 'human' });
    expect(state.players[3]).toMatchObject({
      name: 'COM 1',
      participantType: 'computer',
      factionId: 'sentry',
    });

    const fallback = createMatch(['doom', 'scarlet'], 'metadata-fallback', [
      { name: '  ', participantType: 'human' },
      { name: '', participantType: 'computer' },
    ]);
    expect(fallback.players[0]).toMatchObject({
      name: 'Player 1',
      participantType: 'human',
    });
    expect(fallback.players[2]).toMatchObject({
      name: 'COM 1',
      participantType: 'computer',
    });

    const legacy = createMatch(['doom', 'scarlet'], 'legacy');
    expect(legacy.players[0]).toMatchObject({
      name: 'Player 1',
      participantType: 'human',
    });
    expect(legacy.players[2]).toMatchObject({
      name: 'Player 2',
      participantType: 'human',
    });

    expect(() =>
      createMatch(['doom', 'scarlet'], 'bad-meta', [
        { name: 'Only one', participantType: 'human' },
      ]),
    ).toThrow();
  });

  it('deploys only on a 6, exits base, and grants an extra roll', () => {
    const state = createMatch(['scarlet', 'doom'], 'deploy');
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([6])));
    expect(eventsOf(rolled.events, 'DICE_ROLLED')[0]).toMatchObject({
      value: 6,
      dieType: 'd6',
      doomPassive: false,
    });
    expect(rolled.state.phase).toBe('move');
    const moves = computeValidMoves(rolled.state, 0, 6);
    expect(moves).toHaveLength(4);
    expect(moves.every((move) => move.exitsBase && move.toProgress === 0)).toBe(true);

    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[0]?.tokens[0]?.progress).toBe(0);
    expect(moved.state.players[0]?.stats.captures).toBe(0);
    expect(getActiveSeat(moved.state)).toBe(0);
    expect(moved.state.phase).toBe('roll');
    expect(eventsOf(moved.events, 'EXTRA_TURN')).toHaveLength(1);
  });

  it('auto-passes when no token can move', () => {
    const state = createMatch(['scarlet', 'doom'], 'pass');
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([2])));
    expect(rolled.state.phase).toBe('roll');
    expect(getActiveSeat(rolled.state)).toBe(2);
    expect(eventsOf(rolled.events, 'NO_VALID_MOVES')).toHaveLength(1);
  });

  it('rejects wrong phase, wrong token ownership, and illegal moves', () => {
    const state = createMatch(['scarlet', 'doom'], 'validation');
    setProgress(state, 0, 0, 55);
    setProgress(state, 0, 1, 56);
    setProgress(state, 0, 2, 56);
    setProgress(state, 0, 3, 56);

    const movedBeforeRoll = reduce(state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([]));
    expect(movedBeforeRoll.ok).toBe(false);
    if (!movedBeforeRoll.ok) expect(movedBeforeRoll.code).toBe('WRONG_PHASE');

    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([1])));
    expect(rolled.state.phase).toBe('move');

    const wrongOwner = reduce(
      rolled.state,
      { type: 'MOVE_TOKEN', tokenId: 's2-t0' },
      scriptedRng([]),
    );
    expect(wrongOwner.ok).toBe(false);
    if (!wrongOwner.ok) expect(wrongOwner.code).toBe('INVALID_TOKEN');

    const illegal = reduce(
      rolled.state,
      { type: 'MOVE_TOKEN', tokenId: 's0-t1' },
      scriptedRng([]),
    );
    expect(illegal.ok).toBe(false);
    if (!illegal.ok) expect(illegal.code).toBe('INVALID_MOVE');

    const secondRoll = reduce(rolled.state, { type: 'ROLL' }, scriptedRng([2]));
    expect(secondRoll.ok).toBe(false);
    if (!secondRoll.ok) expect(secondRoll.code).toBe('WRONG_PHASE');
  });

  it('requires an exact roll to finish and ends the match when all four tokens finish', () => {
    const overshootState = createMatch(['scarlet', 'doom'], 'overshoot');
    setProgress(overshootState, 0, 0, 55);
    setProgress(overshootState, 0, 1, 56);
    setProgress(overshootState, 0, 2, 56);
    setProgress(overshootState, 0, 3, 56);
    const overshoot = ok(reduce(overshootState, { type: 'ROLL' }, scriptedRng([2])));
    expect(overshoot.state.phase).toBe('roll');
    expect(eventsOf(overshoot.events, 'NO_VALID_MOVES')).toHaveLength(1);
    expect(getActiveSeat(overshoot.state)).toBe(2);

    const finishState = createMatch(['scarlet', 'doom'], 'finish');
    setProgress(finishState, 0, 0, 55);
    setProgress(finishState, 0, 1, 56);
    setProgress(finishState, 0, 2, 56);
    setProgress(finishState, 0, 3, 56);
    const rolled = ok(reduce(finishState, { type: 'ROLL' }, scriptedRng([1])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(moved.state.phase).toBe('gameOver');
    expect(moved.state.winnerSeat).toBe(0);
    expect(moved.state.players[0]?.tokens[0]?.progress).toBe(56);
    expect(eventsOf(moved.events, 'TOKEN_FINISHED')).toHaveLength(1);
    expect(eventsOf(moved.events, 'GAME_OVER')).toHaveLength(1);
    expect(moved.state.rankings[0]).toMatchObject({ seat: 0, rank: 1, tokensFinished: 4 });
    const after = reduce(moved.state, { type: 'ROLL' }, scriptedRng([1]));
    expect(after.ok).toBe(false);
    if (!after.ok) expect(after.code).toBe('GAME_OVER');
  });

  it('cycles turn order across 3 seats and grants extra turns only for a rolled 6', () => {
    let state = createMatch(['scarlet', 'doom', 'sentry'], 'order');
    const seen: Seat[] = [getActiveSeat(state)];
    for (let i = 0; i < 5; i += 1) {
      const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([2])));
      state = rolled.state;
      seen.push(getActiveSeat(state));
    }
    expect(seen).toEqual([0, 1, 2, 0, 1, 2]);
  });
});

describe('Gauge system and stomp captures', () => {
  it('awards exactly 1 Gauge to the victim owner per successful stomp', () => {
    const rolled = ok(reduce(captureSetup(), { type: 'ROLL' }, scriptedRng([4])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(-1);
    expect(moved.state.players[2]?.gauge).toBe(1);
    expect(moved.state.players[0]?.gauge).toBe(0);
    expect(eventsOf(moved.events, 'GAUGE_CHANGED')).toHaveLength(1);
    expect(eventsOf(moved.events, 'GAUGE_CHANGED')[0]).toMatchObject({
      seat: 2,
      delta: 1,
      gauge: 1,
      reason: 'stomp',
    });
    expect(eventsOf(moved.events, 'TOKENS_CAPTURED')).toHaveLength(1);
    expect(moved.state.players[0]?.stats.captures).toBe(1);
  });

  it('does not award Gauge or capture on a safe tile', () => {
    const safeIndex = 8; // start 0 + 4 + 4 => ring index 8 (safe star)
    expect(RING[safeIndex]).toBeDefined();
    const state = createMatch(['doom', 'scarlet'], 'safe');
    const landingProgress = 4 + 4; // Doom seat 0 progress 8 => ring index 8 (safe)
    expect(getRingGlobalIndex(0, landingProgress)).toBe(safeIndex);
    const victimProgress = (safeIndex - START_INDICES[2]! + 52) % 52;
    setProgress(state, 0, 0, 4);
    setProgress(state, 0, 1, 0);
    setProgress(state, 2, 0, victimProgress);
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(victimProgress);
    expect(moved.state.players[2]?.gauge).toBe(0);
    expect(eventsOf(moved.events, 'TOKENS_CAPTURED')).toHaveLength(0);
    expect(eventsOf(moved.events, 'GAUGE_CHANGED')).toHaveLength(0);
    expect(getPlayerStatuses(moved.state, 0, 'd4NextRoll')).toHaveLength(0);
  });

  it('awards Gauge once for each successfully stomped victim in a multi-capture', () => {
    const state = createMatch(['doom', 'scarlet', 'thor'], 'multi');
    setProgress(state, 0, 0, 2);
    setProgress(state, 0, 1, 0);
    setProgress(state, 1, 0, 45); // ring 6
    setProgress(state, 2, 0, 32); // ring 6
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([2, 5])),
    );
    expect(moved.state.players[1]?.tokens[0]?.progress).toBe(-1);
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(-1);
    expect(moved.state.players[1]?.gauge).toBe(1);
    expect(moved.state.players[2]?.gauge).toBe(1);
    const captured = eventsOf(moved.events, 'TOKENS_CAPTURED');
    expect(captured).toHaveLength(1);
    expect(captured[0]?.victims).toHaveLength(2);
    const gaugeEvents = eventsOf(moved.events, 'GAUGE_CHANGED').filter(
      (event) => event.reason === 'stomp',
    );
    expect(gaugeEvents).toHaveLength(2);
    expect(gaugeEvents.map((event) => event.seat).sort()).toEqual([1, 2]);
  });

  it('caps Gauge at 3 bars and discards overflow rewards', () => {
    const nearFull = ok(
      reduce(
        ok(reduce(captureSetup(2), { type: 'ROLL' }, scriptedRng([4]))).state,
        { type: 'MOVE_TOKEN', tokenId: 's0-t0' },
        scriptedRng([]),
      ),
    );
    expect(nearFull.state.players[2]?.gauge).toBe(3);
    expect(eventsOf(nearFull.events, 'GAUGE_CHANGED')).toHaveLength(1);

    const full = ok(
      reduce(
        ok(reduce(captureSetup(3), { type: 'ROLL' }, scriptedRng([4]))).state,
        { type: 'MOVE_TOKEN', tokenId: 's0-t0' },
        scriptedRng([]),
      ),
    );
    expect(full.state.players[2]?.gauge).toBe(3);
    expect(eventsOf(full.events, 'GAUGE_CHANGED')).toHaveLength(0);
  });

  it('has independent Gauge values per player', () => {
    const state = createMatch(['doom', 'scarlet', 'thor'], 'independent');
    state.players[0]!.gauge = 1;
    state.players[1]!.gauge = 2;
    state.players[2]!.gauge = 0;
    expect(state.players[0]?.gauge).toBe(1);
    expect(state.players[1]?.gauge).toBe(2);
    expect(state.players[2]?.gauge).toBe(0);
  });
});

describe('Dr. Doom skills', () => {
  it('THERE IS ONLY DOOM: rolls D8 with exactly one token outside base, otherwise D6', () => {
    const oneOut = createMatch(['doom', 'scarlet'], 'doom-d8');
    setProgress(oneOut, 0, 0, 5);
    const d8 = ok(reduce(oneOut, { type: 'ROLL' }, scriptedRng([7])));
    expect(d8.state.diceType).toBe('d8');
    expect(d8.state.dice).toBe(7);
    expect(eventsOf(d8.events, 'DICE_ROLLED')[0]).toMatchObject({
      dieType: 'd8',
      value: 7,
      doomPassive: true,
    });
    const moves = computeValidMoves(d8.state, 0, 7);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ tokenId: 's0-t0', fromProgress: 5, toProgress: 12 });
    // base deployment needs a 6; 7 does not deploy
    expect(moves.some((move) => move.exitsBase)).toBe(false);

    const twoOut = createMatch(['doom', 'scarlet'], 'doom-d6-two');
    setProgress(twoOut, 0, 0, 5);
    setProgress(twoOut, 0, 1, 0);
    const d6 = ok(reduce(twoOut, { type: 'ROLL' }, scriptedRng([3])));
    expect(d6.state.diceType).toBe('d6');
    expect(eventsOf(d6.events, 'DICE_ROLLED')[0]).toMatchObject({
      dieType: 'd6',
      doomPassive: false,
    });

    const zeroOut = createMatch(['doom', 'scarlet'], 'doom-d6-zero');
    const noTokens = ok(reduce(zeroOut, { type: 'ROLL' }, scriptedRng([2])));
    expect(eventsOf(noTokens.events, 'DICE_ROLLED')[0]).toMatchObject({
      dieType: 'd6',
      doomPassive: false,
    });
  });

  it('THERE IS ONLY DOOM does not modify other players dice', () => {
    const state = createMatch(['scarlet', 'doom'], 'others-dice');
    state.activeIndex = 1; // Doom active with exactly one outside
    setProgress(state, 2, 0, 5);
    const doomRoll = ok(reduce(state, { type: 'ROLL' }, scriptedRng([7])));
    expect(doomRoll.state.diceType).toBe('d8');
    expect(doomRoll.state.dice).toBe(7);
    // Let Doom finish by moving then Scarlet becomes active, or inspect Scarlet at start directly.
    const scarletState = createMatch(['scarlet', 'doom'], 'scarlet-dice');
    setProgress(scarletState, 2, 0, 5); // Doom has one outside, but Scarlet is active
    const scarletRoll = ok(reduce(scarletState, { type: 'ROLL' }, scriptedRng([3])));
    expect(eventsOf(scarletRoll.events, 'DICE_ROLLED')[0]).toMatchObject({
      dieType: 'd6',
      value: 3,
      doomPassive: false,
    });
  });

  it('DOOMBOTS costs 1 Gauge, pushes up to 2 different enemy tokens outside base back 1 square, and does not end the turn', () => {
    const state = createMatch(['doom', 'scarlet'], 'doombots');
    state.players[0]!.gauge = 1;
    setProgress(state, 2, 0, 0); // boundary: cannot step back
    setProgress(state, 2, 1, 10);
    setProgress(state, 2, 2, 56); // finished: not a target
    setProgress(state, 2, 3, 20);

    const begin = ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])));
    expect(begin.state.phase).toBe('skillTarget');
    expect(begin.state.pendingSkill).toMatchObject({
      skillId: 'doom-doombots',
      targetType: 'upToEnemyTokens',
      minTargets: 1,
      maxTargets: 2,
    });
    expect(begin.state.players[0]?.gauge).toBe(1); // not consumed before confirmation

    const invalidBoundary = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
      scriptedRng([]),
    );
    expect(invalidBoundary.ok).toBe(false);
    if (!invalidBoundary.ok) expect(invalidBoundary.code).toBe('INVALID_SKILL_TARGET');

    const invalidFinished = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t2'] },
      scriptedRng([]),
    );
    expect(invalidFinished.ok).toBe(false);

    const duplicate = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t1', 's2-t1'] },
      scriptedRng([]),
    );
    expect(duplicate.ok).toBe(false);

    const tooMany = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t1', 's2-t3', 's2-t0'] },
      scriptedRng([]),
    );
    expect(tooMany.ok).toBe(false);

    const cancelled = ok(reduce(begin.state, { type: 'CANCEL_SKILL' }, scriptedRng([])));
    expect(cancelled.state.phase).toBe('roll');
    expect(cancelled.state.pendingSkill).toBeNull();
    expect(cancelled.state.players[0]?.gauge).toBe(1);

    const beginAgain = ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])));
    const confirmed = ok(
      reduce(
        beginAgain.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t1', 's2-t3'] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.phase).toBe('roll');
    expect(getActiveSeat(confirmed.state)).toBe(0);
    expect(confirmed.state.players[0]?.gauge).toBe(0);
    expect(confirmed.state.players[2]?.tokens[1]?.progress).toBe(9);
    expect(confirmed.state.players[2]?.tokens[3]?.progress).toBe(19);
    expect(confirmed.state.players[2]?.tokens[0]?.progress).toBe(0);
    const gauge = eventsOf(confirmed.events, 'GAUGE_CHANGED');
    expect(gauge).toHaveLength(1);
    expect(gauge[0]).toMatchObject({ seat: 0, delta: -1, reason: 'activeSkill' });
    expect(eventsOf(confirmed.events, 'TOKEN_MOVED')).toHaveLength(2);
    expect(eventsOf(confirmed.events, 'SKILL_ACTIVATED')[0]).toMatchObject({
      skillType: 'active',
      gaugeCost: 1,
      animationId: 'doom-doombots',
    });
  });

  it('DOOMBOTS requires at least 1 Gauge bar', () => {
    const state = createMatch(['doom', 'scarlet'], 'doombots-gauge');
    setProgress(state, 2, 0, 10);
    const blocked = reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([]));
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.code).toBe('SKILL_INSUFFICIENT_GAUGE');
  });

  it('KNEEL BEFORE DOOM! consumes 3 Gauge and skips exactly one enemy turn', () => {
    const state = createMatch(['doom', 'scarlet'], 'kneel');
    state.players[0]!.gauge = 3;
    const begin = ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])));
    expect(begin.state.phase).toBe('skillTarget');
    expect(begin.state.players[0]?.gauge).toBe(3);

    const cancelled = ok(reduce(begin.state, { type: 'CANCEL_SKILL' }, scriptedRng([])));
    expect(cancelled.state.players[0]?.gauge).toBe(3);

    const confirmed = ok(
      reduce(
        ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([]))).state,
        { type: 'CONFIRM_SKILL', targetSeats: [2] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.players[0]?.gauge).toBe(0);
    expect(confirmed.state.phase).toBe('roll');
    expect(getActiveSeat(confirmed.state)).toBe(0);
    expect(getPlayerStatuses(confirmed.state, 2, 'skipNextTurn')).toHaveLength(1);
    const types = confirmed.events.map((event) => event.type);
    expect(types).toContain('SKILL_ACTIVATED');
    expect(types).toContain('GAUGE_CHANGED');
    expect(types).toContain('STATUS_APPLIED');
    expect(types).toContain('SKILL_ULTIMATE_ENDED');
    expect(eventsOf(confirmed.events, 'SKILL_ACTIVATED')[0]).toMatchObject({
      skillType: 'ultimate',
      gaugeCost: 3,
      targetSeats: [2],
      animationId: 'doom-kneel-before-doom',
    });
    const gaugeSpend = eventsOf(confirmed.events, 'GAUGE_CHANGED').find(
      (event) => event.delta < 0,
    );
    expect(gaugeSpend).toMatchObject({ seat: 0, delta: -3, reason: 'ultimateSkill' });

    const skipped = ok(reduce(confirmed.state, { type: 'ROLL' }, scriptedRng([1])));
    expect(getActiveSeat(skipped.state)).toBe(0);
    expect(eventsOf(skipped.events, 'TURN_SKIPPED')).toEqual([
      { type: 'TURN_SKIPPED', seat: 2 },
    ]);
    expect(getPlayerStatuses(skipped.state, 2, 'skipNextTurn')).toHaveLength(0);

    const next = ok(reduce(skipped.state, { type: 'ROLL' }, scriptedRng([2])));
    expect(getActiveSeat(next.state)).toBe(2);
    expect(eventsOf(next.events, 'TURN_SKIPPED')).toHaveLength(0);
  });
});

describe('Scarlet Witch skills', () => {
  it('MIND HEX curses the enemy with D4 next roll when a token is passed, and consumes it on that roll', () => {
    const state = createMatch(['doom', 'scarlet'], 'mind-hex-pass');
    setProgress(state, 0, 0, 2);
    setProgress(state, 0, 1, 0); // disable Doom solo D8
    setProgress(state, 2, 0, 30); // Scarlet start 26 + 30 => ring 4, passed on 2 -> 6
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(getPlayerStatuses(moved.state, 0, 'd4NextRoll')).toHaveLength(1);
    expect(eventsOf(moved.events, 'STATUS_APPLIED').filter((e) => e.effectType === 'd4NextRoll')).toHaveLength(1);
    expect(moved.state.players[2]?.gauge).toBe(0);

    const nextDoomTurn: GameState = {
      ...moved.state,
      activeIndex: 0, // Doom seat 0 is the owner cursed by Mind Hex
      phase: 'roll',
      dice: null,
      diceType: null,
      rollHidden: false,
    };
    setProgress(nextDoomTurn, 2, 0, 10); // move Scarlet clear of collisions
    const d4 = ok(reduce(nextDoomTurn, { type: 'ROLL' }, scriptedRng([4])));
    expect(d4.state.diceType).toBe('d4');
    expect(d4.state.dice).toBe(4);
    expect(eventsOf(d4.events, 'DICE_ROLLED')[0]).toMatchObject({
      dieType: 'd4',
      mindHexCurse: true,
      value: 4,
    });
    expect(getPlayerStatuses(d4.state, 0, 'd4NextRoll')).toHaveLength(0);
  });

  it('MIND HEX triggers only once when the same move passes one Scarlet token and stomps another', () => {
    const state = createMatch(['doom', 'scarlet'], 'mind-hex-once');
    setProgress(state, 0, 0, 2);
    setProgress(state, 0, 1, 0);
    setProgress(state, 2, 0, 30); // passed on ring 4
    setProgress(state, 2, 1, 32); // stomped on ring 6
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(30);
    expect(moved.state.players[2]?.tokens[1]?.progress).toBe(-1);
    expect(moved.state.players[2]?.gauge).toBe(1);
    expect(getPlayerStatuses(moved.state, 0, 'd4NextRoll')).toHaveLength(1);
    expect(eventsOf(moved.events, 'STATUS_APPLIED').filter((e) => e.effectType === 'd4NextRoll')).toHaveLength(1);
  });

  it('LUCK HEX costs 1 Gauge, uses the smaller of two dice for the hexed token only, and consumes after movement', () => {
    const state = createMatch(['scarlet', 'doom'], 'luck-hex');
    state.players[0]!.gauge = 1;
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 0); // 2 outside so Doom passive stays D6

    const begin = ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])));
    expect(begin.state.pendingSkill?.targetType).toBe('enemyToken');
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.players[0]?.gauge).toBe(0);
    expect(getTokenStatuses(confirmed.state, 's2-t0', 'luckHex')).toHaveLength(1);
    expect(eventsOf(confirmed.events, 'STATUS_APPLIED').find((e) => e.effectType === 'luckHex')).toBeDefined();

    const doomTurn: GameState = {
      ...confirmed.state,
      activeIndex: 1,
      phase: 'roll',
      dice: null,
      diceType: null,
      rollHidden: false,
    };
    const rolled = ok(reduce(doomTurn, { type: 'ROLL' }, scriptedRng([5, 2])));
    const diceEvent = eventsOf(rolled.events, 'DICE_ROLLED')[0]!;
    expect(diceEvent.value).toBe(5);
    expect(diceEvent.modifications).toEqual([
      { tokenId: 's2-t0', type: 'luckHex', dieType: 'd6', value: 2 },
    ]);
    const moves = computeValidMoves(rolled.state, 2, 5);
    expect(moves.find((m) => m.tokenId === 's2-t0')).toMatchObject({
      fromProgress: 10,
      toProgress: 12,
      path: [11, 12],
    });
    expect(moves.find((m) => m.tokenId === 's2-t1')).toMatchObject({
      fromProgress: 0,
      toProgress: 5,
      path: [1, 2, 3, 4, 5],
    });

    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(12);
    expect(getTokenStatuses(moved.state, 's2-t0', 'luckHex')).toHaveLength(0);
    expect(moved.state.players[2]?.tokens[1]?.progress).toBe(0);
  });

  it('TWISTING HEX costs 3 Gauge, reverses the selected token next movement, and consumes after movement', () => {
    const state = createMatch(['scarlet', 'doom'], 'twisting-hex');
    state.players[0]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 0);

    const begin = ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])));
    const confirmed = ok(
      reduce(begin.state, { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] }, scriptedRng([])),
    );
    expect(confirmed.state.players[0]?.gauge).toBe(0);
    expect(getTokenStatuses(confirmed.state, 's2-t0', 'twistingHex')).toHaveLength(1);
    expect(confirmed.events.map((event) => event.type)).toContain('SKILL_ULTIMATE_ENDED');
    expect(eventsOf(confirmed.events, 'SKILL_ACTIVATED')[0]).toMatchObject({
      skillType: 'ultimate',
      gaugeCost: 3,
    });

    const doomTurn: GameState = {
      ...confirmed.state,
      activeIndex: 1,
      phase: 'roll',
      dice: null,
      diceType: null,
      rollHidden: false,
    };
    const rolled = ok(reduce(doomTurn, { type: 'ROLL' }, scriptedRng([4])));
    const moves = computeValidMoves(rolled.state, 2, 4);
    expect(moves.find((m) => m.tokenId === 's2-t0')).toMatchObject({
      fromProgress: 10,
      toProgress: 6,
      path: [9, 8, 7, 6],
      reverse: true,
    });
    expect(moves.find((m) => m.tokenId === 's2-t1')).toMatchObject({
      fromProgress: 0,
      toProgress: 4,
    });
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(6);
    expect(getTokenStatuses(moved.state, 's2-t0', 'twistingHex')).toHaveLength(0);
    expect(moved.state.players[2]?.tokens[1]?.progress).toBe(0);
  });
});

describe('The Sentry skills', () => {
  it('STRENGTH OF SUNS wins a D6 duel, prevents the stomp, pushes the attacker back 1, and awards no Gauge', () => {
    const state = createMatch(['doom', 'sentry'], 'strength-of-suns-win');
    setProgress(state, 0, 0, 2);
    setProgress(state, 0, 1, 0);
    setProgress(state, 2, 0, 32); // ring 6
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([5, 2])),
    );
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(32);
    expect(moved.state.players[0]?.tokens[0]?.progress).toBe(5);
    expect(moved.state.players[2]?.gauge).toBe(0);
    expect(moved.state.players[0]?.stats.captures).toBe(0);
    expect(eventsOf(moved.events, 'TOKENS_CAPTURED')).toHaveLength(0);
    expect(eventsOf(moved.events, 'GAUGE_CHANGED')).toHaveLength(0);
    expect(eventsOf(moved.events, 'PASSIVE_DEFENSE')[0]).toMatchObject({
      passiveId: 'sentry-strength-of-suns',
      defenderRoll: 5,
      attackerRoll: 2,
      defended: true,
      effectType: 'pushBack',
    });
    expect(eventsOf(moved.events, 'TOKEN_PUSHED_BACK')[0]).toMatchObject({
      tokenId: 's0-t0',
      fromProgress: 6,
      toProgress: 5,
    });
  });

  it('STRENGTH OF SUNS lets a lower or tied defender roll proceed with a normal stomp and Gauge reward', () => {
    for (const rolls of [
      [2, 5],
      [4, 4],
    ]) {
      const state = createMatch(['doom', 'sentry'], 'strength-of-suns-fail');
      setProgress(state, 0, 0, 2);
      setProgress(state, 0, 1, 0);
      setProgress(state, 2, 0, 32);
      const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
      const moved = ok(
        reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng(rolls)),
      );
      expect(moved.state.players[2]?.tokens[0]?.progress).toBe(-1);
      expect(moved.state.players[0]?.tokens[0]?.progress).toBe(6);
      expect(moved.state.players[2]?.gauge).toBe(1);
      expect(eventsOf(moved.events, 'PASSIVE_DEFENSE')[0]).toMatchObject({
        defended: false,
        defenderRoll: rolls[0],
        attackerRoll: rolls[1],
      });
      expect(eventsOf(moved.events, 'TOKENS_CAPTURED')).toHaveLength(1);
      expect(eventsOf(moved.events, 'GAUGE_CHANGED')[0]).toMatchObject({
        seat: 2,
        delta: 1,
      });
    }
  });

  it('SOLAR BLAST costs 1 Gauge, hides the next roll without changing its value, and consumes the status', () => {
    const state = createMatch(['sentry', 'doom'], 'solar-blast');
    state.players[0]!.gauge = 1;
    setProgress(state, 2, 0, 2);
    setProgress(state, 2, 1, 0);
    const begin = ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])));
    expect(begin.state.pendingSkill?.targetType).toBe('enemyPlayer');
    const confirmed = ok(
      reduce(begin.state, { type: 'CONFIRM_SKILL', targetSeats: [2] }, scriptedRng([])),
    );
    expect(confirmed.state.players[0]?.gauge).toBe(0);
    expect(getPlayerStatuses(confirmed.state, 2, 'hiddenDiceResult')).toHaveLength(1);

    const doomTurn: GameState = {
      ...confirmed.state,
      activeIndex: 1,
      phase: 'roll',
      dice: null,
      diceType: null,
      rollHidden: false,
    };
    const rolled = ok(reduce(doomTurn, { type: 'ROLL' }, scriptedRng([3])));
    expect(rolled.state.dice).toBe(3);
    expect(rolled.state.rollHidden).toBe(true);
    expect(rolled.state.lastRoll).toEqual({
      seat: 2,
      value: 3,
      dieType: 'd6',
      hidden: true,
    });
    expect(eventsOf(rolled.events, 'DICE_ROLLED')[0]).toMatchObject({
      value: 3,
      hidden: true,
      dieType: 'd6',
    });
    expect(getPlayerStatuses(rolled.state, 2, 'hiddenDiceResult')).toHaveLength(0);
    expect(rolled.state.phase).toBe('move');
    const moves = computeValidMoves(rolled.state, 2, 3);
    expect(moves).toHaveLength(2);
    expect(moves.find((m) => m.tokenId === 's2-t0')?.toProgress).toBe(5);
  });

  it('SHADOW OF THE VOID returns one enemy token to base, gives the victim 1 Gauge, and gives The Sentry no Gauge', () => {
    const state = createMatch(['sentry', 'doom'], 'shadow-void');
    state.players[0]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 20);

    const begin = ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])));
    expect(begin.state.pendingSkill?.targetType).toBe('enemyToken');
    const invalidBase = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t2'] },
      scriptedRng([]),
    );
    expect(invalidBase.ok).toBe(false);
    expect(begin.state.players[0]?.gauge).toBe(3); // still not consumed on failed confirm

    const confirmed = ok(
      reduce(begin.state, { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] }, scriptedRng([])),
    );
    expect(confirmed.state.players[2]?.tokens[0]?.progress).toBe(-1);
    expect(confirmed.state.players[2]?.tokens[1]?.progress).toBe(20);
    expect(confirmed.state.players[0]?.gauge).toBe(0);
    expect(confirmed.state.players[2]?.gauge).toBe(1);
    expect(confirmed.state.phase).toBe('roll');
    expect(getActiveSeat(confirmed.state)).toBe(0);
    const gaugeEvents = eventsOf(confirmed.events, 'GAUGE_CHANGED');
    expect(gaugeEvents).toContainEqual(expect.objectContaining({ seat: 0, delta: -3 }));
    expect(gaugeEvents).toContainEqual(
      expect.objectContaining({ seat: 2, delta: 1, reason: 'shadowOfVoid' }),
    );
    expect(gaugeEvents.filter((e) => e.seat === 0 && e.delta > 0)).toHaveLength(0);
    expect(eventsOf(confirmed.events, 'SKILL_TOKEN_RETURNED')[0]).toMatchObject({
      seat: 0,
      targetSeat: 2,
      tokenId: 's2-t0',
      fromProgress: 10,
    });
    expect(confirmed.events.map((e) => e.type)).toContain('SKILL_ULTIMATE_ENDED');
  });

  it('SHADOW OF THE VOID discards victim Gauge when already full', () => {
    const state = createMatch(['sentry', 'doom'], 'shadow-void-full');
    state.players[0]!.gauge = 3;
    state.players[2]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    const begin = ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])));
    const confirmed = ok(
      reduce(begin.state, { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] }, scriptedRng([])),
    );
    expect(confirmed.state.players[2]?.gauge).toBe(3);
    expect(eventsOf(confirmed.events, 'GAUGE_CHANGED').filter((e) => e.delta > 0)).toHaveLength(0);
  });
});

describe('Thor skills', () => {
  it('MIGHT OF ASGARDIAN wins the D6 duel, prevents the stomp, lets both tokens share the tile, and awards no Gauge', () => {
    const state = createMatch(['doom', 'thor'], 'might-win');
    setProgress(state, 0, 0, 2);
    setProgress(state, 0, 1, 0);
    setProgress(state, 2, 0, 32); // ring 6
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([5, 2])),
    );
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(32);
    expect(moved.state.players[0]?.tokens[0]?.progress).toBe(6);
    expect(moved.state.players[2]?.gauge).toBe(0);
    expect(eventsOf(moved.events, 'TOKENS_CAPTURED')).toHaveLength(0);
    expect(eventsOf(moved.events, 'PASSIVE_DEFENSE')[0]).toMatchObject({
      passiveId: 'thor-might-of-asgardian',
      defended: true,
      effectType: 'sharedTile',
    });
    const protection = moved.state.statusEffects.filter(
      (status) => status.type === 'sharedTileProtection',
    );
    expect(protection).toHaveLength(1);
    expect(protection[0]).toMatchObject({
      targetTokenId: 's2-t0',
      secondaryTokenId: 's0-t0',
    });

    // The Thor token moves away on its turn; temporary shared protection expires.
    const thorRoll = ok(reduce(moved.state, { type: 'ROLL' }, scriptedRng([1])));
    const thorMove = ok(
      reduce(thorRoll.state, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(thorMove.state.players[2]?.tokens[0]?.progress).toBe(33);
    expect(
      thorMove.state.statusEffects.filter((status) => status.type === 'sharedTileProtection'),
    ).toHaveLength(0);
  });

  it('MIGHT OF ASGARDIAN lets lower or tied defender rolls proceed with a normal stomp', () => {
    for (const rolls of [
      [2, 5],
      [4, 4],
    ]) {
      const state = createMatch(['doom', 'thor'], 'might-fail');
      setProgress(state, 0, 0, 2);
      setProgress(state, 0, 1, 0);
      setProgress(state, 2, 0, 32);
      const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
      const moved = ok(
        reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng(rolls)),
      );
      expect(moved.state.players[2]?.tokens[0]?.progress).toBe(-1);
      expect(moved.state.players[2]?.gauge).toBe(1);
      expect(eventsOf(moved.events, 'PASSIVE_DEFENSE')[0]).toMatchObject({ defended: false });
      expect(eventsOf(moved.events, 'TOKENS_CAPTURED')).toHaveLength(1);
    }
  });

  it('FLIGHT OF MJOLNIR costs 1 Gauge, adds a D3 to the selected token next move only, and consumes after movement', () => {
    const state = createMatch(['thor', 'doom'], 'mjolnir');
    state.players[0]!.gauge = 1;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 20);
    const begin = ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])));
    expect(begin.state.pendingSkill?.targetType).toBe('ownToken');
    const invalidEnemy = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
      scriptedRng([]),
    );
    expect(invalidEnemy.ok).toBe(false);
    const confirmed = ok(
      reduce(begin.state, { type: 'CONFIRM_SKILL', targetTokenIds: ['s0-t0'] }, scriptedRng([])),
    );
    expect(confirmed.state.players[0]?.gauge).toBe(0);
    expect(getTokenStatuses(confirmed.state, 's0-t0', 'mjolnirFlight')).toHaveLength(1);
    expect(confirmed.state.phase).toBe('roll');
    expect(getActiveSeat(confirmed.state)).toBe(0);

    const rolled = ok(reduce(confirmed.state, { type: 'ROLL' }, scriptedRng([4, 2])));
    expect(eventsOf(rolled.events, 'DICE_ROLLED')[0]?.modifications).toEqual([
      { tokenId: 's0-t0', type: 'mjolnirFlight', dieType: 'd3', value: 2 },
    ]);
    const moves = computeValidMoves(rolled.state, 0, 4);
    expect(moves.find((m) => m.tokenId === 's0-t0')).toMatchObject({
      fromProgress: 10,
      toProgress: 16,
      path: [11, 12, 13, 14, 15, 16],
    });
    expect(moves.find((m) => m.tokenId === 's0-t1')).toMatchObject({
      fromProgress: 20,
      toProgress: 24,
    });
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[0]?.tokens[0]?.progress).toBe(16);
    expect(moved.state.players[0]?.tokens[1]?.progress).toBe(20);
    expect(getTokenStatuses(moved.state, 's0-t0', 'mjolnirFlight')).toHaveLength(0);
  });

  it('THOU SHALT NOT PASS rolls D4, limits selection, costs 3 Gauge, and disables selected tokens for one owner turn', () => {
    const state = createMatch(['thor', 'doom'], 'thou-shalt');
    state.players[0]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 20);
    setProgress(state, 2, 2, 30);
    setProgress(state, 2, 3, 40);

    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([2])),
    );
    expect(begin.state.phase).toBe('skillTarget');
    expect(begin.state.pendingSkill).toMatchObject({
      skillId: 'thor-thou-shalt-not-pass',
      rollLimit: 2,
      maxTargets: 2,
      gaugeCost: 3,
    });
    expect(eventsOf(begin.events, 'SKILL_DICE_ROLLED')[0]).toMatchObject({
      skillName: 'THOU SHALT NOT PASS!',
      dieType: 'd4',
      value: 2,
    });
    expect(begin.state.players[0]?.gauge).toBe(3);

    const tooMany = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0', 's2-t1', 's2-t2'] },
      scriptedRng([]),
    );
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.code).toBe('INVALID_SKILL_TARGET');

    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0', 's2-t1'] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.players[0]?.gauge).toBe(0);
    expect(confirmed.state.phase).toBe('roll');
    expect(getActiveSeat(confirmed.state)).toBe(0);
    expect(getTokenStatuses(confirmed.state, 's2-t0', 'disabledOneTurn')).toHaveLength(1);
    expect(getTokenStatuses(confirmed.state, 's2-t1', 'disabledOneTurn')).toHaveLength(1);
    expect(getTokenStatuses(confirmed.state, 's2-t2', 'disabledOneTurn')).toHaveLength(0);
    expect(eventsOf(confirmed.events, 'SKILL_ACTIVATED')[0]).toMatchObject({
      skillType: 'ultimate',
      gaugeCost: 3,
      targetTokenIds: ['s2-t0', 's2-t1'],
    });

    const doomTurn: GameState = {
      ...confirmed.state,
      activeIndex: 1,
      phase: 'roll',
      dice: null,
      diceType: null,
      rollHidden: false,
    };
    const rolled = ok(reduce(doomTurn, { type: 'ROLL' }, scriptedRng([1])));
    const moves = computeValidMoves(rolled.state, 2, 1);
    expect(moves.map((m) => m.tokenId).sort()).toEqual(['s2-t2', 's2-t3']);
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's2-t2' }, scriptedRng([])),
    );
    expect(getActiveSeat(moved.state)).toBe(0);
    expect(
      moved.state.statusEffects.filter((status) => status.type === 'disabledOneTurn'),
    ).toHaveLength(0);
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(10);
    expect(moved.state.players[2]?.tokens[1]?.progress).toBe(20);
    expect(moved.state.players[2]?.tokens[2]?.progress).toBe(31);
  });

  it('THOU SHALT NOT PASS reuses the same D4 result when targeting is cancelled and reopened in the same turn', () => {
    const state = createMatch(['thor', 'doom'], 'thou-shalt-cancel');
    state.players[0]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    const first = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([2])),
    );
    expect(first.state.pendingSkill?.rollLimit).toBe(2);
    const cancelled = ok(reduce(first.state, { type: 'CANCEL_SKILL' }, scriptedRng([])));
    expect(cancelled.state.players[0]?.gauge).toBe(3);
    expect(Object.values(cancelled.state.skillRollCache)).toContain(2);
    const reopened = ok(
      reduce(cancelled.state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([4])),
    );
    expect(reopened.state.pendingSkill?.rollLimit).toBe(2);
  });

  it('THOU SHALT NOT PASS limits max targets to the available enemy tokens', () => {
    const state = createMatch(['thor', 'doom'], 'thou-shalt-few');
    state.players[0]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 20);
    setProgress(state, 2, 2, FINISH_PROGRESS);
    setProgress(state, 2, 3, FINISH_PROGRESS);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([4])),
    );
    expect(begin.state.pendingSkill).toMatchObject({ rollLimit: 4, maxTargets: 2 });
    const three = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0', 's2-t1', 's2-t2'] },
      scriptedRng([]),
    );
    expect(three.ok).toBe(false);
    const two = ok(
      reduce(begin.state, { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0', 's2-t1'] }, scriptedRng([])),
    );
    expect(two.state.players[0]?.gauge).toBe(0);
  });
});

describe('status effect combinations', () => {
  it('applies Luck Hex, Twisting Hex, and Flight of Mjolnir together on the same token without conflicting', () => {
    const state = createMatch(['doom', 'scarlet'], 'combo');
    setProgress(state, 0, 0, 20);
    setProgress(state, 0, 1, 0);
    const dummyEvents: GameEvent[] = [];
    addStatusEffect(state, { type: 'luckHex', targetSeat: 0, targetTokenId: 's0-t0', sourceSeat: 2 }, dummyEvents);
    addStatusEffect(state, { type: 'twistingHex', targetSeat: 0, targetTokenId: 's0-t0', sourceSeat: 2 }, dummyEvents);
    addStatusEffect(state, { type: 'mjolnirFlight', targetSeat: 0, targetTokenId: 's0-t0', sourceSeat: 0 }, dummyEvents);

    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([5, 3, 2])));
    const diceEvent = eventsOf(rolled.events, 'DICE_ROLLED')[0]!;
    expect(diceEvent.value).toBe(5);
    expect(diceEvent.modifications).toEqual([
      { tokenId: 's0-t0', type: 'luckHex', dieType: 'd6', value: 3 },
      { tokenId: 's0-t0', type: 'mjolnirFlight', dieType: 'd3', value: 2 },
    ]);
    const moves = computeValidMoves(rolled.state, 0, 5);
    // min(5, 3) + 2 = 5 movement, reversed
    expect(moves.find((m) => m.tokenId === 's0-t0')).toMatchObject({
      fromProgress: 20,
      toProgress: 15,
      path: [19, 18, 17, 16, 15],
      reverse: true,
    });
    expect(moves.find((m) => m.tokenId === 's0-t1')).toMatchObject({
      fromProgress: 0,
      toProgress: 5,
    });

    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[0]?.tokens[0]?.progress).toBe(15);
    expect(getTokenStatuses(moved.state, 's0-t0')).toHaveLength(0);
  });

  it('consumes D4 Next Roll and Hidden Dice Result together when both target the same player', () => {
    const state = createMatch(['scarlet', 'doom'], 'combo-player');
    setProgress(state, 2, 0, 2);
    setProgress(state, 2, 1, 1);
    const dummyEvents: GameEvent[] = [];
    addStatusEffect(state, { type: 'd4NextRoll', targetSeat: 2, sourceSeat: 0 }, dummyEvents);
    addStatusEffect(state, { type: 'hiddenDiceResult', targetSeat: 2, sourceSeat: 0 }, dummyEvents);
    state.activeIndex = 1;
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([3])));
    expect(rolled.state.diceType).toBe('d4');
    expect(rolled.state.dice).toBe(3);
    expect(rolled.state.rollHidden).toBe(true);
    expect(getPlayerStatuses(rolled.state, 2)).toHaveLength(0);
    expect(computeValidMoves(rolled.state, 2, 3)).toHaveLength(2);
  });

  it('keeps statuses isolated to the target player or token', () => {
    const state = createMatch(['doom', 'scarlet', 'sentry'], 'isolation');
    addStatusEffect(state, { type: 'skipNextTurn', targetSeat: 1, sourceSeat: 0 }, []);
    addStatusEffect(state, { type: 'd4NextRoll', targetSeat: 2, sourceSeat: 0 }, []);
    addStatusEffect(
      state,
      { type: 'luckHex', targetSeat: 1, targetTokenId: 's1-t0', sourceSeat: 0 },
      [],
    );
    expect(getPlayerStatuses(state, 1, 'skipNextTurn')).toHaveLength(1);
    expect(getPlayerStatuses(state, 2, 'skipNextTurn')).toHaveLength(0);
    expect(getPlayerStatuses(state, 2, 'd4NextRoll')).toHaveLength(1);
    expect(getTokenStatuses(state, 's1-t0', 'luckHex')).toHaveLength(1);
    expect(getTokenStatuses(state, 's1-t1', 'luckHex')).toHaveLength(0);
  });
});
