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

const HERO_LIFT = 2.6;

/**
 * Scarlet Witch · TWISTING HEX
 *
 * Chaos magic spirals outward in crimson hex rings. A ring clamps onto the
 * chosen pawn, reality warps around it — the pawn twists 720° while the hex
 * ring spins and flickers — and the chaos collapses back into sparks as the
 * pawn snaps to its final orientation.
 */
export function ScarletCutscene({
  cutscene,
  castMs,
  reducedMotion,
  assets,
  targets,
  lowTier,
}: HeroCutsceneProps) {
  const palette = FACTIONS.scarlet.palette;
  const heroPawn = useCutscenePawn(assets, 'scarlet');
  const targetPawns = useCutscenePawns(assets, targets);

  const fx = useMemo(() => {
    const ringA = additiveMaterial(palette.glow, 0.9);
    const ringB = additiveMaterial(palette.accent, 0.75);
    const rune = additiveMaterial('#ffd0dc', 0.9);
    const hexA = additiveMaterial(palette.glow, 0.85);
    const hexB = additiveMaterial('#ff9ab1', 0.7);
    const orbShell = additiveMaterial(palette.glow, 0.4);
    const orbCore = additiveMaterial('#ffe4ea', 0.75);
    const tether = additiveMaterial(palette.accent, 0.85);
    const glowSprite = softSpriteMaterial(assets.glowTexture, palette.glow, 0.34);
    return {
      ringA,
      ringB,
      rune,
      hexA,
      hexB,
      orbShell,
      orbCore,
      tether,
      glowSprite,
      ringGeom: new THREE.TorusGeometry(0.62, 0.018, 8, 56),
      ringGeomInner: new THREE.TorusGeometry(0.44, 0.014, 8, 48),
      hexGeom: flatRingGeometry(0.5, 0.64, 6),
      hexGeomWide: flatRingGeometry(0.78, 0.86, 6),
      runeGeom: flatRingGeometry(0.26, 0.34, 32),
      orbGeom: new THREE.SphereGeometry(0.34, 18, 14),
      tetherGeom: new THREE.CylinderGeometry(0.022, 0.05, 1, 8, 1, true),
    };
  }, [assets.glowTexture, palette.accent, palette.glow]);

  useEffect(() => {
    return () => {
      disposeFxAssets(fx as unknown as Record<string, unknown>);
      clearCutsceneLight(`cutscene:${cutscene.id}`);
    };
  }, [cutscene.id, fx]);

  const heroRef = useRef<THREE.Group>(null);
  const heroRingARef = useRef<THREE.Mesh>(null);
  const heroRingBRef = useRef<THREE.Mesh>(null);
  const heroRuneRef = useRef<THREE.Mesh>(null);
  const spriteRef = useRef<THREE.Sprite>(null);
  const targetRefs = useRef<Array<THREE.Group | null>>([]);
  const targetHexRefs = useRef<Array<THREE.Group | null>>([]);
  const targetHexInnerRefs = useRef<Array<THREE.Mesh | null>>([]);
  const targetOrbRefs = useRef<Array<THREE.Mesh | null>>([]);
  const tetherRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(() => {
    const now = performance.now();
    const { cast, impact, restore, attack, motion, phase, elapsed } =
      computeCutsceneTiming(now, cutscene, castMs, reducedMotion);

    // Hero rises in a chaos halo
    if (heroRef.current) {
      heroRef.current.position.set(
        0,
        HERO_LIFT +
          easeOutCubic(clamp01(cast * 1.8)) * 0.35 +
          Math.sin(elapsed * 0.004 * motion) * 0.07,
        0,
      );
      heroRef.current.rotation.y = elapsed * 0.0009 * motion;
      heroRef.current.scale.setScalar(2.4 + attack * 0.2);
    }
    if (heroRingARef.current) {
      heroRingARef.current.position.y = HERO_LIFT + 1.5;
      heroRingARef.current.rotation.y = elapsed * 0.0026 * motion;
      heroRingARef.current.rotation.z = 0.35;
      heroRingARef.current.scale.setScalar(0.9 + attack * 0.22);
    }
    if (heroRingBRef.current) {
      heroRingBRef.current.position.y = HERO_LIFT + 1.15;
      heroRingBRef.current.rotation.y = -elapsed * 0.0034 * motion;
      heroRingBRef.current.rotation.x = 0.6;
      heroRingBRef.current.scale.setScalar(0.72 + attack * 0.26);
    }
    if (heroRuneRef.current) {
      heroRuneRef.current.position.y = HERO_LIFT + 1.3;
      heroRuneRef.current.rotation.y = elapsed * 0.004 * motion;
      heroRuneRef.current.scale.setScalar(1.1 + attack * 0.3);
    }
    if (spriteRef.current) {
      spriteRef.current.material.opacity = (0.26 + attack * 0.34) * (1 - restore * 0.8);
      const s = 2.2 + attack * 1.25;
      spriteRef.current.scale.set(s, s, 1);
    }

    // Target hex: locks on, spins the pawn, then fizzles
    const lockOn = easeOutCubic(segment01(phase === 'cast' ? cast : 1, 0.45, 0.9));
    const spinT =
      phase === 'restore'
        ? 1 - easeInOutCubic(clamp01(restore / 0.7))
        : easeInOutCubic(segment01(impact, 0.05, 0.6));
    const burstT = phase === 'restore' ? 0 : easeOutCubic(segment01(impact, 0.55, 0.85));
    const hexFade = phase === 'restore' ? 1 - easeInOutCubic(restore / 0.55) : 1;

    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]!;
      const group = targetRefs.current[index];
      if (group) {
        const anchor = spinT > 0.98 && impact > 0.6 ? target.end : target.start;
        const lift = Math.sin(Math.PI * clamp01(spinT)) * 0.35;
        group.position.set(
          anchor[0],
          anchor[1] + lift + Math.sin(elapsed * 0.006 * motion + index) * 0.03,
          anchor[2],
        );
        group.rotation.set(0, target.facing + spinT * Math.PI * 4, 0);
        const pulse = 1 + Math.sin(elapsed * 0.008 * motion) * 0.04;
        group.scale.setScalar(CUTSCENE_TOKEN_SCALE * pulse);
      }
      const hexGroup = targetHexRefs.current[index];
      if (hexGroup) {
        hexGroup.position.set(target.start[0], target.start[1] + 0.02, target.start[2]);
        hexGroup.rotation.y = elapsed * 0.0032 * motion;
        hexGroup.scale.setScalar(0.35 + lockOn * 0.8 + attack * 0.14);
      }
      const hexInner = targetHexInnerRefs.current[index];
      if (hexInner) {
        hexInner.rotation.y = -elapsed * 0.005 * motion;
        hexInner.scale.setScalar(0.6 + burstT * 0.9);
      }
      const orb = targetOrbRefs.current[index];
      if (orb) {
        orb.visible = phase !== 'restore' && spinT > 0.05;
        orb.position.set(
          target.start[0],
          target.start[1] + 0.62 + Math.sin(elapsed * 0.006 * motion) * 0.08,
          target.start[2],
        );
        orb.scale.setScalar(0.5 + spinT * 0.7 + attack * 0.2);
        orb.rotation.y = elapsed * 0.004 * motion;
      }
      const tether = tetherRefs.current[index];
      if (tether) {
        const visible = phase !== 'restore' && lockOn > 0.02 && !lowTier;
        tether.visible = visible;
        if (visible) {
          const from = new THREE.Vector3(0, HERO_LIFT + 1.3, 0);
          const to = new THREE.Vector3(
            target.start[0],
            target.start[1] + 0.62,
            target.start[2],
          );
          const mid = from.clone().add(to).multiplyScalar(0.5);
          const length = from.distanceTo(to);
          tether.position.copy(mid);
          tether.scale.set(1, length, 1);
          tether.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            to.sub(from).normalize(),
          );
        }
      }
    }

    fx.ringA.opacity = 0.55 + Math.sin(elapsed * 0.005 * motion) * 0.18;
    fx.ringB.opacity = 0.42 + Math.sin(elapsed * 0.004 * motion + 1.2) * 0.14;
    fx.rune.opacity = 0.6 + Math.sin(elapsed * 0.007 * motion) * 0.18;
    fx.hexA.opacity = lockOn * 0.7 * hexFade;
    fx.hexB.opacity = lockOn * (0.35 + burstT * 0.5) * hexFade;
    fx.orbShell.opacity = spinT * 0.38 * hexFade;
    fx.orbCore.opacity = spinT * (0.5 + attack * 0.3) * hexFade;
    fx.tether.opacity = lockOn * attack * 0.65 * hexFade;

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
        <sprite ref={spriteRef} position={[0, 0.85, 0]} material={fx.glowSprite} />
      </group>
      <mesh
        ref={heroRingARef}
        geometry={fx.ringGeom}
        material={fx.ringA}
        position={[0, HERO_LIFT + 1.5, 0]}
      />
      <mesh
        ref={heroRingBRef}
        geometry={fx.ringGeomInner}
        material={fx.ringB}
        position={[0, HERO_LIFT + 1.15, 0]}
      />
      <mesh
        ref={heroRuneRef}
        geometry={fx.runeGeom}
        material={fx.rune}
        position={[0, HERO_LIFT + 1.3, 0]}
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
          <group
            ref={(element) => {
              targetHexRefs.current[index] = element;
            }}
            position={[target.start[0], target.start[1] + 0.02, target.start[2]]}
          >
            <mesh
              geometry={fx.hexGeom}
              material={fx.hexA}
              renderOrder={4}
              rotation={[0, Math.PI / 6, 0]}
            />
            <mesh
              geometry={fx.hexGeomWide}
              material={fx.hexB}
              renderOrder={4}
              rotation={[0, 0, 0]}
            />
          </group>
          <mesh
            ref={(element) => {
              targetHexInnerRefs.current[index] = element;
            }}
            geometry={fx.hexGeom}
            material={fx.hexB}
            position={[target.start[0], target.start[1] + 0.025, target.start[2]]}
            renderOrder={4}
          />
          <mesh
            ref={(element) => {
              targetOrbRefs.current[index] = element;
            }}
            geometry={fx.orbGeom}
            material={fx.orbCore}
            position={[target.start[0], target.start[1] + 0.62, target.start[2]]}
            visible={false}
            renderOrder={4}
          />
          <mesh
            ref={(element) => {
              tetherRefs.current[index] = element;
            }}
            geometry={fx.tetherGeom}
            material={fx.tether}
            position={[0, HERO_LIFT + 1.3, 0]}
            visible={false}
            renderOrder={4}
          />
        </group>
      ))}
    </group>
  );
}
