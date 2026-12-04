/**
 * One step of walking with collision (pure, shared by the whole town).
 *
 * The visitor moves by (dx, dz). If that spot is blocked, the step slides along the obstacle: first along the larger axis,
 * then the other; if both are blocked (a rounded corner, a post, a potted plant, a door jamb met at an angle), the step is
 * turned by up to 75 degrees either way, shortened by the cosine of the turn, nearest angle first. Steeper turns (up to 88 degrees)
 * are used only at a corner (4 Dec 2026): a short look-ahead must show that sliding that way gets the visitor round the obstacle,
 * so someone walking almost straight at a door jamb's rounded corner slips slowly round it instead of stopping, while someone
 * walking head-on into a flat wall does not drift sideways along it. Every candidate is checked
 * with the same `blocked` test, so this never lets anyone through a wall or furniture: it only stops the visitor stalling
 * against a corner they could walk round.
 *
 * An axis part shorter than `TINY` of the step (the heading within about 20 degrees of square to an axis) is tried only after
 * the turns (4 Dec 2026). Before, walking back in from the café balcony with a heading 0.8 degrees off due west, the step's
 * 1 mm sideways part was always free, so the visitor crept 1 mm a frame into the door post's corner, stalled, popped round
 * and stalled again: the "earthquake". A turn round the corner now comes first; on a flat wall no turn is free, so the
 * small slide along it is still taken.
 */
const TINY = 0.35;

export function slideMove(x: number, z: number, dx: number, dz: number, blocked: (x: number, z: number) => boolean): [number, number] {
  if (dx === 0 && dz === 0) return [x, z];
  if (!blocked(x + dx, z + dz)) return [x + dx, z + dz];
  const len = Math.hypot(dx, dz);
  const axes: [number, number][] = Math.abs(dx) >= Math.abs(dz) ? [[dx, 0], [0, dz]] : [[0, dz], [dx, 0]];
  let later: [number, number] | null = null;
  for (const [ax, az] of axes) {
    if (ax === 0 && az === 0) continue;
    if (Math.hypot(ax, az) < TINY * len) { later = [ax, az]; continue; }
    if (!blocked(x + ax, z + az)) return [x + ax, z + az];
  }
  const a0 = Math.atan2(dx, dz);
  for (const turn of [0.3, 0.6, 0.9, 1.2, 1.31, 1.4, 1.48, 1.54]) {
    for (const side of [1, -1]) {
      const a = a0 + side * turn, l = len * Math.cos(turn);
      const sx = Math.sin(a) * l, sz = Math.cos(a) * l;
      if (blocked(x + sx, z + sz)) continue;
      if (turn <= 1.31 || roundsCorner(x + sx, z + sz, sx, sz, dx, dz, blocked)) return [x + sx, z + sz];
    }
  }
  if (later && !blocked(x + later[0], z + later[1])) return [x + later[0], z + later[1]];
  return [x, z];
}

/** True if repeating the sideways step (sx, sz) frees the wanted step (dx, dz) within a short distance (about 0.3 m). */
function roundsCorner(x: number, z: number, sx: number, sz: number, dx: number, dz: number, blocked: (x: number, z: number) => boolean) {
  const n = Math.min(60, Math.ceil(0.3 / Math.max(Math.hypot(sx, sz), 1e-4)));
  for (let i = 0; i < n; i++) {
    if (!blocked(x + dx, z + dz)) return true;
    x += sx; z += sz;
    if (blocked(x, z)) return false;
  }
  return false;
}
