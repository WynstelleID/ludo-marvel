import * as THREE from 'three';
import { createParticleTexture, createSigilTexture, type SigilKind } from './textures';

/**
 * Shared module-level texture caches.
 *
 * Effects (FactionBurst, SelectionAura), the board sigils, the tokens and the
 * die all previously created their own small canvas textures on mount and
 * disposed them on unmount. Repeatedly drawing canvases and uploading new GPU
 * textures during gameplay caused frame hitches (captures, skills, dice rolls)
 * and needless resource churn. These textures are small and static, so they
 * are created once per unique key and kept for the lifetime of the page.
 */
const particleCache = new Map<number, THREE.CanvasTexture>();
const sigilCache = new Map<string, THREE.CanvasTexture>();

export function getSharedParticleTexture(size = 64): THREE.CanvasTexture {
  const existing = particleCache.get(size);
  if (existing) return existing;
  const texture = createParticleTexture(size);
  particleCache.set(size, texture);
  return texture;
}

export function getSharedSigilTexture(
  sigil: SigilKind,
  primary: string,
  accent: string,
): THREE.CanvasTexture {
  const key = `${sigil}|${primary}|${accent}`;
  const existing = sigilCache.get(key);
  if (existing) return existing;
  const texture = createSigilTexture(sigil, primary, accent);
  sigilCache.set(key, texture);
  return texture;
}
