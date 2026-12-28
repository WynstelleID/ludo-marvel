import { FACTION_ORDER, type FactionId } from '../../config/factions';
import { TOKENS_PER_PLAYER, type Seat } from '../board/geometry';
import {
  getComputerName,
  getDefaultHumanName,
  sanitizeNameInput,
  type ParticipantSlot,
} from '../setup/participants';
import { computeRankings } from './moves';
import type { GameState, PlayerState, TokenState } from './types';

export const SEATS_FOR_PLAYER_COUNT: Record<2 | 3 | 4, Seat[]> = {
  2: [0, 2],
  3: [0, 1, 2],
  4: [0, 1, 2, 3],
};

export function createMatch(
  factions: FactionId[],
  matchId?: string,
  participants?: readonly ParticipantSlot[],
): GameState {
  if (factions.length < 2 || factions.length > 4) {
    throw new Error('A match requires 2 to 4 players');
  }
  if (participants && participants.length !== factions.length) {
    throw new Error('Participant metadata must match the number of players');
  }
  const unique = new Set(factions);
  if (unique.size !== factions.length) {
    throw new Error('Each faction can be selected only once');
  }
  for (const faction of factions) {
    if (!FACTION_ORDER.includes(faction)) {
      throw new Error(`Unknown faction: ${faction}`);
    }
  }

  const seats = SEATS_FOR_PLAYER_COUNT[factions.length as 2 | 3 | 4];
  const players: Record<Seat, PlayerState | null> = {
    0: null,
    1: null,
    2: null,
    3: null,
  };

  let humanCount = 0;
  let computerCount = 0;
  seats.forEach((seat, index) => {
    const factionId = factions[index]!;
    const participant = participants?.[index];
    const participantType = participant?.participantType ?? 'human';
    let fallbackName: string;
    if (participantType === 'computer') {
      fallbackName = getComputerName(computerCount);
      computerCount += 1;
    } else {
      fallbackName = getDefaultHumanName(humanCount);
      humanCount += 1;
    }
    const rawName = participant?.name?.trim() ?? '';
    const name = rawName ? sanitizeNameInput(rawName) : fallbackName;
    const tokens: TokenState[] = [];
    for (let i = 0; i < TOKENS_PER_PLAYER; i += 1) {
      const tokenIndex = i as 0 | 1 | 2 | 3;
      tokens.push({
        id: `s${seat}-t${tokenIndex}`,
        seat,
        index: tokenIndex,
        progress: -1,
      });
    }
    players[seat] = {
      seat,
      factionId,
      name,
      participantType,
      tokens,
      gauge: 0,
      stats: { captures: 0, finished: 0 },
    };
  });

  const order = seats.slice().sort((a, b) => a - b);
  const baseState: GameState = {
    matchId:
      matchId ??
      (typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `match-${Date.now()}`),
    playerCount: factions.length as 2 | 3 | 4,
    order,
    activeIndex: 0,
    phase: 'roll',
    dice: null,
    diceBase: null,
    diceType: null,
    diceBonus: null,
    rollHidden: false,
    lastRoll: null,
    turnNumber: 0,
    pendingSkill: null,
    pendingDice: null,
    skillRollCache: {},
    statusEffects: [],
    nextStatusId: 1,
    players,
    winnerSeat: null,
    rankings: [],
  };
  baseState.rankings = computeRankings(baseState);
  return baseState;
}
