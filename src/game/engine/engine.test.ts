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
import {
  getNextRollDiePreview,
  getPassiveActivation,
  getSingleAutoMove,
} from './selectors';
import { addStatusEffect, getPlayerStatuses, getTokenStatuses } from './statuses';
import type { EngineResult, GameEvent, GameState, Seat, SuccessResult } from './types';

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
  return events.filter(
    (event): event is Extract<GameEvent, { type: K }> => event.type === type,
  );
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
    const state = createMatch(['doom', 'scarlet', 'thor', 'sentry'], 'metadata', [
      { name: 'Alice', participantType: 'human' },
      { name: 'Bob', participantType: 'human' },
      { name: 'Cara', participantType: 'human' },
      { name: 'COM 1', participantType: 'computer' },
    ]);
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

    const movedBeforeRoll = reduce(
      state,
      { type: 'MOVE_TOKEN', tokenId: 's0-t0' },
      scriptedRng([]),
    );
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
    expect(moved.state.rankings[0]).toMatchObject({
      seat: 0,
      rank: 1,
      tokensFinished: 4,
    });
    const after = reduce(moved.state, { type: 'ROLL' }, scriptedRng([1]));
    expect(after.ok).toBe(false);
    if (!after.ok) expect(after.code).toBe('GAME_OVER');
  });

  it('grants one extra roll when a token reaches home without ending the match', () => {
    const state = createMatch(['scarlet', 'doom'], 'finish-extra-roll');
    setProgress(state, 0, 0, 55);
    setProgress(state, 0, 1, 10);
    setProgress(state, 0, 2, -1);
    setProgress(state, 0, 3, -1);
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([1])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[0]?.tokens[0]?.progress).toBe(FINISH_PROGRESS);
    expect(moved.state.players[0]?.stats.finished).toBe(1);
    expect(eventsOf(moved.events, 'TOKEN_FINISHED')).toHaveLength(1);
    expect(eventsOf(moved.events, 'EXTRA_TURN')).toHaveLength(1);
    expect(eventsOf(moved.events, 'EXTRA_TURN')[0]).toMatchObject({
      seat: 0,
      reason: 'finish',
    });
    expect(eventsOf(moved.events, 'TURN_ENDED')).toHaveLength(0);
    expect(moved.state.phase).toBe('roll');
    expect(moved.state.dice).toBeNull();
    expect(getActiveSeat(moved.state)).toBe(0);

    // A following roll works normally and is not duplicated.
    const next = ok(reduce(moved.state, { type: 'ROLL' }, scriptedRng([2])));
    expect(next.state.phase).toBe('move');
    expect(next.state.dice).toBe(2);
    expect(eventsOf(next.events, 'DICE_ROLLED')).toHaveLength(1);
  });

  it('grants a single extra roll when a rolled 6 also brings a token home', () => {
    const state = createMatch(['scarlet', 'doom'], 'finish-on-six');
    setProgress(state, 0, 0, 50);
    setProgress(state, 0, 1, 10);
    // Progress 50 is the last ring cell; roll 6 finishes via the home lane.
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([6])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[0]?.tokens[0]?.progress).toBe(FINISH_PROGRESS);
    expect(eventsOf(moved.events, 'EXTRA_TURN')).toHaveLength(1);
    expect(eventsOf(moved.events, 'EXTRA_TURN')[0]?.reason).toBe('six');
    expect(getActiveSeat(moved.state)).toBe(0);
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

  it('keeps the turn and allows another roll after a successful stomp on a non-6 roll', () => {
    const rolled = ok(reduce(captureSetup(), { type: 'ROLL' }, scriptedRng([4])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    // Victim returned to base before the next action.
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(-1);
    expect(moved.state.players[0]?.tokens[0]?.progress).toBe(6);
    // Turn state is reset and the attacker keeps the roll phase.
    expect(moved.state.phase).toBe('roll');
    expect(moved.state.dice).toBeNull();
    expect(moved.state.pendingDice).toBeNull();
    expect(getActiveSeat(moved.state)).toBe(0);
    expect(eventsOf(moved.events, 'EXTRA_TURN')[0]).toMatchObject({
      seat: 0,
      reason: 'stomp',
    });
    expect(eventsOf(moved.events, 'TURN_ENDED')).toHaveLength(0);

    // The next roll works normally and is not a duplicate.
    const next = ok(reduce(moved.state, { type: 'ROLL' }, scriptedRng([2])));
    expect(next.state.phase).toBe('move');
    expect(next.state.dice).toBe(2);
    expect(eventsOf(next.events, 'DICE_ROLLED')).toHaveLength(1);
  });

  it('still grants a single extra turn when a stomp happens on a rolled 6', () => {
    const state = createMatch(['doom', 'scarlet'], 'stomp-on-six');
    setProgress(state, 0, 0, 3);
    setProgress(state, 0, 1, 0);
    setProgress(state, 2, 0, 35);
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([6])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(-1);
    expect(moved.state.phase).toBe('roll');
    expect(getActiveSeat(moved.state)).toBe(0);
    // Only one extra turn event, not two (6 + stomp must not double up).
    expect(eventsOf(moved.events, 'EXTRA_TURN')).toHaveLength(1);
    expect(eventsOf(moved.events, 'EXTRA_TURN')[0]?.reason).toBe('six');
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
    // Thor attacks two plain victims (Doom + Scarlet) so no defense duel pauses the stomp.
    const state = createMatch(['thor', 'doom', 'scarlet'], 'multi');
    setProgress(state, 0, 0, 2);
    setProgress(state, 1, 0, 45); // ring 6
    setProgress(state, 2, 0, 32); // ring 6
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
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
  it('THERE IS ONLY DOOM: rolls D6 then a manual bonus D2 with exactly one token outside base, otherwise just D6', () => {
    const oneOut = createMatch(['doom', 'scarlet'], 'doom-d6d2');
    setProgress(oneOut, 0, 0, 5);
    const rolled = ok(reduce(oneOut, { type: 'ROLL' }, scriptedRng([5])));
    expect(rolled.state.phase).toBe('pendingDice');
    expect(rolled.state.pendingDice).toEqual({
      kind: 'doomBonus',
      seat: 0,
      baseValue: 5,
    });
    expect(rolled.state.dice).toBe(5);
    expect(rolled.state.diceBonus).toBeNull();
    expect(eventsOf(rolled.events, 'DICE_ROLLED')[0]).toMatchObject({
      dieType: 'd6',
      baseValue: 5,
      bonus: null,
      value: 5,
      doomPassive: true,
      bonusPending: true,
    });
    // The bonus D2 is never auto-generated: the player must roll it manually.
    expect(eventsOf(rolled.events, 'DICE_BONUS_ROLLED')).toHaveLength(0);
    expect(rolled.state.diceBonus).toBeNull();

    const boosted = ok(
      reduce(rolled.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([2])),
    );
    expect(boosted.state.phase).toBe('move');
    expect(boosted.state.pendingDice).toBeNull();
    expect(boosted.state.diceType).toBe('d6');
    expect(boosted.state.diceBase).toBe(5);
    expect(boosted.state.diceBonus).toEqual({ dieType: 'd2', value: 2 });
    expect(boosted.state.dice).toBe(7);
    expect(eventsOf(boosted.events, 'DICE_BONUS_ROLLED')[0]).toMatchObject({
      seat: 0,
      baseValue: 5,
      bonus: { dieType: 'd2', value: 2 },
      value: 7,
    });
    const moves = computeValidMoves(boosted.state, 0, 7, 5);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ tokenId: 's0-t0', fromProgress: 5, toProgress: 12 });
    // base deployment needs a 6 on the D6, not the combined total
    expect(moves.some((move) => move.exitsBase)).toBe(false);

    // A natural 6 on the D6 releases from base even though the D2 changes the total.
    const releaseState = createMatch(['doom', 'scarlet'], 'doom-d6d2-release');
    setProgress(releaseState, 0, 0, 10);
    const releaseRoll = ok(reduce(releaseState, { type: 'ROLL' }, scriptedRng([6])));
    expect(releaseRoll.state.phase).toBe('pendingDice');
    const released = ok(
      reduce(releaseRoll.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([2])),
    );
    expect(released.state.diceBase).toBe(6);
    expect(released.state.diceBonus).toEqual({ dieType: 'd2', value: 2 });
    expect(released.state.dice).toBe(8);
    const releaseMoves = computeValidMoves(released.state, 0, 8, 6);
    expect(releaseMoves.some((move) => move.exitsBase)).toBe(true);
    expect(releaseMoves.find((move) => move.tokenId === 's0-t0')).toMatchObject({
      fromProgress: 10,
      toProgress: 18,
    });

    // A total of 6 that is NOT a natural 6 on the D6 does not release a token.
    const fakeSixState = createMatch(['doom', 'scarlet'], 'doom-d6d2-fake6');
    setProgress(fakeSixState, 0, 0, 10);
    const fakeSixRoll = ok(reduce(fakeSixState, { type: 'ROLL' }, scriptedRng([5])));
    const fakeSix = ok(
      reduce(fakeSixRoll.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([1])),
    );
    expect(fakeSix.state.dice).toBe(6);
    expect(fakeSix.state.diceBase).toBe(5);
    const fakeMoves = computeValidMoves(fakeSix.state, 0, 6, 5);
    expect(fakeMoves.some((move) => move.exitsBase)).toBe(false);

    const twoOut = createMatch(['doom', 'scarlet'], 'doom-d6-two');
    setProgress(twoOut, 0, 0, 5);
    setProgress(twoOut, 0, 1, 0);
    const d6 = ok(reduce(twoOut, { type: 'ROLL' }, scriptedRng([3])));
    expect(d6.state.phase).toBe('move');
    expect(d6.state.pendingDice).toBeNull();
    expect(d6.state.diceType).toBe('d6');
    expect(d6.state.diceBonus).toBeNull();
    expect(d6.state.dice).toBe(3);
    expect(eventsOf(d6.events, 'DICE_ROLLED')[0]).toMatchObject({
      dieType: 'd6',
      bonus: null,
      doomPassive: false,
    });

    const zeroOut = createMatch(['doom', 'scarlet'], 'doom-d6-zero');
    const noTokens = ok(reduce(zeroOut, { type: 'ROLL' }, scriptedRng([2])));
    expect(noTokens.state.pendingDice).toBeNull();
    expect(eventsOf(noTokens.events, 'DICE_ROLLED')[0]).toMatchObject({
      dieType: 'd6',
      doomPassive: false,
    });
  });

  it('THERE IS ONLY DOOM does not modify other players dice', () => {
    const state = createMatch(['scarlet', 'doom'], 'others-dice');
    state.activeIndex = 1; // Doom active with exactly one outside
    setProgress(state, 2, 0, 5);
    const doomRoll = ok(reduce(state, { type: 'ROLL' }, scriptedRng([5])));
    expect(doomRoll.state.phase).toBe('pendingDice');
    expect(doomRoll.state.pendingDice).toMatchObject({
      kind: 'doomBonus',
      baseValue: 5,
    });
    const doomBonus = ok(
      reduce(doomRoll.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([2])),
    );
    expect(doomBonus.state.diceType).toBe('d6');
    expect(doomBonus.state.dice).toBe(7);
    expect(doomBonus.state.diceBonus).toEqual({ dieType: 'd2', value: 2 });
    // Scarlet's roll is a plain D6 without any extra D2 prompt.
    const scarletState = createMatch(['scarlet', 'doom'], 'scarlet-dice');
    setProgress(scarletState, 2, 0, 5); // Doom has one outside, but Scarlet is active
    const scarletRoll = ok(reduce(scarletState, { type: 'ROLL' }, scriptedRng([3])));
    expect(scarletRoll.state.pendingDice).toBeNull();
    expect(eventsOf(scarletRoll.events, 'DICE_ROLLED')[0]).toMatchObject({
      dieType: 'd6',
      value: 3,
      doomPassive: false,
      bonusPending: false,
    });
    expect(eventsOf(scarletRoll.events, 'DICE_BONUS_ROLLED')).toHaveLength(0);
  });

  it('THERE IS ONLY DOOM! activation is evaluated dynamically from the board state', () => {
    const state = createMatch(['doom', 'scarlet'], 'doom-activation');
    // 0 outside base -> inactive
    expect(getNextRollDiePreview(state, 0).doomPassive).toBe(false);
    expect(getPassiveActivation(state, 0).active).toBe(false);
    // 2 outside base -> inactive (not "at most one")
    setProgress(state, 0, 0, 5);
    setProgress(state, 0, 1, 10);
    expect(getNextRollDiePreview(state, 0).doomPassive).toBe(false);
    expect(getPassiveActivation(state, 0).active).toBe(false);
    // frozens / base -> inactive
    setProgress(state, 0, 0, FINISH_PROGRESS);
    setProgress(state, 0, 1, -1);
    expect(getNextRollDiePreview(state, 0).doomPassive).toBe(false);
    expect(getPassiveActivation(state, 0).active).toBe(false);
    // exactly 1 outside -> active
    setProgress(state, 0, 0, 5);
    expect(getNextRollDiePreview(state, 0).doomPassive).toBe(true);
    expect(getPassiveActivation(state, 0).active).toBe(true);
    // Mind Hex curse overrides the passive for that roll
    addStatusEffect(state, { type: 'd4NextRoll', targetSeat: 0, sourceSeat: 2 }, []);
    expect(getNextRollDiePreview(state, 0)).toMatchObject({
      dieType: 'd4',
      doomPassive: false,
      mindHexCurse: true,
    });
    expect(getPassiveActivation(state, 0).active).toBe(false);
    // Other factions' previews are untouched
    expect(getNextRollDiePreview(state, 2).doomPassive).toBe(false);
  });

  it('DOOMBOTS costs 1 Gauge, pushes up to 2 different enemy tokens outside base back 1 square, and does not end the turn', () => {
    const state = createMatch(['doom', 'scarlet'], 'doombots');
    state.players[0]!.gauge = 1;
    setProgress(state, 2, 0, 0); // boundary: cannot step back
    setProgress(state, 2, 1, 10);
    setProgress(state, 2, 2, 56); // finished: not a target
    setProgress(state, 2, 3, 20);

    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])),
    );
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

    const beginAgain = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])),
    );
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
    const blocked = reduce(
      state,
      { type: 'BEGIN_SKILL', skillType: 'active' },
      scriptedRng([]),
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.code).toBe('SKILL_INSUFFICIENT_GAUGE');
  });

  it('KNEEL BEFORE DOOM! consumes 3 Gauge and skips exactly one enemy turn', () => {
    const state = createMatch(['doom', 'scarlet'], 'kneel');
    state.players[0]!.gauge = 3;
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])),
    );
    expect(begin.state.phase).toBe('skillTarget');
    expect(begin.state.players[0]?.gauge).toBe(3);

    const cancelled = ok(reduce(begin.state, { type: 'CANCEL_SKILL' }, scriptedRng([])));
    expect(cancelled.state.players[0]?.gauge).toBe(3);

    const confirmed = ok(
      reduce(
        ok(reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])))
          .state,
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
    expect(
      eventsOf(moved.events, 'STATUS_APPLIED').filter(
        (e) => e.effectType === 'd4NextRoll',
      ),
    ).toHaveLength(1);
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
    expect(
      eventsOf(moved.events, 'STATUS_APPLIED').filter(
        (e) => e.effectType === 'd4NextRoll',
      ),
    ).toHaveLength(1);
  });

  it('LUCK HEX costs 1 Gauge, requires a manual additional D6 roll, uses the smaller result, and consumes after movement', () => {
    const state = createMatch(['scarlet', 'doom'], 'luck-hex');
    state.players[0]!.gauge = 1;
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 0); // 2 outside so Doom passive stays D6

    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])),
    );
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
    expect(
      eventsOf(confirmed.events, 'STATUS_APPLIED').find(
        (e) => e.effectType === 'luckHex',
      ),
    ).toBeDefined();

    const doomTurn: GameState = {
      ...confirmed.state,
      activeIndex: 1,
      phase: 'roll',
      dice: null,
      diceBase: null,
      diceType: null,
      diceBonus: null,
      rollHidden: false,
      pendingDice: null,
    };
    const rolled = ok(reduce(doomTurn, { type: 'ROLL' }, scriptedRng([5])));
    const diceEvent = eventsOf(rolled.events, 'DICE_ROLLED')[0]!;
    expect(diceEvent.value).toBe(5);
    // Luck Hex no longer auto-rolls the additional D6 during the main roll.
    expect(diceEvent.modifications).toEqual([]);
    expect(rolled.state.dice).toBe(5);
    expect(rolled.state.phase).toBe('move');

    const moves = computeValidMoves(rolled.state, 2, 5);
    expect(moves.find((m) => m.tokenId === 's2-t0')).toMatchObject({
      fromProgress: 10,
      pendingLuckHex: true,
    });
    expect(moves.find((m) => m.tokenId === 's2-t1')).toMatchObject({
      fromProgress: 0,
      toProgress: 5,
      path: [1, 2, 3, 4, 5],
    });

    // Selecting the hexed token suspends movement until the owner rolls manually.
    const selected = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(selected.state.phase).toBe('pendingDice');
    expect(selected.state.pendingDice).toEqual({
      kind: 'luckHex',
      tokenId: 's2-t0',
      seat: 2,
    });
    expect(eventsOf(selected.events, 'LUCK_HEX_ROLL_REQUIRED')).toHaveLength(1);
    expect(eventsOf(selected.events, 'TOKEN_MOVED')).toHaveLength(0);
    expect(selected.state.players[2]?.tokens[0]?.progress).toBe(10);

    // Nothing else may happen while the extra roll is pending.
    const blockedRoll = reduce(selected.state, { type: 'ROLL' }, scriptedRng([]));
    expect(blockedRoll.ok).toBe(false);
    const blockedMove = reduce(
      selected.state,
      { type: 'MOVE_TOKEN', tokenId: 's2-t1' },
      scriptedRng([]),
    );
    expect(blockedMove.ok).toBe(false);

    const extraRolled = ok(
      reduce(selected.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([2])),
    );
    const hexEvent = eventsOf(extraRolled.events, 'LUCK_HEX_ROLLED')[0]!;
    expect(hexEvent).toMatchObject({
      seat: 2,
      tokenId: 's2-t0',
      originalValue: 5,
      additionalValue: 2,
      movementValue: 2,
    });
    expect(extraRolled.state.pendingDice).toBeNull();
    expect(extraRolled.state.players[2]?.tokens[0]?.progress).toBe(12);
    expect(extraRolled.state.players[2]?.tokens[1]?.progress).toBe(0);
    expect(getTokenStatuses(extraRolled.state, 's2-t0', 'luckHex')).toHaveLength(0);
  });

  it('LUCK HEX uses the original roll when it is smaller than the additional D6', () => {
    const state = createMatch(['scarlet', 'doom'], 'luck-hex-original-smaller');
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 0);
    addStatusEffect(
      state,
      { type: 'luckHex', targetSeat: 2, targetTokenId: 's2-t0', sourceSeat: 0 },
      [],
    );
    state.activeIndex = 1;

    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([3])));
    const selected = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(selected.state.phase).toBe('pendingDice');
    const extraRolled = ok(
      reduce(selected.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([6])),
    );
    expect(eventsOf(extraRolled.events, 'LUCK_HEX_ROLLED')[0]).toMatchObject({
      originalValue: 3,
      additionalValue: 6,
      movementValue: 3,
    });
    expect(extraRolled.state.players[2]?.tokens[0]?.progress).toBe(13);
    expect(getTokenStatuses(extraRolled.state, 's2-t0', 'luckHex')).toHaveLength(0);
  });

  it('TWISTING HEX costs 3 Gauge, reverses the selected token next movement, and consumes after movement', () => {
    const state = createMatch(['scarlet', 'doom'], 'twisting-hex');
    state.players[0]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 0);

    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])),
    );
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
        scriptedRng([]),
      ),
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
  it('STRENGTH OF SUNS pauses the stomp, requires both players to roll manually, and prevents the stomp when the defender wins', () => {
    const state = createMatch(['doom', 'sentry'], 'strength-of-suns-win');
    setProgress(state, 0, 0, 2);
    setProgress(state, 0, 1, 0);
    setProgress(state, 2, 0, 32); // ring 6
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
    const pending = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(pending.state.phase).toBe('pendingDice');
    expect(pending.state.pendingDice).toEqual({
      kind: 'defenseDuel',
      passiveId: 'sentry-strength-of-suns',
      defenderSeat: 2,
      attackerSeat: 0,
      attackerTokenId: 's0-t0',
      victimTokenId: 's2-t0',
      victimProgress: 32,
      toProgress: 6,
      defenderRoll: null,
      attackerRoll: null,
      queue: [],
      capturedVictims: [],
      mindHexSourceSeat: null,
    });
    // No capture/movement event yet; the stomp is paused.
    expect(eventsOf(pending.events, 'TOKENS_CAPTURED')).toHaveLength(0);

    // Defender rolls manually (5).
    const defenderRolled = ok(
      reduce(pending.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([5])),
    );
    expect(defenderRolled.state.phase).toBe('pendingDice');
    expect(defenderRolled.state.pendingDice).toMatchObject({ defenderRoll: 5 });
    expect(eventsOf(defenderRolled.events, 'DUEL_DIE_ROLLED')[0]).toMatchObject({
      role: 'defender',
      seat: 2,
      value: 5,
    });

    // Attacker rolls manually (2) — defender wins.
    const resolved = ok(
      reduce(defenderRolled.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([2])),
    );
    expect(eventsOf(resolved.events, 'DUEL_DIE_ROLLED')[0]).toMatchObject({
      role: 'attacker',
      seat: 0,
      value: 2,
    });
    expect(resolved.state.phase).toBe('roll');
    expect(resolved.state.players[2]?.tokens[0]?.progress).toBe(32);
    expect(resolved.state.players[0]?.tokens[0]?.progress).toBe(5);
    expect(resolved.state.players[2]?.gauge).toBe(0);
    expect(resolved.state.players[0]?.stats.captures).toBe(0);
    expect(eventsOf(resolved.events, 'TOKENS_CAPTURED')).toHaveLength(0);
    expect(eventsOf(resolved.events, 'GAUGE_CHANGED')).toHaveLength(0);
    expect(eventsOf(resolved.events, 'PASSIVE_DEFENSE')[0]).toMatchObject({
      passiveId: 'sentry-strength-of-suns',
      defenderRoll: 5,
      attackerRoll: 2,
      defended: true,
      effectType: 'pushBack',
    });
    expect(eventsOf(resolved.events, 'TOKEN_PUSHED_BACK')[0]).toMatchObject({
      tokenId: 's0-t0',
      fromProgress: 6,
      toProgress: 5,
    });
    // The turn passes normally after a successful passive defense: Sentry keeps
    // their upcoming turn instead of the attacker retaining it.
    expect(eventsOf(resolved.events, 'EXTRA_TURN')).toHaveLength(0);
    expect(getActiveSeat(resolved.state)).toBe(2);
  });

  it('STRENGTH OF SUNS does not let a rolled 6 skip the opponent turn after a successful defense', () => {
    const state = createMatch(['doom', 'sentry'], 'strength-of-suns-six');
    setProgress(state, 0, 0, 0);
    setProgress(state, 0, 1, 0);
    setProgress(state, 2, 0, (6 - 26 + 52) % 52); // ring 6
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([6])));
    const pending = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(pending.state.phase).toBe('pendingDice');
    const defenderRolled = ok(
      reduce(pending.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([5])),
    );
    const resolved = ok(
      reduce(defenderRolled.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([2])),
    );
    expect(eventsOf(resolved.events, 'PASSIVE_DEFENSE')[0]).toMatchObject({
      defended: true,
      defenderRoll: 5,
      attackerRoll: 2,
    });
    expect(eventsOf(resolved.events, 'EXTRA_TURN')).toHaveLength(0);
    expect(resolved.state.phase).toBe('roll');
    expect(getActiveSeat(resolved.state)).toBe(2);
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
      const pending = ok(
        reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
      );
      expect(pending.state.phase).toBe('pendingDice');
      const defenderRolled = ok(
        reduce(pending.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([rolls[0]!])),
      );
      const resolved = ok(
        reduce(
          defenderRolled.state,
          { type: 'ROLL_PENDING_DICE' },
          scriptedRng([rolls[1]!]),
        ),
      );
      expect(resolved.state.players[2]?.tokens[0]?.progress).toBe(-1);
      expect(resolved.state.players[0]?.tokens[0]?.progress).toBe(6);
      expect(resolved.state.players[2]?.gauge).toBe(1);
      // A successful stomp grants an extra turn to the attacker.
      expect(resolved.state.phase).toBe('roll');
      expect(getActiveSeat(resolved.state)).toBe(0);
      expect(eventsOf(resolved.events, 'EXTRA_TURN')).toHaveLength(1);
      expect(eventsOf(resolved.events, 'PASSIVE_DEFENSE')[0]).toMatchObject({
        defended: false,
        defenderRoll: rolls[0],
        attackerRoll: rolls[1],
      });
      expect(eventsOf(resolved.events, 'TOKENS_CAPTURED')).toHaveLength(1);
      expect(eventsOf(resolved.events, 'GAUGE_CHANGED')[0]).toMatchObject({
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
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])),
    );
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
      diceBase: null,
      diceType: null,
      diceBonus: null,
      rollHidden: false,
      pendingDice: null,
    };
    const rolled = ok(reduce(doomTurn, { type: 'ROLL' }, scriptedRng([3])));
    expect(rolled.state.dice).toBe(3);
    expect(rolled.state.rollHidden).toBe(true);
    expect(rolled.state.lastRoll).toEqual({
      seat: 2,
      value: 3,
      baseValue: 3,
      dieType: 'd6',
      bonus: null,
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

    // The hidden value still moves the token normally and the next roll is visible again.
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(5);
    expect(moved.state.rollHidden).toBe(false);
    const next = ok(reduce(moved.state, { type: 'ROLL' }, scriptedRng([4])));
    expect(next.state.rollHidden).toBe(false);
  });

  it('SHADOW OF THE VOID returns one enemy token to base, gives the victim 1 Gauge, and gives The Sentry no Gauge', () => {
    const state = createMatch(['sentry', 'doom'], 'shadow-void');
    state.players[0]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 20);

    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])),
    );
    expect(begin.state.pendingSkill?.targetType).toBe('enemyToken');
    const invalidBase = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t2'] },
      scriptedRng([]),
    );
    expect(invalidBase.ok).toBe(false);
    expect(begin.state.players[0]?.gauge).toBe(3); // still not consumed on failed confirm

    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
        scriptedRng([]),
      ),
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
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])),
    );
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.players[2]?.gauge).toBe(3);
    expect(
      eventsOf(confirmed.events, 'GAUGE_CHANGED').filter((e) => e.delta > 0),
    ).toHaveLength(0);
  });
});

