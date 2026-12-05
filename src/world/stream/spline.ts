/**
 * The stream's centreline and cross-section: pure functions, no rendering (unit-tested in tests/unit/stream.test.ts).
 *
 * The centreline is a Catmull-Rom spline through the data points (x, z); width and water level are interpolated linearly
 * between points, exactly as the cafe's own stream (cafeStream.ts) does, so the cafe reach comes out identical.
 * Each sample carries its arc length s (metres, for flow UVs), its spline parameter u (point index + fraction, which the
 * anchors use), the unit tangent (direction of flow) and the unit normal towards the village side.
 */
import type { Character, Side, StreamConfig, StreamPoint } from '../config/stream';

export interface Sample {
  i: number;
  /** arc length from the first point, metres */
  s: number;
  /** point index + fraction */
  u: number;
  x: number; z: number; width: number; level: number;
  character: Character;
  /** unit tangent (flow direction) */
  tx: number; tz: number;
  /** unit normal towards the village side (west of the cafe reach) */
  nx: number; nz: number;
  ground: { village: number; forest: number };
  run: { village: number; forest: number };
  /** share of the cafe retaining wall (cafe stretch only): 0..1 */
  cafe: number;
  /** water surface slope (drop per metre), drives foam */
  slope: number;
  /** signed curvature (1/m): positive when the stream turns towards the village side (the village bank is then the inside) */
  bend: number;
  /** bed depth override (NaN = default) */
  bed: number;
}

export const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Characters that are drawn as near water (the far waterfall is a card, and the hidden gap after it is not drawn). */
export const isNear = (c: Character) => c !== 'waterfall_far';

/** Share of the cafe retaining wall at depth z (same rule as cafeStream.ts cafeFactor). */
export function cafeFactor(cfg: StreamConfig, z: number): number {
  const { z0, z1, blend } = cfg.cafeBank;
  return Math.min(smooth((z - (z0 - blend)) / blend), 1 - smooth((z - z1) / blend));
}

function runOf(cfg: StreamConfig, p: StreamPoint, side: Side) {
  return p.bankRun?.[side] ?? cfg.defaults.bankRun[side];
}

/** Samples along the whole centreline. The far waterfall and the hidden gap use a coarse step. */
export function buildSamples(cfg: StreamConfig): Sample[] {
  const P = cfg.points, n = P.length;
  const at = (i: number) => P[Math.min(n - 1, Math.max(0, i))];
  const raw: Omit<Sample, 's' | 'tx' | 'tz' | 'nx' | 'nz' | 'cafe' | 'slope' | 'i' | 'bend'>[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p1 = at(i), p2 = at(i + 1);
    // a far point (the distant waterfall) must not bend the near stream: mirror the neighbour instead
    const mirror = (q: StreamPoint, r: StreamPoint) => ({ ...q, x: 2 * q.x - r.x, z: 2 * q.z - r.z });
    const p0 = i > 0 && isNear(p1.character) && !isNear(at(i - 1).character) ? mirror(p1, p2) : at(i - 1);
    const p3 = at(i + 2);
    const len = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const step = isNear(p1.character) ? cfg.defaults.sampleStep : cfg.defaults.farStep;
    const steps = Math.max(2, Math.round(len / step));
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      raw.push({
        u: i + t, x: cr(p0.x, p1.x, p2.x, p3.x), z: cr(p0.z, p1.z, p2.z, p3.z), width: lerp(p1.width, p2.width, t), level: lerp(p1.level, p2.level, t),
        character: p1.character, bed: p1.bed !== undefined && p2.bed !== undefined ? lerp(p1.bed, p2.bed, t) : p1.bed ?? NaN,
        ground: { village: lerp(p1.ground, p2.ground, t), forest: lerp(p1.groundForest ?? p1.ground, p2.groundForest ?? p2.ground, t) },
        run: { village: lerp(runOf(cfg, p1, 'village'), runOf(cfg, p2, 'village'), t), forest: lerp(runOf(cfg, p1, 'forest'), runOf(cfg, p2, 'forest'), t) },
      });
    }
  }
  const last = P[n - 1];
  raw.push({ u: n - 1, x: last.x, z: last.z, width: last.width, level: last.level, character: last.character, bed: last.bed ?? NaN,
    ground: { village: last.ground, forest: last.groundForest ?? last.ground },
    run: { village: runOf(cfg, last, 'village'), forest: runOf(cfg, last, 'forest') } });
  const out: Sample[] = [];
  let s = 0;
  raw.forEach((c, i) => {
    const a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)];
    const d = i > 0 ? Math.hypot(c.x - raw[i - 1].x, c.z - raw[i - 1].z) : 0;
    s += d;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const tx = (b.x - a.x) / len, tz = (b.z - a.z) / len;
    const slope = Math.max(0, (a.level - b.level) / len);
    out.push({ ...c, i, s, tx, tz, nx: -tz, nz: tx, cafe: 0, slope, bend: 0 });
  });
  // curvature from the tangent turn over a few metres either side (smooth enough to read bends, not wiggles)
  out.forEach((smp, i) => {
    const a = out[Math.max(0, i - 4)], b = out[Math.min(out.length - 1, i + 4)];
    const ds = b.s - a.s;
    smp.bend = ds > 0 && isNear(smp.character) ? (a.tx * b.tz - a.tz * b.tx) / ds : 0;
  });
  for (const smp of out) if (smp.character === 'cafe' || smp.character === 'calm') smp.cafe = cafeFactor(cfg, smp.z) * (Math.abs(smp.x - cfg.cafeBank.x) < 6 ? 1 : 0);
  return out;
}

