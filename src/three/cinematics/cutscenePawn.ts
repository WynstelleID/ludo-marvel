import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { FactionId } from '../../config/factions';
import type { FigurePart, TokenAssets } from '../tokens/tokenAssets';
import type { CutsceneTarget } from './cutsceneTargets';

export interface PawnMaterials {
  base: THREE.MeshStandardMaterial;
  body: THREE.MeshStandardMaterial;
  armor: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  cape: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
}

export type PawnMaterialKey = keyof PawnMaterials;

export interface PawnColorEntry {
  color: THREE.Color;
  emissive: THREE.Color;
  emissiveIntensity: number;
}

export type PawnColorSnapshot = Record<PawnMaterialKey, PawnColorEntry>;

const PAWN_KEYS: PawnMaterialKey[] = [
  'base',
  'body',
  'armor',
  'accent',
  'glow',
  'cape',
  'skin',
];

export interface CutscenePawnInstance {
  parts: FigurePart[];
  materials: PawnMaterials;
  dispose: () => void;
}

/**
 * Creates a cutscene-local copy of a hero figure with its own material clones.
 * Scenes can recolor, darken, or flash one pawn without touching the shared
 * token assets used by the player's board pawns.
 */
export function createCutscenePawn(
  assets: TokenAssets,
  factionId: FactionId,
): CutscenePawnInstance {
  const source = assets.factions[factionId];
  const materials: PawnMaterials = {
    base: assets.baseMaterial.clone(),
    body: source.body.clone(),
    armor: source.armor.clone(),
    accent: source.accent.clone(),
    glow: source.glow.clone(),
    cape: source.cape.clone(),
    skin: source.skin.clone(),
  };

  const mapping = new Map<THREE.Material, PawnMaterials[PawnMaterialKey]>();
  mapping.set(assets.baseMaterial, materials.base);
  mapping.set(source.body, materials.body);
  mapping.set(source.armor, materials.armor);
  mapping.set(source.accent, materials.accent);
  mapping.set(source.glow, materials.glow);
  mapping.set(source.cape, materials.cape);
  mapping.set(source.skin, materials.skin);

  const parts = assets.figures[factionId].map((part) => ({
    ...part,
    material: mapping.get(part.material) ?? part.material,
  }));

  return {
    parts,
    materials,
    dispose: () => {
      for (const key of PAWN_KEYS) materials[key].dispose();
    },
  };
}

export function snapshotPawnColors(instance: CutscenePawnInstance): PawnColorSnapshot {
  const snapshot = {} as PawnColorSnapshot;
  for (const key of PAWN_KEYS) {
    const material = instance.materials[key];
    snapshot[key] = {
      color: material.color.clone(),
      emissive: material.emissive.clone(),
      emissiveIntensity: material.emissiveIntensity,
    };
  }
  return snapshot;
}

const BLACK = new THREE.Color('#000000');

/**
 * Blends every material of a pawn toward a flat tint (amount 0-1). Used by
 * Sentry to turn a target completely black and restore its colors afterwards,
 * and by other heroes to flash a pawn in their own palette.
 */
export function applyPawnTint(
  instance: CutscenePawnInstance,
  snapshot: PawnColorSnapshot,
  tint: THREE.Color,
  amount: number,
): void {
  const t = Math.max(0, Math.min(1, amount));
  for (const key of PAWN_KEYS) {
    const material = instance.materials[key];
    const base = snapshot[key];
    material.color.lerpColors(base.color, tint, t);
    material.emissive.lerpColors(base.emissive, BLACK, t);
    material.emissiveIntensity = base.emissiveIntensity * (1 - t);
  }
}

export function useCutscenePawn(
  assets: TokenAssets,
  factionId: FactionId,
): CutscenePawnInstance {
  const instance = useMemo(
    () => createCutscenePawn(assets, factionId),
    [assets, factionId],
  );
  useEffect(() => () => instance.dispose(), [instance]);
  return instance;
}

/** One cloned pawn per cutscene target, built from its real faction. */
export function useCutscenePawns(
  assets: TokenAssets,
  targets: CutsceneTarget[],
): CutscenePawnInstance[] {
  const instances = useMemo(
    () =>
      targets.map((target: CutsceneTarget) =>
        createCutscenePawn(assets, target.factionId),
      ),
    [assets, targets],
  );
  useEffect(
    () => () => {
      for (const instance of instances) instance.dispose();
    },
    [instances],
  );
  return instances;
}
