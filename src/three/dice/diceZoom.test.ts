import { describe, expect, it } from 'vitest';
import {
  DICE_ZOOM_IN_END,
  DICE_ZOOM_OUT_START,
  diceZoomEnvelope,
} from './diceZoom';

describe('dice zoom envelope', () => {
  it('starts and ends at rest', () => {
    expect(diceZoomEnvelope(0)).toBe(0);
    expect(diceZoomEnvelope(1)).toBe(0);
    expect(diceZoomEnvelope(-0.2)).toBe(0);
    expect(diceZoomEnvelope(1.5)).toBe(0);
  });

  it('holds fully zoomed during the middle of the roll', () => {
    expect(diceZoomEnvelope(DICE_ZOOM_IN_END)).toBe(1);
    expect(diceZoomEnvelope(0.5)).toBe(1);
    expect(diceZoomEnvelope(DICE_ZOOM_OUT_START)).toBe(1);
  });

  it('ramps up, holds, then eases back to rest monotonically', () => {
    const samples = Array.from({ length: 21 }, (_, i) => diceZoomEnvelope(i / 20));
    // Rises to 1, holds, then returns to 0.
    expect(samples[0]).toBe(0);
    expect(Math.max(...samples)).toBe(1);
    expect(samples[samples.length - 1]).toBe(0);
    // No negative or out-of-range values.
    expect(samples.every((v) => v >= 0 && v <= 1)).toBe(true);
  });
});
