/**
 * Pure placement helpers for the shared book library: rows of books with varied sizes, an occasional lean, small flat
 * stacks and gaps, so no shelf looks repetitive. Frame: a shelf runs along local +x from x0 to x1, books stand on y,
 * spines face +z at z (the shelf front); `ry` turns the whole row (e.g. -PI/2 so the spines face -x).
 */
import { ATLAS, TITLES } from './spines';

export interface BookInstance { x: number; y: number; z: number; ry: number; rz: number; w: number; h: number; d: number; cell: number; tint: number }

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** A random title cell, avoiding the previous few so neighbours differ. */
function pick(rnd: () => number, recent: number[]): number {
  const n = Math.min(TITLES.length, ATLAS.pagesCell);
  for (let k = 0; k < 8; k++) { const c = Math.floor(rnd() * n); if (!recent.includes(c)) return c; }
  return Math.floor(rnd() * n);
}

export interface ShelfOptions { x0: number; x1: number; y: number; z: number; maxH: number; depth: number; ry?: number; seed: number; gaps?: [number, number][] }

/** Books along one shelf, in the shelf frame turned by ry about (0, 0) of the caller's frame. */
export function fillShelf(o: ShelfOptions): BookInstance[] {
  const rnd = seeded(o.seed), out: BookInstance[] = [], recent: number[] = [];
  const ry = o.ry ?? 0, c = Math.cos(ry), s = Math.sin(ry);
  // shelf frame (u along the shelf, spines at z) to the caller's frame: rotate (u, zz) by ry
  const put = (u: number, y: number, zz: number, rz: number, w: number, h: number, d: number) => {
    const cell = pick(rnd, recent); recent.push(cell); if (recent.length > 4) recent.shift();
    out.push({ x: u * c + zz * s, y, z: -u * s + zz * c, ry, rz, w, h, d, cell, tint: 0.85 + rnd() * 0.3 });
  };
  let u = o.x0 + 0.01;
  while (u < o.x1 - 0.03) {
    if (o.gaps?.some(([a, b]) => u > a - 0.01 && u < b)) { u = o.gaps.find(([a, b]) => u > a - 0.01 && u < b)![1] + 0.01; continue; }
    const r = rnd();
    if (r < 0.08 && o.x1 - u > 0.3) {
      // a small flat stack, spines out
      const n = 2 + Math.floor(rnd() * 3), len = 0.18 + rnd() * 0.08;
      let y = o.y;
      for (let k = 0; k < n; k++) {
        const th = 0.025 + rnd() * 0.03, L = len - k * 0.01;
        put(u + L, y + th / 2, o.z - 0.005, Math.PI / 2, th, L, o.depth * (0.75 + rnd() * 0.2));
        y += th;
      }
      u += len + 0.04;
      continue;
    }
    const w = 0.02 + rnd() * 0.045, h = Math.min(o.maxH, 0.15 + rnd() * 0.17), d = Math.min(o.depth, h * (0.6 + rnd() * 0.25));
    if (r < 0.15 && out.length) {
      // leaning on its neighbour
      const lean = 0.12 + rnd() * 0.2;
      put(u + w / 2 + Math.sin(lean) * h * 0.5, o.y, o.z - d / 2 + 0.005 - (o.depth - d) * 0.3, -lean, w, h, d);
      u += w + Math.sin(lean) * h + 0.005;
      continue;
    }
    put(u + w / 2, o.y, o.z - d / 2 - (rnd() < 0.3 ? rnd() * 0.04 : 0), 0, w, h, d);
    u += w + 0.002 + (rnd() < 0.1 ? 0.03 : 0);
  }
  return out;
}

/** A loose stack lying flat (on a desk or the floor), spines towards +z turned by ry. */
export function flatStack(x: number, y: number, z: number, ry: number, n: number, seed: number): BookInstance[] {
  const rnd = seeded(seed), out: BookInstance[] = [];
  let yy = y;
  for (let k = 0; k < n; k++) {
    const th = 0.025 + rnd() * 0.035, L = 0.2 + rnd() * 0.1 - k * 0.01, d = 0.15 + rnd() * 0.06;
    const turn = ry + (rnd() - 0.5) * 0.25;
    out.push({ x: x + Math.cos(turn) * L / 2, y: yy + th / 2, z: z - Math.sin(turn) * L / 2, ry: turn, rz: Math.PI / 2, w: th, h: L, d, cell: Math.floor(rnd() * Math.min(TITLES.length, ATLAS.pagesCell)), tint: 0.85 + rnd() * 0.3 });
    yy += th;
  }
  return out;
}
