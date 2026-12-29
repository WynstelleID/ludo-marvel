import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { sortPickIntersections, type PickMeta } from './tokenPick';

function makeHit(
  pickId: string | null,
  position: [number, number, number],
  distance: number,
  radius = 0.36,
  halfHeight = 0.6,
): THREE.Intersection {
  const object = new THREE.Mesh();
  object.position.set(...position);
  if (pickId) {
    const meta: PickMeta = { pickId, pickRadius: radius, pickHalfHeight: halfHeight };
    object.userData = meta;
  }
  object.updateMatrixWorld(true);
  return {
    object,
    distance,
    point: new THREE.Vector3(),
  } as unknown as THREE.Intersection;
}

function rayThrough(
  targetX: number,
  targetY: number,
  targetZ: number,
  origin: THREE.Vector3,
) {
  const direction = new THREE.Vector3(targetX, targetY, targetZ).sub(origin).normalize();
  return new THREE.Ray(origin.clone(), direction);
}

describe('sortPickIntersections', () => {
  it('prefers the token the ray is centred on over a nearer grazing token', () => {
    // Camera-like origin looking along -z, angled down.
    const origin = new THREE.Vector3(0, 12, 18);
    const aimed = new THREE.Vector3(0, 0.6, 0);
    const ray = rayThrough(aimed.x, aimed.y, aimed.z, origin);

    // Rival token nearer the camera, offset sideways so the ray only grazes its hit cylinder.
    const grazing = makeHit('rival', [0.42, 10, 14], 6);
    // Aimed token directly on the ray, but farther away.
    const aimedHit = makeHit('aimed', [0, 0.6, 0], 22);

    const sorted = sortPickIntersections([grazing, aimedHit], ray);
    expect(sorted.map((hit) => hit.object.userData.pickId)).toEqual(['aimed', 'rival']);
  });

  it('breaks ties between centred tokens by camera distance', () => {
    const ray = new THREE.Ray(new THREE.Vector3(0, 0, 10), new THREE.Vector3(0, 0, -1));
    const near = makeHit('near', [0, 0, 4], 6);
    const far = makeHit('far', [0, 0, -4], 14);

    const sorted = sortPickIntersections([far, near], ray);
    expect(sorted.map((hit) => hit.object.userData.pickId)).toEqual(['near', 'far']);
  });

  it('keeps non-pickable hits after pickable ones without changing their order', () => {
    // Ray passes straight through the token's axis; the marker's column is
    // offset sideways and nearer the camera, so the token is the better aim.
    const ray = new THREE.Ray(new THREE.Vector3(0, 0.6, 10), new THREE.Vector3(0, 0, -1));
    const board = makeHit(null, [0, 0, 0], 5);
    const token = makeHit('token', [0, 0.6, 0], 9);
    const marker = makeHit('marker', [0.35, 0, 0], 7, 0.5, 0.95);

    const sorted = sortPickIntersections([board, marker, token], ray);
    expect(sorted.map((hit) => hit.object.userData.pickId ?? 'board')).toEqual([
      'token',
      'marker',
      'board',
    ]);
  });

  it('returns short hit lists untouched', () => {
    const hit = makeHit('token', [0, 0.6, 0], 5);
    expect(sortPickIntersections([hit], new THREE.Ray())).toEqual([hit]);
    expect(sortPickIntersections([], new THREE.Ray())).toEqual([]);
  });
});
