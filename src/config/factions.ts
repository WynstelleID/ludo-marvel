export type FactionId = 'doom' | 'scarlet' | 'thor' | 'sentry';

export interface FactionPalette {
  primary: string;
  accent: string;
  glow: string;
  deep: string;
  dark: string;
  base: string;
  lane: string;
  tile: string;
  metal: string;
  uiFrom: string;
  uiTo: string;
}

export interface FactionConfig {
  id: FactionId;
  name: string;
  heroSubtitle: string;
  theme: string;
  skillTheme: string;
  tagline: string;
  sigil: 'mask' | 'crown' | 'bolt' | 'sun';
  defaultSeat: 0 | 1 | 2 | 3;
  palette: FactionPalette;
}

export const FACTIONS: Record<FactionId, FactionConfig> = {
  doom: {
    id: 'doom',
    name: 'Doom',
    heroSubtitle: 'Sovereign of Latveria',
    theme: 'Dark Magic / Destruction',
    skillTheme: 'Dark Magic',
    tagline: 'Iron will. Ancient sorcery.',
    sigil: 'mask',
    defaultSeat: 0,
    palette: {
      primary: '#1f9d63',
      accent: '#7bffa6',
      glow: '#45ff8c',
      deep: '#0a3a29',
      dark: '#061a14',
      base: '#0c3527',
      lane: '#16784c',
      tile: '#1f9d63',
      metal: '#41564b',
      uiFrom: '#0f3a2a',
      uiTo: '#05110d',
    },
  },
  scarlet: {
    id: 'scarlet',
    name: 'Scarlet Witch',
    heroSubtitle: 'Mistress of Chaos',
    theme: 'Chaos Magic / Reality Manipulation',
    skillTheme: 'Chaos Magic',
    tagline: 'Reality bends at her fingertips.',
    sigil: 'crown',
    defaultSeat: 1,
    palette: {
      primary: '#c81e3a',
      accent: '#ff5d7a',
      glow: '#ff2d55',
      deep: '#4a0b1c',
      dark: '#1e050a',
      base: '#360a15',
      lane: '#9e1630',
      tile: '#c81e3a',
      metal: '#59303a',
      uiFrom: '#3b0a16',
      uiTo: '#13040a',
    },
  },
  thor: {
    id: 'thor',
    name: 'Thor',
    heroSubtitle: 'God of Thunder',
    theme: 'Lightning / Thunder',
    skillTheme: 'Storm Calling',
    tagline: 'The storm answers his call.',
    sigil: 'bolt',
    defaultSeat: 2,
    palette: {
      primary: '#2c7dff',
      accent: '#99ecff',
      glow: '#5fe0ff',
      deep: '#0b2a66',
      dark: '#050f24',
      base: '#0a214d',
      lane: '#1b5bd1',
      tile: '#2c7dff',
      metal: '#4d6687',
      uiFrom: '#0b265f',
      uiTo: '#040c1c',
    },
  },
  sentry: {
    id: 'sentry',
    name: 'The Sentry',
    heroSubtitle: 'The Golden Guardian',
    theme: 'Cosmic Energy / Immense Power',
    skillTheme: 'Cosmic Power',
    tagline: 'A million exploding suns.',
    sigil: 'sun',
    defaultSeat: 3,
    palette: {
      primary: '#f5b83d',
      accent: '#fff1b8',
      glow: '#ffd35c',
      deep: '#5c3c0b',
      dark: '#211405',
      base: '#3d2707',
      lane: '#c98d1b',
      tile: '#f5b83d',
      metal: '#80653b',
      uiFrom: '#3c2608',
      uiTo: '#130b02',
    },
  },
};

export const FACTION_ORDER: FactionId[] = ['doom', 'scarlet', 'thor', 'sentry'];

export const FACTION_LIST: FactionConfig[] = FACTION_ORDER.map((id) => FACTIONS[id]);

export function getFaction(id: FactionId): FactionConfig {
  return FACTIONS[id];
}

export const HERO_DISPLAY_NAMES: Record<FactionId, string> = {
  doom: 'Doctor Doom',
  scarlet: 'Scarlet Witch',
  thor: 'Thor',
  sentry: 'The Sentry',
};

export function getHeroDisplayName(id: FactionId): string {
  return HERO_DISPLAY_NAMES[id];
}
