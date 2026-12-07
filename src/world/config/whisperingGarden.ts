/**
 * The Whispering Garden: config parsing and pure geometry (no three.js), so the layout, colliders, anchors and the quiet
 * zone can be tested and used by V04 without drawing anything.
 *
 * Frames: the garden's LOCAL frame has its origin at the layout centre and +z towards the valley (the open side). In the
 * town the garden stands at `at = { x, z, rotY }`: world = at + R(rotY) * local, the same rotation as three.js
 * `rotation.y` (local +z goes to (sin rotY, cos rotY)). A slot's `rot` (degrees) turns its front (+z) the same way.
 */
import raw from './whisperingGarden.json';

export type SeatKind = 'stone_seat' | 'sheltered_bench';
export type BenchStyle = 'log' | 'slate_roof' | 'carved_back' | 'plank_back';
export interface Seat {
  kind: SeatKind; x: number; z: number; rot: number;
  style?: BenchStyle; length?: number; shape?: number; size?: [number, number, number]; blanket?: 'folded' | 'draped';
}
export interface Lantern { id: string; x: number; z: number; mount: 'crook' | 'post' | 'stone' | 'ground'; height: number; rot: number; glow: number }
export interface PlantSpot { item: string; x: number; z: number; rot?: number; scale?: number; slot?: string }
export interface GardenConfig {
  name: string; nameHi: string; nameHiAlternative: string; layoutCentre: [number, number];
  zone: { zoneTags: string[]; quietZone: boolean; musicAllowance: number; soundAllowance: number; centre: [number, number]; radius: [number, number] };
  storyteller: { x: number; z: number; rot: number; style: string; shawl: boolean; lantern: { dx: number; dz: number } };
  seats: Seat[]; lanterns: Lantern[];
  lightSource: { lantern: string; y: number; color: string; intensity: number; distance: number; decay: number };
  plants: PlantSpot[];
  edge: { kind: string; centre: [number, number]; radius: number; fromDeg: number; toDeg: number; height: number; width: number; seed: number };
  entrance: { from: [number, number]; via: [number, number]; to: [number, number]; width: number };
  footprints: { seed: number; trails: { points: [number, number][] }[] };
  teaStone: { x: number; z: number; rot: number; size: [number, number, number]; thermos: boolean; cups: number };
  basket: { x: number; z: number; rot: number; cones: number };
  pots: { x: number; z: number; width: number; plant?: string }[];
  platform: { height: number; rug: boolean };
  stonesExposed: { x: number; z: number; s: number; rot: number }[];
  ground: { drifts: boolean; trodden: boolean; footprints: boolean };
  firewood: { x: number; z: number; rot: number };
  stool: { x: number; z: number; rot: number; book: boolean };
  chimes: { tree: string; dx: number; dz: number; y: number; stringTop: number };
  angithi: AngithiConfig;
  groundMasks: { x0: number; z0: number; size: number; px: number; files: string[] };
  route: { lines: [number, number][][]; perimeter: { centre: [number, number]; radius: number; fromDeg: number; toDeg: number } };
  sign: { x: number; z: number; rot: number; width: number; height: number; postHeight: number; variant: string; textures: Record<string, string> };
  snowfall: { count: number; size: number; speed: number; radius: number };
  lod: { farDistance: number; hysteresis: number };
}

/** The PROPOSED angithi (low iron brazier) and its two low seats; switchable (garden.angithi), not an approved placement. */
export interface AngithiConfig {
  proposed: boolean; defaultOn: boolean; x: number; z: number; rot: number;
  seats: { kind: 'stump' | 'stool'; x: number; z: number; rot: number; blanket: 'folded' | 'draped' }[];
  light: { y: number; color: string; intensity: number; distance: number; decay: number };
}

/** A slot as drawn in docs/layout/proposal/drawing_plan.json (`whisperingGarden.slots`, world metres, rot in degrees). */
export interface LayoutSlot { kind: string; x: number; z: number; rot?: number }
export interface Placement { x: number; z: number; rotY: number }

const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

