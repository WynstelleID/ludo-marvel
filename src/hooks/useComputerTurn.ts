import { useEffect, useRef } from 'react';
import {
  chooseComputerMove,
  chooseComputerSkillTargets,
  decideComputerRollAction,
} from '../ai/computerPolicy';
import { getActiveSeat } from '../game/engine/moves';
import { useGameStore } from '../stores/gameStore';
import { useUiStore } from '../stores/uiStore';

export const COMPUTER_TURN_DELAY_MS = {
  decision: 720,
  target: 680,
  move: 680,
} as const;

export function useComputerTurn(): void {
  const displayedState = useGameStore((state) => state.displayedState);
  const locked = useGameStore((state) => state.locked);
  const showResults = useGameStore((state) => state.showResults);
  const pauseOpen = useUiStore((state) => state.pauseOpen);
  const screen = useUiStore((state) => state.screen);
  const usedSkillKeyRef = useRef<string | null>(null);

  const activeSeat =
    displayedState && displayedState.phase !== 'gameOver'
      ? getActiveSeat(displayedState)
      : null;
  const activePlayer =
    displayedState && activeSeat !== null
      ? (displayedState.players[activeSeat] ?? null)
      : null;
  const isComputer =
    activePlayer !== null && activePlayer.participantType === 'computer';
  const turnKey =
    displayedState && activeSeat !== null
      ? `${displayedState.matchId}:${activeSeat}:${displayedState.turnNumber}`
      : null;

  useEffect(() => {
    if (
      !displayedState ||
      !isComputer ||
      activeSeat === null ||
      turnKey === null ||
      locked ||
      showResults ||
      pauseOpen ||
      screen !== 'game' ||
      displayedState.phase === 'gameOver'
    ) {
      return;
    }

    const phase = displayedState.phase;
    const delay =
      phase === 'skillTarget'
        ? COMPUTER_TURN_DELAY_MS.target
        : phase === 'move'
          ? COMPUTER_TURN_DELAY_MS.move
          : COMPUTER_TURN_DELAY_MS.decision;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (useUiStore.getState().pauseOpen) return;
      const store = useGameStore.getState();
      const current = store.displayedState;
      if (!current || store.locked || current.phase === 'gameOver') return;
      const currentSeat = getActiveSeat(current);
      const currentPlayer = current.players[currentSeat];
      if (
        currentSeat !== activeSeat ||
        currentPlayer?.participantType !== 'computer'
      ) {
        return;
      }

      if (current.phase === 'roll') {
        const skillUsed = usedSkillKeyRef.current === turnKey;
        const decision = decideComputerRollAction(current, activeSeat, skillUsed);
        if (decision.action === 'useSkill') {
          usedSkillKeyRef.current = turnKey;
          store.beginSkill(decision.skillType, true);
        } else {
          store.rollDice(true);
        }
        return;
      }

      if (current.phase === 'skillTarget' && current.pendingSkill) {
        const targets = chooseComputerSkillTargets(current);
        if (!targets) {
          store.cancelSkill(true);
          return;
        }
        for (const tokenId of targets.targetTokenIds) {
          store.toggleSkillTokenTarget(tokenId, true);
        }
        for (const targetSeat of targets.targetSeats) {
          store.toggleSkillSeatTarget(targetSeat, true);
        }
        const selectedCount =
          targets.targetTokenIds.length + targets.targetSeats.length;
        if (selectedCount >= current.pendingSkill.minTargets) {
          store.confirmSkill(true);
        } else {
          store.cancelSkill(true);
        }
        return;
      }

      if (current.phase === 'move') {
        const move = chooseComputerMove(current, activeSeat);
        if (move) store.moveToken(move.tokenId, true);
      }
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [displayedState, isComputer, activeSeat, turnKey, locked, showResults, pauseOpen, screen]);
}
