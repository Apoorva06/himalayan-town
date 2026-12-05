/**
 * Quick travel: arrival anchors (pure functions, no three.js, no React).
 * An anchor stands relative to a frame (a building, a named place, or a landmark registered at runtime), so arrival
 * points follow a building when the placement tool moves or turns it.
 */
import { DEG } from '../town/layout';

/** A frame: position in metres, rotationY in degrees (three.js convention: local +z = the front). */
export interface Frame { x: number; z: number; rotationY: number; footprint?: { w: number; d: number } }

export interface AnchorSpec {
  /** 'building:<id>' | 'place:<name>[|<alt>…]' | 'landmark:<id>' */
  frame: string;
  /** local [x, z] to stand at */
  stand?: [number, number];
  /** local [x, z] to look at (default: the frame's origin) */
  look?: [number, number];
  /** stand this many metres in front of the footprint's front edge (buildings), facing it */
  front?: number;
}

export interface Destination {
  id: string;
  en: string;
  hi: string;
  icon: string;
  hidden?: boolean;
  discoverRadius?: number;
  activity?: string;
  anchor: AnchorSpec;
  fallback?: FallbackFrame;
}

/** A fallback frame; with 'of' (a frame reference), x, z and rotationY are local to that frame (e.g. beside the stage). */
export type FallbackFrame = Frame & { of?: string };

/** What frames resolve against: the live buildings, the named places and the runtime landmarks. */
export interface TravelWorld {
  buildings: Record<string, Frame>;
  places: Record<string, Frame>;
  landmarks: Record<string, Frame>;
}

/** A resolved arrival: where to stand, what to look at, and the heading that faces it. */
export interface Arrival { x: number; z: number; lookX: number; lookZ: number; heading: number }

/** Local (x, z) to world for a frame (same maths as layout.toWorld). */
export function frameToWorld(f: Frame, lx: number, lz: number): { x: number; z: number } {
  const r = f.rotationY * DEG, c = Math.cos(r), s = Math.sin(r);
  return { x: f.x + lx * c + lz * s, z: f.z - lx * s + lz * c };
}

/** The player's heading (movement = sin h, cos h) that faces from (x, z) towards (tx, tz). */
export function headingTo(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(tx - x, tz - z);
}

/** The frame an anchor stands in (null when neither the frame nor a fallback is known). */
export function resolveFrame(spec: AnchorSpec, world: TravelWorld, fb?: FallbackFrame): Frame | null {
  let fallback: Frame | undefined = fb;
  if (fb?.of) {
    const base = resolveFrame({ frame: fb.of }, world);
    if (!base) fallback = undefined;
    else { const p = frameToWorld(base, fb.x, fb.z); fallback = { x: p.x, z: p.z, rotationY: base.rotationY + fb.rotationY }; }
  }
  const [kind, rest = ''] = spec.frame.split(/:(.*)/s, 2) as [string, string?];
  if (kind === 'building') return world.buildings[rest] ?? fallback ?? null;
  if (kind === 'landmark') return world.landmarks[rest] ?? fallback ?? null;
  if (kind === 'place') {
    for (const name of rest.split('|')) if (world.places[name.trim()]) return world.places[name.trim()];
    return fallback ?? null;
  }
  return fallback ?? null;
}

/** Where a destination's visitor stands and looks (before the free-spot nudge). */
export function resolveArrival(dest: Pick<Destination, 'anchor' | 'fallback'>, world: TravelWorld): Arrival | null {
  const f = resolveFrame(dest.anchor, world, dest.fallback);
  if (!f) return null;
  const a = dest.anchor;
  const standLocal: [number, number] = a.front !== undefined ? [0, (f.footprint?.d ?? 0) / 2 + a.front] : a.stand ?? [0, 0];
  const lookLocal: [number, number] = a.look ?? [0, 0];
  const s = frameToWorld(f, standLocal[0], standLocal[1]);
  const l = frameToWorld(f, lookLocal[0], lookLocal[1]);
  return { x: s.x, z: s.z, lookX: l.x, lookZ: l.z, heading: headingTo(s.x, s.z, l.x, l.z) };
}

/**
 * The nearest free spot to (x, z): the point itself if free, else rings of candidates every `step` metres out to `maxR`,
 * nearest first; on each ring, points nearer the look target win ties (the visitor still faces the place). null = none.
 */
export function findFreeSpot(
  x: number, z: number, blocked: (x: number, z: number) => boolean,
  opts: { step?: number; maxR?: number; lookX?: number; lookZ?: number } = {},
): { x: number; z: number } | null {
  if (!blocked(x, z)) return { x, z };
  const step = opts.step ?? 0.4, maxR = opts.maxR ?? 8;
  for (let r = step; r <= maxR + 1e-9; r += step) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / step));
    const ring: { x: number; z: number; d: number }[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const d = opts.lookX === undefined ? 0 : Math.hypot(px - opts.lookX, pz - (opts.lookZ ?? 0));
      ring.push({ x: px, z: pz, d });
    }
    ring.sort((p, q) => p.d - q.d);
    for (const p of ring) if (!blocked(p.x, p.z)) return { x: p.x, z: p.z };
  }
  return null;
}

/** A resolved arrival moved onto a free spot, re-facing the look point. null = no free spot near. */
export function placeArrival(a: Arrival, blocked: (x: number, z: number) => boolean, maxR = 8): Arrival | null {
  const p = findFreeSpot(a.x, a.z, blocked, { maxR, lookX: a.lookX, lookZ: a.lookZ });
  if (!p) return null;
  return { ...a, x: p.x, z: p.z, heading: headingTo(p.x, p.z, a.lookX, a.lookZ) };
}
