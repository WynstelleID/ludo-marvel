import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  FACTIONS,
  type FactionConfig,
  type FactionId,
  type FactionPalette,
} from '../../config/factions';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { getSharedSigilTexture } from '../textureCache';
import { useQualityProfile } from '../quality';
import type { TokenAssets } from '../tokens/tokenAssets';

interface AuraParticleSeed {
  phase: number;
  speed: number;
  radius: number;
  baseY: number;
  range: number;
  rise: number;
  wobble: number;
  direction: number;
}

interface AuraAssets {
  sigilTexture: THREE.CanvasTexture;
  sigilMaterial: THREE.MeshBasicMaterial;
  sigilGeometry: THREE.PlaneGeometry;
  groundRingGeometry: THREE.RingGeometry;
  groundRingMaterial: THREE.MeshBasicMaterial;
  outerRingGeometry: THREE.RingGeometry;
  outerRingMaterial: THREE.MeshBasicMaterial;
  glowMaterial: THREE.SpriteMaterial;
  particleGeometry: THREE.BufferGeometry;
  particleMaterial: THREE.PointsMaterial;
  particlePositions: THREE.BufferAttribute;
  particleSeeds: AuraParticleSeed[];
  torusGeometry: THREE.TorusGeometry | null;
  ringMaterialA: THREE.MeshBasicMaterial | null;
  ringMaterialB: THREE.MeshBasicMaterial | null;
  arcGeometries: THREE.BufferGeometry[];
  arcMaterial: THREE.MeshBasicMaterial | null;
  raysGeometry: THREE.BoxGeometry | null;
  raysMaterial: THREE.MeshBasicMaterial | null;
  haloGeometry: THREE.TorusGeometry | null;
  haloMaterial: THREE.MeshBasicMaterial | null;
  orbMaterial: THREE.MeshBasicMaterial | null;
}

