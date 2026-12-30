export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function pulse01(t: number): number {
  return Math.sin(Math.PI * clamp01(t));
}

/** Normalized progress of `t` within the [start, end] window. */
export function segment01(t: number, start: number, end: number): number {
  if (end <= start) return t >= end ? 1 : 0;
  return clamp01((t - start) / (end - start));
}

export type Point3 = [number, number, number];

/**
 * Samples a polyline at t in [0, 1] by arc length, so segment speeds stay
 * uniform. Returns the interpolated point and the direction of travel.
 */
export function samplePolyline(
  points: readonly Point3[],
  t: number,
): { point: Point3; direction: Point3 } {
  if (points.length === 0) return { point: [0, 0, 0], direction: [0, 0, -1] };
  if (points.length === 1) return { point: points[0]!, direction: [0, 0, -1] };
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    lengths.push(length);
    total += length;
  }
  if (total <= 1e-6) {
    return { point: points[points.length - 1]!, direction: [0, 0, -1] };
  }
  const targetLength = clamp01(t) * total;
  let travelled = 0;
  for (let i = 1; i < points.length; i += 1) {
    const segment = lengths[i - 1]!;
    const a = points[i - 1]!;
    const b = points[i]!;
    if (travelled + segment >= targetLength || i === points.length - 1) {
      const local = segment <= 1e-6 ? 1 : (targetLength - travelled) / segment;
      const clamped = Math.max(0, Math.min(1, local));
      return {
        point: [
          a[0] + (b[0] - a[0]) * clamped,
          a[1] + (b[1] - a[1]) * clamped,
          a[2] + (b[2] - a[2]) * clamped,
        ],
        direction: [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      };
    }
    travelled += segment;
  }
  return { point: points[points.length - 1]!, direction: [0, 0, -1] };
}
