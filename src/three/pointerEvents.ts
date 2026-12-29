import type * as THREE from 'three';
import {
  events as createPointerEvents,
  type FilterFunction,
  type RootStore,
} from '@react-three/fiber';
import { sortPickIntersections } from './tokens/tokenPick';

/**
 * R3F event manager with aim-based pick ordering.
 *
 * R3F's built-in filter is a no-op, so pointer events resolve to whichever
 * invisible hit volume the ray touched first. Tokens are picked by how centred
 * the cursor ray is on each token instead (see `sortPickIntersections`), which
 * keeps tokens near the camera selectable when a nearer token's wide hit
 * cylinder grazes the ray.
 */
export function createGamePointerEvents(store: RootStore) {
  const base = createPointerEvents(store);
  const filter: FilterFunction = (hits, state) =>
    sortPickIntersections(hits as THREE.Intersection[], state.raycaster.ray);
  return { ...base, filter };
}
