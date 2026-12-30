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
import { clamp01, easeInOutCubic, easeOutCubic, segment01 } from '../cutsceneMath';
import { computeCutsceneTiming } from '../cutsceneTiming';
import { CUTSCENE_TOKEN_SCALE } from '../cutsceneTargets';

const HERO_LIFT = 2.85;

/**
 * Doctor Doom · KNEEL BEFORE DOOM!
 *
 * Doom rises on a throne of emerald light and slams his will down on the
 * chosen player: a pressure wave sweeps the board, a doom sigil burns beneath
 * the target player, and every pawn of that player is forced to its knees
 * (squashed and bowed) while green lightning crackles over them.
 */
export function DoomCutscene({
  cutscene,
  castMs,
  reducedMotion,
  assets,
  targets,
  lowTier,
}: HeroCutsceneProps) {
  const palette = FACTIONS.doom.palette;
  const heroPawn = useCutscenePawn(assets, 'doom');
  const targetPawns = useCutscenePawns(assets, targets);

  const fx = useMemo(() => {
    const wave = additiveMaterial(palette.glow, 0.8);
    const ringA = additiveMaterial(palette.accent, 0.9);
    const ringB = additiveMaterial(palette.primary, 0.75);
    const seal = additiveMaterial('#b6ffd0', 0.8);
    const sealOuter = additiveMaterial(palette.glow, 0.65);
    const bolt = additiveMaterial('#d9ffe6', 0.95);
    const spike = additiveMaterial('#c7ffd9', 0.95);
    void spike;
    const crown = additiveMaterial('#c7ffd9', 0.95);
    const glowSprite = softSpriteMaterial(assets.glowTexture, palette.glow, 0.3);
    const ringGeometry = flatRingGeometry(0.66, 0.86, 64);
    const waveGeometry = flatRingGeometry(0.86, 1, 72);
    const sealGeometry = flatRingGeometry(0.34, 0.44, 40);
    const sealOuterGeometry = flatRingGeometry(0.56, 0.6, 48);
    const crownGeometry = new THREE.TorusGeometry(0.32, 0.032, 8, 32);
    // Three orbiting gems around the raised gauntlet.
    const spikeGeometry = new THREE.ConeGeometry(0.07, 0.34, 6);
    return {
      wave,
      ringA,
      ringB,
      seal,
      sealOuter: sealOuter,
      bolt,
      crown,
      glowSprite,
      ringGeometry,
      waveGeometry,
      sealGeometry,
      sealOuterGeometry,
      crownGeometry,
      spikeGeometry,
    };
  }, [assets.glowTexture, palette.accent, palette.glow, palette.primary]);

  useEffect(() => {
    return () => {
      disposeFxAssets(fx as unknown as Record<string, unknown>);
      clearCutsceneLight(`cutscene:${cutscene.id}`);
    };
  }, [cutscene.id, fx]);

  const heroRef = useRef<THREE.Group>(null);
  const crownRef = useRef<THREE.Mesh>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const waveRef = useRef<THREE.Mesh>(null);
  const sealRef = useRef<THREE.Group>(null);
  const spriteRef = useRef<THREE.Sprite>(null);
  const spikeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const targetRefs = useRef<Array<THREE.Group | null>>([]);
  const boltRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(() => {
    const now = performance.now();
    const { cast, impact, restore, attack, motion, phase, elapsed } =
      computeCutsceneTiming(now, cutscene, castMs, reducedMotion);

    const rise = easeOutCubic(clamp01(cast * 2.2));
    if (heroRef.current) {
      heroRef.current.position.set(
        0,
        HERO_LIFT + rise * 0.5 + Math.sin(elapsed * 0.003 * motion) * 0.07,
        0,
      );
      heroRef.current.rotation.y =
        Math.sin(elapsed * 0.0012 * motion) * 0.4 + elapsed * 0.0002 * motion;
      heroRef.current.scale.setScalar(2.45 + attack * 0.2);
    }
    if (crownRef.current) {
      crownRef.current.position.set(0, 1.3, 0);
      crownRef.current.rotation.x = Math.PI / 2;
      crownRef.current.rotation.z = elapsed * 0.0024 * motion;
      crownRef.current.scale.setScalar(1 + attack * 0.22);
    }
    for (let index = 0; index < 3; index += 1) {
      const spike = spikeRefs.current[index];
      if (!spike) continue;
      const angle = elapsed * 0.0018 * motion + (index / 3) * Math.PI * 2;
      spike.position.set(
        Math.cos(angle) * 0.62,
        0.55 + index * 0.22,
        Math.sin(angle) * 0.62,
      );
      spike.rotation.z = Math.PI;
      spike.rotation.y = angle;
    }

    if (ringARef.current) {
      ringARef.current.position.y = HERO_LIFT + 1.6;
      ringARef.current.rotation.y = elapsed * 0.0014 * motion;
      ringARef.current.scale.setScalar(0.9 + attack * 0.16);
    }
    if (ringBRef.current) {
      ringBRef.current.position.y = HERO_LIFT + 1.12;
      ringBRef.current.rotation.y = -elapsed * 0.0019 * motion;
      ringBRef.current.rotation.z = 0.45;
      ringBRef.current.scale.setScalar(0.75 + attack * 0.18);
    }

    const waveProgress = phase === 'restore' ? 0.35 : clamp01(cast * 1.05);
    if (waveRef.current) {
      waveRef.current.position.y = 0.18;
      waveRef.current.scale.setScalar(1.1 + easeOutCubic(waveProgress) * 6.4);
    }
    fx.wave.opacity = Math.sin(Math.PI * clamp01(waveProgress * 1.02)) * 0.68;

    if (sealRef.current) {
      const sealGrow = easeOutCubic(segment01(phase === 'cast' ? cast : 1, 0.4, 1));
      sealRef.current.position.set(0, 0.16, 0);
      sealRef.current.rotation.y = elapsed * 0.0016 * motion;
      sealRef.current.scale.setScalar(0.2 + sealGrow * 1.05 + attack * 0.25);
    }

    const crush =
      phase === 'restore'
        ? 1 - easeInOutCubic(clamp01(restore / 0.7))
        : easeInOutCubic(segment01(impact, 0.05, 0.4));
    const kneel = Math.max(0, phase === 'cast' ? 0 : crush);
    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]!;
      const group = targetRefs.current[index];
      if (group) {
        const squash = 1 - kneel * 0.4;
        const widen = 1 + kneel * 0.16;
        group.position.set(target.start[0], target.start[1], target.start[2]);
        group.rotation.set(kneel * 0.22, target.facing, 0);
        group.scale.set(
          CUTSCENE_TOKEN_SCALE * widen,
          CUTSCENE_TOKEN_SCALE * squash,
          CUTSCENE_TOKEN_SCALE * widen,
        );
      }
      const bolt = boltRefs.current[index];
      if (bolt) {
        bolt.visible = phase !== 'cast' && phase !== 'restore' && !lowTier && kneel > 0.1;
        if (bolt.visible) {
          const flicker = 0.8 + Math.abs(Math.sin(elapsed * 0.014 + index * 1.7)) * 0.45;
          bolt.position.set(target.start[0], 0.95, target.start[2]);
          bolt.scale.set(flicker, flicker * 1.4, flicker);
          bolt.rotation.y = elapsed * 0.002 + index;
        }
      }
    }

    fx.ringA.opacity = 0.55 + Math.sin(elapsed * 0.004 * motion) * 0.16;
    fx.ringB.opacity = 0.4 + Math.sin(elapsed * 0.005 * motion + 1) * 0.12;
    fx.seal.opacity =
      phase === 'cast'
        ? 0.25
        : phase === 'restore'
          ? 0.8 * (1 - restore)
          : 0.55 + attack * 0.35;
    fx.sealOuter.opacity = fx.seal.opacity * 0.7;
    fx.crown.opacity = 0.7 + Math.sin(elapsed * 0.006 * motion) * 0.2;
    fx.bolt.opacity = phase === 'restore' ? 0.7 * (1 - restore) : 0.7 + attack * 0.3;

    if (spriteRef.current) {
      spriteRef.current.material.opacity = (0.24 + attack * 0.34) * (1 - restore * 0.8);
      const s = 2.2 + attack * 1.1;
      spriteRef.current.scale.set(s, s, 1);
    }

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
        <mesh
          ref={crownRef}
          geometry={fx.crownGeometry}
          material={fx.crown}
          position={[0, 1.3, 0]}
        />
        {[0, 1, 2].map((index) => (
          <mesh
            key={index}
            ref={(element) => {
              spikeRefs.current[index] = element;
            }}
            geometry={fx.spikeGeometry}
            material={fx.crown}
            position={[
              Math.cos((index / 3) * Math.PI * 2) * 0.62,
              0.55 + index * 0.22,
              Math.sin((index / 3) * Math.PI * 2) * 0.62,
            ]}
            rotation={[0, 0, Math.PI]}
          />
        ))}
        <sprite ref={spriteRef} position={[0, 0.8, 0]} material={fx.glowSprite} />
      </group>

      <mesh
        ref={ringARef}
        geometry={fx.ringGeometry}
        material={fx.ringA}
        position={[0, HERO_LIFT + 1.6, 0]}
        renderOrder={3}
      />
      <mesh
        ref={ringBRef}
        geometry={fx.ringGeometry}
        material={fx.ringB}
        position={[0, HERO_LIFT + 1.12, 0]}
        renderOrder={3}
      />
      <mesh
        ref={waveRef}
        geometry={fx.waveGeometry}
        material={fx.wave}
        position={[0, 0.18, 0]}
        renderOrder={3}
      />

      {/* Doom's seal under the board centre */}
      <group ref={sealRef} position={[0, 0.16, 0]}>
        <mesh geometry={fx.sealGeometry} material={fx.seal} renderOrder={3} />
        <mesh
          geometry={fx.sealOuterGeometry}
          material={fx.sealOuter}
          position={[0, 0.001, 0]}
          renderOrder={3}
        />
        <mesh rotation={[0, Math.PI / 4, 0]} material={fx.sealOuter} renderOrder={3}>
          <boxGeometry args={[0.86, 0.01, 0.05]} />
        </mesh>
        <mesh rotation={[0, -Math.PI / 4, 0]} material={fx.sealOuter} renderOrder={3}>
          <boxGeometry args={[0.86, 0.01, 0.05]} />
        </mesh>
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
          <mesh
            ref={(element) => {
              boltRefs.current[index] = element;
            }}
            position={[target.start[0], 0.95, target.start[2]]}
            visible={false}
            renderOrder={4}
          >
            <octahedronGeometry args={[0.2, 0]} />
            <primitive object={fx.bolt} attach="material" />
          </mesh>
        </group>
      ))}
    </group>
  );
}
