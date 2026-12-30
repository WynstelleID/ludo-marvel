import { describe, expect, it } from 'vitest';
import { createMatch } from '../../game/engine/createMatch';
import {
  buildCutsceneTargets,
  cutscenePathWorld,
  getCutsceneFocus,
  getCutsceneHiddenTokenIds,
} from './cutsceneTargets';
import type { CutsceneState } from '../../stores/gameStore';

function baseCutscene(partial: Partial<CutsceneState>): CutsceneState {
  return {
    id: 'cut-1',
    seat: 0,
    factionId: 'sentry',
    skillId: 'sentry-shadow-of-the-void',
    name: 'SHADOW OF THE VOID',
    phase: 'impact',
    startedAt: 0,
    phaseStartedAt: 0,
    ...partial,
  };
}

describe('getCutsceneHiddenTokenIds', () => {
  it('hides explicit token targets and all pawns of player targets', () => {
    const match = createMatch(['doom', 'scarlet', 'thor', 'sentry']);
    const hidden = getCutsceneHiddenTokenIds(
      baseCutscene({ targetTokenIds: ['s1-t0'], targetSeats: [2] }),
      match,
    );
    expect(hidden.has('s1-t0')).toBe(true);
    expect(hidden.has('s2-t0')).toBe(true);
    expect(hidden.has('s2-t3')).toBe(true);
    expect(hidden.has('s0-t0')).toBe(false);
  });

  it('returns an empty set without a cutscene or state', () => {
    const match = createMatch(['doom', 'scarlet']);
    expect(getCutsceneHiddenTokenIds(null, match).size).toBe(0);
    expect(
      getCutsceneHiddenTokenIds(baseCutscene({ targetTokenIds: ['s0-t0'] }), null).size,
    ).toBe(0);
  });
});

describe('buildCutsceneTargets', () => {
  it('resolves start and end anchors for swapped tokens', () => {
    const before = createMatch(['strange', 'doom', 'thor', 'sentry']);
    before.players[0]!.tokens[0]!.progress = 10;
    before.players[1]!.tokens[0]!.progress = 30;
    const after = createMatch(['strange', 'doom', 'thor', 'sentry']);
    after.players[0]!.tokens[0]!.progress = 30;
    after.players[1]!.tokens[0]!.progress = 10;

    const targets = buildCutsceneTargets(
      baseCutscene({
        factionId: 'strange',
        targetTokenIds: ['s0-t0', 's1-t0'],
      }),
      before,
      after,
    );
    expect(targets).toHaveLength(2);
    const own = targets.find((target) => target.tokenId === 's0-t0')!;
    const enemy = targets.find((target) => target.tokenId === 's1-t0')!;
    // Mirror Dimension swaps progress values, so each pawn ends where its
    // rival's track progress was.
    expect(own.startProgress).toBe(10);
    expect(own.endProgress).toBe(30);
    expect(enemy.startProgress).toBe(30);
    expect(enemy.endProgress).toBe(10);
    expect(own.start).not.toEqual(own.end);
  });

  it('expands player targets to every pawn of that seat', () => {
    const match = createMatch(['doom', 'scarlet', 'thor', 'sentry']);
    const targets = buildCutsceneTargets(
      baseCutscene({ targetSeats: [1] }),
      match,
      match,
    );
    expect(targets).toHaveLength(4);
    expect(targets.every((target) => target.seat === 1)).toBe(true);
    expect(targets.every((target) => target.fromSeatTarget)).toBe(true);
  });

  it('produces one anchor per target when there is no pending state', () => {
    const match = createMatch(['sentry', 'doom', 'thor', 'scarlet']);
    match.players[1]!.tokens[0]!.progress = 14;
    const targets = buildCutsceneTargets(
      baseCutscene({ targetTokenIds: ['s1-t0'] }),
      match,
      null,
    );
    expect(targets).toHaveLength(1);
    expect(targets[0]!.start).toEqual(targets[0]!.end);
  });
});

describe('cutscenePathWorld', () => {
  it('walks the track between progress values', () => {
    const match = createMatch(['blackpanther', 'doom']);
    match.players[0]!.tokens[0]!.progress = 10;
    const after = createMatch(['blackpanther', 'doom']);
    after.players[0]!.tokens[0]!.progress = 13;
    const [target] = buildCutsceneTargets(
      baseCutscene({
        factionId: 'blackpanther',
        targetTokenIds: ['s0-t0'],
      }),
      match,
      after,
    );
    const path = cutscenePathWorld(target!);
    // start + 2 intermediate squares + end
    expect(path).toHaveLength(4);
    expect(path[0]).toEqual(target!.start);
    expect(path[path.length - 1]).toEqual(target!.end);
  });

  it('returns start and end when the pawn stays in base', () => {
    const match = createMatch(['doom', 'scarlet']);
    const after = createMatch(['doom', 'scarlet']);
    after.players[0]!.tokens[0]!.progress = 4;
    const [target] = buildCutsceneTargets(
      baseCutscene({ targetTokenIds: ['s0-t0'] }),
      match,
      after,
    );
    expect(cutscenePathWorld(target!)).toHaveLength(2);
  });
});

describe('getCutsceneFocus', () => {
  it('centres on the selected pawns and reports their spread', () => {
    const match = createMatch(['sentry', 'doom', 'thor', 'scarlet']);
    match.players[1]!.tokens[0]!.progress = 14;
    const focus = getCutsceneFocus(baseCutscene({ targetTokenIds: ['s1-t0'] }), match);
    const targets = buildCutsceneTargets(
      baseCutscene({ targetTokenIds: ['s1-t0'] }),
      match,
      match,
    );
    expect(focus.center[0]).toBeCloseTo(targets[0]!.start[0], 5);
    expect(focus.center[1]).toBeCloseTo(targets[0]!.start[2], 5);
    expect(focus.spread).toBeCloseTo(0, 5);
  });

  it('uses the board centre when nothing is targeted', () => {
    const match = createMatch(['doom', 'scarlet']);
    expect(getCutsceneFocus(baseCutscene({}), match)).toEqual({
      center: [0, 0],
      spread: 0,
    });
    expect(getCutsceneFocus(null, match).center).toEqual([0, 0]);
  });

  it('includes the resolved position so traveling pawns stay framed', () => {
    const match = createMatch(['sentry', 'doom', 'thor', 'scarlet']);
    match.players[1]!.tokens[0]!.progress = 20;
    const after = createMatch(['sentry', 'doom', 'thor', 'scarlet']);
    after.players[1]!.tokens[0]!.progress = -1;
    const before = getCutsceneFocus(baseCutscene({ targetTokenIds: ['s1-t0'] }), match);
    const withEnd = getCutsceneFocus(
      baseCutscene({ targetTokenIds: ['s1-t0'] }),
      match,
      after,
    );
    expect(withEnd.spread).toBeGreaterThan(before.spread);
  });
});
