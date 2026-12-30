import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FACTIONS, type FactionId, type FactionPalette } from '../../config/factions';
import { getSharedParticleTexture, getSharedSigilTexture } from '../textureCache';
import { useQualityProfile } from '../quality';
import { effectLightRegistry } from './effectLightRegistry';
import type { EffectSpec, EffectVariant } from './effectSpec';

interface VariantConfig {
  particleCount: number;
  burstSpeed: number;
  particleLife: number;
  delaySpread: number;
  sizeFactor: number;
  upMultiplier: number;
  ringRadius: number;
  ringCount: number;
  sigilSize: number;
  beamHeight: number;
  beamRadius: number;
  flashSize: number;
  flashY: number;
  lightIntensity: number;
  extraBeams: boolean;
}

const VARIANT_CONFIG: Record<EffectVariant, VariantConfig> = {
  capture: {
    particleCount: 250,
    burstSpeed: 2.8,
    particleLife: 0.98,
    delaySpread: 0.05,
    sizeFactor: 1.1,
    upMultiplier: 1,
    ringRadius: 2.2,
    ringCount: 3,
    sigilSize: 1.8,
    beamHeight: 2.5,
    beamRadius: 0.29,
    flashSize: 2.05,
    flashY: 0.62,
    lightIntensity: 18,
    extraBeams: false,
  },
  finish: {
    particleCount: 155,
    burstSpeed: 2.2,
    particleLife: 0.92,
    delaySpread: 0.08,
    sizeFactor: 0.9,
    upMultiplier: 1.1,
    ringRadius: 1.75,
    ringCount: 3,
    sigilSize: 1.35,
    beamHeight: 2.0,
    beamRadius: 0.21,
    flashSize: 1.4,
    flashY: 0.55,
    lightIntensity: 12,
    extraBeams: false,
  },
  skill: {
    particleCount: 195,
    burstSpeed: 2.1,
    particleLife: 1.0,
    delaySpread: 0.24,
    sizeFactor: 0.95,
    upMultiplier: 1.4,
    ringRadius: 2.45,
    ringCount: 3,
    sigilSize: 2.25,
    beamHeight: 3.8,
    beamRadius: 0.3,
    flashSize: 1.75,
    flashY: 0.9,
    lightIntensity: 15,
    extraBeams: false,
  },
  victory: {
    particleCount: 320,
    burstSpeed: 3.6,
    particleLife: 1.15,
    delaySpread: 0.8,
    sizeFactor: 1.12,
    upMultiplier: 1.25,
    ringRadius: 5.0,
    ringCount: 4,
    sigilSize: 3.35,
    beamHeight: 5.2,
    beamRadius: 0.38,
    flashSize: 2.65,
    flashY: 0.95,
    lightIntensity: 22,
    extraBeams: true,
  },
  shield: {
    particleCount: 110,
    burstSpeed: 1.35,
    particleLife: 0.9,
    delaySpread: 0.12,
    sizeFactor: 0.72,
    upMultiplier: 0.7,
    ringRadius: 1.55,
    ringCount: 3,
    sigilSize: 1.15,
    beamHeight: 1.2,
    beamRadius: 0.14,
    flashSize: 1.35,
    flashY: 0.62,
    lightIntensity: 13,
    extraBeams: false,
  },
  status: {
    particleCount: 70,
    burstSpeed: 1.2,
    particleLife: 0.72,
    delaySpread: 0.1,
    sizeFactor: 0.6,
    upMultiplier: 0.8,
    ringRadius: 1.12,
    ringCount: 2,
    sigilSize: 0.95,
    beamHeight: 0.95,
    beamRadius: 0.12,
    flashSize: 1.05,
    flashY: 0.5,
    lightIntensity: 9,
    extraBeams: false,
  },
};

interface FactionStyle {
  colors: string[];
  swirl: number;
  drag: number;
  gravity: number;
  up: number;
  speed: number;
}