/** Problems with a garden config (empty = valid). */
export function gardenErrors(c: unknown): string[] {
  const e: string[] = [];
  const g = c as Partial<GardenConfig>;
  if (!g || typeof g !== 'object') return ['config is not an object'];
  if (!g.zone || g.zone.musicAllowance !== 0 || !g.zone.zoneTags?.includes('quiet')) e.push('zone must be tagged quiet with musicAllowance 0');
  if (!g.storyteller || !finite(g.storyteller.x) || !finite(g.storyteller.z)) e.push('storyteller chair missing');
  if (!Array.isArray(g.seats) || g.seats.length < 3) e.push('at least 3 seats');
  for (const [i, s] of (g.seats ?? []).entries()) {
    if (!finite(s.x) || !finite(s.z) || !finite(s.rot)) e.push(`seat ${i}: x, z, rot must be numbers`);
    if (s.kind !== 'stone_seat' && s.kind !== 'sheltered_bench') e.push(`seat ${i}: unknown kind ${String(s.kind)}`);
    if (s.kind === 'sheltered_bench' && !['log', 'slate_roof', 'carved_back', 'plank_back'].includes(s.style ?? '')) e.push(`seat ${i}: unknown bench style ${String(s.style)}`);
  }
  for (const [i, l] of (g.lanterns ?? []).entries()) if (!finite(l.x) || !finite(l.z) || !(l.glow >= 0 && l.glow <= 1.5)) e.push(`lantern ${i}: bad position or glow`);
  if (!g.lightSource || !(g.lanterns ?? []).some((l) => l.id === g.lightSource!.lantern)) e.push('lightSource must name a lantern');
  for (const [i, p] of (g.plants ?? []).entries()) if (typeof p.item !== 'string' || !finite(p.x) || !finite(p.z)) e.push(`plant ${i}: bad entry`);
  return e;
}

export function parseGardenConfig(c: unknown): GardenConfig {
  const errors = gardenErrors(c);
  if (errors.length) throw new Error(`whisperingGarden.json: ${errors.join('; ')}`);
  return c as GardenConfig;
}

export const GARDEN: GardenConfig = parseGardenConfig(raw);
export const DEG = Math.PI / 180;

/* ---------- frames ---------- */

export function localToWorld(lx: number, lz: number, at: Placement): [number, number] {
  const c = Math.cos(at.rotY), s = Math.sin(at.rotY);
  return [at.x + c * lx + s * lz, at.z - s * lx + c * lz];
}
export function worldToLocal(wx: number, wz: number, at: Placement): [number, number] {
  const c = Math.cos(at.rotY), s = Math.sin(at.rotY), dx = wx - at.x, dz = wz - at.z;
  return [c * dx - s * dz, s * dx + c * dz];
}

/** The layout's world slots in the garden's local frame (centre = the layout centre, rotY 0 as drawn). */
export function layoutSlotsToLocal(slots: LayoutSlot[], centre: [number, number] = GARDEN.layoutCentre): LayoutSlot[] {
  return slots.map((s) => ({ ...s, x: +(s.x - centre[0]).toFixed(3), z: +(s.z - centre[1]).toFixed(3) }));
}

/** The resolved garden: the config, with positions taken from layout slots (local frame) where they are given. */
export interface ResolvedGarden { storyteller: GardenConfig['storyteller']; seats: Seat[]; lanterns: Lantern[]; plants: PlantSpot[] }

/**
 * Fills the layout's slots: the n-th bench slot takes the n-th configured bench's style (benches stay each different),
 * stones likewise; lanterns keep their mounts; deodar and snowy-shrub slots take the configured items of that slot kind.
 * Slots beyond the configured ones reuse the styles in turn. Everything without a slot (pines, grass, cones) is kept.
 */
