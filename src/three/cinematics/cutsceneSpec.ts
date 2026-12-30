import type { FactionId } from '../../config/factions';

export interface CinematicCamera {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

const BASE_CAMERAS: Record<FactionId, CinematicCamera> = {
  doom: {
    position: [8.6, 9.6, 11.8],
    target: [0, 3.25, 0],
    fov: 42,
  },
  scarlet: {
    position: [-8.8, 9.2, 12.2],
    target: [0, 3.1, 0],
    fov: 43,
  },
  thor: {
    position: [9.4, 11.2, 12.4],
    target: [0, 3.35, 0],
    fov: 44,
  },
  sentry: {
    position: [0.4, 8.6, 15.6],
    target: [0, 3.4, 0],
    fov: 42,
  },
  strange: {
    position: [-7.6, 10.4, 13.4],
    target: [0, 3.2, 0],
    fov: 43,
  },
  blackpanther: {
    position: [10.2, 8.8, 10.6],
    target: [0, 3.15, 0],
    fov: 42,
  },
  ghostrider: {
    position: [-10.4, 9.8, 9.2],
    target: [0, 3.25, 0],
    fov: 44,
  },
  storm: {
    position: [0.6, 13.6, 12.8],
    target: [0, 3.3, 0],
    fov: 45,
  },
};

export function getCutsceneCamera(
  factionId: FactionId,
  bucket: 'desktop' | 'tablet' | 'phone',
): CinematicCamera {
  const base = BASE_CAMERAS[factionId];
  if (bucket === 'desktop') return base;
  const scale = bucket === 'tablet' ? 1.16 : 1.38;
  return {
    position: [
      base.position[0] * scale,
      base.position[1] * scale,
      base.position[2] * scale,
    ],
    target: base.target,
    fov: bucket === 'tablet' ? base.fov + 4 : base.fov + 9,
  };
}

export interface CutsceneFocus {
  /** World-space centroid of the affected pawns (x/z). */
  center: [number, number];
  /** Largest distance from the centroid to any affected pawn. */
  spread: number;
}

/**
 * Impact-phase camera: keeps the hero camera's viewing angle but pulls the
 * lens down to frame the affected pawns, so the target effect is readable
 * instead of happening at the far edge of the board.
 */
export function getCutsceneImpactCamera(
  factionId: FactionId,
  bucket: 'desktop' | 'tablet' | 'phone',
  focus: CutsceneFocus,
): CinematicCamera {
  const base = BASE_CAMERAS[factionId];
  const dir = [
    base.position[0] - base.target[0],
    base.position[1] - base.target[1],
    base.position[2] - base.target[2],
  ] as const;
  const length = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const unit = [dir[0] / length, dir[1] / length, dir[2] / length] as const;
  const targetY = 0.65;
  const target: [number, number, number] = [focus.center[0], targetY, focus.center[1]];
  const baseDistance = bucket === 'desktop' ? 9.6 : bucket === 'tablet' ? 11.4 : 13.8;
  const distance = baseDistance + Math.min(focus.spread, 6) * 0.55;
  return {
    position: [
      target[0] + unit[0] * distance,
      target[1] + unit[1] * distance,
      target[2] + unit[2] * distance,
    ],
    target,
    fov: bucket === 'desktop' ? 46 : bucket === 'tablet' ? 48 : 52,
  };
}
