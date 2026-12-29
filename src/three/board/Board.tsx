import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  mergeGeometries,
  toCreasedNormals,
} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BASE_CENTERS,
  cellToWorld,
  getBaseSlotWorld,
  HOME_LANES,
  RING,
  RING_ENTRY_INDICES,
  SAFE_RING_INDICES,
  START_INDICES,
  TOKENS_PER_PLAYER,
  type Seat,
} from '../../game/board/geometry';
import { FACTIONS, type FactionId, type FactionPalette } from '../../config/factions';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { audioManager } from '../../audio/AudioManager';
import { getSharedSigilTexture } from '../textureCache';
import { createCenterTriangleGeometry, createStarGeometry } from './geometryBuilders';

type SeatFactionMap = Record<Seat, FactionId | null>;

const PREVIEW_SEATS: SeatFactionMap = {
  0: 'doom',
  1: 'scarlet',
  2: 'thor',
  3: 'sentry',
};

/**
 * Subscribes to the seat→faction mapping only. Selecting primitives keeps the
 * returned map referentially stable across every timeline step / action, so
 * the board's materials, textures and merged geometry are built once per match
 * instead of being recreated on every game-state change.
 */
function useSeatFactions(): SeatFactionMap {
  const f0 = useGameStore((state) =>
    state.displayedState
      ? (state.displayedState.players[0]?.factionId ?? null)
      : PREVIEW_SEATS[0],
  );
  const f1 = useGameStore((state) =>
    state.displayedState
      ? (state.displayedState.players[1]?.factionId ?? null)
      : PREVIEW_SEATS[1],
  );
  const f2 = useGameStore((state) =>
    state.displayedState
      ? (state.displayedState.players[2]?.factionId ?? null)
      : PREVIEW_SEATS[2],
  );
  const f3 = useGameStore((state) =>
    state.displayedState
      ? (state.displayedState.players[3]?.factionId ?? null)
      : PREVIEW_SEATS[3],
  );
  return useMemo(() => ({ 0: f0, 1: f1, 2: f2, 3: f3 }), [f0, f1, f2, f3]);
}

/**
 * Rounded plate geometry matching the drei <RoundedBox> look (extruded rounded
 * shape with creased-smooth normals). Cached per dimension — the board has
 * several identical plates — and cloned (not disposed) when merged into
 * the static board meshes.
 */
const roundedPlateCache = new Map<string, THREE.BufferGeometry>();

function getRoundedPlateGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  smoothness: number,
): THREE.BufferGeometry {
  const key = `${width}:${height}:${depth}:${radius}:${smoothness}`;
  const cached = roundedPlateCache.get(key);
  if (cached) return cached;
  const eps = 0.00001;
  const r = radius - eps;
  const shape = new THREE.Shape();
  shape.absarc(eps, eps, eps, -Math.PI / 2, -Math.PI, true);
  shape.absarc(eps, height - r * 2, eps, Math.PI, Math.PI / 2, true);
  shape.absarc(width - r * 2, height - r * 2, eps, Math.PI / 2, 0, true);
  shape.absarc(width - r * 2, eps, eps, 0, -Math.PI / 2, true);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - r * 2,
    bevelEnabled: true,
    bevelSegments: 8,
    steps: 1,
    bevelSize: r - eps,
    bevelThickness: r,
    curveSegments: smoothness,
  });
  geometry.center();
  // toCreasedNormals mutates and returns the same instance — do not dispose it
  // here, the cached geometry is reused by every board rebuild.
  const creased = toCreasedNormals(geometry, 0.4);
  roundedPlateCache.set(key, creased);
  return creased;
}

interface SeatMaterials {
  base: THREE.MeshStandardMaterial;
  inner: THREE.MeshStandardMaterial;
  start: THREE.MeshStandardMaterial;
  lane: THREE.MeshStandardMaterial;
  entry: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  pedestal: THREE.MeshStandardMaterial;
  pedestalRing: THREE.MeshStandardMaterial;
  center: THREE.MeshStandardMaterial;
  sigil: THREE.MeshBasicMaterial | null;
  laneEnd: THREE.MeshBasicMaterial;
}

interface BoardStaticMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
}

