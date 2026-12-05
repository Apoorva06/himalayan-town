/**
 * Town arrangement rules (5 Dec 2026, agreed with the user; research in docs/layout/HIMACHAL_TOWN_PATTERNS.md), as pure
 * functions used by the placement tool's overlays and buttons and by the unit tests:
 * - one valley direction: houses face it within a tolerance, turned towards their lane;
 * - protected view corridors no building may stand in;
 * - commercial visibility: from route points every 2 m, the share that sees a shop's front and sign within 25 m;
 * - overlaps between buildings and with the roads.
 */
import rulesData from '../config/townRules.json';
import { DEG, normaliseDeg, type TownBuilding } from './layout';
import type { Path } from './dressing';
import { inPolygon } from './dressing';

export type Corridor = { id: string; label: string; colour: string; of?: string[] } & (
  { kind: 'band'; from: [number, number]; to: [number, number]; width: number } | { kind: 'disc'; centre: [number, number]; r: number });
export interface TownRules {
  valleyDeg: number; houseToleranceDeg: number; hamletGap: [number, number]; sampleStep: number; visibleWithin: number; signAngleDeg: number;
  routeKinds: string[]; corridors: Corridor[]; commercial: string[];
}
export const RULES = rulesData as unknown as TownRules;

type Pt = { x: number; z: number };
type Placed = Pick<TownBuilding, 'id' | 'x' | 'z' | 'rotationY' | 'footprint'> & { kind?: string; venue?: string | null; model?: string | null };

/* ---------- geometry ---------- */

/**
 * What a building really covers on the ground, in its own frame [minX, maxX, minZ, maxZ]: the models' measured bounds
 * (gallery, stair, garden terraces, porches), else the layout footprint around its centre.
 */
export const EXTENTS: Record<string, [number, number, number, number]> = {
  farmhouse_garden: [-12.5, 7.2, -4.6, 7.7], house_2f_a: [-5.7, 5.7, -4.2, 7.4], cottage_a: [-4.2, 4.2, -3.2, 3.4],
  granary_a: [-1.9, 1.9, -1.9, 2.3], tower_a: [-5.2, 4.2, -4.2, 4.2], temple: [-10, 11.75, -9, 12.44],
};
export function extentOf(b: Placed & { model?: string | null }): [number, number, number, number] {
  const e = (b.model && EXTENTS[b.model]) || EXTENTS[b.id];
  if (e) return e;
  return [-b.footprint.w / 2, b.footprint.w / 2, -b.footprint.d / 2, b.footprint.d / 2];
}

/** The corners of what the building covers (world), counter-clockwise from the back-left. */
export function corners(b: Placed & { model?: string | null }, margin = 0): Pt[] {
  const r = b.rotationY * DEG, c = Math.cos(r), s = Math.sin(r);
  const [x0, x1, z0, z1] = extentOf(b);
  return [[x0 - margin, z0 - margin], [x1 + margin, z0 - margin], [x1 + margin, z1 + margin], [x0 - margin, z1 + margin]]
    .map(([lx, lz]) => ({ x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c }));
}

function project(poly: Pt[], ax: Pt): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) { const v = p.x * ax.x + p.z * ax.z; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return [lo, hi];
}

/** Do two convex polygons overlap (separating-axis test)? */
export function polygonsOverlap(a: Pt[], b: Pt[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const ax = { x: -(q.z - p.z), z: q.x - p.x };
      const [a0, a1] = project(a, ax), [b0, b1] = project(b, ax);
      if (a1 <= b0 || b1 <= a0) return false;
    }
  }
  return true;
}

function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}

/** Distance between a segment and a convex polygon (0 when they touch or the segment is inside). */
export function segmentPolygonDistance(a: Pt, b: Pt, poly: Pt[]): number {
  if (inPolygon(poly.map((p) => [p.x, p.z] as [number, number]), a.x, a.z)) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    if (segmentsCross(a, b, p, q)) return 0;
    best = Math.min(best, segDist(p, a, b), segDist(a, p, q), segDist(b, p, q));
  }
  return best;
}

/* ---------- valley and lanes ---------- */

