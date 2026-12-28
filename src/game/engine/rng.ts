import type { DieType, Rng } from './types';

export const DIE_SIDES: Record<DieType, number> = {
  d2: 2,
  d3: 3,
  d4: 4,
  d6: 6,
};

export function rollDie(rng: Rng, sides = 6): number {
  const raw = rng(sides);
  const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999) : 0;
  return Math.floor(clamped * sides) + 1;
}

export function cryptoRng(): number {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return (buffer[0] ?? 0) / 0x100000000;
}

export function fixedRng(value: number): Rng {
  return () => (value - 1) / 6;
}

export function sequenceRng(values: number[]): Rng {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 1;
    index += 1;
    return (value - 1) / 6;
  };
}