export function resolveGarden(slots?: LayoutSlot[], cfg: GardenConfig = GARDEN): ResolvedGarden {
  if (!slots?.length) return { storyteller: cfg.storyteller, seats: cfg.seats, lanterns: cfg.lanterns, plants: cfg.plants };
  const of = (k: string) => slots.filter((s) => s.kind === k);
  const chair = of('storyteller_chair')[0];
  const storyteller = chair ? { ...cfg.storyteller, x: chair.x, z: chair.z, rot: chair.rot ?? cfg.storyteller.rot } : cfg.storyteller;
  const benches = cfg.seats.filter((s) => s.kind === 'sheltered_bench'), stones = cfg.seats.filter((s) => s.kind === 'stone_seat');
  let b = 0, st = 0;
  const seatSlots = slots.filter((s) => s.kind === 'sheltered_bench' || s.kind === 'stone_seat');
  const seats = seatSlots.length ? seatSlots.map((s) => {
    const base = s.kind === 'sheltered_bench' ? benches[b++ % benches.length] : stones[st++ % stones.length];
    return { ...base, x: s.x, z: s.z, rot: s.rot ?? base.rot };
  }) : cfg.seats;
  const lanternSlots = of('lantern_glow');
  const lanterns = cfg.lanterns.map((l, i) => (lanternSlots[i] ? { ...l, x: lanternSlots[i].x, z: lanternSlots[i].z } : l));
  // pass 2 (7 Dec 2026): the garden's own tree clusters and shrubs replace the layout's 4 tree and 4 shrub slots (the drawn
  // slots stood on the perimeter walk); plants are always the config's, in the garden's frame
  const plants = cfg.plants;
  return { storyteller, seats, lanterns, plants };
}

/* ---------- seats, anchors ---------- */

/** Seat heights; the chair stands on the storytelling corner's 10 cm platform and has a cushion. */
export const SEAT_HEIGHT = { bench: 0.45, stone: 0.42, chair: 0.62 };

/** Sitting spots of one seat (local): benches give 2 or 3 along their length, stones 1. y = seat height. */
export function sitSpots(s: Seat): { x: number; y: number; z: number; facing: number }[] {
  const r = s.rot * DEG, ax = Math.cos(r), az = -Math.sin(r); // along the bench (its local +x)
  if (s.kind === 'stone_seat') return [{ x: s.x, y: s.size?.[1] ?? SEAT_HEIGHT.stone, z: s.z, facing: r }];
  const len = s.length ?? 1.5, n = len >= 1.5 && s.style !== 'log' ? 3 : 2, step = len / n;
  return Array.from({ length: n }, (_, i) => {
    const t = -len / 2 + step * (i + 0.5);
    // a little forward of the bench centre line, where the hips are
    return { x: s.x + ax * t + Math.sin(r) * 0.05, y: SEAT_HEIGHT.bench, z: s.z + az * t + Math.cos(r) * 0.05, facing: r };
  });
}

export interface Anchor { id: string; x: number; y: number; z: number; facing: number }
export interface GardenAnchors {
  storyteller_seat: Anchor; listener_seats: Anchor[]; seats: Anchor[];
  /** Only with the angithi on: its brazier (fire_point) and the two low seats around it. */
  angithi_seats: Anchor[]; fire_point: Anchor | null;
  sound_quiet_zone: { kind: 'ellipse'; x: number; z: number; rx: number; rz: number; rotY: number; zoneTags: string[]; musicAllowance: number; soundAllowance: number };
}

/** Anchors in the local frame, or in the world when `at` is given. `facing` is a heading like rotation.y. */
export function gardenAnchors(at?: Placement, g: ResolvedGarden = resolveGarden(), cfg: GardenConfig = GARDEN, opts: { angithi?: boolean } = {}): GardenAnchors {
  const put = (id: string, x: number, y: number, z: number, facing: number): Anchor => {
    if (!at) return { id, x, y, z, facing };
    const [wx, wz] = localToWorld(x, z, at);
    return { id, x: wx, y, z: wz, facing: facing + at.rotY };
  };
  const st = g.storyteller;
  const storyteller_seat = put('storyteller_seat', st.x, SEAT_HEIGHT.chair, st.z, st.rot * DEG);
  const listener_seats = g.seats.flatMap((s, i) => sitSpots(s).map((p, j) => put(`listener_${i}_${j}`, p.x, p.y, p.z, p.facing)));
  const [zx, zz] = at ? localToWorld(cfg.zone.centre[0], cfg.zone.centre[1], at) : cfg.zone.centre;
  const a = cfg.angithi, on = !!opts.angithi;
  const angithi_seats = on ? a.seats.map((s, i) => put(`angithi_seat_${i}`, s.x, s.kind === 'stump' ? 0.4 : 0.42, s.z,
    Math.atan2(a.x - s.x, a.z - s.z))) : [];
  return {
    storyteller_seat, listener_seats, seats: [storyteller_seat, ...listener_seats, ...angithi_seats], angithi_seats,
    fire_point: on ? put('fire_point', a.x, 0.3, a.z, 0) : null,
    sound_quiet_zone: { kind: 'ellipse', x: zx, z: zz, rx: cfg.zone.radius[0], rz: cfg.zone.radius[1], rotY: at?.rotY ?? 0,
      zoneTags: cfg.zone.zoneTags, musicAllowance: cfg.zone.musicAllowance, soundAllowance: cfg.zone.soundAllowance },
  };
}

