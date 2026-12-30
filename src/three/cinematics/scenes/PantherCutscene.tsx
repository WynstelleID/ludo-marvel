import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FACTIONS } from '../../../config/factions';
import type { HeroCutsceneProps } from '../cutsceneTypes';
import {
  additiveMaterial,
  clearCutsceneLight,
  disposeFxAssets,
  flatRingGeometry,
  setCutsceneLight,
  softSpriteMaterial,
} from '../cutsceneFx';
import { CutscenePawn } from '../CutscenePawnModel';
import { useCutscenePawn, useCutscenePawns } from '../cutscenePawn';
import { easeInOutCubic, easeOutCubic, samplePolyline, segment01 } from '../cutsceneMath';
import { computeCutsceneTiming } from '../cutsceneTiming';
import {
  CUTSCENE_TOKEN_SCALE,
  cutscenePathWorld,
  type CutsceneTarget,
} from '../cutsceneTargets';

const HERO_LIFT = 2.6;

/**
 * Black Panther · WAKANDA FOREVER
 *
 * Kinetic vibranium energy floods the King's suit as violet claw slashes rake
 * the air. Each chosen friendly pawn is struck by a claw mark and then surges
 * forward along the track in a kinetic dash, leaving a violet trail, until it
 * lands in a burst of energy at its new square.
 */
