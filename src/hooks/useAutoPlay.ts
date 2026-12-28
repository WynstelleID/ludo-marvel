import { useEffect, useRef } from 'react';
import { getActiveSeat } from '../game/engine/moves';
import { getSingleAutoMove } from '../game/engine/selectors';
import { useGameStore } from '../stores/gameStore';
import { useUiStore } from '../stores/uiStore';

export const AUTO_PLAY_DELAY_MS = 360;

/**
 * Auto Play for human players who only control one movable token.
 *
 * When the move phase has exactly one legal plain move (no Luck Hex pending
 * roll, no skill interaction), the token is moved automatically without the
 * player selecting it. This works with 0 Gauge and never activates skills —
 * skills and dice rolling stay manual.
 */
export function useAutoPlay(): void {
  const displayedState = useGameStore((state) => state.displayedState);
  const locked = useGameStore((state) => state.locked);
  const showResults = useGameStore((state) => state.showResults);
  const pauseOpen = useUiStore((state) => state.pauseOpen);
  const screen = useUiStore((state) => state.screen);
  const handledKeyRef = useRef<string | null>(null);

  const activeSeat =
    displayedState && displayedState.phase === 'move'
      ? getActiveSeat(displayedState)
      : null;
  const activePlayer =
    displayedState && activeSeat !== null
      ? (displayedState.players[activeSeat] ?? null)
      : null;
  const autoMove = displayedState ? getSingleAutoMove(displayedState) : null;
  // A hidden roll (Solar Blast) must stay concealed: auto-moving the token
  // would reveal its value through how far the token travels.
  const autoMoveAllowed =
    autoMove !== null && displayedState !== null && !displayedState.rollHidden;
  const moveKey =
    autoMoveAllowed && autoMove && displayedState && activeSeat !== null
      ? `${displayedState.matchId}:${activeSeat}:${displayedState.turnNumber}:${autoMove.tokenId}:${autoMove.toProgress}`
      : null;
  const shouldAuto =
    screen === 'game' &&
    !locked &&
    !showResults &&
    !pauseOpen &&
    activePlayer?.participantType === 'human' &&
    autoMoveAllowed &&
    moveKey !== null;

  useEffect(() => {
    if (!shouldAuto || moveKey === null || !autoMove) return;
    if (handledKeyRef.current === moveKey) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (useUiStore.getState().pauseOpen) return;
      const store = useGameStore.getState();
      const current = store.displayedState;
      if (!current || store.locked) return;
      const pendingMove = getSingleAutoMove(current);
      if (!pendingMove) return;
      handledKeyRef.current = moveKey;
      store.moveToken(pendingMove.tokenId, true);
    }, AUTO_PLAY_DELAY_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [shouldAuto, moveKey, autoMove]);
}
