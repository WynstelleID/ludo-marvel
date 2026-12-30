import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { FACTION_ORDER, type FactionId } from '../../config/factions';
import {
  FINISH_PROGRESS,
  getProgressWorld,
  type Seat,
  type TokenWorldPosition,
} from '../../game/board/geometry';
import { computeValidMoves, getActiveSeat } from '../../game/engine/moves';
import { getSkillTargetTokenIds } from '../../game/engine/selectors';
import type { StatusEffectType } from '../../game/status/statusConfig';
import type { TokenState, ValidMove } from '../../game/engine/types';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { getCutsceneHiddenTokenIds } from '../cinematics/cutsceneTargets';
import { TokenFigure } from './TokenFigure';
import {
  MARKER_HIT_CENTER_Y,
  MARKER_HIT_HEIGHT,
  MARKER_HIT_RADIUS,
  TOKEN_HIT_CENTER_Y,
  TOKEN_HIT_HEIGHT,
  TOKEN_HIT_RADIUS,
  createTokenAssets,
  disposeTokenAssets,
  type TokenAssets,
} from './tokenAssets';
import type { PickMeta } from './tokenPick';

const TOKEN_PICK_META: PickMeta = {
  pickId: 'token',
  pickRadius: TOKEN_HIT_RADIUS,
  pickHalfHeight: TOKEN_HIT_HEIGHT / 2,
};

const MARKER_PICK_META: PickMeta = {
  pickId: 'marker',
  pickRadius: MARKER_HIT_RADIUS,
  pickHalfHeight: MARKER_HIT_HEIGHT / 2,
};

const SURFACE_BY_KIND: Record<TokenWorldPosition['kind'], number> = {
  base: 0.171,
  ring: 0.065,
  lane: 0.065,
  finish: 0.063,
};

const SEAT_FACING: Record<Seat, number> = {
  0: Math.PI / 4,
  1: -Math.PI / 4,
  2: (-3 * Math.PI) / 4,
  3: (3 * Math.PI) / 4,
};

const TOKEN_SCALE = 1.12;

const PREVIEW_TOKENS: TokenState[] = ([0, 1, 2, 3] as Seat[]).flatMap((seat) =>
  ([0, 1, 2, 3] as const).map((index) => ({
    id: `preview-s${seat}-t${index}`,
    seat,
    index,
    progress: -1,
  })),
);

type MotionPoint = [number, number, number];

interface MotionView {
  kind: 'move' | 'return';
  startedAt: number;
  delay: number;
  duration: number;
  fromProgress: number;
  points: MotionPoint[];
}

interface TokenViewData {
  token: TokenState;
  factionId: FactionId;
  anchor: [number, number, number];
  facing: number;
  cellKey: string;
  motion: MotionView | null;
}

type RingState = 'none' | 'active' | 'movable' | 'selected' | 'target' | 'targetSelected';

