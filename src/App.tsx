import { useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { GameShell } from './components/game/GameShell';
import { MainMenu } from './components/menus/MainMenu';
import { GameSetup } from './components/setup/GameSetup';
import { SuperheroAssignment } from './components/setup/SuperheroAssignment';
import { SettingsModal } from './components/ui/SettingsModal';
import { ToastViewport } from './components/ui/ToastViewport';
import { useAudioLifecycle, useVisibilityLifecycle } from './hooks/useLifecycle';
import { useUiStore } from './stores/uiStore';
import { GameCanvas } from './three/GameCanvas';

export default function App() {
  const screen = useUiStore((state) => state.screen);

  useAudioLifecycle();
  useVisibilityLifecycle();

  useEffect(() => {
    let timeout: number | null = null;
    const frame = requestAnimationFrame(() => {
      timeout = window.setTimeout(() => {
        const splash = document.getElementById('splash');
        if (!splash) return;
        splash.classList.add('hide');
        window.setTimeout(() => splash.remove(), 600);
      }, 360);
    });
    return () => {
      cancelAnimationFrame(frame);
      if (timeout !== null) window.clearTimeout(timeout);
    };
  }, []);

  return (
    <div className="app-shell">
      <GameCanvas />
      <div className="app-vignette" aria-hidden="true" />
      <AnimatePresence mode="wait">
        {screen === 'menu' ? <MainMenu key="menu" /> : null}
        {screen === 'setup' ? <GameSetup key="setup" /> : null}
        {screen === 'assignment' ? <SuperheroAssignment key="assignment" /> : null}
        {screen === 'game' ? <GameShell key="game" /> : null}
      </AnimatePresence>
      <SettingsModal />
      <ToastViewport />
    </div>
  );
}
