/**
 * Where the town's dressing goes (V04 dreamy pass): lanterns along the organic roads, which existing trees stay clear of the
 * buildings and roads, and the ground ribbons of the roads. Pure functions over the layout data (unit-tested).
 */
import { obbDistance } from '../../physics/collision';
import { footprintBox } from './colliders';
import type { TownBuilding } from './layout';

export interface Path { name: string; kind: string; width: number; hidden: boolean; points: [number, number][] }
export interface Spot { x: number; z: number; rot: number }

/** Lanterns every `spacing` metres along the visible roads, alternating sides, clear of buildings and of each other. */
export function lanternSpots(paths: Path[], buildings: Pick<TownBuilding, 'x' | 'z' | 'rotationY' | 'footprint'>[], spacing = 8): Spot[] {
  const boxes = buildings.map((b) => footprintBox(b, 0));
  const out: Spot[] = [];
  for (const p of paths) {
    if (p.hidden || p.kind === 'trail') continue;
    let next = spacing * 0.5, run = 0, side = 1;
    for (let i = 1; i < p.points.length; i++) {
      const [ax, az] = p.points[i - 1], [bx, bz] = p.points[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-6) continue;
      while (run + len >= next) {
        const t = (next - run) / len;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const nx = -(bz - az) / len, nz = (bx - ax) / len; // left of the direction of travel
        const off = p.width / 2 + 0.45;
        const s = { x: x + nx * off * side, z: z + nz * off * side, rot: Math.atan2(nx * side, nz * side) };
        const clear = boxes.every((o) => obbDistance(o, s.x, s.z) > 0.8) && out.every((q) => Math.hypot(q.x - s.x, q.z - s.z) > 3);
        if (clear) { out.push(s); side = -side; }
        next += spacing;
      }
      run += len;
    }
  }
  return out;
}

/** Distance from a point to a polyline. */
export function distanceToPath(points: [number, number][], x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** The existing forest (no new trees), minus trees standing on a building, a road or the square. */
export function clearTrees<T extends { x: number; z: number; s: number }>(trees: T[], buildings: Pick<TownBuilding, 'x' | 'z' | 'rotationY' | 'footprint'>[], paths: Path[], square: [number, number][]): T[] {
  const boxes = buildings.map((b) => footprintBox(b, 0));
  return trees.filter((t) => boxes.every((o) => obbDistance(o, t.x, t.z) > 1.5 + t.s)
    && paths.every((p) => distanceToPath(p.points, t.x, t.z) > p.width / 2 + 0.8 * t.s)
    && !inPolygon(square, t.x, t.z));
}

export function inPolygon(poly: [number, number][], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** A flat ribbon along a polyline: positions (x, y, z) and uvs in metres (u across, v along). */
export function ribbon(points: [number, number][], width: number, y: number): { positions: number[]; uvs: number[]; index: number[] } {
  const positions: number[] = [], uvs: number[] = [], index: number[] = [];
  let along = 0;
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i];
    const [px, pz] = points[Math.max(0, i - 1)], [qx, qz] = points[Math.min(points.length - 1, i + 1)];
    const dx = qx - px, dz = qz - pz, l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l, nz = dx / l;
    if (i > 0) along += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
    positions.push(x + nx * width / 2, y, z + nz * width / 2, x - nx * width / 2, y, z - nz * width / 2);
    uvs.push(0, along, width, along);
    if (i > 0) { const k = i * 2; index.push(k - 2, k, k - 1, k - 1, k, k + 1); } // counter-clockwise from above: faces up
  }
  return { positions, uvs, index };
}

/** Venue detail distances: small things (cups, cushions, chairs, lamps) are not drawn from afar. Lights are never touched,
 * so the light count and every compiled shader stay the same. */
export const DETAIL_CULL = [{ beyond: 14, radius: 0.9 }, { beyond: 30, radius: 2.2 }];

/** The detail level of a venue mesh at a distance from the venue's spot: true = draw it. */
export function drawDetail(radius: number, distance: number, drawn?: boolean): boolean {
  // hysteresis (stabilisation A5): a part shown stays until 10 % past its distance; a hidden one returns 10 % inside it,
  // so standing at the edge never makes props blink
  const k = drawn === undefined ? 1 : drawn ? 1.1 : 0.9;
  return DETAIL_CULL.every((c) => distance < c.beyond * k || radius >= c.radius);
}
