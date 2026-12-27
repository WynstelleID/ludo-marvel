export type Seat = 0 | 1 | 2 | 3;

export interface BoardCell {
  x: number;
  z: number;
}

export const BOARD_SIZE = 15;
export const BOARD_HALF = 7;
export const TOKENS_PER_PLAYER = 4;
export const RING_LENGTH = 52;
export const LANE_LENGTH = 5;
export const LANE_START_PROGRESS = 51;
export const FINISH_PROGRESS = 56;

export const RING: readonly BoardCell[] = [
  { x: 1, z: 6 },
  { x: 2, z: 6 },
  { x: 3, z: 6 },
  { x: 4, z: 6 },
  { x: 5, z: 6 },
  { x: 6, z: 5 },
  { x: 6, z: 4 },
  { x: 6, z: 3 },
  { x: 6, z: 2 },
  { x: 6, z: 1 },
  { x: 6, z: 0 },
  { x: 7, z: 0 },
  { x: 8, z: 0 },
  { x: 8, z: 1 },
  { x: 8, z: 2 },
  { x: 8, z: 3 },
  { x: 8, z: 4 },
  { x: 8, z: 5 },
  { x: 9, z: 6 },
  { x: 10, z: 6 },
  { x: 11, z: 6 },
  { x: 12, z: 6 },
  { x: 13, z: 6 },
  { x: 14, z: 6 },
  { x: 14, z: 7 },
  { x: 14, z: 8 },
  { x: 13, z: 8 },
  { x: 12, z: 8 },
  { x: 11, z: 8 },
  { x: 10, z: 8 },
  { x: 9, z: 8 },
  { x: 8, z: 9 },
  { x: 8, z: 10 },
  { x: 8, z: 11 },
  { x: 8, z: 12 },
  { x: 8, z: 13 },
  { x: 8, z: 14 },
  { x: 7, z: 14 },
  { x: 6, z: 14 },
  { x: 6, z: 13 },
  { x: 6, z: 12 },
  { x: 6, z: 11 },
  { x: 6, z: 10 },
  { x: 6, z: 9 },
  { x: 5, z: 8 },
  { x: 4, z: 8 },
  { x: 3, z: 8 },
  { x: 2, z: 8 },
  { x: 1, z: 8 },
  { x: 0, z: 8 },
  { x: 0, z: 7 },
  { x: 0, z: 6 },
];

export const START_INDICES: Record<Seat, number> = {
  0: 0,
  1: 13,
  2: 26,
  3: 39,
};

export const RING_ENTRY_INDICES: Record<Seat, number> = {
  0: 50,
  1: 11,
  2: 24,
  3: 37,
};

export const SAFE_RING_INDICES: ReadonlySet<number> = new Set([
  0, 8, 13, 21, 26, 34, 39, 47,
]);

export const HOME_LANES: Record<Seat, readonly BoardCell[]> = {
  0: [
    { x: 1, z: 7 },
    { x: 2, z: 7 },
    { x: 3, z: 7 },
    { x: 4, z: 7 },
    { x: 5, z: 7 },
  ],
  1: [
    { x: 7, z: 1 },
    { x: 7, z: 2 },
    { x: 7, z: 3 },
    { x: 7, z: 4 },
    { x: 7, z: 5 },
  ],
  2: [
    { x: 13, z: 7 },
    { x: 12, z: 7 },
    { x: 11, z: 7 },
    { x: 10, z: 7 },
    { x: 9, z: 7 },
  ],
  3: [
    { x: 7, z: 13 },
    { x: 7, z: 12 },
    { x: 7, z: 11 },
    { x: 7, z: 10 },
    { x: 7, z: 9 },
  ],
};

export const BASE_BOUNDS: Record<Seat, { x: number; z: number; size: number }> = {
  0: { x: 0, z: 0, size: 6 },
  1: { x: 9, z: 0, size: 6 },
  2: { x: 9, z: 9, size: 6 },
  3: { x: 0, z: 9, size: 6 },
};

export const BASE_CENTERS: Record<Seat, BoardCell> = {
  0: { x: 2.5, z: 2.5 },
  1: { x: 11.5, z: 2.5 },
  2: { x: 11.5, z: 11.5 },
  3: { x: 2.5, z: 11.5 },
};