export function PantherCutscene({
  cutscene,
  castMs,
  reducedMotion,
  assets,
  targets,
  lowTier,
}: HeroCutsceneProps) {
  const palette = FACTIONS.blackpanther.palette;
  const heroPawn = useCutscenePawn(assets, 'blackpanther');
  const targetPawns = useCutscenePawns(assets, targets);

  const paths = useMemo(
    () => targets.map((target: CutsceneTarget) => cutscenePathWorld(target)),
    [targets],
  );

  const fx = useMemo(() => {
    const claw = additiveMaterial('#f2b8ff', 0.95);
    const clawCore = additiveMaterial('#ffffff', 0.9);
    const surge = additiveMaterial(palette.glow, 0.85);
    const ring = additiveMaterial(palette.accent, 0.85);
    const trail = additiveMaterial('#e45cff', 0.7);
    const glowSprite = softSpriteMaterial(assets.glowTexture, palette.glow, 0.32);
    return {
      claw,
      clawCore,
      surge,
      ring,
      trail,
      glowSprite,
      clawGeom: new THREE.ConeGeometry(0.09, 1.3, 6),
      ringGeom: flatRingGeometry(0.56, 0.68, 48),
      surgeGeom: flatRingGeometry(0.74, 0.9, 60),
      trailGeom: new THREE.BoxGeometry(0.1, 0.06, 0.62),
    };
  }, [assets.glowTexture, palette.accent, palette.glow]);

  useEffect(() => {
    return () => {
      disposeFxAssets(fx as unknown as Record<string, unknown>);
      clearCutsceneLight(`cutscene:${cutscene.id}`);
    };
  }, [cutscene.id, fx]);

  const heroRef = useRef<THREE.Group>(null);
  const clawRefs = useRef<Array<THREE.Mesh | null>>([]);
  const spriteRef = useRef<THREE.Sprite>(null);
  const targetRefs = useRef<Array<THREE.Group | null>>([]);
  const slashRefs = useRef<Array<THREE.Group | null>>([]);
  const surgeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const trailRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(() => {
    const now = performance.now();
    const { impact, restore, attack, motion, phase, elapsed } = computeCutsceneTiming(
      now,
      cutscene,
      castMs,
      reducedMotion,
    );

    if (heroRef.current) {
      const lunge =
        phase === 'cast' ? 0 : Math.sin(Math.PI * Math.min(1, impact * 1.5)) * 0.24;
      heroRef.current.position.set(
        0,
        HERO_LIFT + Math.sin(elapsed * 0.0036 * motion) * 0.06,
        lunge,
      );
      heroRef.current.rotation.y = elapsed * 0.0008 * motion;
      heroRef.current.scale.setScalar(2.42 + attack * 0.18);
    }
    for (let index = 0; index < 3; index += 1) {
      const claw = clawRefs.current[index];
      if (!claw) continue;
      const angle = elapsed * 0.0012 * motion;
      claw.position.set((index - 1) * 0.42, 0.7 + index * 0.24, 0.55);
      claw.rotation.set(0.2, angle, 0.32 + index * 0.16);
      claw.scale.setScalar(0.5 + attack * 0.5);
    }
    if (spriteRef.current) {
      spriteRef.current.material.opacity = (0.24 + attack * 0.32) * (1 - restore * 0.85);
      const s = 2.1 + attack * 1.15;
      spriteRef.current.scale.set(s, s, 1);
    }

    const slashIn = easeOutCubic(segment01(impact, 0.0, 0.2));
    const slashFade = 1 - segment01(impact, 0.34, 0.56);
    const travel = easeInOutCubic(segment01(impact, 0.2, 0.82));
    const fadeT = phase === 'restore' ? 1 - easeInOutCubic(restore / 0.8) : 1;

    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]!;
      const group = targetRefs.current[index];
      const path = paths[index] ?? [target.start, target.end];
      const sample = samplePolyline(path, travel);
      const moving = travel > 0.02 && travel < 0.98;
      if (group) {
        const hop = Math.sin(Math.PI * travel) * 0.16;
        group.position.set(sample.point[0], sample.point[1] + hop, sample.point[2]);
        const heading = Math.atan2(sample.direction[0], sample.direction[2]);
        group.rotation.set(0, moving ? target.facing + heading : target.facing, 0);
        group.scale.setScalar(
          CUTSCENE_TOKEN_SCALE * (1 + Math.sin(Math.PI * travel) * 0.06),
        );
        // The board pawn stays hidden until the cutscene clears, so the clone
        // must remain visible at its destination through all phases.
        group.visible = true;
      }

      const slash = slashRefs.current[index];
      if (slash) {
        slash.visible = phase !== 'restore' && slashIn > 0.02 && slashFade > 0.02;
        slash.position.set(target.start[0], target.start[1] + 0.62, target.start[2]);
        slash.rotation.y = target.facing + Math.sin(elapsed * 0.012 * motion) * 0.14;
        const slashScale = (0.45 + slashIn * 0.7) * (0.85 + slashFade * 0.25);
        slash.scale.set(slashScale, slashScale, slashScale);
      }

      const surge = surgeRefs.current[index];
      if (surge) {
        const landed = travel > 0.86;
        const anchor = landed ? target.end : target.start;
        surge.visible = phase !== 'restore' && (landed || travel > 0.04);
        surge.position.set(anchor[0], anchor[1] + 0.018, anchor[2]);
        surge.scale.setScalar(
          landed ? 0.65 + Math.sin(elapsed * 0.012 * motion) * 0.12 : 0.45 + travel * 0.5,
        );
      }
      const trailMesh = trailRefs.current[index];
      if (trailMesh) {
        trailMesh.visible = phase !== 'restore' && moving && !lowTier;
        if (trailMesh.visible) {
          trailMesh.position.set(
            sample.point[0],
            sample.point[1] + 0.14,
            sample.point[2],
          );
          trailMesh.rotation.y = Math.atan2(sample.direction[0], sample.direction[2]);
          trailMesh.scale.set(1, 1, 0.6 + travel * 0.6);
        }
      }
    }

    fx.claw.opacity = (0.5 + attack * 0.4) * (phase === 'restore' ? 1 - restore : 1);
    fx.clawCore.opacity = fx.claw.opacity * 0.85;
    fx.surge.opacity = 0.45 * fadeT * (phase === 'cast' ? 0.25 : 1);
    fx.ring.opacity = 0.5 * fadeT * (phase === 'cast' ? 0.25 : 1);
    fx.trail.opacity = 0.55 * fadeT;

    setCutsceneLight(
      `cutscene:${cutscene.id}`,
      palette.glow,
      (22 + attack * 22) * (1 - restore * 0.8),
      [0, 4.3, 0],
      28,
    );
  });

  return (
    <group>
      <group ref={heroRef} position={[0, HERO_LIFT, 0]}>
        <CutscenePawn instance={heroPawn} />
        {[0, 1, 2].map((index) => (
          <mesh
            key={index}
            ref={(element) => {
              clawRefs.current[index] = element;
            }}
            geometry={fx.clawGeom}
            material={fx.clawCore}
            position={[(index - 1) * 0.42, 0.7 + index * 0.24, 0.55]}
            rotation={[0.2, 0, 0.32 + index * 0.16]}
          />
        ))}
        <sprite ref={spriteRef} position={[0, 0.85, 0]} material={fx.glowSprite} />
      </group>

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
          <group
            ref={(element) => {
              slashRefs.current[index] = element;
            }}
            position={[target.start[0], target.start[1] + 0.62, target.start[2]]}
            visible={false}
          >
            {[0, 1, 2].map((offset) => (
              <mesh
                key={offset}
                geometry={fx.clawGeom}
                material={fx.claw}
                position={[(offset - 1) * 0.26, 0, 0]}
                rotation={[0.3, 0, 0.52 - offset * 0.2]}
                scale={0.85}
                renderOrder={4}
              />
            ))}
            <mesh
              geometry={fx.ringGeom}
              material={fx.ring}
              position={[0, -0.55, 0]}
              renderOrder={3}
            />
          </group>
          <mesh
            ref={(element) => {
              surgeRefs.current[index] = element;
            }}
            geometry={fx.surgeGeom}
            material={fx.surge}
            position={[target.end[0], target.end[1] + 0.018, target.end[2]]}
            visible={false}
            renderOrder={3}
          />
          <mesh
            ref={(element) => {
              trailRefs.current[index] = element;
            }}
            geometry={fx.trailGeom}
            material={fx.trail}
            position={[target.start[0], target.start[1] + 0.14, target.start[2]]}
            visible={false}
            renderOrder={4}
          />
        </group>
      ))}
    </group>
  );
}
