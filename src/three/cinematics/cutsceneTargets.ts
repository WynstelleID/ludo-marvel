import { FACTION_ORDER, type FactionId } from '../../config/factions';
import { getProgressWorld, type Seat } from '../../game/board/geometry';
import { findToken } from '../../game/engine/moves';
import type { GameState, TokenState } from '../../game/engine/types';
import type { CutsceneState } from '../../stores/gameStore';

export const CUTSCENE_SEAT_FACING: Record<Seat, number> = {
  0: Math.PI / 4,
  1: -Math.PI / 4,
  2: (-3 * Math.PI) / 4,
  3: (3 * Math.PI) / 4,
};

export const CUTSCENE_TOKEN_SCALE = 1.12;

const SURFACE_BY_KIND = {
  base: 0.171,
  ring: 0.065,
  lane: 0.065,
  finish: 0.063,
} as const;

type Vec3 = [number, number, number];

export interface CutsceneTarget {
  key: string;
  tokenId: string;
  seat: Seat;
  /** Pawn index inside its player's roster (0-3). */
  index: number;
  factionId: FactionId;
  /** World anchor of the pawn before the Ultimate resolves. */
  start: Vec3;
  /** World anchor of the pawn after the Ultimate resolves (pending state). */
  end: Vec3;
  facing: number;
  /** True when the token was included through an enemy-player target. */
  fromSeatTarget: boolean;
  startProgress: number;
  endProgress: number;
}

