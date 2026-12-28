import type { CameraMode } from '../../stores/uiStore';

/** Board half-size used for framing (board plate is ~16.6 units square). */
export const BOARD_HALF_EXTENT = 8.3;
/** Tray radius (tray cylinder is ~1.3 units at its widest ring). */
export const TRAY_RADIUS = 1.35;

/** Tray world position [x, z] below the board (3D mode + portrait top view). */
export const TRAY_BELOW: [number, number] = [0, BOARD_HALF_EXTENT + 1.2];
/** Tray world position [x, z] to the right of the board (landscape/desktop top view). */
export const TRAY_RIGHT: [number, number] = [BOARD_HALF_EXTENT + 1.9, 0];

export type TraySide = 'below' | 'right';

/**
 * Decides where the dice tray sits for the current camera mode and viewport.
 * Top View puts the dice on the right side (matching a classic top-down board
 * layout) when the viewport is wide enough to keep the board large; portrait
 * keeps it below the board so the board does not shrink.
 */
export function getTraySide(
  cameraMode: CameraMode,
  width: number,
  height: number,
): TraySide {
  if (cameraMode !== 'top') return 'below';
  return width >= height * 0.85 ? 'right' : 'below';
}

export function getTrayWorldPosition(
  cameraMode: CameraMode,
  width: number,
  height: number,
): [number, number] {
  return getTraySide(cameraMode, width, height) === 'right' ? TRAY_RIGHT : TRAY_BELOW;
}

/**
 * Framing bounds [xMin, xMax, zMin, zMax] covering the board plus the tray
 * for the given tray side.
 */
export function getTopFrameBounds(side: TraySide): {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
} {
  const board = BOARD_HALF_EXTENT;
  if (side === 'right') {
    return {
      xMin: -board,
      xMax: TRAY_RIGHT[0] + TRAY_RADIUS,
      zMin: -board,
      zMax: board,
    };
  }
  return {
    xMin: -board,
    xMax: board,
    zMin: -board,
    zMax: TRAY_BELOW[1] + TRAY_RADIUS,
  };
}