/** Contiguous runs of one character: [first, last] sample indices, the last shared with the next run so meshes join. */
export function sectionRuns(samples: Sample[]): { character: Character; i0: number; i1: number }[] {
  const runs: { character: Character; i0: number; i1: number }[] = [];
  samples.forEach((smp, i) => {
    const cur = runs[runs.length - 1];
    if (cur && cur.character === smp.character) cur.i1 = i;
    else { if (cur) cur.i1 = i; runs.push({ character: smp.character, i0: i, i1: i }); }
  });
  return runs.filter((r) => r.i1 > r.i0);
}

/** The interpolated sample at spline parameter u. */
export function sampleAtU(samples: Sample[], u: number): Sample {
  if (u <= samples[0].u) return samples[0];
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i], b = samples[i + 1];
    if (u <= b.u) {
      const t = (u - a.u) / (b.u - a.u || 1);
      return { ...a, u, s: lerp(a.s, b.s, t), x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), width: lerp(a.width, b.width, t), level: lerp(a.level, b.level, t) };
    }
  }
  return samples[samples.length - 1];
}

export interface Nearest {
  /** segment start sample index and fraction along it */
  i: number; t: number;
  /** signed lateral distance: positive towards the village side */
  d: number;
  /** distance along the stream, metres */
  s: number;
  sample: Sample;
}

/**
 * Nearest point of the drawn centreline. Points beyond either end of the near stream are not "beside" it: d is Infinity.
 * The far waterfall and the hidden gap are skipped.
 */
export function nearest(samples: Sample[], x: number, z: number): Nearest {
  let bi = -1, bt = 0, bestAbs = Infinity, braw = 0;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i], b = samples[i + 1];
    if (a.character === 'waterfall_far') continue;
    // cheap reject: further than the best so far from both ends by more than the segment length
    const ex = x - a.x, ez = z - a.z;
    if (ex * ex + ez * ez > (bestAbs + 1) * (bestAbs + 1)) continue;
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const raw = (ex * dx + ez * dz) / l2;
    const t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
    const px = a.x + dx * t - x, pz = a.z + dz * t - z;
    const dist = Math.sqrt(px * px + pz * pz);
    if (dist < bestAbs) { bestAbs = dist; bi = i; bt = t; braw = raw; }
  }
  if (bi < 0) return { i: 0, t: 0, d: Infinity, s: 0, sample: samples[0] };
  const a = samples[bi], b = samples[bi + 1], t = bt;
  const end = (braw < -1e-6 && (bi === 0 || !isNear(samples[bi - 1].character))) || (braw > 1 + 1e-6 && bi === samples.length - 2);
  const px = lerp(a.x, b.x, t), pz = lerp(a.z, b.z, t);
  const nx = lerp(a.nx, b.nx, t), nz = lerp(a.nz, b.nz, t);
  const side = (x - px) * nx + (z - pz) * nz >= 0 ? 1 : -1;
  const smp: Sample = { ...a, x: px, z: pz, width: lerp(a.width, b.width, t), level: lerp(a.level, b.level, t), s: lerp(a.s, b.s, t), u: lerp(a.u, b.u, t),
    ground: { village: lerp(a.ground.village, b.ground.village, t), forest: lerp(a.ground.forest, b.ground.forest, t) },
    run: { village: lerp(a.run.village, b.run.village, t), forest: lerp(a.run.forest, b.run.forest, t) }, cafe: lerp(a.cafe, b.cafe, t) };
  return { i: bi, t, d: end ? Infinity * side : side * bestAbs, s: smp.s, sample: smp };
}

