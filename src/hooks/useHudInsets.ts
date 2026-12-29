import { useEffect, useState } from 'react';

export interface HudBlocker {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface HudInsets {
  /** Full-width top bar bottom edge (px from viewport top). */
  top: number;
  /** Bottom action bar height (px from viewport bottom). */
  bottom: number;
  /** Actual screen rectangles occupied by HUD panels (for occlusion-aware framing). */
  blockers: HudBlocker[];
}

const ZERO_INSETS: HudInsets = { top: 0, bottom: 0, blockers: [] };

function sameInsets(a: HudInsets, b: HudInsets): boolean {
  if (a.top !== b.top || a.bottom !== b.bottom) return false;
  if (a.blockers.length !== b.blockers.length) return false;
  for (let i = 0; i < a.blockers.length; i += 1) {
    const p = a.blockers[i]!;
    const q = b.blockers[i]!;
    if (
      p.left !== q.left ||
      p.top !== q.top ||
      p.right !== q.right ||
      p.bottom !== q.bottom
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Measures the space taken by the HUD (top bar, bottom action bar and its
 * individual panels) so the cameras can fit the board into unobstructed space.
 */
export function useHudInsets(active: boolean): HudInsets {
  const [insets, setInsets] = useState<HudInsets>(ZERO_INSETS);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    let frame = 0;

    const measure = () => {
      frame = 0;
      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;

      const topEl = document.querySelector<HTMLElement>('[data-hud-top]');
      const bottomEl = document.querySelector<HTMLElement>('[data-hud-bottom]');

      const topRect = topEl?.getBoundingClientRect();
      const bottomRect = bottomEl?.getBoundingClientRect();

      const top = topRect ? Math.round(Math.max(0, topRect.bottom)) : 0;
      // Bottom inset: use the highest overlapping panel in the bottom bar.
      let bottom = 0;
      if (bottomRect && bottomRect.height > 0) {
        bottom = Math.round(Math.max(0, vh - bottomRect.top));
      }

      // Individual blockers: top bar (full width) plus each bottom panel.
      const blockers: HudBlocker[] = [];
      if (topRect && topRect.height > 0) {
        blockers.push({
          left: 0,
          top: 0,
          right: vw,
          bottom: Math.round(topRect.bottom),
        });
      }
      if (bottomEl) {
        const panels = bottomEl.querySelectorAll<HTMLElement>('.glass-panel');
        if (panels.length > 0) {
          panels.forEach((panel) => {
            const r = panel.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0) return;
            blockers.push({
              left: Math.round(r.left),
              top: Math.round(r.top),
              right: Math.round(r.right),
              bottom: Math.round(r.bottom),
            });
          });
        } else if (bottomRect && bottomRect.height > 0) {
          blockers.push({
            left: Math.round(bottomRect.left),
            top: Math.round(bottomRect.top),
            right: Math.round(bottomRect.right),
            bottom: vh,
          });
        }
      }

      setInsets((prev) => {
        const next: HudInsets = { top, bottom, blockers };
        return sameInsets(prev, next) ? prev : next;
      });
      observeBars();
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(measure);
    };

    const resizeObserver = new ResizeObserver(schedule);
    // Track which elements are currently observed so a mutation storm (HUD text
    // updates every action) does not disconnect/re-observe the bars needlessly.
    let observedSignature = '';
    const observeBars = () => {
      const root = document.querySelector<HTMLElement>('[aria-label="Game HUD"]');
      const topEl = document.querySelector<HTMLElement>('[data-hud-top]');
      const bottomEl = document.querySelector<HTMLElement>('[data-hud-bottom]');
      const signature = `${topEl ? 1 : 0}:${bottomEl ? 1 : 0}:${root ? 1 : 0}`;
      if (signature === observedSignature) return;
      observedSignature = signature;
      resizeObserver.disconnect();
      if (root) resizeObserver.observe(root);
      if (topEl) resizeObserver.observe(topEl);
      if (bottomEl) resizeObserver.observe(bottomEl);
    };

    // The HUD mounts/remounts with the game screen, so watch for it. All the
    // DOM queries live inside the rAF-throttled measure(), so a burst of
    // mutations (notifications, toasts) costs at most one layout read per
    // frame instead of one per mutation.
    const mutationObserver = new MutationObserver(schedule);
    mutationObserver.observe(document.body, { childList: true, subtree: true });

    const onResize = () => {
      schedule();
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    observeBars();
    schedule();
    // Measure once more after the first paint settles.
    const settle = window.setTimeout(schedule, 120);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [active]);

  return insets;
}