/** The nearest point on any route and its distance. */
export function nearestOnPaths(paths: Path[], x: number, z: number): { x: number; z: number; d: number } {
  let best = { x, z, d: Infinity };
  for (const p of paths) {
    for (let i = 1; i < p.points.length; i++) {
      const [ax, az] = p.points[i - 1], [bx, bz] = p.points[i];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      const qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz);
      if (d < best.d) best = { x: qx, z: qz, d };
    }
  }
  return best;
}

/** rotation.y (degrees) that turns the front (+z) towards a point. */
export const facing = (b: Pt, to: Pt): number => normaliseDeg(Math.atan2(to.x - b.x, to.z - b.z) / DEG);

/** "Align to lane": the front turned to the nearest route. */
export function alignToLane(b: Placed, paths: Path[], quarter = false): number {
  const n = nearestOnPaths(paths, b.x, b.z);
  const a = facing(b, n);
  return quarter ? normaliseDeg(Math.round(a / 90) * 90) : Math.round(a * 10) / 10;
}

/** "Face the valley": the valley direction, turned towards the nearest lane by at most the tolerance. */
export function faceValley(b: Placed, paths: Path[], rules: TownRules = RULES, quarter = false): number {
  if (quarter) return normaliseDeg(Math.round(rules.valleyDeg / 90) * 90);
  const lane = facing(b, nearestOnPaths(paths, b.x, b.z));
  const off = normaliseDeg(lane - rules.valleyDeg);
  const t = rules.houseToleranceDeg;
  return Math.round(normaliseDeg(rules.valleyDeg + Math.max(-t, Math.min(t, off))) * 10) / 10;
}

/** How far a building turns from the valley direction (degrees, 0..180). */
export const valleyOffset = (b: Pick<TownBuilding, 'rotationY'>, rules: TownRules = RULES): number => Math.abs(normaliseDeg(b.rotationY - rules.valleyDeg));

/* ---------- corridors ---------- */

/** Buildings standing in each protected view (footprints, no margin). */
export function corridorIntrusions(buildings: Placed[], corridors: Corridor[] = RULES.corridors): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const c of corridors) {
    out[c.id] = buildings.filter((b) => !c.of?.includes(b.id)).filter((b) => {
      const poly = corners(b);
      if (c.kind === 'disc') {
        const centre = { x: c.centre[0], z: c.centre[1] };
        return segmentPolygonDistance(centre, centre, poly) < c.r;
      }
      return segmentPolygonDistance({ x: c.from[0], z: c.from[1] }, { x: c.to[0], z: c.to[1] }, poly) < c.width / 2;
    }).map((b) => b.id);
  }
  return out;
}

/* ---------- overlaps ---------- */

/** Pairs of buildings whose footprints overlap (with a margin), and buildings standing on a road. */
export function overlaps(buildings: Placed[], paths: Path[] = [], margin = 0.3): { pairs: [string, string][]; onRoad: string[] } {
  const polys = buildings.map((b) => corners(b, margin / 2));
  const pairs: [string, string][] = [];
  for (let i = 0; i < buildings.length; i++) {
    for (let j = i + 1; j < buildings.length; j++) {
      if (Math.hypot(buildings[i].x - buildings[j].x, buildings[i].z - buildings[j].z) > 40) continue;
      if (polygonsOverlap(polys[i], polys[j])) pairs.push([buildings[i].id, buildings[j].id]);
    }
  }
  const onRoad = buildings.filter((b) => {
    const poly = corners(b);
    return paths.some((p) => p.points.some((pt, k) => k > 1 && k < p.points.length - 2 && segmentPolygonDistance({ x: p.points[k - 1][0], z: p.points[k - 1][1] }, { x: pt[0], z: pt[1] }, poly) < p.width / 2 - 0.2));
  }).map((b) => b.id);
  return { pairs, onRoad };
}

/** Edge-to-edge gap between two buildings (0 when they overlap). */
export function gapBetween(a: Placed, b: Placed): number {
  const pa = corners(a), pb = corners(b);
  if (polygonsOverlap(pa, pb)) return 0;
  let best = Infinity;
  for (let i = 0; i < 4; i++) best = Math.min(best, segmentPolygonDistance(pa[i], pa[(i + 1) % 4], pb));
  return best;
}

