import { describe, expect, it } from 'vitest';
import { createMatch } from '../game/engine/createMatch';
import { reduce } from '../game/engine/reduce';
import type { GameState, Seat } from '../game/engine/types';
import {
  chooseComputerMove,
  chooseComputerSkillTargets,
  decideComputerRollAction,
} from './computerPolicy';

function fixedRoll(sides: number, value: number) {
  return (requestedSides?: number) => (value - 0.5) / (requestedSides ?? sides);
}

function setProgress(
  state: GameState,
  seat: Seat,
  index: 0 | 1 | 2 | 3,
  progress: number,
): void {
  const token = state.players[seat]?.tokens[index];
  if (!token) throw new Error(`Missing token s${seat}-t${index}`);
  token.progress = progress;
}

describe('computer roll and skill decisions', () => {
  it('prefers Ultimate at 3 Gauge, saves Gauge at 1-2, then rolls', () => {
    const state = createMatch(['scarlet', 'doom'], 'ai-roll', [
      { name: 'COM 1', participantType: 'computer' },
      { name: 'Player 1', participantType: 'human' },
    ]);
    setProgress(state, 2, 0, 10); // enemy token outside base: valid target for both skills

    state.players[0]!.gauge = 3;
    expect(decideComputerRollAction(state, 0)).toEqual({
      action: 'useSkill',
      skillType: 'ultimate',
    });
    expect(decideComputerRollAction(state, 0, true)).toEqual({ action: 'roll' });

    // Default strategy saves Gauge for the Ultimate instead of spending it on Active.
    state.players[0]!.gauge = 2;
    expect(decideComputerRollAction(state, 0)).toEqual({ action: 'roll' });
    state.players[0]!.gauge = 1;
    expect(decideComputerRollAction(state, 0)).toEqual({ action: 'roll' });

    state.players[0]!.gauge = 0;
    expect(decideComputerRollAction(state, 0)).toEqual({ action: 'roll' });
  });

  it('spends Active at 1-2 Gauge under the aggressive strategy', () => {
    const state = createMatch(['scarlet', 'doom'], 'ai-roll-aggressive', [
      { name: 'COM 1', participantType: 'computer' },
      { name: 'Player 1', participantType: 'human' },
    ]);
    setProgress(state, 2, 0, 10);
    state.players[0]!.gauge = 2;
    expect(decideComputerRollAction(state, 0, false, { strategy: 'aggressive' })).toEqual(
      { action: 'useSkill', skillType: 'active' },
    );
    state.players[0]!.gauge = 1;
    expect(decideComputerRollAction(state, 0, false, { strategy: 'aggressive' })).toEqual(
      { action: 'useSkill', skillType: 'active' },
    );
  });

  it('respects a custom holdGaugeUntil threshold', () => {
    const state = createMatch(['scarlet', 'doom'], 'ai-roll-threshold', [
      { name: 'COM 1', participantType: 'computer' },
      { name: 'Player 1', participantType: 'human' },
    ]);
    setProgress(state, 2, 0, 10);
    state.players[0]!.gauge = 2;
    // Holding until 2 lets the COM spend on Active at 2 Gauge.
    expect(
      decideComputerRollAction(state, 0, false, {
        strategy: 'save',
        holdGaugeUntil: 2,
      }),
    ).toEqual({ action: 'useSkill', skillType: 'active' });
    // Default threshold (3) keeps saving at 2 Gauge.
    expect(decideComputerRollAction(state, 0, false, { strategy: 'save' })).toEqual({
      action: 'roll',
    });
  });

  it('picks the highest-value up-to-two token targets for Doombots', () => {
    const state = createMatch(['doom', 'scarlet'], 'ai-doombots', [
      { name: 'COM 1', participantType: 'computer' },
      { name: 'Player 1', participantType: 'human' },
    ]);
    state.players[0]!.gauge = 1;
    setProgress(state, 2, 0, 5);
    setProgress(state, 2, 1, 30);
    setProgress(state, 2, 2, 15);
    const begin = reduce(
      state,
      { type: 'BEGIN_SKILL', skillType: 'active' },
      fixedRoll(6, 1),
    );
    expect(begin.ok).toBe(true);
    if (!begin.ok) return;
    expect(chooseComputerSkillTargets(begin.state)).toEqual({
      targetTokenIds: ['s2-t1', 's2-t2'],
      targetSeats: [],
    });
  });

  it('targets the next opponent player for enemy-player skills', () => {
    const state = createMatch(['doom', 'scarlet', 'thor'], 'ai-player-target', [
      { name: 'COM 1', participantType: 'computer' },
      { name: 'Player 1', participantType: 'human' },
      { name: 'Player 2', participantType: 'human' },
    ]);
    state.players[0]!.gauge = 3;
    setProgress(state, 1, 0, 30);
    setProgress(state, 2, 0, 5);
    const begin = reduce(
      state,
      { type: 'BEGIN_SKILL', skillType: 'ultimate' },
      fixedRoll(6, 1),
    );
    expect(begin.ok).toBe(true);
    if (!begin.ok) return;
    expect(chooseComputerSkillTargets(begin.state)).toEqual({
      targetTokenIds: [],
      targetSeats: [1],
    });
  });

  it('picks up to the D4 limit of highest-progress enemy tokens for Thor Ultimate', () => {
    const state = createMatch(['thor', 'doom'], 'ai-thor-ult', [
      { name: 'COM 1', participantType: 'computer' },
      { name: 'Player 1', participantType: 'human' },
    ]);
    state.players[0]!.gauge = 3;
    setProgress(state, 2, 0, 10);
    setProgress(state, 2, 1, 40);
    setProgress(state, 2, 2, 20);
    // t3 stays in base (still eligible for Thor Ultimate)
    const begin = reduce(
      state,
      { type: 'BEGIN_SKILL', skillType: 'ultimate' },
      fixedRoll(4, 2),
    );
    expect(begin.ok).toBe(true);
    if (!begin.ok) return;
    expect(begin.state.pendingSkill).toMatchObject({ rollLimit: 2, maxTargets: 2 });
    expect(chooseComputerSkillTargets(begin.state)).toEqual({
      targetTokenIds: ['s2-t1', 's2-t2'],
      targetSeats: [],
    });
  });

  it('chooses the highest-progress own token for Flight of Mjolnir', () => {
    const state = createMatch(['thor', 'doom'], 'ai-flight', [
      { name: 'COM 1', participantType: 'computer' },
      { name: 'Player 1', participantType: 'human' },
    ]);
    state.players[0]!.gauge = 1;
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 30);
    const begin = reduce(
      state,
      { type: 'BEGIN_SKILL', skillType: 'active' },
      fixedRoll(6, 1),
    );
    expect(begin.ok).toBe(true);
    if (!begin.ok) return;
    expect(chooseComputerSkillTargets(begin.state)).toEqual({
      targetTokenIds: ['s0-t1'],
      targetSeats: [],
    });
  });
});

