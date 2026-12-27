import { useEffect } from 'react';
import { audioManager } from '../audio/AudioManager';
import { useSettingsStore } from '../stores/settingsStore';
import { pausePresentation, resumePresentation } from '../stores/gameStore';

export function useAudioLifecycle(): void {
  const musicVolume = useSettingsStore((state) => state.musicVolume);
  const sfxVolume = useSettingsStore((state) => state.sfxVolume);
  const musicMuted = useSettingsStore((state) => state.musicMuted);
  const sfxMuted = useSettingsStore((state) => state.sfxMuted);

  useEffect(() => {
    audioManager.syncSettings({ musicVolume, sfxVolume, musicMuted, sfxMuted });
  }, [musicVolume, sfxVolume, musicMuted, sfxMuted]);

  useEffect(() => {
    const unlock = () => {
      void audioManager.unlock();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('keydown', unlock, { capture: true });
    };
  }, []);
}

export function useVisibilityLifecycle(): void {
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        pausePresentation();
        void audioManager.suspend();
      } else {
        resumePresentation();
        void audioManager.resume();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);
}
