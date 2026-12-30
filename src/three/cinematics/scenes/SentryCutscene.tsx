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
import {
  applyPawnTint,
  snapshotPawnColors,
  useCutscenePawn,
  useCutscenePawns,
} from '../cutscenePawn';
import {
  clamp01,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  segment01,
} from '../cutsceneMath';
import { computeCutsceneTiming } from '../cutsceneTiming';
import { CUTSCENE_TOKEN_SCALE } from '../cutsceneTargets';

const HERO_LIFT = 2.6;
const SINK_DEPTH = 1.5;

/**
 * The Sentry · SHADOW OF THE VOID
 *
 * The golden guardian turns into The Void, then swallows the chosen pawn:
 *   1. the target turns completely black;
 *   2. a pool of darkness spreads beneath it;
 *   3. it sinks out of sight into the dark;
 *   4. it rises back out of a pool at its destination;
 *   5. its original colors fade back in.
 */
export function SentryCutscene({
  cutscene,
  castMs,
  reducedMotion,
  assets,
  targets,
  lowTier,
}: HeroCutsceneProps) {
  const palette = FACTIONS.sentry.palette;
  const heroPawn = useCutscenePawn(assets, 'sentry');
  const targetPawns = useCutscenePawns(assets, targets);

  const heroSnapshot = useMemo(() => snapshotPawnColors(heroPawn), [heroPawn]);
  const targetSnapshots = useMemo(
    () => targetPawns.map((instance) => snapshotPawnColors(instance)),
    [targetPawns],
  );

  const fx = useMemo(() => {
    const poolDark = alphaMaterial('#02030a', 0.98);
    const poolRim = additiveMaterial('#7c3aed', 0);
    const poolSwirl = additiveMaterial('#4c1d95', 0);
    const voidShell = additiveMaterial('#7c3aed', 0.34);
    const voidHalo = additiveMaterial('#c4b5fd', 0.6);
    const coreDark = alphaMaterial('#02030a', 0.96);
    const chestA = additiveMaterial('#c4b5fd', 0.9);
    const chestB = additiveMaterial('#ede9fe', 0.9);
    const glowSprite = softSpriteMaterial(assets.glowTexture, '#e9d5ff', 0.3);
    const poolGeometry = flatDiscGeometry(1, 40);
    const rimGeometry = flatRingGeometry(0.9, 1.12, 54);
    const swirlGeometry = flatRingGeometry(0.36, 0.48, 40);
    return {
      poolDark,
      poolRim,
      poolSwirl,
      voidShell,
      voidHalo,
      coreDark,
      chestA,
      chestB,
      glowSprite,
      poolGeometry,
      rimGeometry,
      swirlGeometry,
    };
  }, [assets.glowTexture]);

  useEffect(() => {
    return () => {
      disposeFxAssets(fx as unknown as Record<string, unknown>);
      clearCutsceneLight(`cutscene:${cutscene.id}`);
    };
  }, [cutscene.id, fx]);

  const voidColors = useMemo(
    () => ({
      body: new THREE.Color('#0a0612'),
      armor: new THREE.Color('#2e1065'),
      accent: new THREE.Color('#7c3aed'),
      glow: new THREE.Color('#c4b5fd'),
      cape: new THREE.Color('#05020c'),
      skin: new THREE.Color('#1e1b4b'),
    }),
    [],
  );
  const black = useMemo(() => new THREE.Color('#000000'), []);

  const heroRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const spriteRef = useRef<THREE.Sprite>(null);
  const targetRefs = useRef<Array<THREE.Group | null>>([]);
  const startPoolRefs = useRef<Array<THREE.Group | null>>([]);
  const endPoolRefs = useRef<Array<THREE.Group | null>>([]);
  const startRimRefs = useRef<Array<THREE.Mesh | null>>([]);
  const startSwirlRefs = useRef<Array<THREE.Mesh | null>>([]);
  const endRimRefs = useRef<Array<THREE.Mesh | null>>([]);
  const endSwirlRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(() => {
    const now = performance.now();
    const { cast, impact, restore, attack, motion, phase, elapsed } =
      computeCutsceneTiming(now, cutscene, castMs, reducedMotion);

    // Hero: golden guardian → The Void
    const transformIn = easeInOutCubic(segment01(cast, 0.12, 0.62));
    const restoreOut = easeInOutCubic(clamp01(restore / 0.75));
    const voidAmount =
      phase === 'restore' ? 1 - restoreOut : phase === 'impact' ? 1 : transformIn;

    if (heroRef.current) {
      heroRef.current.position.set(
        0,
        HERO_LIFT + Math.sin(elapsed * 0.0036 * motion) * 0.06,
        0,
      );
      heroRef.current.rotation.y =
        Math.sin(elapsed * 0.0009 * motion) * 0.35 + elapsed * 0.0002 * motion;
      heroRef.current.scale.setScalar(2.4 + voidAmount * 0.3 + attack * 0.16);
    }

    for (const key of ['body', 'armor', 'accent', 'glow', 'cape', 'skin'] as const) {
      const material = heroPawn.materials[key];
      const base = heroSnapshot[key];
      const target = voidColors[key];
      material.color.lerpColors(base.color, target, voidAmount);
      material.emissive.lerpColors(base.emissive, target, voidAmount * 0.85);
      material.emissiveIntensity =
        base.emissiveIntensity + voidAmount * (key === 'glow' ? 1.5 : 0.45);
    }

    if (coreRef.current) {
      coreRef.current.visible = voidAmount > 0.06;
      coreRef.current.scale.setScalar(0.4 + voidAmount * 0.56 + attack * 0.16);
      coreRef.current.rotation.y = elapsed * 0.0018 * motion;
    }
    if (haloRef.current) {
      haloRef.current.visible = voidAmount > 0.25;
      haloRef.current.rotation.y = -elapsed * 0.0013 * motion;
      haloRef.current.scale.setScalar(0.78 + voidAmount * 0.22);
    }
    if (chestRef.current) {
      chestRef.current.visible = voidAmount > 0.6;
      chestRef.current.scale.setScalar(0.85 + Math.sin(elapsed * 0.006 * motion) * 0.1);
    }
    if (spriteRef.current) {
      spriteRef.current.material.opacity =
        (0.3 + voidAmount * 0.22 + attack * 0.3) * (1 - restoreOut * 0.85);
      const s = 2.1 + voidAmount * 0.8 + attack * 1.05;
      spriteRef.current.scale.set(s, s, 1);
    }

    // Target sequencing (impact 0→1)
    const tintIn = easeInOutCubic(segment01(impact, 0.0, 0.18));
    const swallowPool = easeOutCubic(segment01(impact, 0.06, 0.28));
    const sink = easeInCubic(segment01(impact, 0.3, 0.52));
    const emergePool = easeOutCubic(segment01(impact, 0.58, 0.72));
    const emerge = easeOutCubic(segment01(impact, 0.62, 0.84));
    const restoreTint = easeInOutCubic(segment01(impact, 0.64, 0.86));
    const blackAmount = phase === 'restore' ? 0 : Math.max(0, tintIn - restoreTint);
    const fades = phase === 'restore' ? 1 - easeInOutCubic(clamp01(restore / 0.6)) : 1;

    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]!;
      const instance = targetPawns[index];
      const group = targetRefs.current[index];
      if (!instance || !group) continue;

      applyPawnTint(instance, targetSnapshots[index]!, black, blackAmount);

      const hasDestination =
        Math.hypot(target.end[0] - target.start[0], target.start[2] - target.end[2]) >
        0.01;
      // While sinking the pawn stays at its start, then rises at its end.
      const emerging = hasDestination && impact >= 0.6;
      const anchor = emerging ? target.end : target.start;
      let y = anchor[1];
      if (impact < 0.6) {
        y -= sink * SINK_DEPTH;
      } else {
        y += (1 - emerge) * -SINK_DEPTH;
      }
      const hidden =
        phase !== 'restore' && impact >= 0.5 && impact < 0.62 && hasDestination;
      // The board pawn stays hidden until the cutscene ends, so keep the clone
      // visible through the whole restore phase.
      group.visible = !hidden;
      group.position.set(anchor[0], y, anchor[2]);
      group.rotation.y = target.facing;
      const scale = CUTSCENE_TOKEN_SCALE * (1 - sink * 0.16 - (1 - emerge) * 0.16);
      group.scale.setScalar(Math.max(0.2, scale));

      // Start pool
      const startPool = startPoolRefs.current[index];
      if (startPool) startPool.scale.setScalar(0.12 + swallowPool * 1.05);
      const startRim = startRimRefs.current[index];
      if (startRim) startRim.scale.setScalar(0.3 + swallowPool * 1.2);
      const startSwirl = startSwirlRefs.current[index];
      if (startSwirl) {
        startSwirl.rotation.y = elapsed * 0.0036 * motion;
        startSwirl.scale.setScalar(0.3 + swallowPool * 0.9);
      }

      // Destination pool (only when the pawn travels, e.g. returns to base)
      const endPool = endPoolRefs.current[index];
      if (endPool) {
        endPool.visible = hasDestination;
        endPool.scale.setScalar(0.12 + emergePool * 1.05);
      }
      const endRim = endRimRefs.current[index];
      if (endRim) {
        endRim.visible = hasDestination;
        endRim.scale.setScalar(0.3 + emergePool * 1.2);
      }
      const endSwirl = endSwirlRefs.current[index];
      if (endSwirl) {
        endSwirl.visible = hasDestination;
        endSwirl.rotation.y = -elapsed * 0.0036 * motion;
        endSwirl.scale.setScalar(0.3 + emergePool * 0.9);
      }
    }

    fx.poolDark.opacity = (0.78 + Math.sin(elapsed * 0.005 * motion) * 0.05) * fades;
    fx.poolRim.opacity = (0.62 + Math.sin(elapsed * 0.007 * motion) * 0.2) * fades;
    fx.poolSwirl.opacity = (0.42 + attack * 0.32) * fades * (lowTier ? 0.45 : 1);
    fx.voidShell.opacity = 0.2 + voidAmount * 0.24;
    fx.voidHalo.opacity = 0.32 + voidAmount * 0.34;
    fx.coreDark.opacity = 0.55 + voidAmount * 0.42;
    fx.chestA.opacity = 0.55 + voidAmount * 0.4;
    fx.chestB.opacity = 0.55 + voidAmount * 0.4;

    setCutsceneLight(
      `cutscene:${cutscene.id}`,
      phase === 'restore' ? palette.glow : '#7c3aed',
      (24 + attack * 18 + voidAmount * 14) * (1 - restoreOut * 0.75),
      [0, 4.4, 0],
      28,
    );
  });

  return (
    <group>
      {/* Hero: golden guardian ↔ The Void */}
      <group ref={heroRef} position={[0, HERO_LIFT, 0]}>
        <CutscenePawn instance={heroPawn} />
        <group ref={coreRef} position={[0, 0.72, 0]}>
          <mesh>
            <sphereGeometry args={[0.46, 20, 16]} />
            <primitive object={fx.coreDark} attach="material" />
          </mesh>
          <mesh scale={1.22}>
            <sphereGeometry args={[0.46, 18, 14]} />
            <primitive object={fx.voidShell} attach="material" />
          </mesh>
        </group>
        <group ref={haloRef} position={[0, 0.72, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.78, 0.035, 8, 48]} />
            <primitive object={fx.voidHalo} attach="material" />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0.9, 0]}>
            <torusGeometry args={[0.55, 0.025, 8, 40]} />
            <primitive object={fx.voidHalo} attach="material" />
          </mesh>
        </group>
        <group ref={chestRef} position={[0, 0.55, 0.2]} scale={0.85}>
          <mesh rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[0.05, 0.5, 0.05]} />
            <primitive object={fx.chestA} attach="material" />
          </mesh>
          <mesh rotation={[0, 0, -Math.PI / 4]}>
            <boxGeometry args={[0.05, 0.5, 0.05]} />
            <primitive object={fx.chestB} attach="material" />
          </mesh>
        </group>
        <sprite ref={spriteRef} position={[0, 0.9, 0]} material={fx.glowSprite} />
      </group>

      {/* Targets: darkness pools at start and destination */}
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
              startPoolRefs.current[index] = element;
            }}
            position={[target.start[0], target.start[1] + 0.012, target.start[2]]}
          >
            <mesh geometry={fx.poolGeometry} material={fx.poolDark} renderOrder={3} />
            <mesh
              ref={(element) => {
                startRimRefs.current[index] = element;
              }}
              geometry={fx.rimGeometry}
              material={fx.poolRim}
              position={[0, 0.002, 0]}
              renderOrder={4}
            />
            <mesh
              ref={(element) => {
                startSwirlRefs.current[index] = element;
              }}
              geometry={fx.swirlGeometry}
              material={fx.poolSwirl}
              position={[0, 0.004, 0]}
              renderOrder={4}
              visible={!lowTier}
            />
          </group>

          <group
            ref={(element) => {
              endPoolRefs.current[index] = element;
            }}
            position={[target.end[0], target.end[1] + 0.012, target.end[2]]}
            visible={false}
          >
            <mesh geometry={fx.poolGeometry} material={fx.poolDark} renderOrder={3} />
            <mesh
              ref={(element) => {
                endRimRefs.current[index] = element;
              }}
              geometry={fx.rimGeometry}
              material={fx.poolRim}
              position={[0, 0.002, 0]}
              renderOrder={4}
            />
            <mesh
              ref={(element) => {
                endSwirlRefs.current[index] = element;
              }}
              geometry={fx.swirlGeometry}
              material={fx.poolSwirl}
              position={[0, 0.004, 0]}
              renderOrder={4}
              visible={!lowTier}
            />
          </group>
        </group>
      ))}
    </group>
  );
}
