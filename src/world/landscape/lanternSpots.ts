/**
 * Where the town's lantern posts stand (roads and ground roll-out, 7 Dec 2026), pure: selectively, at the places a lantern
 * means something, not every few metres: at junctions, where door paths reach a door, at steps and bridge ends, and only
 * then, on a long dark stretch of the street or a main lane, one more at an uneven distance. Alternating sides by
 * position, clear of buildings and of each other, never on the road.
 */
import { obbDistance } from '../../physics/collision';
import { footprintBox } from '../town/colliders';
import { distanceToPath, type Path, type Spot } from '../town/dressing';
import type { TownBuilding } from '../town/layout';

const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };

export function selectiveLanternSpots(paths: Path[], buildings: Pick<TownBuilding, 'x' | 'z' | 'rotationY' | 'footprint'>[], steps: [number, number][] = []): Spot[] {
  const boxes = buildings.map((b) => footprintBox(b, 0));
  const roads = paths.filter((p) => !p.hidden || p.kind !== 'trail');
  const out: Spot[] = [];
  const onRoad = (x: number, z: number) => roads.some((p) => distanceToPath(p.points, x, z) < p.width / 2 + 0.25);
  const add = (x: number, z: number, faceX: number, faceZ: number, gap = 4.5) => {
    if (onRoad(x, z) || !boxes.every((o) => obbDistance(o, x, z) > 0.7) || out.some((q) => Math.hypot(q.x - x, q.z - z) < gap)) return false;
    out.push({ x, z, rot: Math.atan2(faceX - x, faceZ - z) });
    return true;
  };
  // beside a road point, on one side (chosen by position, so not mirrored along the road)
  const beside = (p: Path, i: number, side?: number) => {
    const P = p.points, a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], c = P[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    const s = side ?? (hash(c[0], c[1]) > 0.5 ? 1 : -1), off = p.width / 2 + 0.55;
    return add(c[0] + nx * off * s, c[1] + nz * off * s, c[0], c[1]) || add(c[0] - nx * off * s, c[1] - nz * off * s, c[0], c[1]);
  };
  const visible = paths.filter((p) => !p.hidden && p.points.length > 1);
  // 1. doors: where a door path meets its door
  for (const p of visible) if (/door path/i.test(p.name)) beside(p, p.points.length - 1);
  // 2. junctions: a path's end on another path
  for (const p of visible) for (const end of [0, p.points.length - 1]) {
    const [x, z] = p.points[end];
    if (visible.some((q) => q !== p && distanceToPath(q.points, x, z) < q.width / 2 + 1.5)) beside(p, end);
  }
  // 3. steps and bridge ends
  for (const [x, z] of steps) add(x + 0.9, z + 0.4, x, z, 3.5);
  // 4. a long dark stretch of the street or a main lane: one more, at an uneven distance
  for (const p of visible.filter((q) => q.kind === 'street' || q.kind === 'main')) {
    let run = 0;
    for (let i = 1; i < p.points.length; i++) {
      run += Math.hypot(p.points[i][0] - p.points[i - 1][0], p.points[i][1] - p.points[i - 1][1]);
      const [x, z] = p.points[i];
      const near = out.some((q) => Math.hypot(q.x - x, q.z - z) < 11);
      if (near) { run = 0; continue; }
      if (run > 14 + 8 * hash(x, z) && beside(p, i)) run = 0;
    }
  }
  return out;
}