function getOffsetForGroup(count: number, index: number): [number, number] {
  if (count <= 1) return [0, 0];
  const radius = count === 2 ? 0.19 : 0.23;
  const angle = Math.PI * 0.5 + (index / count) * Math.PI * 2;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

function buildTokenViews(
  tokens: TokenState[],
  overrides: ReturnType<typeof useGameStore.getState>['overrides'],
  displayedState: ReturnType<typeof useGameStore.getState>['displayedState'],
): TokenViewData[] {
  const baseEntries = tokens.map((token) => {
    const override = overrides[token.id];
    const progress = override?.progress ?? token.progress;
    const sourceProgress = override?.motion ? override.motion.fromProgress : progress;
    const world = getProgressWorld(token.seat, progress, token.index);
    const sourceWorld = getProgressWorld(token.seat, sourceProgress, token.index);
    const factionId: FactionId = displayedState
      ? (displayedState.players[token.seat]?.factionId ?? FACTION_ORDER[token.seat]!)
      : FACTION_ORDER[token.seat]!;
    return { token, override, world, sourceWorld, factionId };
  });

  function computeOffsets(
    getWorld: (entry: (typeof baseEntries)[number]) => TokenWorldPosition,
  ): Map<string, [number, number]> {
    const grouped = new Map<string, typeof baseEntries>();
    for (const entry of baseEntries) {
      const cellWorld = getWorld(entry);
      if (cellWorld.kind !== 'ring' && cellWorld.kind !== 'lane') continue;
      const list = grouped.get(cellWorld.cellKey) ?? [];
      list.push(entry);
      grouped.set(cellWorld.cellKey, list);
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
    return offsets;
  }

  const targetOffsets = computeOffsets((entry) => entry.world);
  const sourceOffsets = computeOffsets((entry) => entry.sourceWorld);

  return baseEntries.map(({ token, override, world, factionId }) => {
    const [targetX, targetZ] = targetOffsets.get(token.id) ?? [0, 0];
    const [sourceX, sourceZ] = sourceOffsets.get(token.id) ?? [0, 0];
    const anchor: [number, number, number] = [
      world.x + targetX,
      SURFACE_BY_KIND[world.kind],
      world.z + targetZ,
    ];

    let motion: MotionView | null = null;
    if (override?.motion) {
      const sourceMotion = override.motion;
      const progressSequence =
        sourceMotion.kind === 'move'
          ? [sourceMotion.fromProgress, ...sourceMotion.path]
          : [sourceMotion.fromProgress, -1];
      const points: MotionPoint[] = progressSequence.map((progress, index) => {
        const targetWorld = getProgressWorld(token.seat, progress, token.index);
        let offsetX = 0;
        let offsetZ = 0;
        if (targetWorld.kind === 'ring' || targetWorld.kind === 'lane') {
          if (index === 0) {
            offsetX = sourceX;
            offsetZ = sourceZ;
          } else if (
            sourceMotion.kind === 'move' &&
            progress === sourceMotion.toProgress
          ) {
            offsetX = targetX;
            offsetZ = targetZ;
          }
        }
        return [
          targetWorld.x + offsetX,
          SURFACE_BY_KIND[targetWorld.kind],
          targetWorld.z + offsetZ,
        ];
      });
      if (points.length >= 2) {
        motion = {
          kind: sourceMotion.kind,
          startedAt: sourceMotion.startedAt,
          delay: sourceMotion.delay,
          duration: sourceMotion.duration,
          fromProgress: sourceMotion.fromProgress,
          points,
        };
      }
    }

    return {
      token,
      factionId,
      anchor,
      facing: SEAT_FACING[token.seat],
      cellKey: world.cellKey,
      motion,
    };
  });
}

function Token3D({
  view,
  assets,
  ringState,
  interactive,
  canHover,
  isSelected,
  statusTypes,
  onSelect,
}: {
  view: TokenViewData;
  assets: TokenAssets;
  ringState: RingState;
  interactive: boolean;
  canHover: boolean;
  isSelected: boolean;
  statusTypes: StatusEffectType[];
  onSelect: (tokenId: string) => void;
}) {
  const { token, factionId, anchor, facing, motion } = view;
  const outerRef = useRef<THREE.Group>(null);
  const innerRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Group>(null);
  const debuffRef = useRef<THREE.Group>(null);
  const scaleRef = useRef(TOKEN_SCALE);
  const [hovered, setHovered] = useState(false);

  const materials = assets.factions[factionId];
  const geometries = assets.geometries;

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
    };
  }, []);

  useFrame((_, delta) => {
    const inner = innerRef.current;
    if (!inner) return;
    const now = performance.now();
    const time = now / 1000;

    let dx = 0;
    let dz = 0;
    let dy = 0;
    let spin = 0;
    let extraScale = 1;
    let inMotion = false;

    if (motion) {
      const elapsed = now - motion.startedAt;
      if (motion.kind === 'move') {
        if (elapsed < motion.duration && motion.points.length >= 2) {
          inMotion = true;
          const t = Math.max(0, Math.min(1, elapsed / motion.duration));
          const segments = motion.points.length - 1;
          const scaled = t * segments;
          const segmentIndex = Math.min(Math.floor(scaled), segments - 1);
          const local = scaled - segmentIndex;
          const p0 = motion.points[segmentIndex]!;
          const p1 = motion.points[segmentIndex + 1]!;
          const smooth = local * local * (3 - 2 * local);
          const worldX = p0[0] + (p1[0] - p0[0]) * smooth;
          const worldZ = p0[2] + (p1[2] - p0[2]) * smooth;
          const worldY = p0[1] + (p1[1] - p0[1]) * smooth;
          const hopHeight = motion.fromProgress === -1 && segments === 1 ? 0.56 : 0.115;
          const arc = Math.sin(Math.PI * local) * hopHeight;
          const glide =
            Math.sin(Math.PI * t) * (motion.fromProgress === -1 ? 0.05 : 0.03);
          dx = worldX - anchor[0];
          dz = worldZ - anchor[2];
          dy = worldY - anchor[1] + arc + glide;
        }
      } else {
        const p0 = motion.points[0]!;
        const p1 = motion.points[1]!;
        if (elapsed < motion.delay) {
          inMotion = true;
          dx = p0[0] - anchor[0] + Math.sin(now * 0.055) * 0.016;
          dz = p0[2] - anchor[2];
          dy = p0[1] - anchor[1] + Math.abs(Math.sin(now * 0.016)) * 0.035;
        } else if (elapsed < motion.delay + motion.duration) {
          inMotion = true;
          const t = Math.max(0, Math.min(1, (elapsed - motion.delay) / motion.duration));
          const smooth = t * t * (3 - 2 * t);
          dx = p0[0] + (p1[0] - p0[0]) * smooth - anchor[0];
          dz = p0[2] + (p1[2] - p0[2]) * smooth - anchor[2];
          const worldY = p0[1] + (p1[1] - p0[1]) * smooth;
          dy = worldY - anchor[1] + Math.sin(Math.PI * t) * 1.05;
          spin = t * Math.PI * 2.4;
          extraScale = 1 + Math.sin(Math.PI * t) * 0.11;
        }
      }
    }

    if (!inMotion) {
      const idle = Math.sin(time * 1.7 + token.index * 1.3 + token.seat * 0.7) * 0.014;
      const lift = isSelected ? 0.062 : hovered ? 0.028 : 0;
      dy = lift + idle;
    }

    inner.position.set(dx, dy, dz);
    inner.rotation.y = facing + spin;

    const targetScale =
      TOKEN_SCALE * (inMotion ? 1 : isSelected ? 1.13 : hovered ? 1.075 : 1);
    const blend = Math.min(1, Math.max(0.05, delta * 13));
    scaleRef.current += (targetScale - scaleRef.current) * blend;
    inner.scale.setScalar(scaleRef.current * extraScale);

    const ringGroup = ringRef.current;
    if (ringGroup) {
      const baseScale =
        ringState === 'targetSelected'
          ? 1.25
          : ringState === 'target'
            ? 1.14
            : ringState === 'selected'
              ? 1.22
              : ringState === 'movable'
                ? 1.12
                : 0.94;
      const pulse =
        ringState === 'targetSelected'
          ? 1 + Math.sin(now * 0.007) * 0.09
          : ringState === 'target'
            ? 1 + Math.sin(now * 0.005 + token.index) * 0.075
            : ringState === 'selected'
              ? 1 + Math.sin(now * 0.006) * 0.085
              : ringState === 'movable'
                ? 1 + Math.sin(now * 0.0045 + token.index) * 0.065
                : 1 + Math.sin(now * 0.0025 + token.seat) * 0.035;
      ringGroup.scale.setScalar(baseScale * pulse);
    }

    const debuffGroup = debuffRef.current;
    if (debuffGroup) {
      const pulse = 1 + Math.sin(now * 0.0062 + token.index * 1.7) * 0.065;
      debuffGroup.scale.setScalar(pulse);
    }
  });

  const ringMaterial =
    ringState === 'targetSelected'
      ? assets.ringTargetSelectedMaterial
      : ringState === 'target'
        ? assets.ringTargetMaterial
        : ringState === 'selected'
          ? materials.ringSelected
          : ringState === 'movable'
            ? materials.ringMovable
            : ringState === 'active'
              ? materials.ringActive
              : null;

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > 8) return;
    event.stopPropagation();
    if (!interactive) return;
    onSelect(token.id);
  };

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (!interactive) return;
    setHovered(canHover);
    if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
  };

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    setHovered(false);
    if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
  };

  return (
    <group ref={outerRef} name={`token-${token.id}`} position={anchor}>
      {ringMaterial ? (
        <group ref={ringRef}>
          <mesh
            geometry={geometries.ring}
            material={ringMaterial}
            position={[0, 0.012, 0]}
            renderOrder={1}
          />
          <mesh
            geometry={geometries.ringOuter}
            material={ringMaterial}
            position={[0, 0.012, 0]}
            renderOrder={1}
          />
        </group>
      ) : null}
      <group ref={innerRef} name={`token-body-${token.id}`}>
        {statusTypes.length > 0 ? (
          <group ref={debuffRef}>
            {statusTypes.map((type, index) => (
              <mesh
                key={type}
                geometry={geometries.ringOuter}
                material={
                  assets.statusMaterials[type as keyof typeof assets.statusMaterials] ??
                  assets.statusMaterials.sharedTileProtection
                }
                position={[0, 1.32 + index * 0.13, 0]}
                scale={[0.98 - index * 0.07, 1, 0.98 - index * 0.07]}
                renderOrder={2}
              />
            ))}
          </group>
        ) : null}
        <TokenFigure factionId={factionId} assets={assets} />
        {interactive ? (
          <mesh
            geometry={geometries.hit}
            material={assets.hitMaterial}
            position={[0, TOKEN_HIT_CENTER_Y, 0]}
            userData={{ ...TOKEN_PICK_META, pickId: token.id }}
            onClick={handleClick}
            onPointerOver={handlePointerOver}
            onPointerOut={handlePointerOut}
          />
        ) : null}
      </group>
    </group>
  );
}