/** Bank on one side of a sample: horizontal run from the water's edge, the bank-top level, and the ground behind it. */
export function bankAt(cfg: StreamConfig, smp: Sample, side: Side): { run: number; top: number; ground: number; wall: number } {
  const ground = smp.ground[side];
  let run = smp.run[side], top = ground, wall = 0;
  if (side === 'village' && smp.cafe > 0) {
    // the cafe's pebble shore runs to the retaining wall at x = cafeBank.x, whose top is the cafe floor (0)
    const edgeX = smp.x + smp.nx * smp.width / 2;
    const pinned = smp.nx < -0.2 ? Math.max(0.3, (edgeX - cfg.cafeBank.x) / -smp.nx) : run;
    run = lerp(run, pinned, smp.cafe);
    top = lerp(ground, cfg.cafeBank.topLevel, smp.cafe);
    wall = ground - top;
  }
  // natural banks: the run and the bank top wander (never on the cafe reach or at the bridge)
  const wild = wildness(cfg, smp);
  if (wild > 0 && wall === 0) {
    const n1 = noise1(smp.s * 0.22, side === 'village' ? 3 : 4);
    run *= 1 + (n1 - 0.5) * 0.8 * wild;
  }
  for (const w of cfg.retainingWalls) {
    if (w.side !== side) continue;
    const f = Math.min(smooth((smp.u - w.from) / 0.4), 1 - smooth((smp.u - w.to) / 0.4));
    if (f > 0) { top = lerp(top, w.top, f); wall = Math.max(wall, (ground - top)); }
  }
  return { run, top, ground, wall };
}

/** Height of the bed, bank or ground at lateral offset d (positive = village side) across sample smp. */
export function profileHeight(cfg: StreamConfig, smp: Sample, d: number): number {
  const hw = smp.width / 2, a = Math.abs(d);
  const side: Side = d >= 0 ? 'village' : 'forest';
  const bank = bankAt(cfg, smp, side);
  // the pool is deeper in its middle; the shallow edges show the pebbles
  const depth = Number.isFinite(smp.bed) ? smp.bed : cfg.defaults.bedDepth * (smp.character === 'spring_pool' ? 2.2 : smp.character === 'rocky' ? 0.8 : 1);
  if (a < hw) return smp.level - depth * (1 - (a / hw) ** 2) - 0.04;
  if (a < hw + bank.run) {
    const t = (a - hw) / bank.run;
    return smp.level - 0.04 + (bank.top - smp.level + 0.04) * t ** bankShape(cfg, smp, side);
  }
  return bank.ground;
}

/** 1 where the banks may be natural and irregular; 0 on the cafe reach (its view lines are fixed) and at the bridge. */
export function wildness(cfg: StreamConfig, smp: Sample): number {
  const b = cfg.bridge;
  const nearBridge = smp.x > b.x0 - 2.5 && smp.x < b.x1 + 2.5 && Math.abs(smp.z - b.z) < 3.5 ? 1 : 0;
  return (1 - smooth(smp.cafe * 20)) * (1 - nearBridge) * (isNear(smp.character) ? 1 : 0);
}

/** Smooth 1D value noise along the stream (pure, deterministic). */
export function noise1(x: number, seed = 0): number {
  const h = (k: number) => { const v = Math.sin((k + seed * 57.3) * 127.1) * 43758.5453; return v - Math.floor(v); };
  const i = Math.floor(x), f = x - i;
  return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f);
}

/**
 * Bank profile exponent: inside bends become pebble beaches (flat near the water, rising late, exponent > 1),
 * outside bends steep rock and undercut earth (rising at once, exponent < 1); noise breaks up the rest.
 */
export function bankShape(cfg: StreamConfig, smp: Sample, side: Side): number {
  const w = wildness(cfg, smp);
  if (w <= 0) return 1.25;
  const inside = Math.max(-1, Math.min(1, smp.bend * (side === 'village' ? 1 : -1) * 7));
  const n = noise1(smp.s * 0.35, side === 'village' ? 1 : 2);
  const shaped = 1.25 * (1 + 1.0 * Math.max(0, inside)) / (1 + 0.7 * Math.max(0, -inside)) * (0.75 + 0.5 * n);
  return 1.25 + (shaped - 1.25) * w;
}

/** Lateral extent of the trench (water + bank) on each side of a sample. */
export const trenchHalf = (cfg: StreamConfig, smp: Sample, side: Side) => smp.width / 2 + bankAt(cfg, smp, side).run;

