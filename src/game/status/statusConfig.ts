export type StatusEffectType =
  | 'skipNextTurn'
  | 'd4NextRoll'
  | 'hiddenDiceResult'
  | 'luckHex'
  | 'twistingHex'
  | 'stunned'
  | 'mjolnirFlight'
  | 'sharedTileProtection'
  | 'stompShield'
  | 'chained'
  | 'disarmed';

export const ALL_STATUS_EFFECT_TYPES: StatusEffectType[] = [
  'skipNextTurn',
  'd4NextRoll',
  'hiddenDiceResult',
  'luckHex',
  'twistingHex',
  'stunned',
  'mjolnirFlight',
  'sharedTileProtection',
  'stompShield',
  'chained',
  'disarmed',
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
    description:
      'The affected player uses a D4 instead of a D6 for their next eligible roll.',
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
    description:
      'The hexed token rolls an additional D6 when it moves and uses the smaller value.',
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
  stunned: {
    type: 'stunned',
    name: 'Stunned',
    description:
      'The stunned token cannot move. When its owner attempts to move it, the roll is consumed, STUN is removed, and the token stays in place.',
    target: 'token',
    triggerEvent: 'MOVE_TOKEN',
    duration: 'Until the token attempts to move',
    consumptionCondition:
      'Consumed when the owner attempts to move the token during the move phase.',
    expirationCondition:
      'Removed when the move attempt consumes the roll, or if the token is captured.',
    color: '#7dd3fc',
  },
  mjolnirFlight: {
    type: 'mjolnirFlight',
    name: 'Flight of Mjolnir',
    description:
      'The boosted token adds its manually rolled D3 result to its next movement.',
    target: 'token',
    triggerEvent: 'ROLL_PENDING_DICE',
    duration: 'Until the token moves',
    consumptionCondition: 'Consumed after the token completes a move.',
    expirationCondition: 'Removed if the token is captured or reaches home.',
    color: '#5fe0ff',
  },
  sharedTileProtection: {
    type: 'sharedTileProtection',
    name: 'Temporary Shared Tile Protection',
    description:
      'A defending token and the enemy token that failed to stomp it safely share the tile.',
    target: 'tokenPair',
    triggerEvent: 'TOKEN_MOVED',
    duration: 'While both tokens remain on the tile',
    consumptionCondition: 'Expires when either protected token moves.',
    expirationCondition: 'Removed when either token leaves the tile or returns home.',
    color: '#ffe08a',
  },
  stompShield: {
    type: 'stompShield',
    name: 'Stomp Shield',
    description: 'The shielded token cannot be stomped until it moves.',
    target: 'token',
    triggerEvent: 'TOKEN_MOVED',
    duration: 'Until the token moves',
    consumptionCondition: 'Consumed after the shielded token completes a move.',
    expirationCondition: 'Removed if the token moves or reaches home.',
    color: '#c9b8ff',
  },
  chained: {
    type: 'chained',
    name: 'Ghostly Chains',
    description: 'The chained token moves 2 squares less on its next move (minimum 1).',
    target: 'token',
    triggerEvent: 'MOVE_TOKEN',
    duration: '1 move',
    consumptionCondition: 'Consumed after the chained token completes a move.',
    expirationCondition: 'Removed if the token is captured or reaches home.',
    color: '#ff8a3c',
  },
  disarmed: {
    type: 'disarmed',
    name: 'Gale Force',
    description: 'The disarmed token cannot capture on its next move.',
    target: 'token',
    triggerEvent: 'MOVE_TOKEN',
    duration: '1 move',
    consumptionCondition: 'Consumed after the disarmed token completes a move.',
    expirationCondition: 'Removed if the token is captured or reaches home.',
    color: '#b9e0ff',
  },
};

export function getStatusEffectDefinition(
  type: StatusEffectType,
): StatusEffectDefinition {
  return STATUS_EFFECT_CONFIG[type];
}