describe('computer move selection', () => {
  it('prefers an exact finish over other moves', () => {
    const state = createMatch(['scarlet', 'doom'], 'ai-finish');
    setProgress(state, 0, 0, 53);
    setProgress(state, 0, 1, 10);
    state.phase = 'move';
    state.dice = 3;
    state.diceType = 'd6';
    expect(chooseComputerMove(state, 0)?.tokenId).toBe('s0-t0');
  });

  it('prefers capturing an enemy over a longer plain move', () => {
    const state = createMatch(['scarlet', 'doom'], 'ai-capture');
    setProgress(state, 0, 0, 10);
    setProgress(state, 0, 1, 2); // landing on progress 6 captures ring 6
    setProgress(state, 2, 0, 32); // ring 6
    state.phase = 'move';
    state.dice = 4;
    state.diceType = 'd6';
    const move = chooseComputerMove(state, 0);
    expect(move?.tokenId).toBe('s0-t1');
    expect(move?.toProgress).toBe(6);
  });

  it('returns null when there is no dice or no legal move', () => {
    const state = createMatch(['scarlet', 'doom'], 'ai-no-move');
    expect(chooseComputerMove(state, 0)).toBeNull();
    state.phase = 'move';
    state.dice = 2;
    expect(chooseComputerMove(state, 0)).toBeNull();
  });
});
