import { audioManager } from '../../audio/AudioManager';
import { useHudLayout } from '../../hooks/useHudLayout';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { AudioQuickControls } from '../ui/AudioQuickControls';
import {
  Camera3DIcon,
  CameraResetIcon,
  CameraTopIcon,
  MenuIcon,
} from '../ui/Icons';
import { DiceControls } from './DiceControls';
import { Notifications } from './Notifications';
import { PlayerStrip } from './PlayerStrip';
import { SkillButton } from './SkillButton';
import { SkillTargetPanel } from './SkillTargetPanel';
import { TokenChooser } from './TokenChooser';
import { TokenStatusPanel } from './TokenStatusPanel';
import { TurnBanner } from './TurnBanner';
import { UltimateOverlay } from './UltimateOverlay';

interface UtilityProps {
  compact?: boolean;
  onResetCamera: () => void;
  onPause: () => void;
}

function HudUtilities({ compact = false, onResetCamera, onPause }: UtilityProps) {
  const cameraMode = useUiStore((state) => state.cameraMode);
  const toggleCameraMode = useUiStore((state) => state.toggleCameraMode);
  const nextModeLabel = cameraMode === '3d' ? 'Top View' : '3D Mode';

  const handleCameraToggle = () => {
    void audioManager.unlock();
    audioManager.playClick();
    toggleCameraMode();
  };

  return (
    <div
      className={`pointer-events-auto flex flex-none items-center gap-1.5 ${
        compact ? '' : 'gap-2'
      }`}
    >
      <AudioQuickControls compact />
      <button
        type="button"
        className={`icon-btn focus-ring ${compact ? 'icon-btn-sm' : ''}`}
        aria-label={`Switch camera to ${nextModeLabel}`}
        aria-pressed={cameraMode === 'top'}
        title={`Camera: ${cameraMode === 'top' ? 'Top View' : '3D Mode'} — switch to ${nextModeLabel}`}
        onClick={handleCameraToggle}
      >
        {cameraMode === 'top' ? (
          <Camera3DIcon className="h-[1.05rem] w-[1.05rem]" />
        ) : (
          <CameraTopIcon className="h-[1.05rem] w-[1.05rem]" />
        )}
      </button>
      <button
        type="button"
        className={`icon-btn focus-ring ${compact ? 'icon-btn-sm' : ''}`}
        aria-label="Reset camera view"
        title="Reset camera"
        onClick={onResetCamera}
      >
        <CameraResetIcon className="h-[1.05rem] w-[1.05rem]" />
      </button>
      <button
        type="button"
        className={`icon-btn focus-ring ${compact ? 'icon-btn-sm' : ''}`}
        aria-label="Pause match and open menu"
        title="Pause / menu"
        onClick={onPause}
      >
        <MenuIcon className="h-[1.05rem] w-[1.05rem]" />
      </button>
    </div>
  );
}

function PortraitDock({
  onResetCamera,
  onPause,
}: {
  onResetCamera: () => void;
  onPause: () => void;
}) {
  return (
    <div
      data-hud-bottom
      className="mobile-dock pointer-events-none fixed inset-x-0 bottom-0 z-20 px-2.5"
    >
      {/* Gameplay/utility buttons sit above the action bar in portrait. */}
      <div className="mx-auto mb-1.5 flex max-w-[620px] items-center justify-end gap-1.5 px-0.5">
        <HudUtilities compact onResetCamera={onResetCamera} onPause={onPause} />
      </div>
      <div className="glass-panel pointer-events-auto mx-auto max-w-[620px] rounded-t-[24px] rounded-b-none border-b-0 p-2.5">
        <TokenStatusPanel variant="compact" />
        <div className="mt-2 flex items-stretch gap-2">
          <SkillButton variant="compact" />
          <DiceControls variant="compact" />
        </div>
      </div>
    </div>
  );
}

function LandscapeDock() {
  return (
    <div
      data-hud-bottom
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-2.5 pb-2"
    >
      <div className="glass-panel pointer-events-auto mx-auto flex max-w-[880px] items-stretch gap-2 rounded-2xl p-2">
        <SkillButton variant="compact" />
        <DiceControls variant="compact" />
      </div>
    </div>
  );
}

function DesktopHud() {
  return (
    <>
      <div
        data-hud-bottom
        className="pointer-events-none absolute inset-x-0 bottom-0 px-5 pb-5 xl:px-8"
      >
        <div className="pointer-events-none mx-auto grid w-full max-w-[1480px] grid-cols-[270px_minmax(320px,1fr)_290px] items-end gap-4">
          <div className="glass-panel pointer-events-auto w-full justify-self-start rounded-2xl p-3.5">
            <TokenStatusPanel variant="full" />
          </div>
          <div className="glass-panel pointer-events-auto w-full max-w-[400px] justify-self-center rounded-2xl p-3.5">
            <DiceControls variant="full" />
          </div>
          <div className="glass-panel pointer-events-auto w-full max-w-[290px] justify-self-end rounded-2xl p-3.5">
            <SkillButton variant="full" />
          </div>
        </div>
      </div>
    </>
  );
}

export function GameHud() {
  const hasMatch = useGameStore((state) => state.displayedState !== null);
  const openPause = useUiStore((state) => state.openPause);
  const requestCameraReset = useUiStore((state) => state.requestCameraReset);
  const layout = useHudLayout();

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

  if (layout === 'desktop') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20" aria-label="Game HUD">
        <div
          data-hud-top
          className="safe-top relative z-20 flex items-start justify-between gap-3 px-6"
        >
          <div className="pointer-events-auto min-w-0 flex-none">
            <TurnBanner />
          </div>
          <div className="pointer-events-auto flex min-w-0 flex-1 justify-center">
            <PlayerStrip />
          </div>
          <HudUtilities onResetCamera={handleResetCamera} onPause={handlePause} />
        </div>

        <Notifications />
        <TokenChooser />
        <SkillTargetPanel />
        <UltimateOverlay />
        <DesktopHud />
      </div>
    );
  }

  // Landscape (short wide screens) keeps a compact top bar so the board and the
  // bottom action bar both fit on-screen.
  if (layout === 'landscape') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20" aria-label="Game HUD">
        <div
          data-hud-top
          className="safe-top relative z-20 flex items-start gap-2 px-2.5"
        >
          <div className="pointer-events-auto min-w-0 flex-1">
            <TurnBanner compact />
          </div>
          <div className="pointer-events-auto hidden min-w-0 flex-1 justify-center sm:flex">
            <PlayerStrip compact />
          </div>
          <HudUtilities compact onResetCamera={handleResetCamera} onPause={handlePause} />
        </div>

        <Notifications />
        <TokenChooser />
        <SkillTargetPanel />
        <UltimateOverlay />
        <LandscapeDock />
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20" aria-label="Game HUD">
      <div data-hud-top className="safe-top relative z-20 flex flex-col gap-2 px-3">
        <div className="flex min-w-0 items-start gap-2">
          <div className="pointer-events-auto min-w-0 flex-1">
            <TurnBanner compact />
          </div>
        </div>
        <div className="pointer-events-auto flex min-w-0 justify-center">
          <PlayerStrip />
        </div>
      </div>

      <Notifications />
      <TokenChooser />
      <SkillTargetPanel />
      <UltimateOverlay />
      <PortraitDock
        onResetCamera={handleResetCamera}
        onPause={handlePause}
      />
    </div>
  );
}
