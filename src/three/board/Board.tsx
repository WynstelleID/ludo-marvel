import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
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
import { createSigilTexture } from '../textures';
import { createCenterTriangleGeometry, createStarGeometry } from './geometryBuilders';

type SeatFactionMap = Record<Seat, FactionId | null>;

const PREVIEW_SEATS: SeatFactionMap = {
  0: 'doom',
  1: 'scarlet',
  2: 'thor',
  3: 'sentry',
};

function useSeatFactions(): SeatFactionMap {
  const displayedState = useGameStore((state) => state.displayedState);
  return useMemo(() => {
    if (!displayedState) return PREVIEW_SEATS;
    return {
      0: displayedState.players[0]?.factionId ?? null,
      1: displayedState.players[1]?.factionId ?? null,
      2: displayedState.players[2]?.factionId ?? null,
      3: displayedState.players[3]?.factionId ?? null,
    };
  }, [displayedState]);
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
}

interface BoardAssets {
  materials: {
    tileDarkA: THREE.MeshStandardMaterial;
    tileDarkB: THREE.MeshStandardMaterial;
    tileSafe: THREE.MeshStandardMaterial;
    neutralLane: THREE.MeshStandardMaterial;
    gold: THREE.MeshStandardMaterial;
    boardBody: THREE.MeshStandardMaterial;
    boardTrim: THREE.MeshStandardMaterial;
    boardPlate: THREE.MeshStandardMaterial;
    centerPlate: THREE.MeshStandardMaterial;
    centerRing: THREE.MeshStandardMaterial;
    orb: THREE.MeshStandardMaterial;
    neutralPedestal: THREE.MeshStandardMaterial;
    neutralTrim: THREE.MeshStandardMaterial;
    neutralBase: THREE.MeshStandardMaterial;
    neutralInner: THREE.MeshStandardMaterial;
    neutralCenter: THREE.MeshStandardMaterial;
  };
  seats: Record<Seat, SeatMaterials>;
  geometries: {
    tile: THREE.BoxGeometry;
    star: THREE.BufferGeometry;
    centerTriangles: Record<Seat, THREE.BufferGeometry>;
    sigilPlane: THREE.PlaneGeometry;
  };
  textures: THREE.Texture[];
}