function factionStyle(factionId: FactionId, palette: FactionPalette): FactionStyle {
  switch (factionId) {
    case 'doom':
      return {
        colors: [palette.glow, palette.accent, '#8affb8', '#ffffff'],
        swirl: 1.25,
        drag: 1.45,
        gravity: 0.35,
        up: 0.85,
        speed: 0.88,
      };
    case 'scarlet':
      return {
        colors: [palette.glow, palette.accent, palette.primary, '#ffd9e2'],
        swirl: 3.3,
        drag: 1.05,
        gravity: -1.9,
        up: 0.65,
        speed: 1.06,
      };
    case 'thor':
      return {
        colors: [palette.glow, palette.accent, palette.primary, '#ffffff'],
        swirl: 0.5,
        drag: 1.15,
        gravity: -3.1,
        up: 1.0,
        speed: 1.2,
      };
    case 'sentry':
      return {
        colors: [palette.glow, palette.accent, palette.primary, '#fff9e6'],
        swirl: 0.8,
        drag: 0.95,
        gravity: 0.28,
        up: 0.68,
        speed: 1.0,
      };
    case 'strange':
      return {
        colors: [palette.glow, palette.accent, palette.primary, '#e8ddff'],
        swirl: 2.1,
        drag: 1.2,
        gravity: -1.2,
        up: 0.8,
        speed: 0.95,
      };
    case 'blackpanther':
      return {
        colors: [palette.glow, palette.accent, palette.primary, '#ffffff'],
        swirl: 0.35,
        drag: 1.6,
        gravity: 0.18,
        up: 0.5,
        speed: 1.15,
      };
    case 'ghostrider':
      return {
        colors: [palette.glow, palette.accent, '#ffd9a8', '#ffffff'],
        swirl: 1.7,
        drag: 1.25,
        gravity: -2.4,
        up: 1.05,
        speed: 1.08,
      };
    case 'storm':
      return {
        colors: ['#ffffff', palette.glow, palette.accent, '#dceeff'],
        swirl: 1.3,
        drag: 1.0,
        gravity: -0.6,
        up: 1.15,
        speed: 1.35,
      };
  }
}

interface ParticleSeed {
  vx: number;
  vy: number;
  vz: number;
  delay: number;
  life: number;
  size: number;
  swirl: number;
  drag: number;
  gravity: number;
}

