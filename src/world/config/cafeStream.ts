import data from './internationalCafe.json';

/**
 * The stream from the hidden spring, past the International café, into the forest: pure geometry, no rendering.
 * It is cut as a trench into the flat ground (the town has no terrain heights yet), so the café's balcony stands over a
 * real drop. Water levels are metres below the café floor, which sits at ground level (0).
 *
 * Beside the café the stream is wide and calm (2.2 m) and its near bank is a low pebble shore, so people at the bay window
 * and on the balcony can see the water. The trench is also the collision: nobody walks into it except on the deck or the bridge.
 */
export type Pt = [number, number];
export interface StreamSample {
  /** distance along the stream, metres */
  s: number;
  x: number; z: number; width: number; level: number;
  /** unit normal pointing west (the café side) */
  nx: number; nz: number;
  /** 0 = ordinary bank, 1 = the retaining wall under the café and balcony */
  cafe: number;
  west: { outer: Pt; outerLevel: number; water: Pt };
  east: { outer: Pt; water: Pt };
}

export const STREAM = data.stream;
const P = STREAM.points;
export const BANK = STREAM.bankRun;
export const BED_DEPTH = 0.3;
const STEP = 0.35;

const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** Catmull-Rom through the control points; width and water level are interpolated linearly along them. */
function centreline(): { x: number; z: number; width: number; level: number }[] {
  const n = P.length;
  const at = (i: number) => P[Math.min(n - 1, Math.max(0, i))];
  const fine: { x: number; z: number; width: number; level: number }[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const segment = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const steps = Math.max(2, Math.round(segment / STEP));
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      fine.push({ x: cr(p0.x, p1.x, p2.x, p3.x), z: cr(p0.z, p1.z, p2.z, p3.z), width: p1.width + (p2.width - p1.width) * t, level: p1.level + (p2.level - p1.level) * t });
    }
  }
  fine.push({ ...P[n - 1] });
  return fine;
}

/** Share of the café retaining wall at depth z: 1 along the café and balcony, easing to 0 over `blend` metres at each end. */
export function cafeFactor(z: number): number {
  const { z0, z1, blend } = STREAM.cafeBank;
  const up = smooth((z - (z0 - blend)) / blend);
  const down = 1 - smooth((z - z1) / blend);
  return Math.min(up, down);
}

export const SAMPLES: StreamSample[] = (() => {
  const line = centreline();
  const out: StreamSample[] = [];
  let s = 0;
  line.forEach((c, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    if (i > 0) s += Math.hypot(c.x - line[i - 1].x, c.z - line[i - 1].z);
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const tx = (b.x - a.x) / len, tz = (b.z - a.z) / len;
    const nx = -tz, nz = tx; // west of the direction of flow
    const hw = c.width / 2;
    const cafe = cafeFactor(c.z);
    const bankX = STREAM.cafeBank.x;
    const wo: Pt = [c.x + nx * (hw + BANK.west), c.z + nz * (hw + BANK.west)];
    const west: StreamSample['west'] = {
      outer: [wo[0] + (bankX - wo[0]) * cafe, wo[1] + (c.z - wo[1]) * cafe],
      outerLevel: STREAM.cafeBank.topLevel * cafe,
      water: [c.x + nx * hw, c.z + nz * hw],
    };
    const east: StreamSample['east'] = { outer: [c.x - nx * (hw + BANK.east), c.z - nz * (hw + BANK.east)], water: [c.x - nx * hw, c.z - nz * hw] };
    out.push({ s, x: c.x, z: c.z, width: c.width, level: c.level, nx, nz, cafe, west, east });
  });
  return out;
})();

/** Where the ground ends and the trench begins: the hole in the ground plane, as a closed loop of (x, z). */
export const STREAM_HOLE: Pt[] = [...SAMPLES.map((s) => s.west.outer), ...[...SAMPLES].reverse().map((s) => s.east.outer)];

function pointInPolygon(x: number, z: number, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function distanceToEdge(x: number, z: number, poly: Pt[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), z - (az + t * dz)));
  }
  return best;
}

const BOX = (() => {
  const xs = STREAM_HOLE.map((p) => p[0]), zs = STREAM_HOLE.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
})();

/** True inside the trench, or within `margin` metres of its edge (the margin keeps a round avatar off the bank). */
export function inTrench(x: number, z: number, margin = 0): boolean {
  if (x < BOX.minX - margin || x > BOX.maxX + margin || z < BOX.minZ - margin || z > BOX.maxZ + margin) return false;
  return pointInPolygon(x, z, STREAM_HOLE) || (margin > 0 && distanceToEdge(x, z, STREAM_HOLE) < margin);
}

/** Water surface at a point on the stream (the nearest sample), as a level below the café floor. */
export function waterLevelAt(x: number, z: number): number {
  let best = SAMPLES[0], d = Infinity;
  for (const s of SAMPLES) {
    const dd = Math.hypot(s.x - x, s.z - z);
    if (dd < d) { d = dd; best = s; }
  }
  return best.level;
}

/** Stream centre x at depth z, for the stretch that runs north to south (used by the view checks). */
export function streamXAt(z: number): { x: number; width: number } {
  for (let i = 0; i < SAMPLES.length - 1; i++) {
    const a = SAMPLES[i], b = SAMPLES[i + 1];
    if ((a.z - z) * (b.z - z) <= 0 && a.z !== b.z) {
      const t = (z - a.z) / (b.z - a.z);
      return { x: a.x + (b.x - a.x) * t, width: a.width + (b.width - a.width) * t };
    }
  }
  throw new Error(`the stream does not cross z=${z}`);
}
