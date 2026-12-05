/**
 * The terrain's height function (pure, W01): heights from the generated heightmaps (tools/terrain/build_terrain.py),
 * bilinear between grid points. The near map (0.5 m grid over the walkable town) wins wherever it covers; the far map
 * (8 m grid out to +-640 m: valley, ridges, mountains) covers the rest.
 */
import type { DecodedPng } from './png16';

export interface GridMeta { x0: number; z0: number; size: number; n: number; min: number; max: number }
export interface Grid extends GridMeta { step: number; data: Float32Array }

/** A grid of heights in metres from a decoded 16-bit PNG and its range. */
export function gridFromPng(meta: GridMeta, png: DecodedPng): Grid {
  if (png.width !== meta.n || png.height !== meta.n) throw new Error(`heightmap is ${png.width}x${png.height}, expected ${meta.n}`);
  const data = new Float32Array(meta.n * meta.n), k = (meta.max - meta.min) / 65535;
  for (let i = 0; i < data.length; i++) data[i] = meta.min + png.data[i] * k;
  return { ...meta, step: meta.size / (meta.n - 1), data };
}

/** Height at (x, z) on a grid (bilinear), or NaN outside it. */
export function sampleGrid(g: Grid, x: number, z: number): number {
  const fi = (x - g.x0) / g.step, fj = (z - g.z0) / g.step;
  if (fi < 0 || fj < 0 || fi > g.n - 1 || fj > g.n - 1) return NaN;
  const i = Math.min(g.n - 2, Math.floor(fi)), j = Math.min(g.n - 2, Math.floor(fj));
  const tx = fi - i, tz = fj - j, d = g.data, n = g.n, o = j * n + i;
  const a = d[o], b = d[o + 1], c = d[o + n], e = d[o + n + 1];
  return (a + (b - a) * tx) * (1 - tz) + (c + (e - c) * tx) * tz;
}

export interface Heightfield { near: Grid; far: Grid | null }

/** The ground height at (x, z): near map, else far map, else 0. */
export function heightAt(t: Heightfield, x: number, z: number): number {
  const h = sampleGrid(t.near, x, z);
  if (!Number.isNaN(h)) return h;
  const f = t.far ? sampleGrid(t.far, x, z) : NaN;
  return Number.isNaN(f) ? 0 : f;
}

/** Unit surface normal at (x, z) (central differences over `e` metres). */
export function normalAt(t: Heightfield, x: number, z: number, e = 0.5): [number, number, number] {
  const dx = (heightAt(t, x + e, z) - heightAt(t, x - e, z)) / (2 * e);
  const dz = (heightAt(t, x, z + e) - heightAt(t, x, z - e)) / (2 * e);
  const l = Math.hypot(dx, 1, dz);
  return [-dx / l, 1 / l, -dz / l];
}

/** Steepest rise (rise over run) around (x, z) within radius r: what a walker of that size meets. */
export function slopeAt(t: Heightfield, x: number, z: number, r = 0.3): number {
  const c = heightAt(t, x, z);
  let worst = 0;
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    worst = Math.max(worst, Math.abs(heightAt(t, x + Math.cos(a) * r, z + Math.sin(a) * r) - c) / r);
  }
  return worst;
}