/** Inside the quiet ellipse (world point, garden placed at `at`). */
export function inQuietZone(wx: number, wz: number, at: Placement, cfg: GardenConfig = GARDEN): boolean {
  const [lx, lz] = worldToLocal(wx, wz, at);
  const dx = (lx - cfg.zone.centre[0]) / cfg.zone.radius[0], dz = (lz - cfg.zone.centre[1]) / cfg.zone.radius[1];
  return dx * dx + dz * dz <= 1;
}

/** The one light source the garden declares (data only, for the town's light pool). World when `at` is given. */
export function gardenLightSource(at?: Placement, g: ResolvedGarden = resolveGarden(), cfg: GardenConfig = GARDEN, opts: { angithi?: boolean } = {}) {
  if (opts.angithi) {
    // with the angithi on, its fire is the garden's one light source (still data only)
    const a = cfg.angithi, [x, z] = at ? localToWorld(a.x, a.z, at) : [a.x, a.z];
    return { id: 'whispering-garden', x, y: a.light.y, z, color: a.light.color, intensity: a.light.intensity, distance: a.light.distance, decay: a.light.decay };
  }
  const l = g.lanterns.find((x) => x.id === cfg.lightSource.lantern) ?? g.lanterns[0];
  const [x, z] = at ? localToWorld(l.x, l.z, at) : [l.x, l.z];
  const { color, intensity, distance, decay, y } = cfg.lightSource;
  return { id: 'whispering-garden', x, y, z, color, intensity, distance, decay };
}

/* ---------- irregularity (the semicircle must never be a symmetric ring) ---------- */

/** Each seat's bearing (degrees) and distance from the storyteller's chair, in seat order. */
export function seatPolar(g: ResolvedGarden = resolveGarden()): { angle: number; dist: number }[] {
  return g.seats.map((s) => ({ angle: Math.atan2(s.x - g.storyteller.x, s.z - g.storyteller.z) / DEG, dist: Math.hypot(s.x - g.storyteller.x, s.z - g.storyteller.z) }));
}

/** Angular steps and spacings between neighbouring seats, and whether any two neighbouring steps repeat. */
export function irregularity(g: ResolvedGarden = resolveGarden(), tolerance = { deg: 1, m: 0.05 }) {
  const polar = seatPolar(g);
  const wrap = (d: number) => ((d + 540) % 360) - 180;
  const steps = polar.slice(1).map((p, i) => wrap(p.angle - polar[i].angle));
  const gaps = g.seats.slice(1).map((s, i) => Math.hypot(s.x - g.seats[i].x, s.z - g.seats[i].z));
  const rots = g.seats.slice(1).map((s, i) => s.rot - g.seats[i].rot);
  const repeats = (a: number[], tol: number) => a.slice(1).some((v, i) => Math.abs(v - a[i]) < tol);
  return { steps, gaps, rots, distances: polar.map((p) => p.dist),
    repeatedStep: repeats(steps, tolerance.deg), repeatedGap: repeats(gaps, tolerance.m), repeatedRot: repeats(rots, tolerance.deg) };
}

/* ---------- colliders ---------- */

export type Collider =
  | { kind: 'box'; id: string; x: number; z: number; hx: number; hz: number; rot: number }
  | { kind: 'circle'; id: string; x: number; z: number; r: number };

/** Benches' and the chair's footprint depth (local, metres). Roof posts sit inside it. */
export const BENCH_DEPTH = { log: 0.42, slate_roof: 0.74, carved_back: 0.56, plank_back: 0.56 } as const;

/** Edge stones as boxes along the arc (local). */
export function edgeSegments(cfg: GardenConfig = GARDEN): { x: number; z: number; rot: number; len: number }[] {
  const e = cfg.edge, a0 = e.fromDeg * DEG, a1 = e.toDeg * DEG, n = Math.max(2, Math.ceil(((a1 - a0) * e.radius) / 1.2));
  return Array.from({ length: n }, (_, i) => {
    const a = a0 + ((i + 0.5) / n) * (a1 - a0);
    return { x: e.centre[0] + e.radius * Math.sin(a), z: e.centre[1] + e.radius * Math.cos(a), rot: a, len: ((a1 - a0) * e.radius) / n };
  });
}

