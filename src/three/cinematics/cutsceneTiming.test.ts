import { describe, expect, it } from 'vitest';
import { segment01, samplePolyline, easeInOutCubic, clamp01 } from './cutsceneMath';
import {
  computeCutsceneTiming,
  DEFAULT_CUTSCENE_IMPACT_MS,
  type CutsceneClock,
} from './cutsceneTiming';

function clock(partial: Partial<CutsceneClock>): CutsceneClock {
  return { phase: 'cast', startedAt: 1000, phaseStartedAt: 1000, ...partial };
}

describe('computeCutsceneTiming', () => {
  it('tracks cast progress during the cast phase', () => {
    const timing = computeCutsceneTiming(
      1000 + 1500,
      clock({ phase: 'cast' }),
      3000,
      false,
    );
    expect(timing.phase).toBe('cast');
    expect(timing.cast).toBeCloseTo(0.5, 5);
    expect(timing.impact).toBe(0);
    expect(timing.restore).toBe(0);
    expect(timing.attack).toBe(0);
    expect(timing.motion).toBe(1);
  });

  it('clamps cast to 1 and reports impact progress during impact', () => {
    const timing = computeCutsceneTiming(
      1000 + 3000 + 600,
      clock({ phase: 'impact', phaseStartedAt: 4000, impactMs: 1200 }),
      3000,
      false,
    );
    expect(timing.cast).toBe(1);
    expect(timing.impact).toBeCloseTo(0.5, 5);
    expect(timing.attack).toBe(1);
    expect(timing.restore).toBe(0);
  });

  it('freezes impact at full during restore and scales motion when reduced', () => {
    const timing = computeCutsceneTiming(
      1000 + 3000 + 1200 + 700,
      clock({ phase: 'restore', phaseStartedAt: 5200, impactMs: 1200 }),
      3000,
      true,
    );
    expect(timing.cast).toBe(1);
    expect(timing.impact).toBe(1);
    expect(timing.restore).toBeGreaterThan(0);
    expect(timing.restore).toBeLessThan(1);
    expect(timing.attack).toBe(0);
    expect(timing.motion).toBe(0.35);
  });

  it('falls back to the default impact duration when impactMs is missing', () => {
    const timing = computeCutsceneTiming(
      1000 + 3000 + DEFAULT_CUTSCENE_IMPACT_MS / 2,
      clock({ phase: 'impact', phaseStartedAt: 4000 }),
      3000,
      false,
    );
    expect(timing.impact).toBeCloseTo(0.5, 5);
  });
});

describe('segment01', () => {
  it('normalizes progress inside a window and clamps outside it', () => {
    expect(segment01(0.5, 0.25, 0.75)).toBeCloseTo(0.5, 5);
    expect(segment01(0.1, 0.25, 0.75)).toBe(0);
    expect(segment01(0.9, 0.25, 0.75)).toBe(1);
    expect(segment01(0.5, 0.5, 0.5)).toBe(1);
  });
});

describe('samplePolyline', () => {
  it('interpolates evenly by arc length across unequal segments', () => {
    const points: Array<[number, number, number]> = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 3, 0],
    ];
    // Segment lengths 1 and 3: t=0.5 travels 2 units, so it ends 1 unit up the
    // second segment, not at the corner.
    const mid = samplePolyline(points, 0.5);
    expect(mid.point[0]).toBeCloseTo(1, 5);
    expect(mid.point[1]).toBeCloseTo(1, 5);
    expect(mid.direction[1]).toBeCloseTo(3, 5);
  });

  it('returns the endpoints at t=0 and t=1', () => {
    const points: Array<[number, number, number]> = [
      [0, 0, 0],
      [2, 0, 2],
    ];
    const start = samplePolyline(points, 0);
    expect(start.point).toEqual([0, 0, 0]);
    const end = samplePolyline(points, 1);
    expect(end.point).toEqual([2, 0, 2]);
  });

  it('handles empty and single-point polylines safely', () => {
    expect(samplePolyline([], 0.5).point).toEqual([0, 0, 0]);
    expect(samplePolyline([[1, 2, 3]], 0.5).point).toEqual([1, 2, 3]);
  });
});

describe('easing helpers', () => {
  it('clamps and eases within [0, 1]', () => {
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(2)).toBe(1);
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 5);
    expect(easeInOutCubic(1)).toBe(1);
  });
});