function factionSeatMaterials(
  factionId: FactionId,
): SeatMaterials & { texture: THREE.CanvasTexture } {
  const faction = FACTIONS[factionId];
  const p: FactionPalette = faction.palette;
  const sigilTexture = createSigilTexture(faction.sigil, p.primary, p.accent);
  const sigil = new THREE.MeshBasicMaterial({
    map: sigilTexture,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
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
    sigil,
    texture: sigilTexture,
  };
}

function neutralSeatMaterials(): SeatMaterials {
  const base = new THREE.MeshStandardMaterial({
    color: '#111a2c',
    metalness: 0.48,
    roughness: 0.42,
    emissive: '#060b16',
    emissiveIntensity: 0.15,
  });
  const inner = new THREE.MeshStandardMaterial({
    color: '#0b1220',
    metalness: 0.42,
    roughness: 0.46,
    emissive: '#050911',
    emissiveIntensity: 0.15,
  });
  const start = new THREE.MeshStandardMaterial({
    color: '#182238',
    metalness: 0.45,
    roughness: 0.35,
    emissive: '#13233f',
    emissiveIntensity: 0.15,
  });
  const lane = new THREE.MeshStandardMaterial({
    color: '#101a2e',
    metalness: 0.42,
    roughness: 0.4,
    emissive: '#19345c',
    emissiveIntensity: 0.12,
  });
  const entry = new THREE.MeshStandardMaterial({
    color: '#101a2e',
    metalness: 0.45,
    roughness: 0.38,
    emissive: '#1a3765',
    emissiveIntensity: 0.16,
  });
  const trim = new THREE.MeshStandardMaterial({
    color: '#33466d',
    metalness: 0.75,
    roughness: 0.3,
    emissive: '#1a2f58',
    emissiveIntensity: 0.28,
  });
  const pedestal = new THREE.MeshStandardMaterial({
    color: '#0d1525',
    metalness: 0.55,
    roughness: 0.38,
    emissive: '#0b1c36',
    emissiveIntensity: 0.12,
  });
  const pedestalRing = new THREE.MeshStandardMaterial({
    color: '#2c3c5c',
    metalness: 0.7,
    roughness: 0.3,
    emissive: '#355281',
    emissiveIntensity: 0.25,
  });
  const center = new THREE.MeshStandardMaterial({
    color: '#111c31',
    metalness: 0.4,
    roughness: 0.4,
    emissive: '#0d1c33',
    emissiveIntensity: 0.2,
    side: THREE.DoubleSide,
  });
  return {
    base,
    inner,
    start,
    lane,
    entry,
    trim,
    pedestal,
    pedestalRing,
    center,
    sigil: null,
  };
}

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
    orb: new THREE.MeshStandardMaterial({
      color: '#fff4cf',
      metalness: 0.65,
      roughness: 0.18,
      emissive: '#ffe09a',
      emissiveIntensity: 1.6,
    }),
    neutralPedestal: new THREE.MeshStandardMaterial({
      color: '#0d1525',
      metalness: 0.55,
      roughness: 0.38,
    }),
    neutralTrim: new THREE.MeshStandardMaterial({
      color: '#2c3c5c',
      metalness: 0.7,
      roughness: 0.3,
      emissive: '#294670',
      emissiveIntensity: 0.2,
    }),
    neutralBase: new THREE.MeshStandardMaterial({
      color: '#111a2c',
      metalness: 0.48,
      roughness: 0.42,
    }),
    neutralInner: new THREE.MeshStandardMaterial({
      color: '#0b1220',
      metalness: 0.42,
      roughness: 0.46,
    }),
    neutralCenter: new THREE.MeshStandardMaterial({
      color: '#111c31',
      metalness: 0.4,
      roughness: 0.4,
      side: THREE.DoubleSide,
    }),
  };

  const textures: THREE.Texture[] = [];
  const seats = {} as Record<Seat, SeatMaterials>;
  for (const seat of [0, 1, 2, 3] as Seat[]) {
    const factionId = seatFactions[seat];
    if (factionId) {
      const built = factionSeatMaterials(factionId);
      textures.push(built.texture);
      seats[seat] = built;
    } else {
      seats[seat] = neutralSeatMaterials();
    }
  }

  const geometries = {
    tile: new THREE.BoxGeometry(0.86, 0.09, 0.86),
    star: createStarGeometry(0.5, 0.22, 5),
    centerTriangles: {
      0: createCenterTriangleGeometry([
        [-1.48, -1.48],
        [-1.48, 1.48],
        [0, 0],
      ]),
      1: createCenterTriangleGeometry([
        [-1.48, -1.48],
        [1.48, -1.48],
        [0, 0],
      ]),
      2: createCenterTriangleGeometry([
        [1.48, -1.48],
        [1.48, 1.48],
        [0, 0],
      ]),
      3: createCenterTriangleGeometry([
        [-1.48, 1.48],
        [1.48, 1.48],
        [0, 0],
      ]),
    } as Record<Seat, THREE.BufferGeometry>,
    sigilPlane: new THREE.PlaneGeometry(2.55, 2.55),
  };

  return { materials: mats, seats, geometries, textures };
}

function disposeBoardAssets(assets: BoardAssets): void {
  for (const material of Object.values(assets.materials)) material.dispose();
  for (const seat of Object.values(assets.seats)) {
    seat.base.dispose();
    seat.inner.dispose();
    seat.start.dispose();
    seat.lane.dispose();
    seat.entry.dispose();
    seat.trim.dispose();
    seat.pedestal.dispose();
    seat.pedestalRing.dispose();
    seat.center.dispose();
    seat.sigil?.dispose();
  }
  for (const texture of assets.textures) texture.dispose();
  assets.geometries.tile.dispose();
  assets.geometries.star.dispose();
  assets.geometries.sigilPlane.dispose();
  for (const geometry of Object.values(assets.geometries.centerTriangles)) {
    geometry.dispose();
  }
}

