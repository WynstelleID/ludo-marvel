export type EffectLightPosition = [number, number, number];

export interface EffectLightSpec {
  intensity: number;
  color: string;
  position: EffectLightPosition;
  distance: number;
}

/**
 * Registry for transient "flash" lights (captures, skills, ultimates).
 *
 * Three.js bakes the number of active lights into every standard material's
 * shader. Adding/removing a light on mount/unmount therefore triggers a shader
 * recompile storm (~11 programs, ~90ms hitch measured on a capture burst).
 * Instead, a single persistent point light reads its state from this registry
 * each frame so the light count never changes.
 */
const contributions = new Map<string, EffectLightSpec>();

const EMPTY_LIGHT: EffectLightSpec = {
  intensity: 0,
  color: '#ffffff',
  position: [0, 0, 0],
  distance: 10,
};

export { EMPTY_LIGHT };

export const effectLightRegistry = {
  set(id: string, spec: EffectLightSpec): void {
    contributions.set(id, spec);
  },
  clear(id: string): void {
    contributions.delete(id);
  },
  /** Strongest active contribution (or a zeroed light when none are active). */
  current(): EffectLightSpec {
    let best: EffectLightSpec | null = null;
    for (const spec of contributions.values()) {
      if (!best || spec.intensity > best.intensity) best = spec;
    }
    return best ?? EMPTY_LIGHT;
  },
};