function additiveMaterial(
  color: string,
  opacity: number,
  side: THREE.Side = THREE.FrontSide,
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

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function particleStyle(
  factionId: FactionId,
  palette: FactionPalette,
): {
  colors: string[];
  radius: [number, number];
  speed: [number, number];
  rise: [number, number];
  range: [number, number];
  wobble: number;
  randomDirection: boolean;
} {
  switch (factionId) {
    case 'doom':
      return {
        colors: [palette.glow, palette.accent, '#a8ffd0', '#ffffff'],
        radius: [0.42, 0.68],
        speed: [0.45, 0.85],
        rise: [0.45, 0.78],
        range: [0.9, 1.28],
        wobble: 0.06,
        randomDirection: false,
      };
    case 'scarlet':
      return {
        colors: [palette.glow, palette.accent, '#ffd0dc', '#ffffff'],
        radius: [0.36, 0.62],
        speed: [1.15, 1.85],
        rise: [0.7, 1.12],
        range: [0.82, 1.25],
        wobble: 0.09,
        randomDirection: false,
      };
    case 'thor':
      return {
        colors: ['#d8f8ff', palette.glow, palette.accent, '#ffffff'],
        radius: [0.3, 0.66],
        speed: [0.75, 1.9],
        rise: [0.9, 1.6],
        range: [0.9, 1.32],
        wobble: 0.12,
        randomDirection: true,
      };
    case 'sentry':
      return {
        colors: [palette.glow, palette.accent, '#fff7df', '#ffffff'],
        radius: [0.38, 0.64],
        speed: [0.35, 0.68],
        rise: [0.4, 0.72],
        range: [0.82, 1.18],
        wobble: 0.05,
        randomDirection: false,
      };
    case 'strange':
      return {
        colors: [palette.glow, palette.accent, '#e8ddff', '#ffffff'],
        radius: [0.36, 0.64],
        speed: [0.95, 1.6],
        rise: [0.75, 1.2],
        range: [0.84, 1.24],
        wobble: 0.08,
        randomDirection: false,
      };
    case 'blackpanther':
      return {
        colors: [palette.glow, palette.accent, '#ffffff', '#f6e0ff'],
        radius: [0.33, 0.56],
        speed: [1.35, 2.05],
        rise: [0.5, 0.86],
        range: [0.78, 1.12],
        wobble: 0.04,
        randomDirection: false,
      };
    case 'ghostrider':
      return {
        colors: [palette.glow, palette.accent, '#ffe6c2', '#ffffff'],
        radius: [0.4, 0.66],
        speed: [0.9, 1.65],
        rise: [1.0, 1.7],
        range: [0.92, 1.36],
        wobble: 0.11,
        randomDirection: false,
      };
    case 'storm':
      return {
        colors: ['#ffffff', palette.glow, palette.accent, '#d6ecff'],
        radius: [0.3, 0.68],
        speed: [1.4, 2.3],
        rise: [1.1, 2.0],
        range: [0.94, 1.42],
        wobble: 0.14,
        randomDirection: true,
      };
  }
}

function buildArcGeometry(
  rand: () => number,
  startAngle: number,
  height: number,
): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const samples = 13;
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const angle = startAngle + t * Math.PI * 3.4;
    const radius = 0.42 + (rand() - 0.5) * 0.16 + Math.sin(t * Math.PI) * 0.12;
    points.push(
      new THREE.Vector3(
        Math.cos(angle) * radius,
        0.12 + t * height + (rand() - 0.5) * 0.09,
        Math.sin(angle) * radius,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, 34, 0.026, 6, false);
}

function buildAuraAssets(
  factionId: FactionId,
  faction: FactionConfig,
  palette: FactionPalette,
  particleCount: number,
  lowTier: boolean,
  glowTexture: THREE.Texture,
): AuraAssets {
  const sigilTexture = getSharedSigilTexture(
    faction.sigil,
    palette.primary,
    palette.accent,
  );
  const sigilMaterial = additiveMaterial('#ffffff', 0.5);
  sigilMaterial.map = sigilTexture;
  sigilMaterial.needsUpdate = true;
  const sigilGeometry = new THREE.PlaneGeometry(1.58, 1.58);

  const groundRingGeometry = new THREE.RingGeometry(0.42, 0.56, 56);
  groundRingGeometry.rotateX(-Math.PI / 2);
  const groundRingMaterial = additiveMaterial(palette.glow, 0, THREE.DoubleSide);
  const outerRingGeometry = new THREE.RingGeometry(0.64, 0.69, 64);
  outerRingGeometry.rotateX(-Math.PI / 2);
  const outerRingMaterial = additiveMaterial(palette.accent, 0, THREE.DoubleSide);

  const glowMaterial = new THREE.SpriteMaterial({
    map: glowTexture,
    color: palette.glow,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });

  const rand = mulberry32(hashString(factionId) ^ 0x9e3779b9);
  const style = particleStyle(factionId, palette);
  const positionsArray = new Float32Array(particleCount * 3);
  const colorsArray = new Float32Array(particleCount * 3);
  const particleSeeds: AuraParticleSeed[] = [];
  const colorCache = style.colors.map((hex) => new THREE.Color(hex));

  for (let i = 0; i < particleCount; i += 1) {
    const seed: AuraParticleSeed = {
      phase: rand() * Math.PI * 2,
      speed: style.speed[0] + rand() * Math.max(0.01, style.speed[1] - style.speed[0]),
      radius:
        style.radius[0] + rand() * Math.max(0.01, style.radius[1] - style.radius[0]),
      baseY: 0.08 + rand() * 0.12,
      range: style.range[0] + rand() * Math.max(0.01, style.range[1] - style.range[0]),
      rise: style.rise[0] + rand() * Math.max(0.01, style.rise[1] - style.rise[0]),
      wobble: style.wobble * (0.5 + rand() * 0.7),
      direction: style.randomDirection ? (rand() < 0.5 ? -1 : 1) : 1,
    };
    particleSeeds.push(seed);
    const color = colorCache[Math.floor(rand() * colorCache.length)] ?? colorCache[0]!;
    const bright = 0.7 + rand() * 0.3;
    colorsArray[i * 3] = color.r * bright;
    colorsArray[i * 3 + 1] = color.g * bright;
    colorsArray[i * 3 + 2] = color.b * bright;
  }

  const particleGeometry = new THREE.BufferGeometry();
  const particlePositions = new THREE.BufferAttribute(positionsArray, 3);
  particlePositions.setUsage(THREE.DynamicDrawUsage);
  particleGeometry.setAttribute('position', particlePositions);
  particleGeometry.setAttribute('color', new THREE.BufferAttribute(colorsArray, 3));
  const particleMaterial = new THREE.PointsMaterial({
    map: glowTexture,
    size: lowTier ? 0.13 : 0.108,
    sizeAttenuation: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    toneMapped: false,
  });

  const torusGeometry =
    factionId === 'scarlet' ? new THREE.TorusGeometry(0.53, 0.017, 8, 56) : null;
  const ringMaterialA =
    factionId === 'scarlet'
      ? additiveMaterial(palette.accent, 0, THREE.DoubleSide)
      : null;
  const ringMaterialB =
    factionId === 'scarlet' ? additiveMaterial(palette.glow, 0, THREE.DoubleSide) : null;

  const arcGeometries: THREE.BufferGeometry[] = [];
  let arcMaterial: THREE.MeshBasicMaterial | null = null;
  if (factionId === 'thor' || factionId === 'storm') {
    arcGeometries.push(
      buildArcGeometry(rand, 0.2, 1.18),
      buildArcGeometry(rand, 2.4, 1.05),
      buildArcGeometry(rand, 4.3, 1.28),
    );
    arcMaterial = additiveMaterial(factionId === 'storm' ? '#ffffff' : '#e4fbff', 0);
  }

  const raysGeometry =
    factionId === 'sentry' || factionId === 'storm'
      ? (() => {
          const geometry = new THREE.BoxGeometry(
            factionId === 'storm' ? 0.03 : 0.045,
            factionId === 'storm' ? 0.012 : 0.015,
            1,
          );
          geometry.translate(0, 0, 0.5);
          return geometry;
        })()
      : null;
  const raysMaterial =
    factionId === 'sentry' || factionId === 'storm'
      ? additiveMaterial(
          factionId === 'storm' ? '#eaf6ff' : palette.accent,
          0,
          THREE.DoubleSide,
        )
      : null;

  const haloGeometry = new THREE.TorusGeometry(
    factionId === 'sentry' ? 0.36 : 0.33,
    factionId === 'sentry' ? 0.026 : 0.02,
    8,
    48,
  );
  const haloMaterial = additiveMaterial(palette.accent, 0);

  const orbMaterial = factionId === 'doom' ? additiveMaterial(palette.accent, 0) : null;

  return {
    sigilTexture,
    sigilMaterial,
    sigilGeometry,
    groundRingGeometry,
    groundRingMaterial,
    outerRingGeometry,
    outerRingMaterial,
    glowMaterial,
    particleGeometry,
    particleMaterial,
    particlePositions,
    particleSeeds,
    torusGeometry,
    ringMaterialA,
    ringMaterialB,
    arcGeometries,
    arcMaterial,
    raysGeometry,
    raysMaterial,
    haloGeometry,
    haloMaterial,
    orbMaterial,
  };
}

function disposeAuraAssets(assets: AuraAssets): void {
  // assets.sigilTexture is the shared cache texture: never dispose it.
  assets.sigilMaterial.dispose();
  assets.sigilGeometry.dispose();
  assets.groundRingGeometry.dispose();
  assets.groundRingMaterial.dispose();
  assets.outerRingGeometry.dispose();
  assets.outerRingMaterial.dispose();
  assets.glowMaterial.dispose();
  assets.particleGeometry.dispose();
  assets.particleMaterial.dispose();
  assets.torusGeometry?.dispose();
  assets.ringMaterialA?.dispose();
  assets.ringMaterialB?.dispose();
  for (const geometry of assets.arcGeometries) geometry.dispose();
  assets.arcMaterial?.dispose();
  assets.raysGeometry?.dispose();
  assets.raysMaterial?.dispose();
  assets.haloGeometry?.dispose();
  assets.haloMaterial?.dispose();
  assets.orbMaterial?.dispose();
}

export function SelectionAura({
  factionId,
  assets,
}: {
  factionId: FactionId;
  assets: TokenAssets;
}) {
  const profile = useQualityProfile();
  const reducedMotion = useReducedMotion();
  const faction = FACTIONS[factionId];
  const palette = faction.palette;
  const particleCount = Math.max(22, Math.round(56 * profile.particleScale));
  const auraAssets = useMemo(
    () =>
      buildAuraAssets(
        factionId,
        faction,
        palette,
        particleCount,
        profile.tier === 'low',
        assets.glowTexture,
      ),
    [factionId, faction, palette, particleCount, profile.tier, assets.glowTexture],
  );

  const sigilGroupRef = useRef<THREE.Group>(null);
  const groundRingRef = useRef<THREE.Mesh>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Sprite>(null);
  const scarletRingARef = useRef<THREE.Group>(null);
  const scarletRingBRef = useRef<THREE.Group>(null);
  const orbRefs = useRef<Array<THREE.Mesh | null>>([]);
  const arcRefs = useRef<Array<THREE.Mesh | null>>([]);
  const thorGroupRef = useRef<THREE.Group>(null);
  const raysGroupRef = useRef<THREE.Group>(null);
  const haloOrbitRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    return () => disposeAuraAssets(auraAssets);
  }, [auraAssets]);

  useFrame(() => {
    const now = performance.now();
    const time = now / 1000;
    const motionScale = reducedMotion ? 0.35 : 1;
    const sigilGroup = sigilGroupRef.current;
    if (sigilGroup) {
      sigilGroup.rotation.y = time * 0.36 * motionScale;
      const scale = 0.98 + Math.sin(time * 2.1) * 0.035;
      sigilGroup.scale.setScalar(scale);
    }
    auraAssets.sigilMaterial.opacity =
      (factionId === 'doom' ? 0.62 : factionId === 'sentry' ? 0.55 : 0.48) +
      Math.sin(time * 2.3) * 0.08;

    if (groundRingRef.current) {
      const scale = 1 + Math.sin(time * 2.5) * 0.055;
      groundRingRef.current.scale.setScalar(scale);
    }
    auraAssets.groundRingMaterial.opacity = 0.68 + Math.sin(time * 2.5 + 0.6) * 0.17;
    if (outerRingRef.current) {
      outerRingRef.current.scale.setScalar(1 + Math.sin(time * 1.9 + 1) * 0.05);
    }
    auraAssets.outerRingMaterial.opacity = 0.42 + Math.sin(time * 1.9 + 1.3) * 0.13;

    const glow = glowRef.current;
    if (glow) {
      const scale = 1.9 + Math.sin(time * 2.2) * 0.12;
      glow.scale.set(scale, scale, 1);
    }
    auraAssets.glowMaterial.opacity = 0.29 + Math.sin(time * 2.2 + 0.4) * 0.07;

    const positions = auraAssets.particlePositions.array as Float32Array;
    auraAssets.particleSeeds.forEach((seed, index) => {
      const angle = time * seed.speed * seed.direction * motionScale + seed.phase;
      const radius =
        seed.radius +
        Math.sin(time * seed.rise * 0.8 * motionScale + seed.phase * 1.7) * seed.wobble;
      const rise = (Math.sin(time * seed.rise * motionScale + seed.phase) + 1) * 0.5;
      const index3 = index * 3;
      positions[index3] = Math.cos(angle) * radius;
      positions[index3 + 1] = seed.baseY + rise * seed.range;
      positions[index3 + 2] = Math.sin(angle) * radius;
    });
    auraAssets.particlePositions.needsUpdate = true;

    const haloOrbit = haloOrbitRef.current;
    if (haloOrbit) {
      haloOrbit.position.y =
        (factionId === 'sentry' ? 1.56 : 1.48) +
        Math.sin(time * 2.2 * motionScale) * 0.045;
      haloOrbit.rotation.y = time * 0.85 * motionScale;
    }
    const halo = haloRef.current;
    if (halo) {
      const scale = 1 + Math.sin(time * 2.2 + 0.7) * 0.055;
      halo.scale.setScalar(scale);
    }
    if (auraAssets.haloMaterial) {
      auraAssets.haloMaterial.opacity =
        (factionId === 'sentry' ? 0.72 : 0.6) + Math.sin(time * 2.9) * 0.14;
    }

    if (
      factionId === 'scarlet' &&
      scarletRingARef.current &&
      scarletRingBRef.current &&
      auraAssets.ringMaterialA &&
      auraAssets.ringMaterialB
    ) {
      scarletRingARef.current.rotation.y = time * 1.15 * motionScale;
      scarletRingBRef.current.rotation.y = -time * 1.5 * motionScale;
      auraAssets.ringMaterialA.opacity = 0.55 + Math.sin(time * 3.1) * 0.16;
      auraAssets.ringMaterialB.opacity = 0.42 + Math.sin(time * 2.4 + 1.4) * 0.14;
    }

    if (factionId === 'doom' && auraAssets.orbMaterial) {
      auraAssets.orbMaterial.opacity = 0.85 + Math.sin(time * 2.8) * 0.12;
      orbRefs.current.forEach((orb, index) => {
        if (!orb) return;
        const angle = time * 0.85 * motionScale + (index / 3) * Math.PI * 2 + 0.4;
        const radius = 0.55 + Math.sin(time * 1.7 + index) * 0.055;
        orb.position.set(
          Math.cos(angle) * radius,
          0.45 + index * 0.34 + Math.sin(time * 2.1 + index * 1.4) * 0.1,
          Math.sin(angle) * radius,
        );
        orb.rotation.x = time * 0.9;
        orb.rotation.y = time * 1.25 + index;
      });
    }

    if (
      (factionId === 'thor' || factionId === 'storm') &&
      thorGroupRef.current &&
      auraAssets.arcMaterial
    ) {
      thorGroupRef.current.rotation.y = time * 0.9 * motionScale;
      auraAssets.arcMaterial.opacity = 0.78 + Math.abs(Math.sin(time * 11.5)) * 0.2;
      arcRefs.current.forEach((arc, index) => {
        if (!arc) return;
        arc.visible =
          Math.sin(time * 12.5 + index * 2.1) > -0.62 ||
          Math.sin(time * 4.3 + index) > 0.35;
      });
    }

    if (factionId === 'sentry') {
      if (raysGroupRef.current) {
        raysGroupRef.current.rotation.y = time * 0.55 * motionScale;
        raysGroupRef.current.scale.setScalar(1 + Math.sin(time * 2.3 + 0.3) * 0.05);
      }
      if (auraAssets.raysMaterial) {
        auraAssets.raysMaterial.opacity = 0.4 + Math.sin(time * 2.6 + 0.8) * 0.12;
      }
    }
  });

  return (
    <group name="selection-aura">
      <group ref={sigilGroupRef}>
        <mesh
          geometry={auraAssets.sigilGeometry}
          material={auraAssets.sigilMaterial}
          position={[0, 0.027, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>
      <mesh
        ref={groundRingRef}
        geometry={auraAssets.groundRingGeometry}
        material={auraAssets.groundRingMaterial}
        position={[0, 0.034, 0]}
      />
      <mesh
        ref={outerRingRef}
        geometry={auraAssets.outerRingGeometry}
        material={auraAssets.outerRingMaterial}
        position={[0, 0.036, 0]}
      />
      <sprite ref={glowRef} position={[0, 0.68, 0]} material={auraAssets.glowMaterial} />
      <points
        geometry={auraAssets.particleGeometry}
        material={auraAssets.particleMaterial}
        frustumCulled={false}
      />

      {factionId === 'scarlet' &&
      auraAssets.torusGeometry &&
      auraAssets.ringMaterialA &&
      auraAssets.ringMaterialB ? (
        <>
          <group ref={scarletRingARef}>
            <mesh
              geometry={auraAssets.torusGeometry}
              material={auraAssets.ringMaterialA}
              position={[0, 0.46, 0]}
              rotation={[Math.PI / 2, 0, 0.42]}
            />
          </group>
          <group ref={scarletRingBRef}>
            <mesh
              geometry={auraAssets.torusGeometry}
              material={auraAssets.ringMaterialB}
              position={[0, 0.92, 0]}
              rotation={[Math.PI / 2, 0, -0.36]}
            />
          </group>
        </>
      ) : null}

      {factionId === 'doom' && auraAssets.orbMaterial
        ? [0, 1, 2].map((index) => (
            <mesh
              key={index}
              ref={(element) => {
                orbRefs.current[index] = element;
              }}
              geometry={assets.geometries.gem}
              material={auraAssets.orbMaterial!}
              scale={[0.8, 0.8, 0.8]}
            />
          ))
        : null}

      {(factionId === 'thor' || factionId === 'storm') && auraAssets.arcMaterial ? (
        <group ref={thorGroupRef}>
          {auraAssets.arcGeometries.map((geometry, index) => (
            <mesh
              key={index}
              ref={(element) => {
                arcRefs.current[index] = element;
              }}
              geometry={geometry}
              material={auraAssets.arcMaterial!}
            />
          ))}
        </group>
      ) : null}

      {auraAssets.haloGeometry && auraAssets.haloMaterial ? (
        <group
          ref={haloOrbitRef}
          position={[0, factionId === 'sentry' ? 1.56 : 1.48, 0]}
          rotation={[0.16, 0, -0.12]}
        >
          <mesh
            ref={haloRef}
            geometry={auraAssets.haloGeometry}
            material={auraAssets.haloMaterial}
            rotation={[Math.PI / 2, 0, 0]}
          />
        </group>
      ) : null}

      {(factionId === 'sentry' || factionId === 'storm') &&
      auraAssets.raysGeometry &&
      auraAssets.raysMaterial ? (
        <group ref={raysGroupRef} position={[0, 0.07, 0]}>
          {Array.from({ length: 10 }, (_, index) => (
            <mesh
              key={index}
              geometry={auraAssets.raysGeometry!}
              material={auraAssets.raysMaterial!}
              rotation={[0, (index / 10) * Math.PI * 2, 0]}
              scale={[1, 1, (index % 2 === 0 ? 1.08 : 0.78) * 0.78]}
            />
          ))}
        </group>
      ) : null}
    </group>
  );
}
