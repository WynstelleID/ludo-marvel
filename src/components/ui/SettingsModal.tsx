import { useEffect, useRef, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioManager } from '../../audio/AudioManager';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useSettingsStore } from '../../stores/settingsStore';
import { useUiStore } from '../../stores/uiStore';
import type { ComStrategy, QualitySetting } from '../../config/constants';
import { FACTION_LIST } from '../../config/factions';
import { getAllSkillDefinitions } from '../../game/skills/config';
import { InstallAppButton } from './InstallAppButton';
import {
  CheckIcon,
  CloseIcon,
  InfoIcon,
  SettingsIcon,
  SoundIcon,
  SparkleIcon,
} from './Icons';

const QUALITY_OPTIONS: { value: QualitySetting; label: string; hint: string }[] = [
  { value: 'auto', label: 'Auto', hint: 'Best for this device' },
  { value: 'high', label: 'High', hint: 'Shadows and denser particles' },
  { value: 'low', label: 'Low', hint: 'Faster on weaker hardware' },
];

const COM_STRATEGY_OPTIONS: { value: ComStrategy; label: string; hint: string }[] = [
  {
    value: 'save',
    label: 'Save for Ultimate',
    hint: 'Holds Gauge until the Ultimate is affordable',
  },
  {
    value: 'aggressive',
    label: 'Aggressive',
    hint: 'Spends Gauge on Active skills right away',
  },
];

