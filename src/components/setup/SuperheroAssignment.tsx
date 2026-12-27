import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { audioManager } from '../../audio/AudioManager';
import {
  FACTIONS,
  FACTION_LIST,
  getHeroDisplayName,
  type FactionId,
} from '../../config/factions';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { BrandMark } from '../ui/BrandLogo';
import { CpuIcon, FactionSigil, SparkleIcon, UsersIcon } from '../ui/Icons';

type RevealPhase = 'intro' | 'spinning' | 'revealed' | 'transition';

function typeLabel(participantType: 'human' | 'computer'): string {
  return participantType === 'computer' ? 'COM' : 'HUMAN';
}

export function SuperheroAssignment() {
  const assignment = useUiStore((state) => state.assignment);
  const setScreen = useUiStore((state) => state.setScreen);
  const initMatch = useGameStore((state) => state.initMatch);
  const reducedMotion = useReducedMotion();

  const [phase, setPhase] = useState<RevealPhase>('intro');
  const [activeIndex, setActiveIndex] = useState(0);
  const [spinFaction, setSpinFaction] = useState<FactionId>(FACTION_LIST[0]!.id);

  const timings = useMemo(
    () =>
      reducedMotion
        ? {
            intro: 120,
            spinInterval: 110,
            spin: 240,
            reveal: 380,
            transition: 430,
            spinCycle: 3,
          }
        : {
            intro: 360,
            spinInterval: 82,
            spin: 900,
            reveal: 780,
            transition: 1050,
            spinCycle: 8,
          },
    [reducedMotion],
  );

  useEffect(() => {
    if (
      !assignment &&
      useUiStore.getState().screen === 'assignment'
    ) {
      setScreen('setup');
    }
  }, [assignment, setScreen]);

  useEffect(() => {
    if (!assignment || assignment.length === 0) return;
    if (phase === 'intro') {
      const timer = window.setTimeout(() => setPhase('spinning'), timings.intro);
      return () => window.clearTimeout(timer);
    }

    if (phase === 'spinning') {
      let cursor =
        (FACTION_LIST.findIndex((faction) => faction.id === spinFaction) + 1) %
        FACTION_LIST.length;
      const interval = window.setInterval(() => {
        cursor = (cursor + 1) % FACTION_LIST.length;
        setSpinFaction(FACTION_LIST[cursor]!.id);
      }, timings.spinInterval);
      const timer = window.setTimeout(() => {
        window.clearInterval(interval);
        void audioManager.unlock();
        const finalFaction = assignment[activeIndex]?.factionId;
        if (finalFaction) {
          setSpinFaction(finalFaction);
          audioManager.playSkillReady(finalFaction);
        }
        setPhase('revealed');
      }, timings.spin + timings.spinCycle * 12);
      return () => {
        window.clearInterval(interval);
        window.clearTimeout(timer);
      };
    }

    if (phase === 'revealed') {
      const timer = window.setTimeout(() => {
        const nextIndex = activeIndex + 1;
        if (nextIndex >= assignment.length) {
          setPhase('transition');
        } else {
          setActiveIndex(nextIndex);
          setPhase('spinning');
        }
      }, timings.reveal);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      initMatch(
        assignment.map((participant) => participant.factionId),
        assignment.map((participant) => ({
          name: participant.name,
          participantType: participant.participantType,
        })),
      );
      setScreen('game');
    }, timings.transition);
    return () => window.clearTimeout(timer);
    // spinFaction intentionally excluded: reading its current value here would reset the spin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignment, phase, activeIndex, timings, initMatch, setScreen]);

  if (!assignment || assignment.length === 0) return null;

  const currentParticipant = assignment[Math.min(activeIndex, assignment.length - 1)]!;
  const currentRevealed = phase === 'revealed' || phase === 'transition';
  const currentFactionId = currentRevealed
    ? currentParticipant.factionId
    : spinFaction;
  const currentFaction = FACTIONS[currentFactionId];
  const currentPalette = currentFaction.palette;
  const completedCount = phase === 'transition' ? assignment.length : activeIndex;
  const isTransition = phase === 'transition';

  return (
    <motion.section
      className="fixed inset-0 z-10 overflow-y-auto bg-[#03050b]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0.01 : 0.32 }}
      aria-label="Superhero assignment"
    >
      <div
        className="pointer-events-none fixed inset-0 transition-colors duration-500"
        style={{
          background: `radial-gradient(circle at 50% 40%, ${currentPalette.primary}26, rgba(4,6,12,0.9) 56%, #02040a 100%)`,
        }}
      />
      <div className="pointer-events-none fixed inset-x-0 top-0 h-48 bg-gradient-to-b from-[#04060d] via-[#04060d]/55 to-transparent" />

      <div className="relative z-10 flex min-h-full flex-col">
        <header className="safe-top flex items-center justify-between gap-3 px-4 py-3 sm:px-7">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9" />
            <div>
              <div className="text-[8px] font-black uppercase tracking-[0.28em] text-sky-200/65">
                Setup locked
              </div>
              <div className="text-sm font-black tracking-tight text-white">
                Superhero assignment
              </div>
            </div>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-sky-200/15 bg-sky-200/[0.05] px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-sky-100/75 sm:inline-flex">
            <SparkleIcon className="h-3.5 w-3.5 text-amber-200/80" />
            Randomizing unique heroes
          </span>
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center px-4 pb-8 pt-3 sm:px-7 sm:pt-5">
          <div className="mb-4 w-full text-center sm:mb-5">
            <div className="mb-1.5 flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-sky-200/65">
              <span className="h-[1px] w-6 bg-sky-300/50" />
              {isTransition ? 'Roster complete' : 'The fates are choosing'}
              <span className="h-[1px] w-6 bg-sky-300/50" />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-4xl">
              {isTransition ? 'Entering the arena' : 'Who will you become?'}
            </h1>
            <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-slate-300/75 sm:text-sm">
              {isTransition
                ? 'Every participant has a unique hero. Preparing the board…'
                : 'Each participant is revealed one by one with the hero assigned by the game.'}
            </p>
          </div>

          <div
            className="scrollbar-thin mb-4 flex w-full max-w-full items-stretch justify-start gap-2 overflow-x-auto pb-1 sm:justify-center sm:overflow-visible"
            aria-label="Participant assignment progress"
          >
            {assignment.map((participant, index) => {
              const done = index < completedCount || isTransition;
              const current = index === activeIndex && !isTransition;
              const revealedHere = done || (current && phase === 'revealed');
              const factionId = revealedHere
                ? participant.factionId
                : current
                  ? spinFaction
                  : null;
              const faction = factionId ? FACTIONS[factionId] : null;
              const palette = faction?.palette;
              return (
                <div
                  key={`${index}-${participant.name}`}
                  className={`relative flex min-w-[104px] flex-1 flex-col items-center rounded-2xl border px-2 py-2 text-center transition-all duration-300 sm:min-w-[120px] sm:max-w-[170px] sm:px-3 sm:py-2.5 ${
                    revealedHere
                      ? 'opacity-100'
                      : current
                        ? 'opacity-100'
                        : 'opacity-55'
                  }`}
                  style={{
                    borderColor: revealedHere && palette
                      ? `${palette.accent}66`
                      : current
                        ? 'rgba(125, 211, 252, 0.45)'
                        : 'rgba(118, 143, 200, 0.14)',
                    background: revealedHere && palette
                      ? `linear-gradient(155deg, ${palette.uiFrom}dd, rgba(4, 7, 14, 0.88))`
                      : 'rgba(5, 9, 18, 0.55)',
                    boxShadow:
                      revealedHere && palette
                        ? `0 0 26px -14px ${palette.glow}`
                        : current
                          ? '0 0 24px -14px rgba(125, 211, 252, 0.7)'
                          : undefined,
                  }}
                >
                  <span
                    className="grid h-9 w-9 place-items-center rounded-xl border transition-colors duration-200"
                    style={{
                      borderColor: palette ? `${palette.accent}55` : 'rgba(148,163,184,0.22)',
                      background: palette
                        ? `radial-gradient(circle at 35% 25%, ${palette.primary}55, ${palette.dark} 80%)`
                        : 'rgba(15, 23, 42, 0.65)',
                      color: palette?.accent ?? '#94a3b8',
                    }}
                  >
                    {revealedHere && factionId ? (
                      <FactionSigil factionId={factionId} className="h-6 w-6" />
                    ) : (
                      <span className="text-sm font-black">
                        {current && phase === 'spinning'
                          ? '…'
                          : participant.participantType === 'computer'
                            ? 'C'
                            : '?'}
                      </span>
                    )}
                  </span>
                  <div className="mt-1.5 flex max-w-full items-center justify-center gap-1">
                    <span className="truncate text-[10px] font-black text-white/95 sm:text-[11px]">
                      {participant.name}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-[7px] font-black uppercase tracking-[0.12em]">
                    {participant.participantType === 'computer' ? (
                      <CpuIcon className="h-2.5 w-2.5" />
                    ) : (
                      <UsersIcon className="h-2.5 w-2.5" />
                    )}
                    <span className="text-slate-400/75">{typeLabel(participant.participantType)}</span>
                  </div>
                  <div
                    className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-white/[0.08]"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: revealedHere ? '100%' : current ? '55%' : '0%',
                        background: palette
                          ? `linear-gradient(90deg, ${palette.primary}, ${palette.accent})`
                          : 'rgba(125, 211, 252, 0.65)',
                      }}
                    />
                  </div>
                  <span
                    className="mt-1 block max-w-full truncate text-[8px] font-bold uppercase tracking-[0.08em]"
                    style={{ color: palette?.accent ?? '#64748b' }}
                  >
                    {revealedHere && factionId
                      ? getHeroDisplayName(factionId)
                      : current
                        ? 'Choosing…'
                        : 'Waiting'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="relative flex w-full flex-1 items-center justify-center">
            {isTransition ? (
              <motion.div
                key="transition"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="glass-panel relative w-full max-w-2xl overflow-hidden rounded-[28px] p-5 text-center sm:p-8"
                  aria-live="polite"
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-sky-400/15 to-transparent" />
                  <div className="relative">
                    <div className="mx-auto mb-3 flex w-fit items-center gap-1.5">
                      {assignment.map((participant) => (
                        <span
                          key={participant.factionId}
                          className="grid h-10 w-10 place-items-center rounded-full border"
                          style={{
                            borderColor: `${FACTIONS[participant.factionId].palette.accent}55`,
                            background: `radial-gradient(circle at 35% 25%, ${FACTIONS[participant.factionId].palette.primary}55, ${FACTIONS[participant.factionId].palette.dark} 80%)`,
                            color: FACTIONS[participant.factionId].palette.accent,
                          }}
                        >
                          <FactionSigil
                            factionId={participant.factionId}
                            className="h-6 w-6"
                          />
                        </span>
                      ))}
                    </div>
                    <div className="text-[9px] font-black uppercase tracking-[0.28em] text-sky-200/70">
                      All heroes chosen
                    </div>
                    <h2 className="mt-1 text-xl font-black tracking-tight text-white sm:text-2xl">
                      Entering the arena…
                    </h2>
                    <p className="mx-auto mt-1.5 max-w-md text-[11px] leading-relaxed text-slate-300/75">
                      The board is being prepared for{' '}
                      {assignment
                        .map((participant) => `${participant.name} as ${getHeroDisplayName(participant.factionId)}`)
                        .join(' · ')}
                      .
                    </p>
                    <div className="mx-auto mt-5 h-1.5 w-44 overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        className="h-full w-1/2 rounded-full bg-gradient-to-r from-sky-400 via-cyan-200 to-indigo-400"
                        animate={{ x: ['-100%', '220%'] }}
                        transition={{
                          duration: reducedMotion ? 0.01 : 0.9,
                          repeat: reducedMotion ? 0 : Infinity,
                          ease: 'easeInOut',
                        }}
                      />
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="stage"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                  className="glass-panel relative w-full max-w-2xl overflow-hidden rounded-[28px] p-5 sm:p-7"
                  aria-live="polite"
                  aria-atomic="true"
                >
                  <div
                    className="pointer-events-none absolute inset-0 transition-colors duration-200"
                    style={{
                      background: `radial-gradient(ellipse at 50% 34%, ${currentPalette.primary}33, transparent 62%)`,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute -left-20 -top-20 h-52 w-52 rounded-full blur-3xl transition-colors duration-200"
                    style={{ background: `${currentPalette.glow}2e` }}
                  />
                  <div
                    className="pointer-events-none absolute -bottom-24 -right-16 h-56 w-56 rounded-full blur-3xl transition-colors duration-200"
                    style={{ background: `${currentPalette.primary}26` }}
                  />

                  <motion.div
                    key={`stage-content-${activeIndex}`}
                    className="relative flex flex-col items-center text-center"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1.5">
                      {currentParticipant.participantType === 'computer' ? (
                        <CpuIcon className="h-3.5 w-3.5 text-amber-200/85" />
                      ) : (
                        <UsersIcon className="h-3.5 w-3.5 text-sky-200/85" />
                      )}
                      <span className="max-w-[52vw] truncate text-xs font-black tracking-tight text-white">
                        {currentParticipant.name}
                      </span>
                      <span className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[0.12em] text-slate-300/80">
                        {typeLabel(currentParticipant.participantType)}
                      </span>
                    </div>

                    <div className="relative mt-4 flex h-[8.5rem] w-[8.5rem] items-center justify-center sm:mt-5 sm:h-40 sm:w-40">
                      <motion.span
                        className="absolute inset-0 rounded-[36px] border"
                        style={{
                          borderColor: `${currentPalette.accent}44`,
                          boxShadow: `inset 0 0 32px ${currentPalette.primary}33`,
                        }}
                        animate={{
                          rotate: phase === 'spinning' && !reducedMotion ? 360 : 0,
                        }}
                        transition={{
                          duration: phase === 'spinning' ? 1.1 : 0.3,
                          repeat: phase === 'spinning' && !reducedMotion ? Infinity : 0,
                          ease: 'linear',
                        }}
                      />
                      {phase === 'revealed' ? (
                        <>
                          <motion.span
                            key="burst-a"
                            className="pointer-events-none absolute inset-[-17px] rounded-[46px] border-2"
                            style={{ borderColor: `${currentPalette.accent}aa` }}
                            initial={{ opacity: 0.9, scale: 0.72 }}
                            animate={{ opacity: 0, scale: 1.24 }}
                            transition={{ duration: reducedMotion ? 0.2 : 0.72, ease: 'easeOut' }}
                          />
                          <motion.span
                            key="burst-b"
                            className="pointer-events-none absolute inset-[-4px] rounded-[40px] border"
                            style={{ borderColor: `${currentPalette.glow}88` }}
                            initial={{ opacity: 0.9, scale: 0.8 }}
                            animate={{ opacity: 0, scale: 1.36 }}
                            transition={{
                              duration: reducedMotion ? 0.2 : 0.9,
                              delay: reducedMotion ? 0 : 0.08,
                              ease: 'easeOut',
                            }}
                          />
                        </>
                      ) : null}
                      <motion.div
                        key={`${phase}-${currentFactionId}`}
                        className="relative grid h-[7rem] w-[7rem] place-items-center rounded-[30px] border-2 sm:h-32 sm:w-32 sm:rounded-[34px]"
                        style={{
                          borderColor: `${currentPalette.accent}${phase === 'revealed' ? 'cc' : '66'}`,
                          background: `radial-gradient(circle at 34% 26%, ${currentPalette.primary}66, ${currentPalette.dark} 78%, rgba(4,7,14,0.96) 100%)`,
                          color: currentPalette.accent,
                          boxShadow:
                            phase === 'revealed'
                              ? `0 0 54px -10px ${currentPalette.glow}, inset 0 1px 0 rgba(255,255,255,0.2)`
                              : `inset 0 1px 0 rgba(255,255,255,0.1)`,
                        }}
                        initial={
                          reducedMotion
                            ? { opacity: 0 }
                            : {
                                opacity: 0.8,
                                scale: phase === 'revealed' ? 0.78 : 0.94,
                                rotate: phase === 'revealed' ? -4 : 0,
                              }
                        }
                        animate={{
                          opacity: 1,
                          scale: phase === 'revealed' ? [0.78, 1.08, 1] : 1,
                          rotate: 0,
                        }}
                        transition={{
                          duration: reducedMotion ? 0.01 : phase === 'revealed' ? 0.48 : 0.1,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      >
                        <FactionSigil
                          factionId={currentFactionId}
                          className="h-[4.4rem] w-[4.4rem] sm:h-24 sm:w-24"
                        />
                      </motion.div>
                    </div>

                    <div className="mt-4 min-h-[6.2rem] sm:min-h-[6.8rem]">
                      {phase === 'revealed' ? (
                        <motion.div
                          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                        >
                          <div
                            className="text-[9px] font-black uppercase tracking-[0.28em]"
                            style={{ color: currentPalette.accent }}
                          >
                            Hero assigned
                          </div>
                          <h2 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-4xl">
                            {getHeroDisplayName(currentFactionId)}
                          </h2>
                          <div className="mt-1 text-[11px] font-semibold text-slate-300/80 sm:text-xs">
                            {currentFaction.heroSubtitle} · {currentFaction.theme}
                          </div>
                          <div
                            className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold"
                            style={{
                              borderColor: `${currentPalette.accent}44`,
                              background: `${currentPalette.primary}1f`,
                              color: currentPalette.accent,
                            }}
                          >
                            <SparkleIcon className="h-3 w-3 flex-none" />
                            <span className="truncate">
                              {currentParticipant.name} · {typeLabel(currentParticipant.participantType)}
                            </span>
                          </div>
                        </motion.div>
                      ) : (
                        <div className="flex flex-col items-center">
                          <div className="text-[9px] font-black uppercase tracking-[0.28em] text-sky-200/70">
                            {phase === 'intro' ? 'Preparing…' : 'Randomizing hero'}
                          </div>
                          <h2 className="mt-1 min-w-[9rem] text-2xl font-black tracking-tight text-white sm:text-3xl">
                            {phase === 'intro' ? '…' : getHeroDisplayName(currentFactionId)}
                          </h2>
                          <div className="mt-1 text-[11px] font-semibold text-slate-400/75">
                            {currentParticipant.name} is being matched with a unique hero
                          </div>
                          <div className="mt-2 flex items-center gap-1">
                            {[0, 1, 2].map((dot) => (
                              <motion.span
                                key={dot}
                                className="h-1.5 w-1.5 rounded-full bg-sky-300/80"
                                animate={
                                  reducedMotion
                                    ? undefined
                                    : { opacity: [0.3, 1, 0.3], scale: [0.85, 1.1, 0.85] }
                                }
                                transition={{
                                  duration: 0.7,
                                  repeat: Infinity,
                                  delay: dot * 0.14,
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-2 flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.16em] text-slate-500/80">
                      Assignment {Math.min(activeIndex + 1, assignment.length)} /{' '}
                      {assignment.length} ·{' '}
                      {currentParticipant.participantType === 'computer'
                        ? 'Computer rival'
                        : 'Human player'}{' '}
                      · {assignment.length} unique heroes
                    </div>
                  </motion.div>
                </motion.div>
              )}
          </div>
        </main>
      </div>
    </motion.section>
  );
}
