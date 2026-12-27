import { FACTION_ORDER, type FactionId } from '../../config/factions';

export type GameMode = 'pvp' | 'pvc';
export type ParticipantType = 'human' | 'computer';
export type SetupConfigId = 'pvp-2' | 'pvp-3' | 'pvp-4' | 'pvc-3h-1c' | 'pvc-2h-2c';

export interface GameModeConfig {
  id: GameMode;
  name: string;
  short: string;
  description: string;
}

export const GAME_MODES: Record<GameMode, GameModeConfig> = {
  pvp: {
    id: 'pvp',
    name: 'Player vs Player',
    short: 'PvP',
    description: 'All participants are human players sharing this device.',
  },
  pvc: {
    id: 'pvc',
    name: 'Player vs Computer',
    short: 'PvC',
    description: 'Human players face AI-controlled computer rivals.',
  },
};

export interface SetupConfig {
  id: SetupConfigId;
  mode: GameMode;
  totalPlayers: 2 | 3 | 4;
  humans: number;
  computers: number;
  label: string;
  detail: string;
}

export const SETUP_CONFIGS: readonly SetupConfig[] = [
  {
    id: 'pvp-2',
    mode: 'pvp',
    totalPlayers: 2,
    humans: 2,
    computers: 0,
    label: '2 Players',
    detail: '2 humans · 0 computers · 2 total',
  },
  {
    id: 'pvp-3',
    mode: 'pvp',
    totalPlayers: 3,
    humans: 3,
    computers: 0,
    label: '3 Players',
    detail: '3 humans · 0 computers · 3 total',
  },
  {
    id: 'pvp-4',
    mode: 'pvp',
    totalPlayers: 4,
    humans: 4,
    computers: 0,
    label: '4 Players',
    detail: '4 humans · 0 computers · 4 total',
  },
  {
    id: 'pvc-3h-1c',
    mode: 'pvc',
    totalPlayers: 4,
    humans: 3,
    computers: 1,
    label: '3 Players + 1 Computer',
    detail: '3 humans · 1 computer · 4 total',
  },
  {
    id: 'pvc-2h-2c',
    mode: 'pvc',
    totalPlayers: 4,
    humans: 2,
    computers: 2,
    label: '2 Players + 2 Computers',
    detail: '2 humans · 2 computers · 4 total',
  },
];

export const MAX_PLAYER_NAME_LENGTH = 8;
export const DEFAULT_HUMAN_NAMES = ['Player 1', 'Player 2', 'Player 3', 'Player 4'] as const;

export interface ParticipantSlot {
  name: string;
  participantType: ParticipantType;
}

export interface MatchParticipant extends ParticipantSlot {
  factionId: FactionId;
}

export function getSetupConfigsForMode(mode: GameMode): SetupConfig[] {
  return SETUP_CONFIGS.filter((config) => config.mode === mode);
}

export function getSetupConfig(id: SetupConfigId | string): SetupConfig | undefined {
  return SETUP_CONFIGS.find((config) => config.id === id);
}

export function getDefaultSetupConfig(mode: GameMode): SetupConfig {
  const configs = getSetupConfigsForMode(mode);
  return configs[0]!;
}

export function getDefaultHumanName(humanIndex: number): string {
  return DEFAULT_HUMAN_NAMES[humanIndex] ?? `Player ${humanIndex + 1}`;
}

export function getComputerName(computerIndex: number): string {
  return `COM ${computerIndex + 1}`;
}

export function sanitizeNameInput(value: string): string {
  return Array.from(value).slice(0, MAX_PLAYER_NAME_LENGTH).join('');
}

export function normalizeHumanName(value: string | undefined | null, humanIndex: number): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return getDefaultHumanName(humanIndex);
  return sanitizeNameInput(trimmed);
}

export function countParticipantTypes(config: SetupConfig): {
  humans: number;
  computers: number;
  total: number;
} {
  return {
    humans: config.humans,
    computers: config.computers,
    total: config.humans + config.computers,
  };
}

