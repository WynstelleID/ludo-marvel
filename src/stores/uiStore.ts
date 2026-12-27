import { create } from 'zustand';
import { FACTION_ORDER, type FactionId } from '../config/factions';

export type Screen = 'menu' | 'select' | 'game';
export type PlayerCount = 2 | 3 | 4;

interface UiState {
  screen: Screen;
  playerCount: PlayerCount;
  selectedFactions: FactionId[];
  settingsOpen: boolean;
  pauseOpen: boolean;
  cameraResetNonce: number;
  setScreen: (screen: Screen) => void;
  setPlayerCount: (count: PlayerCount) => void;
  toggleFaction: (factionId: FactionId) => void;
  openSettings: () => void;
  closeSettings: () => void;
  openPause: () => void;
  closePause: () => void;
  requestCameraReset: () => void;
  resetSelection: () => void;
}

function defaultSelection(count: PlayerCount, existing: FactionId[]): FactionId[] {
  const next = existing.filter((id) => FACTION_ORDER.includes(id)).slice(0, count);
  for (const factionId of FACTION_ORDER) {
    if (next.length >= count) break;
    if (!next.includes(factionId)) next.push(factionId);
  }
  return next;
}

export const useUiStore = create<UiState>((set) => ({
  screen: 'menu',
  playerCount: 2,
  selectedFactions: defaultSelection(2, []),
  settingsOpen: false,
  pauseOpen: false,
  cameraResetNonce: 0,
  setScreen: (screen) =>
    set((state) => ({
      screen,
      settingsOpen: false,
      pauseOpen: false,
      cameraResetNonce:
        screen === 'menu' ? state.cameraResetNonce + 1 : state.cameraResetNonce,
    })),
  setPlayerCount: (count) =>
    set((state) => ({
      playerCount: count,
      selectedFactions: defaultSelection(count, state.selectedFactions),
    })),
  toggleFaction: (factionId) =>
    set((state) => {
      if (state.selectedFactions.includes(factionId)) {
        return {
          selectedFactions: state.selectedFactions.filter((id) => id !== factionId),
        };
      }
      if (state.selectedFactions.length >= state.playerCount) {
        return state;
      }
      return { selectedFactions: [...state.selectedFactions, factionId] };
    }),
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  openPause: () => set({ pauseOpen: true }),
  closePause: () => set({ pauseOpen: false }),
  requestCameraReset: () =>
    set((state) => ({ cameraResetNonce: state.cameraResetNonce + 1 })),
  resetSelection: () =>
    set((state) => ({
      selectedFactions: defaultSelection(state.playerCount, []),
    })),
}));
