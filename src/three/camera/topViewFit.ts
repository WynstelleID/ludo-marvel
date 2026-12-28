import type { HudBlocker } from '../../hooks/useHudInsets';
import { getTopFrameBounds, type TraySide } from '../dice/trayLayout';

export interface TopViewFit {
  targetX: number;
  targetZ: number;
  distance: number;
  fov: number;
}

interface FreeRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

const TOP_VIEW_FOV = 38;
const TOP_VIEW_MARGIN_PX = 12;

/**
 * Finds the HUD-free rectangle that lets the top-down board + tray be drawn as
 * large as possible. Candidate edges come from the blocker rects and the
 * viewport, so every maximal free rectangle is considered.
 */
export function findBestFreeRect(
  width: number,
  height: number,
  blockers: HudBlocker[],
  worldWidth: number,
  worldHeight: number,
): FreeRect {
  const xs = new Set<number>([0, width]);
  const ys = new Set<number>([0, height]);
  for (const b of blockers) {
    if (b.right <= 0 || b.left >= width || b.bottom <= 0 || b.top >= height) continue;
    xs.add(Math.min(width, Math.max(0, b.left)));
    xs.add(Math.min(width, Math.max(0, b.right)));
    ys.add(Math.min(height, Math.max(0, b.top)));
    ys.add(Math.min(height, Math.max(0, b.bottom)));
  }
  const xArr = [...xs].sort((a, b) => a - b);
  const yArr = [...ys].sort((a, b) => a - b);

  let best: FreeRect = { left: 0, top: 0, right: width, bottom: height, width, height };
  let bestScale = -1;

  for (let i1 = 0; i1 < xArr.length - 1; i1 += 1) {
    for (let i2 = i1 + 1; i2 < xArr.length; i2 += 1) {
      const left = xArr[i1]!;
      const right = xArr[i2]!;
      const w = right - left;
      if (w <= 0) continue;
      for (let j1 = 0; j1 < yArr.length - 1; j1 += 1) {
        for (let j2 = j1 + 1; j2 < yArr.length; j2 += 1) {
          const top = yArr[j1]!;
          const bottom = yArr[j2]!;
          const h = bottom - top;
          if (h <= 0) continue;
          const scale = Math.min(w / worldWidth, h / worldHeight);
          if (scale <= bestScale) continue;
          let blocked = false;
          for (const b of blockers) {
            if (left < b.right && right > b.left && top < b.bottom && bottom > b.top) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;
          bestScale = scale;
          best = { left, top, right, bottom, width: w, height: h };
        }
      }
    }
  }
  return best;
}

/**
 * Fits the top-down board + tray into the largest HUD-free area for the desktop
 * layout, centring the board inside it with a straight-down camera. On desktop
 * the bottom HUD panels only occupy the corners, so ignoring them would waste
 * most of the screen height.
 */
export function fitDesktopTopView(
  width: number,
  height: number,
  blockers: HudBlocker[],
  side: TraySide,
): TopViewFit {
  const bounds = getTopFrameBounds(side);
  const worldW = Math.max(bounds.xMax - bounds.xMin, 1);
  const worldH = Math.max(bounds.zMax - bounds.zMin, 1);
  const worldCX = (bounds.xMin + bounds.xMax) / 2;
  const worldCZ = (bounds.zMin + bounds.zMax) / 2;
  const fov = TOP_VIEW_FOV;
  const tanHalf = Math.tan(((fov * Math.PI) / 180) / 2);

  const free = findBestFreeRect(width, height, blockers, worldW, worldH);
  const freeW = Math.max(free.width - TOP_VIEW_MARGIN_PX * 2, 1);
  const freeH = Math.max(free.height - TOP_VIEW_MARGIN_PX * 2, 1);
  const scale = Math.min(freeW / worldW, freeH / worldH);

  // Pixels per world unit for the top-down view is height / (2 * distance * tanHalf).
  const distance = height / (2 * scale * tanHalf);

  const freeCX = (free.left + free.right) / 2;
  const freeCY = (free.top + free.bottom) / 2;
  // +x maps to screen right and +z maps to screen down, so shift the look
  // target opposite the free-rect centre offset to place the board inside it.
  const targetX = worldCX - (freeCX - width / 2) / scale;
  const targetZ = worldCZ - (freeCY - height / 2) / scale;

  return { targetX, targetZ, distance, fov };
}
