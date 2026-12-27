import { useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PwaInstallState {
  canInstall: boolean;
  installed: boolean;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let snapshot: PwaInstallState = { canInstall: false, installed: false };
let initialized = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function update(partial: Partial<PwaInstallState>): void {
  snapshot = { ...snapshot, ...partial };
  emit();
}

function initPwaListener(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) {
    snapshot = { canInstall: false, installed: true };
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    update({ canInstall: true });
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    update({ canInstall: false, installed: true });
  });
}

initPwaListener();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): PwaInstallState {
  return snapshot;
}

export function usePwaInstall(): PwaInstallState & {
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
} {
  initPwaListener();
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    const event = deferredPrompt;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') {
      deferredPrompt = null;
      update({ canInstall: false });
    }
    return choice.outcome;
  };

  return { ...state, promptInstall };
}