describe('Thor skills', () => {
  it('MIGHT OF ASGARDIAN pauses the stomp, requires both players to roll manually, and lets both tokens share the tile when Thor wins', () => {
    const state = createMatch(['doom', 'thor'], 'might-win');
    setProgress(state, 0, 0, 2);
    setProgress(state, 0, 1, 0);
    setProgress(state, 2, 0, 32); // ring 6
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([4])));
    const pending = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(pending.state.phase).toBe('pendingDice');
    expect(pending.state.pendingDice).toMatchObject({
      kind: 'defenseDuel',
      passiveId: 'thor-might-of-asgardian',
      defenderSeat: 2,
      attackerSeat: 0,
    });
    expect(eventsOf(pending.events, 'TOKENS_CAPTURED')).toHaveLength(0);

    const defenderRolled = ok(
      reduce(pending.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([5])),
    );
    const resolved = ok(
      reduce(defenderRolled.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([2])),
    );
    expect(resolved.state.players[2]?.tokens[0]?.progress).toBe(32);
    expect(resolved.state.players[0]?.tokens[0]?.progress).toBe(6);
    expect(resolved.state.players[2]?.gauge).toBe(0);
    expect(eventsOf(resolved.events, 'TOKENS_CAPTURED')).toHaveLength(0);
    expect(eventsOf(resolved.events, 'PASSIVE_DEFENSE')[0]).toMatchObject({
      passiveId: 'thor-might-of-asgardian',
      defended: true,
      effectType: 'sharedTile',
    });
    // The turn advances to the next player after a successful passive defense so
    // the opponent keeps their upcoming turn.
    expect(eventsOf(resolved.events, 'EXTRA_TURN')).toHaveLength(0);
    expect(getActiveSeat(resolved.state)).toBe(2);
    const protection = resolved.state.statusEffects.filter(
      (status) => status.type === 'sharedTileProtection',
    );
    expect(protection).toHaveLength(1);
    expect(protection[0]).toMatchObject({
      targetTokenId: 's2-t0',
      secondaryTokenId: 's0-t0',
    });

    // The Thor token moves away on its turn; temporary shared protection expires.
    const thorRoll = ok(reduce(resolved.state, { type: 'ROLL' }, scriptedRng([1])));
    const thorMove = ok(
      reduce(thorRoll.state, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(thorMove.state.players[2]?.tokens[0]?.progress).toBe(33);
    expect(
      thorMove.state.statusEffects.filter(
        (status) => status.type === 'sharedTileProtection',
      ),
    ).toHaveLength(0);
  });

  it('MIGHT OF ASGARDIAN does not let a rolled 6 skip the opponent turn after a successful defense', () => {
    const state = createMatch(['doom', 'thor'], 'might-six');
    setProgress(state, 0, 0, 0);
    setProgress(state, 0, 1, 0);
    setProgress(state, 2, 0, (6 - 26 + 52) % 52); // ring 6
    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([6])));
    const pending = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(pending.state.phase).toBe('pendingDice');
    const defenderRolled = ok(
      reduce(pending.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([5])),
    );
    const resolved = ok(
      reduce(defenderRolled.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([2])),
    );
    expect(eventsOf(resolved.events, 'PASSIVE_DEFENSE')[0]).toMatchObject({
      defended: true,
      defenderRoll: 5,
      attackerRoll: 2,
    });
    expect(eventsOf(resolved.events, 'EXTRA_TURN')).toHaveLength(0);
    expect(resolved.state.phase).toBe('roll');
    expect(getActiveSeat(resolved.state)).toBe(2);
    expect(
      resolved.state.statusEffects.filter(
        (status) => status.type === 'sharedTileProtection',
      ),
    ).toHaveLength(1);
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
      const pending = ok(
        reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
      );
      const defenderRolled = ok(
        reduce(pending.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([rolls[0]!])),
      );
      const resolved = ok(
        reduce(
          defenderRolled.state,
          { type: 'ROLL_PENDING_DICE' },
          scriptedRng([rolls[1]!]),
        ),
      );
      expect(resolved.state.players[2]?.tokens[0]?.progress).toBe(-1);
      expect(resolved.state.players[2]?.gauge).toBe(1);
      expect(eventsOf(resolved.events, 'PASSIVE_DEFENSE')[0]).toMatchObject({
        defended: false,
      });
      expect(eventsOf(resolved.events, 'TOKENS_CAPTURED')).toHaveLength(1);
    }
  });

  it('FLIGHT OF MJOLNIR costs 1 Gauge, adds a D3 to the selected token next move only, and consumes after movement', () => {
    const state = createMatch(['thor', 'doom'], 'mjolnir');
    state.players[0]!.gauge = 1;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 20);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])),
    );
    expect(begin.state.pendingSkill?.targetType).toBe('ownToken');
    const invalidEnemy = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
      scriptedRng([]),
    );
    expect(invalidEnemy.ok).toBe(false);
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s0-t0'] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.players[0]?.gauge).toBe(0);
    expect(getTokenStatuses(confirmed.state, 's0-t0', 'mjolnirFlight')).toHaveLength(1);
    // The D3 is never auto-rolled: the boosted token's owner must roll it.
    expect(confirmed.state.phase).toBe('pendingDice');
    expect(confirmed.state.pendingDice).toEqual({
      kind: 'mjolnirFlight',
      tokenId: 's0-t0',
      seat: 0,
    });
    expect(eventsOf(confirmed.events, 'MJOLNIR_FLIGHT_ROLLED')).toHaveLength(0);
    expect(getActiveSeat(confirmed.state)).toBe(0);

    // The main roll cannot happen before the manual D3 resolves.
    const rollTooEarly = reduce(confirmed.state, { type: 'ROLL' }, scriptedRng([4]));
    expect(rollTooEarly.ok).toBe(false);
    if (!rollTooEarly.ok) expect(rollTooEarly.code).toBe('WRONG_PHASE');

    const flightRolled = ok(
      reduce(confirmed.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([2])),
    );
    expect(eventsOf(flightRolled.events, 'MJOLNIR_FLIGHT_ROLLED')[0]).toMatchObject({
      seat: 0,
      tokenId: 's0-t0',
      dieType: 'd3',
      value: 2,
    });
    expect(flightRolled.state.phase).toBe('roll');
    expect(flightRolled.state.pendingDice).toBeNull();
    expect(getTokenStatuses(flightRolled.state, 's0-t0', 'mjolnirFlight')).toHaveLength(
      1,
    );
    // The D3 result is applied once and never re-rolled by the main roll.
    const rolled = ok(reduce(flightRolled.state, { type: 'ROLL' }, scriptedRng([4])));
    expect(eventsOf(rolled.events, 'DICE_ROLLED')[0]?.modifications).toEqual([]);
    expect(eventsOf(rolled.events, 'MJOLNIR_FLIGHT_ROLLED')).toHaveLength(0);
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

  it('FLIGHT OF MJOLNIR keeps the manually rolled D3 until the boosted token moves', () => {
    const state = createMatch(['thor', 'doom'], 'mjolnir-persist');
    state.players[0]!.gauge = 1;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 5);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])),
    );
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s0-t0'] },
        scriptedRng([]),
      ),
    );
    const flightRolled = ok(
      reduce(confirmed.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([3])),
    );
    // The D3 roll is consumed exactly once; a second pending roll is rejected.
    const repeated = reduce(
      flightRolled.state,
      { type: 'ROLL_PENDING_DICE' },
      scriptedRng([1]),
    );
    expect(repeated.ok).toBe(false);
    if (!repeated.ok) expect(repeated.code).toBe('NO_PENDING_DICE');

    // Move the other token this turn: the boosted token keeps its +3 for later.
    const rolled = ok(reduce(flightRolled.state, { type: 'ROLL' }, scriptedRng([2])));
    const movedOther = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t1' }, scriptedRng([])),
    );
    expect(movedOther.state.players[0]?.tokens[1]?.progress).toBe(7);
    expect(getTokenStatuses(movedOther.state, 's0-t0', 'mjolnirFlight')).toHaveLength(1);

    // Doom has no legal move and passes back to Thor.
    const doomRoll = ok(reduce(movedOther.state, { type: 'ROLL' }, scriptedRng([3])));
    expect(doomRoll.state.order[doomRoll.state.activeIndex]).toBe(0);
    expect(doomRoll.state.phase).toBe('roll');

    // On Thor's next turn, the main roll still does not re-roll the D3, and
    // the boosted token's move still uses the manually rolled +3.
    const nextRoll = ok(reduce(doomRoll.state, { type: 'ROLL' }, scriptedRng([2])));
    expect(nextRoll.state.pendingDice).toBeNull();
    expect(eventsOf(nextRoll.events, 'MJOLNIR_FLIGHT_ROLLED')).toHaveLength(0);
    const boosted = computeValidMoves(nextRoll.state, 0, 2).find(
      (m) => m.tokenId === 's0-t0',
    );
    expect(boosted).toMatchObject({ fromProgress: 10, toProgress: 15 });
  });

  it('THOU SHALT NOT PASS rolls D4, limits selection, costs 3 Gauge, and applies STUN that is only removed by a move attempt', () => {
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
    expect(getTokenStatuses(confirmed.state, 's2-t0', 'stunned')).toHaveLength(1);
    expect(getTokenStatuses(confirmed.state, 's2-t1', 'stunned')).toHaveLength(1);
    expect(getTokenStatuses(confirmed.state, 's2-t2', 'stunned')).toHaveLength(0);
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
    const rolled = ok(reduce(doomTurn, { type: 'ROLL' }, scriptedRng([4])));
    const moves = computeValidMoves(rolled.state, 2, 4);
    // Stunned tokens stay suspended (pendingStun) while the others move normally.
    expect(
      moves
        .filter((m) => m.pendingStun)
        .map((m) => m.tokenId)
        .sort(),
    ).toEqual(['s2-t0', 's2-t1']);
    expect(
      moves
        .filter((m) => !m.pendingStun)
        .map((m) => m.tokenId)
        .sort(),
    ).toEqual(['s2-t2', 's2-t3']);

    // Selecting a stunned token consumes the roll, removes STUN and leaves it in place.
    const stunnedAttempt = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(getActiveSeat(stunnedAttempt.state)).toBe(0);
    expect(stunnedAttempt.state.phase).toBe('roll');
    expect(stunnedAttempt.state.players[2]?.tokens[0]?.progress).toBe(10);
    expect(stunnedAttempt.state.players[2]?.tokens[1]?.progress).toBe(20);
    expect(getTokenStatuses(stunnedAttempt.state, 's2-t0', 'stunned')).toHaveLength(0);
    expect(getTokenStatuses(stunnedAttempt.state, 's2-t1', 'stunned')).toHaveLength(1);
    expect(eventsOf(stunnedAttempt.events, 'STUN_CONSUMED')[0]).toMatchObject({
      seat: 2,
      tokenId: 's2-t0',
      value: 4,
    });

    // STUN does not expire when the owner moves a different token instead.
    const moved = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's2-t2' }, scriptedRng([])),
    );
    expect(getActiveSeat(moved.state)).toBe(0);
    expect(moved.state.players[2]?.tokens[2]?.progress).toBe(34);
    expect(getTokenStatuses(moved.state, 's2-t0', 'stunned')).toHaveLength(1);
    expect(getTokenStatuses(moved.state, 's2-t1', 'stunned')).toHaveLength(1);

    // On the owner's next eligible turn the STUN survived and the broken token can move normally.
    const nextDoomTurn: GameState = {
      ...stunnedAttempt.state,
      activeIndex: stunnedAttempt.state.order.indexOf(2),
      phase: 'roll',
      dice: null,
      diceBase: null,
      diceType: null,
      diceBonus: null,
      rollHidden: false,
      pendingDice: null,
      pendingSkill: null,
    };
    const nextRoll = ok(reduce(nextDoomTurn, { type: 'ROLL' }, scriptedRng([2])));
    const nextMoves = computeValidMoves(nextRoll.state, 2, 2);
    expect(nextMoves.find((m) => m.tokenId === 's2-t0')).toMatchObject({
      fromProgress: 10,
      toProgress: 12,
    });
    expect(nextMoves.find((m) => m.tokenId === 's2-t0')?.pendingStun).toBeUndefined();
    expect(nextMoves.find((m) => m.tokenId === 's2-t1')?.pendingStun).toBe(true);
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
      reduce(
        cancelled.state,
        { type: 'BEGIN_SKILL', skillType: 'ultimate' },
        scriptedRng([4]),
      ),
    );
    expect(reopened.state.pendingSkill?.rollLimit).toBe(2);
  });

  it('THOU SHALT NOT PASS excludes enemy tokens still inside their base', () => {
    const state = createMatch(['thor', 'doom'], 'thou-shalt-base');
    state.players[0]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    // s2-t1, s2-t2, s2-t3 remain in base (progress -1)
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([4])),
    );
    expect(begin.state.pendingSkill).toMatchObject({ rollLimit: 4, maxTargets: 1 });
    const baseTarget = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t1'] },
      scriptedRng([]),
    );
    expect(baseTarget.ok).toBe(false);
    if (!baseTarget.ok) expect(baseTarget.code).toBe('INVALID_SKILL_TARGET');
    const mixed = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0', 's2-t1'] },
      scriptedRng([]),
    );
    expect(mixed.ok).toBe(false);
    const valid = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
        scriptedRng([]),
      ),
    );
    expect(valid.state.players[0]?.gauge).toBe(0);
    expect(getTokenStatuses(valid.state, 's2-t0', 'stunned')).toHaveLength(1);
  });

  it('THOU SHALT NOT PASS rejects duplicate targets', () => {
    const state = createMatch(['thor', 'doom'], 'thou-shalt-dupe');
    state.players[0]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 20);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([2])),
    );
    const dupe = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0', 's2-t0'] },
      scriptedRng([]),
    );
    expect(dupe.ok).toBe(false);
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
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0', 's2-t1'] },
        scriptedRng([]),
      ),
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
    addStatusEffect(
      state,
      { type: 'luckHex', targetSeat: 0, targetTokenId: 's0-t0', sourceSeat: 2 },
      dummyEvents,
    );
    addStatusEffect(
      state,
      { type: 'twistingHex', targetSeat: 0, targetTokenId: 's0-t0', sourceSeat: 2 },
      dummyEvents,
    );
    // Simulate a D3 already rolled manually for the Flight of Mjolnir status.
    addStatusEffect(
      state,
      {
        type: 'mjolnirFlight',
        targetSeat: 0,
        targetTokenId: 's0-t0',
        sourceSeat: 0,
        data: { bonusRoll: 2 },
      },
      dummyEvents,
    );

    const rolled = ok(reduce(state, { type: 'ROLL' }, scriptedRng([5])));
    const diceEvent = eventsOf(rolled.events, 'DICE_ROLLED')[0]!;
    expect(diceEvent.value).toBe(5);
    // Neither the Flight of Mjolnir D3 nor Luck Hex auto-rolls with the main roll.
    expect(diceEvent.modifications).toEqual([]);
    const moves = computeValidMoves(rolled.state, 0, 5);
    expect(moves.find((m) => m.tokenId === 's0-t0')).toMatchObject({
      fromProgress: 20,
      pendingLuckHex: true,
    });
    expect(moves.find((m) => m.tokenId === 's0-t1')).toMatchObject({
      fromProgress: 0,
      toProgress: 5,
    });

    const selected = ok(
      reduce(rolled.state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(selected.state.phase).toBe('pendingDice');
    const resolved = ok(
      reduce(selected.state, { type: 'ROLL_PENDING_DICE' }, scriptedRng([3])),
    );
    // min(5, 3) + 2 = 5 movement, reversed
    expect(eventsOf(resolved.events, 'LUCK_HEX_ROLLED')[0]).toMatchObject({
      originalValue: 5,
      additionalValue: 3,
      movementValue: 5,
    });
    expect(resolved.state.players[0]?.tokens[0]?.progress).toBe(15);
    expect(getTokenStatuses(resolved.state, 's0-t0')).toHaveLength(0);
  });

  it('consumes D4 Next Roll and Hidden Dice Result together when both target the same player', () => {
    const state = createMatch(['scarlet', 'doom'], 'combo-player');
    setProgress(state, 2, 0, 2);
    setProgress(state, 2, 1, 1);
    const dummyEvents: GameEvent[] = [];
    addStatusEffect(
      state,
      { type: 'd4NextRoll', targetSeat: 2, sourceSeat: 0 },
      dummyEvents,
    );
    addStatusEffect(
      state,
      { type: 'hiddenDiceResult', targetSeat: 2, sourceSeat: 0 },
      dummyEvents,
    );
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

describe('Auto Play single-token move helper', () => {
  it('returns the only legal plain move when exactly one token can move', () => {
    const state = createMatch(['doom', 'scarlet'], 'auto-single');
    state.players[0]!.gauge = 0; // Auto play must not depend on Gauge
    setProgress(state, 0, 0, 4);
    setProgress(state, 0, 1, FINISH_PROGRESS);
    setProgress(state, 0, 2, FINISH_PROGRESS);
    setProgress(state, 0, 3, FINISH_PROGRESS);
    state.phase = 'move';
    state.dice = 3;
    state.diceBase = 3;

    const move = getSingleAutoMove(state);
    expect(move).toMatchObject({
      tokenId: 's0-t0',
      fromProgress: 4,
      toProgress: 7,
      path: [5, 6, 7],
      exitsBase: false,
    });
    expect(state.players[0]?.gauge).toBe(0);
  });

  it('returns null when several tokens could move or when no move exists', () => {
    const state = createMatch(['doom', 'scarlet'], 'auto-multi');
    setProgress(state, 0, 0, 4);
    setProgress(state, 0, 1, 10);
    state.phase = 'move';
    state.dice = 3;
    state.diceBase = 3;
    // Two movable tokens: leave the choice to the player.
    expect(getSingleAutoMove(state)).toBeNull();

    // Only one legal move again, but blocked by a pending Luck Hex roll: still null.
    setProgress(state, 0, 1, FINISH_PROGRESS);
    addStatusEffect(
      state,
      { type: 'luckHex', targetSeat: 0, targetTokenId: 's0-t0', sourceSeat: 2 },
      [],
    );
    expect(getSingleAutoMove(state)).toBeNull();

    // No legal move at all (overshoot).
    const stuck = createMatch(['doom', 'scarlet'], 'auto-stuck');
    setProgress(stuck, 0, 0, FINISH_PROGRESS - 1);
    stuck.phase = 'move';
    stuck.dice = 2;
    stuck.diceBase = 2;
    expect(getSingleAutoMove(stuck)).toBeNull();
  });
});

describe('Doctor Strange skills', () => {
  it('MYSTIC WARD keeps Strange tokens from being targeted by enemy skills', () => {
    const state = createMatch(['doom', 'strange'], 'strange-ward');
    state.players[0]!.gauge = 1;
    setProgress(state, 0, 0, 5);
    setProgress(state, 0, 1, 10); // second Doom token so Doom's D2 passive stays off
    setProgress(state, 2, 0, 20);
    const begin = reduce(
      state,
      { type: 'BEGIN_SKILL', skillType: 'active' },
      scriptedRng([]),
    );
    // No valid targets: the only enemy token outside base is warded.
    expect(begin.ok).toBe(false);
    if (!begin.ok) expect(begin.code).toBe('SKILL_NO_TARGETS');
  });

  it('MYSTIC SHIELD prevents a shielded token from being stomped until it moves', () => {
    const state = createMatch(['strange', 'doom'], 'strange-shield');
    state.players[0]!.gauge = 1;
    setProgress(state, 0, 0, 30); // Strange token on ring 30 (not safe)
    setProgress(state, 0, 1, 20);
    setProgress(state, 2, 0, 0); // Doom token on ring 26; roll 4 lands on ring 30
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])),
    );
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s0-t0'] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.phase).toBe('roll');
    expect(getTokenStatuses(confirmed.state, 's0-t0', 'stompShield')).toHaveLength(1);

    // Control: without the shield, the same Doom move would stomp Strange.
    const unshielded = createMatch(['strange', 'doom'], 'strange-unshielded');
    setProgress(unshielded, 0, 0, 30);
    setProgress(unshielded, 2, 0, 0);
    unshielded.activeIndex = 1;
    unshielded.phase = 'move';
    unshielded.dice = 4;
    unshielded.diceBase = 4;
    const control = ok(
      reduce(unshielded, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(control.state.players[0]?.tokens[0]?.progress).toBe(-1);
    expect(eventsOf(control.events, 'TOKENS_CAPTURED')).toHaveLength(1);

    // With Mystic Shield active, Doom's roll 4 lands on ring 30 but cannot stomp.
    confirmed.state.activeIndex = 1;
    confirmed.state.phase = 'move';
    confirmed.state.dice = 4;
    confirmed.state.diceBase = 4;
    const moved = ok(
      reduce(confirmed.state, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(moved.state.players[2]?.tokens[0]?.progress).toBe(4);
    expect(moved.state.players[0]?.tokens[0]?.progress).toBe(30);
    expect(eventsOf(moved.events, 'TOKENS_CAPTURED')).toHaveLength(0);
  });

  it('MIRROR DIMENSION swaps one own token with one enemy token', () => {
    const state = createMatch(['strange', 'doom'], 'strange-swap');
    state.players[0]!.gauge = 3;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 20);
    setProgress(state, 2, 0, 30);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])),
    );
    // Selecting two own tokens is rejected.
    const invalid = reduce(
      begin.state,
      { type: 'CONFIRM_SKILL', targetTokenIds: ['s0-t0', 's0-t1'] },
      scriptedRng([]),
    );
    expect(invalid.ok).toBe(false);
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s0-t0', 's2-t0'] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.players[0]?.tokens[0]?.progress).toBe(30);
    expect(confirmed.state.players[2]?.tokens[0]?.progress).toBe(10);
    expect(eventsOf(confirmed.events, 'TOKEN_MOVED')).toHaveLength(2);
  });
});

