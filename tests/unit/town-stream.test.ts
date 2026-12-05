/**
 * The shared stream laid along layout revision 2 (config/streamTown.json): nothing in rev 2 stands in its trench, no path
 * crosses it (the café's own path crosses on the one bridge), and the Whispering Garden stays clear. The view corridors it
 * passes through are listed (water is below eye level, it blocks no view). Writes docs/layout/proposal/stream_check.json.
 */
import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import buildingsData from '../../src/world/config/townBuildings.proposal.json';
import groundData from '../../src/world/config/townGround.proposal.json';
import { parseTownLayout } from '../../src/world/town/layout';
import { corners } from '../../src/world/town/rules';
import { inPolygon } from '../../src/world/town/dressing';
import type { TownGroundData } from '../../src/world/town/ground';
import { STREAM_TOWN, streamBlocks, streamGround, streamHole } from '../../src/world/town/streamGround';
import { isNear, trenchHalf } from '../../src/world/stream/spline';

const g = groundData as unknown as TownGroundData;
const buildings = parseTownLayout(buildingsData);
const near = streamGround().samples.filter((s) => isNear(s.character));
/** clearance (m) from a point to the trench edge (negative = inside the trench) */
const clearance = (x: number, z: number) => Math.min(...near.map((s) => {
  const d = Math.hypot(x - s.x, z - s.z);
  const side = (x - s.x) * s.nx + (z - s.z) * s.nz >= 0 ? 'village' : 'forest';
  return d - trenchHalf(STREAM_TOWN, s, side);
}));
const densify = (pts: number[][], step = 0.4) => pts.flatMap((p, i) => {
  if (!i) return [p];
  const q = pts[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / step));
  return Array.from({ length: n }, (_, k) => [q[0] + (p[0] - q[0]) * (k + 1) / n, q[1] + (p[1] - q[1]) * (k + 1) / n]);
});

describe('the shared stream in layout revision 2', () => {
  const report: Record<string, unknown> = {};
  it('no building stands in the trench (the café is built over its own reach by design)', () => {
    const out: Record<string, number> = {};
    for (const b of buildings) {
      const poly = corners(b);
      const edge = densify([...poly.map((p) => [p.x, p.z]), [poly[0].x, poly[0].z]], 0.5);
      out[b.id] = Math.round(Math.min(...edge.map(([x, z]) => clearance(x, z))) * 100) / 100;
      // no sample of the water inside the footprint either
      if (b.id !== 'international_cafe') expect(near.some((s) => inPolygon(poly.map((p) => [p.x, p.z] as [number, number]), s.x, s.z)), b.id).toBe(false);
    }
    report.buildingClearance_m = out;
    for (const [id, c] of Object.entries(out)) if (id !== 'international_cafe') expect(c, id).toBeGreaterThan(0.5);
  });
  it('no path crosses or runs in the trench', () => {
    const out: Record<string, number> = {};
    for (const p of g.paths) {
      const pts = densify(p.points);
      out[p.name] = Math.round(Math.min(...pts.map(([x, z]) => clearance(x, z) - p.width / 2)) * 100) / 100;
      expect(pts.filter(([x, z]) => streamBlocks(x, z, 0)).length, p.name).toBe(0);
    }
    report.pathClearance_m = out;
  });
  it('the Whispering Garden and the wishing tree stay well clear', () => {
    const wg = g.whisperingGarden!;
    report.whisperingGarden_m = Math.round(Math.min(...wg.slots.map((s) => clearance(s.x, s.z))) * 10) / 10;
    expect(report.whisperingGarden_m as number).toBeGreaterThan(10);
    expect(clearance(g.wishingTree!.slot.x, g.wishingTree!.slot.z)).toBeGreaterThan(10);
  });
  it('the bridge is walkable and the water is not', () => {
    const b = STREAM_TOWN.bridge;
    expect(streamBlocks((b.x0 + b.x1) / 2, b.z, 0.25)).toBe(false);
    const pool = near.find((s) => s.character === 'spring_pool')!;
    expect(streamBlocks(pool.x, pool.z, 0.25)).toBe(true);
    expect(streamHole().length).toBeGreaterThan(50);
  });
  it('view corridors it passes through (listed; low water blocks no view)', () => {
    const through: string[] = [];
    for (const c of g.corridors ?? []) {
      const pts = c.kind === 'band' ? densify([c.from, c.to], 0.5) : [c.centre];
      const w = c.kind === 'band' ? c.width / 2 : c.r;
      if (pts.some(([x, z]) => clearance(x, z) < w)) through.push(c.id);
    }
    report.corridorsCrossed = through;
    writeFileSync('docs/layout/proposal/stream_check.json', JSON.stringify(report, null, 1) + '\n');
  });
});
