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
  setCutsceneLight,
  softSpriteMaterial,
} from '../cutsceneFx';
import { CutscenePawn } from '../CutscenePawnModel';
import { useCutscenePawn, useCutscenePawns } from '../cutscenePawn';
import { clamp01, easeInOutCubic, easeOutCubic, segment01 } from '../cutsceneMath';
import { computeCutsceneTiming } from '../cutsceneTiming';
import { CUTSCENE_TOKEN_SCALE } from '../cutsceneTargets';

const HERO_LIFT = 2.7;

/**
 * Doctor Strange · MIRROR DIMENSION
 *
 * The Sorcerer Supreme opens a mandala gate behind him, then tears open two
 * mirrored portals on the board — one around his own pawn and one around the
 * rival's. The two pawns slide through the mirror plane, vanish, and emerge
 * from each other's portal, swapping places as the gate closes.
 */
export function StrangeCutscene({
  cutscene,
  castMs,
  reducedMotion,
  assets,
  targets,
  lowTier,
}: HeroCutsceneProps) {
  const palette = FACTIONS.strange.palette;
  const heroPawn = useCutscenePawn(assets, 'strange');
  const targetPawns = useCutscenePawns(assets, targets);

  const fx = useMemo(() => {
    const mandala = additiveMaterial(palette.accent, 0.75);
    const mandalaInner = additiveMaterial(palette.glow, 0.65);
    const portal = additiveMaterial('#c9b8ff', 0.85);
    const portalDark = alphaMaterial('#07031a', 0.92);
    const portalEdge = additiveMaterial('#ffffff', 0.8);
    const orb = additiveMaterial('#e8ddff', 0.8);
    const glowSprite = softSpriteMaterial(assets.glowTexture, palette.glow, 0.32);
    return {
      mandala,
      mandalaInner,
      portal,
      portalDark,
      portalEdge,
      orb,
      glowSprite,
      mandalaGeom: new THREE.TorusGeometry(0.72, 0.022, 10, 56),
      mandalaGeom2: new THREE.TorusGeometry(0.5, 0.016, 8, 44),
      portalGeom: new THREE.RingGeometry(0.34, 0.44, 44),
      portalDiscGeom: new THREE.CircleGeometry(0.34, 40),
      orbGeom: new THREE.OctahedronGeometry(0.1, 0),
    };
  }, [assets.glowTexture, palette.accent, palette.glow]);

  useEffect(() => {
    return () => {
      disposeFxAssets(fx as unknown as Record<string, unknown>);
      clearCutsceneLight(`cutscene:${cutscene.id}`);
    };
  }, [cutscene.id, fx]);

  const heroRef = useRef<THREE.Group>(null);
  const gateRef = useRef<THREE.Group>(null);
  const gateARef = useRef<THREE.Mesh>(null);
  const gateBRef = useRef<THREE.Mesh>(null);
  const gateCRef = useRef<THREE.Mesh>(null);
  const spriteRef = useRef<THREE.Sprite>(null);
  const targetRefs = useRef<Array<THREE.Group | null>>([]);
  const portalRefs = useRef<Array<THREE.Group | null>>([]);
  const portalDirs = useMemo(() => {
    // [own, enemy]: own pawn starts at target[0] and ends at target[1], so it
    // travels from target[0].end → target[0].end after swap. Using `end` keeps
    // the two pawns passing through the same midpoint without overlapping.
    return targets.map((target) => target);
  }, [targets]);
  const ownTarget = portalDirs[0];
  const enemyTarget = portalDirs[1];

  useFrame(() => {
    const now = performance.now();
    const { cast, impact, restore, attack, motion, phase, elapsed } =
      computeCutsceneTiming(now, cutscene, castMs, reducedMotion);

    // Hero + mandala gate
    if (heroRef.current) {
      heroRef.current.position.set(
        0,
        HERO_LIFT + Math.sin(elapsed * 0.0034 * motion) * 0.06,
        0,
      );
      heroRef.current.rotation.y = elapsed * 0.0007 * motion;
      heroRef.current.scale.setScalar(2.42 + attack * 0.18);
    }
    const gateOpen =
      phase === 'restore'
        ? 1 - easeOutCubic(clamp01(restore / 0.8))
        : easeOutCubic(segment01(phase === 'cast' ? cast : 1, 0.15, 0.85));
    if (gateRef.current) {
      gateRef.current.position.set(0, HERO_LIFT + 1.55, 0);
      gateRef.current.rotation.z = elapsed * 0.0005 * motion;
      gateRef.current.scale.setScalar(0.25 + gateOpen * 1.15);
    }
    if (gateARef.current) gateARef.current.rotation.z = elapsed * 0.0022 * motion;
    if (gateBRef.current) gateBRef.current.rotation.z = -elapsed * 0.003 * motion;
    if (gateCRef.current) gateCRef.current.rotation.z = elapsed * 0.0016 * motion;
    fx.mandala.opacity = gateOpen * (0.45 + attack * 0.35);
    fx.mandalaInner.opacity = gateOpen * (0.35 + attack * 0.3);

    if (spriteRef.current) {
      spriteRef.current.material.opacity = (0.22 + attack * 0.3) * (1 - restore * 0.85);
      const s = 2.0 + attack * 1.1;
      spriteRef.current.scale.set(s, s, 1);
    }

    // Two portals open on the board; the pawns swap through the mirror.
    const portalOpen = easeOutCubic(segment01(impact, 0.0, 0.2));
    const portalClose =
      phase === 'restore' ? 1 - easeOutCubic(clamp01(restore / 0.7)) : 1;
    const swapT = easeInOutCubic(segment01(impact, 0.22, 0.72));
    const fadeOut = phase === 'restore' ? easeInOutCubic(clamp01(restore / 0.8)) : 1;
    const focusPairs: Array<{
      target: HeroCutsceneProps['targets'][number] | undefined;
      anchor: [number, number, number];
    }> = [
      { target: ownTarget, anchor: ownTarget ? ownTarget.start : [0, 0.065, 0] },
      { target: enemyTarget, anchor: enemyTarget ? enemyTarget.start : [0, 0.065, 0] },
    ];

    for (let index = 0; index < focusPairs.length; index += 1) {
      const pair = focusPairs[index]!;
      const portalGroup = portalRefs.current[index];
      if (portalGroup) {
        portalGroup.position.set(pair.anchor[0], pair.anchor[1] + 0.02, pair.anchor[2]);
        portalGroup.rotation.y = elapsed * 0.0015 * motion + index * 0.8;
        portalGroup.scale.setScalar(0.25 + portalOpen * 1.1);
        portalGroup.visible = portalOpen > 0.01;
      }
    }
    fx.portal.opacity = portalOpen * 0.8 * portalClose * fadeOut;
    fx.portalDark.opacity = portalOpen * 0.85 * portalClose * fadeOut;
    fx.portalEdge.opacity = portalOpen * 0.8 * portalClose * fadeOut;

    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]!;
      const group = targetRefs.current[index];
      if (!group) continue;
      // Pawn i travels from its start anchor to its resolved (swapped) end.
      const from = target.start;
      const to = target.end;
      // Cross through the midpoint slightly above the board, with a gentle
      // mid-swap squash so the pawns read as passing through the mirror — but
      // never so small that they look like they vanished.
      const x = from[0] + (to[0] - from[0]) * swapT;
      const z = from[2] + (to[2] - from[2]) * swapT;
      const arc = Math.sin(Math.PI * swapT) * 0.85;
      const squeeze = 1 - Math.sin(Math.PI * swapT) * 0.28;
      group.position.set(
        x,
        from[1] + arc + Math.sin(elapsed * 0.006 * motion + index) * 0.02,
        z,
      );
      group.rotation.set(0, target.facing + swapT * Math.PI * 2, 0);
      group.scale.setScalar(CUTSCENE_TOKEN_SCALE * squeeze);
      // The board pawns stay hidden until the cutscene ends, so the clone must
      // remain visible at its destination through all phases.
      group.visible = true;
    }

    // Mirror glint orbs orbiting the gate
    void lowTier;
    setCutsceneLight(
      `cutscene:${cutscene.id}`,
      palette.glow,
      (20 + attack * 20) * (1 - restore * 0.8),
      [0, 4.3, 0],
      26,
    );
  });

  return (
    <group>
      <group ref={heroRef} position={[0, HERO_LIFT, 0]}>
        <CutscenePawn instance={heroPawn} />
        <sprite ref={spriteRef} position={[0, 0.85, 0]} material={fx.glowSprite} />
      </group>

      {/* Mandala gate behind the Sorcerer Supreme */}
      <group ref={gateRef} position={[0, HERO_LIFT + 1.55, 0]}>
        <mesh ref={gateARef} geometry={fx.mandalaGeom} material={fx.mandala} />
        <mesh
          ref={gateBRef}
          geometry={fx.mandalaGeom}
          material={fx.mandalaInner}
          rotation={[0, 0, Math.PI / 3]}
          scale={0.78}
        />
        <mesh
          ref={gateCRef}
          geometry={fx.mandalaGeom2}
          material={fx.mandala}
          rotation={[0, 0, Math.PI / 6]}
        />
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
              portalRefs.current[index] = element;
            }}
            position={[target.start[0], target.start[1] + 0.02, target.start[2]]}
            visible={false}
          >
            <mesh geometry={fx.portalDiscGeom} material={fx.portalDark} renderOrder={3} />
            <mesh
              geometry={fx.portalGeom}
              material={fx.portal}
              position={[0, 0.002, 0]}
              renderOrder={4}
            />
            <mesh
              geometry={fx.mandalaGeom2}
              material={fx.portalEdge}
              position={[0, 0.004, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              renderOrder={4}
              scale={0.9}
            />
          </group>
          <mesh
            geometry={fx.orbGeom}
            material={fx.orb}
            position={[target.start[0], target.start[1] + 0.9, target.start[2]]}
            visible={false}
          />
        </group>
      ))}
    </group>
  );
}
