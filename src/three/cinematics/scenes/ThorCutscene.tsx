import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FACTIONS } from '../../../config/factions';
import type { HeroCutsceneProps } from '../cutsceneTypes';
import {
  additiveMaterial,
  buildBoltPoints,
  clearCutsceneLight,
  disposeFxAssets,
  flatRingGeometry,
  hashString,
  mulberry32,
  setCutsceneLight,
  softSpriteMaterial,
  tubeFromPoints,
  type Vec3,
} from '../cutsceneFx';
import { CutscenePawn } from '../CutscenePawnModel';
import { useCutscenePawn, useCutscenePawns } from '../cutscenePawn';
import { clamp01, easeInOutCubic, easeOutCubic, segment01 } from '../cutsceneMath';
import { computeCutsceneTiming } from '../cutsceneTiming';
import { CUTSCENE_TOKEN_SCALE } from '../cutsceneTargets';

const HERO_LIFT = 2.75;
const HAMMER_HOVER: Vec3 = [0, 5.15, 0];

/**
 * Thor · THOU SHALT NOT PASS!
 *
 * Mjolnir spins up above Thor's raised hand, lightning jumps between the
 * hammer and every chosen rival pawn, then the hammer comes down and drives a
 * shockwave through them — each pawn is stunned rigid (locked upright in a
 * crackling lightning cage with a warning rune above it).
 */
