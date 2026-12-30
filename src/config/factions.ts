export type FactionId =
  | 'doom'
  | 'scarlet'
  | 'thor'
  | 'sentry'
  | 'strange'
  | 'blackpanther'
  | 'ghostrider'
  | 'storm';

export type SigilKind =
  'mask' | 'crown' | 'bolt' | 'sun' | 'eye' | 'claw' | 'flame' | 'cloud';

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
  sigil: SigilKind;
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
  strange: {
    id: 'strange',
    name: 'Doctor Strange',
    heroSubtitle: 'Sorcerer Supreme',
    theme: 'Mystic Arts / Time & Reality',
    skillTheme: 'Mystic Arts',
    tagline: 'Reality bends to the mystic arts.',
    sigil: 'eye',
    defaultSeat: 0,
    palette: {
      primary: '#6f4cff',
      accent: '#c9b8ff',
      glow: '#8f6bff',
      deep: '#24104f',
      dark: '#0e0620',
      base: '#1b0b3d',
      lane: '#5630c4',
      tile: '#6f4cff',
      metal: '#5b4a86',
      uiFrom: '#22105a',
      uiTo: '#0b0418',
    },
  },
  blackpanther: {
    id: 'blackpanther',
    name: 'Black Panther',
    heroSubtitle: 'King of Wakanda',
    theme: 'Vibranium / Kinetic Energy',
    skillTheme: 'Vibranium',
    tagline: 'The claws of Wakanda strike true.',
    sigil: 'claw',
    defaultSeat: 1,
    palette: {
      primary: '#d63cff',
      accent: '#f2b8ff',
      glow: '#e45cff',
      deep: '#3f0b52',
      dark: '#17051e',
      base: '#2c0839',
      lane: '#a82ac9',
      tile: '#d63cff',
      metal: '#75507f',
      uiFrom: '#3a0a4d',
      uiTo: '#120418',
    },
  },
  ghostrider: {
    id: 'ghostrider',
    name: 'Ghost Rider',
    heroSubtitle: 'Spirit of Vengeance',
    theme: 'Hellfire / Vengeance',
    skillTheme: 'Hellfire',
    tagline: 'Vengeance rides with hellfire.',
    sigil: 'flame',
    defaultSeat: 2,
    palette: {
      primary: '#ff6a1a',
      accent: '#ffd0a3',
      glow: '#ff8a3c',
      deep: '#5a1c05',
      dark: '#1f0800',
      base: '#3d1003',
      lane: '#c94e0f',
      tile: '#ff6a1a',
      metal: '#7a4a33',
      uiFrom: '#3c1104',
      uiTo: '#130400',
    },
  },
  storm: {
    id: 'storm',
    name: 'Storm',
    heroSubtitle: 'Weather Goddess',
    theme: 'Wind & Lightning',
    skillTheme: 'Stormcraft',
    tagline: 'The skies answer her command.',
    sigil: 'cloud',
    defaultSeat: 3,
    palette: {
      primary: '#dbe7ff',
      accent: '#ffffff',
      glow: '#b9e0ff',
      deep: '#39445e',
      dark: '#121724',
      base: '#262f45',
      lane: '#8aa3c9',
      tile: '#dbe7ff',
      metal: '#707e99',
      uiFrom: '#272f44',
      uiTo: '#0a0e17',
    },
  },
};

export const FACTION_ORDER: FactionId[] = [
  'doom',
  'scarlet',
  'thor',
  'sentry',
  'strange',
  'blackpanther',
  'ghostrider',
  'storm',
];

export const FACTION_LIST: FactionConfig[] = FACTION_ORDER.map((id) => FACTIONS[id]);

export function getFaction(id: FactionId): FactionConfig {
  return FACTIONS[id];
}

export const HERO_DISPLAY_NAMES: Record<FactionId, string> = {
  doom: 'Doctor Doom',
  scarlet: 'Scarlet Witch',
  thor: 'Thor',
  sentry: 'The Sentry',
  strange: 'Doctor Strange',
  blackpanther: 'Black Panther',
  ghostrider: 'Ghost Rider',
  storm: 'Storm',
};

export function getHeroDisplayName(id: FactionId): string {
  return HERO_DISPLAY_NAMES[id];
}
