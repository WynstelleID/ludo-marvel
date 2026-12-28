import { useMediaQuery } from './useMediaQuery';

export type HudLayout = 'desktop' | 'landscape' | 'portrait';

/**
 * Picks the in-game HUD arrangement from the viewport:
 * - desktop: wide AND tall viewports (>= 1024px wide, >= 680px tall) keep the
 *   original three-panel HUD; shorter windows would otherwise bury the board
 * - landscape: short landscape screens (phones, small tablets, shallow windows)
 *   get a compact top bar and a single bottom action bar so the board stays visible
 * - portrait: phones get the bottom dock with utility buttons above it
 */
export function useHudLayout(): HudLayout {
  const isWide = useMediaQuery('(min-width: 1024px)');
  const isTall = useMediaQuery('(min-height: 680px)');
  const isLandscape = useMediaQuery('(orientation: landscape)');
  if (isWide && isTall) return 'desktop';
  return isLandscape ? 'landscape' : 'portrait';
}
