import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  FACTIONS,
  FACTION_ORDER,
  type FactionId,
  type FactionPalette,
} from '../../config/factions';
import { getSharedParticleTexture } from '../textureCache';
import type { StatusEffectType } from '../../game/status/statusConfig';

const TOKEN_STATUS_COLORS: Partial<Record<StatusEffectType, string>> = {
  luckHex: '#ff6b7a',
  twistingHex: '#d946ef',
  stunned: '#7dd3fc',
  mjolnirFlight: '#5fe0ff',
  sharedTileProtection: '#ffe08a',
  stompShield: '#c9b8ff',
  chained: '#ff8a3c',
  disarmed: '#b9e0ff',
};

export type TokenStatusMaterialType =
  | 'luckHex'
  | 'twistingHex'
  | 'stunned'
  | 'mjolnirFlight'
  | 'sharedTileProtection'
  | 'stompShield'
  | 'chained'
  | 'disarmed';

export const TOKEN_HIT_RADIUS = 0.36;
export const TOKEN_HIT_HEIGHT = 1.2;
export const TOKEN_HIT_CENTER_Y = 0.61;
export const MARKER_HIT_RADIUS = 0.5;
export const MARKER_HIT_HEIGHT = 1.9;
export const MARKER_HIT_CENTER_Y = 0.94;

export interface TokenGeometries {
  base: THREE.CylinderGeometry;
  baseTrim: THREE.TorusGeometry;
  hips: THREE.CylinderGeometry;
  torso: THREE.CapsuleGeometry;
  shoulder: THREE.SphereGeometry;
  arm: THREE.CapsuleGeometry;
  hand: THREE.SphereGeometry;
  neck: THREE.CylinderGeometry;
  head: THREE.SphereGeometry;
  hood: THREE.SphereGeometry;
  hoodPeak: THREE.ConeGeometry;
  mask: THREE.BoxGeometry;
  eye: THREE.BoxGeometry;
  crownBand: THREE.TorusGeometry;
  crownSpike: THREE.ConeGeometry;
  wing: THREE.ConeGeometry;
  halo: THREE.TorusGeometry;
  cape: THREE.ConeGeometry;
  gem: THREE.OctahedronGeometry;
  orb: THREE.SphereGeometry;
  ring: THREE.RingGeometry;
  ringOuter: THREE.RingGeometry;
  hit: THREE.CylinderGeometry;
  markerHit: THREE.CylinderGeometry;
  glowPlane: THREE.PlaneGeometry;
  markerBeam: THREE.CylinderGeometry;
}

export interface TokenMaterials {
  body: THREE.MeshStandardMaterial;
  armor: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  cape: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  ringActive: THREE.MeshBasicMaterial;
  ringMovable: THREE.MeshBasicMaterial;
  ringSelected: THREE.MeshBasicMaterial;
  glowPlane: THREE.MeshBasicMaterial;
  beam: THREE.MeshBasicMaterial;
}

export interface FigurePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
}

export interface TokenAssets {
  geometries: TokenGeometries;
  baseMaterial: THREE.MeshStandardMaterial;
  hitMaterial: THREE.MeshBasicMaterial;
  glowTexture: THREE.Texture;
  statusMaterials: Record<TokenStatusMaterialType, THREE.MeshBasicMaterial>;
  ringTargetMaterial: THREE.MeshBasicMaterial;
  ringTargetSelectedMaterial: THREE.MeshBasicMaterial;
  factions: Record<FactionId, TokenMaterials>;
  /**
   * Pre-merged hero figure geometry per faction, grouped by material. Each
   * faction's ~19 individual part meshes are merged into 5-7 meshes so every
   * token costs a handful of draw calls instead of ~20.
   */
  figures: Record<FactionId, FigurePart[]>;
}

