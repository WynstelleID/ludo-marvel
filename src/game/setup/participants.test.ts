import { describe, expect, it } from 'vitest';
import { FACTION_ORDER } from '../../config/factions';
import {
  assignSuperheroes,
  buildParticipantSlots,
  getDefaultHumanName,
  getDefaultSetupConfig,
  getSetupConfig,
  getSetupConfigsForMode,
  MAX_PLAYER_NAME_LENGTH,
  normalizeHumanName,
  sanitizeNameInput,
  SETUP_CONFIGS,
  validateAssignment,
  validateSetup,
} from './participants';

describe('game setup configurations', () => {
  it('supports the exact PvP and PvC participant combinations', () => {
    expect(getSetupConfigsForMode('pvp').map((config) => config.id)).toEqual([
      'pvp-2',
      'pvp-3',
      'pvp-4',
    ]);
    expect(getSetupConfigsForMode('pvc').map((config) => config.id)).toEqual([
      'pvc-3h-1c',
      'pvc-2h-2c',
    ]);
    expect(SETUP_CONFIGS).toHaveLength(5);
    for (const config of SETUP_CONFIGS) {
      expect(config.humans + config.computers).toBe(config.totalPlayers);
      if (config.mode === 'pvp') expect(config.computers).toBe(0);
    }
    expect(getSetupConfig('pvc-3h-1c')).toMatchObject({
      totalPlayers: 4,
      humans: 3,
      computers: 1,
    });
    expect(getDefaultSetupConfig('pvc').id).toBe('pvc-3h-1c');
  });

  it('validates mode, configuration, and human/computer counts', () => {
    const pvpConfig = getDefaultSetupConfig('pvp');
    const pvcConfig = getSetupConfig('pvc-3h-1c')!;
    const pvpSlots = buildParticipantSlots(pvpConfig, ['Alice', 'Bob']);
    expect(validateSetup('pvp', pvpConfig, pvpSlots)).toEqual({ ok: true });
    expect(validateSetup('pvc', pvcConfig, pvpSlots).ok).toBe(false);
    expect(validateSetup('pvp', pvcConfig, pvpSlots).ok).toBe(false);

    const pvcSlots = buildParticipantSlots(pvcConfig, ['Alice', 'Bob', 'Cara']);
    expect(pvcSlots.map((slot) => slot.participantType)).toEqual([
      'human',
      'human',
      'human',
      'computer',
    ]);
    expect(pvcSlots[3]?.name).toBe('COM 1');
    expect(validateSetup('pvc', pvcConfig, pvcSlots)).toEqual({ ok: true });
  });
});

describe('player name setup', () => {
  it('uses Player 1.. defaults for empty human names and trims input', () => {
    expect(getDefaultHumanName(0)).toBe('Player 1');
    expect(getDefaultHumanName(1)).toBe('Player 2');
    expect(getDefaultHumanName(2)).toBe('Player 3');
    expect(normalizeHumanName('', 0)).toBe('Player 1');
    expect(normalizeHumanName('   ', 1)).toBe('Player 2');
    expect(normalizeHumanName('  Alice  ', 0)).toBe('Alice');
  });

  it('caps names at 8 characters and uses COM 1/COM 2 for computers', () => {
    expect(MAX_PLAYER_NAME_LENGTH).toBe(8);
    expect(sanitizeNameInput('Supercalifragilistic')).toBe('Supercal');
    expect(normalizeHumanName('1234567890', 0)).toBe('12345678');
    expect(Array.from(sanitizeNameInput('1234567890')).length).toBe(8);

    const config = getSetupConfig('pvc-2h-2c')!;
    const slots = buildParticipantSlots(config, ['', 'Bob']);
    expect(slots).toEqual([
      { name: 'Player 1', participantType: 'human' },
      { name: 'Bob', participantType: 'human' },
      { name: 'COM 1', participantType: 'computer' },
      { name: 'COM 2', participantType: 'computer' },
    ]);
  });
});

describe('random superhero assignment', () => {
  it('assigns one unique faction to every participant for 2, 3, and 4 players', () => {
    for (const count of [2, 3, 4] as const) {
      const slots = Array.from({ length: count }, (_, index) => ({
        name: `Player ${index + 1}`,
        participantType: 'human' as const,
      }));
      const assignment = assignSuperheroes(slots, () => 0);
      expect(assignment).toHaveLength(count);
      expect(new Set(assignment.map((participant) => participant.factionId)).size).toBe(
        count,
      );
      expect(
        assignment.every((participant) => FACTION_ORDER.includes(participant.factionId)),
      ).toBe(true);
      expect(
        assignment.every(
          (participant, index) =>
            participant.name === slots[index]?.name &&
            participant.participantType === slots[index]?.participantType,
        ),
      ).toBe(true);
      expect(validateAssignment(slots, assignment)).toEqual({ ok: true });
      if (count === 4) {
        const uniqueFactions = new Set(
          assignment.map((participant) => participant.factionId),
        );
        expect(uniqueFactions.size).toBe(4);
        expect(FACTION_ORDER.length).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('is deterministic with a supplied RNG and preserves participant metadata', () => {
    const slots = [
      { name: 'Alice', participantType: 'human' as const },
      { name: 'Bob', participantType: 'human' as const },
      { name: 'Cara', participantType: 'human' as const },
      { name: 'COM 1', participantType: 'computer' as const },
    ];
    const rngValues = [0.1, 0.6, 0.9];
    let index = 0;
    const rng = () => rngValues[index++ % rngValues.length]!;
    const first = assignSuperheroes(slots, rng);
    index = 0;
    const second = assignSuperheroes(slots, rng);
    expect(first).toEqual(second);
    expect(first.map((participant) => participant.name)).toEqual([
      'Alice',
      'Bob',
      'Cara',
      'COM 1',
    ]);
    expect(first[3]?.participantType).toBe('computer');
    expect(new Set(first.map((participant) => participant.factionId)).size).toBe(4);
  });

  it('rejects duplicate superhero assignments and mismatched participants', () => {
    const slots = [
      { name: 'Alice', participantType: 'human' as const },
      { name: 'Bob', participantType: 'human' as const },
    ];
    const duplicated = [
      { name: 'Alice', participantType: 'human' as const, factionId: 'doom' as const },
      { name: 'Bob', participantType: 'human' as const, factionId: 'doom' as const },
    ];
    expect(validateAssignment(slots, duplicated).ok).toBe(false);
    const wrongNames = [
      { name: 'Someone', participantType: 'human' as const, factionId: 'doom' as const },
      { name: 'Bob', participantType: 'human' as const, factionId: 'thor' as const },
    ];
    expect(validateAssignment(slots, wrongNames).ok).toBe(false);
    expect(() => assignSuperheroes([slots[0]!], () => 0)).toThrow();
  });
});
