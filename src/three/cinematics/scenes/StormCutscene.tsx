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
  flatDiscGeometry,
  flatRingGeometry,
  hashString,
  mulberry32,
  setCutsceneLight,
  softSpriteMaterial,
  tubeFromPoints,
} from '../cutsceneFx';
import { CutscenePawn } from '../CutscenePawnModel';
import { useCutscenePawn, useCutscenePawns } from '../cutscenePawn';
import { clamp01, easeOutCubic, segment01 } from '../cutsceneMath';
import { computeCutsceneTiming } from '../cutsceneTiming';
import { CUTSCENE_TOKEN_SCALE } from '../cutsceneTargets';

const HERO_LIFT = 2.9;

/**
 * Storm · EYE OF THE STORM
 *
 * The Weather Goddess rises into a rotating cyclone of wind and cloud. A
 * dome of sky descends over each chosen friendly pawn: wind rings spiral up
 * around it, lightning forks down from the clouds, and the dome closes into
 * a calm glowing eye that its token carries until it moves.
 */
export function StormCutscene({
  cutscene,
  castMs,
  reducedMotion,
  assets,
  targets,
  lowTier,
}: HeroCutsceneProps) {
  const palette = FACTIONS.storm.palette;
  const heroPawn = useCutscenePawn(assets, 'storm');
  const targetPawns = useCutscenePawns(assets, targets);

  const fx = useMemo(() => {
    const wind = additiveMaterial('#eaf6ff', 0.75);
    const windInner = additiveMaterial(palette.glow, 0.8);
    const cloud = additiveMaterial('#b9c8e6', 0.35);
    const dome = additiveMaterial('#dbe7ff', 0.5);
    const bolt = additiveMaterial('#ffffff', 0.95);
    const eye = additiveMaterial('#ffffff', 0.9);
    const glowSprite = softSpriteMaterial(assets.glowTexture, '#ffffff', 0.4);

    const rand = mulberry32(hashString(`storm-${cutscene.id}`));
    const bolts: THREE.BufferGeometry[] = [];
    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]!;
      const points = buildBoltPoints(
        new THREE.Vector3(
          target.start[0] + (rand() - 0.5) * 0.8,
          6.8,
          target.start[2] + (rand() - 0.5) * 0.8,
        ),
        new THREE.Vector3(target.start[0], target.start[1] + 0.9, target.start[2]),
        rand,
        0.5,
        10,
      );
      bolts.push(tubeFromPoints(points, 0.028, 26, 5));
    }

    return {
      wind,
      windInner,
      cloud,
      dome,
      bolt,
      eye,
      glowSprite,
      bolts,
      ringGeom: flatRingGeometry(0.7, 0.9, 64),
      ringSmallGeom: flatRingGeometry(0.5, 0.62, 56),
      domeGeom: new THREE.SphereGeometry(0.85, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      cloudGeom: flatDiscGeometry(0.42, 24),
      eyeGeom: new THREE.TorusGeometry(0.4, 0.035, 8, 40),
    };
  }, [assets.glowTexture, cutscene.id, palette.glow, targets]);

  useEffect(() => {
    return () => {
      for (const geometry of fx.bolts) geometry.dispose();
      disposeFxAssets(fx as unknown as Record<string, unknown>);
      clearCutsceneLight(`cutscene:${cutscene.id}`);
    };
  }, [cutscene.id, fx]);

  const heroRef = useRef<THREE.Group>(null);
  const spiralRefs = useRef<Array<THREE.Mesh | null>>([]);
  const spriteRef = useRef<THREE.Sprite>(null);
  const targetRefs = useRef<Array<THREE.Group | null>>([]);
  const domeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const targetRingRefs = useRef<Array<THREE.Group | null>>([]);
  const boltRefs = useRef<Array<THREE.Mesh | null>>([]);
  const cloudRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(() => {
    const now = performance.now();
    const { cast, impact, restore, attack, motion, phase, elapsed } =
      computeCutsceneTiming(now, cutscene, castMs, reducedMotion);

    // Hero: rises on a climbing wind column
    const lift = easeOutCubic(clamp01(cast * 1.9));
    if (heroRef.current) {
      heroRef.current.position.set(
        0,
        HERO_LIFT + lift * 0.5 + Math.sin(elapsed * 0.0034 * motion) * 0.09,
        0,
      );
      heroRef.current.rotation.y = elapsed * 0.0016 * motion;
      heroRef.current.scale.setScalar(2.5 + attack * 0.18);
    }
    for (let index = 0; index < 4; index += 1) {
      const ring = spiralRefs.current[index];
      if (!ring) continue;
      const progress = (((elapsed * 0.00045 * motion + index / 4) % 1) + 1) % 1;
      ring.position.set(0, 0.25 + progress * 3.4, 0);
      ring.rotation.y = elapsed * 0.0022 * motion + index;
      ring.rotation.x = 0.18 * Math.sin(elapsed * 0.001 + index);
      const scale = (0.65 + progress * 0.5) * (1 - progress * 0.25);
      ring.scale.setScalar(scale);
    }
    if (spriteRef.current) {
      spriteRef.current.material.opacity = (0.3 + attack * 0.36) * (1 - restore * 0.85);
      const s = 2.4 + attack * 1.4;
      spriteRef.current.scale.set(s, s, 1);
    }

    // Target domes: build wind, strike with lightning, then settle into a
    // calm eye that stays wrapped around the shielded pawn.
    const domeIn = easeOutCubic(segment01(phase === 'cast' ? cast : 1, 0.4, 0.9));
    const strikeT = phase === 'cast' ? 0 : easeOutCubic(segment01(impact, 0.05, 0.4));
    const settle = phase === 'restore' ? 1 - easeOutCubic(clamp01(restore / 0.75)) : 1;
    const swirl = elapsed * 0.0028 * motion;

    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]!;
      const group = targetRefs.current[index];
      if (group) {
        const bob = Math.sin(elapsed * 0.004 * motion + index * 1.4) * 0.025;
        group.position.set(target.start[0], target.start[1] + bob, target.start[2]);
        group.rotation.y = target.facing + swirl * 0.25;
        group.scale.setScalar(CUTSCENE_TOKEN_SCALE);
      }

      const dome = domeRefs.current[index];
      if (dome) {
        dome.position.set(target.start[0], target.start[1] + 0.02, target.start[2]);
        dome.rotation.y = swirl;
        dome.scale.setScalar(0.35 + domeIn * 0.85 + attack * 0.12);
        dome.visible = domeIn > 0.02 && settle > 0.02;
      }

      const rings = targetRingRefs.current[index];
      if (rings) {
        rings.position.set(target.start[0], target.start[1] + 0.03, target.start[2]);
        rings.rotation.y = -swirl * 1.6;
        rings.scale.setScalar(
          0.3 + domeIn * 0.95 + Math.sin(elapsed * 0.006 * motion) * 0.06,
        );
        rings.visible = domeIn > 0.02 && settle > 0.02;
      }

      const boltMesh = boltRefs.current[index];
      if (boltMesh) {
        const flicker = Math.sin(elapsed * 0.024 * motion + index * 2.1);
        boltMesh.visible =
          phase !== 'restore' && strikeT > 0.02 && flicker > -0.2 && !lowTier;
        boltMesh.scale.setScalar(0.75 + Math.abs(flicker) * 0.45);
      }

      const cloudMesh = cloudRefs.current[index];
      if (cloudMesh) {
        cloudMesh.position.set(
          target.start[0],
          1.75 + domeIn * 0.5 + Math.sin(elapsed * 0.003 * motion + index) * 0.08,
          target.start[2],
        );
        cloudMesh.rotation.y = swirl * 0.7;
        cloudMesh.scale.setScalar((0.5 + domeIn * 0.95) * (0.9 + settle * 0.1));
        cloudMesh.visible = domeIn > 0.02 && settle > 0.02;
      }
    }

    fx.wind.opacity =
      (0.45 + Math.abs(Math.sin(elapsed * 0.004 * motion)) * 0.3) *
      (phase === 'restore' ? 1 - restore : 1);
    fx.windInner.opacity = fx.wind.opacity * 0.85;
    fx.cloud.opacity =
      domeIn * (0.26 + attack * 0.14) * (phase === 'restore' ? settle : 1);
    fx.dome.opacity = domeIn * (0.22 + strikeT * 0.24) * settle;
    fx.bolt.opacity =
      phase === 'restore' ? 0.7 * settle : 0.7 + Math.abs(Math.sin(elapsed * 0.02)) * 0.3;
    fx.eye.opacity = (0.6 + Math.sin(elapsed * 0.006 * motion) * 0.2) * domeIn * settle;

    setCutsceneLight(
      `cutscene:${cutscene.id}`,
      phase === 'restore' ? '#ffffff' : palette.glow,
      (24 + attack * 22) * (1 - restore * 0.8),
      [0, 4.6, 0],
      30,
    );
  });

  return (
    <group>
      <group ref={heroRef} position={[0, HERO_LIFT, 0]}>
        <CutscenePawn instance={heroPawn} />
        <sprite ref={spriteRef} position={[0, 0.85, 0]} material={fx.glowSprite} />
      </group>

      {[0, 1, 2, 3].map((index) => (
        <mesh
          key={index}
          ref={(element) => {
            spiralRefs.current[index] = element;
          }}
          geometry={fx.ringGeom}
          material={index % 2 === 0 ? fx.wind : fx.windInner}
          position={[0, 0.4 + index * 0.7, 0]}
          renderOrder={3}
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

          <mesh
            ref={(element) => {
              domeRefs.current[index] = element;
            }}
            geometry={fx.domeGeom}
            material={fx.dome}
            position={[target.start[0], target.start[1] + 0.02, target.start[2]]}
            visible={false}
            renderOrder={3}
          />

          <group
            ref={(element) => {
              targetRingRefs.current[index] = element;
            }}
            position={[target.start[0], target.start[1] + 0.03, target.start[2]]}
            visible={false}
          >
            <mesh geometry={fx.ringGeom} material={fx.wind} renderOrder={4} />
            <mesh
              geometry={fx.ringSmallGeom}
              material={fx.windInner}
              position={[0, 0.28, 0]}
              renderOrder={4}
            />
            <mesh
              geometry={fx.eyeGeom}
              material={fx.eye}
              position={[0, 0.66, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              renderOrder={4}
            />
            <mesh
              geometry={fx.eyeGeom}
              material={fx.eye}
              position={[0, 0.66, 0]}
              rotation={[0, Math.PI / 2, 0]}
              renderOrder={4}
            />
          </group>

          {fx.bolts[index] ? (
            <mesh
              ref={(element) => {
                boltRefs.current[index] = element;
              }}
              geometry={fx.bolts[index]!}
              material={fx.bolt}
              visible={false}
              renderOrder={4}
            />
          ) : null}

          <mesh
            ref={(element) => {
              cloudRefs.current[index] = element;
            }}
            geometry={fx.cloudGeom}
            material={fx.cloud}
            position={[target.start[0], 1.75, target.start[2]]}
            visible={false}
            renderOrder={2}
          />
        </group>
      ))}
    </group>
  );
}
