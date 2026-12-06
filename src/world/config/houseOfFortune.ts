import data from './houseOfFortune.json';

/**
 * The House of Fortune — Kismat Ka Pitara. One data file (houseOfFortune.json) drives the 3D building, its colliders, its
 * interaction anchors and the plan checks. Everything here is pure (no three.js) so it can be unit-tested.
 *
 * Local frame: metres from the footprint centre; +z = the front (street side), +x = the viewer's right when facing the
 * front, y up from the pad. A box is [minX, maxX, minZ, maxZ].
 */
export type LBox = [number, number, number, number];
export interface Seat { x: number; y: number; z: number; faceDeg: number }
export interface Item { id: string; zone: string; box: LBox; h: number; kind: string }
export interface Route { id: string; from: [number, number]; to: [number, number]; kind: 'walkway' | 'secondary' }
export interface DoorDef { id: string; room: string; wall: string; x0: number; x1: number; height: number; leaf: string }
export interface WindowDef { id: string; wall: 'front' | 'back' | 'left' | 'right'; x0?: number; x1?: number; z0?: number; z1?: number; sill: number; top: number; lattice: string }

export interface FortuneConfig {
  name: string;
  site: { layoutId: string; layoutCentre: [number, number]; layoutFootprint: { width: number; depth: number }; centre: [number, number]; rotationYDeg: number; pad: number };
  footprint: { width: number; depth: number };
  heights: { floor: number; wall: number; ceiling: number; ridge: number; eaveFront: number; roofPitchDeg: number; overhang: number; gableOverhang: number };
  walls: { thickness: number; partition: number; stoneCourse: number; timberCourse: number };
  zones: Record<'veranda' | 'tarot_room' | 'astrology_room', { label: string; box: LBox; public: boolean }>;
  doors: DoorDef[];
  windows: WindowDef[];
  pillars: { id: string; x: number; z: number }[];
  pillarSize: number;
  items: Item[];
  rugs: { id: string; material: string; x: number; z: number; w: number; d: number; rot: number }[];
  anchors: {
    mithu_station: Seat & { visitor: Omit<Seat, 'y'>; mithu: { x: number; y: number; z: number }; chest_card_slot: { x: number; y: number; z: number }; perch: Seat; delivery: Seat };
    free_tarot_station: Seat & { visitor: Omit<Seat, 'y'> };
    tarot_room: { x: number; y: number; z: number; reader_seat: Seat; visitor_seat: Seat; door: string };
    astrology_room: { x: number; y: number; z: number; astrologer_seat: Seat; visitor_seat: Seat; door: string };
    booking_point: Seat & { board: { x: number; y: number; z: number } };
    waiting_seats: Seat[];
    queue_start: Seat;
    tarot_door: Seat;
    astrology_door: Seat;
    sounds: { id: string; x: number; y: number; z: number; radius: number; private?: boolean; note?: string }[];
  };
  lights: { max: number; veranda: { x: number; y: number; z: number; color: string; intensity: number; distance: number };
    room: { color: string; intensity: number; distance: number; tarot: [number, number, number]; astrology: [number, number, number] } };
  camera: { indoorDistance: number; indoorHeight: number; indoorLookHeight: number; outdoorDistance: number; outdoorHeight: number };
  clearance: { doorway: number; walkway: number; secondary: number; playerRadius: number };
  routes: Route[];
  signAtlas: string;
  /** Interaction prompts for the shared prompt system: local point, radius, bilingual label. */
  prompts: { id: string; at: [number, number]; radius: number; en: string; hi: string }[];
  props: Record<string, { file: string; x: number; y: number; z: number; ryDeg: number; note?: string }>;
  tarotAtlas: { file: string; size: number; cols: number; rows: number; cell: [number, number]; back: number };
  palette: Record<string, string>;
  signs: Record<string, unknown> & {
    main: { en: string; translit: string; hi: string; line: string };
    mithu: { title: string; line: string; foot: string; hi: string };
    card: { title: string; line: string; hi: string };
    rooms: Record<'tarot_room' | 'astrology_room', { en: string; hi: string }>;
    booking: { en: string; hi: string };
    mithuTag: { en: string; hi: string }; freeCard: { en: string; hi: string }; bookingArea: { en: string; hi: string }; mainTitle: { en: string; hi: string };
  };
}

export const HOF = data as unknown as FortuneConfig;
export const HX = HOF.footprint.width / 2;
export const HZ = HOF.footprint.depth / 2;
export const T = HOF.walls.thickness;
/** Front face of the enclosed body (the veranda is in front of it). */
export const BODY_FRONT = HOF.zones.veranda.box[2];
export const ROT_Y = (HOF.site.rotationYDeg * Math.PI) / 180;