interface BoardAssets {
  meshes: BoardStaticMesh[];
  orbGeometry: THREE.OctahedronGeometry;
  orbMaterial: THREE.MeshStandardMaterial;
  materials: THREE.Material[];
}

interface MaterialBucket {
  parts: THREE.BufferGeometry[];
  castShadow: boolean;
  receiveShadow: boolean;
}

const _position = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quaternion = new THREE.Quaternion();
const _matrix = new THREE.Matrix4();

/**
 * Collects board sub-geometries per material and merges each material's parts
 * into a single mesh. The original scene issued one draw call per tile, lane
 * marker, pedestal and trim ring (~200 draws); the merged board issues ~25.
 */
class BoardMeshBuilder {
  private buckets = new Map<THREE.Material, MaterialBucket>();

  add(
    material: THREE.Material,
    source: THREE.BufferGeometry,
    position: [number, number, number],
    options: {
      rotation?: [number, number, number];
      scale?: [number, number, number];
      castShadow?: boolean;
      receiveShadow?: boolean;
    } = {},
  ): void {
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    _position.fromArray(position);
    _euler.fromArray(options.rotation ?? [0, 0, 0]);
    _scale.fromArray(options.scale ?? [1, 1, 1]);
    _quaternion.setFromEuler(_euler);
    _matrix.compose(_position, _quaternion, _scale);
    geometry.applyMatrix4(_matrix);

    const bucket = this.buckets.get(material) ?? {
      parts: [],
      castShadow: false,
      receiveShadow: false,
    };
    bucket.parts.push(geometry);
    if (options.castShadow) bucket.castShadow = true;
    if (options.receiveShadow) bucket.receiveShadow = true;
    this.buckets.set(material, bucket);
  }

  build(): BoardStaticMesh[] {
    const meshes: BoardStaticMesh[] = [];
    for (const [material, bucket] of this.buckets) {
      const merged =
        bucket.parts.length === 1
          ? bucket.parts[0]!
          : mergeGeometries(bucket.parts, false);
      if (bucket.parts.length > 1) {
        for (const part of bucket.parts) part.dispose();
      }
      if (!merged) continue;
      meshes.push({
        geometry: merged,
        material,
        castShadow: bucket.castShadow,
        receiveShadow: bucket.receiveShadow,
      });
    }
    return meshes;
  }
}

