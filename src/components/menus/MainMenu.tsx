import { motion } from 'framer-motion';
import { audioManager } from '../../audio/AudioManager';
import { FACTION_LIST, type FactionId } from '../../config/factions';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useUiStore, type PlayerCount } from '../../stores/uiStore';
import { AudioQuickControls } from '../ui/AudioQuickControls';
import { BrandLogo } from '../ui/BrandLogo';
import { FactionSigil, PlayIcon, SettingsIcon, SparkleIcon } from '../ui/Icons';
import { InstallAppButton } from '../ui/InstallAppButton';

const PLAYER_COUNTS: PlayerCount[] = [2, 3, 4];

function factionChipStyle(factionId: FactionId) {
  const { palette } = FACTION_LIST.find((faction) => faction.id === factionId)!;
  return {
    borderColor: `${palette.accent}44`,
    background: `linear-gradient(135deg, ${palette.uiFrom}cc, rgba(5, 8, 16, 0.78))`,
    color: palette.accent,
  };
}

export function MainMenu() {
  const playerCount = useUiStore((state) => state.playerCount);
  const setPlayerCount = useUiStore((state) => state.setPlayerCount);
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
    setScreen('select');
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
                    Four heroes. Four corners. One board. Roll, capture rivals, unleash
                    your power, and bring every token home.
                  </p>
                </div>

                <div className="mb-5">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-sky-200/65">
                      Match size
                    </span>
                    <span className="text-[11px] font-semibold text-slate-300/80">
                      {playerCount} players
                    </span>
                  </div>
                  <div
                    className="grid grid-cols-3 gap-2"
                    role="group"
                    aria-label="Player count"
                  >
                    {PLAYER_COUNTS.map((count) => {
                      const selected = playerCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          className={`focus-ring relative overflow-hidden rounded-2xl border px-3 py-2.5 text-center transition ${
                            selected
                              ? 'border-sky-300/70 bg-gradient-to-br from-sky-500/30 via-blue-600/25 to-indigo-600/25 text-white shadow-[0_0_28px_rgba(74,135,255,0.24)]'
                              : 'border-slate-600/35 bg-slate-950/35 text-slate-300 hover:border-slate-400/50 hover:bg-slate-800/40'
                          }`}
                          aria-pressed={selected}
                          onClick={() => {
                            setPlayerCount(count);
                            audioManager.playClick();
                          }}
                        >
                          <span className="block text-2xl font-black leading-none">
                            {count}
                          </span>
                          <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.2em] opacity-75">
                            Players
                          </span>
                          {selected ? (
                            <motion.span
                              layoutId="player-count-glow"
                              className="absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-sky-300 to-transparent"
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400/85">
                    Two players start on opposite corners. Three or four fill the arena
                    clockwise.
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
                    Choose heroes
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
                  <span>{faction.name}</span>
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
              <span>2–4 local players</span>
            </motion.div>
          </div>
        </main>
      </div>
    </motion.section>
  );
}
