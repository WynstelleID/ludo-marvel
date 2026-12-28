import { create } from 'zustand';
import {
  DEFAULT_HUMAN_NAMES,
  getDefaultSetupConfig,
  getSetupConfig,
  sanitizeNameInput,
  type GameMode,
  type MatchParticipant,
  type SetupConfigId,
} from '../game/setup/participants';

export type Screen = 'menu' | 'setup' | 'assignment' | 'game';
export type CameraMode = '3d' | 'top';
export type { GameMode, SetupConfigId };

interface UiState {
  screen: Screen;
  gameMode: GameMode;
  setupConfigId: SetupConfigId;
  humanNames: string[];
  assignment: MatchParticipant[] | null;
  settingsOpen: boolean;
  pauseOpen: boolean;
  cameraResetNonce: number;
  cameraMode: CameraMode;
  setScreen: (screen: Screen) => void;
  setGameMode: (mode: GameMode) => void;
  setSetupConfigId: (id: SetupConfigId) => void;
  setHumanName: (index: number, value: string) => void;
  setHumanNames: (names: string[]) => void;
  startAssignment: (participants: MatchParticipant[]) => void;
  clearAssignment: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  openPause: () => void;
  closePause: () => void;
  requestCameraReset: () => void;
  setCameraMode: (mode: CameraMode) => void;
  toggleCameraMode: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  screen: 'menu',
  gameMode: 'pvp',
  setupConfigId: getDefaultSetupConfig('pvp').id,
  humanNames: [...DEFAULT_HUMAN_NAMES],
  assignment: null,
  settingsOpen: false,
  pauseOpen: false,
  cameraResetNonce: 0,
  cameraMode: '3d',
  setScreen: (screen) =>
    set((state) => ({
      screen,
      settingsOpen: false,
      pauseOpen: false,
      assignment: null,
      cameraResetNonce:
        screen === 'menu' ? state.cameraResetNonce + 1 : state.cameraResetNonce,
    })),
  setGameMode: (mode) =>
    set({
      gameMode: mode,
      setupConfigId: getDefaultSetupConfig(mode).id,
      assignment: null,
    }),
  setSetupConfigId: (id) =>
    set((state) => {
      const config = getSetupConfig(id);
      if (!config || config.mode !== state.gameMode) return state;
      return { setupConfigId: id, assignment: null };
    }),
  setHumanName: (index, value) =>
    set((state) => {
      const next = [...state.humanNames];
      while (next.length <= index) next.push('');
      next[index] = sanitizeNameInput(value);
      return { humanNames: next };
    }),
  setHumanNames: (names) =>
    set({
      humanNames: names.map((name) => sanitizeNameInput(name)),
      assignment: null,
    }),
  startAssignment: (participants) =>
    set({
      assignment: participants.map((participant) => ({ ...participant })),
      screen: 'assignment',
      settingsOpen: false,
      pauseOpen: false,
    }),
  clearAssignment: () => set({ assignment: null }),
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  openPause: () => set({ pauseOpen: true }),
  closePause: () => set({ pauseOpen: false }),
  requestCameraReset: () =>
    set((state) => ({ cameraResetNonce: state.cameraResetNonce + 1 })),
  setCameraMode: (mode) => set({ cameraMode: mode }),
  toggleCameraMode: () =>
    set((state) => ({ cameraMode: state.cameraMode === '3d' ? 'top' : '3d' })),
}));
