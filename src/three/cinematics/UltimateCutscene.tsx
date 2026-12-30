import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FACTIONS } from '../../config/factions';
import { TIMINGS } from '../../config/constants';
import { getProgressWorld, getSeatBaseCenterWorld } from '../../game/board/geometry';
import { findToken } from '../../game/engine/moves';
import { getUltimateDuration } from '../../game/skills/config';
import type { GameState } from '../../game/engine/types';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore, type CutsceneState } from '../../stores/gameStore';
import { SelectionAura } from '../effects/SelectionAura';
import { effectLightRegistry } from '../effects/effectLightRegistry';
import { TokenFigure } from '../tokens/TokenFigure';
import { createTokenAssets, type TokenAssets } from '../tokens/tokenAssets';

interface CutsceneSceneProps {
  cutscene: CutsceneState;
  displayedState: GameState | null;
}

interface TargetPoint {
  x: number;
  z: number;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Token assets for the cutscene are cached for the session instead of being
 * rebuilt and disposed per ultimate: the cutscene's hero figure shares the
 * token asset materials, so keeping one instance avoids recompiling its
 * shaders and re-uploading geometry on every cinematic.
 */
let cutsceneTokenAssets: TokenAssets | null = null;
function getCutsceneTokenAssets(): TokenAssets {
  if (!cutsceneTokenAssets) cutsceneTokenAssets = createTokenAssets();
  return cutsceneTokenAssets;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function additiveMaterial(
  color: string,
  opacity: number,
  side: THREE.Side = THREE.DoubleSide,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side,
    toneMapped: false,
    fog: false,
  });
}

