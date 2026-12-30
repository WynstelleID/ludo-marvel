import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FACTIONS } from '../../../config/factions';
import type { HeroCutsceneProps } from '../cutsceneTypes';
import {
  additiveMaterial,
  alphaMaterial,
  clearCutsceneLight,
  disposeFxAssets,
  flatDiscGeometry,
  flatRingGeometry,
  setCutsceneLight,
  softSpriteMaterial,
} from '../cutsceneFx';
import { CutscenePawn } from '../CutscenePawnModel';
import { useCutscenePawn, useCutscenePawns } from '../cutscenePawn';
import {
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  samplePolyline,
  segment01,
} from '../cutsceneMath';
import { computeCutsceneTiming } from '../cutsceneTiming';
import {
  CUTSCENE_TOKEN_SCALE,
  cutscenePathWorld,
  type CutsceneTarget,
} from '../cutsceneTargets';

const HERO_LIFT = 2.65;

/**
 * Ghost Rider · SPIRIT STORM
 *
 * Hellfire erupts around the Spirit of Vengeance as his skull ignites. A
 * ring of burning flame sweeps out across the board and curls around each
 * chosen rival pawn; the pawn is scorched, dragged backwards along the track
 * through the fire, and left smouldering as the flames die down.
 */
export function GhostRiderCutscene({
  cutscene,
  castMs,
  reducedMotion,
  assets,
  targets,
  lowTier,
}: HeroCutsceneProps) {
  const palette = FACTIONS.ghostrider.palette;
  const heroPawn = useCutscenePawn(assets, 'ghostrider');
  const targetPawns = useCutscenePawns(assets, targets);

  const paths = useMemo(
    () => targets.map((target: CutsceneTarget) => cutscenePathWorld(target)),
    [targets],
  );

  const fx = useMemo(() => {
    const flame = additiveMaterial('#ff7a1a', 0.9);
    const flameCore = additiveMaterial('#ffe6c2', 0.95);
    const fireRing = additiveMaterial('#ff8a3c', 0.85);
    const scorch = alphaMaterial('#1a0903', 0.7);
    const ember = additiveMaterial('#ffb057', 0.9);
    const emberSprite = softSpriteMaterial(assets.glowTexture, palette.glow, 0.34);
    return {
      flame,
      flameCore,
      fireRing,
      scorch,
      ember,
      emberSprite,
      flameGeom: new THREE.ConeGeometry(0.16, 0.82, 8),
      flameSmallGeom: new THREE.ConeGeometry(0.09, 0.5, 6),
      ringGeom: flatRingGeometry(0.62, 0.8, 60),
      scorchGeom: flatDiscGeometry(0.5, 28),
      emberGeom: new THREE.OctahedronGeometry(0.075, 0),
    };
  }, [assets.glowTexture, palette.glow]);

  useEffect(() => {
    return () => {
      disposeFxAssets(fx as unknown as Record<string, unknown>);
      clearCutsceneLight(`cutscene:${cutscene.id}`);
    };
  }, [cutscene.id, fx]);

  const heroRef = useRef<THREE.Group>(null);
  const heroFlameRefs = useRef<Array<THREE.Mesh | null>>([]);
  const spriteRef = useRef<THREE.Sprite>(null);
  const fireRingRef = useRef<THREE.Mesh>(null);
  const targetRefs = useRef<Array<THREE.Group | null>>([]);
  const targetFlameRefs = useRef<Array<THREE.Group | null>>([]);
  const scorchRefs = useRef<Array<THREE.Mesh | null>>([]);
  const emberRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(() => {
    const now = performance.now();
    const { impact, restore, attack, motion, phase, elapsed } = computeCutsceneTiming(
      now,
      cutscene,
      castMs,
      reducedMotion,
    );

    if (heroRef.current) {
      heroRef.current.position.set(
        0,
        HERO_LIFT + Math.sin(elapsed * 0.0042 * motion) * 0.07,
        0,
      );
      heroRef.current.rotation.y = Math.sin(elapsed * 0.001 * motion) * 0.3;
      heroRef.current.scale.setScalar(2.45 + attack * 0.18);
    }
    for (let index = 0; index < 4; index += 1) {
      const flame = heroFlameRefs.current[index] ?? null;
      if (!flame) continue;
      const angle = elapsed * 0.0016 * motion + (index / 4) * Math.PI * 2;
      const radius = 0.58 + Math.sin(elapsed * 0.004 + index) * 0.06;
      flame.position.set(
        Math.cos(angle) * radius,
        0.85 + Math.abs(Math.sin(elapsed * 0.006 + index * 1.3)) * 0.28,
        Math.sin(angle) * radius,
      );
      flame.rotation.y = angle;
      flame.scale.setScalar(0.65 + attack * 0.55);
    }

    if (fireRingRef.current) {
      const ringProgress =
        phase === 'cast' ? 0 : easeOutCubic(segment01(impact, 0, 0.55));
      fireRingRef.current.position.y = 0.17;
      fireRingRef.current.scale.setScalar(0.4 + ringProgress * 7.2);
    }

    if (spriteRef.current) {
      spriteRef.current.material.opacity = (0.28 + attack * 0.34) * (1 - restore * 0.85);
      const s = 2.2 + attack * 1.2;
      spriteRef.current.scale.set(s, s, 1);
    }

    const scorchIn = easeOutCubic(segment01(impact, 0.05, 0.28));
    const push = easeInOutCubic(segment01(impact, 0.3, 0.78));
    const fadeT = phase === 'restore' ? 1 - easeInOutCubic(restore / 0.8) : 1;
    const burn = 1 + Math.sin(elapsed * 0.012 * motion) * 0.14;

    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]!;
      const group = targetRefs.current[index];
      const path = paths[index] ?? [target.start, target.end];
      const sample = samplePolyline(path, push);
      if (group) {
        const hop = Math.sin(Math.PI * push) * 0.14;
        group.position.set(sample.point[0], sample.point[1] + hop, sample.point[2]);
        const heading = Math.atan2(sample.direction[0], sample.direction[2]);
        group.rotation.set(
          0,
          push > 0.02 && push < 0.98 ? target.facing + heading : target.facing,
          0,
        );
        group.scale.setScalar(CUTSCENE_TOKEN_SCALE);
        // The board pawn stays hidden until the cutscene clears, so the clone
        // must remain visible at its destination through all phases.
        group.visible = true;
      }

      const flames = targetFlameRefs.current[index];
      if (flames) {
        const visible = phase !== 'restore' && scorchIn > 0.02;
        flames.visible = visible;
        if (visible) {
          flames.position.set(sample.point[0], sample.point[1] + 0.05, sample.point[2]);
          flames.rotation.y = elapsed * 0.002 * motion + index;
          const s = 0.45 + scorchIn * 0.7;
          flames.scale.set(s, s * burn, s);
        }
      }

      const scorch = scorchRefs.current[index];
      if (scorch) {
        scorch.visible = phase !== 'restore' && scorchIn > 0.02;
        scorch.position.set(target.start[0], target.start[1] + 0.014, target.start[2]);
        scorch.scale.setScalar(0.35 + scorchIn * 0.85);
      }
      const ember = emberRefs.current[index];
      if (ember) {
        ember.visible = phase !== 'restore' && push > 0.1 && push < 0.99;
        if (ember.visible) {
          ember.position.set(
            sample.point[0],
            sample.point[1] + 0.5 + Math.abs(Math.sin(elapsed * 0.008 + index)) * 0.35,
            sample.point[2],
          );
          ember.rotation.set(elapsed * 0.004, elapsed * 0.003 + index, 0);
          ember.scale.setScalar(0.7 + attack * 0.5);
        }
      }
    }

    fx.flame.opacity =
      (0.6 + Math.abs(Math.sin(elapsed * 0.006 * motion)) * 0.3) *
      (phase === 'restore' ? 1 - restore : 1);
    fx.flameCore.opacity = fx.flame.opacity * 0.75;
    fx.fireRing.opacity =
      phase === 'restore'
        ? 0.7 * (1 - restore)
        : Math.sin(Math.PI * clamp01(segment01(impact, 0, 0.6) * 1.05)) * 0.75;
    fx.scorch.opacity = 0.55 * fadeT * (phase === 'cast' ? 0 : 1);
    fx.ember.opacity = 0.8 * fadeT;
    void lowTier;

    setCutsceneLight(
      `cutscene:${cutscene.id}`,
      palette.glow,
      (24 + attack * 24) * (1 - restore * 0.8),
      [0, 4.3, 0],
      28,
    );
  });

  return (
    <group>
      <group ref={heroRef} position={[0, HERO_LIFT, 0]}>
        <CutscenePawn instance={heroPawn} />
        {[0, 1, 2, 3].map((index) => (
          <mesh
            key={index}
            ref={(element) => {
              heroFlameRefs.current[index] = element;
            }}
            geometry={fx.flameGeom}
            material={fx.flameCore}
            position={[
              Math.cos((index / 4) * Math.PI * 2) * 0.58,
              0.85,
              Math.sin((index / 4) * Math.PI * 2) * 0.58,
            ]}
          />
        ))}
        <sprite ref={spriteRef} position={[0, 0.9, 0]} material={fx.emberSprite} />
      </group>

      <mesh
        ref={fireRingRef}
        geometry={fx.ringGeom}
        material={fx.fireRing}
        position={[0, 0.17, 0]}
        renderOrder={3}
      />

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
              scorchRefs.current[index] = element;
            }}
            geometry={fx.scorchGeom}
            material={fx.scorch}
            position={[target.start[0], target.start[1] + 0.014, target.start[2]]}
            visible={false}
            renderOrder={3}
          />

          <group
            ref={(element) => {
              targetFlameRefs.current[index] = element;
            }}
            position={[target.start[0], target.start[1] + 0.05, target.start[2]]}
            visible={false}
          >
            {[0, 1, 2, 3, 4].map((flame) => {
              const angle = (flame / 5) * Math.PI * 2;
              const radius = 0.34;
              return (
                <mesh
                  key={flame}
                  geometry={fx.flameSmallGeom}
                  material={fx.flame}
                  position={[
                    Math.cos(angle) * radius,
                    0.24 + (flame % 2) * 0.12,
                    Math.sin(angle) * radius,
                  ]}
                  rotation={[0, angle, 0]}
                  renderOrder={4}
                />
              );
            })}
          </group>

          <mesh
            ref={(element) => {
              emberRefs.current[index] = element;
            }}
            geometry={fx.emberGeom}
            material={fx.ember}
            position={[target.start[0], target.start[1] + 0.5, target.start[2]]}
            visible={false}
            renderOrder={4}
          />
        </group>
      ))}
    </group>
  );
}