interface FigurePartSpec {
  geometry: keyof TokenGeometries;
  material: keyof TokenMaterials | 'base';
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

function figurePartSpecs(factionId: FactionId): FigurePartSpec[] {
  const isDoom = factionId === 'doom';
  const isScarlet = factionId === 'scarlet';
  const isThor = factionId === 'thor';
  const isSentry = factionId === 'sentry';
  const shoulderScale = isThor || isSentry ? 1.15 : 1;
  const parts: FigurePartSpec[] = [
    {
      geometry: 'base',
      material: 'base',
      position: [0, 0.065, 0],
      castShadow: true,
      receiveShadow: true,
    },
    { geometry: 'baseTrim', material: 'accent', position: [0, 0.137, 0] },
    { geometry: 'hips', material: 'body', position: [0, 0.2, 0], castShadow: true },
    {
      geometry: 'cape',
      material: 'cape',
      position: [0, 0.56, -0.035],
      scale: [1, 1, isSentry ? 0.9 : 0.78],
      castShadow: true,
    },
    { geometry: 'torso', material: 'body', position: [0, 0.5, 0], castShadow: true },
    {
      geometry: 'shoulder',
      material: 'armor',
      position: [-0.195, 0.675, 0],
      scale: [shoulderScale, shoulderScale, shoulderScale],
      castShadow: true,
    },
    {
      geometry: 'shoulder',
      material: 'armor',
      position: [0.195, 0.675, 0],
      scale: [shoulderScale, shoulderScale, shoulderScale],
      castShadow: true,
    },
    {
      geometry: 'arm',
      material: isScarlet ? 'body' : 'armor',
      position: [-0.255, 0.525, 0.025],
      rotation: [0, 0, -0.16],
      castShadow: true,
    },
    {
      geometry: 'arm',
      material: isScarlet ? 'body' : 'armor',
      position: [0.255, 0.525, 0.025],
      rotation: [0, 0, 0.16],
      castShadow: true,
    },
    {
      geometry: 'hand',
      material: isScarlet ? 'skin' : 'armor',
      position: [-0.286, 0.41, 0.04],
      castShadow: true,
    },
    {
      geometry: 'hand',
      material: isScarlet ? 'skin' : 'armor',
      position: [0.286, 0.41, 0.04],
      castShadow: true,
    },
    {
      geometry: 'neck',
      material: isScarlet ? 'skin' : 'armor',
      position: [0, 0.8, 0],
    },
  ];

  if (isDoom) {
    parts.push(
      {
        geometry: 'hood',
        material: 'body',
        position: [0, 0.93, -0.03],
        scale: [1.08, 1.04, 1.08],
        castShadow: true,
      },
      {
        geometry: 'head',
        material: 'armor',
        position: [0, 0.925, 0.02],
        scale: [0.94, 0.94, 0.94],
        castShadow: true,
      },
      { geometry: 'hoodPeak', material: 'body', position: [0, 1.09, -0.05] },
      {
        geometry: 'mask',
        material: 'armor',
        position: [0, 0.925, 0.132],
        castShadow: true,
      },
      { geometry: 'eye', material: 'glow', position: [-0.04, 0.945, 0.159] },
      { geometry: 'eye', material: 'glow', position: [0.04, 0.945, 0.159] },
      {
        geometry: 'gem',
        material: 'glow',
        position: [0, 0.62, 0.16],
        scale: [1, 1, 0.6],
      },
    );
  }

  if (isScarlet) {
    parts.push(
      {
        geometry: 'head',
        material: 'skin',
        position: [0, 0.935, 0.02],
        castShadow: true,
      },
      {
        geometry: 'hood',
        material: 'body',
        position: [0, 0.965, -0.05],
        scale: [1.08, 1.02, 1.05],
        castShadow: true,
      },
      { geometry: 'crownBand', material: 'accent', position: [0, 1.075, 0] },
      {
        geometry: 'crownSpike',
        material: 'accent',
        position: [-0.115, 1.155, 0],
        rotation: [0, 0, 0.16],
      },
      {
        geometry: 'crownSpike',
        material: 'accent',
        position: [0, 1.17, 0],
        scale: [1, 1.25, 1],
      },
      {
        geometry: 'crownSpike',
        material: 'accent',
        position: [0.115, 1.155, 0],
        rotation: [0, 0, -0.16],
      },
      {
        geometry: 'gem',
        material: 'glow',
        position: [0, 0.63, 0.16],
        scale: [0.85, 0.85, 0.6],
      },
      { geometry: 'orb', material: 'glow', position: [-0.29, 0.42, 0.08] },
      { geometry: 'orb', material: 'glow', position: [0.29, 0.42, 0.08] },
    );
  }

  if (isThor) {
    parts.push(
      {
        geometry: 'head',
        material: 'armor',
        position: [0, 0.94, 0],
        scale: [1.04, 1.02, 1.02],
        castShadow: true,
      },
      { geometry: 'eye', material: 'glow', position: [-0.044, 0.952, 0.14] },
      { geometry: 'eye', material: 'glow', position: [0.044, 0.952, 0.14] },
      {
        geometry: 'wing',
        material: 'armor',
        position: [-0.195, 1.065, -0.005],
        rotation: [0, 0, 0.68],
        castShadow: true,
      },
      {
        geometry: 'wing',
        material: 'armor',
        position: [0.195, 1.065, -0.005],
        rotation: [0, 0, -0.68],
        castShadow: true,
      },
      {
        geometry: 'gem',
        material: 'glow',
        position: [0, 0.62, 0.16],
        scale: [0.9, 0.9, 0.55],
      },
    );
  }

  if (isSentry) {
    parts.push(
      {
        geometry: 'head',
        material: 'armor',
        position: [0, 0.94, 0],
        scale: [1.02, 1.0, 1.0],
        castShadow: true,
      },
      { geometry: 'eye', material: 'glow', position: [-0.044, 0.955, 0.14] },
      { geometry: 'eye', material: 'glow', position: [0.044, 0.955, 0.14] },
      {
        geometry: 'halo',
        material: 'glow',
        position: [0, 1.19, 0],
        rotation: [0.18, 0, 0.12],
      },
      {
        geometry: 'gem',
        material: 'glow',
        position: [0, 0.63, 0.16],
        scale: [1, 1, 0.6],
      },
    );
  }

  if (factionId === 'strange') {
    parts.push(
      {
        geometry: 'head',
        material: 'skin',
        position: [0, 0.935, 0.02],
        castShadow: true,
      },
      {
        geometry: 'hood',
        material: 'cape',
        position: [0, 0.965, -0.05],
        scale: [1.07, 1.02, 1.04],
        castShadow: true,
      },
      { geometry: 'crownBand', material: 'accent', position: [0, 1.07, 0] },
      { geometry: 'gem', material: 'glow', position: [0, 0.63, 0.16] },
      { geometry: 'orb', material: 'glow', position: [-0.29, 0.44, 0.08] },
      { geometry: 'orb', material: 'glow', position: [0.29, 0.44, 0.08] },
    );
  }

  if (factionId === 'blackpanther') {
    parts.push(
      {
        geometry: 'head',
        material: 'armor',
        position: [0, 0.94, 0],
        scale: [1.03, 1.0, 1.0],
        castShadow: true,
      },
      { geometry: 'eye', material: 'glow', position: [-0.044, 0.955, 0.14] },
      { geometry: 'eye', material: 'glow', position: [0.044, 0.955, 0.14] },
      {
        geometry: 'wing',
        material: 'armor',
        position: [-0.2, 1.09, -0.005],
        rotation: [0, 0, 0.62],
        scale: [0.85, 0.85, 0.85],
        castShadow: true,
      },
      {
        geometry: 'wing',
        material: 'armor',
        position: [0.2, 1.09, -0.005],
        rotation: [0, 0, -0.62],
        scale: [0.85, 0.85, 0.85],
        castShadow: true,
      },
      {
        geometry: 'gem',
        material: 'glow',
        position: [0, 0.64, 0.16],
        scale: [0.9, 0.9, 0.6],
      },
    );
  }

  if (factionId === 'ghostrider') {
    parts.push(
      {
        geometry: 'head',
        material: 'armor',
        position: [0, 0.94, 0],
        scale: [1.04, 1.02, 1.02],
        castShadow: true,
      },
      {
        geometry: 'hood',
        material: 'cape',
        position: [0, 0.97, -0.06],
        scale: [1.09, 1.03, 1.05],
        castShadow: true,
      },
      { geometry: 'eye', material: 'glow', position: [-0.046, 0.95, 0.145] },
      { geometry: 'eye', material: 'glow', position: [0.046, 0.95, 0.145] },
      {
        geometry: 'crownSpike',
        material: 'glow',
        position: [-0.11, 1.16, -0.02],
        rotation: [0, 0, 0.22],
      },
      {
        geometry: 'crownSpike',
        material: 'glow',
        position: [0, 1.2, -0.02],
        scale: [1, 1.2, 1],
      },
      {
        geometry: 'crownSpike',
        material: 'glow',
        position: [0.11, 1.16, -0.02],
        rotation: [0, 0, -0.22],
      },
      { geometry: 'gem', material: 'glow', position: [0, 0.63, 0.16] },
    );
  }

  if (factionId === 'storm') {
    parts.push(
      {
        geometry: 'head',
        material: 'skin',
        position: [0, 0.935, 0.02],
        castShadow: true,
      },
      {
        geometry: 'crownBand',
        material: 'accent',
        position: [0, 1.06, 0],
      },
      {
        geometry: 'crownSpike',
        material: 'accent',
        position: [-0.11, 1.15, -0.01],
        rotation: [0, 0, 0.2],
        scale: [0.9, 0.9, 1.1],
      },
      {
        geometry: 'crownSpike',
        material: 'accent',
        position: [0.11, 1.15, -0.01],
        rotation: [0, 0, -0.2],
        scale: [0.9, 0.9, 1.1],
      },
      {
        geometry: 'halo',
        material: 'glow',
        position: [0, 1.2, 0],
        rotation: [0.12, 0, -0.08],
        scale: [0.95, 0.95, 0.95],
      },
      {
        geometry: 'gem',
        material: 'glow',
        position: [0, 0.63, 0.16],
        scale: [0.9, 0.9, 0.55],
      },
    );
  }

  return parts;
}

function buildFigureParts(
  factionId: FactionId,
  geometries: TokenGeometries,
  baseMaterial: THREE.MeshStandardMaterial,
  factions: Record<FactionId, TokenMaterials>,
): FigurePart[] {
  const materials = factions[factionId];
  const buckets = new Map<
    THREE.Material,
    { geometries: THREE.BufferGeometry[]; castShadow: boolean; receiveShadow: boolean }
  >();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler();
  const quaternion = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();

  for (const spec of figurePartSpecs(factionId)) {
    const source = geometries[spec.geometry];
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    position.fromArray(spec.position ?? [0, 0, 0]);
    euler.fromArray(spec.rotation ?? [0, 0, 0]);
    scale.fromArray(spec.scale ?? [1, 1, 1]);
    quaternion.setFromEuler(euler);
    matrix.compose(position, quaternion, scale);
    geometry.applyMatrix4(matrix);

    const material = spec.material === 'base' ? baseMaterial : materials[spec.material];
    const bucket = buckets.get(material) ?? {
      geometries: [],
      castShadow: false,
      receiveShadow: false,
    };
    bucket.geometries.push(geometry);
    if (spec.castShadow) bucket.castShadow = true;
    if (spec.receiveShadow) bucket.receiveShadow = true;
    buckets.set(material, bucket);
  }

  const parts: FigurePart[] = [];
  for (const [material, bucket] of buckets) {
    const merged =
      bucket.geometries.length === 1
        ? bucket.geometries[0]!
        : mergeGeometries(bucket.geometries, false);
    if (bucket.geometries.length > 1) {
      for (const geometry of bucket.geometries) geometry.dispose();
    }
    if (!merged) continue;
    parts.push({
      geometry: merged,
      material,
      castShadow: bucket.castShadow,
      receiveShadow: bucket.receiveShadow,
    });
  }
  return parts;
}

const CAPE_COLORS: Record<FactionId, string> = {
  doom: '#071f16',
  scarlet: '#2a0611',
  thor: '#061734',
  sentry: '#9c6d1f',
  strange: '#1b0f38',
  blackpanther: '#180420',
  ghostrider: '#1a0903',
  storm: '#141a28',
};

function createFactionMaterials(
  factionId: FactionId,
  palette: FactionPalette,
  glowTexture: THREE.Texture,
): TokenMaterials {
  const ring = (opacity: number) =>
    new THREE.MeshBasicMaterial({
      color: palette.accent,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });

  return {
    body: new THREE.MeshStandardMaterial({
      color: palette.primary,
      metalness: 0.46,
      roughness: 0.36,
      emissive: palette.deep,
      emissiveIntensity: 0.32,
    }),
    armor: new THREE.MeshStandardMaterial({
      color: palette.metal,
      metalness: 0.88,
      roughness: 0.23,
      emissive: palette.deep,
      emissiveIntensity: 0.2,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: palette.primary,
      metalness: 0.55,
      roughness: 0.26,
      emissive: palette.glow,
      emissiveIntensity: 0.72,
    }),
    glow: new THREE.MeshStandardMaterial({
      color: palette.accent,
      metalness: 0.2,
      roughness: 0.2,
      emissive: palette.glow,
      emissiveIntensity: 2.1,
    }),
    cape: new THREE.MeshStandardMaterial({
      color: CAPE_COLORS[factionId],
      metalness: factionId === 'sentry' ? 0.35 : 0.12,
      roughness: 0.66,
      emissive: factionId === 'sentry' ? palette.deep : palette.dark,
      emissiveIntensity: factionId === 'sentry' ? 0.32 : 0.2,
      side: THREE.DoubleSide,
    }),
    skin: new THREE.MeshStandardMaterial({
      color: '#d8a27c',
      metalness: 0.05,
      roughness: 0.62,
    }),
    ringActive: ring(0.32),
    ringMovable: ring(0.56),
    ringSelected: ring(0.78),
    glowPlane: new THREE.MeshBasicMaterial({
      map: glowTexture,
      color: palette.accent,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    beam: new THREE.MeshBasicMaterial({
      color: palette.accent,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  };
}

export function createTokenAssets(): TokenAssets {
  const glowTexture = getSharedParticleTexture(64);
  const geometries: TokenGeometries = {
    base: new THREE.CylinderGeometry(0.29, 0.33, 0.13, 24),
    baseTrim: new THREE.TorusGeometry(0.293, 0.018, 8, 28),
    hips: new THREE.CylinderGeometry(0.175, 0.205, 0.14, 12),
    torso: new THREE.CapsuleGeometry(0.155, 0.24, 4, 12),
    shoulder: new THREE.SphereGeometry(0.09, 12, 10),
    arm: new THREE.CapsuleGeometry(0.048, 0.15, 3, 8),
    hand: new THREE.SphereGeometry(0.05, 10, 8),
    neck: new THREE.CylinderGeometry(0.058, 0.07, 0.1, 10),
    head: new THREE.SphereGeometry(0.142, 16, 12),
    hood: new THREE.SphereGeometry(0.172, 16, 12),
    hoodPeak: new THREE.ConeGeometry(0.115, 0.22, 10),
    mask: new THREE.BoxGeometry(0.15, 0.115, 0.045),
    eye: new THREE.BoxGeometry(0.044, 0.017, 0.015),
    crownBand: new THREE.TorusGeometry(0.142, 0.02, 8, 22),
    crownSpike: new THREE.ConeGeometry(0.036, 0.17, 6),
    wing: new THREE.ConeGeometry(0.055, 0.25, 5),
    halo: new THREE.TorusGeometry(0.205, 0.021, 8, 30),
    cape: new THREE.ConeGeometry(0.3, 0.57, 10, 1, true, Math.PI * 0.5, Math.PI * 1.0),
    gem: new THREE.OctahedronGeometry(0.062, 0),
    orb: new THREE.SphereGeometry(0.052, 10, 8),
    ring: new THREE.RingGeometry(0.32, 0.43, 44),
    ringOuter: new THREE.RingGeometry(0.48, 0.5, 44),
    hit: new THREE.CylinderGeometry(
      TOKEN_HIT_RADIUS,
      TOKEN_HIT_RADIUS,
      TOKEN_HIT_HEIGHT,
      12,
    ),
    markerHit: new THREE.CylinderGeometry(
      MARKER_HIT_RADIUS,
      MARKER_HIT_RADIUS,
      MARKER_HIT_HEIGHT,
      12,
    ),
    glowPlane: new THREE.PlaneGeometry(1.35, 1.35),
    markerBeam: new THREE.CylinderGeometry(0.08, 0.26, 0.95, 16, 1, true),
  };
  geometries.baseTrim.rotateX(Math.PI / 2);
  geometries.crownBand.rotateX(Math.PI / 2);
  geometries.halo.rotateX(Math.PI / 2);
  geometries.ring.rotateX(-Math.PI / 2);
  geometries.ringOuter.rotateX(-Math.PI / 2);
  geometries.glowPlane.rotateX(-Math.PI / 2);

  const baseMaterial = new THREE.MeshStandardMaterial({
    color: '#0e1626',
    metalness: 0.82,
    roughness: 0.26,
    emissive: '#070d18',
    emissiveIntensity: 0.18,
  });
  // Invisible raycast-only hit volume. `visible: false` makes Three skip it
  // entirely in the render pass (no draw call, no fragment cost) while the
  // raycaster still intersects it for pointer events.
  const hitMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    visible: false,
  });
  const statusMaterial = (color: string) =>
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  const statusMaterials: Record<TokenStatusMaterialType, THREE.MeshBasicMaterial> = {
    luckHex: statusMaterial(TOKEN_STATUS_COLORS.luckHex!),
    twistingHex: statusMaterial(TOKEN_STATUS_COLORS.twistingHex!),
    stunned: statusMaterial(TOKEN_STATUS_COLORS.stunned!),
    mjolnirFlight: statusMaterial(TOKEN_STATUS_COLORS.mjolnirFlight!),
    sharedTileProtection: statusMaterial(TOKEN_STATUS_COLORS.sharedTileProtection!),
    stompShield: statusMaterial(TOKEN_STATUS_COLORS.stompShield!),
    chained: statusMaterial(TOKEN_STATUS_COLORS.chained!),
    disarmed: statusMaterial(TOKEN_STATUS_COLORS.disarmed!),
  };
  const ringTargetMaterial = new THREE.MeshBasicMaterial({
    color: '#ffd35c',
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const ringTargetSelectedMaterial = new THREE.MeshBasicMaterial({
    color: '#ff5d7a',
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  const factions = {} as Record<FactionId, TokenMaterials>;
  for (const factionId of FACTION_ORDER) {
    factions[factionId] = createFactionMaterials(
      factionId,
      FACTIONS[factionId].palette,
      glowTexture,
    );
  }

  const figures = {} as Record<FactionId, FigurePart[]>;
  for (const factionId of FACTION_ORDER) {
    figures[factionId] = buildFigureParts(factionId, geometries, baseMaterial, factions);
  }

  return {
    geometries,
    baseMaterial,
    hitMaterial,
    glowTexture,
    statusMaterials,
    ringTargetMaterial,
    ringTargetSelectedMaterial,
    factions,
    figures,
  };
}

export function disposeTokenAssets(assets: TokenAssets): void {
  assets.geometries.base.dispose();
  assets.geometries.baseTrim.dispose();
  assets.geometries.hips.dispose();
  assets.geometries.torso.dispose();
  assets.geometries.shoulder.dispose();
  assets.geometries.arm.dispose();
  assets.geometries.hand.dispose();
  assets.geometries.neck.dispose();
  assets.geometries.head.dispose();
  assets.geometries.hood.dispose();
  assets.geometries.hoodPeak.dispose();
  assets.geometries.mask.dispose();
  assets.geometries.eye.dispose();
  assets.geometries.crownBand.dispose();
  assets.geometries.crownSpike.dispose();
  assets.geometries.wing.dispose();
  assets.geometries.halo.dispose();
  assets.geometries.cape.dispose();
  assets.geometries.gem.dispose();
  assets.geometries.orb.dispose();
  assets.geometries.ring.dispose();
  assets.geometries.ringOuter.dispose();
  assets.geometries.hit.dispose();
  assets.geometries.markerHit.dispose();
  assets.geometries.glowPlane.dispose();
  assets.geometries.markerBeam.dispose();
  assets.baseMaterial.dispose();
  assets.hitMaterial.dispose();
  // assets.glowTexture is the shared cache texture: never dispose it.
  for (const material of Object.values(assets.statusMaterials)) material.dispose();
  assets.ringTargetMaterial.dispose();
  assets.ringTargetSelectedMaterial.dispose();
  for (const faction of Object.values(assets.factions)) {
    faction.body.dispose();
    faction.armor.dispose();
    faction.accent.dispose();
    faction.glow.dispose();
    faction.cape.dispose();
    faction.skin.dispose();
    faction.ringActive.dispose();
    faction.ringMovable.dispose();
    faction.ringSelected.dispose();
    faction.glowPlane.dispose();
    faction.beam.dispose();
  }
  for (const parts of Object.values(assets.figures)) {
    for (const part of parts) part.geometry.dispose();
  }
}
