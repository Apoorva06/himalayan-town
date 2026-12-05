import data from './chitthiGhar.json';

/**
 * The Letter House — Chitthi Ghar. One data file (chitthiGhar.json, written by tools/chitti_ghar/chitti_ghar_plan.py) drives
 * the 3D building, its collision and the floor-plan checks.
 *
 * Frames:
 * - Plan (X, Z): from the inner corner left of the entrance. X runs into the building (depth), Z along the entrance wall.
 * - Local (x, y, z): the building's centre. The entrance wall is at x = -HX (the front faces -x), the ridge runs along x,
 *   +z is the plan's "south" wall, which faces north in town (the mountains, over the writing corner).
 * - World: the site from layout D (tools/layout/organic_plan.py): the front faces the Christmas tree.
 */
export type Item = { id: string; x: number; z: number; w: number; d: number };
export type SeatDef = { id: string; x: number; z: number; size: number };

export const CG = data as unknown as {
  name: string;
  site: { centre: [number, number]; front: [number, number]; pad: number };
  outer: { depth: number; width: number }; wall: number; interior: { depth: number; width: number };
  door: [number, number]; porch: number;
  windows: Record<'west' | 'south' | 'north' | 'east', [number, number][]>;
  fixed: Item[]; seats: SeatDef[]; writer: { x: number; z: number }; cat: { x: number; z: number };
};

export const HX = CG.outer.depth / 2;   // 4.4: half depth (x)
export const HZ = CG.outer.width / 2;   // 3.2: half width (z)
export const T = CG.wall;
export const WH = 2.75;                 // wall height: one storey
export const FLOOR = 0.05;              // top of the plank floor
export const IX = CG.interior.depth, IZ = CG.interior.width;

/** Plan coordinates to the local frame. */
export const place = (X: number, Z: number) => ({ x: X - IX / 2, z: Z - IZ / 2 });
export const fixed = (id: string) => CG.fixed.find((f) => f.id.startsWith(id))!;
export const seat = (id: string) => CG.seats.find((s) => s.id.startsWith(id))!;

/** Rotation about y that turns the local front (-x) to the site's front direction. */
export const ROT_Y = Math.atan2(CG.site.front[1], -CG.site.front[0]);
const c = Math.cos(ROT_Y), s = Math.sin(ROT_Y);
export const toWorld = (x: number, z: number) => ({ x: CG.site.centre[0] + x * c + z * s, z: CG.site.centre[1] - x * s + z * c });
export const toLocal = (wx: number, wz: number) => {
  const dx = wx - CG.site.centre[0], dz = wz - CG.site.centre[1];
  return { x: dx * c - dz * s, z: dx * s + dz * c };
};
/** Facing angle (rotation about y) so a chair or board looks toward (dx, dz): it faces (sin a, cos a). */
export const facing = (dx: number, dz: number) => Math.atan2(dx, dz);

/** Where the artisan street meets the square (layout D): signpost and pillar postbox, in world coordinates. */
/** Where the artisan street meets the square (final layout): signpost and pillar postbox on its west edge, facing the square. */
export const STREET_MOUTH = { signpost: { x: -2.9, z: 12.2 }, postbox: { x: -2.7, z: 11.0 }, faces: { x: 0, z: 0 } };
/** Arriving visitors: the signature board turns towards the welcome garden (final layout). */
export const ARRIVAL = { x: 0.6, z: 46.0 };
/** The Christmas tree (final layout). */
export const TREE = { x: -5, z: -5 };

/** Local-frame boxes that block walking (minX, maxX, minZ, maxZ): walls with the door gap, furniture, outdoor props. */
export type LBox = [number, number, number, number];
export const COLLIDERS: LBox[] = (() => {
  const out: LBox[] = [];
  const [d0, d1] = CG.door.map((z) => z - IZ / 2);
  out.push([-HX, HX, -HZ, -HZ + T], [-HX, HX, HZ - T, HZ], [HX - T, HX, -HZ, HZ]);          // north/south side walls, back wall
  out.push([-HX, -HX + T, -HZ, d0], [-HX, -HX + T, d1, HZ]);                                // entrance wall with the door gap
  const add = (X: number, Z: number, w: number, d: number) => { const p = place(X, Z); out.push([p.x, p.x + w, p.z, p.z + d]); };
  for (const f of CG.fixed) add(f.x, f.z, f.w, f.d);
  for (const st of [...CG.seats, { x: CG.writer.x, z: CG.writer.z, size: 0.44 }]) add(st.x - st.size / 2, st.z - st.size / 2, st.size, st.size);
  // outside: porch posts, bench, boards (kept in step with build.ts)
  out.push([-HX - 1.3, -HX - 1.05, -3.05, -2.8], [-HX - 1.3, -HX - 1.05, 2.8, 3.05]);    // porch posts
  out.push([-HX - 0.55, -HX, -2.4, -1.1]);                                                 // bench under the left window
  out.push([-HX - 2.55, -HX - 1.95, 3.4, 4.1]);                                            // signature board stand (south front corner)
  out.push([-HX - 1.25, -HX - 0.6, 1.3, 1.95]);                                            // invitation easel
  return out;
})();