export function ThorCutscene({
  cutscene,
  castMs,
  reducedMotion,
  assets,
  targets,
  lowTier,
}: HeroCutsceneProps) {
  const palette = FACTIONS.thor.palette;
  const heroPawn = useCutscenePawn(assets, 'thor');
  const targetPawns = useCutscenePawns(assets, targets);

  const fx = useMemo(() => {
    const hammer = new THREE.MeshStandardMaterial({
      color: '#dbeafe',
      metalness: 0.88,
      roughness: 0.18,
      emissive: palette.glow,
      emissiveIntensity: 1.1,
    });
    const boltA = additiveMaterial('#e4fbff', 0.95);
    const boltB = additiveMaterial(palette.glow, 0.9);
    const ringA = additiveMaterial(palette.accent, 0.9);
    const ringB = additiveMaterial(palette.primary, 0.7);
    const shock = additiveMaterial('#d8f8ff', 0.85);
    const cage = additiveMaterial('#e4fbff', 0.75);
    const sparkSprite = softSpriteMaterial(assets.glowTexture, palette.glow, 0.34);

    const rand = mulberry32(hashString(`thor-${cutscene.id}`));
    const boltGeoms: THREE.BufferGeometry[] = [];
    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i]!;
      const to = new THREE.Vector3(
        target.start[0],
        target.start[1] + 0.75,
        target.start[2],
      );
      const points = buildBoltPoints(
        new THREE.Vector3(HAMMER_HOVER[0], HAMMER_HOVER[1] - 0.2, HAMMER_HOVER[2]),
        to,
        rand,
        0.5,
        10,
      );
      boltGeoms.push(tubeFromPoints(points, 0.03, 26, 5));
    }
    // Two free-floating strike arcs from the sky to the board centre.
    const skyBolts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 2; i += 1) {
      const points = buildBoltPoints(
        new THREE.Vector3((i === 0 ? -1 : 1) * 1.6, 8.4, i === 0 ? 0.8 : -0.9),
        new THREE.Vector3((i === 0 ? -1 : 1) * 0.35, 0.2, i === 0 ? 0.2 : -0.2),
        rand,
        0.55,
        11,
      );
      skyBolts.push(tubeFromPoints(points, 0.035, 30, 5));
    }
    return {
      hammer,
      boltA,
      boltB,
      ringA,
      ringB,
      shock,
      cage,
      sparkSprite,
      boltGeoms,
      skyBolts,
      ringGeom: flatRingGeometry(0.7, 0.88, 64),
      shockGeom: flatRingGeometry(0.9, 1, 72),
      cageGeom: new THREE.CylinderGeometry(0.42, 0.5, 1.25, 10, 1, true),
      cageTopGeom: flatRingGeometry(0.3, 0.44, 24),
    };
  }, [
    assets.glowTexture,
    cutscene.id,
    palette.accent,
    palette.glow,
    palette.primary,
    targets,
  ]);

  useEffect(() => {
    return () => {
      for (const geometry of fx.boltGeoms) geometry.dispose();
      for (const geometry of fx.skyBolts) geometry.dispose();
      disposeFxAssets(fx as unknown as Record<string, unknown>);
      clearCutsceneLight(`cutscene:${cutscene.id}`);
    };
  }, [cutscene.id, fx]);

  const heroRef = useRef<THREE.Group>(null);
  const hammerRef = useRef<THREE.Group>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const shockRef = useRef<THREE.Mesh>(null);
  const spriteRef = useRef<THREE.Sprite>(null);
  const skyBoltRefs = useRef<Array<THREE.Mesh | null>>([]);
  const targetRefs = useRef<Array<THREE.Group | null>>([]);
  const cageRefs = useRef<Array<THREE.Group | null>>([]);
  const boltRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(() => {
    const now = performance.now();
    const { cast, impact, restore, attack, motion, phase, elapsed } =
      computeCutsceneTiming(now, cutscene, castMs, reducedMotion);

    if (heroRef.current) {
      heroRef.current.position.set(
        0,
        HERO_LIFT + Math.sin(elapsed * 0.0032 * motion) * 0.07,
        0,
      );
      heroRef.current.rotation.y = Math.sin(elapsed * 0.001 * motion) * 0.35;
      heroRef.current.scale.setScalar(2.45 + attack * 0.2);
    }

    // Hammer spins above the hero during cast, then slams down during impact.
    const slam = phase === 'cast' ? 0 : easeInOutCubic(segment01(impact, 0, 0.16));
    const spinUp = easeOutCubic(clamp01(cast * 2.4));
    const hammer = hammerRef.current;
    if (hammer) {
      const hoverY = HAMMER_HOVER[1] + Math.sin(elapsed * 0.004 * motion) * 0.12;
      const slamY = 1.1;
      hammer.position.set(
        0,
        hoverY + (slamY - hoverY) * slam + (phase === 'restore' ? 0 : 0),
        0,
      );
      hammer.rotation.y = elapsed * 0.0032 * motion;
      hammer.rotation.z = 0.32 + slam * 0.4;
      hammer.visible = phase !== 'restore';
      hammer.scale.setScalar(0.55 + spinUp * 0.45);
    }

    if (ringARef.current) {
      ringARef.current.position.y = HERO_LIFT + 1.5;
      ringARef.current.rotation.y = elapsed * 0.0018 * motion;
      ringARef.current.scale.setScalar(0.9 + attack * 0.2);
    }
    if (ringBRef.current) {
      ringBRef.current.position.y = HERO_LIFT + 1.1;
      ringBRef.current.rotation.y = -elapsed * 0.0026 * motion;
      ringBRef.current.rotation.z = 0.5;
      ringBRef.current.scale.setScalar(0.78 + attack * 0.22);
    }

    const shockProgress =
      phase === 'cast' ? 0 : easeOutCubic(segment01(impact, 0.16, 0.6));
    if (shockRef.current) {
      shockRef.current.position.y = 0.17;
      shockRef.current.scale.setScalar(0.5 + shockProgress * 6.5);
    }

    const stun = phase === 'cast' ? 0 : easeOutCubic(segment01(impact, 0.2, 0.5));
    const release = phase === 'restore' ? easeInOutCubic(clamp01(restore / 0.7)) : 0;
    const cageAmount = Math.max(0, stun - release);
    const boltFlickerVisible =
      phase !== 'restore' && attack > 0.05 && attack < 1.5 && !lowTier;

    fx.boltA.opacity =
      phase === 'restore' ? 0.7 * (1 - restore) : stun * (0.65 + attack * 0.3);
    fx.boltB.opacity = fx.boltA.opacity * 0.8;
    fx.ringA.opacity = 0.55 + Math.sin(elapsed * 0.005 * motion) * 0.18;
    fx.ringB.opacity = 0.4 + Math.sin(elapsed * 0.004 * motion + 1) * 0.14;
    fx.shock.opacity =
      phase === 'restore'
        ? 0.6 * (1 - restore)
        : Math.sin(Math.PI * clamp01(shockProgress * 1.05)) * 0.8;
    fx.cage.opacity =
      cageAmount * (0.35 + Math.abs(Math.sin(elapsed * 0.01 * motion)) * 0.45);

    for (let index = 0; index < fx.skyBolts.length; index += 1) {
      const mesh = skyBoltRefs.current[index];
      if (!mesh) continue;
      const flicker = Math.sin(elapsed * 0.02 * motion + index * 2.1);
      mesh.visible = boltFlickerVisible && flicker > -0.25;
      mesh.scale.setScalar(0.7 + Math.abs(flicker) * 0.5);
    }

    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]!;
      const group = targetRefs.current[index];
      if (group) {
        const jitter = cageAmount * 0.03;
        group.position.set(
          target.start[0] + Math.sin(elapsed * 0.03 + index) * jitter,
          target.start[1],
          target.start[2] + Math.cos(elapsed * 0.027 + index) * jitter,
        );
        group.rotation.set(0, target.facing, 0);
        const pulse =
          1 + Math.sin(elapsed * 0.011 * motion + index * 1.4) * 0.03 * cageAmount;
        group.scale.setScalar(CUTSCENE_TOKEN_SCALE * pulse);
      }
      const cage = cageRefs.current[index];
      if (cage) {
        cage.visible = cageAmount > 0.02;
        cage.position.set(target.start[0], target.start[1] + 0.62, target.start[2]);
        cage.rotation.y = elapsed * 0.002 * motion;
        cage.scale.setScalar(0.8 + cageAmount * 0.22);
      }
      const bolt = boltRefs.current[index];
      if (bolt) {
        bolt.visible = boltFlickerVisible;
        bolt.scale.setScalar(
          0.75 + Math.abs(Math.sin(elapsed * 0.025 + index * 1.9)) * 0.6,
        );
      }
    }

    if (spriteRef.current) {
      spriteRef.current.material.opacity = (0.3 + attack * 0.4) * (1 - release * 0.8);
      const s = 2.4 + attack * 1.6 + slam * 0.6;
      spriteRef.current.scale.set(s, s, 1);
    }

    setCutsceneLight(
      `cutscene:${cutscene.id}`,
      palette.glow,
      (26 + attack * 26) * (1 - restore * 0.8),
      [0, 4.8, 0],
      30,
    );
  });

  return (
    <group>
      <group ref={heroRef} position={[0, HERO_LIFT, 0]}>
        <CutscenePawn instance={heroPawn} />
        <sprite ref={spriteRef} position={[0, 0.85, 0]} material={fx.sparkSprite} />
      </group>

      {/* Mjolnir */}
      <group ref={hammerRef} position={HAMMER_HOVER}>
        <mesh position={[0, -0.34, 0]} material={fx.hammer}>
          <cylinderGeometry args={[0.06, 0.07, 1.15, 10]} />
        </mesh>
        <mesh position={[0, 0.3, 0]} material={fx.hammer}>
          <boxGeometry args={[0.85, 0.4, 0.42]} />
        </mesh>
        <mesh position={[0, 0.3, 0]} scale={[0.9, 0.52, 0.5]} material={fx.boltA}>
          <boxGeometry args={[0.9, 0.6, 0.5]} />
        </mesh>
      </group>

      <mesh
        ref={ringARef}
        geometry={fx.ringGeom}
        material={fx.ringA}
        position={[0, HERO_LIFT + 1.5, 0]}
      />
      <mesh
        ref={ringBRef}
        geometry={fx.ringGeom}
        material={fx.ringB}
        position={[0, HERO_LIFT + 1.1, 0]}
      />
      <mesh
        ref={shockRef}
        geometry={fx.shockGeom}
        material={fx.shock}
        position={[0, 0.17, 0]}
        renderOrder={3}
      />

      {fx.skyBolts.map((geometry, index) => (
        <mesh
          key={`sky-${index}`}
          ref={(element) => {
            skyBoltRefs.current[index] = element;
          }}
          geometry={geometry}
          material={fx.boltA}
          visible={false}
          renderOrder={4}
        />
      ))}

      {targets.map((target, index) => (
        <group key={target.key}>
          <group
            ref={(element) => {
              targetRefs.current[index] = element;
            }}
            position={target.start}
            rotation={[0, target.facing, 0]}
          >
            {targetPawns[index] ? <CutscenePawn instance={targetPawns[index]!} /> : null}
          </group>
          {fx.boltGeoms[index] ? (
            <mesh
              ref={(element) => {
                boltRefs.current[index] = element;
              }}
              geometry={fx.boltGeoms[index]!}
              material={fx.boltA}
              visible={false}
              renderOrder={4}
            />
          ) : null}
          <group
            ref={(element) => {
              cageRefs.current[index] = element;
            }}
            position={[target.start[0], target.start[1] + 0.62, target.start[2]]}
            visible={false}
          >
            <mesh geometry={fx.cageGeom} material={fx.cage} renderOrder={4} />
            <mesh
              geometry={fx.cageTopGeom}
              material={fx.cage}
              position={[0, 0.64, 0]}
              renderOrder={4}
            />
            <mesh
              geometry={fx.cageTopGeom}
              material={fx.cage}
              position={[0, -0.62, 0]}
              renderOrder={4}
            />
          </group>
        </group>
      ))}
    </group>
  );
}
