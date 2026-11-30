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

export function blocked(x: number, z: number) {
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