const RING_START_BY_INDEX = new Map<number, Seat>(
  ([0, 1, 2, 3] as Seat[]).map((seat) => [START_INDICES[seat], seat]),
);
const RING_ENTRY_BY_INDEX = new Map<number, Seat>(
  ([0, 1, 2, 3] as Seat[]).map((seat) => [RING_ENTRY_INDICES[seat], seat]),
);

function BoardView({
  assets,
  seatFactions,
}: {
  assets: BoardAssets;
  seatFactions: SeatFactionMap;
}) {
  const orbRef = useRef<THREE.Mesh>(null);
  const { materials, seats, geometries } = assets;

  useFrame((_, delta) => {
    const orb = orbRef.current;
    if (!orb) return;
    orb.rotation.y += delta * 0.45;
    orb.position.y = 0.185 + Math.sin(performance.now() * 0.0022) * 0.035;
  });

  return (
    <group>
      <RoundedBox
        args={[16.6, 0.62, 16.6]}
        radius={0.27}
        smoothness={4}
        position={[0, -0.45, 0]}
        castShadow
        receiveShadow
      >
        <primitive object={materials.boardBody} attach="material" />
      </RoundedBox>
      <RoundedBox
        args={[15.95, 0.14, 15.95]}
        radius={0.062}
        smoothness={4}
        position={[0, -0.15, 0]}
        receiveShadow
      >
        <primitive object={materials.boardTrim} attach="material" />
      </RoundedBox>
      <RoundedBox
        args={[15.42, 0.12, 15.42]}
        radius={0.055}
        smoothness={3}
        position={[0, -0.075, 0]}
        receiveShadow
      >
        <primitive object={materials.boardPlate} attach="material" />
      </RoundedBox>

      <mesh position={[0, -0.145, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[7.86, 7.96, 96]} />
        <meshBasicMaterial
          color="#3d6cff"
          transparent
          opacity={0.48}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, -0.147, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.18, 8.21, 96]} />
        <meshBasicMaterial
          color="#ffcc66"
          transparent
          opacity={0.25}
          toneMapped={false}
        />
      </mesh>

      {RING.map((cell, index) => {
        const [x, z] = cellToWorld(cell);
        const startSeat = RING_START_BY_INDEX.get(index);
        const entrySeat = RING_ENTRY_BY_INDEX.get(index);
        const startFaction = startSeat !== undefined ? seatFactions[startSeat] : null;
        const entryFaction = entrySeat !== undefined ? seatFactions[entrySeat] : null;
        const isSafe = SAFE_RING_INDICES.has(index);

        let material: THREE.MeshStandardMaterial;
        if (startSeat !== undefined && startFaction) {
          material = seats[startSeat].start;
        } else if (entrySeat !== undefined && entryFaction) {
          material = seats[entrySeat].entry;
        } else if (isSafe) {
          material = materials.tileSafe;
        } else {
          material = index % 2 === 0 ? materials.tileDarkA : materials.tileDarkB;
        }

        return (
          <group key={`ring-tile-${index}`}>
            <mesh
              geometry={geometries.tile}
              material={material}
              position={[x, 0.02, z]}
              receiveShadow
            />
            {isSafe ? (
              <mesh
                geometry={geometries.star}
                material={materials.gold}
                position={[x, 0.073, z]}
                scale={[0.33, 1, 0.33]}
                rotation={[0, index * 0.51, 0]}
              />
            ) : null}
          </group>
        );
      })}

      {([0, 1, 2, 3] as Seat[]).flatMap((seat) =>
        HOME_LANES[seat].map((cell, laneIndex) => {
          const [x, z] = cellToWorld(cell);
          const active = seatFactions[seat] !== null;
          const material = active ? seats[seat].lane : materials.neutralLane;
          return (
            <group key={`lane-${seat}-${laneIndex}`}>
              <mesh
                geometry={geometries.tile}
                material={material}
                position={[x, 0.02, z]}
                receiveShadow
              />
              {laneIndex === 4 ? (
                <mesh position={[x, 0.076, z]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.13, 0.2, 16]} />
                  <meshBasicMaterial
                    color={
                      seatFactions[seat]
                        ? FACTIONS[seatFactions[seat]!].palette.accent
                        : '#40537a'
                    }
                    transparent
                    opacity={0.8}
                    toneMapped={false}
                  />
                </mesh>
              ) : null}
            </group>
          );
        }),
      )}

      {([0, 1, 2, 3] as Seat[]).map((seat) => {
        const [cx, cz] = cellToWorld(BASE_CENTERS[seat]);
        const seatMat = seats[seat];
        const factionId = seatFactions[seat];
        const baseSlots = Array.from({ length: TOKENS_PER_PLAYER }, (_, tokenIndex) =>
          getBaseSlotWorld(seat, tokenIndex),
        );
        return (
          <group key={`base-${seat}`}>
            <RoundedBox
              args={[5.7, 0.14, 5.7]}
              radius={0.065}
              smoothness={4}
              position={[cx, 0.02, cz]}
              receiveShadow
            >
              <primitive object={seatMat.base} attach="material" />
            </RoundedBox>
            <RoundedBox
              args={[4.7, 0.06, 4.7]}
              radius={0.028}
              smoothness={3}
              position={[cx, 0.08, cz]}
              receiveShadow
            >
              <primitive object={seatMat.inner} attach="material" />
            </RoundedBox>
            <mesh position={[cx, 0.097, cz]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[2.76, 0.022, 8, 72]} />
              <primitive object={seatMat.trim} attach="material" />
            </mesh>
            <mesh position={[cx, 0.115, cz]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[2.34, 0.014, 8, 64]} />
              <primitive object={seatMat.pedestalRing} attach="material" />
            </mesh>
            {seatMat.sigil && factionId ? (
              <mesh
                geometry={assets.geometries.sigilPlane}
                material={seatMat.sigil}
                position={[cx, 0.114, cz]}
                rotation={[-Math.PI / 2, 0, 0]}
              />
            ) : null}
            {baseSlots.map(([sx, sz], tokenIndex) => (
              <group key={`pedestal-${seat}-${tokenIndex}`} position={[sx, 0, sz]}>
                <mesh position={[0, 0.135, 0]} receiveShadow>
                  <cylinderGeometry args={[0.43, 0.47, 0.07, 28]} />
                  <primitive object={seatMat.pedestal} attach="material" />
                </mesh>
                <mesh position={[0, 0.172, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.33, 0.4, 28]} />
                  <primitive object={seatMat.pedestalRing} attach="material" />
                </mesh>
              </group>
            ))}
          </group>
        );
      })}

      <RoundedBox
        args={[3.2, 0.12, 3.2]}
        radius={0.055}
        smoothness={4}
        position={[0, -0.005, 0]}
        receiveShadow
      >
        <primitive object={materials.centerPlate} attach="material" />
      </RoundedBox>
      {([0, 1, 2, 3] as Seat[]).map((seat) => {
        const active = seatFactions[seat] !== null;
        return (
          <mesh
            key={`center-triangle-${seat}`}
            geometry={geometries.centerTriangles[seat]}
            material={active ? seats[seat].center : materials.neutralCenter}
            position={[0, 0.064 + seat * 0.0008, 0]}
            receiveShadow
          />
        );
      })}
      <mesh position={[0, 0.071, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.55, 1.61, 64]} />
        <primitive object={materials.centerRing} attach="material" />
      </mesh>
      <mesh
        position={[0, 0.067, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={assets.geometries.star}
        scale={[0.28, 1, 0.28]}
      >
        <primitive object={materials.gold} attach="material" />
      </mesh>
      <mesh ref={orbRef} position={[0, 0.185, 0]}>
        <octahedronGeometry args={[0.15, 0]} />
        <primitive object={materials.orb} attach="material" />
      </mesh>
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
      <BoardView assets={assets} seatFactions={seatFactions} />
      <BoardClickPlane />
    </group>
  );
}
