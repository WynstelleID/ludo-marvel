import { describe, expect, it } from 'vitest';
import { getTopFrameBounds, getTraySide, getTrayWorldPosition } from './trayLayout';

describe('dice tray layout', () => {
  it('keeps the tray below the board in 3D mode', () => {
    expect(getTraySide('3d', 1280, 720)).toBe('below');
    expect(getTraySide('3d', 390, 844)).toBe('below');
    expect(getTrayWorldPosition('3d', 1280, 720)).toEqual([0, 9.5]);
  });

  it('places the tray right of the board in landscape/desktop top view', () => {
    expect(getTraySide('top', 1280, 720)).toBe('right');
    expect(getTraySide('top', 844, 390)).toBe('right');
    expect(getTrayWorldPosition('top', 1280, 720)[0]).toBeGreaterThan(8);
    expect(getTrayWorldPosition('top', 1280, 720)[1]).toBe(0);
  });

  it('keeps the tray below the board in portrait top view so the board stays large', () => {
    expect(getTraySide('top', 390, 844)).toBe('below');
    expect(getTrayWorldPosition('top', 390, 844)).toEqual([0, 9.5]);
  });

  it('top-view framing bounds cover the board and the tray for each side', () => {
    const right = getTopFrameBounds('right');
    expect(right.xMin).toBeLessThanOrEqual(-8);
    expect(right.xMax).toBeGreaterThan(8);
    expect(right.zMin).toBeLessThanOrEqual(-8);
    expect(right.zMax).toBeGreaterThanOrEqual(8);

    const below = getTopFrameBounds('below');
    expect(below.xMax).toBeLessThanOrEqual(8.5);
    expect(below.zMax).toBeGreaterThan(8);
  });
});
