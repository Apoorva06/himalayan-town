import { HOUSES, SHOPS } from '../world/config/town';
import { TREES } from '../world/config/trees';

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
  boxFor(13, -3, 8, 5, -Math.PI / 2), // stage
  { minX: -4.4, maxX: -3.6, minZ: 49.6, maxZ: 50.4 }, // gate posts
  { minX: 3.6, maxX: 4.4, minZ: 49.6, maxZ: 50.4 },
];

export const CIRCLES: Circle[] = [
  { x: -5, z: -5, r: 3.6 }, // Christmas tree
  { x: -22, z: -53, r: 1.6 }, // main bonfire
  { x: 37, z: -42, r: 1.0 }, // small bonfire
  { x: 31, z: -38, r: 3.4 }, // spring pool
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
