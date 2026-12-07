/**
 * The shared bonfire system's data (src/world/config/bonfires.json) turned into world-space layout: the fire, its seats with
 * stable ids, approach points, colliders, props, lanterns and vegetation placements. Pure functions only (no three.js
 * scene, no window): the unit tests run them in node.
 *
 * Conventions: town metres, x east, z south. A bearing (degrees) is measured from +z towards +x, so the direction of
 * bearing b is (sin b, cos b), which is also how the player's heading and three.js rotation.y work (local +z forward).
 */
import data from '../config/bonfires.json';
import vegCatalogue from '../config/vegetation/catalogue.json';
import clearingTreesData from '../config/bonfireClearingTrees.json';

export type Quality = 'low' | 'medium' | 'high';
export type Variant = 'current' | 'suggested';
export type SeatKind = 'bench' | 'log' | 'halfLog' | 'stone';

export interface FireParams {
  ringDiameter: number; ringStones: number; stoneSize: [number, number];
  logs: number; logLength: [number, number]; logRadius: [number, number];
  /** thick extra logs thrown on (main), partly burnt logs lying flat underneath, how dark the stones' inner faces are */
  extraLogs?: number; underLogs?: number; sootStrength?: number;
  flameHeight: number; flameWidth: number; flameIntensity: number; tongues: number;
  emberDensity: number; sparkRate: number; smokeDensity: number; windInfluence: number;
  coalRadius: number; ashRadius: number;
}
export interface LightParams { intensity: number; range: number; decay: number; height: number; colour: string; flicker: number; poolRadius: number; poolStrength: number }
export interface AudioParams {
  bedGainDb: number; crackleGainDb: number; popGainDb: number; refDistance: number; rolloff: number; maxDistance: number;
  cracklesPerSecond: number; pops: [number, number]; settle: [number, number]; hiss: [number, number]; wind?: boolean; water?: boolean;
}
export interface SeatingDef { id: string; kind: SeatKind; a: number; r: number; length?: number; height: number; seats: number; blanket?: 'kullu' | 'gaddi'; moss?: boolean }
export interface Polar { a: number; r: number }
export interface FireDef {
  id: string; name: string; purpose: 'gather' | 'stay';
  anchor: Record<Variant, [number, number] | null>;
  approachYaw: Record<Variant, number>;
  fire: FireParams; light: LightParams; audio: AudioParams;
  ground: { radius: number; bareRadius: number; trampledRadius: number; preset: string; trail: string };
  seating: SeatingDef[];
  stack: (Polar & { rows: number; length: number }) | null;
  branches: (Polar & { length: number })[];
  lanterns: Polar[];
  approach: { width: number; length: number; bend: number };
  /** billboard: always drawn as the library's baked picture (the back row behind the fire; performance, 7 Dec 2026) */
  vegetation: (Polar & { item: string; scale: number; billboard?: boolean })[];
  clearTrees: number;
  keepClear?: { id: string; x: number; z: number; r: number }[];
  minWaterDistance?: number;
}
export interface Tier { flameSheets: number; embers: number; sparks: number; smoke: number; drawDistance: number; effectsDistance: number; propsDistance: number; groundDetail: 'high' | 'low' }

export const BONFIRES = data as unknown as { tiers: Record<Quality, Tier>; fires: FireDef[] };
export const fireDef = (id: string): FireDef => {
  const f = BONFIRES.fires.find((x) => x.id === id);
  if (!f) throw new Error(`no bonfire ${id}`);
  return f;
};
export const tierFor = (q: Quality): Tier => BONFIRES.tiers[q];

const DEG = Math.PI / 180;

/** World point at a polar spot round a fire. */
export function polarToWorld(cx: number, cz: number, approachYaw: number, a: number, r: number): { x: number; z: number; bearing: number } {
  const b = (approachYaw + a) * DEG;
  return { x: cx + Math.sin(b) * r, z: cz + Math.cos(b) * r, bearing: b };
}

export interface SeatPose {
  /** stable id: <fire>:<prop>:<n> */
  id: string; fire: string; prop: string; kind: SeatKind;
  /** where the hips rest (world), and the seat top's height above the ground */
  x: number; z: number; height: number;
  /** facing (radians, player heading convention): towards the fire, softened by the prop's own direction */
  heading: number;
  /** where the visitor stands to sit down (in front of the seat, towards the fire) */
  approach: { x: number; z: number };
}
export interface PropPose { def: SeatingDef; x: number; z: number; yaw: number; length: number; depth: number }
export interface OBB { x: number; z: number; hw: number; hd: number; rot: number; rounded?: boolean; top?: number; bottom?: number }
export interface CircleC { x: number; z: number; r: number }

