import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/**
 * Dynamic resolution scaling (adaptive DPR).
 *
 * On weaker GPUs the fill-rate cost of the WebGL canvas is the dominant frame
 * cost. Rather than dropping visual features, this lowers the renderer pixel
 * ratio when frame rate drops below ~45 fps and raises it back (up to the
 * quality profile's dpr) once frames are consistently fast again. It never
 * changes gameplay state or visuals beyond resolution, and is disabled when the
 * user prefers reduced motion or when quality is set to 'low' (already low dpr).
 */
interface AdaptiveResolutionProps {
  /** Upper bound DPR (the quality profile's dpr). */
  maxDpr: number;
  enabled: boolean;
}

const MIN_SCALE = 0.68;
const SAMPLE_FRAMES = 90;
const LOW_FPS = 45;
const HIGH_FPS = 57;

export function AdaptiveResolution({ maxDpr, enabled }: AdaptiveResolutionProps) {
  const setDpr = useThree((state) => state.setDpr);
  const dpr = useThree((state) => state.viewport.dpr);

  const framesRef = useRef(0);
  const elapsedRef = useRef(0);
  const scaleRef = useRef(1);
  const cooldownRef = useRef(0);
  const dprRef = useRef(dpr);
  dprRef.current = dpr;
  const maxRef = useRef(maxDpr);
  maxRef.current = maxDpr;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  // Reset to the profile DPR whenever quality changes.
  useEffect(() => {
    scaleRef.current = 1;
    framesRef.current = 0;
    elapsedRef.current = 0;
    cooldownRef.current = 0;
    if (enabled) setDpr(maxDpr);
  }, [enabled, maxDpr, setDpr]);

  useFrame((_, delta) => {
    if (!enabledRef.current) return;
    // Ignore huge gaps (tab switch, breakpoint) so they do not skew the sample.
    const dt = Math.min(delta, 0.25);
    elapsedRef.current += dt;
    framesRef.current += 1;
    cooldownRef.current = Math.max(0, cooldownRef.current - dt);
    if (framesRef.current < SAMPLE_FRAMES) return;

    const avgFps = framesRef.current / Math.max(elapsedRef.current, 0.001);
    framesRef.current = 0;
    elapsedRef.current = 0;
    if (cooldownRef.current > 0) return;

    const target = maxRef.current;
    let nextScale = scaleRef.current;
    if (avgFps < LOW_FPS && scaleRef.current > MIN_SCALE) {
      nextScale = Math.max(MIN_SCALE, scaleRef.current * 0.85);
      cooldownRef.current = 1.5;
    } else if (avgFps > HIGH_FPS && scaleRef.current < 1) {
      nextScale = Math.min(1, scaleRef.current * 1.12);
      cooldownRef.current = 2.5;
    }
    if (nextScale !== scaleRef.current) {
      const prevDpr = dprRef.current;
      scaleRef.current = nextScale;
      const nextDpr = Math.max(0.6, target * nextScale);
      // Avoid a needless resize when the rounded dpr is unchanged.
      if (Math.abs(nextDpr - prevDpr) > 0.05) setDpr(nextDpr);
    }
  });

  return null;
}
