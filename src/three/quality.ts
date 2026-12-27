import { useMemo } from 'react';
import {
  QUALITY_PROFILES,
  type QualityProfile,
  type QualitySetting,
} from '../config/constants';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useSettingsStore } from '../stores/settingsStore';

function detectAutoTier(): 'high' | 'low' {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'low';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const cores = nav.hardwareConcurrency ?? 8;
  const memory = nav.deviceMemory ?? 8;
  if (memory <= 4 || cores <= 4) return 'low';
  if (coarse && cores <= 6) return 'low';
  return 'high';
}

export function resolveQualityProfile(setting: QualitySetting): QualityProfile {
  const tier = setting === 'auto' ? detectAutoTier() : setting;
  return QUALITY_PROFILES[tier];
}

export function useQualityProfile(): QualityProfile {
  const setting = useSettingsStore((state) => state.quality);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  return useMemo(() => {
    const base = resolveQualityProfile(setting);
    if (!reducedMotion) return base;
    return {
      ...base,
      particleScale: base.particleScale * 0.65,
      ambientParticles: Math.round(base.ambientParticles * 0.6),
    };
  }, [setting, reducedMotion]);
}