/** Depth (front to back) of each seating kind, metres. */
const DEPTH: Record<SeatKind, number> = { bench: 0.36, log: 0.38, halfLog: 0.34, stone: 0.56 };
/** How far in front of a seat the visitor stands before sitting (metres). */
export const APPROACH_GAP = 0.62;

export interface FireLayout {
  def: FireDef; variant: Variant; x: number; z: number; yaw: number;
  props: PropPose[]; seats: SeatPose[];
  ring: { r: number };
  stack: { x: number; z: number; yaw: number } | null;
  branches: { x: number; z: number; yaw: number; length: number }[];
  lanterns: { x: number; z: number }[];
  /** the approach path from the clearing's edge outwards (polyline, world) */
  path: [number, number][];
  vegetation: { item: string; x: number; z: number; rot: number; scale: number; billboard?: boolean }[];
}

/** A small deterministic hash -> [0, 1). */
export function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function layoutFire(def: FireDef, variant: Variant): FireLayout | null {
  const anchor = def.anchor[variant];
  if (!anchor) return null;
  const [cx, cz] = anchor;
  const yaw = def.approachYaw[variant] ?? 0;
  const props: PropPose[] = def.seating.map((s) => {
    const p = polarToWorld(cx, cz, yaw, s.a, s.r);
    // the prop faces the fire: its local +z points back to the centre; logs and benches a little off-square (hand placed)
    const jitter = (hash01(s.a * 7 + s.r) - 0.5) * 14 * DEG;
    return { def: s, x: p.x, z: p.z, yaw: p.bearing + Math.PI + (s.kind === 'stone' ? 0 : jitter), length: s.kind === 'stone' ? 0.6 : s.length ?? 1.6, depth: DEPTH[s.kind] };
  });
  const seats: SeatPose[] = [];
  for (const p of props) {
    const n = p.def.seats;
    const spacing = n > 1 ? Math.min(0.66, (p.length - 0.2) / n) : 0;
    const ax = Math.cos(p.yaw), az = -Math.sin(p.yaw); // the prop's local +x in world
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); // its front (towards the fire)
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * spacing;
      const x = p.x + ax * off, z = p.z + az * off;
      const toFire = Math.atan2(cx - x, cz - z);
      // facing: halfway between square to the prop and straight at the fire (people turn towards the flames)
      const d = Math.atan2(Math.sin(toFire - p.yaw), Math.cos(toFire - p.yaw));
      const heading = p.yaw + d * 0.6;
      const front = p.depth / 2 + APPROACH_GAP;
      seats.push({
        id: `${def.id}:${p.def.id}:${i + 1}`, fire: def.id, prop: p.def.id, kind: p.def.kind, x, z, height: p.def.height, heading,
        approach: { x: x + fx * front, z: z + fz * front },
      });
    }
  }
  const at = (q: Polar) => polarToWorld(cx, cz, yaw, q.a, q.r);
  const stack = def.stack ? (() => { const p = at(def.stack!); return { x: p.x, z: p.z, yaw: p.bearing + Math.PI / 2 }; })() : null;
  const branches = def.branches.map((b, i) => { const p = at(b); return { x: p.x, z: p.z, yaw: p.bearing + 0.9 + i * 1.3, length: b.length }; });
  const lanterns = def.lanterns.map((l) => { const p = at(l); return { x: p.x, z: p.z }; });
  // the approach: a gently bending line from the clearing's ring of seats out along the approach bearing
  const path: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, r = 2.0 + t * def.approach.length;
    const a = Math.sin(t * Math.PI) * def.approach.bend * (hash01(def.id.length) > 0.5 ? 1 : -1);
    const p = polarToWorld(cx, cz, yaw, a, r);
    path.push([p.x, p.z]);
  }
  const vegetation = def.vegetation.map((v, i) => { const p = at(v); return { item: v.item, x: p.x, z: p.z, rot: hash01(i * 13 + v.a) * Math.PI * 2, scale: v.scale, billboard: v.billboard }; });
  return { def, variant, x: cx, z: cz, yaw: yaw * DEG, props, seats, ring: { r: def.fire.ringDiameter / 2 }, stack, branches, lanterns, path, vegetation };
}

/** The clearing's trees (8 Dec 2026: planted by the shared vegetation pass, not drawn by the bonfire; the ground masks still
 * use them for thin snow and needles under the crowns). */
export interface ClearingTree { item: string; x: number; z: number; rot: number; scale: number; crown: number }
export function clearingTrees(l: FireLayout): ClearingTree[] {
  const f = (clearingTreesData as unknown as { fires: { fire: string; arrangements: Record<string, { trees: ClearingTree[] }> }[] }).fires.find((q) => q.fire === l.def.id);
  return f?.arrangements[l.variant]?.trees ?? [];
}

