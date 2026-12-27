import { motion } from 'framer-motion';
import { audioManager } from '../../audio/AudioManager';
import { FACTION_LIST, getHeroDisplayName } from '../../config/factions';
import { cryptoRng } from '../../game/engine/rng';
import {
  assignSuperheroes,
  buildParticipantSlots,
  GAME_MODES,
  getDefaultHumanName,
  getDefaultSetupConfig,
  getSetupConfig,
  getSetupConfigsForMode,
  MAX_PLAYER_NAME_LENGTH,
  normalizeHumanName,
  validateAssignment,
  validateSetup,
  type GameMode,
  type SetupConfigId,
} from '../../game/setup/participants';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { AudioQuickControls } from '../ui/AudioQuickControls';
import { BrandLogo, BrandMark } from '../ui/BrandLogo';
import {
  BackIcon,
  CpuIcon,
  FactionSigil,
  PlayIcon,
  SettingsIcon,
  SparkleIcon,
  UsersIcon,
} from '../ui/Icons';

const MODE_ORDER: GameMode[] = ['pvp', 'pvc'];

function ModeIcon({ mode, className }: { mode: GameMode; className?: string }) {
  return mode === 'pvp' ? (
    <UsersIcon className={className} />
  ) : (
    <CpuIcon className={className} />
  );
}