function factionSeatMaterials(factionId: FactionId): SeatMaterials {
  const faction = FACTIONS[factionId];
  const p: FactionPalette = faction.palette;
  const sigilTexture = getSharedSigilTexture(faction.sigil, p.primary, p.accent);
  return {
    base: new THREE.MeshStandardMaterial({
      color: p.base,
      metalness: 0.5,
      roughness: 0.38,
      emissive: p.deep,
      emissiveIntensity: 0.1,
    }),
    inner: new THREE.MeshStandardMaterial({
      color: p.deep,
      metalness: 0.4,
      roughness: 0.45,
      emissive: p.dark,
      emissiveIntensity: 0.16,
    }),
    start: new THREE.MeshStandardMaterial({
      color: p.primary,
      metalness: 0.45,
      roughness: 0.28,
      emissive: p.glow,
      emissiveIntensity: 0.36,
    }),
    lane: new THREE.MeshStandardMaterial({
      color: p.lane,
      metalness: 0.42,
      roughness: 0.33,
      emissive: p.primary,
      emissiveIntensity: 0.16,
    }),
    entry: new THREE.MeshStandardMaterial({
      color: p.deep,
      metalness: 0.5,
      roughness: 0.32,
      emissive: p.glow,
      emissiveIntensity: 0.24,
    }),
    trim: new THREE.MeshStandardMaterial({
      color: p.accent,
      metalness: 0.8,
      roughness: 0.22,
      emissive: p.glow,
      emissiveIntensity: 0.55,
    }),
    pedestal: new THREE.MeshStandardMaterial({
      color: p.dark,
      metalness: 0.65,
      roughness: 0.32,
      emissive: p.deep,
      emissiveIntensity: 0.12,
    }),
    pedestalRing: new THREE.MeshStandardMaterial({
      color: p.accent,
      metalness: 0.72,
      roughness: 0.24,
      emissive: p.glow,
      emissiveIntensity: 0.85,
    }),
    center: new THREE.MeshStandardMaterial({
      color: p.lane,
      metalness: 0.45,
      roughness: 0.3,
      emissive: p.glow,
      emissiveIntensity: 0.32,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    sigil: new THREE.MeshBasicMaterial({
      map: sigilTexture,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
    laneEnd: new THREE.MeshBasicMaterial({
      color: p.accent,
      transparent: true,
      opacity: 0.8,
      toneMapped: false,
    }),
  };
}

function neutralSeatMaterials(): SeatMaterials {
  return {
    base: new THREE.MeshStandardMaterial({
      color: '#111a2c',
      metalness: 0.48,
      roughness: 0.42,
      emissive: '#060b16',
      emissiveIntensity: 0.15,
    }),
    inner: new THREE.MeshStandardMaterial({
      color: '#0b1220',
      metalness: 0.42,
      roughness: 0.46,
      emissive: '#050911',
      emissiveIntensity: 0.15,
    }),
    start: new THREE.MeshStandardMaterial({
      color: '#182238',
      metalness: 0.45,
      roughness: 0.35,
      emissive: '#13233f',
      emissiveIntensity: 0.15,
    }),
    lane: new THREE.MeshStandardMaterial({
      color: '#101a2e',
      metalness: 0.42,
      roughness: 0.4,
      emissive: '#19345c',
      emissiveIntensity: 0.12,
    }),
    entry: new THREE.MeshStandardMaterial({
      color: '#101a2e',
      metalness: 0.45,
      roughness: 0.38,
      emissive: '#1a3765',
      emissiveIntensity: 0.16,
    }),
    trim: new THREE.MeshStandardMaterial({
      color: '#33466d',
      metalness: 0.75,
      roughness: 0.3,
      emissive: '#1a2f58',
      emissiveIntensity: 0.28,
    }),
    pedestal: new THREE.MeshStandardMaterial({
      color: '#0d1525',
      metalness: 0.55,
      roughness: 0.38,
      emissive: '#0b1c36',
      emissiveIntensity: 0.12,
    }),
    pedestalRing: new THREE.MeshStandardMaterial({
      color: '#2c3c5c',
      metalness: 0.7,
      roughness: 0.3,
      emissive: '#355281',
      emissiveIntensity: 0.25,
    }),
    center: new THREE.MeshStandardMaterial({
      color: '#111c31',
      metalness: 0.4,
      roughness: 0.4,
      emissive: '#0d1c33',
      emissiveIntensity: 0.2,
      side: THREE.DoubleSide,
    }),
    sigil: null,
    laneEnd: new THREE.MeshBasicMaterial({
      color: '#40537a',
      transparent: true,
      opacity: 0.8,
      toneMapped: false,
    }),
  };
}

const RING_START_BY_INDEX = new Map<number, Seat>(
  ([0, 1, 2, 3] as Seat[]).map((seat) => [START_INDICES[seat], seat]),
);
const RING_ENTRY_BY_INDEX = new Map<number, Seat>(
  ([0, 1, 2, 3] as Seat[]).map((seat) => [RING_ENTRY_INDICES[seat], seat]),
);

function buildBoardAssets(seatFactions: SeatFactionMap): BoardAssets {
  const mats = {
    tileDarkA: new THREE.MeshStandardMaterial({
      color: '#1a2740',
      metalness: 0.5,
      roughness: 0.36,
      emissive: '#0d1425',
      emissiveIntensity: 0.14,
    }),
    tileDarkB: new THREE.MeshStandardMaterial({
      color: '#151f36',
      metalness: 0.52,
      roughness: 0.38,
      emissive: '#0b1220',
      emissiveIntensity: 0.12,
    }),
    tileSafe: new THREE.MeshStandardMaterial({
      color: '#253657',
      metalness: 0.55,
      roughness: 0.32,
      emissive: '#2f518c',
      emissiveIntensity: 0.18,
    }),
    neutralLane: new THREE.MeshStandardMaterial({
      color: '#16233a',
      metalness: 0.42,
      roughness: 0.4,
      emissive: '#1d3a62',
      emissiveIntensity: 0.13,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: '#ffd778',
      metalness: 0.8,
      roughness: 0.24,
      emissive: '#ffb52e',
      emissiveIntensity: 0.55,
    }),
    boardBody: new THREE.MeshStandardMaterial({
      color: '#101a2d',
      metalness: 0.7,
      roughness: 0.32,
      emissive: '#0b1425',
      emissiveIntensity: 0.16,
    }),
    boardTrim: new THREE.MeshStandardMaterial({
      color: '#24365b',
      metalness: 0.82,
      roughness: 0.25,
      emissive: '#244e8c',
      emissiveIntensity: 0.22,
    }),
    boardPlate: new THREE.MeshStandardMaterial({
      color: '#111b2f',
      metalness: 0.48,
      roughness: 0.5,
      emissive: '#0a1220',
      emissiveIntensity: 0.13,
    }),
    centerPlate: new THREE.MeshStandardMaterial({
      color: '#0e1729',
      metalness: 0.55,
      roughness: 0.4,
      emissive: '#11233f',
      emissiveIntensity: 0.22,
    }),
    centerRing: new THREE.MeshStandardMaterial({
      color: '#6b7ca8',
      metalness: 0.8,
      roughness: 0.24,
      emissive: '#2f5da8',
      emissiveIntensity: 0.35,
    }),
    ringBlue: new THREE.MeshBasicMaterial({
      color: '#3d6cff',
      transparent: true,
      opacity: 0.48,
      toneMapped: false,
    }),
    ringGold: new THREE.MeshBasicMaterial({
      color: '#ffcc66',
      transparent: true,
      opacity: 0.25,
      toneMapped: false,
    }),
    orb: new THREE.MeshStandardMaterial({
      color: '#fff4cf',
      metalness: 0.65,
      roughness: 0.18,
      emissive: '#ffe09a',
      emissiveIntensity: 1.6,
    }),
    neutralCenter: new THREE.MeshStandardMaterial({
      color: '#111c31',
      metalness: 0.4,
      roughness: 0.4,
      side: THREE.DoubleSide,
    }),
  };

  const seats = {} as Record<Seat, SeatMaterials>;
  for (const seat of [0, 1, 2, 3] as Seat[]) {
    const factionId = seatFactions[seat];
    seats[seat] = factionId ? factionSeatMaterials(factionId) : neutralSeatMaterials();
  }

  const builder = new BoardMeshBuilder();

  // ---- Board plates ----
  builder.add(
    mats.boardBody,
    getRoundedPlateGeometry(16.6, 0.62, 16.6, 0.27, 4),
    [0, -0.45, 0],
    { castShadow: true, receiveShadow: true },
  );
  builder.add(
    mats.boardTrim,
    getRoundedPlateGeometry(15.95, 0.14, 15.95, 0.062, 4),
    [0, -0.15, 0],
    { receiveShadow: true },
  );
  builder.add(
    mats.boardPlate,
    getRoundedPlateGeometry(15.42, 0.12, 15.42, 0.055, 3),
    [0, -0.075, 0],
    { receiveShadow: true },
  );
  builder.add(
    mats.centerPlate,
    getRoundedPlateGeometry(3.2, 0.12, 3.2, 0.055, 4),
    [0, -0.005, 0],
    { receiveShadow: true },
  );

  // ---- Decorative rings ----
  const ringGeometry = new THREE.RingGeometry(7.86, 7.96, 96);
  builder.add(mats.ringBlue, ringGeometry, [0, -0.145, 0], {
    rotation: [-Math.PI / 2, 0, 0],
    receiveShadow: true,
  });
  builder.add(mats.ringGold, new THREE.RingGeometry(8.18, 8.21, 96), [0, -0.147, 0], {
    rotation: [-Math.PI / 2, 0, 0],
  });
  builder.add(mats.centerRing, new THREE.RingGeometry(1.55, 1.61, 64), [0, 0.071, 0], {
    rotation: [-Math.PI / 2, 0, 0],
  });
  ringGeometry.dispose();

  // ---- Ring tiles + safe stars ----
  const tileGeometry = new THREE.BoxGeometry(0.86, 0.09, 0.86);
  const starGeometry = createStarGeometry(0.5, 0.22, 5);
  RING.forEach((cell, index) => {
    const [x, z] = cellToWorld(cell);
    const startSeat = RING_START_BY_INDEX.get(index);
    const entrySeat = RING_ENTRY_BY_INDEX.get(index);
    const startFaction = startSeat !== undefined ? seatFactions[startSeat] : null;
    const entryFaction = entrySeat !== undefined ? seatFactions[entrySeat] : null;
    const isSafe = SAFE_RING_INDICES.has(index);

    let material: THREE.Material;
    if (startSeat !== undefined && startFaction) {
      material = seats[startSeat].start;
    } else if (entrySeat !== undefined && entryFaction) {
      material = seats[entrySeat].entry;
    } else if (isSafe) {
      material = mats.tileSafe;
    } else {
      material = index % 2 === 0 ? mats.tileDarkA : mats.tileDarkB;
    }

    builder.add(material, tileGeometry, [x, 0.02, z], { receiveShadow: true });
    if (isSafe) {
      builder.add(mats.gold, starGeometry, [x, 0.073, z], {
        scale: [0.33, 1, 0.33],
        rotation: [0, index * 0.51, 0],
      });
    }
  });

  // ---- Home lanes ----
  const laneRingGeometry = new THREE.RingGeometry(0.13, 0.2, 16);
  ([0, 1, 2, 3] as Seat[]).forEach((seat) => {
    const active = seatFactions[seat] !== null;
    const material = active ? seats[seat].lane : mats.neutralLane;
    HOME_LANES[seat].forEach((cell, laneIndex) => {
      const [x, z] = cellToWorld(cell);
      builder.add(material, tileGeometry, [x, 0.02, z], { receiveShadow: true });
      if (laneIndex === 4) {
        builder.add(seats[seat].laneEnd, laneRingGeometry, [x, 0.076, z], {
          rotation: [-Math.PI / 2, 0, 0],
        });
      }
    });
  });

  // ---- Bases, pedestals, sigils ----
  const basePlate = getRoundedPlateGeometry(5.7, 0.14, 5.7, 0.065, 4);
  const innerPlate = getRoundedPlateGeometry(4.7, 0.06, 4.7, 0.028, 3);
  const baseTrimGeometry = new THREE.TorusGeometry(2.76, 0.022, 8, 72);
  const pedestalRingGeometry = new THREE.TorusGeometry(2.34, 0.014, 8, 64);
  const sigilPlane = new THREE.PlaneGeometry(2.55, 2.55);
  const pedestalGeometry = new THREE.CylinderGeometry(0.43, 0.47, 0.07, 28);
  const pedestalTopRingGeometry = new THREE.RingGeometry(0.33, 0.4, 28);

  ([0, 1, 2, 3] as Seat[]).forEach((seat) => {
    const [cx, cz] = cellToWorld(BASE_CENTERS[seat]);
    const seatMat = seats[seat];
    const factionId = seatFactions[seat];
    builder.add(seatMat.base, basePlate, [cx, 0.02, cz], { receiveShadow: true });
    builder.add(seatMat.inner, innerPlate, [cx, 0.08, cz], { receiveShadow: true });
    builder.add(seatMat.trim, baseTrimGeometry, [cx, 0.097, cz], {
      rotation: [Math.PI / 2, 0, 0],
    });
    builder.add(seatMat.pedestalRing, pedestalRingGeometry, [cx, 0.115, cz], {
      rotation: [Math.PI / 2, 0, 0],
    });
    if (seatMat.sigil && factionId) {
      builder.add(seatMat.sigil, sigilPlane, [cx, 0.114, cz], {
        rotation: [-Math.PI / 2, 0, 0],
      });
    }
    for (let tokenIndex = 0; tokenIndex < TOKENS_PER_PLAYER; tokenIndex += 1) {
      const [sx, sz] = getBaseSlotWorld(seat, tokenIndex);
      builder.add(seatMat.pedestal, pedestalGeometry, [sx, 0.135, sz], {
        receiveShadow: true,
      });
      builder.add(seatMat.pedestalRing, pedestalTopRingGeometry, [sx, 0.172, sz], {
        rotation: [-Math.PI / 2, 0, 0],
      });
    }
  });

  // ---- Center triangles + stars ----
  ([0, 1, 2, 3] as Seat[]).forEach((seat) => {
    const active = seatFactions[seat] !== null;
    const triangle = createCenterTriangleGeometry(
      seat === 0
        ? [
            [-1.48, -1.48],
            [-1.48, 1.48],
            [0, 0],
          ]
        : seat === 1
          ? [
              [-1.48, -1.48],
              [1.48, -1.48],
              [0, 0],
            ]
          : seat === 2
            ? [
                [1.48, -1.48],
                [1.48, 1.48],
                [0, 0],
              ]
            : [
                [-1.48, 1.48],
                [1.48, 1.48],
                [0, 0],
              ],
    );
    builder.add(
      active ? seats[seat].center : mats.neutralCenter,
      triangle,
      [0, 0.064 + seat * 0.0008, 0],
      { receiveShadow: true },
    );
    triangle.dispose();
  });
  builder.add(mats.gold, starGeometry, [0, 0.067, 0], {
    rotation: [-Math.PI / 2, 0, 0],
    scale: [0.28, 1, 0.28],
  });

  tileGeometry.dispose();
  starGeometry.dispose();
  laneRingGeometry.dispose();
  baseTrimGeometry.dispose();
  pedestalRingGeometry.dispose();
  sigilPlane.dispose();
  pedestalGeometry.dispose();
  pedestalTopRingGeometry.dispose();

  const meshes = builder.build();
  const materials: THREE.Material[] = [
    ...Object.values(mats),
    ...Object.values(seats).flatMap((seat) => [
      seat.base,
      seat.inner,
      seat.start,
      seat.lane,
      seat.entry,
      seat.trim,
      seat.pedestal,
      seat.pedestalRing,
      seat.center,
      seat.laneEnd,
    ]),
    ...Object.values(seats)
      .map((seat) => seat.sigil)
      .filter((material): material is THREE.MeshBasicMaterial => material !== null),
  ];

  return {
    meshes,
    orbGeometry: new THREE.OctahedronGeometry(0.15, 0),
    orbMaterial: mats.orb,
    materials,
  };
}

function disposeBoardAssets(assets: BoardAssets): void {
  for (const mesh of assets.meshes) mesh.geometry.dispose();
  for (const material of assets.materials) material.dispose();
  assets.orbGeometry.dispose();
}

function BoardView({ assets }: { assets: BoardAssets }) {
  const orbRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    const orb = orbRef.current;
    if (!orb) return;
    orb.rotation.y += delta * 0.45;
    orb.position.y = 0.185 + Math.sin(performance.now() * 0.0022) * 0.035;
  });

  return (
    <group>
      {assets.meshes.map((mesh, index) => (
        <mesh
          key={index}
          geometry={mesh.geometry}
          material={mesh.material}
          castShadow={mesh.castShadow}
          receiveShadow={mesh.receiveShadow}
        />
      ))}
      <mesh
        ref={orbRef}
        position={[0, 0.185, 0]}
        geometry={assets.orbGeometry}
        material={assets.orbMaterial}
      />
    </group>
  );
}

function BoardClickPlane() {
  const screen = useUiStore((state) => state.screen);
  const selectedTokenId = useGameStore((state) => state.selectedTokenId);
  const locked = useGameStore((state) => state.locked);
  const phase = useGameStore((state) => state.displayedState?.phase ?? null);
  const pushToast = useGameStore((state) => state.pushToast);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > 8) return;
    if (screen !== 'game' || locked || !selectedTokenId || phase !== 'move') return;
    event.stopPropagation();
    pushToast('Choose a highlighted destination tile.', 'info');
    audioManager.playInvalid();
  };

  if (screen !== 'game') return null;
  return (
    <mesh position={[0, -0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} onClick={handleClick}>
      <planeGeometry args={[15.1, 15.1]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

export function Board() {
  const seatFactions = useSeatFactions();
  const assets = useMemo(() => buildBoardAssets(seatFactions), [seatFactions]);

  useEffect(() => {
    return () => disposeBoardAssets(assets);
  }, [assets]);

  return (
    <group>
      <BoardView assets={assets} />
      <BoardClickPlane />
    </group>
  );
}