/* ---------- commercial visibility ---------- */

/** Walking points: every `step` metres along the visible routes, plus a grid over the square. */
export function samplePoints(paths: Path[], square: [number, number][], rules: TownRules = RULES): Pt[] {
  const out: Pt[] = [];
  for (const p of paths) {
    if (p.hidden || !rules.routeKinds.includes(p.kind)) continue;
    let carry = 0;
    for (let i = 1; i < p.points.length; i++) {
      const [ax, az] = p.points[i - 1], [bx, bz] = p.points[i];
      const len = Math.hypot(bx - ax, bz - az);
      for (let t = carry; t < len; t += rules.sampleStep) out.push({ x: ax + (bx - ax) * (t / len), z: az + (bz - az) * (t / len) });
      carry = ((carry - len) % rules.sampleStep + rules.sampleStep) % rules.sampleStep;
    }
  }
  const xs = square.map((q) => q[0]), zs = square.map((q) => q[1]);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += rules.sampleStep) {
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += rules.sampleStep) if (inPolygon(square, x, z)) out.push({ x, z });
  }
  return out;
}

/** A building's front: the middle of its front wall and the outward normal. */
export function frontOf(b: Placed): { p: Pt; n: Pt } {
  const r = b.rotationY * DEG, n = { x: Math.sin(r), z: Math.cos(r) };
  const front = extentOf(b)[3];
  return { p: { x: b.x + n.x * front, z: b.z + n.z * front }, n };
}

/** Houses standing in front of a shopfront (within `depth` metres in front of it, across its width). */
export function blockedFronts(buildings: Placed[], rules: TownRules = RULES, depth = 6): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const id of rules.commercial) {
    const b = buildings.find((x) => x.id === id);
    if (!b) continue;
    const zone = { ...b, id: `${id}:front`, x: b.x + Math.sin(b.rotationY * DEG) * (extentOf(b)[3] + depth / 2), z: b.z + Math.cos(b.rotationY * DEG) * (extentOf(b)[3] + depth / 2),
      footprint: { w: b.footprint.w, d: depth }, model: null };
    const poly = corners(zone);
    const hit = buildings.filter((o) => o.kind === 'house' && polygonsOverlap(poly, corners(o)));
    if (hit.length) out[id] = hit.map((o) => o.id);
  }
  return out;
}

/** Is the front of `b` seen from point v: close enough, from in front, the line not through another building? */
export function frontVisible(b: Placed, v: Pt, others: { id: string; poly: Pt[] }[], rules: TownRules = RULES): boolean {
  const { p, n } = frontOf(b);
  const dx = v.x - p.x, dz = v.z - p.z, d = Math.hypot(dx, dz);
  if (d > rules.visibleWithin || d < 0.5) return false;
  if ((dx * n.x + dz * n.z) / d < Math.cos(rules.signAngleDeg * DEG)) return false;
  const from = { x: p.x + n.x * 0.3, z: p.z + n.z * 0.3 }; // just outside the wall
  return others.every((o) => o.id === b.id || segmentPolygonDistance(from, v, o.poly) > 0.05);
}

/** Share of the walking points from which each commercial front is seen (0..1). */
export function visibilityScores(buildings: Placed[], points: Pt[], rules: TownRules = RULES): Record<string, number> {
  const others = buildings.map((b) => ({ id: b.id, poly: corners(b, -0.2) }));
  const out: Record<string, number> = {};
  for (const id of rules.commercial) {
    const b = buildings.find((x) => x.id === id);
    if (!b) continue;
    let seen = 0;
    for (const v of points) if (frontVisible(b, v, others, rules)) seen++;
    out[id] = points.length ? seen / points.length : 0;
  }
  return out;
}

/** Houses turned more than the tolerance away from the valley. */
export function offValley(buildings: (Placed & { kind?: string })[], rules: TownRules = RULES): string[] {
  return buildings.filter((b) => b.kind === 'house' && valleyOffset(b, rules) > rules.houseToleranceDeg + 1e-6).map((b) => b.id);
}