/** Radius (m) of a vegetation item's trunk or body for walking (from the vegetation catalogue). */
export function vegRadius(item: string): number {
  for (const s of Object.values((vegCatalogue as unknown as { species: Record<string, { items: { id: string; radius: number; archetype: string; height: number }[] }> }).species)) {
    const it = s.items.find((x) => x.id === item);
    if (!it) continue;
    if (it.archetype === 'conifer' || it.archetype === 'broadleaf') return Math.max(0.3, Math.min(0.6, it.height * 0.025));
    if (it.archetype === 'ground') return item.startsWith('moss_boulder') ? Math.max(0.35, it.radius * 0.7) : item.startsWith('moss_stone') ? Math.max(0.2, it.radius * 0.6) : 0;
    return 0;
  }
  return 0;
}
export function vegHeight(item: string): number {
  for (const s of Object.values((vegCatalogue as unknown as { species: Record<string, { items: { id: string; height: number }[] }> }).species)) {
    const it = s.items.find((x) => x.id === item);
    if (it) return it.height;
  }
  return 1;
}

/** Everything that blocks walking (and, with `top`, the camera) at a fire: the fire ring, seats, stones, the stack, trees, rocks. */
export function fireColliders(l: FireLayout): { boxes: OBB[]; circles: CircleC[] } {
  const boxes: OBB[] = [], circles: CircleC[] = [];
  circles.push({ x: l.x, z: l.z, r: l.ring.r + 0.12 });
  for (const p of l.props) {
    if (p.def.kind === 'stone') circles.push({ x: p.x, z: p.z, r: 0.27 });
    else boxes.push({ x: p.x, z: p.z, hw: p.length / 2, hd: p.depth / 2, rot: p.yaw, rounded: true, top: p.def.height + 0.05 });
  }
  if (l.stack) boxes.push({ x: l.stack.x, z: l.stack.z, hw: (l.def.stack!.length) / 2, hd: 0.3, rot: l.stack.yaw, rounded: true, top: 0.9 });
  for (const b of l.branches) boxes.push({ x: b.x, z: b.z, hw: b.length / 2, hd: 0.08, rot: b.yaw, rounded: true, top: 0.2 });
  for (const ln of l.lanterns) circles.push({ x: ln.x, z: ln.z, r: 0.1 });
  for (const v of l.vegetation) {
    const r = vegRadius(v.item) * v.scale;
    if (r <= 0) continue;
    // trees are camera solids too (a rounded square = a circle), so the camera never slides into a trunk on the curve in
    if (v.item.startsWith('deodar')) boxes.push({ x: v.x, z: v.z, hw: r, hd: r, rot: 0, rounded: true, top: vegHeight(v.item) * v.scale });
    else circles.push({ x: v.x, z: v.z, r });
  }
  return { boxes, circles };
}

/** Distance from a point to an oriented box (0 inside), for checks. */
export function obbDist(b: OBB, x: number, z: number): number {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  const dx = x - b.x, dz = z - b.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.hypot(Math.max(Math.abs(lx) - b.hw, 0), Math.max(Math.abs(lz) - b.hd, 0));
}

/** Does a walker of radius `r` at (x, z) touch any of these colliders? */
export function hitsAny(c: { boxes: OBB[]; circles: CircleC[] }, x: number, z: number, r: number): boolean {
  for (const b of c.boxes) if (obbDist(b, x, z) < r) return true;
  for (const k of c.circles) if (Math.hypot(x - k.x, z - k.z) < k.r + r) return true;
  return false;
}

/** Problems with a fire's data (empty = valid). Ranges come from the brief (sizes are proposals, but within these). */
export function validateFire(def: FireDef): string[] {
  const e: string[] = [];
  const f = def.fire;
  const seats = def.seating.reduce((n, s) => n + s.seats, 0);
  const ids = new Set<string>();
  for (const s of def.seating) { if (ids.has(s.id)) e.push(`${def.id}: duplicate seating id ${s.id}`); ids.add(s.id); }
  if (def.purpose === 'gather') {
    if (f.ringDiameter < 1.5 || f.ringDiameter > 1.8) e.push(`${def.id}: fire diameter ${f.ringDiameter} outside 1.5–1.8 m`);
    if (f.flameHeight < 0.8 || f.flameHeight > 1.2) e.push(`${def.id}: flame height ${f.flameHeight} outside 0.8–1.2 m`);
    if (seats < 15 || seats > 20) e.push(`${def.id}: ${seats} seats, want 15–20`);
  } else {
    if (f.ringDiameter < 0.6 || f.ringDiameter > 0.8) e.push(`${def.id}: fire diameter ${f.ringDiameter} outside 0.6–0.8 m`);
    if (f.flameHeight < 0.3 || f.flameHeight > 0.5) e.push(`${def.id}: flame height ${f.flameHeight} outside 0.3–0.5 m`);
    if (seats < 4 || seats > 6) e.push(`${def.id}: ${seats} seats, want 4–6`);
  }
  const kinds = new Set(def.seating.map((s) => s.kind));
  if (!(kinds.has('stone') && (kinds.has('log') || kinds.has('halfLog')) && kinds.has('bench'))) e.push(`${def.id}: seating should mix benches, logs and stones`);
  for (const s of def.seating) if (s.height < 0.3 || s.height > 0.5) e.push(`${def.id}: ${s.id} seat height ${s.height} outside 0.30–0.50 m`);
  for (const k of ['flameIntensity', 'emberDensity', 'smokeDensity', 'windInfluence', 'sparkRate'] as const) if (!(f[k] >= 0)) e.push(`${def.id}: ${k} must be >= 0`);
  if (def.light.range <= 0 || def.light.intensity <= 0) e.push(`${def.id}: light needs intensity and range`);
  if (def.audio.maxDistance <= def.audio.refDistance) e.push(`${def.id}: audio maxDistance must exceed refDistance`);
  return e;
}

