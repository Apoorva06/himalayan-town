/**
 * View-line checks between the International cafe and the shared stream (pure, unit-tested).
 *
 * waterInView ports tools/cafe/cafe_round3c.py water_in_view(): metres of water seen looking straight east from a seat,
 * sampled every centimetre across the water, with the sight line clearing every blocker (toe board, sill, the bank itself).
 * Here the bank comes from the shared stream's own cross-section, so the test proves the shared stream keeps the cafe's view.
 *
 * bridgeInView checks the explorers' bridge and its sign from each seat (the cafe session's constraints of 4 Dec 2026).
 */
import type { StreamConfig } from '../config/stream';
import { groundAt, nearest, profileHeight, type Ground } from './spline';

type Blocker = [x: number, h: number];

/** World x of a bay seat (cafe floor-plan u), as world() in the cafe tools. */
export const bayX = (cfg: StreamConfig, u: number) => cfg.cafe.building.x0 + cfg.cafe.building.wall + u;
export const bayZ = (cfg: StreamConfig, v: number) => cfg.cafe.building.z0 + cfg.cafe.building.wall + v;

/**
 * Metres of water (out of `width`) a seat at (seatX, seatZ) sees looking east. Blockers are (x, height) edges; the stream's
 * own shore between the seat and each water point is added, raised by `snow` metres.
 */
export function waterInView(g: Ground, seatX: number, seatZ: number, edges: Blocker[], width: number, snow = 0): number {
  const cfg = g.cfg;
  const eye = cfg.cafe.deck.level + cfg.cafe.eye;
  const n = nearest(g.samples, cfg.cafe.nearEdge + width / 2, seatZ);
  const smp = n.sample;
  const nearEdge = smp.x + smp.nx * smp.width / 2; // village-side water edge
  const water = smp.level;
  // the shore (pebble bank under the balcony) from the stream's cross-section, every 5 cm from the deck edge
  const shore: Blocker[] = [];
  for (let x = cfg.cafe.deck.x1; x < nearEdge; x += 0.05) shore.push([x, profileHeight(cfg, smp, (x - smp.x) / smp.nx) + snow]);
  const blockers = [...edges, ...shore];
  let shown = 0;
  const samples = Math.round(width * 100);
  for (let k = 0; k < samples; k++) {
    const x = nearEdge + (k + 0.5) / 100;
    const slope = (eye - water) / (x - seatX);
    if (blockers.every(([bx, bh]) => !(seatX < bx && bx < x) || eye - slope * (bx - seatX) >= bh - 1e-9)) shown += 1;
  }
  return shown / 100;
}

export function deckViews(g: Ground, snow = 0, width = g.cfg.cafe.wide): number[] {
  const c = g.cfg.cafe;
  return c.deckSeats.map(([x, z]) => waterInView(g, x, z, [[c.deck.x1, c.deck.level + c.toe]], width, snow));
}

export function bayViews(g: Ground, snow = 0, width = g.cfg.cafe.wide): number[] {
  const cfg = g.cfg, c = cfg.cafe, b = c.building;
  const x = bayX(cfg, c.bayU);
  const edges: Blocker[] = [[bayX(cfg, c.bayLedgeU[0]), c.ledge], [bayX(cfg, c.bayLedgeU[1]), c.ledge], [b.x1 - b.wall, c.sill], [b.x1, c.sill]];
  return c.bayV.map((v) => waterInView(g, x, bayZ(cfg, v), edges, width, snow));
}

/** Water edge nearest the cafe (village side) at depth z: the cafe needs it within ~0.1 m of viewCheck.nearEdge. */
export function nearWaterEdge(g: Ground, z: number): number {
  const smp = nearest(g.samples, g.cfg.cafe.nearEdge + 1, z).sample;
  return smp.x + smp.nx * smp.width / 2;
}

// ---------------------------------------------------------------- bridge and sign

export interface Eye { x: number; z: number; y: number }
export interface Target { x: number; z: number; y: number }

function segmentHitsBox(ax: number, az: number, bx: number, bz: number, box: { x0: number; x1: number; z0: number; z1: number }): boolean {
  for (let k = 1; k < 200; k++) {
    const x = ax + (bx - ax) * k / 200, z = az + (bz - az) * k / 200;
    if (x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1) return true;
  }
  return false;
}

/**
 * Whether a straight sight line from eye to target is clear: above the ground (plus snow) all the way, not through the cafe
 * building (except through the bay glass when `throughBay`), not through a tree trunk or a screen shrub.
 */