/** Fixed review cameras for the preview (local frame): position and target. */
export const SHOTS: Record<string, { pos: [number, number, number]; look: [number, number, number]; fov?: number }> = {
  '1-exterior-path': { pos: [-14.5, 1.75, -6.5], look: [-2, 1.9, 0.2], fov: 50 },
  '2-board-postbox': { pos: [-8.6, 1.55, -5.0], look: [-6.3, 1.45, -3.4], fov: 45 },
  '3-window-writer': { pos: [-6.6, 1.55, -1.6], look: [2.6, 1.15, 0.0], fov: 40 },
  '4-interior-entrance': { pos: [-3.75, 1.6, 0.1], look: [2.5, 1.0, -0.2], fov: 68 },
  '5-writer-desk': { pos: [0.45, 1.3, -1.05], look: [2.55, 1.05, 0.15], fov: 45 },
  '6-visitor-seat': { pos: [0.7, 1.15, -0.25], look: [2.8, 1.05, 0.1], fov: 60 },
  '7-writing-corner': { pos: [0.3, 1.55, -0.6], look: [-0.2, 1.15, 2.9], fov: 62 },
  '8-letters-closeup': { pos: [2.6, 1.45, -0.45], look: [3.9, 1.35, -0.05], fov: 48 },
  'roof': { pos: [-1, 8.5, -9.5], look: [0, 4.2, -1.5], fov: 50 },
  // from the market: where the artisan street meets the square, and the signpost itself (world points turned to local)
  // arriving: from the welcome garden and from the gate (world points turned to local); the signpost from the square
  'from-garden': (() => { const p = toLocal(-1.0, 45.0), l = toLocal(7.0, 37.5); return { pos: [p.x, 1.7, p.z] as [number, number, number], look: [l.x, 2.0, l.z] as [number, number, number], fov: 55 }; })(),
  'from-gate': (() => { const p = toLocal(0.0, 51.0), l = toLocal(6.5, 38.0); return { pos: [p.x, 1.7, p.z] as [number, number, number], look: [l.x, 2.0, l.z] as [number, number, number], fov: 55 }; })(),
  'signpost': (() => { const p = toLocal(-0.6, 5.5), l = toLocal(-2.8, 11.8); return { pos: [p.x, 1.7, p.z] as [number, number, number], look: [l.x, 1.6, l.z] as [number, number, number], fov: 50 }; })(),
  'cutaway': { pos: [-9, 11, -9], look: [0.5, 0, 0.3], fov: 45 },
  'scale-door': { pos: [-8.4, 1.5, 2.6], look: [-4.4, 1.3, 0.1], fov: 50 },
  'scale-inside': { pos: [-2.2, 1.65, 2.3], look: [1.2, 1.1, -0.9], fov: 70 },
  'writing-corner-1': { pos: [-0.55, 1.42, 1.05], look: [-1.15, 0.92, 2.65], fov: 55 },
  'writing-corner-2': { pos: [0.7, 1.42, 1.05], look: [1.3, 0.92, 2.65], fov: 55 },
  'fireplace-seating': { pos: [0.4, 1.45, 0.5], look: [-2.0, 0.65, -2.1], fov: 60 },
  'letter-wall': { pos: [1.2, 1.5, 0.95], look: [3.7, 1.4, -0.05], fov: 62 },
  'material-wall-floor': { pos: [-1.6, 1.0, 1.4], look: [-2.7, 0.65, 2.75], fov: 55 },
  'visitor-chairs': { pos: [-0.75, 1.4, 1.55], look: [0.75, 0.72, 0.1], fov: 50 },
  'corner-chair': { pos: [-0.2, 1.3, 0.55], look: [-1.1, 0.8, 1.35], fov: 50 },
  'corners-from-room': { pos: [-2.2, 1.6, 0.4], look: [-1.1, 0.8, 1.3], fov: 50 },
  'green-armchair': { pos: [0.55, 1.3, -0.55], look: [1.7, 0.6, -1.95], fov: 52 },
  'material-fabric': { pos: [-1.4, 1.05, -0.45], look: [-2.7, 0.6, -1.75], fov: 55 },
  'material-carving': { pos: [-5.9, 1.55, -1.5], look: [-4.4, 1.55, -0.8], fov: 50 },
  'walk-1': { pos: [-3.7, 1.6, -0.35], look: [2.2, 1.35, 0.4], fov: 68 },
  'walk-2': { pos: [2.0, 1.6, 1.45], look: [-3.2, 1.25, -0.6], fov: 68 },
  'overview': { pos: [-16, 9, -14], look: [-1, 1.5, 0], fov: 45 },
};