describe('Black Panther skills', () => {
  it('VIBRANIUM SUIT blocks forced backward movement from enemy skills', () => {
    const state = createMatch(['doom', 'blackpanther'], 'panther-suit');
    state.players[0]!.gauge = 1;
    setProgress(state, 0, 0, 5);
    setProgress(state, 0, 1, 10); // second Doom token so Doom's D2 passive stays off
    setProgress(state, 2, 0, 20);
    const begin = reduce(
      state,
      { type: 'BEGIN_SKILL', skillType: 'active' },
      scriptedRng([]),
    );
    // Doombots pushes backward: Black Panther is immune, so there are no targets.
    expect(begin.ok).toBe(false);
    if (!begin.ok) expect(begin.code).toBe('SKILL_NO_TARGETS');
  });

  it('KINETIC CLAW pushes one enemy token back 2 squares', () => {
    const state = createMatch(['blackpanther', 'scarlet'], 'panther-claw');
    state.players[0]!.gauge = 1;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 20);
    setProgress(state, 2, 0, 15);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])),
    );
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.players[2]?.tokens[0]?.progress).toBe(13);
    expect(confirmed.state.players[0]?.gauge).toBe(0);
  });

  it('WAKANDA FOREVER advances up to two own tokens by 3 squares', () => {
    const state = createMatch(['blackpanther', 'scarlet'], 'panther-ult');
    state.players[0]!.gauge = 3;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 30);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])),
    );
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s0-t0', 's0-t1'] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.players[0]?.tokens[0]?.progress).toBe(13);
    expect(confirmed.state.players[0]?.tokens[1]?.progress).toBe(33);
    expect(confirmed.state.players[0]?.gauge).toBe(0);
  });
});

