/** Dry-stone wall layout (pure, W01): the stones of a retaining wall from the terrain generator's wall polyline. */
export type WallPoint = number[]; // x, z, bottom, top, face nx, face nz
export interface Stone { x: number; y: number; z: number; rot: number; len: number; h: number; depth: number; moss: number }

/** Random but repeatable (the same walls every visit). */
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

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
  const lowest = Math.min(...points.map((p) => p[2])), highest = Math.max(...points.map((p) => p[3]));
  for (let y = lowest, course = 0; y < highest; course++) {
    const h = 0.17 + r() * 0.13;
    let s = course % 2 ? -0.25 : 0;
    while (s < L) {
      const len = 0.32 + r() * 0.34;
      const c = Math.min(L, Math.max(0, s + len / 2));
      const p = at(c);
      if (y + h * 0.4 >= p[2] && y < p[3]) {
        const rot = Math.atan2(p[4], p[5]);
        const inset = (r() - 0.5) * 0.05;
        out.push({ x: p[0] - p[4] * (0.2 + inset), y: Math.min(y + h / 2, p[3] - h * 0.35), z: p[1] - p[5] * (0.2 + inset), rot: rot + (r() - 0.5) * 0.08, len: len * 1.04, h: h * 1.08, depth: 0.42, moss: Math.max(0, 1 - (y - p[2]) / 0.9) * r() });
      }
      s += len;
    }
    y += h;
  }
  return out;
}
