import * as THREE from 'three';
import {
  FACTIONS,
  FACTION_ORDER,
  type FactionId,
  type FactionPalette,
} from '../../config/factions';
import { createParticleTexture } from '../textures';
import type { StatusEffectType } from '../../game/status/statusConfig';

const TOKEN_STATUS_COLORS: Partial<Record<StatusEffectType, string>> = {
  luckHex: '#ff6b7a',
  twistingHex: '#d946ef',
  disabledOneTurn: '#94a3b8',
  mjolnirFlight: '#5fe0ff',
  sharedTileProtection: '#ffe08a',
};

export type TokenStatusMaterialType =
  | 'luckHex'
  | 'twistingHex'
  | 'disabledOneTurn'
  | 'mjolnirFlight'
  | 'sharedTileProtection';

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

export interface TokenAssets {
  geometries: TokenGeometries;
  baseMaterial: THREE.MeshStandardMaterial;
  hitMaterial: THREE.MeshBasicMaterial;
  glowTexture: THREE.Texture;
  statusMaterials: Record<TokenStatusMaterialType, THREE.MeshBasicMaterial>;
  ringTargetMaterial: THREE.MeshBasicMaterial;
  ringTargetSelectedMaterial: THREE.MeshBasicMaterial;
  factions: Record<FactionId, TokenMaterials>;
}

const CAPE_COLORS: Record<FactionId, string> = {
  doom: '#071f16',
  scarlet: '#2a0611',
  thor: '#061734',
  sentry: '#9c6d1f',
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
  const glowTexture = createParticleTexture(64);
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
    hit: new THREE.CylinderGeometry(0.36, 0.36, 1.2, 12),
    markerHit: new THREE.CylinderGeometry(0.5, 0.5, 1.9, 12),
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
  const hitMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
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
    disabledOneTurn: statusMaterial(TOKEN_STATUS_COLORS.disabledOneTurn!),
    mjolnirFlight: statusMaterial(TOKEN_STATUS_COLORS.mjolnirFlight!),
    sharedTileProtection: statusMaterial(TOKEN_STATUS_COLORS.sharedTileProtection!),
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

  return {
    geometries,
    baseMaterial,
    hitMaterial,
    glowTexture,
    statusMaterials,
    ringTargetMaterial,
    ringTargetSelectedMaterial,
    factions,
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
  assets.glowTexture.dispose();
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
}
