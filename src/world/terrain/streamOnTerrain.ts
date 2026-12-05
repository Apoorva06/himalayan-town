/**
 * The shared stream on the terrain (W01 hook for the V04 stream, pure): the stream's heights are metres relative to the
 * town's ground (flat until W01). The terrain generator gives each stream point a base height (`stream.base` in the
 * terrain metadata: the bank level there, never rising downstream, the café's reach at the café's floor) and carves the
 * trench; this adds the base to every height the stream config carries, so the stream's water, banks, bridge, ledge and
 * the café's deck ride on the terrain without changing the stream code.
 */
import type { StreamConfig } from '../config/stream';

export function streamOnTerrain(cfg: StreamConfig, base: number[]): StreamConfig {
  const c = structuredClone(cfg) as StreamConfig & Record<string, unknown>;
  const near = (x: number, z: number) => {
    let best = Infinity, b = 0;
    c.points.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (base[i] && d < best) { best = d; b = base[i]; } });
    return b;
  };
  const atU = (u: number) => { const i = Math.floor(u), t = u - i; return (base[i] ?? 0) + ((base[i + 1] ?? base[i] ?? 0) - (base[i] ?? 0)) * t; };
  c.points.forEach((p, i) => {
    const b = base[i] ?? 0;
    p.level += b; p.ground += b;
    if (p.groundForest !== undefined) p.groundForest += b;
  });
  if (c.cafeBank) c.cafeBank.topLevel += near(c.cafeBank.x, (c.cafeBank.z0 + c.cafeBank.z1) / 2);
  if (c.bridge) c.bridge.deck += near((c.bridge.x0 + c.bridge.x1) / 2, c.bridge.z);
  for (const w of c.retainingWalls ?? []) w.top += atU((w.from + w.to) / 2);
  const any = c as unknown as { cafe?: { deck?: { x0: number; x1: number; z0: number; z1: number; level: number } }; reflection_spot?: { x: number; z: number; y: number };
    ritual_space?: { ledge?: { x: number; z: number; y: number } } };
  if (any.cafe?.deck) { const d = any.cafe.deck; d.level += near((d.x0 + d.x1) / 2, (d.z0 + d.z1) / 2); }
  if (any.reflection_spot) any.reflection_spot.y += near(any.reflection_spot.x, any.reflection_spot.z);
  if (any.ritual_space?.ledge) any.ritual_space.ledge.y += near(any.ritual_space.ledge.x, any.ritual_space.ledge.z);
  // one set of steps up to the stars: the terrain's own (the stream's slabs follow the stream's ground, which the
  // terrain buries there); the stream's step points become the terrain's tread positions in the generator report
  if (c.steps) c.steps = { ...c.steps, points: [] };
  return c;
}
