import { HOUSES, SHOPS } from '../world/config/town';
import { TREES } from '../world/config/trees';
import { TREE, STAGE, MAIN_FIRE, SMALL_FIRE, SPRING, GATE } from '../world/config/landmarks';
import { MT_CIRCLES, MT_ROUNDED, MT_WALLS } from '../world/config/mountainTable';
import { BALCONY_GATE, IC_CIRCLES, IC_ROUNDED, IC_WALLS, onWalkway } from '../world/config/internationalCafe';
import { inTrench } from '../world/config/cafeStream';
import { isClosed } from '../world/areas';

import { buildGrid, circleExtent, nearby, obbExtent, type Grid } from './grid';

export type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
/** `trunk`: a tree (the camera keeps out of it too). */
export type Circle = { x: number; z: number; r: number; trunk?: boolean };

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
  ...MT_WALLS,
  ...[-GATE.postX, GATE.postX].map((x) => ({ minX: x - GATE.postHalf, maxX: x + GATE.postHalf, minZ: GATE.z - GATE.postHalf, maxZ: GATE.z + GATE.postHalf })),
];

/** Furniture: blocked by the exact distance to the box, so rounded at the corners (the café's tables, seats and counters). */
// The International café's walls are tested by exact distance too: rounded door jambs, so a visitor entering at an angle slides
// past the jamb instead of catching on a square corner (café access audit, 2 Dec 2026)
export const ROUNDED: Box[] = [...MT_ROUNDED, ...IC_ROUNDED, ...IC_WALLS];

export const CIRCLES: Circle[] = [
  ...MT_CIRCLES,
  ...IC_CIRCLES,
  ...[TREE, MAIN_FIRE, SMALL_FIRE, SPRING].map((c) => ({ x: c.x, z: c.z, r: c.collisionRadius })),
  ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s })),
];

/** People and things that come and go (empty in the normal app; the test crowd of seated adults fills it). */
export const DYNAMIC: Circle[] = [];

export const BOUNDS = { minX: -62, maxX: 62, minZ: -82, maxZ: 60 };
/** The avatar's collision radius: a 1.75 m adult's body (coat radius 0.30 m). Was 0.45 until 2 Dec 2026 (50% wider than the body,
 * which made doorways and aisles fussy; agreed with the Mountain Table session). */
export const PLAYER_R = 0.3;

/** An oriented footprint (V04: buildings at organic angles): centre, half sizes along the building's own axes, yaw in radians
 * (three.js rotation.y). rounded = blocked by the exact distance (corners are rounded, so the player slides round them). */
export type OrientedBox = {
  x: number; z: number; hw: number; hd: number; rot: number; rounded?: boolean;
  /** height range in metres (camera collision; walkers pass under anything starting above head height) */
  bottom?: number; top?: number;
  /** blocks the camera only (a lintel, an arcade roof) */
  cameraOnly?: boolean;
  /** a tree trunk: the camera may look past it but not stand in it */
  post?: boolean;
};
/** Things starting higher than this are overhead: walkers pass under them (a 1.9 m adult plus a margin). */
export const OVERHEAD = 2.1;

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
/** Grids over the world's boxes and circles (stabilisation A2): the walker and the camera test only what is near. */
let boxGrid: Grid<OrientedBox> | null = null, circleGrid: Grid<Circle> | null = null;
/** Largest reach of any test using the grids (the camera keeps 0.3 m from solids, walkers 0.3 m). */
export const GRID_PAD = 0.6;
export function setCollisionWorld(next: CollisionWorld | null): void {
  world = next;
  boxGrid = next ? buildGrid(next.boxes, obbExtent, GRID_PAD) : null;
  circleGrid = next ? buildGrid(next.circles, circleExtent, GRID_PAD) : null;
}
export function collisionWorld(): CollisionWorld | null { return world; }
/** The world's boxes that may be within GRID_PAD of (x, z). */
export function boxesNear(x: number, z: number): OrientedBox[] { return boxGrid ? nearby(boxGrid, x, z) : world?.boxes ?? []; }

function blockedIn(w: CollisionWorld, x: number, z: number): boolean {
  const b = w.bounds;
  if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return true;
  const boxes = w === world && boxGrid ? nearby(boxGrid, x, z) : w.boxes;
  const circles = w === world && circleGrid ? nearby(circleGrid, x, z) : w.circles;
  for (const o of boxes) if (!o.cameraOnly && (o.bottom ?? 0) < OVERHEAD && hitsObb(o, x, z, PLAYER_R)) return true;
  for (const c of circles) {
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
  for (const b of ROUNDED) {
    const dx = Math.max(b.minX - x, 0, x - b.maxX);
    const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
    if (dx * dx + dz * dz < PLAYER_R * PLAYER_R) return true;
  }
  for (const c of DYNAMIC) {
    const dx = x - c.x, dz = z - c.z;
    if (dx * dx + dz * dz < (c.r + PLAYER_R) ** 2) return true;
  }
  for (const c of CIRCLES) {
    const dx = x - c.x;
    const dz = z - c.z;
    if (dx * dx + dz * dz < (c.r + PLAYER_R) ** 2) return true;
  }
  // the host can close the café balcony: a gate across its door
  if (isClosed('cafe_balcony') && x > BALCONY_GATE.minX - PLAYER_R && x < BALCONY_GATE.maxX + PLAYER_R && z > BALCONY_GATE.minZ - PLAYER_R && z < BALCONY_GATE.maxZ + PLAYER_R) return true;
  // the stream is a trench: nobody walks into it, except on the balcony deck and the footbridge
  if (inTrench(x, z, PLAYER_R) && !onWalkway(x, z)) return true;
  return false;
}