/** Everything solid, in the local frame. Rotations (radians) as three.js rotation.y. */
export function colliders(g: ResolvedGarden = resolveGarden(), cfg: GardenConfig = GARDEN, opts: { angithi?: boolean } = {}): Collider[] {
  const out: Collider[] = [];
  const st = g.storyteller;
  out.push({ kind: 'box', id: 'storyteller_chair', x: st.x, z: st.z, hx: 0.36, hz: 0.33, rot: st.rot * DEG });
  g.seats.forEach((s, i) => {
    if (s.kind === 'stone_seat') out.push({ kind: 'circle', id: `stone_${i}`, x: s.x, z: s.z, r: Math.max(s.size?.[0] ?? 0.6, s.size?.[2] ?? 0.5) / 2 });
    else out.push({ kind: 'box', id: `bench_${i}`, x: s.x, z: s.z, hx: (s.length ?? 1.5) / 2 + (s.style === 'slate_roof' ? 0.12 : 0.08), hz: BENCH_DEPTH[s.style ?? 'plank_back'] / 2, rot: s.rot * DEG });
  });
  for (const l of g.lanterns) if (l.mount !== 'ground') out.push({ kind: 'circle', id: `lantern_${l.id}`, x: l.x, z: l.z, r: l.mount === 'stone' ? 0.3 : 0.12 });
  const t = cfg.teaStone;
  for (const [i, p] of cfg.pots.entries()) out.push({ kind: 'circle', id: `pot_${i}`, x: p.x, z: p.z, r: p.width / 2 + 0.02 });
  // (no colliders on small decor: the cone bowl, cones, flowers, debris, stones under 30 cm, grass, the book, ground lanterns)
  out.push({ kind: 'box', id: 'firewood', x: cfg.firewood.x, z: cfg.firewood.z, hx: 0.36, hz: 0.24, rot: cfg.firewood.rot * DEG });
  out.push({ kind: 'circle', id: 'stool', x: cfg.stool.x, z: cfg.stool.z, r: 0.17 });
  if (opts.angithi) {
    out.push({ kind: 'circle', id: 'angithi', x: cfg.angithi.x, z: cfg.angithi.z, r: 0.36 });
    for (const [i, s] of cfg.angithi.seats.entries()) out.push({ kind: 'circle', id: `angithi_seat_${i}`, x: s.x, z: s.z, r: 0.22 });
  }
  out.push({ kind: 'box', id: 'tea_stone', x: t.x, z: t.z, hx: t.size[0] / 2, hz: t.size[2] / 2, rot: t.rot * DEG });
  const sg = cfg.sign, sr = sg.rot * DEG;
  for (const side of [-1, 1]) {
    const dx = Math.cos(sr) * side * (sg.width / 2 - 0.05), dz = -Math.sin(sr) * side * (sg.width / 2 - 0.05);
    out.push({ kind: 'circle', id: `sign_post_${side < 0 ? 'l' : 'r'}`, x: sg.x + dx, z: sg.z + dz, r: 0.08 });
  }
  edgeSegments(cfg).forEach((s, i) => out.push({ kind: 'box', id: `edge_${i}`, x: s.x, z: s.z, hx: s.len / 2, hz: cfg.edge.width / 2, rot: s.rot }));
  for (const p of g.plants) {
    const big = /^(deodar|bluepine|chinar|willow|cherry|harsingar_(small|mature)|poplar)/.test(p.item);
    // trunks only (a walker passes under the crown); shrubs by their real spread
    if (big) out.push({ kind: 'circle', id: `trunk_${p.item}`, x: p.x, z: p.z, r: (/^(deodar|chinar)/.test(p.item) ? 0.42 : /^bluepine/.test(p.item) ? 0.32 : 0.2) * Math.max(0.7, p.scale ?? 1) });
    else if (/^(sarcococca|shrub|cotoneaster|viburnum|rose)_|^buransh/.test(p.item)) out.push({ kind: 'circle', id: `shrub_${p.item}`, x: p.x, z: p.z, r: /mound|small|low|spreading/.test(p.item) ? 0.32 : 0.45 });
  }
  return out;
}