export function GameSetup() {
  const gameMode = useUiStore((state) => state.gameMode);
  const setupConfigId = useUiStore((state) => state.setupConfigId);
  const humanNames = useUiStore((state) => state.humanNames);
  const setScreen = useUiStore((state) => state.setScreen);
  const setGameMode = useUiStore((state) => state.setGameMode);
  const setSetupConfigId = useUiStore((state) => state.setSetupConfigId);
  const setHumanName = useUiStore((state) => state.setHumanName);
  const setHumanNames = useUiStore((state) => state.setHumanNames);
  const startAssignment = useUiStore((state) => state.startAssignment);
  const openSettings = useUiStore((state) => state.openSettings);
  const pushToast = useGameStore((state) => state.pushToast);
  const reducedMotion = useReducedMotion();

  const configs = getSetupConfigsForMode(gameMode);
  const config = getSetupConfig(setupConfigId) ?? getDefaultSetupConfig(gameMode);
  const slots = buildParticipantSlots(config, humanNames);
  let humanCursor = 0;
  const rows = slots.map((slot, index) => {
    const humanIndex = slot.participantType === 'human' ? humanCursor++ : null;
    return { slot, index, humanIndex };
  });
  const humanCount = rows.filter((row) => row.humanIndex !== null).length;
  const computerCount = rows.length - humanCount;

  const handleBack = () => {
    audioManager.playClick();
    setScreen('menu');
  };

  const handleMode = (mode: GameMode) => {
    audioManager.playClick();
    setGameMode(mode);
  };

  const handleConfig = (id: SetupConfigId) => {
    audioManager.playClick();
    setSetupConfigId(id);
  };

  const handleNameChange = (humanIndex: number, value: string) => {
    setHumanName(humanIndex, value);
  };

  const handleNameBlur = (humanIndex: number) => {
    const raw = humanNames[humanIndex] ?? getDefaultHumanName(humanIndex);
    setHumanName(humanIndex, normalizeHumanName(raw, humanIndex));
  };

  const handlePlay = () => {
    if (useUiStore.getState().screen !== 'setup') return;
    const normalizedHumans = Array.from({ length: config.humans }, (_, index) =>
      normalizeHumanName(humanNames[index], index),
    );
    const normalizedSlots = buildParticipantSlots(config, normalizedHumans);
    const validation = validateSetup(gameMode, config, normalizedSlots);
    if (!validation.ok) {
      pushToast(validation.error ?? 'Invalid game setup.', 'error');
      audioManager.playInvalid();
      return;
    }
    const assignment = assignSuperheroes(normalizedSlots, cryptoRng);
    const assignmentValidation = validateAssignment(normalizedSlots, assignment);
    if (!assignmentValidation.ok) {
      pushToast(assignmentValidation.error ?? 'Unable to assign superheroes.', 'error');
      audioManager.playInvalid();
      return;
    }
    void audioManager.unlock();
    audioManager.playClick();
    setHumanNames(normalizedHumans);
    startAssignment(assignment);
  };

  const entry = (delay = 0) => ({
    initial: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.36, delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <motion.section
      className="fixed inset-0 z-10 flex flex-col overflow-y-auto overscroll-contain"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      aria-label="Game setup"
    >
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(5,7,13,0.46),rgba(4,6,12,0.9)_70%,#04060c_100%)] backdrop-blur-[2px]" />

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

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-5 pt-2 sm:px-7 sm:pb-7 sm:pt-4">
          <motion.div {...entry(0.02)} className="mb-4 sm:mb-6">
            <div className="mb-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-sky-200/65">
              <span className="h-[1px] w-6 bg-sky-300/50" />
              Match setup
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl md:text-4xl">
              Set the table
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-300/75 sm:text-sm">
              Pick a mode, choose how many humans and computers join, then name each
              human player. Every participant receives one unique random superhero.
            </p>
          </motion.div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
            <div className="space-y-4 sm:space-y-5">
              <motion.section {...entry(0.06)} aria-labelledby="mode-title">
                <div className="mb-2 flex items-end justify-between gap-2">
                  <h2
                    id="mode-title"
                    className="text-[10px] font-black uppercase tracking-[0.24em] text-sky-200/65"
                  >
                    1 · Game mode
                  </h2>
                  <span className="text-[10px] font-semibold text-slate-400/70">
                    {GAME_MODES[gameMode].name}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3" role="group" aria-label="Game mode">
                  {MODE_ORDER.map((mode) => {
                    const modeConfig = GAME_MODES[mode];
                    const selected = gameMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        className={`focus-ring relative overflow-hidden rounded-2xl border p-3 text-left transition sm:p-4 ${
                          selected
                            ? 'border-sky-300/70 bg-gradient-to-br from-sky-500/28 via-blue-600/20 to-indigo-600/20 text-white shadow-[0_0_34px_-10px_rgba(74,135,255,0.65)]'
                            : 'border-slate-600/30 bg-slate-950/35 text-slate-300 hover:border-slate-400/50 hover:bg-slate-800/40'
                        }`}
                        aria-pressed={selected}
                        onClick={() => handleMode(mode)}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`grid h-9 w-9 flex-none place-items-center rounded-xl border ${
                              selected
                                ? 'border-sky-300/50 bg-sky-400/15 text-sky-100'
                                : 'border-slate-600/35 bg-black/25 text-slate-300'
                            }`}
                          >
                            <ModeIcon mode={mode} className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[8px] font-black uppercase tracking-[0.2em] text-slate-400/80">
                              {modeConfig.short}
                            </div>
                            <div className="text-[12px] font-black leading-tight sm:text-sm">
                              {modeConfig.name}
                            </div>
                          </div>
                        </div>
                        <p className="mt-2 text-[10px] leading-relaxed text-slate-300/75 sm:text-[11px]">
                          {modeConfig.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </motion.section>

              <motion.section {...entry(0.1)} aria-labelledby="config-title">
                <div className="mb-2 flex items-end justify-between gap-2">
                  <h2
                    id="config-title"
                    className="text-[10px] font-black uppercase tracking-[0.24em] text-sky-200/65"
                  >
                    2 · Participants
                  </h2>
                  <span className="text-[10px] font-semibold text-slate-400/70">
                    {config.totalPlayers} total · {humanCount} human
                    {humanCount === 1 ? '' : 's'} · {computerCount} computer
                    {computerCount === 1 ? '' : 's'}
                  </span>
                </div>
                <div
                  className="grid gap-2 sm:grid-cols-3"
                  role="group"
                  aria-label="Participant configuration"
                >
                  {configs.map((option) => {
                    const selected = option.id === config.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        className={`focus-ring relative overflow-hidden rounded-2xl border px-3 py-2.5 text-left transition ${
                          selected
                            ? 'border-sky-300/70 bg-gradient-to-br from-sky-500/24 via-blue-600/16 to-transparent text-white shadow-[0_0_28px_-12px_rgba(74,135,255,0.7)]'
                            : 'border-slate-600/30 bg-slate-950/35 text-slate-300 hover:border-slate-400/45 hover:bg-slate-800/40'
                        }`}
                        aria-pressed={selected}
                        onClick={() => handleConfig(option.id)}
                      >
                        <span className="block text-[12px] font-black leading-tight sm:text-[13px]">
                          {option.label}
                        </span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] font-semibold text-slate-400/85">
                          <span className="inline-flex items-center gap-1">
                            <UsersIcon className="h-3 w-3" />
                            {option.humans} human{option.humans === 1 ? '' : 's'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CpuIcon className="h-3 w-3" />
                            {option.computers} COM
                          </span>
                        </span>
                        <span className="mt-0.5 block text-[8px] font-bold uppercase tracking-[0.12em] text-slate-500/85">
                          {option.totalPlayers} players total
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.section>

              <motion.div {...entry(0.14)}>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400/70">
                  <SparkleIcon className="h-3.5 w-3.5 text-amber-200/80" />
                  Hero pool · one unique random hero per participant
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {FACTION_LIST.map((faction) => (
                    <span
                      key={faction.id}
                      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[0.1em]"
                      style={{
                        borderColor: `${faction.palette.accent}3d`,
                        background: `linear-gradient(150deg, ${faction.palette.uiFrom}bb, rgba(4,7,14,0.8))`,
                        color: faction.palette.accent,
                      }}
                    >
                      <FactionSigil factionId={faction.id} className="h-4 w-4" />
                      {getHeroDisplayName(faction.id)}
                    </span>
                  ))}
                </div>
              </motion.div>
            </div>

            <motion.section
              {...entry(0.12)}
              className="glass-panel h-fit rounded-[26px] p-3.5 sm:p-5"
              aria-labelledby="names-title"
            >
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2
                    id="names-title"
                    className="text-[10px] font-black uppercase tracking-[0.24em] text-sky-200/65"
                  >
                    3 · Player names
                  </h2>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-400/80">
                    Human names default to Player 1, Player 2, and Player 3. Max{' '}
                    {MAX_PLAYER_NAME_LENGTH} characters; empty names fall back to defaults.
                  </p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[8px] font-black uppercase tracking-[0.14em] text-slate-300/75">
                  {humanCount} human{humanCount === 1 ? '' : 's'}
                  {computerCount > 0
                    ? ` · ${computerCount} computer${computerCount === 1 ? '' : 's'}`
                    : ''}
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {rows.map((row) => {
                  const isHuman = row.humanIndex !== null;
                  const humanIndex = row.humanIndex ?? 0;
                  const rawName = isHuman
                    ? (humanNames[humanIndex] ?? getDefaultHumanName(humanIndex))
                    : row.slot.name;
                  const charCount = Array.from(rawName).length;
                  return (
                    <div
                      key={row.index}
                      className={`relative rounded-2xl border px-3 py-2.5 ${
                        isHuman
                          ? 'border-sky-200/15 bg-black/25'
                          : 'border-amber-200/15 bg-amber-200/[0.035]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`grid h-7 w-7 flex-none place-items-center rounded-lg border text-[10px] font-black ${
                            isHuman
                              ? 'border-sky-300/30 bg-sky-400/10 text-sky-200'
                              : 'border-amber-200/30 bg-amber-300/10 text-amber-200'
                          }`}
                        >
                          {row.index + 1}
                        </span>
                        <span className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-slate-400/80">
                          {isHuman ? (
                            <>
                              <UsersIcon className="h-3.5 w-3.5" />
                              Human {humanIndex + 1}
                            </>
                          ) : (
                            <>
                              <CpuIcon className="h-3.5 w-3.5" />
                              Computer
                            </>
                          )}
                        </span>
                        {isHuman ? (
                          <span className="ml-auto text-[8px] font-bold tabular-nums text-slate-500/80">
                            {charCount}/{MAX_PLAYER_NAME_LENGTH}
                          </span>
                        ) : (
                          <span className="ml-auto rounded border border-amber-200/20 bg-amber-200/10 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[0.12em] text-amber-100/80">
                            Auto name
                          </span>
                        )}
                      </div>

                      {isHuman ? (
                        <input
                          type="text"
                          value={rawName}
                          maxLength={MAX_PLAYER_NAME_LENGTH}
                          autoComplete="off"
                          autoCorrect="off"
                          spellCheck={false}
                          aria-label={`Name for human player ${humanIndex + 1}`}
                          placeholder={getDefaultHumanName(humanIndex)}
                          className="focus-ring mt-2 w-full rounded-xl border border-white/10 bg-[#050912]/75 px-3 py-2 text-sm font-bold text-white placeholder:text-slate-600"
                          onChange={(event) =>
                            handleNameChange(humanIndex, event.target.value)
                          }
                          onBlur={() => handleNameBlur(humanIndex)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.currentTarget.blur();
                            }
                          }}
                        />
                      ) : (
                        <div className="mt-2 flex items-center gap-2 rounded-xl border border-amber-200/15 bg-[#080b13]/70 px-3 py-2">
                          <CpuIcon className="h-4 w-4 flex-none text-amber-200/80" />
                          <span className="font-mono text-sm font-bold tracking-[0.06em] text-amber-100/95">
                            {row.slot.name}
                          </span>
                          <span className="ml-auto text-[8px] font-semibold uppercase tracking-[0.1em] text-slate-500/80">
                            AI controlled
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-xl border border-sky-200/12 bg-sky-200/[0.035] px-3 py-2.5">
                <SparkleIcon className="mt-0.5 h-4 w-4 flex-none text-sky-200/80" />
                <p className="text-[10px] leading-relaxed text-slate-300/80">
                  Turn order follows this list: human players first (Player 1, Player 2,
                  …), then computer rivals (COM 1, COM 2). Computers use their hero’s
                  passive, active, and ultimate skills automatically.
                </p>
              </div>
            </motion.section>
          </div>
        </main>

        <footer className="relative z-10 flex flex-col-reverse items-stretch gap-3 border-t border-white/[0.06] bg-[#04070e]/72 px-4 pb-4 pt-3 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div className="min-w-0 text-center text-[10px] font-semibold leading-relaxed text-slate-400/75 sm:text-left">
            <span className="font-black uppercase tracking-[0.14em] text-sky-200/80">
              {GAME_MODES[gameMode].short}
            </span>{' '}
            · {config.label} · {humanCount} human{humanCount === 1 ? '' : 's'} +{' '}
            {computerCount} computer{computerCount === 1 ? '' : 's'} · random unique heroes
          </div>
          <button
            type="button"
            className="btn-primary focus-ring w-full justify-center py-3.5 sm:w-auto sm:min-w-[210px]"
            aria-label="Play random superhero assignment"
            onClick={handlePlay}
          >
            <PlayIcon className="h-5 w-5" />
            <span>Play</span>
            <span className="ml-auto hidden text-[8px] font-bold uppercase tracking-[0.16em] text-blue-100/70 sm:inline">
              Randomize heroes
            </span>
          </button>
        </footer>
      </div>
    </motion.section>
  );
}