describe('Ghost Rider skills', () => {
  it('PENANCE STARE drags the attacker back 1 after stomping a Ghost Rider token', () => {
    const state = createMatch(['doom', 'ghostrider'], 'ghost-penance');
    setProgress(state, 0, 0, 40); // Doom on ring 40, roll 3 lands on ring 43
    setProgress(state, 0, 1, 5); // second Doom token so Doom's D2 passive stays off
    setProgress(state, 2, 0, 17); // Ghost Rider start 39? seat 2 start 26 -> ring 43
    state.phase = 'move';
    state.dice = 3;
    state.diceBase = 3;
    const stomp = ok(
      reduce(state, { type: 'MOVE_TOKEN', tokenId: 's0-t0' }, scriptedRng([])),
    );
    expect(stomp.state.players[2]?.tokens[0]?.progress).toBe(-1);
    // Doom's token landed on progress 43 then got dragged back 1 to 42.
    expect(stomp.state.players[0]?.tokens[0]?.progress).toBe(42);
    expect(eventsOf(stomp.events, 'TOKEN_PUSHED_BACK')).toHaveLength(1);
  });

  it('GHOSTLY CHAINS shortens the chained token next move by 2', () => {
    const state = createMatch(['ghostrider', 'scarlet'], 'ghost-chains');
    state.players[0]!.gauge = 1;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 20);
    setProgress(state, 2, 0, 15);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])),
    );
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
        scriptedRng([]),
      ),
    );
    expect(getTokenStatuses(confirmed.state, 's2-t0', 'chained')).toHaveLength(1);
    confirmed.state.activeIndex = 1;
    confirmed.state.phase = 'move';
    confirmed.state.dice = 5;
    confirmed.state.diceBase = 5;
    const moves = computeValidMoves(confirmed.state, 2, 5);
    // 5 - 2 = 3 movement for the chained token; other tokens unaffected (none).
    expect(moves.find((m) => m.tokenId === 's2-t0')).toMatchObject({
      fromProgress: 15,
      toProgress: 18,
    });
  });

  it('SPIRIT STORM pushes up to 4 enemy tokens back 2 squares', () => {
    const state = createMatch(['ghostrider', 'scarlet'], 'ghost-storm');
    state.players[0]!.gauge = 3;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 20);
    setProgress(state, 2, 0, 15);
    setProgress(state, 2, 1, 30);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])),
    );
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0', 's2-t1'] },
        scriptedRng([]),
      ),
    );
    expect(confirmed.state.players[2]?.tokens[0]?.progress).toBe(13);
    expect(confirmed.state.players[2]?.tokens[1]?.progress).toBe(28);
  });
});

