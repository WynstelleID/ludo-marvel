import { motion } from 'framer-motion';
import { FACTIONS } from '../../config/factions';
import { computeValidMoves, getActiveSeat } from '../../game/engine/moves';
import {
  getNextRollDiePreview,
  getPendingSkillDefinition,
} from '../../game/engine/selectors';
import { useGameStore } from '../../stores/gameStore';
import type { GameState } from '../../game/engine/types';
import { getPendingDiceActorSeat } from '../../game/engine/types';
import type { ActiveStep } from '../../game/presentation/timeline';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { FactionSigil } from '../ui/Icons';

function getPhaseHint(
  state: GameState,
  locked: boolean,
  activeStep: ActiveStep | null,
  selectedTokenId: string | null,
  hasValidMoves: boolean,
  hasStunnedToken: boolean,
  doomPassive: boolean,
  mindHexCurse: boolean,
  computerTurn: boolean,
): string {
  if (state.phase === 'gameOver') return 'Match complete';
  if (locked && activeStep) {
    const step = activeStep.step;
    switch (step.kind) {
      case 'dice':
        return step.skillName
          ? `Rolling ultimate D4…`
          : step.bonusPending
            ? 'Rolling D6…'
            : step.bonus
              ? step.dieType === 'd2'
                ? 'Rolling bonus D2…'
                : 'Rolling D6 + D2…'
              : 'Rolling the dice…';
      case 'duelDie':
        return step.role === 'defender' ? 'Rolling defense D6…' : 'Rolling attack D6…';
      case 'luckHexRolled':
        return 'Luck Hex rolled';
      case 'mjolnirRolled':
        return 'Flight of Mjolnir D3 rolled';
      case 'stunConsumed':
        return 'STUN breaks — roll consumed';
      case 'move':
        return 'Advancing a token…';
      case 'capture':
        return 'Stomp impact!';
      case 'finish':
        return 'Token reached home!';
      case 'skill':
        return `${step.name} activates…`;
      case 'ultimateCast':
        return `${step.name}!`;
      case 'ultimateEnd':
        return 'Returning to the board…';
      case 'skillReturn':
        return 'Shadow of the Void…';
      case 'passiveDefense':
        return step.defended ? 'Stomp prevented!' : 'Stomp proceeds';
      case 'status':
        return 'Status effect applied';
      case 'gauge':
        return step.delta > 0 ? 'Gauge gained' : 'Gauge spent';
      case 'victory':
        return 'Victory rises…';
      case 'notice':
        if (step.noticeType === 'noMoves') return 'No legal moves';
        if (step.noticeType === 'extraTurn') return 'Extra turn earned';
        return 'Turn skipped';
    }
  }
  if (state.phase === 'pendingDice' && state.pendingDice) {
    const pending = state.pendingDice;
    const actorSeat = getPendingDiceActorSeat(pending);
    const actor = state.players[actorSeat];
    const actorComputer = actor?.participantType === 'computer';
    if (actorComputer) return 'COM is resolving the dice…';
    if (pending.kind === 'doomBonus') {
      return 'There Is Only Doom — roll the bonus D2';
    }
    if (pending.kind === 'luckHex') {
      return 'Luck Hex — roll the additional D6';
    }
    if (pending.kind === 'mjolnirFlight') {
      return 'Flight of Mjolnir — roll the D3';
    }
    const actorName = actor ? FACTIONS[actor.factionId].name : 'Player';
    return pending.defenderRoll === null
      ? `Defense duel — ${actorName} (defender) rolls D6`
      : `Defense duel — ${actorName} (attacker) rolls D6`;
  }
  if (computerTurn) {
    if (state.phase === 'skillTarget') return 'COM is choosing targets…';
    if (state.phase === 'move') return 'COM is moving a token…';
    return 'COM is thinking…';
  }
  if (state.phase === 'skillTarget' && state.pendingSkill) {
    const definition = getPendingSkillDefinition(state);
    if (state.pendingSkill.rollLimit !== null) {
      return `D4 rolled ${state.pendingSkill.rollLimit} — choose up to ${state.pendingSkill.maxTargets} targets`;
    }
    return definition ? `${definition.name} — choose targets` : 'Choose skill targets';
  }
  if (state.phase === 'move') {
    if (selectedTokenId) {
      return state.rollHidden
        ? 'Hidden dice — tap Move Token'
        : 'Choose a highlighted tile';
    }
    if (state.rollHidden) return 'Hidden dice — pick a token to move';
    if (hasValidMoves) return 'Select a token to move';
    if (hasStunnedToken) return 'Stunned — attempt a move to break STUN';
    if (state.dice !== null) {
      return state.diceBonus
        ? `Roll ${state.dice} (D6 ${state.diceBase ?? ''} + D2 ${state.diceBonus.value}) — no move`
        : `Roll ${state.dice} — no move`;
    }
    return 'Select a token to move';
  }
  if (doomPassive) return 'D6 + D2 active · Roll the dice';
  if (mindHexCurse) return 'D4 curse · Roll the dice';
  return 'Roll the dice';
}

