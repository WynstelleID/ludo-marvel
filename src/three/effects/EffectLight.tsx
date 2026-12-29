import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { effectLightRegistry } from './effectLightRegistry';

/**
 * Single persistent point light that all transient effects drive. Keeping one
 * fixed light in the scene avoids shader recompilation when captures, skills
 * or ultimates start/end.
 */
export function EffectLight() {
  const lightRef = useRef<THREE.PointLight>(null);
  const colorRef = useRef(new THREE.Color('#ffffff'));

  useFrame(() => {
    const light = lightRef.current;
    if (!light) return;
    const spec = effectLightRegistry.current();
    // NOTE: never toggle `light.visible`. Three.js bakes the number of visible
    // lights into every standard material's shader, so hiding/showing a light
    // recompiles all of them. Intensity 0 keeps it inert without changing the
    // compiled light count.
    light.intensity = spec.intensity;
    if (spec.intensity <= 0) return;
    light.distance = spec.distance;
    light.position.set(spec.position[0], spec.position[1], spec.position[2]);
    colorRef.current.set(spec.color);
    light.color.copy(colorRef.current);
  });

  return (
    <pointLight
      ref={lightRef}
      position={[0, 1.25, 0]}
      color="#ffffff"
      intensity={0}
      distance={10}
      decay={2}
    />
  );
}