interface BurstAssets {
  /** Shared cached texture (not disposed with the burst). */
  particleTexture: THREE.Texture;
  particleGeometry: THREE.BufferGeometry;
  particleMaterial: THREE.ShaderMaterial;
  positions: THREE.BufferAttribute;
  colors: THREE.BufferAttribute;
  sizes: THREE.BufferAttribute;
  alphas: THREE.BufferAttribute;
  seeds: ParticleSeed[];
  ringGeometry: THREE.RingGeometry;
  ringMaterials: THREE.MeshBasicMaterial[];
  flashMaterial: THREE.SpriteMaterial;
  beamGeometry: THREE.CylinderGeometry;
  beamOuterMaterial: THREE.MeshBasicMaterial;
  beamInnerMaterial: THREE.MeshBasicMaterial;
  sigilTexture: THREE.Texture;
  sigilMaterial: THREE.MeshBasicMaterial;
  knotGeometry: THREE.TorusKnotGeometry | null;
  knotMaterial: THREE.MeshBasicMaterial | null;
  rayGeometry: THREE.BoxGeometry | null;
  rayMaterial: THREE.MeshBasicMaterial | null;
  mandalaGeometry: THREE.TorusGeometry | null;
  mandalaMaterial: THREE.MeshBasicMaterial | null;
  clawGeometry: THREE.ConeGeometry | null;
  clawMaterial: THREE.MeshBasicMaterial | null;
  flameGeometry: THREE.ConeGeometry | null;
  flameMaterial: THREE.MeshBasicMaterial | null;
  lightningGeometries: THREE.TubeGeometry[];
  lightningMaterial: THREE.MeshBasicMaterial | null;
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

function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.replace('#', ''), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function createLightningGeometries(
  seed: number,
  height: number,
  count: number,
): THREE.TubeGeometry[] {
  const rand = mulberry32(seed);
  const geometries: THREE.TubeGeometry[] = [];
  for (let bolt = 0; bolt < count; bolt += 1) {
    const startAngle = rand() * Math.PI * 2;
    const startRadius = 0.7 + rand() * 1.6;
    const start = new THREE.Vector3(
      Math.cos(startAngle) * startRadius,
      height * (0.72 + rand() * 0.45),
      Math.sin(startAngle) * startRadius,
    );
    const end = new THREE.Vector3((rand() - 0.5) * 0.3, 0.34, (rand() - 0.5) * 0.3);
    const segments = 5 + Math.floor(rand() * 2);
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const p = start.clone().lerp(end, t);
      const jitter = Math.sin(Math.PI * t) * (0.5 + rand() * 0.45);
      p.x += (rand() - 0.5) * 2 * jitter;
      p.z += (rand() - 0.5) * 2 * jitter;
      p.y += (rand() - 0.5) * 0.28 * jitter;
      points.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(points);
    geometries.push(new THREE.TubeGeometry(curve, 28, 0.028 + bolt * 0.008, 6, false));
  }
  return geometries;
}

function buildBurstAssets(
  id: string,
  variant: EffectVariant,
  factionId: FactionId,
  particleCount: number,
  cfg: VariantConfig,
): BurstAssets {
  const faction = FACTIONS[factionId];
  const palette = faction.palette;
  const style = factionStyle(factionId, palette);
  const rand = mulberry32(hashString(`${id}:${factionId}:${variant}`));

  const particleTexture = getSharedParticleTexture(64);
  const positionsArray = new Float32Array(particleCount * 3);
  const colorsArray = new Float32Array(particleCount * 3);
  const sizesArray = new Float32Array(particleCount);
  const alphasArray = new Float32Array(particleCount);
  const seeds: ParticleSeed[] = [];

  for (let i = 0; i < particleCount; i += 1) {
    const angle = rand() * Math.PI * 2;
    const speed = cfg.burstSpeed * style.speed * (0.24 + rand() * 0.96);
    const colorHex =
      style.colors[Math.floor(rand() * style.colors.length)] ?? palette.accent;
    const [r, g, b] = hexToRgb(colorHex);
    colorsArray[i * 3] = r;
    colorsArray[i * 3 + 1] = g;
    colorsArray[i * 3 + 2] = b;
    alphasArray[i] = 0;
    sizesArray[i] = 0;
    seeds.push({
      vx: Math.cos(angle) * speed,
      vy: style.up * cfg.burstSpeed * cfg.upMultiplier * (0.36 + rand() * 0.85),
      vz: Math.sin(angle) * speed,
      delay: rand() * cfg.delaySpread,
      life: cfg.particleLife * (0.55 + rand() * 0.65),
      size:
        (0.072 + rand() * 0.115) *
        cfg.sizeFactor *
        (rand() < 0.14 ? 1.55 : 1) *
        (factionId === 'thor' ? 0.92 : 1),
      swirl: (rand() < 0.5 ? 1 : -1) * style.swirl,
      drag: style.drag,
      gravity: style.gravity,
    });
  }

  const particleGeometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(positionsArray, 3);
  const colors = new THREE.BufferAttribute(colorsArray, 3);
  const sizes = new THREE.BufferAttribute(sizesArray, 1);
  const alphas = new THREE.BufferAttribute(alphasArray, 1);
  positions.setUsage(THREE.DynamicDrawUsage);
  sizes.setUsage(THREE.DynamicDrawUsage);
  alphas.setUsage(THREE.DynamicDrawUsage);
  particleGeometry.setAttribute('position', positions);
  particleGeometry.setAttribute('aColor', colors);
  particleGeometry.setAttribute('aSize', sizes);
  particleGeometry.setAttribute('aAlpha', alphas);
  particleGeometry.setDrawRange(0, particleCount);

  const particleMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: particleTexture },
      uScale: { value: 60 },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aAlpha;
      attribute vec3 aColor;
      uniform float uScale;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uScale / max(0.1, -mvPosition.z), 1.5, 46.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float alpha = tex.a * vAlpha;
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(vColor * tex.rgb, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const ringGeometry = new THREE.RingGeometry(0.83, 1, 64);
  ringGeometry.rotateX(-Math.PI / 2);
  const ringMaterials = Array.from({ length: cfg.ringCount }, (_, index) => {
    const color =
      index === cfg.ringCount - 1
        ? '#ffffff'
        : index % 2 === 0
          ? palette.glow
          : palette.accent;
    return new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
  });

  const flashMaterial = new THREE.SpriteMaterial({
    map: particleTexture,
    color: new THREE.Color(palette.accent).lerp(new THREE.Color('#ffffff'), 0.32),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });

  const beamGeometry = new THREE.CylinderGeometry(0.55, 1, 1, 28, 1, true);
  const beamOuterMaterial = new THREE.MeshBasicMaterial({
    color: palette.glow,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
  const beamInnerMaterial = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });

  const sigilTexture = getSharedSigilTexture(
    faction.sigil,
    palette.primary,
    palette.accent,
  );
  const sigilMaterial = new THREE.MeshBasicMaterial({
    map: sigilTexture,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });

  const knotGeometry =
    factionId === 'scarlet'
      ? new THREE.TorusKnotGeometry(0.62, 0.025, 80, 6, 2, 3)
      : null;
  const knotMaterial =
    factionId === 'scarlet'
      ? new THREE.MeshBasicMaterial({
          color: palette.glow,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          fog: false,
        })
      : null;

  const rayGeometry =
    factionId === 'sentry' || factionId === 'storm'
      ? new THREE.BoxGeometry(
          factionId === 'storm' ? 0.035 : 0.065,
          factionId === 'storm' ? 0.02 : 0.03,
          1,
        )
      : null;
  if (rayGeometry) rayGeometry.translate(0, 0, 0.5);
  const rayMaterial =
    factionId === 'sentry' || factionId === 'storm'
      ? new THREE.MeshBasicMaterial({
          color: factionId === 'storm' ? '#dceeff' : palette.accent,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          fog: false,
        })
      : null;

  const mandalaGeometry =
    factionId === 'strange' ? new THREE.TorusGeometry(0.95, 0.022, 6, 60) : null;
  const mandalaMaterial =
    factionId === 'strange'
      ? new THREE.MeshBasicMaterial({
          color: palette.accent,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          fog: false,
        })
      : null;

  const clawGeometry =
    factionId === 'blackpanther' ? new THREE.ConeGeometry(0.07, 1.2, 5) : null;
  const clawMaterial =
    factionId === 'blackpanther'
      ? new THREE.MeshBasicMaterial({
          color: palette.accent,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          fog: false,
        })
      : null;

  const flameGeometry =
    factionId === 'ghostrider' ? new THREE.ConeGeometry(0.13, 0.95, 6) : null;
  const flameMaterial =
    factionId === 'ghostrider'
      ? new THREE.MeshBasicMaterial({
          color: '#ffb347',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          fog: false,
        })
      : null;

  const lightningGeometries =
    factionId === 'thor' || factionId === 'storm'
      ? createLightningGeometries(
          hashString(id) ^ 0x51ab,
          Math.max(cfg.beamHeight, 4.6) + 1.1,
          factionId === 'storm' ? 5 : 3,
        )
      : [];
  const lightningMaterial =
    factionId === 'thor' || factionId === 'storm'
      ? new THREE.MeshBasicMaterial({
          color: factionId === 'storm' ? '#ffffff' : '#c6f6ff',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          fog: false,
        })
      : null;

  return {
    particleTexture,
    particleGeometry,
    particleMaterial,
    positions,
    colors,
    sizes,
    alphas,
    seeds,
    ringGeometry,
    ringMaterials,
    flashMaterial,
    beamGeometry,
    beamOuterMaterial,
    beamInnerMaterial,
    sigilTexture,
    sigilMaterial,
    knotGeometry,
    knotMaterial,
    rayGeometry,
    rayMaterial,
    mandalaGeometry,
    mandalaMaterial,
    clawGeometry,
    clawMaterial,
    flameGeometry,
    flameMaterial,
    lightningGeometries,
    lightningMaterial,
  };
}

const EXTRA_BEAM_POSITIONS: [number, number][] = [
  [-4.7, -4.7],
  [4.7, -4.7],
  [4.7, 4.7],
  [-4.7, 4.7],
];

/**
 * Burst assets are kept alive for the session per (variant, faction, particle
 * count). Disposing them on unmount freed their materials, forcing Three.js to
 * recompile the effect's shaders (5 programs, ~60ms) on every capture/skill.
 * Reusing the same assets means the first burst pays the compile cost once.
 */
const burstAssetCache = new Map<string, BurstAssets>();

function getBurstAssets(
  variant: EffectVariant,
  factionId: FactionId,
  particleCount: number,
  cfg: VariantConfig,
): BurstAssets {
  const key = `${variant}:${factionId}:${particleCount}`;
  const cached = burstAssetCache.get(key);
  if (cached) return cached;
  const assets = buildBurstAssets(key, variant, factionId, particleCount, cfg);
  burstAssetCache.set(key, assets);
  return assets;
}

export function FactionBurst({ spec }: { spec: EffectSpec }) {
  const profile = useQualityProfile();
  const { camera, size, gl } = useThree();

  const cfg = VARIANT_CONFIG[spec.variant];
  const faction = FACTIONS[spec.factionId];
  const palette = faction.palette;
  const particleCount = Math.max(
    36,
    Math.round(cfg.particleCount * profile.particleScale),
  );

  const assets = useMemo(
    () => getBurstAssets(spec.variant, spec.factionId, particleCount, cfg),
    [spec.factionId, spec.variant, particleCount, cfg],
  );

  const ringRefs = useRef<Array<THREE.Mesh | null>>([]);
  const flashRef = useRef<THREE.Sprite>(null);
  const primaryBeamOuterRef = useRef<THREE.Mesh>(null);
  const primaryBeamInnerRef = useRef<THREE.Mesh>(null);
  const sigilGroupRef = useRef<THREE.Group>(null);
  const knotGroupRef = useRef<THREE.Group>(null);
  const rayGroupRef = useRef<THREE.Group>(null);
  const motifGroupRef = useRef<THREE.Group>(null);
  const boltRefs = useRef<Array<THREE.Mesh | null>>([]);

  // Assets and compiled shaders are cached per variant/faction (see
  // getBurstAssets) so they are intentionally NOT disposed on unmount.

  // Drive the shared effect light instead of mounting a point light (mounting
  // one changes the scene light count and forces every standard shader to
  // recompile).
  useEffect(() => {
    const id = `burst:${spec.id}`;
    effectLightRegistry.set(id, {
      intensity: 0,
      color: palette.glow,
      position: [spec.x, spec.y + 1.25, spec.z],
      distance: 9,
    });
    return () => effectLightRegistry.clear(id);
  }, [spec.id, spec.x, spec.y, spec.z, palette.glow]);

  useFrame(() => {
    const now = performance.now();
    const elapsed = Math.max(0, (now - spec.startedAt) / 1000);
    const duration = spec.duration / 1000;
    const progress = clamp01(elapsed / duration);
    const fadeIn = Math.min(1, elapsed / 0.045);

    const positionArray = assets.positions.array as Float32Array;
    const sizeArray = assets.sizes.array as Float32Array;
    const alphaArray = assets.alphas.array as Float32Array;
    const seeds = assets.seeds;

    for (let i = 0; i < seeds.length; i += 1) {
      const seed = seeds[i]!;
      const t = elapsed - seed.delay;
      const index3 = i * 3;
      if (t < 0 || t >= seed.life) {
        alphaArray[i] = 0;
        sizeArray[i] = 0;
        continue;
      }
      const k = t / seed.life;
      const travel = (1 - Math.exp(-seed.drag * t)) / seed.drag;
      const angle = seed.swirl * t;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const horizontalX = seed.vx * cos - seed.vz * sin;
      const horizontalZ = seed.vx * sin + seed.vz * cos;
      positionArray[index3] = horizontalX * travel;
      positionArray[index3 + 1] = seed.vy * travel + 0.5 * seed.gravity * t * t + 0.08;
      positionArray[index3 + 2] = horizontalZ * travel;
      alphaArray[i] =
        Math.min(1, t / 0.055) * Math.pow(1 - k, 1.3) * (seed.life > 0.7 ? 1 : 0.9);
      sizeArray[i] = seed.size * (0.68 + 0.52 * (1 - k));
    }

    assets.positions.needsUpdate = true;
    assets.sizes.needsUpdate = true;
    assets.alphas.needsUpdate = true;

    if (camera instanceof THREE.PerspectiveCamera) {
      const pixelHeight = size.height * gl.getPixelRatio();
      const scale =
        pixelHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      assets.particleMaterial.uniforms.uScale!.value = scale;
    }

    assets.ringMaterials.forEach((material, index) => {
      const start = index * 0.07;
      const ringDuration = duration * 0.6;
      const k = (elapsed - start) / ringDuration;
      if (k < 0 || k > 1) {
        material.opacity = 0;
        return;
      }
      material.opacity = Math.pow(1 - k, 1.35) * 0.92;
      const scale = cfg.ringRadius * (0.14 + 0.86 * easeOutCubic(k));
      ringRefs.current[index]?.scale.setScalar(scale);
    });

    const flashK = clamp01(progress * 1.8);
    assets.flashMaterial.opacity = Math.pow(1 - flashK, 2) * 0.97;
    const flashScale =
      cfg.flashSize * (0.45 + 1.15 * easeOutCubic(clamp01(progress * 4)));
    flashRef.current?.scale.set(flashScale, flashScale, 1);

    const beamFade = Math.pow(1 - progress, 1.15) * fadeIn;
    assets.beamOuterMaterial.opacity = 0.3 * beamFade;
    assets.beamInnerMaterial.opacity = 0.56 * beamFade;
    const beamGrow = 0.5 + 0.5 * easeOutCubic(clamp01(progress * 4.5));
    const beamPulse = 0.86 + Math.sin(elapsed * 20 + spec.x) * 0.06;
    primaryBeamOuterRef.current?.scale.set(
      cfg.beamRadius * beamGrow * beamPulse,
      cfg.beamHeight,
      cfg.beamRadius * beamGrow * beamPulse,
    );
    primaryBeamInnerRef.current?.scale.set(
      cfg.beamRadius * 0.34 * beamGrow,
      cfg.beamHeight * 0.98,
      cfg.beamRadius * 0.34 * beamGrow,
    );

    assets.sigilMaterial.opacity =
      Math.min(1, elapsed / 0.1) * Math.pow(1 - progress, 1.05) * 0.75;
    if (sigilGroupRef.current) {
      const scale = 0.72 + 0.36 * easeOutCubic(clamp01(progress * 3));
      sigilGroupRef.current.scale.setScalar(scale);
      sigilGroupRef.current.rotation.y = elapsed * 0.62;
    }

    if (assets.knotMaterial && assets.knotGeometry && knotGroupRef.current) {
      assets.knotMaterial.opacity =
        Math.min(1, elapsed / 0.1) * Math.pow(1 - progress, 1.25) * 0.8;
      const scale =
        (0.35 + 1.1 * easeOutCubic(clamp01(progress * 3))) * (cfg.ringRadius / 2.2);
      knotGroupRef.current.scale.setScalar(scale);
      knotGroupRef.current.rotation.y = elapsed * 2.35;
    }

    if (assets.rayMaterial && assets.rayGeometry && rayGroupRef.current) {
      assets.rayMaterial.opacity =
        Math.min(1, elapsed / 0.08) * Math.pow(1 - progress, 1.35) * 0.65;
      const scale =
        (0.4 + 1.05 * easeOutCubic(clamp01(progress * 3.2))) * (cfg.ringRadius / 2.2);
      rayGroupRef.current.scale.setScalar(scale);
      rayGroupRef.current.rotation.y = elapsed * 1.9;
    }

    if (assets.lightningMaterial && assets.lightningGeometries.length > 0) {
      assets.lightningMaterial.opacity = fadeIn * Math.pow(1 - progress, 0.7) * 0.95;
      boltRefs.current.forEach((mesh, index) => {
        if (!mesh) return;
        mesh.visible =
          progress < 0.94 && Math.sin(now * 0.042 + index * 2.1 + elapsed * 5) > -0.32;
      });
    }

    if (assets.mandalaMaterial && motifGroupRef.current) {
      assets.mandalaMaterial.opacity =
        Math.min(1, elapsed / 0.1) * Math.pow(1 - progress, 1.2) * 0.85;
      motifGroupRef.current.rotation.y = elapsed * 1.1;
      motifGroupRef.current.scale.setScalar(
        (0.45 + 0.85 * easeOutCubic(clamp01(progress * 3.2))) * (cfg.ringRadius / 2.2),
      );
    }
    if (assets.clawMaterial && motifGroupRef.current) {
      assets.clawMaterial.opacity =
        Math.min(1, elapsed / 0.08) * Math.pow(1 - progress, 1.35) * 0.9;
      motifGroupRef.current.rotation.y = elapsed * 2.2;
      motifGroupRef.current.scale.setScalar(
        (0.5 + 0.8 * easeOutCubic(clamp01(progress * 3.5))) * (cfg.ringRadius / 2.2),
      );
    }
    if (assets.flameMaterial && motifGroupRef.current) {
      assets.flameMaterial.opacity =
        Math.min(1, elapsed / 0.08) * Math.pow(1 - progress, 1.15) * 0.9;
      motifGroupRef.current.rotation.y = elapsed * 1.5;
      motifGroupRef.current.scale.setScalar(
        (0.55 + 0.7 * easeOutCubic(clamp01(progress * 3.2))) * (cfg.ringRadius / 2.2),
      );
    }

    effectLightRegistry.set(`burst:${spec.id}`, {
      intensity:
        cfg.lightIntensity *
        Math.min(1, elapsed / 0.035) *
        Math.pow(1 - Math.min(1, progress * 1.55), 2),
      color: palette.glow,
      position: [spec.x, spec.y + 1.25, spec.z],
      distance: 9,
    });
  });

  return (
    <group position={[spec.x, spec.y, spec.z]}>
      <points
        geometry={assets.particleGeometry}
        material={assets.particleMaterial}
        frustumCulled={false}
      />

      {assets.ringMaterials.map((material, index) => (
        <mesh
          key={index}
          ref={(element) => {
            ringRefs.current[index] = element;
          }}
          geometry={assets.ringGeometry}
          material={material}
          position={[0, 0.045 + index * 0.014, 0]}
          frustumCulled={false}
        />
      ))}

      <sprite
        ref={flashRef}
        material={assets.flashMaterial}
        position={[0, cfg.flashY, 0]}
      />

      <mesh
        ref={primaryBeamOuterRef}
        geometry={assets.beamGeometry}
        material={assets.beamOuterMaterial}
        position={[0, cfg.beamHeight / 2, 0]}
        scale={[cfg.beamRadius, cfg.beamHeight, cfg.beamRadius]}
        frustumCulled={false}
      />
      <mesh
        ref={primaryBeamInnerRef}
        geometry={assets.beamGeometry}
        material={assets.beamInnerMaterial}
        position={[0, cfg.beamHeight / 2, 0]}
        scale={[cfg.beamRadius * 0.34, cfg.beamHeight * 0.98, cfg.beamRadius * 0.34]}
        frustumCulled={false}
      />

      {cfg.extraBeams
        ? EXTRA_BEAM_POSITIONS.map(([x, z], index) => (
            <mesh
              key={index}
              geometry={assets.beamGeometry}
              material={assets.beamOuterMaterial}
              position={[x, cfg.beamHeight * 0.42, z]}
              scale={[
                cfg.beamRadius * 0.55,
                cfg.beamHeight * 0.84,
                cfg.beamRadius * 0.55,
              ]}
              frustumCulled={false}
            />
          ))
        : null}

      <group ref={sigilGroupRef} position={[0, 0.06, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={assets.sigilMaterial}>
          <planeGeometry args={[cfg.sigilSize, cfg.sigilSize]} />
        </mesh>
      </group>

      {assets.knotGeometry && assets.knotMaterial ? (
        <group ref={knotGroupRef}>
          <mesh
            geometry={assets.knotGeometry}
            material={assets.knotMaterial}
            rotation={[Math.PI / 2, 0, 0]}
          />
        </group>
      ) : null}

      {assets.rayGeometry && assets.rayMaterial ? (
        <group ref={rayGroupRef} position={[0, 0.14, 0]}>
          {Array.from({ length: 10 }, (_, index) => {
            const angle = (index / 10) * Math.PI * 2;
            const length = (index % 2 === 0 ? 1.15 : 0.78) * cfg.ringRadius * 0.82;
            return (
              <mesh
                key={index}
                geometry={assets.rayGeometry!}
                material={assets.rayMaterial!}
                rotation={[0, angle, 0]}
                scale={[1, 1, length]}
              />
            );
          })}
        </group>
      ) : null}

      {assets.lightningGeometries.map((geometry, index) => (
        <mesh
          key={index}
          ref={(element) => {
            boltRefs.current[index] = element;
          }}
          geometry={geometry}
          material={assets.lightningMaterial!}
        />
      ))}

      {assets.mandalaGeometry && assets.mandalaMaterial ? (
        <group ref={motifGroupRef}>
          {[0, 1, 2].map((index) => (
            <mesh
              key={index}
              geometry={assets.mandalaGeometry!}
              material={assets.mandalaMaterial!}
              rotation={[Math.PI / 2 + index * 0.35, index * 0.6, 0]}
              scale={1 - index * 0.16}
            />
          ))}
        </group>
      ) : null}

      {assets.clawGeometry && assets.clawMaterial ? (
        <group ref={motifGroupRef}>
          {[-0.55, 0, 0.55].map((offset, index) => (
            <mesh
              key={index}
              geometry={assets.clawGeometry!}
              material={assets.clawMaterial!}
              position={[offset, cfg.beamHeight * 0.35, 0]}
              rotation={[0.25, 0, 0.25 + index * 0.16]}
            />
          ))}
        </group>
      ) : null}

      {assets.flameGeometry && assets.flameMaterial ? (
        <group ref={motifGroupRef}>
          {[0, 1, 2, 3].map((index) => {
            const angle = (index / 4) * Math.PI * 2;
            return (
              <mesh
                key={index}
                geometry={assets.flameGeometry!}
                material={assets.flameMaterial!}
                position={[
                  Math.cos(angle) * cfg.ringRadius * 0.42,
                  cfg.flashY,
                  Math.sin(angle) * cfg.ringRadius * 0.42,
                ]}
                rotation={[Math.sin(angle) * 0.35, 0, -Math.cos(angle) * 0.35]}
              />
            );
          })}
        </group>
      ) : null}
    </group>
  );
}
