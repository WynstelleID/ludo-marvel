import * as THREE from 'three';

/**
 * Pick metadata attached to invisible hit volumes through `mesh.userData`.
 *
 * Values are in the mesh's local units (city squares) and are scaled by the
 * mesh's world matrix before scoring, so hover/selection scaling stays exact.
 */
export interface PickMeta {
  /** Non-empty identifier marks the mesh as aim-pickable. */
  pickId: string;
  /** Cylinder radius in local units. */
  pickRadius: number;
  /** Half of the cylinder height in local units. */
  pickHalfHeight: number;
}

const _axisBottom = new THREE.Vector3();
const _axisTop = new THREE.Vector3();
const _pointOnRay = new THREE.Vector3();
const _center = new THREE.Vector3();
const _scale = new THREE.Vector3();

/** Squared distance from a ray to a vertical segment (a pick cylinder's axis). */
export function rayDistanceSqToVerticalAxis(
  ray: THREE.Ray,
  x: number,
  z: number,
  centerY: number,
  halfHeight: number,
): number {
  _axisBottom.set(x, centerY - halfHeight, z);
  _axisTop.set(x, centerY + halfHeight, z);
  return ray.distanceSqToSegment(_axisBottom, _axisTop, _pointOnRay);
}

function readPickMeta(object: THREE.Object3D): {
  id: string;
  x: number;
  z: number;
  centerY: number;
  radius: number;
  halfHeight: number;
} | null {
  const meta = object.userData as Partial<PickMeta>;
  if (!meta.pickId || !meta.pickRadius || !meta.pickHalfHeight) return null;
  object.updateWorldMatrix(true, false);
  _center.setFromMatrixPosition(object.matrixWorld);
  _scale.setFromMatrixScale(object.matrixWorld);
  return {
    id: meta.pickId,
    x: _center.x,
    z: _center.z,
    centerY: _center.y,
    radius: meta.pickRadius * _scale.x,
    halfHeight: meta.pickHalfHeight * _scale.y,
  };
}

/**
 * Re-orders raycast intersections so the pick target the cursor is aimed at
 * comes first.
 *
 * Tokens use wide invisible hit cylinders so they are easy to tap. In a 3D
 * perspective view a nearer token's cylinder can graze the ray before the
 * token the player actually clicked — even when that token is clearly behind
 * or beside it. Picking by ray distance then attributes the click to the
 * nearer token (often a rival's, which swallows the click) instead of the one
 * under the cursor.
 *
 * Each pickable hit is scored by the normalized distance between the ray and
 * the target's vertical axis: lower means the cursor is closer to the centre
 * of that target. Camera distance only breaks ties. Hits without pick metadata
 * (such as the board click plane) keep their relative distance order and are
 * placed after all pickable targets, so a visible token always wins over the
 * board underneath it.
 */
export function sortPickIntersections<T extends THREE.Intersection>(
  hits: T[],
  ray: THREE.Ray,
): T[] {
  if (hits.length < 2) return hits;

  const pickable: Array<{ hit: T; offsetSq: number; distance: number }> = [];
  const others: T[] = [];

  for (const hit of hits) {
    const meta = readPickMeta(hit.object);
    if (!meta) {
      others.push(hit);
      continue;
    }
    const offsetSq =
      rayDistanceSqToVerticalAxis(ray, meta.x, meta.z, meta.centerY, meta.halfHeight) /
      (meta.radius * meta.radius);
    pickable.push({ hit, offsetSq, distance: hit.distance });
  }

  if (pickable.length === 0) return hits;

  pickable.sort((a, b) => a.offsetSq - b.offsetSq || a.distance - b.distance);
  return [...pickable.map((entry) => entry.hit), ...others];
}
