import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioManager } from '../../audio/AudioManager';
import { FACTIONS } from '../../config/factions';
import { getTokenStatus } from '../../game/engine/selectors';
import type { TokenState } from '../../game/engine/types';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { CheckIcon, CloseIcon, FactionSigil } from '../ui/Icons';

interface ChoiceEntry {
  token: TokenState;
  label: string;
  detail: string;
  factionId: keyof typeof FACTIONS;
}

export function TokenChooser() {
  const tokenChooserIds = useGameStore((state) => state.tokenChooserIds);
  const displayedState = useGameStore((state) => state.displayedState);
  const selectedTokenId = useGameStore((state) => state.selectedTokenId);
  const reducedMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const open = Boolean(tokenChooserIds && tokenChooserIds.length > 0 && displayedState);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        useGameStore.getState().closeTokenChooser();
      }
    };
    window.addEventListener('keydown', handleKey);
    const timer = window.setTimeout(() => panelRef.current?.focus(), 40);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.clearTimeout(timer);
    };
  }, [open]);

  let entries: ChoiceEntry[] = [];
  if (tokenChooserIds && displayedState) {
    entries = tokenChooserIds.flatMap((tokenId) => {
      for (const seat of displayedState.order) {
        const player = displayedState.players[seat];
        if (!player) continue;
        const token = player.tokens.find((candidate) => candidate.id === tokenId);
        if (!token) continue;
        const status = getTokenStatus(displayedState, token);
        return [
          {
            token,
            label: status.label,
            detail: [status.detail, ...status.effects.map((effect) => effect.detail)].join(
              ' · ',
            ),
            factionId: player.factionId,
          },
        ];
      }
      return [];
    });
  }

  const close = () => useGameStore.getState().closeTokenChooser();

  return (
    <AnimatePresence>
      {open && entries.length > 0 ? (
        <motion.div
          className="pointer-events-auto fixed inset-0 z-[65] flex items-center justify-center bg-[#02040a]/58 px-4 py-5 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="token-chooser-title"
            className="glass-panel relative w-full max-w-sm overflow-hidden rounded-[26px] outline-none"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-4 py-3.5">
              <div>
                <h2
                  id="token-chooser-title"
                  className="text-base font-black tracking-tight text-white"
                >
                  Choose a token
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-400/85">
                  Multiple tokens share this tile. Pick the one to move.
                </p>
              </div>
              <button
                type="button"
                className="icon-btn icon-btn-sm focus-ring"
                aria-label="Close token chooser"
                onClick={close}
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-2 px-4 py-4">
              {entries.map((entry) => {
                const faction = FACTIONS[entry.factionId];
                const palette = faction.palette;
                const selected = selectedTokenId === entry.token.id;
                return (
                  <button
                    key={entry.token.id}
                    type="button"
                    className="focus-ring flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition hover:brightness-110"
                    style={{
                      borderColor: selected ? palette.accent : `${palette.accent}45`,
                      background: selected
                        ? `linear-gradient(145deg, ${palette.uiFrom}ee, rgba(5, 8, 15, 0.9))`
                        : 'rgba(3, 6, 13, 0.42)',
                      boxShadow: selected
                        ? `0 0 22px -9px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.08)`
                        : undefined,
                    }}
                    aria-label={`Select token ${entry.token.index + 1}, ${entry.label}`}
                    onClick={() => {
                      audioManager.playClick();
                      useGameStore.getState().selectToken(entry.token.id);
                      close();
                    }}
                  >
                    <span
                      className="grid h-10 w-10 flex-none place-items-center rounded-xl border"
                      style={{
                        borderColor: `${palette.accent}55`,
                        background: `radial-gradient(circle at 35% 25%, ${palette.primary}44, ${palette.dark} 78%)`,
                        color: palette.accent,
                      }}
                    >
                      <FactionSigil factionId={entry.factionId} className="h-6 w-6" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-bold text-white">
                        Token {entry.token.index + 1}
                        {selected ? (
                          <span
                            className="rounded-full px-2 py-0.5 text-[8px] font-black uppercase tracking-[0.12em] text-slate-950"
                            style={{ background: palette.accent }}
                          >
                            Selected
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-slate-400/80">
                        {entry.label} · {entry.detail}
                      </span>
                    </span>
                    <span
                      className="grid h-7 w-7 flex-none place-items-center rounded-full border"
                      style={{
                        borderColor: `${palette.accent}55`,
                        color: palette.accent,
                      }}
                    >
                      {selected ? (
                        <CheckIcon className="h-4 w-4" />
                      ) : (
                        <span className="text-[11px] font-black">
                          {entry.token.index + 1}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-white/[0.06] px-4 py-3 text-center text-[10px] text-slate-500/85">
              Tap outside or press Esc to cancel.
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