export function lineClear(g: Ground, eye: Eye, t: Target, opts: { snow?: number; throughBay?: boolean; ignoreBuilding?: boolean; trunks?: [number, number, number][] } = {}): boolean {
  const cfg = g.cfg, b = cfg.cafe.building;
  const snow = opts.snow ?? 0;
  const steps = 90;
  for (let k = 1; k < steps; k++) {
    const f = k / steps;
    const x = eye.x + (t.x - eye.x) * f, z = eye.z + (t.z - eye.z) * f, y = eye.y + (t.y - eye.y) * f;
    const onDeck = x >= cfg.cafe.deck.x0 && x <= cfg.cafe.deck.x1 && z >= cfg.cafe.deck.z0 && z <= cfg.cafe.deck.z1;
    const inside = x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
    if (inside) continue; // walls are checked below; the floor inside is level 0
    const floor = onDeck ? cfg.cafe.deck.level + cfg.cafe.toe * (x > cfg.cafe.deck.x1 - 0.05 ? 1 : 0) : groundAt(g, x, z) + snow;
    if (y < floor) return false;
  }
  if (!opts.throughBay && segmentHitsBox(eye.x, eye.z, t.x, t.z, b) && !(eye.x > b.x0 && eye.x < b.x1 && eye.z > b.z0 && eye.z < b.z1)) return false;
  if (opts.throughBay && !opts.ignoreBuilding) {
    // the sight line must leave the building through the east wall's bay glass, above the sill
    const xw = b.x1;
    if (t.x <= xw) return false;
    const f = (xw - eye.x) / (t.x - eye.x);
    const zw = eye.z + (t.z - eye.z) * f, yw = eye.y + (t.y - eye.y) * f;
    const g0 = bayZ(cfg, cfg.cafe.bayGlassV[0]), g1 = bayZ(cfg, cfg.cafe.bayGlassV[1]);
    if (zw < g0 || zw > g1 || yw < cfg.cafe.sill) return false;
  }
  for (const [sx, sz, r] of cfg.cafe.screen) if (segDist(eye, t, sx, sz) < r && t.z < sz) return false;
  for (const [tx, tz, r] of opts.trunks ?? []) if (segDist(eye, t, tx, tz) < r) return false;
  return true;
}

function segDist(a: { x: number; z: number }, b: { x: number; z: number }, x: number, z: number): number {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz));
}

/** Tree trunks from the vegetation slots (radius grows with scale); canopies start above eye height and are ignored. */
export const trunks = (cfg: StreamConfig): [number, number, number][] => cfg.vegetation_slots.map((v) => [v.x, v.z, 0.35 * v.scale]);

/** Points across the bridge deck (centreline, a little above the boards) and the sign's face corners and centre. */
export function bridgeTargets(cfg: StreamConfig, count = 13, snow = 0): Target[] {
  const b = cfg.bridge, x0 = b.x0 + 0.3, x1 = b.x1 - 0.3; // the span, not the abutments buried in the banks
  return Array.from({ length: count }, (_, k) => ({ x: x0 + (x1 - x0) * k / (count - 1), z: b.z, y: b.deck + 0.05 + snow }));
}
export function signTargets(cfg: StreamConfig): Target[] {
  const s = cfg.sign, c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
  const hw = s.width / 2 - 0.05, hh = s.height / 2 - 0.05;
  return [[0, 0], [-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]].map(([u, v]) => ({ x: s.x + u * c, z: s.z - u * sn, y: s.y + v }));
}

export interface BridgeView { seat: string; deck: number; sign: number; signFacing: number; /** bay seats: deck share with the cafe walls ignored (what the stream side keeps clear) */ deckOutside: number }

/**
 * bridge_in_view(): from every balcony seat, the share of the bridge deck (13 points across) and of the sign face (centre and
 * four corners) in clear view, and the angle (degrees) between the sign's face normal and the direction to the seat.
 */
export function bridgeInView(g: Ground, opts: { snow?: number } = {}): BridgeView[] {
  const cfg = g.cfg, c = cfg.cafe;
  const tr = trunks(cfg);
  const deck = bridgeTargets(cfg, 13, opts.snow ?? 0), sign = signTargets(cfg);
  const seats: { seat: string; eye: Eye; bay: boolean }[] = [
    ...c.deckSeats.map(([x, z], i) => ({ seat: `balcony ${i + 1}`, eye: { x, z, y: c.deck.level + c.eye }, bay: false })),
    ...c.bayV.map((v, i) => ({ seat: `bay ${i + 1}`, eye: { x: bayX(cfg, c.bayU), z: bayZ(cfg, v), y: c.eye }, bay: true })),
  ];
  return seats.map(({ seat, eye, bay }) => {
    const see = (t: Target) => lineClear(g, eye, t, { snow: opts.snow, throughBay: bay, trunks: tr });
    const nx = Math.sin(cfg.sign.yaw), nz = Math.cos(cfg.sign.yaw);
    const dx = eye.x - cfg.sign.x, dz = eye.z - cfg.sign.z, dl = Math.hypot(dx, dz);
    return {
      seat,
      deck: deck.filter(see).length / deck.length,
      deckOutside: deck.filter((t) => lineClear(g, eye, t, { snow: opts.snow, throughBay: bay, ignoreBuilding: true, trunks: tr })).length / deck.length,
      sign: sign.filter(see).length / sign.length,
      signFacing: (Math.acos((nx * dx + nz * dz) / dl) * 180) / Math.PI,
    };
  });
}