function getOffsetForGroup(count: number, index: number): [number, number] {
  if (count <= 1) return [0, 0];
  const radius = count === 2 ? 0.19 : 0.23;
  const angle = Math.PI * 0.5 + (index / count) * Math.PI * 2;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

function collectTokens(state: GameState): TokenState[] {
  return state.order.flatMap((seat) => state.players[seat]?.tokens ?? []);
}

/**
 * World anchor for every token on the board, matching the layout TokenLayer
 * uses (same stacking offsets on shared ring/lane cells). Cutscene clones are
 * rendered at these anchors so swapping the real pawns for clones is seamless.
 */
export function computeTokenAnchors(state: GameState): Map<string, Vec3> {
  const tokens = collectTokens(state);
  const entries = tokens.map((token) => ({
    token,
    world: getProgressWorld(token.seat, token.progress, token.index),
  }));

  const grouped = new Map<string, typeof entries>();
  for (const entry of entries) {
    if (entry.world.kind !== 'ring' && entry.world.kind !== 'lane') continue;
    const list = grouped.get(entry.world.cellKey) ?? [];
    list.push(entry);
    grouped.set(entry.world.cellKey, list);
  }

  const offsets = new Map<string, [number, number]>();
  for (const list of grouped.values()) {
    list
      .slice()
      .sort((a, b) => a.token.id.localeCompare(b.token.id))
      .forEach((entry, index) => {
        offsets.set(entry.token.id, getOffsetForGroup(list.length, index));
      });
  }

  const anchors = new Map<string, Vec3>();
  for (const entry of entries) {
    const [offsetX, offsetZ] = offsets.get(entry.token.id) ?? [0, 0];
    anchors.set(entry.token.id, [
      entry.world.x + offsetX,
      SURFACE_BY_KIND[entry.world.kind],
      entry.world.z + offsetZ,
    ]);
  }
  return anchors;
}

/**
 * Builds the target descriptors for a cutscene. Token targets come from
 * `targetTokenIds`; player targets (Doom's KNEEL BEFORE DOOM) expand to every
 * pawn of the chosen seat so the scene can show the whole team kneeling.
 */
export function buildCutsceneTargets(
  cutscene: CutsceneState,
  displayedState: GameState | null,
  pendingState: GameState | null,
): CutsceneTarget[] {
  if (!displayedState) return [];
  const startAnchors = computeTokenAnchors(displayedState);
  const endAnchors = pendingState ? computeTokenAnchors(pendingState) : startAnchors;

  const selected = new Map<string, { token: TokenState; fromSeatTarget: boolean }>();
  for (const tokenId of cutscene.targetTokenIds ?? []) {
    const token = findToken(displayedState, tokenId);
    if (token) selected.set(token.id, { token, fromSeatTarget: false });
  }
  for (const seat of cutscene.targetSeats ?? []) {
    const player = displayedState.players[seat];
    if (!player) continue;
    for (const token of player.tokens) {
      if (!selected.has(token.id)) {
        selected.set(token.id, { token, fromSeatTarget: true });
      }
    }
  }

  const targets: CutsceneTarget[] = [];
  for (const [tokenId, { token, fromSeatTarget }] of selected) {
    const start = startAnchors.get(tokenId);
    if (!start) continue;
    const end = endAnchors.get(tokenId) ?? start;
    const endToken = pendingState ? findToken(pendingState, tokenId) : null;
    const factionId =
      displayedState.players[token.seat]?.factionId ?? FACTION_ORDER[token.seat]!;
    targets.push({
      key: tokenId,
      tokenId,
      seat: token.seat,
      index: token.index,
      factionId,
      start: [start[0], start[1], start[2]],
      end: [end[0], end[1], end[2]],
      facing: CUTSCENE_SEAT_FACING[token.seat],
      fromSeatTarget,
      startProgress: token.progress,
      endProgress: endToken?.progress ?? token.progress,
    });
  }
  return targets;
}

/**
 * Centroid and spread of the affected pawns, used by the impact-phase camera
 * to frame the target effect. Includes both the pawns' start and resolved
 * (end) anchors so a pawn that travels during the effect — Sentry returning to
 * base, Strange swapping, Panther advancing, Ghost Rider pushing back — stays
 * inside the frame for the whole sequence.
 */
export function getCutsceneFocus(
  cutsceneLike: Pick<CutsceneState, 'targetTokenIds' | 'targetSeats'> | null,
  displayedState: GameState | null,
  pendingState?: GameState | null,
): { center: [number, number]; spread: number } {
  const fallback = { center: [0, 0] as [number, number], spread: 0 };
  if (!cutsceneLike || !displayedState) return fallback;
  const ids = getCutsceneHiddenTokenIds(cutsceneLike, displayedState);
  if (ids.size === 0) return fallback;
  const startAnchors = computeTokenAnchors(displayedState);
  const endAnchors = pendingState ? computeTokenAnchors(pendingState) : startAnchors;

  const points: Array<[number, number]> = [];
  for (const tokenId of ids) {
    const start = startAnchors.get(tokenId);
    if (start) points.push([start[0], start[2]]);
    const end = endAnchors.get(tokenId);
    if (end) points.push([end[0], end[2]]);
  }
  if (points.length === 0) return fallback;

  let sumX = 0;
  let sumZ = 0;
  for (const point of points) {
    sumX += point[0];
    sumZ += point[1];
  }
  const center: [number, number] = [sumX / points.length, sumZ / points.length];
  let spread = 0;
  for (const point of points) {
    spread = Math.max(spread, Math.hypot(point[0] - center[0], point[1] - center[1]));
  }
  return { center, spread };
}

/**
 * Token ids whose real board pawn should be hidden while the cutscene plays:
 * the short scene renders a cloned pawn for each target instead.
 */
export function getCutsceneHiddenTokenIds(
  cutscene: Pick<CutsceneState, 'targetTokenIds' | 'targetSeats'> | null,
  displayedState: GameState | null,
): Set<string> {
  const hidden = new Set<string>();
  if (!cutscene || !displayedState) return hidden;
  for (const tokenId of cutscene.targetTokenIds ?? []) hidden.add(tokenId);
  for (const seat of cutscene.targetSeats ?? []) {
    const player = displayedState.players[seat];
    if (!player) continue;
    for (const token of player.tokens) hidden.add(token.id);
  }
  return hidden;
}

/**
 * World-space polyline for a pawn moving along the board track from its
 * current progress to its resolved progress. Returns just the anchors when the
 * pawn does not move or starts in base.
 */
export function cutscenePathWorld(target: CutsceneTarget): Vec3[] {
  const points: Vec3[] = [target.start];
  if (
    target.startProgress < 0 ||
    target.endProgress < 0 ||
    target.startProgress === target.endProgress
  ) {
    points.push(target.end);
    return points;
  }
  const step = target.endProgress > target.startProgress ? 1 : -1;
  for (
    let progress = target.startProgress + step;
    progress !== target.endProgress;
    progress += step
  ) {
    if (progress < 0 || progress > 56) break;
    const world = getProgressWorld(target.seat, progress, target.index);
    const surface =
      world.kind === 'base' ? 0.171 : world.kind === 'finish' ? 0.063 : 0.065;
    points.push([world.x, surface, world.z]);
  }
  points.push(target.end);
  return points;
}
