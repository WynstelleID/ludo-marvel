import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ComStrategy, QualitySetting } from '../config/constants';

interface SettingsState {
  musicVolume: number;
  sfxVolume: number;
  musicMuted: boolean;
  sfxMuted: boolean;
  quality: QualitySetting;
  comStrategy: ComStrategy;
  setMusicVolume: (value: number) => void;
  setSfxVolume: (value: number) => void;
  toggleMusicMuted: () => void;
  toggleSfxMuted: () => void;
  setMusicMuted: (value: boolean) => void;
  setSfxMuted: (value: boolean) => void;
  setQuality: (value: QualitySetting) => void;
  setComStrategy: (value: ComStrategy) => void;
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), 1);
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      musicVolume: 0.35,
      sfxVolume: 0.7,
      musicMuted: false,
      sfxMuted: false,
      quality: 'auto',
      comStrategy: 'save',
      setMusicVolume: (value) => set({ musicVolume: clampVolume(value) }),
      setSfxVolume: (value) => set({ sfxVolume: clampVolume(value) }),
      toggleMusicMuted: () => set((state) => ({ musicMuted: !state.musicMuted })),
      toggleSfxMuted: () => set((state) => ({ sfxMuted: !state.sfxMuted })),
      setMusicMuted: (value) => set({ musicMuted: value }),
      setSfxMuted: (value) => set({ sfxMuted: value }),
      setQuality: (value) => set({ quality: value }),
      setComStrategy: (value) => set({ comStrategy: value }),
    }),
    {
      name: 'ludo-marvel-settings',
      version: 1,
      partialize: (state) => ({
        musicVolume: state.musicVolume,
        sfxVolume: state.sfxVolume,
        musicMuted: state.musicMuted,
        sfxMuted: state.sfxMuted,
        quality: state.quality,
        comStrategy: state.comStrategy,
      }),
    },
  ),
);
