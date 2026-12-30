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
