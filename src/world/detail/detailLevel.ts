import type { Box } from '../../physics/collision';

/**
 * The detail level of one venue, frame by frame (pure; used by VenueDetail.tsx, tested in tests/unit/venue-detail.test.ts).
 *
 * - `full`: the detail wanted now. It turns off beyond `hideBeyond` and back on within `showWithin` (a dead band between
 *   the two, so standing near the edge never makes it switch back and forth). Inside the venue it is always on.
 * - `cover`: how opaque the window cards are (0..1).
 * - `interior`: whether the detailed interior is drawn.
 *
 * Going far: the cards fade in over the (still drawn) interior, and the interior is hidden only once they are fully opaque,
 * so it disappears behind them unseen. Coming near: the interior is drawn again at once (behind the opaque cards), then the
 * cards fade out. Inside: the cards drop at once (they face outwards and are not seen from inside anyway).
 */
export interface DetailState { full: boolean; cover: number; interior: boolean }
export interface DetailRule { showWithin: number; hideBeyond: number; fade: number }

/** Starting state: full detail, so every interior is drawn in the first frames (its shaders are prepared at load). */
export const START: DetailState = { full: true, cover: 0, interior: true };

/** Horizontal distance from (x, z) to the nearest point of a box (0 inside it). */
export function distanceToBox(x: number, z: number, b: Box): number {
  const dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ);
  return Math.hypot(dx, dz);
}

export function stepDetail(s: DetailState, distance: number, inside: boolean, rule: DetailRule, dt: number): DetailState {
  const full = inside || (s.full ? distance <= rule.hideBeyond : distance < rule.showWithin);
  if (inside) return { full: true, cover: 0, interior: true };
  const rate = dt / Math.max(rule.fade, 1e-3);
  if (full) return { full, cover: Math.max(0, s.cover - rate), interior: true };
  const cover = Math.min(1, s.cover + rate);
  return { full, cover, interior: cover < 1 };
}
