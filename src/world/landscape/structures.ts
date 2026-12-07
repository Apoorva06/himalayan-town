/**
 * Walkable landscape structures (pure): the explorers' log footbridge and the temple steps (config/landscape/structures.json).
 * Heights along each structure for the shared ground hook, and its walking corridor (inside it the stream's and the
 * terrain's walking rules give way; outside nothing changes).
 */
import data from '../config/landscape/structures.json';
import stream from '../config/streamTown.json';
import { TERRAIN_META } from '../terrain/terrain';

export const STRUCTURES = data;
type Pt = [number, number];
/** Position along a segment: t (0..1), d (distance from the centre line). */
export function along(a: Pt, b: Pt, x: number, z: number): { t: number; d: number; len: number } {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
  const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (len * len);
  const d = Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / len;
  return { t, d, len };
}
/** The stream's own bank level near (x, z) (its point heights plus the terrain's base under them): a bridge spans from there. */
export function streamBankNear(x: number, z: number): number {
  const base = (TERRAIN_META as unknown as { stream?: { base: number[] } }).stream?.base ?? [];
  let best = Infinity, h = 0;
  stream.points.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (base[i] && d < best) { best = d; h = base[i] + p.ground; } });
  return h;
}
/** A stair end's height: the terrain, or the bridge deck it starts from (a stair beside a bridge end meets the deck). */
export function stairEnd(pt: number[], ground: (x: number, z: number) => number): number {
  const g = ground(pt[0], pt[1]);
  const b = STRUCTURES.logBridges.find((b) => [b.from, b.to].some((e) => Math.hypot(e[0] - pt[0], e[1] - pt[1]) < 1.0));
  return b ? Math.max(g, streamBankNear((b.from[0] + b.to[0]) / 2, (b.from[1] + b.to[1]) / 2)) : g;
}
/** The walkable height of the structures at (x, z), or null (ground: the terrain's height function). */
export function structureHeight(x: number, z: number, ground: (x: number, z: number) => number): number | null {
  for (const b of STRUCTURES.logBridges) {
    const p = along(b.from as Pt, b.to as Pt, x, z);
    if (p.t < -0.02 || p.t > 1.02 || p.d > b.width / 2) continue;
    // each end at the higher of the terrain there and the stream's own bank (the trench under it is the stream's)
    const bank = streamBankNear((b.from[0] + b.to[0]) / 2, (b.from[1] + b.to[1]) / 2);
    const a = Math.max(ground(b.from[0], b.from[1]), bank), c = Math.max(ground(b.to[0], b.to[1]), bank);
    const t = Math.min(1, Math.max(0, p.t));
    return a + (c - a) * t + b.deckAbove * Math.sin(Math.PI * t); // a slight camber over the water
  }
  for (const s of STRUCTURES.stairs) {
    const p = along(s.from as Pt, s.to as Pt, x, z);
    if (p.t < -0.001 || p.t > 1.001 || p.d > s.width / 2) continue;
    const a = stairEnd(s.from, ground), c = stairEnd(s.to, ground);
    const n = Math.max(1, Math.ceil(Math.abs(a - c) / s.riser));
    return a + (c - a) * Math.min(1, Math.max(0, Math.floor(p.t * n + 0.5) / n));
  }
  return null;
}
/** Inside a structure's walking corridor (the stream trench and steep banks do not block there). */
export function inStructure(x: number, z: number, margin = 0.1): boolean {
  return [...STRUCTURES.logBridges, ...STRUCTURES.stairs].some((s) => {
    const p = along(s.from as Pt, s.to as Pt, x, z);
    return p.t > -0.08 && p.t < 1.08 && p.d < s.width / 2 + margin;
  });
}
