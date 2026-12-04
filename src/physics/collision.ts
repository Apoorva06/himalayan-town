import { HOUSES, SHOPS } from '../world/config/town';
import { TREES } from '../world/config/trees';
import { TREE, STAGE, MAIN_FIRE, SMALL_FIRE, SPRING, GATE } from '../world/config/landmarks';
import { MT_CIRCLES, MT_ROUNDED, MT_WALLS } from '../world/config/mountainTable';
import { BALCONY_GATE, IC_CIRCLES, IC_ROUNDED, IC_WALLS, onWalkway } from '../world/config/internationalCafe';
import { inTrench } from '../world/config/cafeStream';
import { isClosed } from '../world/areas';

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

export function blocked(x: number, z: number) {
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