function DestinationMarker({
  assets,
  factionId,
  move,
  token,
}: {
  assets: TokenAssets;
  factionId: FactionId;
  move: ValidMove;
  token: TokenState;
}) {
  const pulseRef = useRef<THREE.Group>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const materials = assets.factions[factionId];
  const geometries = assets.geometries;

  const targetWorld = useMemo(
    () => getProgressWorld(token.seat, move.toProgress, token.index),
    [move.toProgress, token.index, token.seat],
  );

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
    };
  }, []);

  useFrame(() => {
    const now = performance.now();
    const group = pulseRef.current;
    if (group) {
      const pulse = 1 + Math.sin(now * 0.0055) * 0.085;
      group.scale.setScalar(pulse);
    }
    const beacon = beaconRef.current;
    if (beacon) {
      beacon.position.y = 1.56 + Math.sin(now * 0.0042) * 0.075;
      beacon.rotation.y = now * 0.0028;
      beacon.scale.setScalar(1 + Math.sin(now * 0.0062) * 0.12);
    }
  });

  const surface = SURFACE_BY_KIND[targetWorld.kind];

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > 8) return;
    event.stopPropagation();
    useGameStore.getState().moveSelectedToken();
  };

  const handleOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
  };

  const handleOut = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
  };

  return (
    <group position={[targetWorld.x, surface + 0.012, targetWorld.z]}>
      <group ref={pulseRef}>
        <mesh
          geometry={geometries.ring}
          material={materials.ringSelected}
          scale={[1.2, 1, 1.2]}
          renderOrder={2}
        />
        <mesh
          geometry={geometries.ringOuter}
          material={materials.ringSelected}
          scale={[1.16, 1, 1.16]}
          renderOrder={2}
        />
        <mesh
          geometry={geometries.glowPlane}
          material={materials.glowPlane}
          position={[0, 0.015, 0]}
          scale={[1.05, 1, 1.05]}
          renderOrder={2}
        />
      </group>
      <mesh
        geometry={geometries.markerBeam}
        material={materials.beam}
        position={[0, 0.46, 0]}
      />
      <mesh
        ref={beaconRef}
        material={materials.ringSelected}
        position={[0, 1.56, 0]}
        scale={[1.25, 1.25, 1.25]}
        renderOrder={3}
      >
        <octahedronGeometry args={[0.085, 0]} />
      </mesh>
      <mesh
        geometry={geometries.markerHit}
        material={assets.hitMaterial}
        position={[0, MARKER_HIT_CENTER_Y, 0]}
        userData={MARKER_PICK_META}
        onClick={handleClick}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
      />
    </group>
  );
}