const BASE_SLOT_OFFSETS: readonly BoardCell[] = [
  { x: -1.05, z: -1.05 },
  { x: 1.05, z: -1.05 },
  { x: -1.05, z: 1.05 },
  { x: 1.05, z: 1.05 },
];

const FINISH_SLOT_WORLD: Record<Seat, readonly [number, number][]> = {
  0: [
    [-1.36, -0.55],
    [-0.76, -0.55],
    [-1.36, 0.55],
    [-0.76, 0.55],
  ],
  1: [
    [-0.55, -1.36],
    [0.55, -1.36],
    [-0.55, -0.76],
    [0.55, -0.76],
  ],
  2: [
    [0.76, -0.55],
    [1.36, -0.55],
    [0.76, 0.55],
    [1.36, 0.55],
  ],
  3: [
    [-0.55, 0.76],
    [0.55, 0.76],
    [-0.55, 1.36],
    [0.55, 1.36],
  ],
};

export function cellToWorld(cell: BoardCell): [number, number] {
  return [cell.x - BOARD_HALF, cell.z - BOARD_HALF];
}

export function getRingGlobalIndex(seat: Seat, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_INDICES[seat] + progress) % RING_LENGTH;
}

export function getProgressCell(seat: Seat, progress: number): BoardCell | null {
  if (progress < 0 || progress > FINISH_PROGRESS) return null;
  if (progress <= 50) {
    const ringIndex = getRingGlobalIndex(seat, progress);
    return ringIndex === null ? null : (RING[ringIndex] ?? null);
  }
  if (progress < FINISH_PROGRESS) {
    return HOME_LANES[seat][progress - LANE_START_PROGRESS] ?? null;
  }
  return { x: 7, z: 7 };
}

export function getBaseSlotWorld(seat: Seat, tokenIndex: number): [number, number] {
  const center = cellToWorld(BASE_CENTERS[seat]);
  const offset = BASE_SLOT_OFFSETS[tokenIndex % TOKENS_PER_PLAYER]!;
  return [center[0] + offset.x, center[1] + offset.z];
}

export function getFinishSlotWorld(seat: Seat, tokenIndex: number): [number, number] {
  return FINISH_SLOT_WORLD[seat][tokenIndex % TOKENS_PER_PLAYER]!;
}

export interface TokenWorldPosition {
  x: number;
  z: number;
  kind: 'base' | 'ring' | 'lane' | 'finish';
  cellKey: string;
}

export function getProgressWorld(
  seat: Seat,
  progress: number,
  tokenIndex: number,
): TokenWorldPosition {
  if (progress < 0) {
    const [x, z] = getBaseSlotWorld(seat, tokenIndex);
    return { x, z, kind: 'base', cellKey: `base:${seat}:${tokenIndex}` };
  }
  if (progress === FINISH_PROGRESS) {
    const [x, z] = getFinishSlotWorld(seat, tokenIndex);
    return { x, z, kind: 'finish', cellKey: `finish:${seat}:${tokenIndex}` };
  }
  if (progress >= LANE_START_PROGRESS) {
    const cell = HOME_LANES[seat][progress - LANE_START_PROGRESS]!;
    const [x, z] = cellToWorld(cell);
    return {
      x,
      z,
      kind: 'lane',
      cellKey: `lane:${seat}:${progress - LANE_START_PROGRESS}`,
    };
  }
  const ringIndex = getRingGlobalIndex(seat, progress)!;
  const cell = RING[ringIndex]!;
  const [x, z] = cellToWorld(cell);
  return { x, z, kind: 'ring', cellKey: `ring:${ringIndex}` };
}

export function isSafeRingIndex(ringIndex: number): boolean {
  return SAFE_RING_INDICES.has(ringIndex);
}

export function getRingCellKey(ringIndex: number): string {
  return `ring:${ringIndex}`;
}

export function isLaneCellOfSeat(cell: BoardCell, seat: Seat): boolean {
  return HOME_LANES[seat].some((lane) => lane.x === cell.x && lane.z === cell.z);
}

export function getSeatBaseCenterWorld(seat: Seat): [number, number] {
  return cellToWorld(BASE_CENTERS[seat]);
}
