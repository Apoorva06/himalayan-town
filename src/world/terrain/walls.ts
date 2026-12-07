/**
 * Dry-stone wall layout (pure, W01): the stones of a retaining wall from the terrain generator's wall polyline.
 * Hand-laid, not geometric: courses of uneven stones, the top ragged (some top stones missing, some proud), the wall
 * dying into the slope at both ends (its top falls to the ground over the last metre or two), moss low down, and
 * snow lying in lumps on the top stones rather than as a continuous cap.
 */
export type WallPoint = number[]; // x, z, bottom, top, face nx, face nz
export interface Stone { x: number; y: number; z: number; rot: number; len: number; h: number; depth: number; moss: number; top: boolean }

/** Random but repeatable (the same walls every visit). */
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/** How far along the wall the ends taper (metres). */
export const END_TAPER = 1.6;

/** The stones of one wall, course by course (pure). */
export function wallStones(points: WallPoint[], seed: number): Stone[] {
  const r = rng(seed), out: Stone[] = [];
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const L = cum[cum.length - 1];
  const at = (s: number) => {
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] < s) i++;
    const t = (s - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i]), a = points[i], b = points[i + 1];
    return a.map((v, k) => v + (b[k] - v) * t);
  };
  // the top of the wall at s: the ground behind it, falling to its foot at the two ends (it dies into the slope)
  const topAt = (p: number[], s: number) => {
    const e = Math.min(1, Math.min(s, L - s) / Math.min(END_TAPER, L / 2));
    const t = e * e * (3 - 2 * e);
    return p[2] + 0.25 + (p[3] - p[2] - 0.25) * t;
  };
  const lowest = Math.min(...points.map((p) => p[2])), highest = Math.max(...points.map((p) => p[3]));
  for (let y = lowest, course = 0; y < highest; course++) {
    const h = 0.16 + r() * 0.15;
    let s = course % 2 ? -0.25 * r() : 0;
    while (s < L) {
      const len = 0.28 + r() * 0.42;
      const c = Math.min(L, Math.max(0, s + len / 2));
      const p = at(c), top = topAt(p, c);
      const roll = r();
      if (y + h * 0.4 >= p[2] && y < top) {
        const isTop = y + h >= top - 0.02;
        if (!(isTop && roll < 0.22)) { // a missing top stone here and there: a ragged, hand-laid line
          const rot = Math.atan2(p[4], p[5]);
          const inset = (r() - 0.5) * 0.08;
          const proud = isTop && roll > 0.85 ? 0.06 : 0;
          out.push({ x: p[0] - p[4] * (0.2 + inset), y: Math.min(y + h / 2, top - h * 0.35) + proud, z: p[1] - p[5] * (0.2 + inset), rot: rot + (r() - 0.5) * 0.14,
            len: len * 1.04, h: h * (1.0 + r() * 0.15), depth: 0.38 + r() * 0.1, moss: Math.max(0, 1 - (y - p[2]) / 0.9) * r(), top: isTop });
        }
      }
      s += len;
    }
    y += h;
  }
  return out;
}

/** Snow lumps on the top stones (pure): not every stone, uneven sizes, a little behind the face. */
export function snowLumps(stones: Stone[], seed: number): { x: number; y: number; z: number; rot: number; sx: number; sy: number; sz: number }[] {
  const r = rng(seed);
  return stones.filter((s) => s.top && r() > 0.25).map((s) => {
    const k = 0.75 + r() * 0.45;
    return { x: s.x - Math.sin(s.rot) * 0.04, y: s.y + s.h * 0.45, z: s.z - Math.cos(s.rot) * 0.04, rot: s.rot + (r() - 0.5) * 0.4, sx: s.len * k, sy: 0.07 + r() * 0.06, sz: s.depth * (0.8 + r() * 0.3) };
  });
}

/** The wall's top at each of its points, falling to the foot over the last END_TAPER metres at both ends (pure). */
export function taperedTops(points: WallPoint[]): number[] {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const L = cum[cum.length - 1];
  return points.map((p, i) => {
    const e = Math.min(1, Math.min(cum[i], L - cum[i]) / Math.min(END_TAPER, L / 2));
    return p[2] + 0.25 + (p[3] - p[2] - 0.25) * e * e * (3 - 2 * e);
  });
}
