export type StatusEffectType =
  | 'skipNextTurn'
  | 'd4NextRoll'
  | 'hiddenDiceResult'
  | 'luckHex'
  | 'twistingHex'
  | 'disabledOneTurn'
  | 'mjolnirFlight'
  | 'sharedTileProtection';

export const ALL_STATUS_EFFECT_TYPES: StatusEffectType[] = [
  'skipNextTurn',
  'd4NextRoll',
  'hiddenDiceResult',
  'luckHex',
  'twistingHex',
  'disabledOneTurn',
  'mjolnirFlight',
  'sharedTileProtection',
];

export interface StatusEffectDefinition {
  type: StatusEffectType;
  name: string;
  description: string;
  target: 'player' | 'token' | 'tokenPair';
  triggerEvent: string;
  duration: string;
  consumptionCondition: string;
  expirationCondition: string;
  color: string;
}

export const STATUS_EFFECT_CONFIG: Record<StatusEffectType, StatusEffectDefinition> = {
  skipNextTurn: {
    type: 'skipNextTurn',
    name: 'Skip Next Turn',
    description: 'The affected player skips their next upcoming turn.',
    target: 'player',
    triggerEvent: 'TURN_SKIPPED',
    duration: '1 upcoming turn',
    consumptionCondition: 'Consumed when the player turn is reached and skipped.',
    expirationCondition: 'Removed after exactly one skipped turn.',
    color: '#7dd3fc',
  },
  d4NextRoll: {
    type: 'd4NextRoll',
    name: 'D4 Next Roll',
    description: 'The affected player uses a D4 instead of a D6 for their next eligible roll.',
    target: 'player',
    triggerEvent: 'DICE_ROLLED',
    duration: '1 eligible dice roll',
    consumptionCondition: 'Consumed when the next dice roll starts.',
    expirationCondition: 'Removed after that roll.',
    color: '#ff5d7a',
  },
  hiddenDiceResult: {
    type: 'hiddenDiceResult',
    name: 'Hidden Dice Result',
    description: 'The numerical result of the affected player next roll is hidden.',
    target: 'player',
    triggerEvent: 'DICE_ROLLED',
    duration: '1 eligible dice roll',
    consumptionCondition: 'Consumed after the hidden roll is generated.',
    expirationCondition: 'Removed after that roll.',
    color: '#ffd35c',
  },
  luckHex: {
    type: 'luckHex',
    name: 'Luck Hex',
    description: 'The hexed token rolls an additional D6 when it moves and uses the smaller value.',
    target: 'token',
    triggerEvent: 'MOVE_TOKEN',
    duration: 'Until the token moves',
    consumptionCondition: 'Consumed after the hexed token completes a move.',
    expirationCondition: 'Removed if the token is captured or reaches home.',
    color: '#ff6b7a',
  },
  twistingHex: {
    type: 'twistingHex',
    name: 'Twisting Hex',
    description: 'The hexed token moves backward on its next movement.',
    target: 'token',
    triggerEvent: 'MOVE_TOKEN',
    duration: 'Until the token moves',
    consumptionCondition: 'Consumed after the hexed token completes a move.',
    expirationCondition: 'Removed if the token is captured or reaches home.',
    color: '#d946ef',
  },
  disabledOneTurn: {
    type: 'disabledOneTurn',
    name: 'Disabled for One Turn',
    description: 'The selected token cannot move during its owner next eligible turn.',
    target: 'token',
    triggerEvent: 'TURN_ENDED',
    duration: '1 owner turn',
    consumptionCondition: 'Expires when the owner completes their next eligible turn.',
    expirationCondition: 'Removed at the end of that turn.',
    color: '#94a3b8',
  },
  mjolnirFlight: {
    type: 'mjolnirFlight',
    name: 'Flight of Mjolnir',
    description: 'The next movement of this token adds a D3 roll to its dice result.',
    target: 'token',
    triggerEvent: 'DICE_ROLLED',
    duration: 'Until the token moves',
    consumptionCondition: 'Consumed after the token completes a move.',
    expirationCondition: 'Removed if the token is captured or reaches home.',
    color: '#5fe0ff',
  },
  sharedTileProtection: {
    type: 'sharedTileProtection',
    name: 'Temporary Shared Tile Protection',
    description: 'A defending token and the enemy token that failed to stomp it safely share the tile.',
    target: 'tokenPair',
    triggerEvent: 'TOKEN_MOVED',
    duration: 'While both tokens remain on the tile',
    consumptionCondition: 'Expires when either protected token moves.',
    expirationCondition: 'Removed when either token leaves the tile or returns home.',
    color: '#ffe08a',
  },
};

export function getStatusEffectDefinition(type: StatusEffectType): StatusEffectDefinition {
  return STATUS_EFFECT_CONFIG[type];
}