/** Smooth, compact bumps (hills) from the data: h at the centre, 0 from radius r. Faded to 0 near the stream by groundAt. */
export function hillHeight(cfg: StreamConfig, x: number, z: number): number {
  let h = 0;
  for (const hl of cfg.hills) h += hl.h * smooth(1 - Math.hypot(x - hl.x, z - hl.z) / hl.r);
  return h;
}

export interface Ground { samples: Sample[]; cfg: StreamConfig; coarse: Sample[] }
export const makeGround = (cfg: StreamConfig, samples: Sample[]): Ground =>
  ({ cfg, samples, coarse: samples.filter((s, i) => isNear(s.character) && i % 4 === 0) });

/**
 * Terrain height anywhere: the trench profile inside the stream corridor, the bank-top ground beside it,
 * and further away an inverse-distance blend of the bank tops plus the hills.
 */
export function groundAt(g: Ground, x: number, z: number): number {
  const n = nearest(g.samples, x, z);
  const a = Math.abs(n.d);
  const side: Side = n.d >= 0 ? 'village' : 'forest';
  const half = Number.isFinite(a) ? trenchHalf(g.cfg, n.sample, side) : 0;
  if (Number.isFinite(a) && a < half) return profileHeight(g.cfg, n.sample, n.d);
  // far field
  let w = 0, sum = 0;
  for (const s of g.coarse) {
    const dd = (s.x - x) ** 2 + (s.z - z) ** 2 + 1;
    const side2: Side = (x - s.x) * s.nx + (z - s.z) * s.nz >= 0 ? 'village' : 'forest';
    const wt = 1 / (dd * dd * dd);
    w += wt; sum += wt * s.ground[side2];
  }
  const far = sum / w;
  const beside = Number.isFinite(a) ? n.sample.ground[side] : far;
  const k = Number.isFinite(a) ? smooth((a - half) / 6) : 1;
  return lerp(beside, far, k) + hillHeight(g.cfg, x, z) * (Number.isFinite(a) ? smooth((a - half) / 5) : 1);
}

/** On the bridge deck (with a little margin inside the rails). */
export function onBridge(cfg: StreamConfig, x: number, z: number, inset = 0.15): boolean {
  const b = cfg.bridge;
  return x >= b.x0 - 0.3 && x <= b.x1 + 0.3 && Math.abs(z - b.z) <= b.width / 2 - inset;
}

/** Deck height on the bridge: a slight sag in the middle of old timber. */
export function bridgeDeckAt(cfg: StreamConfig, x: number): number {
  const b = cfg.bridge, t = (x - b.x0) / (b.x1 - b.x0);
  return b.deck - b.sag * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
}

/** On the ritual kneeling stone (a rotated rectangle), with an optional inset. */
export function onLedge(cfg: StreamConfig, x: number, z: number, inset = 0): boolean {
  const l = cfg.ritual_space.ledge;
  const c = Math.cos(l.yaw), s = Math.sin(l.yaw);
  const dx = x - l.x, dz = z - l.z;
  const u = dx * c - dz * s, v = dx * s + dz * c; // u across (w), v along (d)
  return Math.abs(u) <= l.w / 2 - inset && Math.abs(v) <= l.d / 2 - inset;
}

/** True where a walker may not go: the water and its banks (the trench), except on the bridge. Bridge rails block too. */
export function blocked(g: Ground, x: number, z: number, margin = 0.25): boolean {
  const b = g.cfg.bridge;
  if (onLedge(g.cfg, x, z, 0.12)) return false; // the kneeling stone over the pool
  if (x >= b.x0 - 0.3 && x <= b.x1 + 0.3) {
    const off = Math.abs(z - b.z);
    if (off <= b.width / 2 - margin) return false; // on the deck
    if (off <= b.width / 2 + margin) return true; // the rails
  }
  const n = nearest(g.samples, x, z);
  if (!Number.isFinite(n.d)) return false;
  const side: Side = n.d >= 0 ? 'village' : 'forest';
  return Math.abs(n.d) < trenchHalf(g.cfg, n.sample, side) + margin;
}

/** Where a walker stands: the bridge deck on the bridge, otherwise the ground. */
export function walkHeight(g: Ground, x: number, z: number): number {
  if (onBridge(g.cfg, x, z, 0)) return bridgeDeckAt(g.cfg, x);
  if (onLedge(g.cfg, x, z)) return g.cfg.ritual_space.ledge.y;
  return groundAt(g, x, z);
}

/** Length of the drawn (near) stream, metres. */
export function nearLength(samples: Sample[]): number {
  let l = 0;
  for (let i = 0; i < samples.length - 1; i++) if (isNear(samples[i].character)) l += samples[i + 1].s - samples[i].s;
  return l;
}