/** Required anchor ids (the shared systems bind to these). */
export const ANCHOR_IDS = ['mithu_station', 'free_tarot_station', 'tarot_room', 'astrology_room', 'booking_point', 'waiting_seats', 'queue_start', 'sounds'] as const;

/* ---------- frames ---------- */

/** Local (x, z) to world for a placement (position + rotation.y), three.js convention. */
export function toWorld(x: number, z: number, at: { x: number; z: number; rotY: number } = { x: HOF.site.centre[0], z: HOF.site.centre[1], rotY: ROT_Y }) {
  const c = Math.cos(at.rotY), s = Math.sin(at.rotY);
  return { x: at.x + x * c + z * s, z: at.z - x * s + z * c };
}
export function toLocal(wx: number, wz: number, at: { x: number; z: number; rotY: number } = { x: HOF.site.centre[0], z: HOF.site.centre[1], rotY: ROT_Y }) {
  const c = Math.cos(at.rotY), s = Math.sin(at.rotY), dx = wx - at.x, dz = wz - at.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/* ---------- walls and colliders ---------- */

const front = BODY_FRONT;
const doorGaps = HOF.doors.map((d) => [d.x0, d.x1] as [number, number]).sort((a, b) => a[0] - b[0]);

/** Wall boxes: outer walls of the body, the front wall with its door gaps, the partition between the rooms. */
export function wallBoxes(): LBox[] {
  const out: LBox[] = [
    [-HX, HX, -HZ, -HZ + T],          // back
    [-HX, -HX + T, -HZ, front],       // left side
    [HX - T, HX, -HZ, front],         // right side
    [-HOF.walls.partition / 2, HOF.walls.partition / 2, -HZ + T, front - T],
  ];
  let x = -HX;
  for (const [a, b] of doorGaps) { out.push([x, a, front - T, front]); x = b; }
  out.push([x, HX, front - T, front]);
  return out;
}

/** Everything that blocks walking, in the local frame: walls, pillars, furniture. Rugs and the open front do not. */
export function colliders(): LBox[] {
  const p = HOF.pillarSize / 2;
  return [
    ...wallBoxes(),
    ...HOF.pillars.map((q) => [q.x - p, q.x + p, q.z - p, q.z + p] as LBox),
    ...HOF.items.map((i) => i.box),
  ];
}

const COLLIDERS = colliders();
const WALL_BOXES = wallBoxes();

/** True when a walker of radius r at local (x, z) would overlap a collider. */
export function blockedLocal(x: number, z: number, r = HOF.clearance.playerRadius, boxes: LBox[] = COLLIDERS): boolean {
  return boxes.some(([x0, x1, z0, z1]) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r);
}

/** World-space test for any placement (exact for any rotation: the point is turned into the local frame). */
export function blockedWorld(wx: number, wz: number, at: { x: number; z: number; rotY: number }, r?: number): boolean {
  const l = toLocal(wx, wz, at);
  return blockedLocal(l.x, l.z, r);
}

export const insideBody = (x: number, z: number) => Math.abs(x) < HX && z > -HZ && z < front;
export const underRoof = (x: number, z: number, margin = 0) => Math.abs(x) < HX + margin && Math.abs(z) < HZ + margin;
export function roomAt(x: number, z: number): 'tarot_room' | 'astrology_room' | 'veranda' | null {
  for (const id of ['tarot_room', 'astrology_room', 'veranda'] as const) {
    const [x0, x1, z0, z1] = HOF.zones[id].box;
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return id;
  }
  return null;
}

/* ---------- clearance checks (pure, used by the unit tests and the plan doc) ---------- */

/** Clear width of every doorway and the veranda's front opening. */
export function doorwayWidths(): { id: string; width: number }[] {
  const p = HOF.pillarSize / 2;
  const leaf = 0.05;   // the open leaf stands in the opening's edge
  const pillars = HOF.pillars.map((q) => q.x).sort((a, b) => a - b);
  const centre = pillars.slice(1, 3);
  return [
    ...HOF.doors.map((d) => ({ id: d.id, width: d.x1 - d.x0 - leaf })),
    { id: 'veranda_front', width: centre[1] - centre[0] - 2 * p },
  ];
}

/**
 * Narrowest free corridor along a route: the largest width w such that a w-wide band centred on the route's segment is
 * free of colliders (sampled every 5 cm; the band is measured perpendicular to the segment). The route's end points are
 * where a person stands, so the last 0.25 m at each end may touch the target furniture.
 */
export function corridorWidth(route: Route, boxes: LBox[] = COLLIDERS): number {
  const [ax, az] = route.from, [bx, bz] = route.to;
  const len = Math.hypot(bx - ax, bz - az);
  const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux;
  let best = Infinity;
  for (let s = 0.25; s <= len - 0.25 + 1e-9; s += 0.05) {
    const cx = ax + ux * s, cz = az + uz * s;
    // free half-widths on each side of the route at this point
    const side = (sign: number) => {
      let h = 0;
      while (h < 3 && !boxes.some(([x0, x1, z0, z1]) => { const px = cx + nx * sign * h, pz = cz + nz * sign * h; return px > x0 && px < x1 && pz > z0 && pz < z1; })) h += 0.01;
      return h;
    };
    best = Math.min(best, side(1) + side(-1));
  }
  return Math.round(best * 100) / 100;
}

export function routeReport(): { id: string; kind: string; width: number; need: number; ok: boolean }[] {
  return HOF.routes.map((r) => {
    const width = corridorWidth(r);
    const need = r.kind === 'walkway' ? HOF.clearance.walkway : HOF.clearance.secondary;
    return { id: r.id, kind: r.kind, width, need, ok: width >= need };
  });
}

/** Items that overlap each other or a wall (should be none). */
export function overlaps(): string[] {
  const bad: string[] = [];
  const hit = (a: LBox, b: LBox) => a[0] < b[1] - 1e-6 && b[0] < a[1] - 1e-6 && a[2] < b[3] - 1e-6 && b[2] < a[3] - 1e-6;
  HOF.items.forEach((a, i) => {
    HOF.items.slice(i + 1).forEach((b) => { if (hit(a.box, b.box)) bad.push(`${a.id} / ${b.id}`); });
    wallBoxes().forEach((w, k) => { if (hit(a.box, w)) bad.push(`${a.id} / wall ${k}`); });
  });
  return bad;
}

/* ---------- indoor camera ---------- */

/**
 * Third-person camera for this venue: outside, the town's usual follow camera; under the roof (veranda or rooms), a
 * closer, lower camera kept inside the building so walls never come between it and the walker, and the roof is hidden.
 * Inputs and outputs are in the local frame. heading: the walker's heading (it faces (sin h, cos h)).
 */
export function cameraPose(px: number, pz: number, heading: number): { pos: [number, number, number]; look: [number, number, number]; hideRoof: boolean } {
  const c = HOF.camera;
  const inside = underRoof(px, pz, 0.2);
  // indoor <-> outdoor camera blended over 1.5 m past the roof edge, so leaving the veranda never swings the camera
  const out = Math.max(Math.abs(px) - (HX + 0.2), Math.abs(pz) - (HZ + 0.2), 0), s0 = Math.min(1, out / 1.5), s = s0 * s0 * (3 - 2 * s0);
  const dist = c.indoorDistance + (c.outdoorDistance - c.indoorDistance) * s;
  let cx = px - Math.sin(heading) * dist, cz = pz - Math.cos(heading) * dist;
  let cy = c.indoorHeight + (c.outdoorHeight - c.indoorHeight) * s;
  const wallZ = BODY_FRONT - T / 2;
  // doorway band: walker within 1.6 m of the front wall and lined up with a door. The camera may stay on the other side
  // of the wall, but only on the door's axis and below the lintel, so the line of sight passes through the opening and
  // the camera never slides through the wall or the lintel (that crossing was the flicker when entering the rooms).
  const door = HOF.doors.find((d) => px > d.x0 - 0.35 && px < d.x1 + 0.35);
  const toWall = Math.abs(pz - wallZ);
  const crossing = (cz - wallZ) * (pz - wallZ) < 0;
  if (inside && door && toWall < 2.6) {
    const k = Math.min(1, Math.max(0, (toWall - 1.6) / 1.0));
    const kk = k * k * (3 - 2 * k);
    cy = HOF.doors[0].height - 0.25 + (c.indoorHeight - (HOF.doors[0].height - 0.25)) * kk;
    if (crossing) cx = Math.min(door.x1 - 0.25, Math.max(door.x0 + 0.25, cx));
  }
  const room = roomAt(px, pz);
  if (inside && room && room !== 'veranda' && !(door && toWall < 1.6 && crossing)) {
    // stay inside the room the walker is in (inner wall faces minus a margin)
    const [x0, x1, z0, z1] = HOF.zones[room].box, m = 0.2;
    cx = Math.min(x1 - m, Math.max(x0 + m, cx));
    cz = Math.min(z1 - m, Math.max(z0 + m, cz));
  } else if (inside && pz > wallZ && crossing && !(door && toWall < 1.6)) {
    cz = BODY_FRONT + 0.3;   // on the veranda: keep the camera on the veranda side of the front wall
  }
  const pos: [number, number, number] = [cx, cy, cz];
  return { pos, look: [px, inside ? c.indoorLookHeight : 1.6, pz], hideRoof: cutawayFor(...pos).roof };
}

/** True when a point is inside solid wall: a wall box below the wall top, or a door opening above its lintel. */
export function inWall(x: number, y: number, z: number, margin = 0.08): boolean {
  const H = HOF.heights;
  if (y < 0) return false;
  // above the wall plate: the boarded front infill, the attic over the room ceilings and the gables are solid up to the
  // roof, so a camera never ends up behind the infill (a black frame) or in the attic
  const roofUnder = H.wall + (HZ - Math.min(HZ + H.overhang, Math.abs(z))) * Math.tan((H.roofPitchDeg * Math.PI) / 180);
  const inBodyPlan = Math.abs(x) < HX + margin && z > -HZ - margin && z < BODY_FRONT + margin;
  if (y >= H.wall) return y <= roofUnder + 0.25 && inBodyPlan;
  if (inBodyPlan && y > H.ceiling - margin) return true;   // the ceiling and the wall plates
  const wall = WALL_BOXES.some(([x0, x1, z0, z1]) => x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin);
  if (wall) return true;
  // the veranda pillars (with their lanterns) and the open door leaves
  const ps = HOF.pillarSize / 2 + 0.12;
  if (HOF.pillars.some((p) => Math.abs(x - p.x) < ps + margin && z > p.z - ps - margin && z < p.z + ps + 0.25 + margin)) return true;
  if (HOF.items.some((i) => i.id.endsWith('door_leaf') && x > i.box[0] - margin && x < i.box[1] + margin && z > i.box[2] - margin && z < i.box[3] + margin && y < i.h)) return true;
  // the lintel and the wall above each door opening
  return HOF.doors.some((d) => x > d.x0 - margin && x < d.x1 + margin && z > BODY_FRONT - T - margin && z < BODY_FRONT + margin && y > d.height - margin);
}

/**
 * Camera collision: walk from the look point towards the wanted camera position and stop just before the first solid
 * wall, so the camera never ends up inside a wall, a lintel or behind one (the classic third-person camera "spring arm").
 */
export function collideCamera(look: [number, number, number], want: [number, number, number]): [number, number, number] {
  const steps = 40;
  let last: [number, number, number] = [...look];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const p: [number, number, number] = [look[0] + (want[0] - look[0]) * t, look[1] + (want[1] - look[1]) * t, look[2] + (want[2] - look[2]) * t];
    if (inWall(p[0], p[1], p[2])) return last;
    last = p;
  }
  return want;
}

