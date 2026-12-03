import { HOUSES, SHOPS } from '../world/config/town';
import { TREES } from '../world/config/trees';
import { TREE, STAGE, MAIN_FIRE, SMALL_FIRE, SPRING, GATE } from '../world/config/landmarks';

export type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
export type Circle = { x: number; z: number; r: number };

export function boxFor(x: number, z: number, w: number, d: number, rot: number): Box {
  const sideways = Math.abs(Math.sin(rot)) > 0.5;
  const hw = (sideways ? d : w) / 2;
  const hd = (sideways ? w : d) / 2;
  return { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
}

export const BOXES: Box[] = [
  ...HOUSES.map((h) => boxFor(h.position[0], h.position[2], (h.w ?? 6) + 0.4, (h.d ?? 5) + 0.4, h.rotation ?? 0)),
  ...SHOPS.map((s) => boxFor(s.p[0], s.p[2] - 0, 5.2, 4, s.r)),
  boxFor(STAGE.x, STAGE.z, STAGE.w, STAGE.d, STAGE.rotation),
  ...[-GATE.postX, GATE.postX].map((x) => ({ minX: x - GATE.postHalf, maxX: x + GATE.postHalf, minZ: GATE.z - GATE.postHalf, maxZ: GATE.z + GATE.postHalf })),
];

export const CIRCLES: Circle[] = [
  ...[TREE, MAIN_FIRE, SMALL_FIRE, SPRING].map((c) => ({ x: c.x, z: c.z, r: c.collisionRadius })),
  ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s })),
];

export const BOUNDS = { minX: -62, maxX: 62, minZ: -82, maxZ: 60 };
export const PLAYER_R = 0.45;

/** An oriented footprint (V04: buildings at organic angles): centre, half sizes along the building's own axes, yaw in radians
 * (three.js rotation.y). rounded = blocked by the exact distance (corners are rounded, so the player slides round them). */
export type OrientedBox = { x: number; z: number; hw: number; hd: number; rot: number; rounded?: boolean };

/** Distance from a point to an oriented box (0 inside). */
export function obbDistance(b: OrientedBox, x: number, z: number): number {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  const dx = x - b.x, dz = z - b.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const ox = Math.max(Math.abs(lx) - b.hw, 0), oz = Math.max(Math.abs(lz) - b.hd, 0);
  return Math.hypot(ox, oz);
}

/** Whether a circle of radius r at (x, z) touches the box (square corners unless rounded). */
export function hitsObb(b: OrientedBox, x: number, z: number, r: number): boolean {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  const dx = x - b.x, dz = z - b.z;
  const lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c);
  if (!b.rounded) return lx < b.hw + r && lz < b.hd + r;
  const ox = Math.max(lx - b.hw, 0), oz = Math.max(lz - b.hd, 0);
  return ox * ox + oz * oz < r * r;
}

/**
 * The collision world in use. The default is the original town (unchanged behaviour); ?town=new swaps in the V04 town's
 * colliders with setCollisionWorld. extra: a venue's own rules (e.g. a stream trench), asked last.
 */
export interface CollisionWorld { bounds: typeof BOUNDS; boxes: OrientedBox[]; circles: Circle[]; extra: ((x: number, z: number, r: number) => boolean)[] }
let world: CollisionWorld | null = null;
/** People and things that come and go (same hook as main's collision: empty in the app; a venue's test crowd fills it). */
export const DYNAMIC: Circle[] = [];
export function setCollisionWorld(next: CollisionWorld | null): void { world = next; }
export function collisionWorld(): CollisionWorld | null { return world; }

function blockedIn(w: CollisionWorld, x: number, z: number): boolean {
  const b = w.bounds;
  if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return true;
  for (const o of w.boxes) if (hitsObb(o, x, z, PLAYER_R)) return true;
  for (const c of w.circles) {
    const dx = x - c.x, dz = z - c.z;
    if (dx * dx + dz * dz < (c.r + PLAYER_R) ** 2) return true;
  }
  for (const c of DYNAMIC) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + PLAYER_R) ** 2) return true;
  for (const f of w.extra) if (f(x, z, PLAYER_R)) return true;
  return false;
}

export function blocked(x: number, z: number) {
  if (world) return blockedIn(world, x, z);
  if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) return true;
  for (const b of BOXES) {
    if (x > b.minX - PLAYER_R && x < b.maxX + PLAYER_R && z > b.minZ - PLAYER_R && z < b.maxZ + PLAYER_R) return true;
  }
  for (const c of CIRCLES) {
    const dx = x - c.x;
    const dz = z - c.z;
    if (dx * dx + dz * dz < (c.r + PLAYER_R) ** 2) return true;
  }
  return false;
}
