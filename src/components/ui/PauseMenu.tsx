import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioManager } from '../../audio/AudioManager';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { AudioQuickControls } from './AudioQuickControls';
import { CloseIcon, MenuIcon, PlayIcon, SettingsIcon, SparkleIcon } from './Icons';

export function PauseMenu() {
  const open = useUiStore((state) => state.pauseOpen);
  const closePause = useUiStore((state) => state.closePause);
  const setScreen = useUiStore((state) => state.setScreen);
  const openSettings = useUiStore((state) => state.openSettings);
  const clearMatch = useGameStore((state) => state.clearMatch);
  const activeFactions = useGameStore((state) => state.activeFactions);
  const activeRoster = useGameStore((state) => state.activeRoster);
  const reducedMotion = useReducedMotion();
  const computerCount = activeRoster.filter(
    (participant) => participant.participantType === 'computer',
  ).length;
  const humanCount = activeRoster.length - computerCount;
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePause();
    };
    window.addEventListener('keydown', handleKey);
    const timer = window.setTimeout(() => panelRef.current?.focus(), 50);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.clearTimeout(timer);
    };
  }, [open, closePause]);

  const resume = () => {
    audioManager.playClick();
    closePause();
  };

  const leaveMatch = () => {
    audioManager.playClick();
    clearMatch();
    setScreen('menu');
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="pointer-events-auto fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#02040a]/72 px-4 py-5 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePause();
          }}
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            className="glass-panel relative my-auto w-full max-w-md overflow-hidden rounded-[28px] outline-none"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.985 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-title"
          >
            <div className="pointer-events-none absolute -left-20 -top-24 h-52 w-52 rounded-full bg-sky-500/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -right-16 h-48 w-48 rounded-full bg-amber-400/10 blur-3xl" />

            <div className="relative flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-2xl border border-sky-300/25 bg-sky-500/10 text-sky-200">
                  <MenuIcon className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="pause-title"
                    className="text-lg font-black tracking-tight text-white"
                  >
                    Match paused
                  </h2>
                  <p className="text-[11px] text-slate-400/80">
                    {activeFactions.length} players · {humanCount} human
                    {humanCount === 1 ? '' : 's'} · {computerCount} COM
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn focus-ring h-10 w-10"
                aria-label="Resume match"
                onClick={resume}
              >
                <CloseIcon className="h-[1.05rem] w-[1.05rem]" />
              </button>
            </div>

            <div className="relative space-y-4 px-5 py-5">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-black/20 px-3.5 py-3">
                <div>
                  <div className="text-sm font-semibold text-white">Audio</div>
                  <div className="mt-0.5 text-[10px] text-slate-400/75">
                    Toggle music and effects instantly
                  </div>
                </div>
                <AudioQuickControls compact />
              </div>

              <div className="grid gap-2">
                <button
                  type="button"
                  className="btn-primary focus-ring w-full py-3.5"
                  onClick={resume}
                >
                  <PlayIcon className="h-5 w-5" />
                  <span>Resume Match</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary focus-ring w-full"
                  onClick={() => {
                    audioManager.playClick();
                    closePause();
                    openSettings();
                  }}
                >
                  <SettingsIcon className="h-[1.1rem] w-[1.1rem]" />
                  <span>Settings & Controls</span>
                </button>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-black/15 px-3.5 py-3">
                <div className="mb-2 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-sky-200/65">
                  <SparkleIcon className="h-3.5 w-3.5 text-amber-200/80" />
                  Quick controls
                </div>
                <div className="space-y-1 text-[11px] leading-relaxed text-slate-400/85">
                  <p>Drag the board to orbit. Scroll or pinch to zoom.</p>
                  <p>Tap a glowing token, then tap a highlighted tile to move.</p>
                  <p>
                    Activate your skill before rolling. Cooldowns tick when your turn
                    returns.
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="btn-secondary btn-danger focus-ring w-full"
                onClick={leaveMatch}
              >
                <span>Leave Match & Return to Menu</span>
              </button>
              <p className="text-center text-[10px] leading-relaxed text-slate-500/80">
                Leaving ends this local match immediately. Match state is never stored
                between sessions.
              </p>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
