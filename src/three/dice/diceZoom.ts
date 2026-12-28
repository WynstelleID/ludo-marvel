/**
 * Zoom envelope for the dice roll animation.
 *
 * Returns 0 at rest and 1 while zoomed in. The value ramps up quickly at the
 * start of the roll, holds while the die spins and hops, then eases back to
 * rest before the roll step ends — so the die returns to its original size and
 * position exactly when the final face is displayed.
 */
export const DICE_ZOOM_SCALE = 1.95;
export const DICE_ZOOM_IN_END = 0.16;
export const DICE_ZOOM_OUT_START = 0.78;
export const DICE_ZOOM_LIFT = 0.55;

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

export function diceZoomEnvelope(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  if (t < DICE_ZOOM_IN_END) {
    return easeInOutSine(t / DICE_ZOOM_IN_END);
  }
  if (t > DICE_ZOOM_OUT_START) {
    return easeInOutSine(1 - (t - DICE_ZOOM_OUT_START) / (1 - DICE_ZOOM_OUT_START));
  }
  return 1;
}
