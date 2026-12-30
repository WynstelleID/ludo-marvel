import { TIMINGS } from '../../config/constants';
import type { CutscenePhase } from '../../stores/gameStore';
import { clamp01 } from './cutsceneMath';

/**
 * Minimal shape needed to time a cutscene. Mirrors `CutsceneState` without
 * pulling the store into pure callers and tests.
 */
export interface CutsceneClock {
  phase: CutscenePhase;
  startedAt: number;
  phaseStartedAt: number;
  /** Planned impact length in milliseconds (sum of the timeline steps). */
  impactMs?: number;
}

export const DEFAULT_CUTSCENE_IMPACT_MS = 1200;

export interface CutsceneTiming {
  phase: CutscenePhase;
  castMs: number;
  /** Milliseconds since the cutscene started. */
  elapsed: number;
  /** Cast time clamped to the cast window. */
  castElapsed: number;
  /** Cast progression in [0, 1]; 1 once the cast step finishes. */
  cast: number;
  /**
   * Milliseconds since the impact phase started. Frozen at the impact
   * duration once restore begins, because the restore step has no knowledge of
   * the previous step's length.
   */
  impactElapsed: number;
  /** Impact progression in [0, 1]; 1 during/after restore. */
  impact: number;
  /** Restore progression in [0, 1]; 0 outside the restore phase. */
  restore: number;
  /** Generic charge curve used by effects: 0 early cast, 1 at impact, 0 restore. */
  attack: number;
  /** Motion scale (reduced motion shrinks to 0.35). */
  motion: number;
}

export function computeCutsceneTiming(
  now: number,
  cutscene: CutsceneClock,
  castMs: number,
  reducedMotion: boolean,
): CutsceneTiming {
  const safeCastMs = Math.max(1, castMs);
  const impactMs = Math.max(1, cutscene.impactMs ?? DEFAULT_CUTSCENE_IMPACT_MS);
  const elapsed = Math.max(0, now - cutscene.startedAt);
  const castElapsed =
    cutscene.phase === 'cast' ? Math.min(elapsed, safeCastMs) : safeCastMs;
  const cast = clamp01(castElapsed / safeCastMs);

  let impactElapsed = 0;
  if (cutscene.phase === 'impact') {
    impactElapsed = Math.max(0, now - cutscene.phaseStartedAt);
  } else if (cutscene.phase === 'restore') {
    // The restore step begins right after the impact steps: the gap between
    // impact start and restore start is the impact duration.
    impactElapsed = Math.max(
      0,
      cutscene.phaseStartedAt - cutscene.startedAt - safeCastMs,
    );
  }
  const impact =
    cutscene.phase === 'cast'
      ? 0
      : cutscene.phase === 'restore'
        ? 1
        : clamp01(impactElapsed / impactMs);

  const restore =
    cutscene.phase === 'restore'
      ? clamp01((now - cutscene.phaseStartedAt) / TIMINGS.ultimateEnd)
      : 0;

  const attack =
    cutscene.phase === 'restore'
      ? 0
      : cutscene.phase === 'impact'
        ? 1
        : clamp01((cast - 0.5) / 0.3);

  return {
    phase: cutscene.phase,
    castMs: safeCastMs,
    elapsed,
    castElapsed,
    cast,
    impactElapsed,
    impact,
    restore,
    attack,
    motion: reducedMotion ? 0.35 : 1,
  };
}