/** Is a circle of radius r at local (lx, lz) touching a collider? Exact for rotated boxes. */
export function blockedLocal(lx: number, lz: number, r = 0.3, list: Collider[] = COLLIDERS): boolean {
  for (const c of list) {
    if (c.kind === 'circle') { if (Math.hypot(lx - c.x, lz - c.z) < c.r + r) return true; continue; }
    // into the box's own frame (inverse of rotation.y), then the closest point of the box
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot), dx = lx - c.x, dz = lz - c.z;
    const bx = cs * dx - sn * dz, bz = sn * dx + cs * dz;
    const qx = Math.max(-c.hx, Math.min(c.hx, bx)), qz = Math.max(-c.hz, Math.min(c.hz, bz));
    if (Math.hypot(bx - qx, bz - qz) < r) return true;
  }
  return false;
}

/** World test for the town's walker: the garden placed at `at` (any rotation). */
export function blockedWorld(wx: number, wz: number, at: Placement, r = 0.3, list: Collider[] = COLLIDERS): boolean {
  const [lx, lz] = worldToLocal(wx, wz, at);
  return blockedLocal(lx, lz, r, list);
}

export const COLLIDERS = colliders();
/** The colliders with the proposed angithi and its seats (when the toggle is on). */
export const COLLIDERS_ANGITHI = colliders(resolveGarden(), GARDEN, { angithi: true });

/** The garden's plants as vegetation-library placements (local frame, rot in radians) for the town's own field. */
export function gardenPlants(slots?: LayoutSlot[]) {
  return resolveGarden(slots).plants.map((p) => ({ item: p.item, x: p.x, z: p.z, rot: (p.rot ?? 0) * DEG, scale: p.scale ?? 1 }));
}

/* ---------- the walking route (pass 2): 1.8-2 m clear from the entrance round the seating, chair, angithi and perimeter ---------- */

/** The route's polylines (local): the entrance, the inner loop in front of the seats, the perimeter walk outside the edge. */
export function routeLines(cfg: GardenConfig = GARDEN): [number, number][][] {
  const pr = cfg.route.perimeter, n = 40;
  const arc: [number, number][] = Array.from({ length: n + 1 }, (_, i) => {
    const a = (pr.fromDeg + (i / n) * (pr.toDeg - pr.fromDeg)) * DEG;
    return [pr.centre[0] + pr.radius * Math.sin(a), pr.centre[1] + pr.radius * Math.cos(a)];
  });
  return [...cfg.route.lines, arc];
}

function segDist(x: number, z: number, a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0;
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}

/** Distance from a point to the route (local). */
export function routeDistance(x: number, z: number, cfg: GardenConfig = GARDEN): number {
  let d = Infinity;
  for (const line of routeLines(cfg)) for (let i = 1; i < line.length; i++) d = Math.min(d, segDist(x, z, line[i - 1], line[i]));
  return d;
}

/** Distance from a point to the nearest collider's edge (local). */
export function colliderClearance(x: number, z: number, list: Collider[] = COLLIDERS): number {
  let d = Infinity;
  for (const c of list) {
    if (c.kind === 'circle') { d = Math.min(d, Math.hypot(x - c.x, z - c.z) - c.r); continue; }
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot), dx = x - c.x, dz = z - c.z;
    const bx = Math.abs(cs * dx - sn * dz) - c.hx, bz = Math.abs(sn * dx + cs * dz) - c.hz;
    d = Math.min(d, Math.hypot(Math.max(bx, 0), Math.max(bz, 0)) + Math.min(Math.max(bx, bz), 0));
  }
  return d;
}

/** The narrowest clear width along the route (twice the smallest clearance, sampled every 10 cm), and where it is. */
export function routeWidth(list: Collider[] = COLLIDERS, cfg: GardenConfig = GARDEN): { width: number; at: [number, number] } {
  let best = { width: Infinity, at: [0, 0] as [number, number] };
  for (const line of routeLines(cfg)) for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1));
    for (let k = 0; k <= n; k++) {
      const x = a[0] + (b[0] - a[0]) * (k / n), z = a[1] + (b[1] - a[1]) * (k / n), w = 2 * colliderClearance(x, z, list);
      if (w < best.width) best = { width: w, at: [x, z] };
    }
  }
  return best;
}