export function TurnBanner({ compact = false }: { compact?: boolean }) {
  const displayedState = useGameStore((state) => state.displayedState);
  const locked = useGameStore((state) => state.locked);
  const activeStep = useGameStore((state) => state.activeStep);
  const selectedTokenId = useGameStore((state) => state.selectedTokenId);
  const reducedMotion = useReducedMotion();

  if (!displayedState) return null;
  const seat = getActiveSeat(displayedState);
  const player = displayedState.players[seat];
  if (!player) return null;
  const displayedMoves =
    displayedState.phase === 'move' && displayedState.dice !== null
      ? computeValidMoves(
          displayedState,
          seat,
          displayedState.dice,
          displayedState.diceBase ?? displayedState.dice,
        )
      : [];

  const faction = FACTIONS[player.factionId];
  const palette = faction.palette;
  const isComputer = player.participantType === 'computer';
  const preview = getNextRollDiePreview(displayedState, seat);
  const plainMoves = displayedMoves.filter((move) => !move.pendingStun);
  const hint = getPhaseHint(
    displayedState,
    locked,
    activeStep,
    selectedTokenId,
    plainMoves.length > 0,
    displayedMoves.some((move) => move.pendingStun),
    preview.doomPassive,
    preview.mindHexCurse,
    isComputer,
  );

  return (
    <motion.div
      key={`turn-${seat}-${displayedState.phase === 'gameOver' ? 'done' : 'live'}`}
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.26 }}
      className={`glass-panel-soft flex min-w-0 items-center rounded-2xl ${
        compact
          ? 'gap-2 px-2 py-1.5'
          : 'gap-2.5 px-2.5 py-2 sm:gap-3 sm:rounded-[22px] sm:px-4 sm:py-3'
      }`}
      style={{
        borderColor: `${palette.accent}38`,
        boxShadow: `0 14px 38px rgba(0,0,0,0.38), 0 0 32px -18px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.07)`,
      }}
    >
      <div
        className={`relative grid flex-none place-items-center rounded-xl border ${
          compact ? 'h-9 w-9' : 'h-11 w-11 sm:h-14 sm:w-14 sm:rounded-2xl'
        }`}
        style={{
          borderColor: `${palette.accent}66`,
          background: `radial-gradient(circle at 32% 24%, ${palette.primary}55, ${palette.dark} 78%)`,
          color: palette.accent,
          boxShadow: `0 0 26px -8px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.16)`,
        }}
      >
        <FactionSigil
          factionId={player.factionId}
          className={compact ? 'h-5 w-5' : 'h-7 w-7 sm:h-9 sm:w-9'}
        />
        <span
          className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-slate-950 shadow-[0_0_8px_currentColor]"
          style={{ background: palette.accent, color: palette.accent }}
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span
            className={`font-black uppercase tracking-[0.2em] text-slate-400/80 ${
              compact ? 'text-[7px]' : 'text-[8px] sm:text-[9px]'
            }`}
          >
            {compact ? `${faction.name} · turn` : `Current turn · ${faction.name}`}
          </span>
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ background: palette.accent, boxShadow: `0 0 8px ${palette.glow}` }}
          />
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
          <span
            className={`truncate font-black leading-tight tracking-tight text-white ${
              compact ? 'text-[13px]' : 'text-[15px] sm:text-lg'
            }`}
          >
            {player.name}
          </span>
          {isComputer ? (
            <span className="flex-none rounded border border-amber-200/25 bg-amber-200/10 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[0.1em] text-amber-100/85">
              COM
            </span>
          ) : null}
        </div>
        <div
          className={`mt-0.5 font-semibold leading-snug ${
            compact ? 'truncate text-[9px]' : 'line-clamp-2 text-[10px] sm:text-[11px]'
          }`}
          style={{ color: palette.accent }}
        >
          {hint}
        </div>
      </div>
      {!compact ? (
        <div className="hidden min-w-0 flex-col items-end gap-1 pl-2 text-right xl:flex" />
      ) : null}
    </motion.div>
  );
}