/** Seat checks on a laid-out fire: none in the fire, none overlapping another prop, every approach point clear. */
export function checkLayout(l: FireLayout, walkerR = 0.3): string[] {
  const e: string[] = [];
  const col = fireColliders(l);
  for (const p of l.props) {
    const d = Math.hypot(p.x - l.x, p.z - l.z);
    if (d < l.ring.r + 1.0) e.push(`${l.def.id}: ${p.def.id} too close to the fire (${d.toFixed(2)} m)`);
  }
  for (const s of l.seats) {
    if (hitsAny(col, s.approach.x, s.approach.z, walkerR)) e.push(`${s.id}: approach point blocked`);
    const toFire = Math.hypot(s.approach.x - l.x, s.approach.z - l.z);
    if (toFire < l.ring.r + 0.12 + walkerR + 0.05) e.push(`${s.id}: approach point too near the fire`);
  }
  for (let i = 0; i < l.props.length; i++) for (let j = i + 1; j < l.props.length; j++) {
    const a = l.props[i], b = l.props[j];
    if (Math.hypot(a.x - b.x, a.z - b.z) < (Math.max(a.length, a.depth) + Math.max(b.length, b.depth)) / 2 - 0.35) e.push(`${a.def.id} overlaps ${b.def.id}`);
  }
  // the spring's keep-clear spots are in the suggested arrangement's coordinates (the stream is only there)
  for (const k of l.variant === 'suggested' ? l.def.keepClear ?? [] : []) {
    if (Math.hypot(l.x - k.x, l.z - k.z) < k.r + l.ring.r + 1.5) e.push(`${l.def.id}: fire too close to ${k.id}`);
    for (const p of l.props) if (Math.hypot(p.x - k.x, p.z - k.z) < k.r + 0.6) e.push(`${p.def.id} intrudes on ${k.id}`);
  }
  return e;
}

/**
 * The clearing's own trodden paths: from the ring round the fire out to every town path that ends near the clearing
 * (the approach, the back trail), as gentle curves; the configured approach line when no town path comes near.
 */
export function clearingPaths(l: FireLayout, townPaths: { points: [number, number][]; width: number }[]): { points: [number, number][]; width: number; joins: [number, number] | null }[] {
  const reach = l.def.ground.radius + 4;
  const out: { points: [number, number][]; width: number; joins: [number, number] | null }[] = [];
  const start = l.def.purpose === 'gather' ? l.ring.r + 1.6 : l.ring.r + 0.9;
  for (const p of townPaths) {
    for (const end of [p.points[0], p.points[p.points.length - 1]]) {
      const d = Math.hypot(end[0] - l.x, end[1] - l.z);
      if (d > reach || d < start + 1) continue;
      const b = Math.atan2(end[0] - l.x, end[1] - l.z);
      const s: [number, number] = [l.x + Math.sin(b) * start, l.z + Math.cos(b) * start];
      // control point: a little off the straight line, so the path bends like a trodden one
      const side = hash01(end[0] * 3 + end[1]) > 0.5 ? 1 : -1;
      const mx = (s[0] + end[0]) / 2 + Math.cos(b) * side * d * 0.08, mz = (s[1] + end[1]) / 2 - Math.sin(b) * side * d * 0.08;
      const pts: [number, number][] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, u = 1 - t;
        pts.push([u * u * s[0] + 2 * u * t * mx + t * t * end[0], u * u * s[1] + 2 * u * t * mz + t * t * end[1]]);
      }
      out.push({ points: pts, width: Math.min(p.width, l.def.approach.width), joins: end });
    }
  }
  if (!out.length) out.push({ points: l.path, width: l.def.approach.width, joins: null });
  return out;
}
