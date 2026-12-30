import { motion } from 'framer-motion';
import { audioManager } from '../../audio/AudioManager';
import { FACTION_LIST, getHeroDisplayName, type FactionId } from '../../config/factions';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useUiStore } from '../../stores/uiStore';
import { AudioQuickControls } from '../ui/AudioQuickControls';
import { BrandLogo } from '../ui/BrandLogo';
import {
  CpuIcon,
  FactionSigil,
  PlayIcon,
  SettingsIcon,
  SparkleIcon,
  UsersIcon,
} from '../ui/Icons';
import { InstallAppButton } from '../ui/InstallAppButton';

function factionChipStyle(factionId: FactionId) {
  const { palette } = FACTION_LIST.find((faction) => faction.id === factionId)!;
  return {
    borderColor: `${palette.accent}44`,
    background: `linear-gradient(135deg, ${palette.uiFrom}cc, rgba(5, 8, 16, 0.78))`,
    color: palette.accent,
  };
}

export function MainMenu() {
  const setScreen = useUiStore((state) => state.setScreen);
  const openSettings = useUiStore((state) => state.openSettings);
  const reducedMotion = useReducedMotion();

  const entry = (delay = 0) => ({
    initial: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.42, delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  const handlePlay = () => {
    void audioManager.unlock();
    audioManager.playClick();
    setScreen('setup');
  };

  const handleOpenSettings = () => {
    void audioManager.unlock();
    audioManager.playClick();
    openSettings();
  };

  return (
    <motion.section
      className="fixed inset-0 z-10 overflow-y-auto"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.28 }}
      aria-label="Main menu"
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#05070d]/82 via-[#05070d]/42 to-[#05070d]/78 backdrop-blur-[1px] lg:hidden" />
      <div
        className="pointer-events-none absolute inset-0 hidden lg:block"
        style={{
          background:
            'linear-gradient(90deg, rgba(3,6,13,0.92) 0%, rgba(3,6,13,0.72) 34%, rgba(3,6,13,0.12) 68%, rgba(3,6,13,0.36) 100%)',
        }}
      />

      <div className="relative z-10 flex min-h-full flex-col">
        <header className="safe-top flex items-center justify-end gap-2.5 px-4 py-2.5 sm:px-7">
          <AudioQuickControls />
          <button
            type="button"
            className="icon-btn focus-ring"
            aria-label="Open settings"
            title="Settings"
            onClick={handleOpenSettings}
          >
            <SettingsIcon />
          </button>
        </header>

        <main className="flex flex-1 items-center justify-center px-5 pb-8 sm:px-8 lg:justify-start lg:pl-[7vw] xl:pl-[9vw]">
          <div className="w-full max-w-[560px]">
            <motion.div {...entry(0.02)}>
              <BrandLogo className="mb-5" />
            </motion.div>

            <motion.div
              {...entry(0.1)}
              className="glass-panel relative overflow-hidden rounded-[28px] p-5 sm:p-7"
            >
              <div
                className="pointer-events-none absolute -left-24 -top-24 h-56 w-56 rounded-full blur-3xl"
                style={{ background: 'rgba(70, 120, 255, 0.23)' }}
              />
              <div
                className="pointer-events-none absolute -bottom-28 -right-20 h-60 w-60 rounded-full blur-3xl"
                style={{ background: 'rgba(255, 178, 72, 0.13)' }}
              />

              <div className="relative">
                <div className="mb-5 flex items-start gap-2.5">
                  <SparkleIcon className="mt-0.5 h-4 w-4 flex-none text-amber-200/85" />
                  <p className="text-balance text-[13px] leading-relaxed text-slate-200/85 sm:text-sm">
                    Eight heroes. Four corners. One board. Roll, capture rivals, unleash
                    your power, and bring every token home.
                  </p>
                </div>

                <div className="mb-5">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-sky-200/65">
                      Match setup
                    </span>
                    <span className="text-[11px] font-semibold text-slate-300/80">
                      PvP or PvC
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div className="rounded-2xl border border-sky-200/15 bg-sky-400/[0.06] px-3 py-2.5">
                      <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-sky-100/85">
                        <UsersIcon className="h-3.5 w-3.5" />
                        Mode
                      </div>
                      <div className="mt-1 text-[11px] font-semibold text-slate-300/80">
                        Player vs Player or Player vs Computer
                      </div>
                    </div>
                    <div className="rounded-2xl border border-violet-200/15 bg-violet-400/[0.06] px-3 py-2.5">
                      <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-violet-100/85">
                        <CpuIcon className="h-3.5 w-3.5" />
                        Seats
                      </div>
                      <div className="mt-1 text-[11px] font-semibold text-slate-300/80">
                        2–4 players, including COM 1 / COM 2
                      </div>
                    </div>
                    <div className="rounded-2xl border border-amber-200/15 bg-amber-300/[0.05] px-3 py-2.5">
                      <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-amber-100/85">
                        <SparkleIcon className="h-3.5 w-3.5" />
                        Heroes
                      </div>
                      <div className="mt-1 text-[11px] font-semibold text-slate-300/80">
                        Random, unique superheroes for every match
                      </div>
                    </div>
                  </div>
                  <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400/85">
                    Choose mode, participant mix, and player names in the next screen
                    before the random superhero reveal.
                  </p>
                </div>

                <motion.button
                  type="button"
                  className="btn-primary focus-ring w-full py-4 text-base sm:text-lg"
                  whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                  aria-label="Play"
                  onClick={handlePlay}
                >
                  <PlayIcon className="h-5 w-5 sm:h-6 sm:w-6" />
                  <span>Play</span>
                  <span className="ml-auto hidden text-[9px] font-bold tracking-[0.22em] text-blue-100/70 sm:inline">
                    Setup match
                  </span>
                </motion.button>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn-secondary focus-ring"
                    onClick={handleOpenSettings}
                  >
                    <SettingsIcon className="h-[1.1rem] w-[1.1rem]" />
                    <span>Settings</span>
                  </button>
                  <InstallAppButton />
                </div>
              </div>
            </motion.div>

            <motion.div
              {...entry(0.18)}
              className="mt-4 grid grid-cols-2 gap-2 lg:flex lg:flex-wrap lg:items-center lg:justify-start"
            >
              {FACTION_LIST.map((faction) => (
                <div
                  key={faction.id}
                  className="flex items-center justify-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.13em] backdrop-blur-md lg:justify-start"
                  style={factionChipStyle(faction.id)}
                >
                  <FactionSigil factionId={faction.id} className="h-4 w-4" />
                  <span>{getHeroDisplayName(faction.id)}</span>
                </div>
              ))}
            </motion.div>

            <motion.div
              {...entry(0.24)}
              className="mt-5 hidden items-center justify-center gap-5 text-[10px] uppercase tracking-[0.18em] text-slate-400/65 lg:flex lg:justify-start"
            >
              <span>Drag to orbit</span>
              <span className="h-1 w-1 rounded-full bg-slate-500/50" />
              <span>Scroll or pinch to zoom</span>
              <span className="h-1 w-1 rounded-full bg-slate-500/50" />
              <span>PvP or PvC</span>
              <span className="h-1 w-1 rounded-full bg-slate-500/50" />
              <span>2–4 participants</span>
            </motion.div>
          </div>
        </main>
      </div>
    </motion.section>
  );
}
