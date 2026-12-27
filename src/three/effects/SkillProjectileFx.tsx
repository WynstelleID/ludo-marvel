import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProgressWorld, getSeatBaseCenterWorld } from '../../game/board/geometry';
import { findToken } from '../../game/engine/moves';
import { useGameStore } from '../../stores/gameStore';

function createMaterial(color: string): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.9,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export function SkillProjectileFx() {
  const activeStep = useGameStore((state) => state.activeStep);
  const displayedState = useGameStore((state) => state.displayedState);
  const glowMaterial = useMemo(() => createMaterial('#45ff8c'), []);
  const hammerMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#dbeafe',
        metalness: 0.85,
        roughness: 0.2,
        emissive: '#5fe0ff',
        emissiveIntensity: 1.2,
      }),
    [],
  );
  useEffect(
    () => () => {
      glowMaterial.dispose();
      hammerMaterial.dispose();
    },
    [glowMaterial, hammerMaterial],
  );

  const step = activeStep?.step;
  const isDoombots = step?.kind === 'skill' && step.animationId === 'doom-doombots';
  const isMjolnir = step?.kind === 'status' && step.effectType === 'mjolnirFlight';
  const startedAt = activeStep?.startedAt ?? 0;
  const duration = step?.duration ?? 1;

  const projectiles = useMemo(() => {
    if (!displayedState || !step) return [];
    if (isDoombots && step.kind === 'skill') {
      const [fromX, fromZ] = getSeatBaseCenterWorld(step.seat);
      return (step.targetTokenIds ?? []).flatMap((tokenId) => {
        const token = findToken(displayedState, tokenId);
        if (!token) return [];
        const to = getProgressWorld(token.seat, token.progress, token.index);
        return [{ from: [fromX, 0.65, fromZ] as const, to: [to.x, 0.55, to.z] as const }];
      });
    }
    if (isMjolnir && step.kind === 'status' && step.focusTokenId) {
      const token = findToken(displayedState, step.focusTokenId);
      const sourceSeat = step.sourceSeat;
      if (!token || sourceSeat === undefined) return [];
      const [fromX, fromZ] = getSeatBaseCenterWorld(sourceSeat);
      const to = getProgressWorld(token.seat, token.progress, token.index);
      return [{ from: [fromX, 2.1, fromZ] as const, to: [to.x, 0.5, to.z] as const }];
    }
    return [];
  }, [displayedState, isDoombots, isMjolnir, step]);

  const refs = useRef<Array<THREE.Group | null>>([]);

  useFrame(() => {
    const now = performance.now();
    for (let index = 0; index < projectiles.length; index += 1) {
      const group = refs.current[index];
      const projectile = projectiles[index];
      if (!group || !projectile) continue;
      const t = Math.max(0, Math.min(1, (now - startedAt) / Math.max(1, duration)));
      const eased = t * t * (3 - 2 * t);
      const x = projectile.from[0] + (projectile.to[0] - projectile.from[0]) * eased;
      const z = projectile.from[2] + (projectile.to[2] - projectile.from[2]) * eased;
      const baseY = projectile.from[1] + (projectile.to[1] - projectile.from[1]) * eased;
      const arc = Math.sin(Math.PI * t) * (isMjolnir ? 1.15 : 0.85);
      group.position.set(x, baseY + arc, z);
      group.rotation.y = now * 0.008 + index;
      group.rotation.z = isMjolnir ? 0.3 : 0;
      const scale = isMjolnir ? 1 : 0.85 + Math.sin(t * Math.PI) * 0.25;
      group.scale.setScalar(scale);
    }
  });

  if ((!isDoombots && !isMjolnir) || projectiles.length === 0) return null;
  const activeStartedAt = activeStep?.startedAt ?? 0;
  const keyBase = `${activeStep?.step.id ?? 'fx'}-${activeStartedAt}`;

  return (
    <group>
      {projectiles.map((projectile, index) => (
        <group
          key={`${keyBase}-${index}`}
          ref={(element) => {
            refs.current[index] = element;
          }}
          position={[projectile.from[0], projectile.from[1], projectile.from[2]]}
        >
          {isMjolnir ? (
            <group>
              <mesh material={hammerMaterial} position={[0, -0.25, 0]}>
                <cylinderGeometry args={[0.045, 0.055, 0.7, 8]} />
              </mesh>
              <mesh material={hammerMaterial} position={[0, 0.18, 0]}>
                <boxGeometry args={[0.55, 0.26, 0.28]} />
              </mesh>
            </group>
          ) : (
            <group>
              <mesh material={glowMaterial}>
                <sphereGeometry args={[0.16, 12, 10]} />
              </mesh>
              <mesh material={glowMaterial} scale={[1.7, 0.5, 0.5]}>
                <sphereGeometry args={[0.16, 10, 8]} />
              </mesh>
            </group>
          )}
        </group>
      ))}
    </group>
  );
}