describe('Storm skills', () => {
  it('TAILWIND lets Storm deploy from base on a 5 or 6', () => {
    const state = createMatch(['storm', 'doom'], 'storm-tailwind');
    const fiveRoll = ok(reduce(state, { type: 'ROLL' }, scriptedRng([5])));
    const moves = computeValidMoves(fiveRoll.state, 0, 5);
    expect(moves.filter((m) => m.exitsBase)).toHaveLength(4);
    // Non-Storm players still need a 6 to deploy.
    const doomState = createMatch(['doom', 'storm'], 'storm-tailwind-doom');
    const doomRoll = ok(reduce(doomState, { type: 'ROLL' }, scriptedRng([5])));
    expect(computeValidMoves(doomRoll.state, 0, 5)).toHaveLength(0);
  });

  it('GALE FORCE disarms a token so its next move cannot capture', () => {
    const state = createMatch(['storm', 'scarlet'], 'storm-gale');
    state.players[0]!.gauge = 1;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 20);
    setProgress(state, 2, 0, 15);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'active' }, scriptedRng([])),
    );
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s2-t0'] },
        scriptedRng([]),
      ),
    );
    expect(getTokenStatuses(confirmed.state, 's2-t0', 'disarmed')).toHaveLength(1);
    // Scarlet start is 0, so progress 15 is ring 15. Move Scarlet to ring 6 via progress 6, Storm to ring 5.
    confirmed.state.activeIndex = 1;
    confirmed.state.phase = 'move';
    confirmed.state.dice = 2;
    confirmed.state.diceBase = 2;
    setProgress(confirmed.state, 2, 0, 5);
    setProgress(confirmed.state, 0, 0, 6);
    const move = ok(
      reduce(confirmed.state, { type: 'MOVE_TOKEN', tokenId: 's2-t0' }, scriptedRng([])),
    );
    expect(move.state.players[0]?.tokens[0]?.progress).toBe(6);
    expect(eventsOf(move.events, 'TOKENS_CAPTURED')).toHaveLength(0);
    expect(getTokenStatuses(move.state, 's2-t0')).toHaveLength(0);
  });

  it('EYE OF THE STORM grants a Stomp Shield to the selected own tokens', () => {
    const state = createMatch(['storm', 'doom'], 'storm-eye');
    state.players[0]!.gauge = 3;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 20);
    const begin = ok(
      reduce(state, { type: 'BEGIN_SKILL', skillType: 'ultimate' }, scriptedRng([])),
    );
    const confirmed = ok(
      reduce(
        begin.state,
        { type: 'CONFIRM_SKILL', targetTokenIds: ['s0-t0', 's0-t1'] },
        scriptedRng([]),
      ),
    );
    expect(getTokenStatuses(confirmed.state, 's0-t0', 'stompShield')).toHaveLength(1);
    expect(getTokenStatuses(confirmed.state, 's0-t1', 'stompShield')).toHaveLength(1);
  });
});
