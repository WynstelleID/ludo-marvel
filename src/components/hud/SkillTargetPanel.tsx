import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioManager } from '../../audio/AudioManager';
import { FACTIONS } from '../../config/factions';
import { getActiveSeat } from '../../game/engine/moves';
import {
  getPendingSkillDefinition,
  getSkillTargetOptions,
} from '../../game/engine/selectors';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { CheckIcon, FactionSigil, InfoIcon } from '../ui/Icons';

export function SkillTargetPanel() {
  const displayedState = useGameStore((state) => state.displayedState);
  const locked = useGameStore((state) => state.locked);
  const skillSelections = useGameStore((state) => state.skillSelections);
  const reducedMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);

  const pending = displayedState?.pendingSkill ?? null;
  const activePlayer =
    displayedState && displayedState.phase !== 'gameOver'
      ? displayedState.players[getActiveSeat(displayedState)]
      : null;
  const activeComputer = activePlayer?.participantType === 'computer';
  const open = Boolean(
    !locked &&
      displayedState &&
      displayedState.phase === 'skillTarget' &&
      pending &&
      !activeComputer,
  );

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        useGameStore.getState().cancelSkill();
      }
    };
    window.addEventListener('keydown', handleKey);
    const timer = window.setTimeout(() => panelRef.current?.focus(), 50);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.clearTimeout(timer);
    };
  }, [open]);

  if (!displayedState || !pending) return <AnimatePresence />;

  const definition = getPendingSkillDefinition(displayedState);
  const owner = displayedState.players[pending.seat];
  const ownerFaction = owner ? FACTIONS[owner.factionId] : FACTIONS.doom;
  const palette = ownerFaction.palette;
  const options = open ? getSkillTargetOptions(displayedState) : [];
  const tokenTargetMode = pending.targetType !== 'enemyPlayer';
  const selectedCount = tokenTargetMode
    ? skillSelections.tokenIds.length
    : skillSelections.seats.length;
  const canConfirm =
    selectedCount >= pending.minTargets && selectedCount <= pending.maxTargets;

  if (!definition) return <AnimatePresence />;

  const handleToggle = (option: (typeof options)[number]) => {
    audioManager.playClick();
    if (option.target.kind === 'token') {
      useGameStore.getState().toggleSkillTokenTarget(option.target.tokenId);
    } else {
      useGameStore.getState().toggleSkillSeatTarget(option.target.seat);
    }
  };

  const isSelected = (option: (typeof options)[number]) => {
    if (option.target.kind === 'token') {
      return skillSelections.tokenIds.includes(option.target.tokenId);
    }
    return skillSelections.seats.includes(option.target.seat);
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="pointer-events-none fixed inset-0 z-[66] flex items-center justify-center px-3"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          role="presentation"
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="false"
            aria-labelledby="skill-target-title"
            className="glass-panel pointer-events-auto relative flex max-h-[min(70vh,560px)] w-full max-w-md flex-col overflow-hidden rounded-[24px] outline-none"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{
              borderColor: `${palette.accent}55`,
              boxShadow: `0 22px 60px rgba(0,0,0,0.55), 0 0 48px -20px ${palette.glow}`,
            }}
          >
            <div className="flex items-start gap-3 border-b border-white/[0.07] px-4 py-3">
              <div
                className="grid h-10 w-10 flex-none place-items-center rounded-2xl border"
                style={{
                  borderColor: `${palette.accent}66`,
                  background: `radial-gradient(circle at 35% 25%, ${palette.primary}55, ${palette.dark} 78%)`,
                  color: palette.accent,
                }}
              >
                <FactionSigil factionId={ownerFaction.id} className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className="text-[8px] font-black uppercase tracking-[0.2em]"
                  style={{ color: palette.accent }}
                >
                  {pending.skillType === 'ultimate' ? 'Ultimate' : 'Active'} skill ·{' '}
                  {pending.gaugeCost} Gauge {pending.gaugeCost === 1 ? 'bar' : 'bars'}
                </div>
                <h2
                  id="skill-target-title"
                  className="mt-0.5 text-base font-black tracking-tight text-white"
                >
                  {definition.name}
                </h2>
                <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-400/85">
                  {definition.targetingPrompt}
                </p>
              </div>
            </div>

            {pending.rollLimit !== null ? (
              <div
                className="mx-4 mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-[10px] font-bold"
                style={{
                  borderColor: `${palette.accent}44`,
                  background: `${palette.primary}1f`,
                  color: palette.accent,
                }}
              >
                <span className="rounded bg-black/30 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.1em]">
                  D4
                </span>
                Rolled {pending.rollLimit} — choose up to {pending.maxTargets} enemy
                token{pending.maxTargets === 1 ? '' : 's'}.
              </div>
            ) : null}

            <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 py-3">
              {options.length > 0 ? (
                <div className="grid gap-1.5">
                  {options.map((option) => {
                    const optionFaction = FACTIONS[option.factionId];
                    const optionPalette = optionFaction.palette;
                    const selected = isSelected(option);
                    const key =
                      option.target.kind === 'token'
                        ? `token-${option.target.tokenId}`
                        : `player-${option.target.seat}`;
                    return (
                      <button
                        key={key}
                        type="button"
                        className="focus-ring flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2 text-left transition hover:brightness-110"
                        style={{
                          borderColor: selected
                            ? optionPalette.accent
                            : `${optionPalette.accent}3d`,
                          background: selected
                            ? `linear-gradient(150deg, ${optionPalette.uiFrom}cc, rgba(4,7,14,0.88))`
                            : 'linear-gradient(150deg, rgba(10,17,32,0.72), rgba(4,7,14,0.86))',
                          boxShadow: selected
                            ? `0 0 20px -9px ${optionPalette.glow}`
                            : undefined,
                        }}
                        aria-label={`${selected ? 'Deselect' : 'Select'} ${option.title}, ${option.subtitle}`}
                        aria-pressed={selected}
                        onClick={() => handleToggle(option)}
                      >
                        <span
                          className="grid h-9 w-9 flex-none place-items-center rounded-xl border"
                          style={{
                            borderColor: `${optionPalette.accent}55`,
                            background: `radial-gradient(circle at 35% 25%, ${optionPalette.primary}44, ${optionPalette.dark} 78%)`,
                            color: optionPalette.accent,
                          }}
                        >
                          <FactionSigil
                            factionId={option.factionId}
                            className="h-5 w-5"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-bold text-white">
                            {option.title}
                          </span>
                          <span className="mt-0.5 block truncate text-[9px] text-slate-400/80">
                            {option.subtitle}
                          </span>
                        </span>
                        <span
                          className="grid h-5 w-5 flex-none place-items-center rounded-md border"
                          style={{
                            borderColor: selected
                              ? optionPalette.accent
                              : 'rgba(148,163,184,0.3)',
                            color: selected ? optionPalette.accent : '#64748b',
                            background: selected
                              ? `${optionPalette.primary}33`
                              : 'transparent',
                          }}
                        >
                          {selected ? <CheckIcon className="h-3.5 w-3.5" /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-2xl border border-white/[0.07] bg-black/20 px-3 py-3 text-[11px] text-slate-400/80">
                  <InfoIcon className="h-4 w-4 flex-none text-sky-300/80" />
                  No valid targets remain. Cancel to return to your turn.
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] px-4 py-3">
              <span className="text-[9px] font-semibold text-slate-400/75">
                Selected {selectedCount}/
                {pending.maxTargets > pending.minTargets
                  ? `${pending.maxTargets}`
                  : `${pending.maxTargets}`}{' '}
                · Gauge spent on confirm
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary focus-ring !px-3 !py-2 text-[11px]"
                  aria-label="Cancel skill targeting"
                  onClick={() => {
                    audioManager.playClick();
                    useGameStore.getState().cancelSkill();
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary focus-ring !px-4 !py-2 text-[11px]"
                  aria-label={`Confirm ${definition.name}`}
                  aria-disabled={!canConfirm}
                  style={{
                    opacity: canConfirm ? 1 : 0.48,
                  }}
                  onClick={() => {
                    if (canConfirm) useGameStore.getState().confirmSkill();
                  }}
                >
                  Confirm
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
