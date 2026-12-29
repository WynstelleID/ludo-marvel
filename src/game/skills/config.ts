import type { FactionId } from '../../config/factions';
import { TIMINGS } from '../../config/constants';
import type { ActiveSkillType, SkillDefinition, SkillType } from './types';

export const SKILL_CONFIG: Record<FactionId, Record<SkillType, SkillDefinition>> = {
  doom: {
    passive: {
      id: 'doom-there-is-only-doom',
      factionId: 'doom',
      name: 'THERE IS ONLY DOOM!',
      short: 'One token out: D6 + D2',
      description:
        'When Doom has exactly one token outside base to move, roll a D6 and add an extra D2 to the total. The condition is checked at the start of the dice-roll phase.',
      targetingPrompt: '',
      skillType: 'passive',
      gaugeCost: 0,
      allowedPhases: ['roll'],
      targetType: 'none',
      minTargets: 0,
      maxTargets: 0,
      effectDuration: 0,
      statusEffects: [],
      effectId: 'passive',
      animationId: 'doom-passive',
      audioHandler: 'passive',
    },
    active: {
      id: 'doom-doombots',
      factionId: 'doom',
      name: 'DOOMBOTS',
      short: 'Push up to 2 rivals back 1',
      description:
        'Command your Doombots. Choose up to 2 enemy tokens outside base and move each one exactly 1 square backward.',
      targetingPrompt:
        'Choose up to 2 enemy tokens outside base with room to step back 1 square.',
      skillType: 'active',
      gaugeCost: 1,
      allowedPhases: ['roll'],
      targetType: 'upToEnemyTokens',
      minTargets: 1,
      maxTargets: 2,
      effectDuration: 1100,
      statusEffects: [],
      effectId: 'doom-doombots',
      animationId: 'doom-doombots',
      audioHandler: 'skill-doom',
    },
    ultimate: {
      id: 'doom-kneel-before-doom',
      factionId: 'doom',
      name: 'KNEEL BEFORE DOOM!',
      short: 'Make one rival skip a turn',
      description:
        'Show your superiority. Choose one enemy player. They skip their upcoming turn once.',
      targetingPrompt: 'Choose one enemy player to skip their next turn.',
      skillType: 'ultimate',
      gaugeCost: 3,
      allowedPhases: ['roll'],
      targetType: 'enemyPlayer',
      minTargets: 1,
      maxTargets: 1,
      effectDuration: 2800,
      statusEffects: ['skipNextTurn'],
      effectId: 'doom-kneel-before-doom',
      animationId: 'doom-kneel-before-doom',
      audioHandler: 'ultimate-doom',
    },
  },
  scarlet: {
    passive: {
      id: 'scarlet-mind-hex',
      factionId: 'scarlet',
      name: 'MIND HEX',
      short: 'Passed or stomped: next roll D4',
      description:
        'When an enemy token passes or stomps one of your tokens, curse that enemy player. Their next eligible roll uses a D4 instead of a D6.',
      targetingPrompt: '',
      skillType: 'passive',
      gaugeCost: 0,
      allowedPhases: ['roll'],
      targetType: 'none',
      minTargets: 0,
      maxTargets: 0,
      effectDuration: 0,
      statusEffects: ['d4NextRoll'],
      effectId: 'passive',
      animationId: 'scarlet-passive',
      audioHandler: 'passive',
    },
    active: {
      id: 'scarlet-luck-hex',
      factionId: 'scarlet',
      name: 'LUCK HEX',
      short: 'Rival next move: smaller of 2 dice',
      description:
        'Hex one enemy token outside base. The next time that token moves, its owner must manually roll an additional D6 and uses the smaller value as the movement result.',
      targetingPrompt: 'Choose one enemy token outside base to place Luck Hex on.',
      skillType: 'active',
      gaugeCost: 1,
      allowedPhases: ['roll'],
      targetType: 'enemyToken',
      minTargets: 1,
      maxTargets: 1,
      effectDuration: 1050,
      statusEffects: ['luckHex'],
      effectId: 'scarlet-luck-hex',
      animationId: 'scarlet-luck-hex',
      audioHandler: 'skill-scarlet',
    },
    ultimate: {
      id: 'scarlet-twisting-hex',
      factionId: 'scarlet',
      name: 'TWISTING HEX',
      short: 'Rival next move goes backward',
      description:
        'Twist your enemy sight. Choose one enemy token outside base. Its next movement is reversed and goes backward by the valid dice result.',
      targetingPrompt: 'Choose one enemy token outside base to twist its next movement.',
      skillType: 'ultimate',
      gaugeCost: 3,
      allowedPhases: ['roll'],
      targetType: 'enemyToken',
      minTargets: 1,
      maxTargets: 1,
      effectDuration: 2900,
      statusEffects: ['twistingHex'],
      effectId: 'scarlet-twisting-hex',
      animationId: 'scarlet-twisting-hex',
      audioHandler: 'ultimate-scarlet',
    },
  },
  sentry: {
    passive: {
      id: 'sentry-strength-of-suns',
      factionId: 'sentry',
      name: 'STRENGTH OF SUNS',
      short: 'Stomp duel: win D6, push rival back',
      description:
        'When an enemy attempts to stomp your token, both players roll a D6. If your roll is higher, prevent the stomp and push the enemy token back 1 square.',
      targetingPrompt: '',
      skillType: 'passive',
      gaugeCost: 0,
      allowedPhases: ['roll'],
      targetType: 'none',
      minTargets: 0,
      maxTargets: 0,
      effectDuration: 0,
      statusEffects: [],
      effectId: 'passive',
      animationId: 'sentry-passive',
      audioHandler: 'passive',
    },
    active: {
      id: 'sentry-solar-blast',
      factionId: 'sentry',
      name: 'SOLAR BLAST',
      short: 'Rival next roll hidden',
      description:
        'Target one enemy player. The next time they roll a dice, its numerical result is hidden from them. The generated value still applies normally.',
      targetingPrompt: 'Choose one enemy player to blind their next dice result.',
      skillType: 'active',
      gaugeCost: 1,
      allowedPhases: ['roll'],
      targetType: 'enemyPlayer',
      minTargets: 1,
      maxTargets: 1,
      effectDuration: 1050,
      statusEffects: ['hiddenDiceResult'],
      effectId: 'sentry-solar-blast',
      animationId: 'sentry-solar-blast',
      audioHandler: 'skill-sentry',
    },
    ultimate: {
      id: 'sentry-shadow-of-the-void',
      factionId: 'sentry',
      name: 'SHADOW OF THE VOID',
      short: 'Return one rival token to base',
      description:
        'The Sentry transforms into The Void. Choose one enemy token outside base and return it directly to its base. The affected enemy gains the normal stomp Gauge reward; The Sentry gains no Gauge.',
      targetingPrompt: 'Choose one enemy token outside base to consume with the Void.',
      skillType: 'ultimate',
      gaugeCost: 3,
      allowedPhases: ['roll'],
      targetType: 'enemyToken',
      minTargets: 1,
      maxTargets: 1,
      effectDuration: 3600,
      statusEffects: [],
      effectId: 'sentry-shadow-of-the-void',
      animationId: 'sentry-shadow-of-the-void',
      audioHandler: 'ultimate-sentry',
    },
  },
  thor: {
    passive: {
      id: 'thor-might-of-asgardian',
      factionId: 'thor',
      name: 'MIGHT OF ASGARDIAN',
      short: 'Stomp duel: win D6, share tile',
      description:
        'When an enemy attempts to stomp your token, both players roll a D6. If your roll is higher, prevent the stomp and both tokens remain safely on the same tile.',
      targetingPrompt: '',
      skillType: 'passive',
      gaugeCost: 0,
      allowedPhases: ['roll'],
      targetType: 'none',
      minTargets: 0,
      maxTargets: 0,
      effectDuration: 0,
      statusEffects: [],
      effectId: 'passive',
      animationId: 'thor-passive',
      audioHandler: 'passive',
    },
    active: {
      id: 'thor-flight-of-mjolnir',
      factionId: 'thor',
      name: 'FLIGHT OF MJOLNIR',
      short: 'Roll D3, own next move adds it',
      description:
        "Choose one of your tokens outside base, then roll a D3 manually. That result is added to the chosen token's next move.",
      targetingPrompt: 'Choose one of your tokens outside base to empower with Mjolnir.',
      skillType: 'active',
      gaugeCost: 1,
      allowedPhases: ['roll'],
      targetType: 'ownToken',
      minTargets: 1,
      maxTargets: 1,
      effectDuration: 1050,
      statusEffects: ['mjolnirFlight'],
      effectId: 'thor-flight-of-mjolnir',
      animationId: 'thor-flight-of-mjolnir',
      audioHandler: 'skill-thor',
    },
    ultimate: {
      id: 'thor-thou-shalt-not-pass',
      factionId: 'thor',
      name: 'THOU SHALT NOT PASS!',
      short: 'Roll D4, stun up to that many rivals',
      description:
        'Unleash the Thunder God. Roll a D4, then choose up to that many enemy tokens outside base and STUN them. A stunned token cannot move; when its owner attempts to move it, the roll is consumed, STUN is removed, and the token stays in place until its next turn.',
      targetingPrompt:
        'Choose up to your D4 result number of enemy tokens outside base to STUN.',
      skillType: 'ultimate',
      gaugeCost: 3,
      allowedPhases: ['roll'],
      targetType: 'upToEnemyTokens',
      minTargets: 1,
      maxTargets: 4,
      effectDuration: 3000,
      statusEffects: ['stunned'],
      effectId: 'thor-thou-shalt-not-pass',
      animationId: 'thor-thou-shalt-not-pass',
      audioHandler: 'ultimate-thor',
    },
  },
};