export function TokenLayer() {
  const displayedState = useGameStore((state) => state.displayedState);
  const overrides = useGameStore((state) => state.overrides);
  const selectedTokenId = useGameStore((state) => state.selectedTokenId);
  const locked = useGameStore((state) => state.locked);
  const showResults = useGameStore((state) => state.showResults);
  const skillSelections = useGameStore((state) => state.skillSelections);
  const cutscene = useGameStore((state) => state.cutscene);
  const screen = useUiStore((state) => state.screen);

  const assets = useMemo(() => createTokenAssets(), []);
  useEffect(() => {
    return () => disposeTokenAssets(assets);
  }, [assets]);

  const tokens = useMemo(() => {
    if (!displayedState) return PREVIEW_TOKENS;
    return displayedState.order.flatMap(
      (seat) => displayedState.players[seat]?.tokens ?? [],
    );
  }, [displayedState]);

  const views = useMemo(
    () => buildTokenViews(tokens, overrides, displayedState),
    [tokens, overrides, displayedState],
  );

  const activeSeat = displayedState ? getActiveSeat(displayedState) : null;
  const phase = displayedState?.phase ?? null;
  const validMoves = useMemo(() => {
    if (
      !displayedState ||
      displayedState.phase !== 'move' ||
      displayedState.dice === null
    ) {
      return [];
    }
    return computeValidMoves(
      displayedState,
      getActiveSeat(displayedState),
      displayedState.dice,
      displayedState.diceBase ?? displayedState.dice,
    );
  }, [displayedState]);

  const validTokenIds = useMemo(
    () => new Set(validMoves.map((move) => move.tokenId)),
    [validMoves],
  );
  // During a hidden roll the value (and therefore which tokens can move) stays
  // concealed; the player may still try any of their tokens.
  const hiddenRoll = Boolean(displayedState?.rollHidden);

  const statusTypesById = useMemo(() => {
    const map = new Map<string, StatusEffectType[]>();
    if (!displayedState) return map;
    for (const status of displayedState.statusEffects) {
      const tokenIds = [status.targetTokenId, status.secondaryTokenId].filter(
        (tokenId): tokenId is string => Boolean(tokenId),
      );
      for (const tokenId of tokenIds) {
        if (status.type === 'sharedTileProtection' && tokenId !== status.targetTokenId) {
          continue;
        }
        const list = map.get(tokenId) ?? [];
        if (!list.includes(status.type)) list.push(status.type);
        map.set(tokenId, list);
      }
    }
    return map;
  }, [displayedState]);

  const skillTargetIds = useMemo(
    () => new Set(displayedState ? getSkillTargetTokenIds(displayedState) : []),
    [displayedState],
  );

  const interactive = screen === 'game' && !!displayedState && !showResults;
  const activePlayerForTurn =
    activeSeat !== null && displayedState ? displayedState.players[activeSeat] : null;
  const activeComputer = activePlayerForTurn?.participantType === 'computer';
  const canInteract = interactive && !locked && !activeComputer;

  const selectedToken = selectedTokenId
    ? (tokens.find((token) => token.id === selectedTokenId) ?? null)
    : null;
  const selectedMove = selectedToken
    ? (validMoves.find((move) => move.tokenId === selectedToken.id) ?? null)
    : null;
  const selectedFaction =
    selectedToken && displayedState
      ? (displayedState.players[selectedToken.seat]?.factionId ?? null)
      : null;

  // The cutscene renders cloned pawns for the affected tokens in its own
  // choreography (e.g. Sentry's sinking pawn), so hide the real board pawns
  // until the cinematic restores.
  const cutsceneHiddenIds = useMemo(
    () => getCutsceneHiddenTokenIds(cutscene, displayedState),
    [cutscene, displayedState],
  );

  const handleSelect = (clickedTokenId: string) => {
    const store = useGameStore.getState();
    if (!displayedState) return;
    if (!canInteract) {
      if (!locked) store.selectToken(clickedTokenId);
      return;
    }
    if (phase === 'skillTarget') {
      if (skillTargetIds.has(clickedTokenId)) {
        store.toggleSkillTokenTarget(clickedTokenId);
      }
      return;
    }

    const clickedView = views.find((view) => view.token.id === clickedTokenId);
    const ownOnCell =
      clickedView && activeSeat !== null
        ? views
            .filter(
              (view) =>
                view.cellKey === clickedView.cellKey && view.token.seat === activeSeat,
            )
            .map((view) => view.token.id)
        : [];

    if (phase === 'move' && ownOnCell.length > 0) {
      const candidates = hiddenRoll
        ? ownOnCell
        : ownOnCell.filter((tokenId) => validTokenIds.has(tokenId));
      if (candidates.length > 1) {
        store.openTokenChooser(candidates);
        return;
      }
      if (candidates.length === 1) {
        store.selectToken(candidates[0]!);
        return;
      }
    }

    if (ownOnCell.length > 0 && !ownOnCell.includes(clickedTokenId)) {
      store.selectToken(ownOnCell[0]!);
      return;
    }
    store.selectToken(clickedTokenId);
  };

  return (
    <group>
      {views.map((view) => {
        if (cutsceneHiddenIds.has(view.token.id)) return null;
        const hasMotion = Boolean(view.motion);
        const targetable =
          canInteract && phase === 'skillTarget' && skillTargetIds.has(view.token.id);
        const targetSelected =
          targetable && skillSelections.tokenIds.includes(view.token.id);
        const isOwnTurn =
          canInteract && activeSeat === view.token.seat && phase !== 'skillTarget';
        const canMove =
          isOwnTurn &&
          (hiddenRoll || validTokenIds.has(view.token.id)) &&
          view.token.progress < FINISH_PROGRESS;
        const isSelected = canInteract && selectedTokenId === view.token.id;
        let ringState: RingState = 'none';
        if (targetable && !hasMotion) {
          ringState = targetSelected ? 'targetSelected' : 'target';
        } else if (
          canInteract &&
          displayedState &&
          phase !== 'gameOver' &&
          phase !== 'skillTarget' &&
          !hasMotion &&
          view.token.seat === activeSeat
        ) {
          ringState = isSelected
            ? 'selected'
            : hiddenRoll
              ? 'active'
              : canMove
                ? 'movable'
                : 'active';
        }
        return (
          <Token3D
            key={view.token.id}
            view={view}
            assets={assets}
            ringState={ringState}
            interactive={interactive && !activeComputer}
            canHover={targetable || isOwnTurn}
            isSelected={isSelected}
            statusTypes={statusTypesById.get(view.token.id) ?? []}
            onSelect={handleSelect}
          />
        );
      })}
      {selectedToken &&
      selectedMove &&
      !selectedMove.pendingStun &&
      selectedFaction &&
      canInteract &&
      phase === 'move' &&
      displayedState &&
      !displayedState.rollHidden ? (
        <DestinationMarker
          assets={assets}
          factionId={selectedFaction}
          move={selectedMove}
          token={selectedToken}
        />
      ) : null}
    </group>
  );
}

export type { TokenViewData };
