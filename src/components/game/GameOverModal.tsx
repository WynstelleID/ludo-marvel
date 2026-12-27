import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioManager } from '../../audio/AudioManager';
import { FACTIONS } from '../../config/factions';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { FactionSigil, PlayIcon, TrophyIcon } from '../ui/Icons';

export function GameOverModal() {
  const showResults = useGameStore((state) => state.showResults);
  const displayedState = useGameStore((state) => state.displayedState);
  const restartMatch = useGameStore((state) => state.restartMatch);
  const clearMatch = useGameStore((state) => state.clearMatch);
  const requestCameraReset = useUiStore((state) => state.requestCameraReset);
  const setScreen = useUiStore((state) => state.setScreen);
  const reducedMotion = useReducedMotion();
  const playAgainRef = useRef<HTMLButtonElement>(null);

  const open = showResults && displayedState?.phase === 'gameOver';

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => playAgainRef.current?.focus(), 120);
    return () => window.clearTimeout(timer);
  }, [open]);

  const rankings = displayedState?.rankings ?? [];
  const winnerEntry = rankings.find((entry) => entry.rank === 1) ?? rankings[0];
  const winnerFaction = winnerEntry ? FACTIONS[winnerEntry.factionId] : null;
  const winnerPlayer =
    winnerEntry && displayedState ? displayedState.players[winnerEntry.seat] : null;

  const handlePlayAgain = () => {
    void audioManager.unlock();
    audioManager.playClick();
    restartMatch();
    requestCameraReset();
  };

  const handleReturnToMenu = () => {
    audioManager.playClick();
    clearMatch();
    setScreen('menu');
  };

  return (
    <AnimatePresence>
      {open && winnerEntry && winnerFaction ? (
        <motion.div
          className="pointer-events-auto fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#02040a]/72 px-3 py-5 backdrop-blur-md sm:px-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          role="presentation"
        >
          <motion.div
            className="glass-panel relative my-auto w-full max-w-3xl overflow-hidden rounded-[30px]"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="game-over-title"
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-52"
              style={{
                background: `radial-gradient(ellipse at 28% 0%, ${winnerFaction.palette.primary}66, transparent 66%), linear-gradient(180deg, ${winnerFaction.palette.dark}cc, transparent)`,
              }}
            />
            <div
              className="pointer-events-none absolute -left-24 top-16 h-56 w-56 rounded-full blur-3xl"
              style={{ background: `${winnerFaction.palette.glow}33` }}
            />
            <div
              className="pointer-events-none absolute -bottom-28 -right-20 h-72 w-72 rounded-full blur-3xl"
              style={{ background: 'rgba(255, 184, 64, 0.13)' }}
            />

            <div className="scrollbar-thin relative max-h-[min(90vh,780px)] overflow-y-auto p-5 sm:p-8">
              <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
                <div
                  className="relative grid h-20 w-20 flex-none place-items-center rounded-[24px] border-2 sm:h-28 sm:w-28 sm:rounded-[30px]"
                  style={{
                    borderColor: `${winnerFaction.palette.accent}88`,
                    background: `radial-gradient(circle at 32% 24%, ${winnerFaction.palette.primary}66, ${winnerFaction.palette.dark} 78%)`,
                    color: winnerFaction.palette.accent,
                    boxShadow: `0 0 56px -12px ${winnerFaction.palette.glow}, inset 0 1px 0 rgba(255,255,255,0.2)`,
                  }}
                >
                  <FactionSigil
                    factionId={winnerEntry.factionId}
                    className="h-12 w-12 sm:h-[4.2rem] sm:w-[4.2rem]"
                  />
                  <span
                    className="absolute -right-2 -top-2 grid h-8 w-8 place-items-center rounded-full border border-amber-100/40 bg-gradient-to-br from-amber-200 to-amber-500 text-slate-950 shadow-lg"
                    aria-hidden="true"
                  >
                    <TrophyIcon className="h-4 w-4" />
                  </span>
                </div>

                <div className="min-w-0">
                  <div
                    className="mb-1.5 flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.26em]"
                    style={{ color: winnerFaction.palette.accent }}
                  >
                    <span
                      className="h-[1px] w-5"
                      style={{ background: `${winnerFaction.palette.accent}88` }}
                    />
                    Match complete · Victory
                  </div>
                  <h1
                    id="game-over-title"
                    className="text-3xl font-black leading-none tracking-tight text-white sm:text-[2.6rem]"
                  >
                    {winnerPlayer?.name ?? winnerFaction.name}{' '}
                    <span
                      className="bg-clip-text text-transparent"
                      style={{
                        backgroundImage: `linear-gradient(110deg, ${winnerFaction.palette.accent}, #ffffff 55%, ${winnerFaction.palette.primary})`,
                      }}
                    >
                      wins!
                    </span>
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-300/75 sm:text-sm">
                    <span>{winnerFaction.name}</span>
                    <span className="h-1 w-1 rounded-full bg-slate-500/70" />
                    <span>{winnerFaction.heroSubtitle}</span>
                    {winnerPlayer?.participantType === 'computer' ? (
                      <span className="rounded border border-amber-200/30 bg-amber-200/10 px-1.5 py-0.5 text-[8px] font-black tracking-[0.12em] text-amber-100/85">
                        COM
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-400/85 sm:text-[13px]">
                    All four tokens reached home. {winnerFaction.tagline}
                  </p>
                </div>
              </div>

              <div className="mt-5 sm:mt-6">
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="text-[10px] font-black uppercase tracking-[0.24em] text-sky-200/65">
                    Final standings
                  </h2>
                  <div className="hidden items-center gap-3 text-[8px] font-bold uppercase tracking-[0.14em] text-slate-500 sm:flex">
                    <span>Home</span>
                    <span>Captures</span>
                  </div>
                </div>
                <ol
                  className="space-y-1.5 sm:space-y-2"
                  aria-label="Final player rankings"
                >
                  {rankings.map((entry) => {
                    const faction = FACTIONS[entry.factionId];
                    const palette = faction.palette;
                    const isWinner = entry.rank === 1;
                    const participant = displayedState?.players[entry.seat];
                    const displayName = participant?.name ?? faction.name;
                    const isComputer = participant?.participantType === 'computer';
                    return (
                      <li
                        key={entry.seat}
                        className="flex items-center gap-2.5 rounded-2xl border px-2.5 py-2.5 sm:gap-3 sm:px-4 sm:py-3"
                        style={{
                          borderColor: isWinner
                            ? `${palette.accent}77`
                            : 'rgba(123, 148, 208, 0.14)',
                          background: isWinner
                            ? `linear-gradient(120deg, ${palette.uiFrom}cc, rgba(5, 8, 15, 0.86) 72%)`
                            : 'rgba(3, 6, 13, 0.34)',
                          boxShadow: isWinner
                            ? `0 0 28px -14px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.07)`
                            : undefined,
                        }}
                      >
                        <span
                          className="grid h-7 w-7 flex-none place-items-center rounded-full border text-[11px] font-black sm:h-8 sm:w-8"
                          style={{
                            borderColor: isWinner
                              ? '#fde68a88'
                              : 'rgba(148, 163, 184, 0.25)',
                            color: isWinner ? '#fde68a' : '#cbd5e1',
                            background: isWinner
                              ? 'rgba(253, 230, 138, 0.1)'
                              : 'rgba(15, 23, 42, 0.5)',
                          }}
                          aria-label={`Rank ${entry.rank}`}
                        >
                          {entry.rank}
                        </span>
                        <span
                          className="grid h-9 w-9 flex-none place-items-center rounded-xl border sm:h-10 sm:w-10"
                          style={{
                            borderColor: `${palette.accent}55`,
                            background: `radial-gradient(circle at 35% 25%, ${palette.primary}44, ${palette.dark} 78%)`,
                            color: palette.accent,
                          }}
                        >
                          <FactionSigil factionId={entry.factionId} className="h-6 w-6" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-bold text-white sm:text-[15px]">
                              {displayName}
                            </span>
                            {isComputer ? (
                              <span className="flex-none rounded border border-amber-200/25 bg-amber-200/10 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[0.1em] text-amber-100/85">
                                COM
                              </span>
                            ) : null}
                            {isWinner ? (
                              <span className="flex-none rounded-full border border-amber-200/35 bg-amber-200/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-[0.14em] text-amber-100/90">
                                Winner
                              </span>
                            ) : null}
                          </div>
                          <div className="hidden truncate text-[10px] text-slate-400/75 sm:block">
                            {faction.name} · {faction.heroSubtitle}
                          </div>
                        </div>
                        <div className="flex flex-none items-center gap-3 sm:gap-5">
                          <div className="min-w-[46px] text-right sm:min-w-[58px]">
                            <div
                              className="text-sm font-black tabular-nums sm:text-base"
                              style={{
                                color: isWinner ? palette.accent : '#e2e8f0',
                              }}
                            >
                              {entry.tokensFinished}
                              <span className="text-[10px] font-semibold text-slate-500">
                                /4
                              </span>
                            </div>
                            <div className="text-[8px] font-bold uppercase tracking-[0.12em] text-slate-500">
                              Tokens home
                            </div>
                          </div>
                          <div className="min-w-[38px] text-right sm:min-w-[52px]">
                            <div className="text-sm font-black tabular-nums text-rose-200/90 sm:text-base">
                              {entry.captures}
                            </div>
                            <div className="text-[8px] font-bold uppercase tracking-[0.12em] text-slate-500">
                              Captures
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="mt-5 flex flex-col-reverse gap-2 sm:mt-6 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  className="btn-secondary focus-ring justify-center"
                  onClick={handleReturnToMenu}
                >
                  Return to Main Menu
                </button>
                <button
                  ref={playAgainRef}
                  type="button"
                  className="btn-primary focus-ring min-w-[170px] py-3.5"
                  onClick={handlePlayAgain}
                >
                  <PlayIcon className="h-5 w-5" />
                  <span>Play Again</span>
                </button>
              </div>
              <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-500/75 sm:text-right">
                Play Again restarts this roster on a fresh board. No match state is stored
                between sessions.
              </p>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
