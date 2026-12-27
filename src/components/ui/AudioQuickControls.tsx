import { audioManager } from '../../audio/AudioManager';
import { useSettingsStore } from '../../stores/settingsStore';
import { SoundIcon } from './Icons';

interface AudioQuickControlsProps {
  className?: string;
  compact?: boolean;
}

export function AudioQuickControls({
  className,
  compact = false,
}: AudioQuickControlsProps) {
  const musicMuted = useSettingsStore((state) => state.musicMuted);
  const sfxMuted = useSettingsStore((state) => state.sfxMuted);
  const toggleMusicMuted = useSettingsStore((state) => state.toggleMusicMuted);
  const toggleSfxMuted = useSettingsStore((state) => state.toggleSfxMuted);

  return (
    <div className={`flex items-center gap-2 ${className ?? ''}`}>
      <button
        type="button"
        className={`icon-btn focus-ring ${compact ? 'icon-btn-sm' : ''}`}
        data-muted={musicMuted}
        aria-pressed={!musicMuted}
        aria-label={musicMuted ? 'Unmute background music' : 'Mute background music'}
        title={musicMuted ? 'Music muted' : 'Music on'}
        onClick={() => {
          toggleMusicMuted();
          void audioManager.unlock();
          if (musicMuted) audioManager.playClick();
        }}
      >
        <SoundIcon kind="music" muted={musicMuted} className="h-[1.15rem] w-[1.15rem]" />
      </button>
      <button
        type="button"
        className={`icon-btn focus-ring ${compact ? 'icon-btn-sm' : ''}`}
        data-muted={sfxMuted}
        aria-pressed={!sfxMuted}
        aria-label={sfxMuted ? 'Unmute sound effects' : 'Mute sound effects'}
        title={sfxMuted ? 'Sound effects muted' : 'Sound effects on'}
        onClick={() => {
          toggleSfxMuted();
          void audioManager.unlock();
          if (sfxMuted) audioManager.playClick();
        }}
      >
        <SoundIcon kind="sfx" muted={sfxMuted} className="h-[1.15rem] w-[1.15rem]" />
      </button>
    </div>
  );
}
