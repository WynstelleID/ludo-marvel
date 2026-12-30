export const TIMINGS = {
  dice: 950,
  moveExitBase: 520,
  moveBase: 300,
  movePerStep: 100,
  moveMin: 380,
  moveMax: 950,
  capture: 1300,
  captureReturnDelay: 650,
  captureReturn: 600,
  finish: 1150,
  skill: 1200,
  skillStatus: 620,
  gauge: 520,
  ultimateEnd: 1400,
  passiveDefense: 1450,
  luckHexNotice: 900,
  voidReturn: 1250,
  passiveNotice: 700,
  victory: 2200,
  noticeNoMoves: 700,
  noticeExtraTurn: 480,
  toastDuration: 2800,
  notificationDuration: 3800,
  maxNotifications: 5,
  splashDelay: 350,
} as const;

export type QualitySetting = 'auto' | 'high' | 'low';

/**
 * Computer opponent skill economy.
 * - `save` (default): COM holds its Gauge until it can afford the Ultimate.
 * - `aggressive`: COM spends 1–2 Gauge on its Active skill whenever it can.
 */
export type ComStrategy = 'save' | 'aggressive';

export interface QualityProfile {
  tier: 'high' | 'low';
  dpr: number;
  shadows: boolean;
  shadowMapSize: number;
  particleScale: number;
  ambientParticles: number;
  starDensity: number;
}

export const QUALITY_PROFILES: Record<'high' | 'low', QualityProfile> = {
  high: {
    tier: 'high',
    dpr: 1.75,
    shadows: true,
    shadowMapSize: 1024,
    particleScale: 1,
    ambientParticles: 180,
    starDensity: 1,
  },
  low: {
    tier: 'low',
    dpr: 1.2,
    shadows: false,
    shadowMapSize: 512,
    particleScale: 0.55,
    ambientParticles: 70,
    starDensity: 0.6,
  },
};