export function buildParticipantSlots(
  config: SetupConfig,
  humanNames: readonly (string | undefined)[],
): ParticipantSlot[] {
  const slots: ParticipantSlot[] = [];
  for (let humanIndex = 0; humanIndex < config.humans; humanIndex += 1) {
    slots.push({
      name: normalizeHumanName(humanNames[humanIndex], humanIndex),
      participantType: 'human',
    });
  }
  for (let computerIndex = 0; computerIndex < config.computers; computerIndex += 1) {
    slots.push({
      name: getComputerName(computerIndex),
      participantType: 'computer',
    });
  }
  return slots;
}

export function validateSetup(
  mode: GameMode,
  config: SetupConfig | undefined,
  slots: readonly ParticipantSlot[],
): { ok: boolean; error?: string } {
  if (!config) return { ok: false, error: 'Choose a participant configuration.' };
  if (config.mode !== mode) {
    return { ok: false, error: 'The participant configuration does not match the selected mode.' };
  }
  if (mode === 'pvp' && config.computers > 0) {
    return { ok: false, error: 'PvP mode allows human players only.' };
  }
  if (slots.length !== config.totalPlayers || slots.length < 2 || slots.length > 4) {
    return { ok: false, error: 'Participant count must be between 2 and 4.' };
  }
  const humans = slots.filter((slot) => slot.participantType === 'human').length;
  const computers = slots.filter((slot) => slot.participantType === 'computer').length;
  if (humans !== config.humans || computers !== config.computers) {
    return { ok: false, error: 'Participant types do not match the configuration.' };
  }
  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index]!;
    if (slot.participantType === 'human') {
      const trimmed = slot.name.trim();
      if (!trimmed || Array.from(trimmed).length > MAX_PLAYER_NAME_LENGTH) {
        return { ok: false, error: `Player ${index + 1} needs a name of 1–8 characters.` };
      }
    } else if (!slot.name.trim()) {
      return { ok: false, error: 'Computer participants need a name.' };
    }
  }
  return { ok: true };
}

function clampedRandomInt(rng: () => number, maxExclusive: number): number {
  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999) : 0;
  return Math.floor(clamped * maxExclusive);
}

export function assignSuperheroes(
  slots: readonly ParticipantSlot[],
  rng: () => number = Math.random,
): MatchParticipant[] {
  if (slots.length < 2 || slots.length > 4) {
    throw new Error('A match requires 2 to 4 participants');
  }
  const pool: FactionId[] = [...FACTION_ORDER];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swapIndex = clampedRandomInt(rng, index + 1);
    const current = pool[index]!;
    pool[index] = pool[swapIndex]!;
    pool[swapIndex] = current;
  }
  return slots.map((slot, index) => ({
    name: slot.name,
    participantType: slot.participantType,
    factionId: pool[index]!,
  }));
}

export function validateAssignment(
  slots: readonly ParticipantSlot[],
  assignment: readonly MatchParticipant[],
): { ok: boolean; error?: string } {
  if (assignment.length !== slots.length) {
    return { ok: false, error: 'Every participant must receive one superhero.' };
  }
  const factions = new Set<FactionId>();
  for (let index = 0; index < assignment.length; index += 1) {
    const participant = assignment[index]!;
    const slot = slots[index]!;
    if (!FACTION_ORDER.includes(participant.factionId)) {
      return { ok: false, error: 'Unknown superhero assigned.' };
    }
    if (factions.has(participant.factionId)) {
      return { ok: false, error: 'Each superhero can be assigned only once per match.' };
    }
    factions.add(participant.factionId);
    if (
      participant.name !== slot.name ||
      participant.participantType !== slot.participantType
    ) {
      return { ok: false, error: 'Participant assignment does not match the setup slots.' };
    }
  }
  return { ok: true };
}