/**
 * What to hide for a camera at local (x, y, z): the roof when the camera is over the footprint and above the roof's
 * underside (a town follow-camera looking down into the house), the room ceilings when it is above them. The venue's own
 * indoor camera (cameraPose) stays below both, so indoors the rooms keep their ceilings and the veranda its roof.
 * prev: the last result, for hysteresis (hide at 0.05 m below the surface, show again only 0.3 m below it), so the roof
 * never blinks when a camera hovers at the threshold.
 */
export function cutawayFor(x: number, y: number, z: number, prev?: { roof: boolean; ceiling: boolean }): { roof: boolean; ceiling: boolean } {
  const H = HOF.heights;
  const over = underRoof(x, z, H.overhang + (prev?.roof ? 0.3 : 0));
  const underside = H.wall + (HZ - Math.min(HZ + H.overhang, Math.abs(z))) * Math.tan((H.roofPitchDeg * Math.PI) / 180);
  const roof = over && y > underside - (prev?.roof ? 0.3 : 0.05);
  const ceilingIn = insideBody(x, z) && y > H.ceiling - (prev?.ceiling ? 0.3 : 0.05);
  return { roof, ceiling: roof || ceilingIn };
}

/* ---------- tarot atlas ---------- */

/** UV rectangle (u0, v0, u1, v1; v up, as three.js samples a KTX2 encoded with lower-left origin) of a card cell. */
export function atlasUV(index: number): [number, number, number, number] {
  const a = HOF.tarotAtlas;
  const padX = (a.size - a.cols * a.cell[0]) / 2, padY = (a.size - a.rows * a.cell[1]) / 2;
  const col = index % a.cols, row = Math.floor(index / a.cols);
  const inset = 1.5;   // half a texel or so, so mipmaps do not bleed the neighbour in
  const x0 = padX + col * a.cell[0] + inset, x1 = padX + (col + 1) * a.cell[0] - inset;
  const yTop = padY + row * a.cell[1] + inset, yBottom = padY + (row + 1) * a.cell[1] - inset;
  return [x0 / a.size, 1 - yBottom / a.size, x1 / a.size, 1 - yTop / a.size];
}
