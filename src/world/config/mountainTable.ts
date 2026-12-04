import data from './mountainTable.json';
import type { Box, Circle } from '../../physics/collision';

/**
 * The Mountain Table (Khel Khilona): one data file (mountainTable.json) drives the 3D building, the collision
 * and tools/cafe/mountain_table_plan.py. Interior coordinates (x east, z south) start at the inner north-west
 * corner; toWorld() converts them to town coordinates.
 */
export type Seat = { id: string; area: string; x: number; z: number; kind: 'chair' | 'cushion' | 'bench' | 'stool' | 'armchair'; facing: number };
export type Table = { id: string; area: string; label: string; shape: 'round' | 'rect'; x: number; z: number; w: number; d: number };
export type Fixed = { id: string; x: number; z: number; w: number; d: number; kind: string };
export type Opening = { wall: 'west' | 'north' | 'south' | 'east'; span: [number, number] };

export const MT = data as unknown as {
  centre: { x: number; z: number }; outer: { w: number; d: number }; wall: number; wallHeight: number; elevation: number;
  entrance: { side: 'west'; z: [number, number]; height: number }; porch: { depth: number; zSpan: [number, number] };
  interior: { w: number; d: number }; hearth: { x: number; z: number };
  watchZone: { x: number; z: number; w: number; d: number };
  windows: Opening[]; tables: Table[]; seats: Seat[]; fixed: Fixed[]; reserved: Fixed[];
  anchors: Record<string, [number, number]>; lane: { doorstep: [number, number]; bend: [number, number] };
  outdoor: { id: string; x: number; z: number; r: number; kind: 'fir' | 'board' }[];
};

/** Outer footprint in town coordinates. */
export const MT_OUTER: Box = {
  minX: MT.centre.x - MT.outer.w / 2, maxX: MT.centre.x + MT.outer.w / 2,
  minZ: MT.centre.z - MT.outer.d / 2, maxZ: MT.centre.z + MT.outer.d / 2,
};
const ORIGIN = { x: MT_OUTER.minX + MT.wall, z: MT_OUTER.minZ + MT.wall };
export const toWorld = (x: number, z: number) => ({ x: ORIGIN.x + x, z: ORIGIN.z + z });

const box = (cx: number, cz: number, w: number, d: number): Box => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
const at = (f: { x: number; z: number; w: number; d: number }): Box => {
  const c = toWorld(f.x, f.z);
  return box(c.x, c.z, f.w, f.d);
};

/** Walls, with the entrance gap in the west wall. Plain boxes, like every other building. */
export const MT_WALLS: Box[] = (() => {
  const t = MT.wall, o = MT_OUTER;
  const [d0, d1] = MT.entrance.z.map((z) => ORIGIN.z + z);
  return [
    { minX: o.minX, maxX: o.maxX, minZ: o.minZ, maxZ: o.minZ + t },
    { minX: o.minX, maxX: o.maxX, minZ: o.maxZ - t, maxZ: o.maxZ },
    { minX: o.maxX - t, maxX: o.maxX, minZ: o.minZ, maxZ: o.maxZ },
    { minX: o.minX, maxX: o.minX + t, minZ: o.minZ, maxZ: d0 },
    { minX: o.minX, maxX: o.minX + t, minZ: d1, maxZ: o.maxZ },
  ];
})();

/** Porch benches (against the west wall, under the windows) and posts. */
export const PORCH = (() => {
  const x = MT_OUTER.minX, depth = MT.porch.depth, zc = MT.centre.z;
  const [z0, z1] = MT.porch.zSpan.map((z) => zc + z);
  return {
    x0: x - depth, x1: x, z0, z1,
    benches: [box(x - 0.22, zc - 1.9, 0.4, 1.1), box(x - 0.22, zc + 1.9, 0.4, 1.1)],
    posts: [box(x - depth + 0.12, z0 + 0.1, 0.2, 0.2), box(x - depth + 0.12, z1 - 0.1, 0.2, 0.2)],
  };
})();

const SEAT_SIZE = 0.44;
const ARMCHAIR_R = 0.38;

/** Furniture is tested with the exact distance to the shape, so round avatars can slip past corners. */
export const MT_ROUNDED: Box[] = [
  ...MT.tables.filter((t) => t.shape === 'rect').map(at),
  ...MT.fixed.map(at),
  ...MT.seats.filter((s) => s.kind !== 'armchair').map((s) => at({ x: s.x, z: s.z, w: SEAT_SIZE, d: SEAT_SIZE })),
  ...PORCH.benches,
  ...PORCH.posts,
];

export const MT_CIRCLES: Circle[] = [
  ...MT.tables.filter((t) => t.shape === 'round').map((t) => ({ ...toWorld(t.x, t.z), r: t.w / 2 })),
  ...MT.seats.filter((s) => s.kind === 'armchair').map((s) => ({ ...toWorld(s.x, s.z), r: ARMCHAIR_R })),
  ...MT.outdoor.map((o) => ({ x: MT.centre.x + o.x, z: MT.centre.z + o.z, r: o.r })),
];

/** Seats in town coordinates, in the ids later used for sitting (SEAT_A1 ...). */
export const MT_SEATS = MT.seats.map((s) => ({ ...s, ...toWorld(s.x, s.z) }));

/** True while the player is under the roof (past the doorway). */
export function insideMountainTable(x: number, z: number): boolean {
  return x > MT_OUTER.minX + MT.wall * 0.5 && x < MT_OUTER.maxX - MT.wall * 0.5 && z > MT_OUTER.minZ + MT.wall * 0.5 && z < MT_OUTER.maxZ - MT.wall * 0.5;
}

/** Hanging name boards for the two signature tables (café coordinates), beside each table on the room side. */
export const HANGING_SIGNS = [
  { name: 'Strangers to Stories', x: MT.tables.find((t) => t.id === 'A')!.x, z: MT.tables.find((t) => t.id === 'A')!.z + 0.55 },
  { name: 'Postcards from Somewhere', x: MT.tables.find((t) => t.id === 'B')!.x, z: MT.tables.find((t) => t.id === 'B')!.z - 0.5 },
];
/** Lower edge of the hanging name boards (m): clears a tall adult (1.9 m). */
export const HANGING_SIGN_BOTTOM = 2.15;