export function SettingsModal() {
  const open = useUiStore((state) => state.settingsOpen);
  const closeSettings = useUiStore((state) => state.closeSettings);
  const reducedMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const { canInstall, installed } = usePwaInstall();

  const musicVolume = useSettingsStore((state) => state.musicVolume);
  const sfxVolume = useSettingsStore((state) => state.sfxVolume);
  const musicMuted = useSettingsStore((state) => state.musicMuted);
  const sfxMuted = useSettingsStore((state) => state.sfxMuted);
  const quality = useSettingsStore((state) => state.quality);
  const comStrategy = useSettingsStore((state) => state.comStrategy);
  const setMusicVolume = useSettingsStore((state) => state.setMusicVolume);
  const setSfxVolume = useSettingsStore((state) => state.setSfxVolume);
  const toggleMusicMuted = useSettingsStore((state) => state.toggleMusicMuted);
  const toggleSfxMuted = useSettingsStore((state) => state.toggleSfxMuted);
  const setQuality = useSettingsStore((state) => state.setQuality);
  const setComStrategy = useSettingsStore((state) => state.setComStrategy);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSettings();
    };
    window.addEventListener('keydown', handleKey);
    const timer = window.setTimeout(() => panelRef.current?.focus(), 60);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.clearTimeout(timer);
    };
  }, [open, closeSettings]);

  const sliderStyle = (value: number): CSSProperties =>
    ({ '--fill': `${Math.round(value * 100)}%` }) as CSSProperties;

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-[#02040a]/72 px-3 py-4 backdrop-blur-md sm:px-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeSettings();
          }}
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            className="glass-panel relative my-auto w-full max-w-2xl overflow-hidden rounded-[28px] outline-none"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
          >
            <div className="pointer-events-none absolute -left-20 -top-24 h-56 w-56 rounded-full bg-sky-500/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-28 -right-16 h-56 w-56 rounded-full bg-amber-400/12 blur-3xl" />

            <div className="relative flex items-center justify-between border-b border-white/[0.07] px-5 py-4 sm:px-7">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-2xl border border-sky-300/25 bg-sky-500/10 text-sky-200">
                  <SettingsIcon className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="settings-title"
                    className="text-lg font-black tracking-tight text-white"
                  >
                    Settings
                  </h2>
                  <p className="text-[11px] text-slate-400/80">
                    Audio, performance, and installation
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn focus-ring h-10 w-10"
                aria-label="Close settings"
                onClick={() => {
                  audioManager.playClick();
                  closeSettings();
                }}
              >
                <CloseIcon className="h-[1.05rem] w-[1.05rem]" />
              </button>
            </div>

            <div className="scrollbar-thin relative max-h-[min(72vh,640px)] space-y-6 overflow-y-auto px-5 py-5 sm:px-7">
              <section aria-labelledby="audio-settings-title">
                <h3
                  id="audio-settings-title"
                  className="mb-3 text-[10px] font-black uppercase tracking-[0.26em] text-sky-200/65"
                >
                  Audio
                </h3>
                <div className="space-y-3">
                  <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-3.5">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="icon-btn focus-ring h-10 w-10"
                        data-muted={musicMuted}
                        aria-pressed={!musicMuted}
                        aria-label={
                          musicMuted ? 'Unmute background music' : 'Mute background music'
                        }
                        onClick={() => {
                          toggleMusicMuted();
                          void audioManager.unlock();
                          if (musicMuted) audioManager.playClick();
                        }}
                      >
                        <SoundIcon
                          kind="music"
                          muted={musicMuted}
                          className="h-[1.1rem] w-[1.1rem]"
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-white">
                            Background music
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums text-slate-400">
                            {musicMuted ? 'Muted' : `${Math.round(musicVolume * 100)}%`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={Math.round(musicVolume * 100)}
                          disabled={musicMuted}
                          onChange={(event) =>
                            setMusicVolume(Number(event.target.value) / 100)
                          }
                          className="range-slider mt-2.5 disabled:opacity-40"
                          style={sliderStyle(musicMuted ? 0 : musicVolume)}
                          aria-label="Music volume"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-3.5">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="icon-btn focus-ring h-10 w-10"
                        data-muted={sfxMuted}
                        aria-pressed={!sfxMuted}
                        aria-label={
                          sfxMuted ? 'Unmute sound effects' : 'Mute sound effects'
                        }
                        onClick={() => {
                          toggleSfxMuted();
                          void audioManager.unlock();
                          if (sfxMuted) audioManager.playClick();
                        }}
                      >
                        <SoundIcon
                          kind="sfx"
                          muted={sfxMuted}
                          className="h-[1.1rem] w-[1.1rem]"
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-white">
                            Sound effects
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums text-slate-400">
                            {sfxMuted ? 'Muted' : `${Math.round(sfxVolume * 100)}%`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={Math.round(sfxVolume * 100)}
                          disabled={sfxMuted}
                          onChange={(event) =>
                            setSfxVolume(Number(event.target.value) / 100)
                          }
                          onPointerUp={() => {
                            void audioManager.unlock();
                            audioManager.playClick();
                          }}
                          className="range-slider mt-2.5 disabled:opacity-40"
                          style={sliderStyle(sfxMuted ? 0 : sfxVolume)}
                          aria-label="Sound effects volume"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section aria-labelledby="quality-settings-title">
                <h3
                  id="quality-settings-title"
                  className="mb-3 text-[10px] font-black uppercase tracking-[0.26em] text-sky-200/65"
                >
                  Visual quality
                </h3>
                <div
                  className="grid grid-cols-3 gap-2"
                  role="group"
                  aria-label="Visual quality"
                >
                  {QUALITY_OPTIONS.map((option) => {
                    const selected = quality === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        className={`focus-ring rounded-2xl border p-3 text-left transition ${
                          selected
                            ? 'border-sky-300/65 bg-gradient-to-br from-sky-500/25 to-indigo-600/20 text-white shadow-[0_0_28px_rgba(70,130,255,0.16)]'
                            : 'border-white/[0.08] bg-black/20 text-slate-300 hover:border-slate-400/35 hover:bg-slate-800/30'
                        }`}
                        aria-pressed={selected}
                        onClick={() => {
                          setQuality(option.value);
                          audioManager.playClick();
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold">{option.label}</span>
                          {selected ? (
                            <CheckIcon className="h-3.5 w-3.5 text-sky-300" />
                          ) : null}
                        </div>
                        <div className="mt-1 text-[10px] leading-snug text-slate-400/80">
                          {option.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-slate-400/70">
                  Auto adjusts shadows, particle density, and render resolution. Lower
                  quality keeps weaker devices smooth.
                </p>
              </section>

              <section aria-labelledby="com-settings-title">
                <h3
                  id="com-settings-title"
                  className="mb-3 text-[10px] font-black uppercase tracking-[0.26em] text-sky-200/65"
                >
                  Computer strategy
                </h3>
                <div
                  className="grid grid-cols-2 gap-2"
                  role="group"
                  aria-label="Computer strategy"
                >
                  {COM_STRATEGY_OPTIONS.map((option) => {
                    const selected = comStrategy === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        className={`focus-ring rounded-2xl border p-3 text-left transition ${
                          selected
                            ? 'border-sky-300/65 bg-gradient-to-br from-sky-500/25 to-indigo-600/20 text-white shadow-[0_0_28px_rgba(70,130,255,0.16)]'
                            : 'border-white/[0.08] bg-black/20 text-slate-300 hover:border-slate-400/35 hover:bg-slate-800/30'
                        }`}
                        aria-pressed={selected}
                        onClick={() => {
                          setComStrategy(option.value);
                          audioManager.playClick();
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold">{option.label}</span>
                          {selected ? (
                            <CheckIcon className="h-3.5 w-3.5 text-sky-300" />
                          ) : null}
                        </div>
                        <div className="mt-1 text-[10px] leading-snug text-slate-400/80">
                          {option.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-slate-400/70">
                  Save for Ultimate makes COM hold 1–2 Gauge until it can afford its
                  Ultimate (3 bars). Aggressive spends Gauge on Active skills right away.
                </p>
              </section>

              <section aria-labelledby="install-settings-title">
                <h3
                  id="install-settings-title"
                  className="mb-3 text-[10px] font-black uppercase tracking-[0.26em] text-sky-200/65"
                >
                  Play offline
                </h3>
                <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-3.5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2.5">
                      <SparkleIcon className="mt-0.5 h-4 w-4 flex-none text-amber-200/85" />
                      <div>
                        <div className="text-sm font-semibold text-white">
                          Install Ludo Marvel
                        </div>
                        <div className="mt-0.5 text-[11px] leading-relaxed text-slate-400/80">
                          {installed
                            ? 'Installed. Launch it from your home screen or app list to play offline.'
                            : canInstall
                              ? 'Install for standalone mode and full offline play after the first load.'
                              : 'Use your browser menu (Add to Home Screen / Install app) to run it standalone offline.'}
                        </div>
                      </div>
                    </div>
                    <InstallAppButton className="btn-secondary focus-ring justify-center" />
                  </div>
                </div>
              </section>

              <section aria-labelledby="controls-settings-title">
                <h3
                  id="controls-settings-title"
                  className="mb-3 text-[10px] font-black uppercase tracking-[0.26em] text-sky-200/65"
                >
                  Controls & powers
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[
                    ['Orbit', 'Drag the board to rotate your view.'],
                    ['Zoom', 'Scroll or pinch to move closer or farther.'],
                    ['Move', 'Tap a glowing token, then tap a highlighted tile.'],
                    [
                      'Skills',
                      'Activate before rolling. Cooldowns tick when your turn returns.',
                    ],
                  ].map(([title, detail]) => (
                    <div
                      key={title}
                      className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-black/15 px-3 py-2.5"
                    >
                      <span className="mt-0.5 text-[10px] font-black uppercase tracking-[0.16em] text-sky-200/80">
                        {title}
                      </span>
                      <span className="text-[11px] leading-relaxed text-slate-300/75">
                        {detail}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {FACTION_LIST.map((faction) => {
                    const skills = getAllSkillDefinitions(faction.id);
                    const [passiveSkill, activeSkill, ultimateSkill] = skills;
                    const palette = faction.palette;
                    if (!passiveSkill || !activeSkill || !ultimateSkill) return null;
                    return (
                      <div
                        key={faction.id}
                        className="rounded-xl border px-3 py-2.5"
                        style={{
                          borderColor: `${palette.accent}24`,
                          background:
                            'linear-gradient(150deg, rgba(11, 18, 34, 0.55), rgba(4, 7, 14, 0.4))',
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="text-[9px] font-black uppercase tracking-[0.14em]"
                            style={{ color: palette.accent }}
                          >
                            {faction.name}
                          </span>
                          <span className="ml-auto rounded bg-sky-300/10 px-1 py-0.5 text-[7px] font-black uppercase tracking-[0.1em] text-sky-200/85">
                            Paid via Gauge
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-1.5">
                          <div>
                            <div className="flex items-center gap-1 text-[10px] font-bold text-white/90">
                              <span className="truncate">{passiveSkill.name}</span>
                              <span className="ml-auto flex-none rounded bg-sky-300/10 px-1 py-0.5 text-[6px] font-black uppercase tracking-[0.08em] text-sky-200/80">
                                Passive · 0
                              </span>
                            </div>
                            <p className="mt-0.5 text-[9px] leading-relaxed text-slate-400/80">
                              {passiveSkill.description}
                            </p>
                          </div>
                          <div className="border-t border-white/[0.06] pt-1.5">
                            <div className="flex items-center gap-1 text-[10px] font-bold text-white/90">
                              <span className="truncate">{activeSkill.name}</span>
                              <span className="ml-auto flex-none rounded bg-white/[0.05] px-1 py-0.5 text-[6px] font-black uppercase tracking-[0.08em] text-slate-300/85">
                                Active · {activeSkill.gaugeCost}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[9px] leading-relaxed text-slate-400/80">
                              {activeSkill.description}
                            </p>
                          </div>
                          <div className="border-t border-white/[0.06] pt-1.5">
                            <div className="flex items-center gap-1 text-[10px] font-bold text-white/90">
                              <span className="truncate">{ultimateSkill.name}</span>
                              <span className="ml-auto flex-none rounded bg-amber-200/10 px-1 py-0.5 text-[6px] font-black uppercase tracking-[0.08em] text-amber-200/90">
                                Ultimate · {ultimateSkill.gaugeCost}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[9px] leading-relaxed text-slate-400/80">
                              {ultimateSkill.description}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/15 bg-amber-200/[0.045] px-3 py-2.5">
                  <InfoIcon className="mt-0.5 h-4 w-4 flex-none text-amber-200/80" />
                  <p className="text-[11px] leading-relaxed text-slate-300/80">
                    Stomp an enemy token to earn 1 Gauge for its owner (max 3). Active
                    skills cost 1 Gauge; Ultimates cost 3 and trigger a cinematic
                    cutscene. Passive skills are always active and cost no Gauge.
                  </p>
                </div>
              </section>
            </div>

            <div className="relative flex items-center justify-between gap-3 border-t border-white/[0.07] px-5 py-4 sm:px-7">
              <span className="hidden text-[10px] uppercase tracking-[0.18em] text-slate-500/70 sm:block">
                Settings are saved on this device
              </span>
              <button
                type="button"
                className="btn-secondary focus-ring ml-auto min-w-[120px]"
                onClick={() => {
                  audioManager.playClick();
                  closeSettings();
                }}
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
