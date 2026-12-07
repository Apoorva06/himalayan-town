/**
 * Walking help (PROTOTYPE; pure): gentle road-following and route following, both expressed as the same turn/forward axes
 * the keyboard and joystick drive, so collisions, speeds, easing and the camera are unchanged.
 */
export interface Road { points: [number, number][]; width: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The nearest road segment to (x, z): its direction, the distance from its centre line, and the road. */
export function nearestRoad(roads: Road[], x: number, z: number): { road: Road; dir: number; off: number; along: number } | null {
  let best: { road: Road; dir: number; off: number; along: number } | null = null, bestD = Infinity;
  for (const road of roads) for (let i = 1; i < road.points.length; i++) {
    const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    if (!l2) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < bestD) {
      // signed offset: + to the left of the direction of travel a -> b
      const side = Math.sign(dx * (z - az) - dz * (x - ax)) || 1;
      bestD = d; best = { road, dir: Math.atan2(dx, dz), off: d * side, along: t };
    }
  }
  return best;
}

/** Points where roads meet (an end of one road on or near another): no help there, the visitor chooses. */
export function junctions(roads: Road[]): [number, number][] {
  const out: [number, number][] = [];
  roads.forEach((r, i) => {
    for (const e of [r.points[0], r.points[r.points.length - 1]]) {
      if (roads.some((o, k) => k !== i && distanceTo(o.points, e[0], e[1]) < o.width / 2 + r.width / 2 + 0.5)) out.push(e);
    }
  });
  return out;
}
function distanceTo(points: [number, number][], x: number, z: number) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

export const ASSIST = { maxAngle: (50 * Math.PI) / 180, maxTurn: 0.3 /* of full turn input (0.6 rad/s at 2.0 rad/s) */, lookAhead: 3, edge: 0.6, edgePull: 0.3 };

/** Where on a road the visitor is: segment, signed offset (+ = left of the road's own a->b direction), and the road's
 * direction `ahead` metres further on in the direction of travel (+1 along a->b, -1 against). */
function onRoad(road: Road, x: number, z: number) {
  let best = { i: 1, t: 0, d: Infinity, off: 0 };
  for (let i = 1; i < road.points.length; i++) {
    const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    if (!l2) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best.d) best = { i, t, d, off: d * (Math.sign(dx * (z - az) - dz * (x - ax)) || 1) };
  }
  return best;
}
function dirAhead(road: Road, i: number, t: number, sense: 1 | -1, ahead: number): number {
  const P = road.points, seg = (k: number) => Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
  let k = i, left = ahead + (sense > 0 ? -(1 - t) * seg(i) : -t * seg(i));
  while (left > 0 && (sense > 0 ? k < P.length - 1 : k > 1)) { k += sense; left -= seg(k); }
  const [ax, az] = P[k - 1], [bx, bz] = P[k];
  return sense > 0 ? Math.atan2(bx - ax, bz - az) : Math.atan2(ax - bx, az - bz);
}

/**
 * Road-following: while forward is held with no turn input, on a road and heading within 50 degrees of where the road goes
 * (its direction a few metres ahead, so the help starts round a bend before the visitor drifts off it): a gentle extra turn
 * input. Nothing pulls sideways in the middle of the road; only near an edge (outer 20 % each side) a slight pull back in.
 * Where two roads both fit the visitor's heading (a fork), it does nothing: the visitor chooses. Returns the extra turn input.
 */
export function roadAssist(roads: Road[], _joins: [number, number][], x: number, z: number, heading: number, forward: number, turn: number): number {
  if (forward <= 0.05 || Math.abs(turn) > 0.01) return 0;
  const fits: { err: number; off: number; half: number }[] = [];
  for (const road of roads) {
    const r = onRoad(road, x, z), half = road.width / 2;
    if (r.d > half) continue;
    const [ax, az] = road.points[r.i - 1], [bx, bz] = road.points[r.i];
    const sense: 1 | -1 = Math.abs(wrap(Math.atan2(bx - ax, bz - az) - heading)) <= Math.PI / 2 ? 1 : -1;
    const err = wrap(dirAhead(road, r.i, r.t, sense, ASSIST.lookAhead) - heading);
    if (Math.abs(err) <= ASSIST.maxAngle) fits.push({ err, off: r.off * sense, half });
  }
  if (fits.length !== 1) return 0; // off-road, or a fork: the visitor chooses
  const { err, off, half } = fits[0];
  const edge = Math.max(0, Math.abs(off) - half * ASSIST.edge) / (half * (1 - ASSIST.edge));
  const inward = Math.sign(off) * edge * ASSIST.edgePull; // sign checked by tests/unit/stabilise-nav.test.ts
  return Math.max(-ASSIST.maxTurn, Math.min(ASSIST.maxTurn, (err + inward * 0.5) * 1.5));
}

/**
 * Route following: the turn and forward input that walks the route's next leg. Drops reached points from the front of
 * `route` (mutates it). Returns null when arrived.
 */
export function followRoute(route: [number, number][], x: number, z: number, heading: number): { forward: number; turn: number } | null {
  while (route.length && Math.hypot(route[0][0] - x, route[0][1] - z) < (route.length === 1 ? 0.3 : 0.6)) route.shift();
  if (!route.length) return null;
  const [tx, tz] = route[0], err = wrap(Math.atan2(tx - x, tz - z) - heading), dist = Math.hypot(tx - x, tz - z);
  const turn = Math.max(-1, Math.min(1, err * 2));
  // slow down to turn sharply, and ease into the last point
  const forward = Math.abs(err) > 1.0 ? 0 : Math.min(1, (route.length === 1 ? dist / 1.2 : 1) * Math.cos(Math.min(Math.abs(err), 1.2)));
  return { forward: Math.max(route.length === 1 ? 0.25 : 0.4, forward) * (Math.abs(err) > 1.0 ? 0 : 1), turn };
}
