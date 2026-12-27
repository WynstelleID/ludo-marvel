import { motion } from 'framer-motion';
import { audioManager } from '../../audio/AudioManager';
import { FACTION_LIST, getFaction, type FactionId } from '../../config/factions';
import { getAllSkillDefinitions } from '../../game/skills/config';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { AudioQuickControls } from '../ui/AudioQuickControls';
import { BrandLogo, BrandMark } from '../ui/BrandLogo';
import {
  BackIcon,
  CheckIcon,
  FactionSigil,
  PlayIcon,
  SettingsIcon,
  SparkleIcon,
} from '../ui/Icons';

export function FactionSelect() {
  const playerCount = useUiStore((state) => state.playerCount);
  const selectedFactions = useUiStore((state) => state.selectedFactions);
  const toggleFaction = useUiStore((state) => state.toggleFaction);
  const setScreen = useUiStore((state) => state.setScreen);
  const openSettings = useUiStore((state) => state.openSettings);
  const initMatch = useGameStore((state) => state.initMatch);
  const pushToast = useGameStore((state) => state.pushToast);
  const reducedMotion = useReducedMotion();
  const canStart = selectedFactions.length === playerCount;

  const handleToggle = (factionId: FactionId) => {
    const selected = selectedFactions.includes(factionId);
    if (!selected && selectedFactions.length >= playerCount) {
      pushToast(`Roster is full. Deselect a hero before adding another.`, 'info');
      audioManager.playInvalid();
      return;
    }
    audioManager.playClick();
    toggleFaction(factionId);
  };

  const handleStart = () => {
    if (!canStart) {
      pushToast(
        `Select ${playerCount} unique heroes to begin (${selectedFactions.length}/${playerCount} chosen).`,
        'error',
      );
      audioManager.playInvalid();
      return;
    }
    void audioManager.unlock();
    audioManager.playClick();
    initMatch(selectedFactions);
    setScreen('game');
  };

  const handleBack = () => {
    audioManager.playClick();
    setScreen('menu');
  };

  return (
    <motion.section
      className="fixed inset-0 z-10 flex flex-col overflow-y-auto overscroll-contain"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      aria-label="Choose factions"
    >
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(5,7,13,0.5),rgba(4,6,12,0.9)_72%,#04060c_100%)] backdrop-blur-[2px]" />

      <div className="relative z-10 flex min-h-full flex-col">
        <header className="safe-top flex items-center justify-between gap-3 px-4 py-2.5 sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="btn-secondary focus-ring !rounded-full !px-3.5 !py-2"
              onClick={handleBack}
              aria-label="Back to main menu"
            >
              <BackIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <BrandLogo compact className="hidden md:flex" />
            <div className="md:hidden" aria-label="Ludo Marvel">
              <BrandMark className="h-9 w-9" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <AudioQuickControls compact />
            <button
              type="button"
              className="icon-btn focus-ring h-10 w-10"
              aria-label="Open settings"
              title="Settings"
              onClick={() => {
                audioManager.playClick();
                openSettings();
              }}
            >
              <SettingsIcon className="h-[1.1rem] w-[1.1rem]" />
            </button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-3 sm:px-7 sm:py-4">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
            <div>
              <div className="mb-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-sky-200/65">
                <span className="h-[1px] w-6 bg-sky-300/50" />
                Hero selection
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl md:text-4xl">
                Assemble your roster
              </h1>
              <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-300/75 sm:text-sm">
                Choose {playerCount} unique factions. Your selection order sets the turn
                order around the board.
              </p>
            </div>
            <div className="glass-panel-soft flex items-center gap-2 rounded-full px-3.5 py-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-300/70">
                Selected
              </span>
              <span className="text-sm font-black text-white">
                {selectedFactions.length}
                <span className="text-slate-400">/{playerCount}</span>
              </span>
              <div className="ml-1 flex items-center gap-1">
                {Array.from({ length: playerCount }, (_, index) => {
                  const factionId = selectedFactions[index];
                  return (
                    <span
                      key={index}
                      className={`h-2.5 w-2.5 rounded-full border transition ${
                        factionId
                          ? 'border-white/40'
                          : 'border-slate-500/50 bg-slate-800/50'
                      }`}
                      style={
                        factionId
                          ? { background: getFaction(factionId).palette.accent }
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <div
            className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4"
            role="group"
            aria-label="Available factions"
          >
            {FACTION_LIST.map((faction, cardIndex) => {
              const selectedIndex = selectedFactions.indexOf(faction.id);
              const selected = selectedIndex >= 0;
              const rosterFull = !selected && selectedFactions.length >= playerCount;
              const [passiveSkill, activeSkill, ultimateSkill] = getAllSkillDefinitions(
                faction.id,
              );
              const palette = faction.palette;

              return (
                <motion.button
                  key={faction.id}
                  type="button"
                  layout={!reducedMotion}
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.34,
                    delay: reducedMotion ? 0 : 0.05 + cardIndex * 0.05,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  whileHover={reducedMotion ? undefined : { y: -4 }}
                  whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                  onClick={() => handleToggle(faction.id)}
                  aria-pressed={selected}
                  aria-label={`${faction.name} — ${selected ? `selected as slot ${selectedIndex + 1}` : 'not selected'}`}
                  className={`focus-ring group relative flex min-h-[232px] flex-col overflow-hidden rounded-[22px] border p-3.5 text-left transition-[box-shadow,border-color,opacity] duration-200 sm:min-h-[400px] sm:rounded-[26px] sm:p-5 lg:min-h-[430px] ${
                    rosterFull ? 'cursor-not-allowed' : 'cursor-pointer'
                  }`}
                  style={{
                    background: selected
                      ? `linear-gradient(155deg, ${palette.uiFrom}f2 0%, rgba(8, 12, 24, 0.94) 54%, rgba(5, 8, 15, 0.97) 100%)`
                      : 'linear-gradient(155deg, rgba(12, 19, 36, 0.86), rgba(5, 8, 15, 0.92))',
                    borderColor: selected ? palette.accent : 'rgba(123, 148, 208, 0.2)',
                    boxShadow: selected
                      ? `0 0 0 1px ${palette.accent}55, 0 24px 52px -22px ${palette.glow}cc, inset 0 1px 0 rgba(255,255,255,0.16)`
                      : '0 14px 36px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.045)',
                    opacity: rosterFull ? 0.62 : 1,
                  }}
                >
                  <div
                    className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full blur-3xl transition-opacity duration-300"
                    style={{
                      background: palette.primary,
                      opacity: selected ? 0.36 : 0.14,
                    }}
                  />

                  <div className="relative flex items-start justify-between gap-2">
                    <div
                      className="grid h-14 w-14 place-items-center rounded-2xl border shadow-inner sm:h-[4.2rem] sm:w-[4.2rem]"
                      style={{
                        borderColor: `${palette.accent}66`,
                        background: `radial-gradient(circle at 35% 25%, ${palette.primary}44, ${palette.dark} 78%)`,
                        color: palette.accent,
                        boxShadow: selected
                          ? `0 0 24px -4px ${palette.glow}99, inset 0 1px 0 rgba(255,255,255,.2)`
                          : `inset 0 1px 0 rgba(255,255,255,.12)`,
                      }}
                    >
                      <FactionSigil
                        factionId={faction.id}
                        className="h-9 w-9 sm:h-11 sm:w-11"
                      />
                    </div>

                    <div
                      className={`flex h-7 min-w-7 items-center justify-center rounded-full border px-2 text-[10px] font-black uppercase tracking-wider transition ${
                        selected
                          ? 'text-slate-950'
                          : 'border-slate-600/40 bg-slate-900/50 text-slate-400'
                      }`}
                      style={
                        selected
                          ? {
                              background: palette.accent,
                              borderColor: palette.accent,
                            }
                          : undefined
                      }
                    >
                      {selected ? (
                        <span className="flex items-center gap-1">
                          <CheckIcon className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">
                            Slot {selectedIndex + 1}
                          </span>
                          <span className="sm:hidden">{selectedIndex + 1}</span>
                        </span>
                      ) : (
                        <span>+</span>
                      )}
                    </div>
                  </div>

                  <div className="relative mt-3 flex-1 sm:mt-4">
                    <div
                      className="text-[9px] font-bold uppercase tracking-[0.22em] sm:text-[10px]"
                      style={{ color: palette.accent }}
                    >
                      {faction.heroSubtitle}
                    </div>
                    <h2 className="mt-1 text-lg font-black leading-tight tracking-tight text-white sm:text-[1.45rem]">
                      {faction.name}
                    </h2>
                    <p className="mt-1.5 text-[11px] leading-snug text-slate-300/75 sm:mt-2 sm:text-xs">
                      {faction.theme}
                    </p>
                  </div>

                  <div className="relative mt-3 rounded-xl border border-white/8 bg-black/20 px-2.5 py-2 sm:mt-4 sm:px-3">
                    <div
                      className="flex items-center gap-1.5 text-[10px] font-bold text-white/90"
                      title={activeSkill.description}
                    >
                      <SparkleIcon className="h-3.5 w-3.5 flex-none text-amber-200/80" />
                      <span className="line-clamp-2 min-w-0 flex-1 leading-tight">
                        {activeSkill.name}
                      </span>
                      <span className="ml-auto flex-none rounded-md border border-sky-200/25 bg-sky-200/10 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[0.08em] text-sky-200/90">
                        Active · {activeSkill.gaugeCost}
                      </span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[9px] leading-snug text-slate-400/80">
                      {activeSkill.short} · costs {activeSkill.gaugeCost} Gauge bar
                    </div>

                    <div
                      className="mt-1.5 flex items-center gap-1.5 border-t border-white/[0.06] pt-1.5 text-[10px] font-bold text-white/90"
                      title={ultimateSkill.description}
                    >
                      <span className="line-clamp-2 min-w-0 flex-1 leading-tight">
                        {ultimateSkill.name}
                      </span>
                      <span className="ml-auto flex-none rounded-md border border-amber-200/30 bg-amber-200/10 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[0.08em] text-amber-200/90">
                        Ult · {ultimateSkill.gaugeCost}
                      </span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[9px] leading-snug text-slate-400/80">
                      {ultimateSkill.short} · costs {ultimateSkill.gaugeCost} Gauge bars
                    </div>

                    <div
                      className="mt-1.5 flex items-center gap-1.5 border-t border-white/[0.06] pt-1.5 text-[10px] font-bold text-white/90"
                      title={passiveSkill.description}
                    >
                      <span className="line-clamp-2 min-w-0 flex-1 leading-tight">
                        {passiveSkill.name}
                      </span>
                      <span className="ml-auto flex-none rounded bg-sky-300/10 px-1 py-0.5 text-[7px] font-black uppercase tracking-[0.08em] text-sky-200/85">
                        Passive
                      </span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[9px] leading-snug text-slate-400/80">
                      {passiveSkill.short}
                    </div>
                  </div>

                  <div className="relative mt-2.5 flex items-center justify-between text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400/70">
                    <span>
                      {selected
                        ? `Turn position ${selectedIndex + 1}`
                        : rosterFull
                          ? 'Roster full'
                          : 'Tap to select'}
                    </span>
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: selected ? palette.accent : '#475569' }}
                    />
                  </div>
                </motion.button>
              );
            })}
          </div>

          <p className="mt-3 hidden text-center text-[11px] text-slate-400/65 sm:block">
            {playerCount === 2
              ? 'Two heroes take opposite corners of the board.'
              : 'Selected heroes take consecutive corners clockwise, preserving classic Ludo movement.'}{' '}
            Each hero brings a free Passive, a 1-Gauge Active, and a 3-Gauge Ultimate
            with a cinematic cutscene. Earn Gauge when enemies stomp your tokens.
          </p>
        </main>

        <footer className="mobile-dock relative z-10 flex items-center justify-between gap-3 border-t border-white/[0.06] bg-[#04070e]/70 px-4 pb-3 pt-3 backdrop-blur-xl sm:px-7 sm:pb-4">
          <div className="hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400/70 sm:block">
            {canStart
              ? 'Roster ready. Deploy to the board.'
              : 'Complete the roster to continue.'}
          </div>
          <button
            type="button"
            className="btn-primary focus-ring ml-auto w-full px-6 py-3.5 sm:w-auto sm:min-w-[240px]"
            aria-disabled={!canStart}
            onClick={handleStart}
          >
            <PlayIcon className="h-5 w-5" />
            <span>Start Match</span>
          </button>
        </footer>
      </div>
    </motion.section>
  );
}
