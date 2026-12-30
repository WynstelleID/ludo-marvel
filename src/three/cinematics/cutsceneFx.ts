import * as THREE from 'three';
import { effectLightRegistry } from '../effects/effectLightRegistry';

export type Vec3 = [number, number, number];

export function additiveMaterial(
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

export function alphaMaterial(
  color: string,
  opacity: number,
  side: THREE.Side = THREE.DoubleSide,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side,
    toneMapped: false,
    fog: false,
  });
}

export function softSpriteMaterial(
  texture: THREE.Texture,
  color: string,
  opacity: number,
): THREE.SpriteMaterial {
  return new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A flat ring lying on the board surface (XZ plane). */
export function flatRingGeometry(
  inner: number,
  outer: number,
  segments = 64,
): THREE.RingGeometry {
  const geometry = new THREE.RingGeometry(inner, outer, segments);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/** A flat filled disc lying on the board surface. */
export function flatDiscGeometry(radius: number, segments = 48): THREE.CircleGeometry {
  const geometry = new THREE.CircleGeometry(radius, segments);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/**
 * Builds a jagged lightning path between two points. The returned points can
 * be fed into a TubeGeometry once and revealed by scaling a parent group, or
 * regenerated for flicker.
 */
export function buildBoltPoints(
  from: THREE.Vector3,
  to: THREE.Vector3,
  rand: () => number,
  jitter = 0.35,
  segments = 9,
): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  const dir = new THREE.Vector3().subVectors(to, from);
  const length = Math.max(0.001, dir.length());
  const axis = dir.clone().normalize();
  const side = new THREE.Vector3(0, 1, 0);
  if (Math.abs(axis.dot(side)) > 0.92) side.set(1, 0, 0);
  const right = new THREE.Vector3().crossVectors(axis, side).normalize();
  const up = new THREE.Vector3().crossVectors(axis, right).normalize();
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const point = from.clone().addScaledVector(dir, t);
    if (i > 0 && i < segments) {
      const falloff = Math.sin(Math.PI * t);
      point.addScaledVector(right, (rand() - 0.5) * jitter * length * 0.35 * falloff);
      point.addScaledVector(up, (rand() - 0.5) * jitter * length * 0.35 * falloff);
    }
    points.push(point);
  }
  return points;
}

export function tubeFromPoints(
  points: THREE.Vector3[],
  radius: number,
  tubularSegments = 28,
  radialSegments = 5,
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

/**
 * Builds a wavy chain/flame ribbon along +Y from 0 to 1 with wobble in X/Z.
 * Place it at the origin, rotate towards the target, and scale Y by distance.
 */
export function unitChainGeometry(radius: number, wobble = 0.12): THREE.TubeGeometry {
  const points: THREE.Vector3[] = [];
  const samples = 7;
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const taper = Math.sin(Math.PI * t);
    points.push(
      new THREE.Vector3(
        Math.sin(t * Math.PI * 4) * wobble * taper,
        t,
        Math.cos(t * Math.PI * 3) * wobble * 0.6 * taper,
      ),
    );
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 26, radius, 5, false);
}

const UP = new THREE.Vector3(0, 1, 0);
const _beamDir = new THREE.Vector3();

/**
 * Stretches a Y-aligned beam mesh (cylinder, box, cone) between two world
 * points. `thickness` scales the cross-section.
 */
export function positionBeam(
  mesh: THREE.Mesh,
  from: Vec3,
  to: Vec3,
  thickness = 1,
): void {
  _beamDir.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const length = Math.max(0.001, _beamDir.length());
  mesh.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
  mesh.scale.set(thickness, length, thickness);
  mesh.quaternion.setFromUnitVectors(UP, _beamDir.normalize());
}

export function setCutsceneLight(
  lightId: string,
  color: string,
  intensity: number,
  position: Vec3 = [0, 4.2, 0],
  distance = 26,
): void {
  effectLightRegistry.set(lightId, { intensity, color, position, distance });
}

export function clearCutsceneLight(lightId: string): void {
  effectLightRegistry.clear(lightId);
}

/** Disposes all geometries and materials in a flat asset bag. */
export function disposeFxAssets(assets: Record<string, unknown>): void {
  for (const value of Object.values(assets)) {
    if (value instanceof THREE.Material) value.dispose();
    else if (value instanceof THREE.BufferGeometry) value.dispose();
    else if (Array.isArray(value)) {
      for (const item of value) {
        if (item instanceof THREE.Material) item.dispose();
        else if (item instanceof THREE.BufferGeometry) item.dispose();
      }
    }
  }
}
