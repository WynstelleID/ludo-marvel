import { useEffect, useRef } from 'react';
import {
  chooseComputerMove,
  chooseComputerSkillTargets,
  decideComputerRollAction,
} from '../ai/computerPolicy';
import { getActiveSeat } from '../game/engine/moves';
import { getPendingDiceActorSeat } from '../game/engine/types';
import { useGameStore } from '../stores/gameStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useUiStore } from '../stores/uiStore';

export const COMPUTER_TURN_DELAY_MS = {
  decision: 720,
  target: 680,
  move: 680,
  pendingDice: 720,
} as const;

export function useComputerTurn(): void {
  const displayedState = useGameStore((state) => state.displayedState);
  const locked = useGameStore((state) => state.locked);
  const showResults = useGameStore((state) => state.showResults);
  const pauseOpen = useUiStore((state) => state.pauseOpen);
  const screen = useUiStore((state) => state.screen);
  const comStrategy = useSettingsStore((state) => state.comStrategy);
  const usedSkillKeyRef = useRef<string | null>(null);

  const pendingDice = displayedState?.pendingDice ?? null;
  const pendingActorSeat = pendingDice ? getPendingDiceActorSeat(pendingDice) : null;
  const pendingActor =
    displayedState && pendingActorSeat !== null
      ? (displayedState.players[pendingActorSeat] ?? null)
      : null;
  const pendingActorIsComputer =
    pendingActor !== null && pendingActor.participantType === 'computer';
  const pendingKey =
    displayedState && pendingDice && pendingActorSeat !== null
      ? `${displayedState.matchId}:${pendingActorSeat}:${displayedState.turnNumber}:${pendingDice.kind}:${
          pendingDice.kind === 'defenseDuel' ? (pendingDice.defenderRoll ?? 'x') : 'x'
        }`
      : null;

  const activeSeat =
    displayedState && displayedState.phase !== 'gameOver'
      ? getActiveSeat(displayedState)
      : null;
  const activePlayer =
    displayedState && activeSeat !== null
      ? (displayedState.players[activeSeat] ?? null)
      : null;
  const isComputer = activePlayer !== null && activePlayer.participantType === 'computer';
  const turnKey =
    displayedState && activeSeat !== null
      ? `${displayedState.matchId}:${activeSeat}:${displayedState.turnNumber}`
      : null;

  // Manual dice interactions (Luck Hex extra D6, Sentry/Thor defense duels) are
  // resolved by whoever owns the pending roll — human or computer.
  useEffect(() => {
    if (
      !displayedState ||
      !pendingActorIsComputer ||
      pendingKey === null ||
      locked ||
      showResults ||
      pauseOpen ||
      screen !== 'game' ||
      displayedState.phase !== 'pendingDice'
    ) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (useUiStore.getState().pauseOpen) return;
      const store = useGameStore.getState();
      const current = store.displayedState;
      if (!current || store.locked || current.phase !== 'pendingDice') return;
      store.rollPendingDice(true);
    }, COMPUTER_TURN_DELAY_MS.pendingDice);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    displayedState,
    pendingActorIsComputer,
    pendingKey,
    locked,
    showResults,
    pauseOpen,
    screen,
  ]);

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
      if (currentSeat !== activeSeat || currentPlayer?.participantType !== 'computer') {
        return;
      }

      if (current.phase === 'pendingDice') {
        return;
      }
      if (current.phase === 'roll') {
        const skillUsed = usedSkillKeyRef.current === turnKey;
        const decision = decideComputerRollAction(current, activeSeat, skillUsed, {
          strategy: comStrategy,
        });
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
        const selectedCount = targets.targetTokenIds.length + targets.targetSeats.length;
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
  }, [
    displayedState,
    isComputer,
    activeSeat,
    turnKey,
    locked,
    showResults,
    pauseOpen,
    screen,
    comStrategy,
  ]);
}