export function getSkillDefinition(
  factionId: FactionId,
  skillType: SkillType,
): SkillDefinition {
  return SKILL_CONFIG[factionId]![skillType]!;
}

export function getPassiveDefinition(factionId: FactionId): SkillDefinition {
  return getSkillDefinition(factionId, 'passive');
}

export function getActiveSkillDefinitions(factionId: FactionId): {
  active: SkillDefinition;
  ultimate: SkillDefinition;
} {
  return {
    active: getSkillDefinition(factionId, 'active'),
    ultimate: getSkillDefinition(factionId, 'ultimate'),
  };
}

export function getAllSkillDefinitions(
  factionId: FactionId,
): [SkillDefinition, SkillDefinition, SkillDefinition] {
  return [
    getSkillDefinition(factionId, 'passive'),
    getSkillDefinition(factionId, 'active'),
    getSkillDefinition(factionId, 'ultimate'),
  ];
}

export function getSkillDefinitionByType(
  factionId: FactionId,
  skillType: ActiveSkillType,
): SkillDefinition {
  return getSkillDefinition(factionId, skillType);
}

export function getUltimateDuration(factionId: FactionId): number {
  return SKILL_CONFIG[factionId]!.ultimate!.effectDuration;
}

export const PASSIVE_SKILL_IDS = {
  doom: SKILL_CONFIG.doom!.passive!.id,
  scarlet: SKILL_CONFIG.scarlet!.passive!.id,
  sentry: SKILL_CONFIG.sentry!.passive!.id,
  thor: SKILL_CONFIG.thor!.passive!.id,
} as const;

export { TIMINGS };
