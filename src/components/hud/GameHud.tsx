import { audioManager } from '../../audio/AudioManager';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { AudioQuickControls } from '../ui/AudioQuickControls';
import { CameraResetIcon, MenuIcon } from '../ui/Icons';
import { DiceControls } from './DiceControls';
import { Notifications } from './Notifications';
import { PlayerStrip } from './PlayerStrip';
import { SkillButton } from './SkillButton';
import { SkillTargetPanel } from './SkillTargetPanel';
import { TokenChooser } from './TokenChooser';
import { TokenStatusPanel } from './TokenStatusPanel';
import { TurnBanner } from './TurnBanner';
import { UltimateOverlay } from './UltimateOverlay';

export function GameHud() {
  const hasMatch = useGameStore((state) => state.displayedState !== null);
  const openPause = useUiStore((state) => state.openPause);
  const requestCameraReset = useUiStore((state) => state.requestCameraReset);

  if (!hasMatch) return null;

  const handlePause = () => {
    void audioManager.unlock();
    audioManager.playClick();
    openPause();
  };

  const handleResetCamera = () => {
    void audioManager.unlock();
    audioManager.playClick();
    requestCameraReset();
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20" aria-label="Game HUD">
      <div className="safe-top relative z-20 flex flex-col gap-2 px-3 sm:px-4 lg:flex-row lg:items-start lg:justify-between lg:gap-3 lg:px-6">
        <div className="flex min-w-0 items-start gap-2 lg:flex-none">
          <div className="pointer-events-auto min-w-0 flex-1 lg:flex-none">
            <TurnBanner />
          </div>
          <div className="pointer-events-auto flex flex-none items-center gap-1.5 lg:hidden">
            <AudioQuickControls compact />
            <button
              type="button"
              className="icon-btn icon-btn-sm focus-ring"
              aria-label="Reset camera view"
              title="Reset camera"
              onClick={handleResetCamera}
            >
              <CameraResetIcon className="h-[1.05rem] w-[1.05rem]" />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-sm focus-ring"
              aria-label="Pause match and open menu"
              title="Pause / menu"
              onClick={handlePause}
            >
              <MenuIcon className="h-[1.05rem] w-[1.05rem]" />
            </button>
          </div>
        </div>

        <div className="pointer-events-auto flex min-w-0 justify-center lg:flex-1">
          <PlayerStrip />
        </div>

        <div className="pointer-events-auto hidden flex-none items-center gap-2 lg:flex">
          <AudioQuickControls compact />
          <button
            type="button"
            className="icon-btn icon-btn-sm focus-ring"
            aria-label="Reset camera view"
            title="Reset camera"
            onClick={handleResetCamera}
          >
            <CameraResetIcon className="h-[1.05rem] w-[1.05rem]" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm focus-ring"
            aria-label="Pause match and open menu"
            title="Pause / menu"
            onClick={handlePause}
          >
            <MenuIcon className="h-[1.05rem] w-[1.05rem]" />
          </button>
        </div>
      </div>

      <Notifications />
      <TokenChooser />
      <SkillTargetPanel />
      <UltimateOverlay />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden px-5 pb-5 lg:block xl:px-8">
        <div className="pointer-events-auto mx-auto grid w-full max-w-[1480px] grid-cols-[270px_minmax(320px,1fr)_290px] items-end gap-4">
          <div className="glass-panel w-full justify-self-start rounded-2xl p-3.5">
            <TokenStatusPanel variant="full" />
          </div>
          <div className="glass-panel w-full max-w-[400px] justify-self-center rounded-2xl p-3.5">
            <DiceControls variant="full" />
          </div>
          <div className="glass-panel w-full max-w-[290px] justify-self-end rounded-2xl p-3.5">
            <SkillButton variant="full" />
          </div>
        </div>
      </div>

      <div className="mobile-dock pointer-events-auto fixed inset-x-0 bottom-0 z-20 px-2.5 lg:hidden">
        <div className="glass-panel mx-auto max-w-[620px] rounded-t-[24px] rounded-b-none border-b-0 p-2.5">
          <TokenStatusPanel variant="compact" />
          <div className="mt-2 flex items-stretch gap-2">
            <SkillButton variant="compact" />
            <DiceControls variant="compact" />
          </div>
        </div>
      </div>
    </div>
  );
}