function UltimateCutsceneScene({ cutscene, displayedState }: CutsceneSceneProps) {
  const reducedMotion = useReducedMotion();
  const assets = useMemo(() => getCutsceneTokenAssets(), []);

  const faction = FACTIONS[cutscene.factionId];
  const palette = faction.palette;
  const isSentry = cutscene.factionId === 'sentry';
  const isThor = cutscene.factionId === 'thor';
  const isScarlet = cutscene.factionId === 'scarlet';
  const isDoom = cutscene.factionId === 'doom';
  const isStrange = cutscene.factionId === 'strange';
  const isPanther = cutscene.factionId === 'blackpanther';
  const isGhost = cutscene.factionId === 'ghostrider';
  const isStorm = cutscene.factionId === 'storm';
  const hasMotifRings =
    isDoom || isScarlet || isThor || isStrange || isPanther || isGhost || isStorm;

  const fx = useMemo(() => {
    const wave = additiveMaterial(palette.glow, 0.8);
    const ringA = additiveMaterial(palette.accent, 0.85);
    const ringB = additiveMaterial(palette.primary, 0.65);
    const beamDark = additiveMaterial('#7c3aed', 0.75);
    const beamLight = additiveMaterial('#d8f8ff', 0.9);
    const orbDark = new THREE.MeshBasicMaterial({
      color: '#0c0618',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    const orbShell = additiveMaterial('#7c3aed', 0.42);
    const targetRing = additiveMaterial(
      isSentry ? '#a855f7' : isScarlet ? '#ff2d55' : palette.accent,
      0.85,
    );
    const hammer = new THREE.MeshStandardMaterial({
      color: '#dbeafe',
      metalness: 0.85,
      roughness: 0.2,
      emissive: '#5fe0ff',
      emissiveIntensity: 0.9,
    });
    const mandala = additiveMaterial(palette.accent, 0.8);
    const flame = additiveMaterial('#ff7a1a', 0.85);
    const claw = additiveMaterial(palette.accent, 0.95);
    const bolt = additiveMaterial('#e4fbff', 0.9);
    return {
      wave,
      ringA,
      ringB,
      beamDark,
      beamLight,
      orbDark,
      orbShell,
      targetRing,
      hammer,
      mandala,
      flame,
      claw,
      bolt,
    };
  }, [isScarlet, isSentry, palette.accent, palette.glow, palette.primary]);

  useEffect(
    () => () => {
      fx.wave.dispose();
      fx.ringA.dispose();
      fx.ringB.dispose();
      fx.beamDark.dispose();
      fx.beamLight.dispose();
      fx.orbDark.dispose();
      fx.orbShell.dispose();
      fx.targetRing.dispose();
      fx.hammer.dispose();
      fx.mandala.dispose();
      fx.flame.dispose();
      fx.claw.dispose();
      fx.bolt.dispose();
    },
    [fx],
  );

  const sentryBaseColors = useMemo(() => {
    const m = assets.factions.sentry;
    return {
      body: m.body.color.clone(),
      armor: m.armor.color.clone(),
      accent: m.accent.color.clone(),
      glow: m.glow.color.clone(),
      cape: m.cape.color.clone(),
      skin: m.skin.color.clone(),
    };
  }, [assets]);
  const sentryVoidColors = useMemo(
    () => ({
      body: new THREE.Color('#170d2b'),
      armor: new THREE.Color('#2e1065'),
      accent: new THREE.Color('#7c3aed'),
      glow: new THREE.Color('#c4b5fd'),
      cape: new THREE.Color('#05020c'),
      skin: new THREE.Color('#1e1b4b'),
    }),
    [],
  );

  const targetPoints = useMemo<TargetPoint[]>(() => {
    if (!displayedState) return [];
    const points: TargetPoint[] = [];
    for (const tokenId of cutscene.targetTokenIds ?? []) {
      const token = findToken(displayedState, tokenId);
      if (!token) continue;
      const world = getProgressWorld(token.seat, token.progress, token.index);
      points.push({ x: world.x, z: world.z });
    }
    for (const seat of cutscene.targetSeats ?? []) {
      const [x, z] = getSeatBaseCenterWorld(seat);
      points.push({ x, z });
    }
    return points;
  }, [cutscene.targetSeats, cutscene.targetTokenIds, displayedState]);

  const heroRef = useRef<THREE.Group>(null);
  const auraRef = useRef<THREE.Group>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const waveRef = useRef<THREE.Mesh>(null);
  const voidCoreRef = useRef<THREE.Group>(null);
  const hammerRef = useRef<THREE.Group>(null);
  const motifRef = useRef<THREE.Group>(null);
  const beamRefs = useRef<Array<THREE.Mesh | null>>([]);
  const targetOrbRefs = useRef<Array<THREE.Mesh | null>>([]);
  const targetRingRefs = useRef<Array<THREE.Mesh | null>>([]);

  const castMs = getUltimateDuration(cutscene.factionId);
  const lightId = `cutscene:${cutscene.id}`;
  const lightColor = isSentry ? '#a855f7' : palette.glow;

  // Drive the single shared effect light so mounting the cutscene never
  // changes the scene light count (which would recompile all standard shaders).
  useEffect(() => {
    effectLightRegistry.set(lightId, {
      intensity: 24,
      color: lightColor,
      position: [0, 4.2, 0],
      distance: 26,
    });
    return () => effectLightRegistry.clear(lightId);
  }, [lightId, lightColor]);

  // Scratch vectors reused each frame (avoids per-frame garbage in beam updates).
  const beamScratchRef = useRef({
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    dir: new THREE.Vector3(),
  });

  useFrame(() => {
    const now = performance.now();
    const motion = reducedMotion ? 0.35 : 1;
    const elapsed = Math.max(0, now - cutscene.startedAt);
    const castProgress = cutscene.phase === 'cast' ? clamp01(elapsed / castMs) : 1;
    const restoreProgress =
      cutscene.phase === 'restore'
        ? clamp01((now - cutscene.phaseStartedAt) / TIMINGS.ultimateEnd)
        : 0;
    const attackImpulse = Math.sin(castProgress * Math.PI * 4) * 0.5 + 0.5;
    const attackStrength =
      cutscene.phase === 'restore'
        ? 0
        : cutscene.phase === 'impact'
          ? 1
          : clamp01((castProgress - 0.5) / 0.26);

    const hero = heroRef.current;
    if (hero) {
      const baseLift = isDoom
        ? 2.85
        : isScarlet
          ? 2.6
          : isThor
            ? 2.75
            : isStrange
              ? 2.7
              : isPanther
                ? 2.6
                : isGhost
                  ? 2.65
                  : isStorm
                    ? 2.9
                    : 2.55;
      const lift =
        baseLift +
        Math.sin(elapsed * 0.0016 * motion) * 0.1 +
        easeOutCubic(clamp01(castProgress * 2.5)) * 0.25;
      hero.position.set(0, lift, 0);
      const sentryScale = isSentry ? 2.45 + 0.35 * attackImpulse : 2.55;
      hero.scale.setScalar(sentryScale);
      hero.rotation.y =
        Math.sin(elapsed * 0.0011 * motion) * 0.5 + elapsed * 0.00018 * motion;
    }
    if (auraRef.current) {
      auraRef.current.position.y = (hero?.position.y ?? 2.6) + 0.02;
      auraRef.current.rotation.y = elapsed * 0.00022 * motion;
      auraRef.current.visible = !isSentry;
    }

    effectLightRegistry.set(lightId, {
      intensity:
        22 +
        attackImpulse * 18 +
        (cutscene.phase === 'restore' ? -10 * restoreProgress : 0),
      color: lightColor,
      position: [0, 4.2, 0],
      distance: 26,
    });

    if (isSentry) {
      const voidAmount =
        cutscene.phase === 'restore'
          ? 1 - easeInOutCubic(restoreProgress)
          : easeInOutCubic(clamp01((castProgress - 0.12) / 0.36));
      if (auraRef.current) auraRef.current.visible = voidAmount < 0.42;
      const m = assets.factions.sentry;
      m.body.color.lerpColors(sentryBaseColors.body, sentryVoidColors.body, voidAmount);
      m.armor.color.lerpColors(
        sentryBaseColors.armor,
        sentryVoidColors.armor,
        voidAmount,
      );
      m.accent.color.lerpColors(
        sentryBaseColors.accent,
        sentryVoidColors.accent,
        voidAmount,
      );
      m.glow.color.lerpColors(sentryBaseColors.glow, sentryVoidColors.glow, voidAmount);
      m.cape.color.lerpColors(sentryBaseColors.cape, sentryVoidColors.cape, voidAmount);
      m.skin.color.lerpColors(sentryBaseColors.skin, sentryVoidColors.skin, voidAmount);
      fx.orbDark.opacity = 0.25 + voidAmount * 0.69;
      fx.orbShell.opacity = voidAmount * 0.34;
      if (voidCoreRef.current) {
        const coreScale = 0.55 + voidAmount * 0.85 + attackImpulse * 0.2;
        voidCoreRef.current.scale.setScalar(coreScale);
        voidCoreRef.current.visible = voidAmount > 0.08;
      }
      fx.beamDark.opacity = cutscene.phase === 'restore' ? 0 : attackStrength * 0.8;
    }

    if (ringARef.current) {
      ringARef.current.rotation.z = elapsed * 0.0016 * motion;
      ringARef.current.rotation.x = Math.PI / 2 + Math.sin(elapsed * 0.0009) * 0.25;
      ringARef.current.scale.setScalar(0.85 + attackImpulse * 0.14);
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.z = -elapsed * 0.0021 * motion;
      ringBRef.current.rotation.y = elapsed * 0.0011 * motion;
      ringBRef.current.scale.setScalar(0.7 + attackImpulse * 0.16);
    }
    if (waveRef.current) {
      const waveProgress =
        cutscene.phase === 'restore'
          ? clamp01(restoreProgress * 0.6)
          : clamp01(castProgress * 1.05);
      waveRef.current.scale.setScalar(1.2 + easeOutCubic(waveProgress) * 5.8);
      fx.wave.opacity = Math.sin(Math.PI * clamp01(waveProgress * 1.1)) * 0.75;
      if (reducedMotion) fx.wave.opacity *= 0.6;
    }
    if (hammerRef.current) {
      hammerRef.current.position.y = 5.4 + Math.sin(elapsed * 0.004 * motion) * 0.16;
      hammerRef.current.rotation.y = elapsed * 0.0018 * motion;
      hammerRef.current.rotation.z = 0.35;
      hammerRef.current.visible = cutscene.phase !== 'restore';
    }
    if (motifRef.current) {
      motifRef.current.rotation.y = elapsed * 0.0012 * motion;
      motifRef.current.scale.setScalar(
        0.9 + attackImpulse * 0.14 + easeOutCubic(clamp01(castProgress * 1.4)) * 0.12,
      );
      motifRef.current.visible = cutscene.phase !== 'restore';
    }
    fx.mandala.opacity = cutscene.phase === 'restore' ? 0 : 0.35 + attackImpulse * 0.45;
    fx.flame.opacity = cutscene.phase === 'restore' ? 0 : 0.45 + attackImpulse * 0.45;
    fx.claw.opacity = cutscene.phase === 'restore' ? 0 : 0.4 + attackStrength * 0.55;
    fx.bolt.opacity =
      cutscene.phase === 'restore'
        ? 0
        : 0.25 + Math.abs(Math.sin(elapsed * 0.012 * motion)) * 0.75;

    fx.targetRing.opacity = 0.45 + attackImpulse * 0.45;
    fx.orbShell.opacity = isSentry ? fx.orbShell.opacity : 0.25 + attackImpulse * 0.45;
    fx.orbDark.opacity = isSentry ? fx.orbDark.opacity : 0.28 + attackImpulse * 0.5;
    fx.beamLight.opacity =
      cutscene.phase === 'restore' ? 0 : 0.18 + attackStrength * 0.72;

    const beamProgress = attackStrength;
    for (let i = 0; i < targetPoints.length; i += 1) {
      const beam = beamRefs.current[i];
      const orb = targetOrbRefs.current[i];
      const ring = targetRingRefs.current[i];
      const point = targetPoints[i]!;
      if (beam) {
        const visible = (isSentry || isThor) && beamProgress > 0.03;
        beam.visible = visible;
        if (visible) {
          const scratch = beamScratchRef.current;
          scratch.from.set(0, isSentry ? 4.3 : 5.1, 0);
          scratch.to.set(point.x, 0.55, point.z);
          scratch.dir.copy(scratch.to).sub(scratch.from);
          const length = Math.max(0.1, scratch.dir.length());
          beam.position.copy(scratch.from).add(scratch.to).multiplyScalar(0.5);
          beam.scale.set(1 + beamProgress * 0.6, length, 1 + beamProgress * 0.6);
          beam.quaternion.setFromUnitVectors(UP, scratch.dir.normalize());
        }
      }
      if (orb) {
        orb.visible = isSentry || isScarlet;
        if (orb.visible) {
          const orbScale = 0.25 + beamProgress * (isSentry ? 0.85 : 0.55);
          orb.scale.setScalar(orbScale);
          orb.position.set(point.x, 0.78, point.z);
          orb.rotation.y = elapsed * 0.0014 * motion;
        }
      }
      if (ring) {
        ring.position.set(point.x, 0.1, point.z);
        ring.rotation.z = elapsed * 0.001 * motion;
        const ringScale = isDoom
          ? 1.2 + attackImpulse * 0.7
          : isSentry
            ? 0.65 + beamProgress * 0.9
            : 0.8 + attackImpulse * 0.45;
        ring.scale.setScalar(ringScale);
      }
    }
  });

  const heroLift = isDoom
    ? 2.85
    : isScarlet
      ? 2.6
      : isThor
        ? 2.75
        : isStrange
          ? 2.7
          : isPanther
            ? 2.6
            : isGhost
              ? 2.65
              : isStorm
                ? 2.9
                : 2.55;
  const ringY = heroLift + 1.55;

  return (
    <group>
      <group ref={auraRef} position={[0, heroLift, 0]} scale={2.1}>
        <SelectionAura factionId={cutscene.factionId} assets={assets} />
      </group>

      <group ref={heroRef} position={[0, heroLift, 0]}>
        <TokenFigure factionId={cutscene.factionId} assets={assets} />
        {isSentry ? (
          <group ref={voidCoreRef} position={[0, 0.72, 0]}>
            <mesh>
              <sphereGeometry args={[0.42, 20, 16]} />
              <primitive object={fx.orbDark} attach="material" />
            </mesh>
            <mesh scale={1.25}>
              <sphereGeometry args={[0.42, 18, 14]} />
              <primitive object={fx.orbShell} attach="material" />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.64, 0.03, 8, 44]} />
              <primitive object={fx.orbShell} attach="material" />
            </mesh>
          </group>
        ) : null}
      </group>

      {hasMotifRings ? (
        <>
          <mesh ref={ringARef} position={[0, ringY, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.85, 0.05, 10, 72]} />
            <primitive object={fx.ringA} attach="material" />
          </mesh>
          <mesh ref={ringBRef} position={[0, ringY - 0.45, 0]}>
            <torusGeometry args={[1.35, 0.035, 10, 72]} />
            <primitive object={fx.ringB} attach="material" />
          </mesh>
        </>
      ) : null}

      {isStrange || isPanther || isGhost || isStorm ? (
        <group ref={motifRef} position={[0, ringY, 0]}>
          {isStrange ? (
            <group rotation={[Math.PI / 2, 0, 0]}>
              {[0, 1, 2].map((index) => (
                <mesh
                  key={index}
                  rotation={[0, 0, (index / 3) * Math.PI]}
                  scale={1 - index * 0.16}
                >
                  <torusGeometry args={[1.45, 0.022, 6, 48]} />
                  <primitive object={fx.mandala} attach="material" />
                </mesh>
              ))}
            </group>
          ) : null}
          {isPanther
            ? [-0.75, 0, 0.75].map((offset, index) => (
                <mesh
                  key={index}
                  position={[offset, 0, 0]}
                  rotation={[0.2, 0, 0.3 + index * 0.18]}
                >
                  <coneGeometry args={[0.12, 1.5, 6]} />
                  <primitive object={fx.claw} attach="material" />
                </mesh>
              ))
            : null}
          {isGhost
            ? [0, 1, 2, 3].map((index) => (
                <mesh
                  key={index}
                  position={[
                    Math.cos((index / 4) * Math.PI * 2) * 0.9,
                    Math.sin((index / 4) * Math.PI * 2) * 0.9,
                    0,
                  ]}
                  rotation={[0, 0, (index / 4) * Math.PI * 2]}
                >
                  <coneGeometry args={[0.22, 1.05, 8]} />
                  <primitive object={fx.flame} attach="material" />
                </mesh>
              ))
            : null}
          {isStorm
            ? [0, 1, 2].map((index) => (
                <mesh key={index} rotation={[0, 0, (index / 3) * Math.PI]}>
                  <boxGeometry args={[5.4, 0.035, 0.035]} />
                  <primitive object={fx.bolt} attach="material" />
                </mesh>
              ))
            : null}
        </group>
      ) : null}

      <mesh ref={waveRef} position={[0, 0.16, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.75, 1, 72]} />
        <primitive object={fx.wave} attach="material" />
      </mesh>

      {isThor ? (
        <group ref={hammerRef} position={[0, 5.4, 0]}>
          <mesh position={[0, -0.35, 0]} material={fx.hammer}>
            <cylinderGeometry args={[0.06, 0.07, 1.15, 10]} />
          </mesh>
          <mesh position={[0, 0.3, 0]} material={fx.hammer}>
            <boxGeometry args={[0.85, 0.4, 0.42]} />
          </mesh>
        </group>
      ) : null}

      {targetPoints.map((point, index) => (
        <group key={`${cutscene.id}-target-${index}`}>
          <mesh
            ref={(element) => {
              targetRingRefs.current[index] = element;
            }}
            position={[point.x, 0.1, point.z]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.55, 0.95, 48]} />
            <primitive object={fx.targetRing} attach="material" />
          </mesh>
          {(isSentry || isScarlet) && (
            <mesh
              ref={(element) => {
                targetOrbRefs.current[index] = element;
              }}
              position={[point.x, 0.78, point.z]}
            >
              <sphereGeometry args={[0.78, 20, 14]} />
              <primitive object={isSentry ? fx.orbDark : fx.orbShell} attach="material" />
            </mesh>
          )}
          {(isSentry || isThor) && (
            <mesh
              ref={(element) => {
                beamRefs.current[index] = element;
              }}
            >
              <cylinderGeometry args={[0.05, 0.16, 1, 10, 1, true]} />
              <primitive
                object={isSentry ? fx.beamDark : fx.beamLight}
                attach="material"
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

export function UltimateCutscene() {
  const cutscene = useGameStore((state) => state.cutscene);
  const displayedState = useGameStore((state) => state.displayedState);
  if (!cutscene) return null;
  return (
    <UltimateCutsceneScene
      key={cutscene.id}
      cutscene={cutscene}
      displayedState={displayedState}
    />
  );
}
