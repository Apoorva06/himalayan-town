import * as THREE from 'three';
import { Kit } from '../mountainTable/kit';
import { bracket, cup, noise2, snowPad, snowSlope, soft, swag, turnedPost } from '../mountainTable/shapes';
import { seeded } from '../../seeded';
import { ARRIVAL, CG, FLOOR, HX, HZ, IX, IZ, T, WH, facing, fixed, place, seat, toLocal } from '../../config/chitthiGhar';
import type { FabricPlacement } from '../../materials/FabricProps';
import { POSTCARD_SCENES, WALL_ENVELOPES, WALL_NOTES, WALL_PHOTOS, signOutline, wallEnvelopeInfo } from './textures';

/**
 * Builds The Letter House — Chitthi Ghar from src/world/config/chitthiGhar.json, in the building's local frame:
 * the entrance wall at x = -HX faces the square, the ridge runs along x, y up (see config/chitthiGhar.ts).
 * Reuses The Mountain Table's kit (merged geometry, vertex colours) and shapes, so the two buildings share a language.
 * Groups: wallN/S/W/E (drop away for the cut-away view), roof, ceil (hidden in the cut-away), porch, static, writer.
 */
export const PITCH = (32 * Math.PI) / 180;
export const RIDGE_Y = WH + HZ * Math.tan(PITCH);
export const FRONT = 1.35;                 // the roof runs out over the porch by this much
const COURSES = [0, 0.32, 0.48, 0.8, 0.96, 1.28, 1.44, 1.76, 1.92, 2.24, 2.4, WH];
const DOOR_H = 2.3;
const PAL = { madder: '#8a3a32', burgundy: '#6e2430', forest: '#3d5a46', saffron: '#c39a4a', indigo: '#33476a', cream: '#e8dcc2', wool: '#d9ccb0', rose: '#c9707a' };
/** Muted upholstery for the chairs: burgundy, sage green and cream. */
const UPHOLSTERY = { burgundy: '#7a3d42', sage: '#8f9c82', cream: '#d9ccb2' };
const PAPER = ['#efe4cc', '#e9dcc0', '#d9c4a0', '#e6d2c4', '#d8dfe0', '#efe9dd', '#c9b48e', '#e2cfc0', '#cfd8cf'];

export type Plane = { tex: string; x: number; y: number; z: number; w: number; h: number; rot: [number, number, number]; order?: 'XYZ' | 'YXZ'; glow?: number; alpha?: boolean };
export type Rug = { x: number; z: number; w: number; d: number; ry: number; style: 'lotus' | 'kullu' | 'khaden' | 'dhurrie' | 'lattice' | 'pattu' | 'tibetan' | 'gudma' };
export type Spot = { x: number; y: number; z: number; size: number; strength: number };
export type Model = { model: string; x: number; y: number; z: number; ry: number; fit: { w?: number; h?: number; d?: number }; lit?: boolean; tint?: string; anchor?: 'base' | 'centre' };

export interface Built {
  parts: Map<string, Map<string, THREE.BufferGeometry>>;
  planes: Plane[]; rugs: Rug[];
  /** Draped fabric models from the shared library (curtains, shawls), placed in the building frame. */
  fabrics: FabricPlacement[];
  /** The faces on the letter wall (envelopes, notes, photographs, postcards): their own atlas. */
  wallPlanes: Plane[]; halos: Spot[]; spills: Spot[]; shadows: Spot[]; models: Model[];
  smoke: { x: number; y: number; z: number };
  /** Cool light from the windows on the floor (twilight outside). */
  coolSpills: Spot[];
  lights: { fire: [number, number, number]; desk: [number, number, number]; window: [number, number, number] };
  /** Where the shared town character sits to write (building frame, facing the door); the placeholder writer is hidden by default. */
  writerSeat: { x: number; y: number; z: number; facing: number };
  /** Where a shared animated fire goes (building frame): the centre of the firebox, its width and height. */
  fireAnchor: { x: number; y: number; z: number; width: number; height: number; facing: number };
  pieceCount: number;
}

type Opening = { a: number; b: number; y0: number; y1: number; display?: boolean };
type WallDef = { name: 'west' | 'south' | 'north' | 'east'; group: string; cx: number; cz: number; ry: number; len: number; openings: Opening[] };

/** Point in a wall's frame (s along the wall, z outward) in the building frame. */
const fromWall = (w: { cx: number; cz: number; ry: number }, s: number, z: number) =>
  ({ x: w.cx + Math.cos(w.ry) * s + Math.sin(w.ry) * z, z: w.cz - Math.sin(w.ry) * s + Math.cos(w.ry) * z });

function walls(): WallDef[] {
  const W = CG.windows;
  const [d0, d1] = CG.door.map((z) => z - IZ / 2);
  return [
    { name: 'west', group: 'wallW', cx: -HX, cz: 0, ry: -Math.PI / 2, len: 2 * HZ - 2 * T,
      openings: [{ a: d0, b: d1, y0: 0, y1: DOOR_H }, ...W.west.map(([a, b]) => ({ a: a - IZ / 2, b: b - IZ / 2, y0: 0.5, y1: 2.12, display: true }))] },
    { name: 'south', group: 'wallS', cx: 0, cz: HZ, ry: 0, len: 2 * HX, openings: W.south.map(([a, b]) => ({ a: a - IX / 2, b: b - IX / 2, y0: 0.82, y1: 2.12 })) },
    { name: 'north', group: 'wallN', cx: 0, cz: -HZ, ry: Math.PI, len: 2 * HX, openings: W.north.map(([a, b]) => ({ a: -(b - IX / 2), b: -(a - IX / 2), y0: 0.95, y1: 2.05 })) },
    { name: 'east', group: 'wallE', cx: HX, cz: 0, ry: Math.PI / 2, len: 2 * HZ - 2 * T, openings: W.east.map(([a, b]) => ({ a: -(b - IZ / 2), b: -(a - IZ / 2), y0: 1.25, y1: 2.0 })) },
  ];
}

/** Makes sure the roof snow faces up (its normals point out of the roof), so it is lit from above and not culled. */
function spread(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.computeVertexNormals();
  let ny = 0;
  for (let i = 0; i < g.attributes.normal.count; i++) ny += g.attributes.normal.getY(i);
  if (ny < 0) {
    const idx = g.index!;
    for (let i = 0; i < idx.count; i += 3) { const t = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, t); }
    g.computeVertexNormals();
  }
  return g;
}

function segments(s0: number, s1: number, y0: number, y1: number, openings: Opening[]): [number, number][] {
  const cuts = openings.filter((o) => o.y0 < y1 - 1e-6 && o.y1 > y0 + 1e-6).sort((p, q) => p.a - q.a);
  const out: [number, number][] = [];
  let at = s0;
  for (const c of cuts) { if (c.a > at) out.push([at, c.a]); at = Math.max(at, c.b); }
  if (at < s1) out.push([at, s1]);
  return out;
}

export function buildChitthiGhar(): Built {
  const k = new Kit();
  const rnd = seeded(1947);
  const vary = (hex: string, amount = 0.08) => new THREE.Color(hex).multiplyScalar(1 + (rnd() - 0.5) * 2 * amount);
  const planes: Plane[] = [], wallPlanes: Plane[] = [], rugs: Rug[] = [], halos: Spot[] = [], spills: Spot[] = [], shadows: Spot[] = [], models: Model[] = [], coolSpills: Spot[] = [], fabrics: FabricPlacement[] = [];
  const shadow = (x: number, z: number, size: number, strength = 0.5, y = FLOOR + 0.008) => shadows.push({ x, y, z, size, strength });
  const rosette = (x: number, y: number, z: number, r: number, ry = 0) => { // a small carved flower: centre boss and petals
    k.at(x, y, z, ry, () => {
      k.geometry('carved', new THREE.CylinderGeometry(r * 0.35, r * 0.4, 0.04, 8).rotateX(Math.PI / 2), 0, 0, 0.02, { tile: 0.2 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.geometry('carved', new THREE.SphereGeometry(r * 0.32, 6, 4).scale(1, 0.6, 0.45), Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0.01, { rz: a, tile: 0.2 }); }
    });
  };

  /** A small flower: five flat petals and a centre, facing up (tilted a little). Cheap: about 30 triangles. */
  const blossom = (x: number, y: number, z: number, size: number, colour: string, mat = 'painted') => {
    const tilt = (rnd() - 0.5) * 0.8, spin = rnd() * 6.28;
    for (let i = 0; i < 5; i++) {
      const a = spin + (i / 5) * Math.PI * 2;
      k.geometry(mat, new THREE.CircleGeometry(size * 0.55, 5).scale(1, 0.62, 1).rotateZ(a).translate(Math.cos(a) * size * 0.5, Math.sin(a) * size * 0.5, 0).rotateX(-Math.PI / 2 + tilt), x, y, z, { color: vary(colour, 0.08) });
    }
    k.geometry('painted', new THREE.CircleGeometry(size * 0.22, 5).rotateX(-Math.PI / 2 + tilt), x, y + 0.004, z, { color: '#e8c050' });
  };
  /** A leaf: a flat pointed oval, any direction. */
  const leaf = (x: number, y: number, z: number, size: number, colour = '#3f5f38') =>
    k.geometry('pine', new THREE.CircleGeometry(1, 6).scale(size, size * 0.42, 1).rotateZ(rnd() * 6.28).rotateX(-Math.PI / 2 + (rnd() - 0.5) * 1.6).rotateY(rnd() * 6.28), x, y, z, { color: vary(colour, 0.18) });
  /** A cluster of foliage with flowers and berries: window boxes, baskets, bushes. */
  const greenery = (x: number, y: number, z: number, rx: number, ry: number, rz: number, n: number, flowers: string[], berries = 0) => {
    for (let i = 0; i < n; i++) leaf(x + (rnd() - 0.5) * 2 * rx, y + rnd() * ry, z + (rnd() - 0.5) * 2 * rz, 0.035 + rnd() * 0.03, rnd() < 0.3 ? '#4f6f42' : '#35553a');
    for (let i = 0; i < n * 0.35; i++) if (flowers.length) blossom(x + (rnd() - 0.5) * 2 * rx, y + ry * (0.5 + rnd() * 0.6), z + (rnd() - 0.5) * 2 * rz, 0.03 + rnd() * 0.018, flowers[Math.floor(rnd() * flowers.length)]);
    for (let i = 0; i < berries; i++) k.sphere('painted', x + (rnd() - 0.5) * 2 * rx, y + ry * (0.3 + rnd() * 0.8), z + (rnd() - 0.5) * 2 * rz, 0.011 + rnd() * 0.006, { color: rnd() < 0.85 ? '#b0161c' : '#7a0f14' });
    for (let i = 0; i < n * 0.08; i++) k.geometry('snow', new THREE.SphereGeometry(0.03 + rnd() * 0.03, 7, 5).scale(1.4, 0.45, 1.2), x + (rnd() - 0.5) * 2 * rx, y + ry * (0.85 + rnd() * 0.3), z + (rnd() - 0.5) * 2 * rz);
  };
  /** A turned leg or post whose profile scales with its height (the shared turnedPost assumes tall posts and folds over below 0.6 m). */
  const leg = (h: number, r: number) => new THREE.LatheGeometry([
    [0, 0], [r * 0.8, 0], [r * 0.9, h * 0.03], [r, h * 0.12], [r * 1.25, h * 0.16], [r * 1.25, h * 0.2], [r * 0.85, h * 0.24],
    [r * 0.95, h * 0.5], [r * 0.8, h * 0.62], [r * 1.15, h * 0.7], [r * 1.15, h * 0.76], [r * 0.9, h * 0.8], [r, h * 0.97], [r * 0.7, h], [0, h],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 10);
  /** A board bent in plan (its ends come forward by `bend`), for chair rails and splats. */
  const bentBoard = (w: number, h: number, d: number, bend: number) => {
    const g = new THREE.BoxGeometry(w, h, d, 10, 1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + bend * (2 * p.getX(i) / w) ** 2);
    g.computeVertexNormals();
    return g;
  };
  /**
   * Cloth hanging over a round edge (a chair's top rail, a bench edge): `front` falls on +z, `back` on -z, with soft folds
   * that deepen as it falls and a hem that splays a little. Centred on the edge's axis (x along it), `r` its radius.
   */
  const drapeGeo = (width: number, front: number, back: number, r: number, seed: number) => {
    const L = front + Math.PI * r + back, g = new THREE.PlaneGeometry(width, L, 14, 22), p = g.attributes.position, n = noise2(seed);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), s = p.getY(i) + L / 2;
      let z: number, y: number, nz: number, ny: number;
      if (s < front) { z = r; y = -(front - s); nz = 1; ny = 0; }
      else if (s < front + Math.PI * r) { const th = (s - front) / r; z = r * Math.cos(th); y = r * Math.sin(th); nz = Math.cos(th); ny = Math.sin(th); }
      else { const d = s - front - Math.PI * r; z = -r - 0.08 * d; y = -d; nz = -1; ny = 0; }
      const fall = Math.min(1, Math.max(0, -y) / 0.35), u = x / width;
      const fold = (0.003 + 0.022 * fall) * (Math.sin(u * 26 + seed) * 0.7 + 0.3 * Math.sin(u * 57 + seed * 2)) * (0.7 + 0.6 * n(u * 4, s * 3));
      p.setXYZ(i, x * (1 - 0.07 * fall) + 0.004 * n(s * 9, u * 9), y + ny * fold - (s > L - 0.02 || s < 0.02 ? 0.006 * Math.sin(u * 13 + seed) : 0), z + nz * fold);
    }
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width * 5, uv.getY(i) * L * 5);
    g.computeVertexNormals();
    return g;
  };
  /** A fitted box cushion: flat sides, a gently crowned top, rounded edges, piping round the top edge. */
  const boxCushion = (w: number, h: number, d: number) => {
    const g = soft(w, h, d, 0.018), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) + 0.012 * Math.max(0, 1 - (2 * p.getX(i) / w) ** 2) * Math.max(0, 1 - (2 * p.getZ(i) / d) ** 2));
    g.computeVertexNormals();
    return g;
  };
  const piping = (w: number, d: number, y: number) => {
    const r = 0.02, hw = w / 2 - 0.004, hd = d / 2 - 0.004, pts: THREE.Vector3[] = [];
    for (const [cx, cz, a0] of [[hw - r, hd - r, 0], [-hw + r, hd - r, Math.PI / 2], [-hw + r, -hd + r, Math.PI], [hw - r, -hd + r, Math.PI * 1.5]] as const)
      for (let k2 = 0; k2 <= 3; k2++) { const a = a0 + (k2 / 3) * (Math.PI / 2); pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 48, 0.0045, 5, true);
  };
  /**
   * A traditional handmade chair in natural walnut, built as joined furniture so nothing floats or cuts through:
   * turned front legs; each back leg and post one continuous piece, raked back above the seat; a seat frame with
   * aprons; a bent top rail and a mid rail joined by three turned spindles; arms that run from the back post to the
   * front support (which continues the front leg); a fitted box cushion with piping that sits inside the posts.
   * Local +z is the way the sitter faces. Seat 0.46 m, cushion top about 0.53 m: an adult avatar sits without clipping.
   */
  const woodChair = (x: number, z: number, ry: number, cushion: string, shawl?: string, arms = true) => {
    const rake = 0.12, postX = 0.205, postZ = -0.19, frontZ = 0.195, seatY = 0.46, topY = 1.0, wd = '#b58c6a', dk = '#a27a5a';
    const backZ = (y: number) => postZ - Math.max(0, y - seatY) * Math.tan(rake);
    k.at(x, FLOOR, z, ry, () => {
      for (const sx of [-postX, postX]) {
        k.geometry('walnut', leg(seatY - 0.01, 0.021), sx, 0, frontZ, { tile: 0.4, color: wd });                                  // front legs
        const path = new THREE.CatmullRomCurve3([0, 0.2, seatY - 0.02, seatY + 0.1, 0.75, topY - 0.005].map((y) => new THREE.Vector3(sx, y, backZ(y))));
        k.geometry('walnut', new THREE.TubeGeometry(path, 20, 0.019, 8, false), 0, 0, 0, { tile: 0.4, color: wd });             // back leg and post, one piece
        k.sphere('walnut', sx, topY + 0.008, backZ(topY + 0.008), 0.022, { color: wd });                                          // finials
        k.cyl('walnut', sx, 0.005, postZ, 0.02, 0.019, 0.01, { color: wd }, 8);
      }
      // seat frame: aprons on all four sides between the legs, a thin seat board on top
      k.box('walnut', 0, seatY - 0.045, frontZ, 2 * postX - 0.03, 0.06, 0.022, { tile: 0.3, color: dk });
      k.box('walnut', 0, seatY - 0.045, postZ, 2 * postX - 0.03, 0.06, 0.022, { tile: 0.3, color: dk });
      for (const sx of [-postX, postX]) k.box('walnut', sx, seatY - 0.045, (frontZ + postZ) / 2, 0.022, 0.06, frontZ - postZ - 0.03, { tile: 0.3, color: dk });
      k.geometry('walnut', soft(2 * postX + 0.05, 0.026, frontZ - postZ + 0.05, 0.008), 0, seatY - 0.013, (frontZ + postZ) / 2 + 0.01, { tile: 0.5, color: wd });
      // H-stretchers low between the legs
      for (const sx of [-postX, postX]) k.cyl('walnut', sx, 0.16, (frontZ + postZ) / 2, 0.009, 0.009, frontZ - postZ, { rx: Math.PI / 2, color: dk, tile: 0.3 }, 8);
      k.cyl('walnut', 0, 0.16, (frontZ + postZ) / 2, 0.009, 0.009, 2 * postX, { rz: Math.PI / 2, color: dk, tile: 0.3 }, 8);
      // the back: a bent top rail and a mid rail, both let into the posts, joined by three turned spindles
      const railY = topY - 0.045, midY = seatY + 0.17;
      k.geometry('walnut', bentBoard(2 * postX + 0.01, 0.075, 0.03, 0.022), 0, railY, backZ(railY), { tile: 0.4, color: wd, rx: -rake });
      k.geometry('walnut', bentBoard(2 * postX - 0.01, 0.04, 0.024, 0.018), 0, midY, backZ(midY), { tile: 0.4, color: dk, rx: -rake });
      const sp0 = midY + 0.02, sp1 = railY - 0.0375, spH = (sp1 - sp0) / Math.cos(rake);
      for (const sx of [-0.09, 0, 0.09]) k.geometry('walnut', leg(spH, 0.012), sx, sp0, backZ(sp0) + 0.018 * (2 * sx / (2 * postX)) ** 2, { tile: 0.3, color: wd, rx: -rake });
      if (arms) for (const sx of [-postX, postX]) {
        const zb = backZ(0.665) + 0.012, zf = frontZ + 0.035;
        k.geometry('walnut', soft(0.05, 0.028, zf - zb, 0.01), sx, 0.67, (zb + zf) / 2, { tile: 0.3, color: wd });                 // arm, from post to front
        k.geometry('walnut', new THREE.CylinderGeometry(0.018, 0.018, 0.056, 12).rotateZ(Math.PI / 2), sx, 0.664, zf, { color: wd }); // scrolled end
        k.geometry('walnut', leg(0.656 - seatY, 0.015), sx, seatY, frontZ, { tile: 0.3, color: wd });                              // arm support over the front leg
      }
      // the cushion fits inside the posts and supports, from the front edge to the back posts
      const cw = 2 * (postX - 0.024), cz0 = backZ(seatY + 0.03) + 0.022, cz1 = frontZ + 0.02, cd = cz1 - cz0, ch = 0.055;
      k.geometry('fabric', boxCushion(cw, ch, cd), 0, seatY + ch / 2 + 0.001, (cz0 + cz1) / 2, { color: cushion });
      k.geometry('fabric', piping(cw, cd, ch / 2 - 0.004), 0, seatY + ch / 2 + 0.001, (cz0 + cz1) / 2, { color: new THREE.Color(cushion).multiplyScalar(0.8) });
      if (shawl) { // a Kullu shawl over the top rail (the shared cloth-simulated model), resting on the rail's top edge
        const lx = 0.015, ly = railY + 0.0375 - 0.026, lz = backZ(railY), c = Math.cos(ry), sn = Math.sin(ry);
        fabrics.push({ model: 'shawl-kullu-chair', x: x + lx * c + lz * sn, y: FLOOR + ly, z: z - lx * sn + lz * c, ry: ry + 0.04, rx: -rake, look: `shawl-${shawl}` });
      }
    });
    shadow(x, z, 0.8, 0.42);
  };

  /** A plump cushion: a squared-off, softly puffed shape (thinner at the edges, full in the middle). */
  const pillowGeo = (w: number, h: number, d: number) => {
    const g = new THREE.SphereGeometry(1, 16, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      x = Math.sign(x) * Math.abs(x) ** 0.5; z = Math.sign(z) * Math.abs(z) ** 0.5;
      y *= 0.45 + 0.55 * (1 - Math.max(Math.abs(x), Math.abs(z)) ** 4);
      p.setXYZ(i, (x * w) / 2, (y * h) / 2, (z * d) / 2);
    }
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4 * w, uv.getY(i) * 2 * d); // knit at a natural scale
    g.computeVertexNormals();
    return g;
  };
  const pillow = (x: number, y: number, z: number, w: number, h: number, d: number, colour: string, o: { rx?: number; ry?: number; rz?: number; mat?: string } = {}) =>
    k.geometry(o.mat ?? 'shawl', pillowGeo(w, h, d), x, y, z, { color: colour, rx: o.rx, ry: o.ry, rz: o.rz });
  /** A small built lantern (brass frame, glass, flame): a few hundred triangles instead of a 6,000-triangle model. */
  const lantern = (x: number, y: number, z: number, h = 0.36) => {
    const r = h * 0.28;
    k.cyl('brass', x, y + 0.02, z, r * 1.05, r * 1.15, 0.04, {}, 8);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box('brass', x + dx * r * 0.8, y + h * 0.42, z + dz * r * 0.8, 0.012, h * 0.72, 0.012);
    k.box('glass', x, y + h * 0.42, z, r * 1.5, h * 0.7, r * 1.5);
    k.cyl('glow', x, y + h * 0.3, z, 0.012, 0.014, h * 0.18, { color: '#fff0c8' }, 6);
    k.sphere('glow', x, y + h * 0.44, z, h * 0.06, { color: '#ffd890' });
    k.geometry('brass', new THREE.ConeGeometry(r * 1.2, h * 0.2, 8), x, y + h * 0.88, z);
    k.geometry('brass', new THREE.TorusGeometry(r * 0.5, 0.008, 5, 12), x, y + h * 1.04, z);
  };

  /* ---------- walls: stone and timber courses with real openings ---------- */
  const W = walls();
  for (const w of W) {
    k.group = w.group;
    k.at(w.cx, 0, w.cz, w.ry, () => {
      const half = w.len / 2;
      for (let c = 0; c < COURSES.length - 1; c++) {
        const y0 = COURSES[c], y1 = COURSES[c + 1], h = y1 - y0, stone = c % 2 === 0;
        const side = w.name === 'north' || w.name === 'south';
        const proud = !stone && ((side && c % 4 === 1) || (!side && c % 4 === 3));
        const extend = proud ? (side ? 0.12 : T + 0.12) : 0;
        for (const [a, b] of segments(-half - extend, half + extend, y0, y1, w.openings)) {
          if (stone) {
            let s = a;
            while (s < b - 0.01) {
              const len = Math.min(b - s, 0.4 + rnd() * 0.7), mid = s + len / 2, bulge = (rnd() - 0.5) * 0.025;
              k.box('stone', mid, y0 + h / 2, -T / 4 + bulge / 2, len - 0.012, h - 0.012, T / 2 + bulge, { color: vary('#ffffff', 0.15), tile: 1, jitter: 8 });
              k.box('stoneI', mid, y0 + h / 2, -(3 * T) / 4, len, h, T / 2, { color: vary('#ffffff', 0.1), tile: 1, jitter: 8 });
              s += len;
            }
            k.box('dark', (a + b) / 2, y0 + h / 2, -0.06, b - a, h - 0.02, 0.1, { color: '#3a332c' });
          } else {
            const mid = (a + b) / 2, len = b - a;
            k.box('timber', mid, y0 + h / 2, -T / 4 - 0.015, len, h - 0.004, T / 2 - 0.03, { color: vary('#ffffff', 0.12), tile: 1, jitter: 6 });
            k.box('timberI', mid, y0 + h / 2, -(3 * T) / 4, len, h, T / 2, { color: vary('#ffffff', 0.1), tile: 1, jitter: 6 });
            if (proud) for (const end of [a, b]) if (Math.abs(Math.abs(end) - (half + extend)) < 0.01) {
              k.box('timber', end - Math.sign(end) * 0.05, y0 + h / 2, -T / 2, 0.1, h + 0.02, T + 0.06, { color: vary('#d8c8b4', 0.1), tile: 1 });
            }
          }
        }
      }
      // carved windows: casing with floral rosettes, frieze, painted sash, clear glass, stone sill with snow
      w.openings.filter((o) => o.y0 > 0).forEach((o, i) => {
        const wide = o.b - o.a, mid = (o.a + o.b) / 2, hgt = o.y1 - o.y0, cy = o.y0 + hgt / 2;
        const col = vary(['#4f6b5a', '#6e2a2e', '#46597a'][(i + w.name.length) % 3], 0.05);
        k.box('carved', mid, o.y1 + 0.07, 0.04, wide + 0.34, 0.14, 0.08, { tile: 1 });
        k.box('carved', o.a - 0.08, cy, 0.04, 0.16, hgt + 0.02, 0.08, { tile: 1 });
        k.box('carved', o.b + 0.08, cy, 0.04, 0.16, hgt + 0.02, 0.08, { tile: 1 });
        // frieze of small carved flowers above the window, and a rosette at each upper corner
        k.box('carved', mid, o.y1 + 0.24, 0.06, wide + 0.46, 0.18, 0.1, { tile: 1 });
        for (let s = o.a - 0.08; s <= o.b + 0.09; s += 0.17) rosette(s, o.y1 + 0.24, 0.1, 0.055);
        for (const s of [o.a - 0.08, o.b + 0.08]) rosette(s, o.y1 + 0.07, 0.08, 0.07);
        const bar = (x: number, y: number, bw: number, bh: number, depth = 0.06) => k.box('paint_out', x, y, -0.12, bw, bh, depth, { color: col });
        bar(mid, o.y1 - 0.035, wide, 0.07); bar(mid, o.y0 + 0.035, wide, 0.07);
        bar(o.a + 0.035, cy, 0.07, hgt); bar(o.b - 0.035, cy, 0.07, hgt);
        const cols = o.display ? 3 : 2, rows = o.display ? 3 : 2;
        for (let f = 1; f < cols; f++) bar(o.a + (wide * f) / cols, cy, 0.035, hgt - 0.1, 0.04);
        for (let f = 1; f < rows; f++) bar(mid, o.y0 + (hgt * f) / rows, wide - 0.1, 0.035, 0.04);
        k.box('glass', mid, cy, -0.15, wide - 0.08, hgt - 0.08, 0.01);
        for (const [x, y, bw, bh] of [[mid, o.y1 + 0.05, wide + 0.2, 0.1], [mid, o.y0 - 0.05, wide + 0.2, 0.1], [o.a - 0.05, cy, 0.1, hgt], [o.b + 0.05, cy, 0.1, hgt]]) {
          k.box('walnut', x, y, -T - 0.015, bw, bh, 0.03, { tile: 1 });
        }
        k.box('stone', mid, o.y0 - 0.04, 0.07, wide + 0.28, 0.08, 0.2, { tile: 1 });
        for (const s of [o.a + 0.08, o.b - 0.08]) k.geometry('carved', bracket(0.12, 0.05), s, o.y0 - 0.2, 0.09, { tile: 0.4 });
        k.geometry('snow', snowPad(wide + 0.2, 0.06, 0.16, i + w.name.length * 3), mid, o.y0 + 0.02, 0.09, { tile: 2 });
        const g = fromWall(w, mid, 1.4);
        spills.push({ x: g.x, y: 0.08, z: g.z, size: wide * (o.display ? 2.2 : 1.6), strength: o.display ? 0.4 : 0.3 });
      });
    });
  }

  /* ---------- the entrance: carved surround, open panelled doors, brass bell ---------- */
  const [d0, d1] = CG.door.map((z) => z - IZ / 2), dc = (d0 + d1) / 2, dw = (d1 - d0) / 2;
  k.group = 'wallW';
  k.at(-HX, 0, dc, -Math.PI / 2, () => {
    for (const sgn of [-1, 1]) {
      k.box('carved', sgn * (dw + 0.13), DOOR_H / 2, 0.045, 0.26, DOOR_H, 0.09, { tile: 0.8 });
      k.box('carved', sgn * (dw + 0.03), DOOR_H / 2, 0.1, 0.07, DOOR_H, 0.06, { tile: 0.6 });
      for (let y = 0.35; y < DOOR_H - 0.2; y += 0.42) rosette(sgn * (dw + 0.13), y, 0.09, 0.06); // flowers carved up the jambs
      k.box('carved', sgn * (dw + 0.13), DOOR_H - 0.08, 0.1, 0.32, 0.12, 0.1, { tile: 0.4 });
      k.box('carved', sgn * (dw + 0.13), 0.1, 0.1, 0.32, 0.2, 0.1, { tile: 0.4 });
      // leaves opened inward against the reveal: frame, raised panels, a brass ring
      k.at(sgn * (dw - 0.02), 0, -T - 0.42, sgn * Math.PI / 2, () => {
        k.box('carved', 0, 1.15, 0, 0.8, 2.26, 0.06, { tile: 0.7, jitter: 5 });
        for (const y of [0.6, 1.62]) for (const side of [-1, 1]) {
          k.box('carved', 0, y, side * 0.04, 0.58, 0.8, 0.03, { tile: 0.5 });
          k.box('carved', 0, y, side * 0.055, 0.46, 0.66, 0.02, { tile: 0.5, color: '#e8dccc' });
        }
        k.geometry('brass', new THREE.TorusGeometry(0.05, 0.008, 6, 16), -0.27, 1.05, sgn * 0.05);
      });
    }
    k.box('carved', 0, DOOR_H + 0.16, 0.07, 2 * dw + 0.7, 0.32, 0.14, { tile: 0.9 });
    for (let s = -dw - 0.3; s <= dw + 0.3; s += 0.1) k.box('carved', s, DOOR_H + 0.01, 0.13, 0.05, 0.05, 0.06, { tile: 0.3 });
    for (let s = -dw - 0.2; s <= dw + 0.21; s += 0.2) rosette(s, DOOR_H + 0.18, 0.15, 0.06);
    // a small brass bell over the door (it rings when someone enters, later)
    k.box('iron', 0, DOOR_H + 0.42, 0.22, 0.02, 0.02, 0.2);
    k.geometry('brass', new THREE.CylinderGeometry(0.035, 0.07, 0.11, 14, 1, true), 0, DOOR_H + 0.32, 0.3);
    k.sphere('brass', 0, DOOR_H + 0.38, 0.3, 0.03);
    // step-free threshold stone, flush with the porch
    k.box('stone', 0, 0.03, 0.12, 2 * dw + 0.2, 0.06, 0.3, { tile: 1 });
  });

  /* ---------- porch under the deep front roof: flagstones, carved posts and tie-beam, lanterns ---------- */
  k.group = 'porch';
  const px0 = -HX - FRONT, postX = -HX - 1.18, postZ = 2.93;
  {
    const n = noise2(5);
    for (let x = px0 + 0.02; x < -HX - 0.02;) { // irregular flagstones, laid in courses across the porch
      const depth = Math.min(-HX - 0.02 - x, 0.38 + rnd() * 0.25);
      for (let z = -HZ - 0.05; z < HZ + 0.05;) {
        const len = Math.min(HZ + 0.05 - z, 0.45 + rnd() * 0.5);
        k.box('stoneI', x + depth / 2, 0.025 + 0.01 * n(x * 3, z * 3), z + len / 2, depth - 0.03, 0.05, len - 0.03, { color: vary('#e2dcd4', 0.12), tile: 0.7, ry: (rnd() - 0.5) * 0.05 });
        z += len;
      }
      x += depth;
    }
    k.box('dark', (px0 - HX) / 2, 0.01, 0, FRONT, 0.02, 2 * HZ + 0.1, { color: '#2a241e' });
  }
  for (const sgn of [-1, 1]) {
    const z = sgn * postZ;
    k.box('stone', postX, 0.12, z, 0.3, 0.24, 0.3, { tile: 1 });
    k.geometry('carved', turnedPost(WH - 0.24, 0.085), postX, 0.24, z, { tile: 0.6 });
    k.geometry('snow', snowPad(0.3, 0.05, 0.3, 7 + sgn), postX, 0.26, z, { tile: 2 });
    for (const side of [-1, 1]) k.geometry('carved', bracket(0.5, 0.07, side < 0), postX, WH - 0.52, z, { ry: Math.PI / 2, tile: 0.5 });
    // lantern bracket on the post, facing the square
    k.box('iron', postX - 0.25, 2.2, z, 0.45, 0.025, 0.025);
    k.geometry('iron', new THREE.TorusGeometry(0.12, 0.012, 6, 16, Math.PI / 2).rotateY(Math.PI / 2), postX - 0.12, 2.08, z);
    lantern(postX - 0.45, 1.74, z, 0.38);
    k.box('iron', postX - 0.45, 2.1, z, 0.008, 0.2, 0.008);
    halos.push({ x: postX - 0.45, y: 1.95, z, size: 1.4, strength: 0.75 });
  }
  // the carved tie-beam across the front, with dentils and a band of flowers
  k.box('carved', postX, WH + 0.06, 0, 0.22, 0.24, 2 * postZ + 0.5, { tile: 1.2 });
  k.box('carved', postX - 0.08, WH - 0.1, 0, 0.06, 0.08, 2 * postZ + 0.3, { tile: 1 });
  for (let z = -postZ; z <= postZ; z += 0.11) k.box('carved', postX - 0.1, WH - 0.17, z, 0.05, 0.05, 0.05, { tile: 0.3 });
  for (let z = -postZ + 0.15; z <= postZ; z += 0.34) rosette(postX - 0.11, WH + 0.06, z, 0.07, -Math.PI / 2);
  // a lantern hanging over the door from the tie-beam
  k.box('iron', postX, WH - 0.25, dc, 0.008, 0.3, 0.008);
  models.push({ model: 'lantern-brass', x: postX, y: WH - 0.78, z: dc, ry: 0, fit: { h: 0.4 }, lit: true }); // bottom at 1.97 m: clear of a 1.75 m visitor
  halos.push({ x: postX, y: WH - 0.6, z: dc, size: 1.3, strength: 0.55 });
  spills.push({ x: -HX - 2.0, y: 0.08, z: dc, size: 6.5, strength: 0.5 });

  /* ---------- roof: gables, deep front overhang, slate, soft snow, icicles, chimney ---------- */
  k.group = 'roof';
  const back = 0.6, roofLen = 2 * HX + back + FRONT, roofMid = (back - FRONT) / 2;
  for (const sgn of [-1, 1]) {
    const tri = new THREE.Shape();
    tri.moveTo(-HZ, 0); tri.lineTo(HZ, 0); tri.lineTo(0, RIDGE_Y - WH); tri.closePath();
    const g = new THREE.ExtrudeGeometry(tri, { depth: T, bevelEnabled: false });
    g.rotateY(sgn < 0 ? Math.PI / 2 : -Math.PI / 2);
    k.geometry('timber', g, sgn * HX, WH, 0, { tile: 1 });
    for (let s = -HZ + 0.25; s < HZ; s += 0.32) {
      const top = WH + (HZ - Math.abs(s)) * Math.tan(PITCH) - 0.05;
      if (top - WH > 0.1) k.box('timber', sgn * (HX + 0.015), (WH + top) / 2, s, 0.03, top - WH, 0.05, { tile: 1, color: '#d8c8b4' });
    }
  }
  // carved bargeboards at the front (over the porch) and back, following the slopes
  for (const [x, w] of [[-HX - FRONT, 0.06], [HX + back, 0.06]] as const) for (const side of [-1, 1]) {
    const len = (HZ + 0.6) / Math.cos(PITCH), mz = (side * (HZ + 0.6)) / 2, my = RIDGE_Y - ((HZ + 0.6) / 2) * Math.tan(PITCH) - 0.12;
    k.box('carved', x, my, mz, w, 0.3, len, { rx: side * PITCH, tile: 1 });
    if (x < 0) for (let t = 0.12; t < 0.95; t += 0.11) rosette(x - 0.04, RIDGE_Y - 0.12 - t * (HZ + 0.6) * Math.tan(PITCH), side * t * (HZ + 0.6), 0.06, -Math.PI / 2);
  }
  // the front gable is open over the porch: a carved board fills it above the tie-beam, with a sunburst of carved rays
  {
    const tri = new THREE.Shape();
    tri.moveTo(-HZ - 0.3, 0); tri.lineTo(HZ + 0.3, 0); tri.lineTo(0, (HZ + 0.3) * Math.tan(PITCH)); tri.closePath();
    const g = new THREE.ExtrudeGeometry(tri, { depth: 0.05, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    k.geometry('carved', g, px0 + 0.1, WH + 0.18, 0, { tile: 1 });
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.1 + (0.8 * i) / 8), L = 0.9;
      k.box('carved', px0 + 0.06, WH + 0.25 + (Math.sin(a) * L) / 2, (Math.cos(a) * L) / 2, 0.03, 0.05, L, { rx: -(Math.PI / 2 - a), tile: 0.5 });
    }
    rosette(px0 + 0.05, WH + 0.3, 0, 0.16, -Math.PI / 2);
  }
  const ls = (HZ + 0.6) / Math.cos(PITCH);
  for (const sgn of [-1, 1]) {
    const dz = (sgn * (HZ + 0.6)) / 2, rx = sgn * PITCH;
    const yMid = (RIDGE_Y + (RIDGE_Y - (HZ + 0.6) * Math.tan(PITCH))) / 2;
    k.box('slate', roofMid, yMid - 0.06, dz, roofLen, 0.12, ls, { rx, tile: 1, jitter: 4 });
    // boards under the overhang, seen from the porch
    k.box('timber', roofMid - (roofLen - FRONT) / 2 + 0.0, yMid - 0.15, dz, FRONT + 0.05, 0.03, ls, { rx, tile: 1, color: '#c9b89f' });
    k.at(roofMid, RIDGE_Y, 0, sgn > 0 ? 0 : Math.PI, () => k.geometry('snow', spread(snowSlope(roofLen - 0.05, ls, PITCH, sgn > 0 ? 3 : 4, sgn > 0 ? 0.26 : 0.22)), 0, 0, 0, { tile: 2 }));
    const eaveY = RIDGE_Y - (HZ + 0.6) * Math.tan(PITCH), ez = sgn * (HZ + 0.62);
    for (let x = -HX - FRONT; x < HX + back; x += 0.2 + rnd() * 0.22) {
      if (rnd() < 0.4) continue;
      const h = 0.06 + rnd() * 0.22;
      k.geometry('ice', new THREE.ConeGeometry(0.012 + rnd() * 0.012, h, 5).rotateX(Math.PI), x, eaveY - 0.12 - h / 2, ez);
    }
  }
  k.geometry('snow', new THREE.CapsuleGeometry(0.2, roofLen, 4, 12).rotateZ(Math.PI / 2).scale(1, 0.7, 1), roofMid, RIDGE_Y + 0.11, 0, { tile: 2 });
  const fire = place(fixed('fireplace').x + fixed('fireplace').w / 2, 0);
  const chim = { x: fire.x, z: -HZ + 0.3 };
  k.box('stone', chim.x, (WH + 5.25) / 2, chim.z, 0.95, 5.25 - WH, 0.75, { tile: 1 });
  k.box('stone', chim.x, 5.3, chim.z, 1.1, 0.12, 0.9, { tile: 1 });
  k.geometry('snow', snowPad(1.05, 0.1, 0.85, 5), chim.x, 5.38, chim.z, { tile: 2 });
  for (const dx of [-0.17, 0.17]) k.cyl('stone', chim.x + dx, 5.55, chim.z, 0.1, 0.11, 0.3, { tile: 1 }, 10);
  const smoke = { x: chim.x, y: 5.8, z: chim.z };

  /* ---------- the main sign: one hand-carved board with scrolled ends, on the front gable ---------- */
  k.group = 'porch';
  const signY = WH + 0.45, signW = 2.6, signH = signW * (640 / 1536);
  {
    const shape = new THREE.Shape(signOutline().map(([u, v]) => new THREE.Vector2((u * signW) / 2, (v * signH) / 2)));
    const board = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
    k.geometry('walnut', board.rotateY(-Math.PI / 2), px0 + 0.07, signY, 0, { tile: 1, color: '#7a5a42' });
    for (const s2 of [-0.95, 0.95]) { k.box('iron', px0 + 0.02, signY + signH / 2 + 0.1, s2, 0.02, 0.22, 0.02); k.sphere('iron', px0 - 0.0, signY + signH / 2 - 0.02, s2, 0.02); }
    k.geometry('snow', snowPad(signW * 0.78, 0.05, 0.1, 12), px0 - 0.02, signY + signH / 2 + 0.06, 0, { ry: Math.PI / 2, tile: 2 });
  }
  planes.push({ tex: 'main', x: px0 - 0.022, y: signY, z: 0, w: signW, h: signH, rot: [0, -Math.PI / 2, 0], glow: 0.14, alpha: true });
  halos.push({ x: px0 - 0.35, y: signY + 0.55, z: 0, size: 2.4, strength: 0.25 });

  /* ---------- outside the door: bench, planters, wall letter box, service planks, invitation easel ---------- */
  k.group = 'porch';
  { // bench under the left display window: carved ends, embroidered cushions, folded woollen blanket
    const bz = -1.75, bx = -HX - 0.28;
    k.geometry('wood', soft(0.42, 0.06, 1.3, 0.02), bx, 0.46, bz, { tile: 1, color: '#c9a27c' });
    for (const e of [-1, 1]) { k.box('wood', bx, 0.22, bz + e * 0.58, 0.38, 0.44, 0.06, { tile: 0.5, color: '#b08860' }); k.box('wood', bx + 0.15, 0.62, bz + e * 0.62, 0.08, 0.36, 0.06, { tile: 0.4 }); }
    k.box('wood', bx + 0.18, 0.78, bz, 0.06, 0.32, 1.3, { tile: 1, color: '#b08860' });
    k.geometry('fabric', soft(0.36, 0.06, 1.15, 0.025), bx, 0.52, bz, { color: PAL.madder, tile: 0.1 });
    k.geometry('fabric', soft(0.12, 0.34, 0.36, 0.06), bx + 0.1, 0.72, bz - 0.33, { color: PAL.saffron, rx: 0.15, ry: 0.2 });
    k.geometry('fabric', soft(0.12, 0.3, 0.34, 0.06), bx + 0.1, 0.7, bz + 0.1, { color: PAL.forest, ry: -0.2 });
    k.geometry('fabric', soft(0.34, 0.08, 0.34, 0.03), bx, 0.59, bz + 0.38, { color: PAL.wool, ry: 0.15 });
    for (let i = 0; i < 6; i++) k.box('fabric', bx + 0.18, 0.5 - i * 0.03, bz + 0.38 + (i - 2.5) * 0.05, 0.01, 0.06, 0.012, { color: PAL.wool }); // blanket fringe
    k.geometry('snow', snowPad(0.3, 0.03, 0.4, 3), bx - 0.05, 0.55, bz - 0.5, { tile: 2 });
    shadow(bx, bz, 1.6, 0.4, 0.06);
  }
  for (const [z, sd] of [[d0 - 0.42, 1], [d1 + 0.42, 2]] as const) { // planters with red berries and snowy leaves
    const x = -HX - 0.45;
    k.cyl('wood', x, 0.22, z, 0.24, 0.2, 0.44, { tile: 0.4, color: '#8a5a3a' });
    for (const y of [0.1, 0.34]) k.geometry('iron', new THREE.TorusGeometry(0.225, 0.01, 4, 20).rotateX(Math.PI / 2), x, y, z);
    for (let i = 0; i < 12; i++) {
      const a = rnd() * 6.28, r = rnd() * 0.18, y = 0.5 + rnd() * 0.3;
      k.geometry('pine', new THREE.ConeGeometry(0.05, 0.16, 5), x + Math.cos(a) * r, y, z + Math.sin(a) * r, { color: vary('#2f5a3a', 0.15), rx: rnd() - 0.5, rz: rnd() - 0.5 });
      if (rnd() < 0.5) k.sphere('snow', x + Math.cos(a) * r, y + 0.08, z + Math.sin(a) * r, 0.03);
    }
    for (let i = 0; i < 20; i++) { const a = rnd() * 6.28, r = rnd() * 0.2; k.sphere('painted', x + Math.cos(a) * r, 0.55 + rnd() * 0.32, z + Math.sin(a) * r, 0.018, { color: rnd() < 0.8 ? '#b01e1e' : '#e8e0d0' }); }
    k.geometry('snow', snowPad(0.36, 0.05, 0.36, sd), x, 0.46, z, { tile: 2 });
    lantern(x - 0.32, 0.05, z + (sd === 1 ? -0.1 : 0.1), 0.32);
    halos.push({ x: x - 0.32, y: 0.22, z, size: 0.9, strength: 0.6 });
  }
  { // red letter box on the front wall, right of the right window
    const x = -HX - 0.1, z = 2.82, y = 1.05;
    k.geometry('paint_out', soft(0.14, 0.44, 0.32, 0.03), x, y, z, { color: '#a3201b' });
    k.geometry('paint_out', soft(0.18, 0.06, 0.36, 0.02), x - 0.01, y + 0.25, z, { color: '#8a1a16' });
    k.box('dark', x - 0.075, y + 0.1, z, 0.01, 0.03, 0.18);
    planes.push({ tex: 'postbox', x: x - 0.072, y: y - 0.08, z, w: 0.26, h: 0.26, rot: [0, -Math.PI / 2, 0] });
    k.geometry('snow', snowPad(0.2, 0.03, 0.36, 9), x - 0.01, y + 0.3, z, { tile: 2 });
  }
  // the five service planks were removed from the porch post (review, 2 Dec 2026: too many signs at once);
  // the invitation board beside the door now carries the offer on its own.
  { // invitation board on a small wooden easel beside the door, turned a little toward the square
    const x = -HX - 0.92, z = 1.62, ry = -Math.PI / 2 + 0.25;
    k.at(x, 0, z, ry, () => {
      for (const s of [-0.26, 0.26]) k.box('wood', s, 0.62, 0.05, 0.05, 1.3, 0.05, { rx: -0.12, tile: 0.5, color: '#9a6a48' });
      k.box('wood', 0, 0.55, -0.22, 0.04, 1.15, 0.04, { rx: 0.35, tile: 0.5, color: '#9a6a48' });
      k.box('wood', 0, 0.44, 0.03, 0.62, 0.04, 0.08, { tile: 0.5 });
      k.box('wood', 0, 0.88, 0.0, 0.64, 0.84, 0.03, { rx: -0.12, tile: 0.6, color: '#6a4a30' });
      k.geometry('snow', snowPad(0.64, 0.03, 0.06, 31), 0, 1.31, -0.05, { tile: 2 });
    });
    const off = { x: Math.sin(ry) * 0.02, z: Math.cos(ry) * 0.02 };
    planes.push({ tex: 'invite', x: x + off.x, y: 0.88, z: z + off.z, w: 0.6, h: 0.8, rot: [-0.12, ry, 0], glow: 0.12 });
  }

  /* ---------- the signature board: hanging from a carved post, lit by a lantern, turned toward the street ---------- */
  {
    const bx = -HX - 2.25, bz = 3.75; // south front corner, where visitors arrive from the gate and the garden
    const mouth = toLocal(ARRIVAL.x, ARRIVAL.z);
    const ry = facing(mouth.x - bx, mouth.z - bz), dirX = Math.sin(ry), dirZ = Math.cos(ry);
    const side = { x: Math.cos(ry), z: -Math.sin(ry) }; // along the board
    k.box('stone', bx, 0.15, bz, 0.4, 0.3, 0.4, { tile: 1 });
    k.geometry('carved', turnedPost(2.45, 0.075), bx, 0.3, bz, { tile: 0.6 });
    k.geometry('snow', snowPad(0.4, 0.05, 0.4, 41), bx, 0.31, bz, { tile: 2 });
    // arm over the board, a carved bracket under it, chains and the board itself
    const armL = 1.35, ax = bx + side.x * armL / 2, az = bz + side.z * armL / 2;
    k.box('carved', ax, 2.62, az, 0.1, 0.12, armL, { ry, tile: 0.8 });
    k.geometry('snow', snowPad(0.1, 0.04, armL, 42), ax, 2.69, az, { ry, tile: 2 });
    k.at(bx, 2.18, bz, ry, () => k.geometry('carved', bracket(0.42, 0.06, false), 0, 0, 0, { ry: Math.PI / 2, tile: 0.5 }));
    const bw = 0.95, bh = 1.19, cx = bx + side.x * 0.72, cz = bz + side.z * 0.72, cy = 1.72;
    for (const e of [-0.36, 0.36]) {
      const ex = cx + side.x * e, ez = cz + side.z * e;
      k.box('iron', ex, (cy + bh / 2 + 2.56) / 2, ez, 0.012, 2.56 - cy - bh / 2, 0.012);
    }
    k.at(cx, cy, cz, ry, () => {
      k.box('wood', 0, 0, -0.025, bw + 0.02, bh + 0.02, 0.04, { tile: 0.6, color: '#8a6038' });
      k.geometry('snow', snowPad(bw - 0.05, 0.05, 0.08, 43), 0, bh / 2 + 0.01, -0.02, { tile: 2 });
    });
    planes.push({ tex: 'tagline', x: cx, y: cy, z: cz, w: bw, h: bh, rot: [0, ry, 0], glow: 0.14, alpha: true });
    planes.push({ tex: 'tagline-back', x: cx - dirX * 0.05, y: cy, z: cz - dirZ * 0.05, w: bw, h: bh, rot: [0, ry + Math.PI, 0], alpha: true });
    // lantern at the end of the arm, lighting the board
    const lx = bx + side.x * (armL - 0.05), lz = bz + side.z * (armL - 0.05);
    k.box('iron', lx, 2.42, lz, 0.008, 0.36, 0.008);
    lantern(lx + dirX * 0.05, 1.9, lz + dirZ * 0.05, 0.38);
    halos.push({ x: lx, y: 2.1, z: lz, size: 1.5, strength: 0.75 });
    halos.push({ x: cx + dirX * 0.4, y: cy, z: cz + dirZ * 0.4, size: 2.2, strength: 0.22 });
    spills.push({ x: cx + dirX * 1.2, y: 0.08, z: cz + dirZ * 1.2, size: 3.6, strength: 0.4 });
    shadow(bx, bz, 1.2, 0.35, 0.07);
  }

  /* ---------- natural stone slabs from the porch toward the square, set loosely with snow between ---------- */
  {
    const slab = (cx: number, cz: number, r0: number, rot: number) => {
      const n = 7 + Math.floor(rnd() * 3), pts: THREE.Vector2[] = [];
      for (let i = 0; i < n; i++) { const a2 = (i / n) * Math.PI * 2, r = r0 * (0.72 + rnd() * 0.4); pts.push(new THREE.Vector2(Math.cos(a2) * r * 1.25, Math.sin(a2) * r)); }
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 1 }).rotateX(-Math.PI / 2);
      k.geometry('paint_out', g, cx, 0.03 + rnd() * 0.012, cz, { ry: rot, color: vary(['#8f8a84', '#9c9489', '#857f78', '#a39a8e'][Math.floor(rnd() * 4)], 0.1) });
    };
    let x = px0 - 0.35;
    for (let i = 0; x > px0 - 5.2; i++) {
      const r0 = 0.24 + rnd() * 0.1, side = i % 2 ? 1 : -1;
      slab(x, side * (0.3 + rnd() * 0.12) + (rnd() - 0.5) * 0.1, r0, rnd() * 3);
      if (rnd() < 0.45) slab(x - 0.1, -side * (0.42 + rnd() * 0.1), 0.16 + rnd() * 0.06, rnd() * 3);
      x -= 0.5 + rnd() * 0.12;
    }
  }

  /* ---------- snow round the cottage, banked against the walls; clear on the porch and the path ---------- */
  {
    const gw = 2 * HX + 9, gd = 2 * HZ + 7, ox = -2.2, n = noise2(77);
    const g = new THREE.PlaneGeometry(gw, gd, 56, 40).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const bx = p.getX(i) + ox, bz = p.getZ(i);
      const edge = Math.min(gw / 2 - Math.abs(p.getX(i)), gd / 2 - Math.abs(bz));
      const under = Math.abs(bx) < HX + 0.05 && Math.abs(bz) < HZ + 0.05;
      const porch = bx < -HX + 0.05 && bx > px0 - 0.05 && Math.abs(bz) < HZ + 0.1;
      const path = bx < px0 + 0.2 && bx > px0 - 4.9 && Math.abs(bz) < 1.1;
      let y = 0.03 + 0.06 * n(bx * 0.7, bz * 0.7) + 0.02 * n(bx * 3, bz * 3);
      const gap = Math.max(Math.abs(bx) - HX, Math.abs(bz) - HZ);
      if (gap > 0 && gap < 0.9 && bx > -HX) y += 0.22 * (1 - gap / 0.9) ** 2 * (0.7 + 0.6 * n(bx * 1.3 + 4, bz * 1.3));
      y *= Math.min(1, Math.max(0, edge / 1.6));
      if (under || porch) y = -0.06; else if (path) y = Math.min(y, 0.05); // the slabs sit a little into the snow
      p.setY(i, y - (edge < 0.4 ? 0.05 : 0));
    }
    g.computeVertexNormals();
    k.geometry('snow', g, ox, 0, 0, { tile: 2, color: '#f6f8fc' });
  }

  /* ---------- interior shell: floor, ceiling, beams ---------- */
  k.group = 'static';
  k.box('dark', 0, 0.015, 0, IX, 0.03, IZ, { color: '#1e1812' });
  for (let z = -IZ / 2; z < IZ / 2 - 0.01;) {
    const bw = Math.min(IZ / 2 - z, 0.15 + rnd() * 0.07);
    let x = -IX / 2;
    while (x < IX / 2 - 0.01) {
      const len = Math.min(IX / 2 - x, 1.4 + rnd() * 2.2);
      const tone = ['#ffffff', '#efe3d2', '#f8f0e6', '#ddc9b0', '#fff6ea'][Math.floor(rnd() * 5)];
      k.box('floor', x + len / 2, 0.04, z + bw / 2, len - 0.006, 0.02, bw - 0.006, { color: vary(tone, 0.1), tile: 1, jitter: 9 });
      x += len;
    }
    z += bw;
  }
  k.group = 'ceil';
  for (let x = -IX / 2; x < IX / 2 - 0.01;) {
    const bw = Math.min(IX / 2 - x, 0.16 + rnd() * 0.06);
    k.box('ceiling', x + bw / 2, WH + 0.03, 0, bw - 0.005, 0.05, IZ, { color: vary('#ffffff', 0.1), tile: 1, jitter: 6 });
    x += bw;
  }
  for (const bx of [-2.6, -0.8, 1.0, 2.8]) k.box('timberI', bx, WH - 0.12, 0, 0.22, 0.24, IZ, { tile: 1, jitter: 5 });
  k.box('timberI', 0, WH - 0.1, 0, IX, 0.18, 0.2, { tile: 1 });
  // bunches of dried flowers and herbs hung upside down from the cross-beams, tied with twine (near the walls, not over the path)
  for (const [bx, bz] of [[-0.8, -1.9], [-0.8, 2.05], [1.0, -2.0], [1.0, 1.9], [2.8, -1.8]] as const) {
    const y = WH - 0.24;
    k.box('painted', bx, y + 0.05, bz, 0.003, 0.1, 0.003, { color: '#a47a4a' });
    k.cyl('pine', bx, y - 0.04, bz, 0.018, 0.008, 0.1, { color: '#7a7048' }, 7);                          // the stems, tied
    k.cyl('painted', bx, y - 0.005, bz, 0.012, 0.012, 0.012, { color: '#a47a4a' }, 7);
    for (let j = 0; j < 16; j++) {
      const a = rnd() * 6.28, r = 0.02 + rnd() * 0.045, hy = y - 0.12 - rnd() * 0.1;
      k.sphere('painted', bx + Math.cos(a) * r, hy, bz + Math.sin(a) * r, 0.012 + rnd() * 0.008, { color: vary(['#a86a6a', '#c9a8a0', '#c9a24a', '#8a7aa0', '#d8c8a0', '#7a8a5a'][j % 6], 0.08) });
    }
  }

  /* ---------- fireplace on the south (plan top) wall: dressed stone, carved mantel, fire ---------- */
  k.group = 'static';
  const fp = fixed('fireplace'), fc = place(fp.x + fp.w / 2, fp.d / 2);
  k.at(fc.x, 0, -IZ / 2 + 0.275, Math.PI / 2, () => {
    k.geometry('stoneI', soft(0.85, 0.09, 2.0, 0.02), -0.18, FLOOR + 0.045, 0, { tile: 1 });
    for (const sgn of [-1, 1]) {
      let y = FLOOR + 0.09;
      while (y < 1.0) {
        const h = Math.min(1.02 - y, 0.18 + rnd() * 0.12);
        k.geometry('stoneI', soft(0.52 + rnd() * 0.04, h - 0.01, 0.38 + rnd() * 0.06, 0.025), -0.02, y + h / 2, sgn * 0.58, { color: vary('#ffffff', 0.12), tile: 1 });
        y += h;
      }
    }
    k.geometry('stoneI', soft(0.56, 0.2, 1.6, 0.03), -0.02, 1.11, 0, { tile: 1 });
    k.geometry('walnut', soft(0.4, 0.07, 1.85, 0.015), -0.27, 1.25, 0, { tile: 1 });
    for (const sgn of [-1, 1]) k.geometry('walnut', bracket(0.2, 0.08, true), -0.07, 1.02, sgn * 0.72, { ry: Math.PI / 2, tile: 0.4 });
    k.geometry('stoneI', soft(0.4, WH - 1.3, 1.25, 0.03), 0.06, (1.3 + WH) / 2, 0, { tile: 1 });
    k.box('dark', 0.1, 0.56, 0, 0.32, 0.9, 0.74);
    for (const [y, z, r] of [[0.2, -0.1, 0.4], [0.2, 0.12, -0.35], [0.29, 0, 0.1]] as const) {
      k.geometry('painted', new THREE.CylinderGeometry(0.05, 0.06, 0.5, 8).rotateZ(Math.PI / 2).rotateY(Math.PI / 2 + r), 0.02, FLOOR + y, z, { color: '#3a2a1c' });
    }
    k.group = 'fire'; // the flames alone: hidden when the shared animated fire is placed at fireAnchor
    for (const [x, z, h, r] of [[0.0, 0, 0.4, 0.11], [0.02, 0.12, 0.28, 0.08], [0.02, -0.13, 0.26, 0.08], [-0.02, 0.04, 0.2, 0.06]] as const) {
      k.geometry('fire', new THREE.ConeGeometry(r, h, 8), x, FLOOR + 0.3 + h / 2, z, { color: h > 0.35 ? '#ff9a3a' : '#ff7a2a' });
    }
    k.sphere('fire', 0, FLOOR + 0.22, 0, 0.11, { color: '#ff7a2a' });
    k.group = 'static';
    // on the mantel: candles, a small brass pot, framed postcard
    for (const z of [-0.65, 0.68]) { k.cyl('brass', -0.28, 1.31, z, 0.03, 0.04, 0.06); k.cyl('paper', -0.28, 1.41, z, 0.018, 0.018, 0.14, { color: '#f3ead8' }); k.sphere('glow', -0.28, 1.5, z, 0.013); }
    k.geometry('walnut', soft(0.03, 0.26, 0.2, 0.008), -0.2, 1.42, 0.25, { rz: 0.12, tile: 0.2 });
  });
  const firePos: [number, number, number] = [fc.x, 0.8, -IZ / 2 + 0.6];
  const fireAnchor = { x: fc.x, y: FLOOR + 0.1, z: -IZ / 2 + 0.2, width: 0.74, height: 0.9, facing: 0 };
  halos.push({ x: fc.x, y: 0.6, z: -IZ / 2 + 0.4, size: 1.5, strength: 0.4 });
  planes.push({ tex: `postcard:${POSTCARD_SCENES[0]}`, x: fc.x + 0.25, y: 1.44, z: -IZ / 2 + 0.47, w: 0.18, h: 0.12, rot: [-0.12, 0, 0] });
  // firewood stacked beside the hearth
  { const f = fixed('firewood'), p = place(f.x, f.z);
    for (let row = 0; row < 5; row++) for (let i = 0; i < 4; i++) {
      const x = p.x + 0.08 + i * 0.14 + (row % 2) * 0.05, y = FLOOR + 0.07 + row * 0.12;
      if (x > p.x + f.w - 0.05) continue;
      k.geometry('wood', new THREE.CylinderGeometry(0.06, 0.063, f.d - 0.02, 11).rotateX(Math.PI / 2), x, y, p.z + f.d / 2, { color: vary('#7a5a3e', 0.15), tile: 0.4 });
      k.geometry('painted', new THREE.CircleGeometry(0.056, 11), x, y, p.z + f.d - 0.005, { color: vary('#c9a272', 0.1) });
    } }
  rugs.push({ x: fc.x, z: -IZ / 2 + 1.0, w: 1.6, d: 1.1, ry: Math.PI / 2, style: 'gudma' });
  spills.push({ x: fc.x, y: FLOOR + 0.012, z: -IZ / 2 + 1.0, size: 2.8, strength: 0.25 });

  // fireside bench with embroidered cushions and a woollen throw
  { const f = fixed('fireside bench'), p = place(f.x + f.w / 2, f.z + f.d / 2);
    k.geometry('wood', soft(f.w, 0.06, f.d - 0.06, 0.02), p.x, 0.45, p.z, { tile: 1, color: '#d0aa82' });
    for (const e of [-1, 1]) k.box('wood', p.x + e * (f.w / 2 - 0.06), 0.22, p.z, 0.06, 0.44, f.d - 0.1, { tile: 0.5, color: '#c09a72' });
    k.geometry('wood', soft(f.w, 0.07, 0.05, 0.02), p.x, 0.78, p.z + f.d / 2 - 0.04, { tile: 1, color: '#c9a37c' });   // a low carved back rail
    for (let j = 0; j < 6; j++) k.geometry('wood', leg(0.28, 0.014), p.x - f.w / 2 + 0.12 + j * ((f.w - 0.24) / 5), 0.48, p.z + f.d / 2 - 0.04, { tile: 0.3, color: '#c09a72' });
    pillow(p.x, 0.52, p.z, f.w - 0.12, 0.1, f.d - 0.12, '#c9b9a0');                                   // long seat cushion
    pillow(p.x - 0.42, 0.72, p.z + 0.13, 0.4, 0.13, 0.36, '#8a3a40', { rx: Math.PI / 2 - 0.25 });       // back cushions, burgundy and sage
    pillow(p.x + 0.05, 0.7, p.z + 0.14, 0.36, 0.12, 0.32, '#8a9a78', { rx: Math.PI / 2 - 0.3, rz: 0.12 });
    // a folded woollen blanket at the end of the bench, one end falling over the front edge
    pillow(p.x + 0.46, 0.6, p.z + 0.02, 0.4, 0.06, 0.3, '#efe6d4', { mat: 'wool', ry: 0.1 });
    k.geometry('wool', drapeGeo(0.38, 0.26, 0.01, 0.035, 11), p.x + 0.46, 0.585, p.z - (f.d - 0.12) / 2 + 0.02, { color: '#e9dfcc', ry: Math.PI + 0.08 });
    shadow(p.x, p.z, 1.6, 0.45);
  }
  { // a little round side table by the fire: books, a cup of tea, a candle
    const f = fixed('fireside side table'), p = place(f.x + f.w / 2, f.z + f.d / 2), ty = FLOOR + 0.55;
    k.cyl('walnut', p.x, ty - 0.015, p.z, 0.22, 0.22, 0.03, { tile: 0.4 }, 20);
    k.geometry('wood', leg(0.5, 0.03), p.x, FLOOR + 0.02, p.z, { tile: 0.3, color: '#c09a72' });
    k.cyl('walnut', p.x, FLOOR + 0.02, p.z, 0.16, 0.18, 0.04, { tile: 0.3 }, 14);
    for (let j = 0; j < 3; j++) k.geometry('leather', soft(0.15, 0.035, 0.21, 0.006), p.x - 0.04, ty + 0.018 + j * 0.036, p.z + 0.02, { color: ['#5a3524', '#3f5a48', '#7a4a3a'][j], ry: 0.3 - j * 0.25 });
    k.geometry('ceramic', new THREE.CylinderGeometry(0.055, 0.05, 0.008, 16), p.x + 0.1, ty + 0.004, p.z - 0.1, { color: '#f1ede4' });
    k.geometry('ceramic', cup(0.07, 0.033), p.x + 0.1, ty + 0.008, p.z - 0.1, { color: '#e8e2d6' });
    k.cyl('painted', p.x + 0.1, ty + 0.066, p.z - 0.1, 0.029, 0.029, 0.004, { color: '#9a6a3a' });
    k.cyl('brass', p.x + 0.12, ty + 0.01, p.z + 0.12, 0.03, 0.035, 0.02); k.cyl('paper', p.x + 0.12, ty + 0.06, p.z + 0.12, 0.013, 0.014, 0.08, { color: '#f3ead8' });
    k.sphere('glow', p.x + 0.12, ty + 0.11, p.z + 0.12, 0.01); halos.push({ x: p.x + 0.12, y: ty + 0.12, z: p.z + 0.12, size: 0.35, strength: 0.55 });
    shadow(p.x, p.z, 0.6, 0.45);
  }
  // the sleeping cat on a cushion by the hearth. Each part is its own kit group (cat-cushion, cat-body, cat-head,
  // cat-ear-l, cat-ear-r, cat-tail) so the town's animation layer can let it breathe and stir (src/anim/town/cat.ts);
  // same geometry, colours and placement as before. Back to 'static' afterwards.
  { const p = place(CG.cat.x, CG.cat.z);
    k.group = 'cat-cushion';
    k.geometry('fabric', soft(0.46, 0.08, 0.4, 0.04), p.x, FLOOR + 0.04, p.z, { color: PAL.madder });
    k.at(p.x, FLOOR + 0.12, p.z, 0.6, () => {
      k.group = 'cat-body';
      k.geometry('painted', new THREE.SphereGeometry(0.12, 14, 10).scale(1.25, 0.6, 0.95), 0, 0.02, 0, { color: '#efe8dc' });
      k.geometry('painted', new THREE.SphereGeometry(0.07, 10, 8).scale(1.2, 0.6, 1), 0.05, 0.06, -0.04, { color: '#c8782e' });
      k.geometry('painted', new THREE.SphereGeometry(0.06, 10, 8).scale(1, 0.6, 1), -0.07, 0.05, 0.04, { color: '#2e2622' });
      k.group = 'cat-head';
      k.geometry('painted', new THREE.SphereGeometry(0.065, 12, 10), 0.14, 0.03, 0.05, { color: '#efe8dc' });
      k.geometry('painted', new THREE.SphereGeometry(0.04, 8, 6).scale(1, 0.7, 1), 0.16, 0.06, 0.03, { color: '#c8782e' });
      for (const e of [-1, 1]) {
        k.group = e < 0 ? 'cat-ear-l' : 'cat-ear-r';
        k.geometry('painted', new THREE.ConeGeometry(0.022, 0.05, 4), 0.15 + e * 0.01, 0.1, 0.05 + e * 0.035, { color: '#c8782e', rz: -0.3 });
      }
      k.group = 'cat-tail';
      k.geometry('painted', new THREE.TorusGeometry(0.11, 0.02, 6, 16, Math.PI * 1.1).rotateX(Math.PI / 2), -0.02, -0.02, 0.02, { color: '#2e2622' });
    });
    k.group = 'static';
    shadow(p.x, p.z, 0.7, 0.4);
  }

  /* ---------- the writer's desk: the centrepiece ---------- */
  const desk = fixed('writer desk'), dp = place(desk.x + desk.w / 2, desk.z + desk.d / 2), top = FLOOR + 0.76;
  {
    const L = desk.d, D = desk.w; // along z, along x
    k.geometry('walnut', soft(D + 0.06, 0.05, L + 0.06, 0.018), dp.x, top - 0.025, dp.z, { tile: 1 });
    k.box('leather', dp.x + 0.02, top + 0.002, dp.z, D - 0.2, 0.004, L - 0.3, { color: '#3d4a36' });
    for (const e of [-1, 1]) { // two pedestals of drawers
      const pz = dp.z + e * (L / 2 - 0.25);
      k.box('walnut', dp.x, FLOOR + 0.35, pz, D - 0.04, 0.68, 0.46, { tile: 1 });
      for (let j = 0; j < 3; j++) {
        const y = FLOOR + 0.13 + j * 0.21;
        k.geometry('walnut', soft(0.02, 0.17, 0.4, 0.008), dp.x + D / 2 - 0.02, y, pz, { tile: 0.4 });
        k.sphere('brass', dp.x + D / 2, y, pz, 0.017);
      }
      k.geometry('walnut', soft(0.02, 0.6, 0.4, 0.008), dp.x - D / 2 + 0.03, FLOOR + 0.35, pz, { tile: 0.4 }); // carved panel on the visitors' side
      rosette(dp.x - D / 2 + 0.01, FLOOR + 0.42, pz, 0.08, -Math.PI / 2);
      k.box('walnut', dp.x, FLOOR + 0.02, pz, D + 0.02, 0.04, 0.5, { tile: 0.5 });
    }
    k.geometry('walnut', soft(0.025, 0.45, L - 1.0, 0.01), dp.x - D / 2 + 0.06, FLOOR + 0.5, dp.z, { tile: 0.5 });
    rugs.push({ x: dp.x - 0.4, z: dp.z, w: 2.4, d: 2.7, ry: Math.PI / 2 + 0.04, style: 'tibetan' });
    shadow(dp.x, dp.z, 2.4, 0.5);
    spills.push({ x: dp.x - 0.3, y: FLOOR + 0.012, z: dp.z, size: 2.6, strength: 0.12 });

    // on the desk (the writer sits at +x): lamp, ink, paper, wax, flowers, chai, notebooks
    const ty = top + 0.004;
    { // brass banker's lamp with an amber glass shade, on her left
      const lx = dp.x + 0.15, lz = dp.z - 0.62;
      k.cyl('brass', lx, ty + 0.015, lz, 0.08, 0.09, 0.03);
      k.cyl('brass', lx, ty + 0.2, lz, 0.012, 0.012, 0.36);
      k.box('brass', lx - 0.05, ty + 0.37, lz, 0.1, 0.012, 0.012);
      k.geometry('glass', new THREE.CylinderGeometry(0.06, 0.06, 0.2, 16, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI / 2), lx - 0.1, ty + 0.33, lz, {});
      k.geometry('glow', new THREE.CylinderGeometry(0.055, 0.055, 0.19, 16, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI / 2), lx - 0.1, ty + 0.328, lz, { color: '#ffc46a' });
      halos.push({ x: lx - 0.08, y: ty + 0.3, z: lz, size: 0.7, strength: 0.32 });
      spills.push({ x: dp.x, y: ty + 0.006, z: dp.z - 0.4, size: 1.1, strength: 0.16 });
    }
    // glass inkpots with a dip pen, and a fountain pen on its tray
    for (const [ix, iz, col] of [[dp.x - 0.05, dp.z + 0.42, '#1b2340'], [dp.x + 0.05, dp.z + 0.52, '#3a1420']] as const) {
      k.cyl('glass', ix, ty + 0.035, iz, 0.032, 0.036, 0.07, {}, 12);
      k.cyl('painted', ix, ty + 0.025, iz, 0.028, 0.028, 0.045, { color: col }, 12);
      k.cyl('brass', ix, ty + 0.075, iz, 0.018, 0.018, 0.012, {}, 10);
    }
    k.cyl('wood', dp.x - 0.09, ty + 0.14, dp.z + 0.4, 0.005, 0.004, 0.2, { rz: 0.35, color: '#2a1a10' });
    k.box('walnut', dp.x + 0.08, ty + 0.008, dp.z + 0.22, 0.06, 0.016, 0.22, { tile: 0.2 });
    k.cyl('painted', dp.x + 0.08, ty + 0.025, dp.z + 0.22, 0.007, 0.007, 0.15, { rx: Math.PI / 2, color: '#1a1a22' });
    k.cyl('brass', dp.x + 0.08, ty + 0.025, dp.z + 0.3, 0.0072, 0.0072, 0.03, { rx: Math.PI / 2 });
    // handmade paper: the half-written letter in front of her, more sheets, envelopes tied with thread
    planes.push({ tex: 'letterhalf:0', x: dp.x + 0.1, y: ty + 0.003, z: dp.z + 0.02, w: 0.24, h: 0.31, rot: [-Math.PI / 2, 0, Math.PI / 2 + 0.06], alpha: true });
    planes.push({ tex: 'letter:1', x: dp.x - 0.18, y: ty + 0.002, z: dp.z - 0.18, w: 0.22, h: 0.28, rot: [-Math.PI / 2, 0, Math.PI / 2 - 0.25], alpha: true });
    planes.push({ tex: 'letter:3', x: dp.x - 0.22, y: ty + 0.004, z: dp.z - 0.1, w: 0.22, h: 0.28, rot: [-Math.PI / 2, 0, Math.PI / 2 + 0.3], alpha: true });
    for (let i = 0; i < 4; i++) {
      const ex = dp.x - 0.12, ez = dp.z + 0.72, y = ty + 0.006 + i * 0.009;
      k.box('paper', ex, y, ez, 0.12, 0.008, 0.19, { color: PAPER[i + 2], ry: (rnd() - 0.5) * 0.2 });
      if (i === 3) planes.push({ tex: 'env:4', x: ex, y: y + 0.0045, z: ez, w: 0.12, h: 0.19, rot: [-Math.PI / 2, 0, Math.PI / 2] });
    }
    k.box('painted', dp.x - 0.12, ty + 0.042, dp.z + 0.72, 0.125, 0.004, 0.006, { color: '#a47a4a' });
    k.box('painted', dp.x - 0.12, ty + 0.042, dp.z + 0.72, 0.006, 0.004, 0.195, { color: '#a47a4a' });
    // wax sealing: sticks of red and burgundy wax, a brass seal on a turned handle, a fresh seal on an envelope
    for (const [dz, col] of [[0, '#9b1c1c'], [0.03, '#6e1a2a'], [0.06, '#b32a20']] as const) k.cyl('painted', dp.x - 0.3, ty + 0.012, dp.z - 0.48 + dz, 0.01, 0.01, 0.14, { rz: Math.PI / 2, ry: 0.2, color: col });
    k.cyl('wood', dp.x - 0.26, ty + 0.06, dp.z - 0.32, 0.016, 0.022, 0.09, { color: '#5a2e1a' });
    k.cyl('brass', dp.x - 0.26, ty + 0.012, dp.z - 0.32, 0.02, 0.022, 0.025);
    k.box('paper', dp.x - 0.06, ty + 0.004, dp.z - 0.34, 0.13, 0.006, 0.2, { color: PAPER[0], ry: 0.4 });
    k.geometry('painted', new THREE.CylinderGeometry(0.024, 0.026, 0.006, 12), dp.x - 0.06, ty + 0.009, dp.z - 0.34, { color: '#9b1c1c' });
    // pressed flowers drying between sheets
    for (let i = 0; i < 6; i++) k.geometry('painted', new THREE.CircleGeometry(0.014, 5).rotateX(-Math.PI / 2), dp.x - 0.2 + rnd() * 0.08, ty + 0.007, dp.z - 0.12 + rnd() * 0.1, { color: ['#b8445a', '#e2a0b0', '#d8b04a'][i % 3] });
    // chai in a ceramic cup on a saucer, on her right
    k.geometry('ceramic', new THREE.CylinderGeometry(0.06, 0.055, 0.008, 18), dp.x + 0.22, ty + 0.004, dp.z + 0.36, { color: '#f1ede4' });
    k.geometry('ceramic', cup(0.075, 0.035), dp.x + 0.22, ty + 0.008, dp.z + 0.36, { color: '#f1ede4' });
    k.cyl('painted', dp.x + 0.22, ty + 0.07, dp.z + 0.36, 0.031, 0.031, 0.004, { color: '#9a6a3a' });
    // a small earthenware vase of dried flowers and grasses from the hillside: everlastings, lavender, seed heads
    { const vx = dp.x - 0.22, vz = dp.z - 0.68;
      k.geometry('wood', new THREE.LatheGeometry([[0, 0], [0.042, 0], [0.056, 0.045], [0.05, 0.1], [0.028, 0.14], [0.034, 0.165], [0, 0.165]].map(([a, b]) => new THREE.Vector2(a, b)), 16), vx, ty, vz, { color: '#9a6e52', tile: 0.15 });
      for (let i = 0; i < 14; i++) {
        const a = rnd() * 6.28, h = 0.08 + rnd() * 0.11, lean = 0.07 + rnd() * 0.1, kind = i % 4;
        const fx = vx + Math.cos(a) * lean, fy = ty + 0.15 + h, fz = vz + Math.sin(a) * lean;
        k.cyl('pine', vx + Math.cos(a) * lean / 2, ty + 0.15 + h / 2, vz + Math.sin(a) * lean / 2, 0.0018, 0.0024, h, { color: vary('#6e6440', 0.12), rx: Math.sin(a) * lean * 4, rz: -Math.cos(a) * lean * 4 });
        if (kind === 0) for (let j = 0; j < 4; j++) k.sphere('painted', fx + (rnd() - 0.5) * 0.03, fy + (rnd() - 0.5) * 0.02, fz + (rnd() - 0.5) * 0.03, 0.011, { color: vary('#d8c290', 0.08) });          // everlastings
        else if (kind === 1) k.geometry('painted', new THREE.ConeGeometry(0.006, 0.055, 6), fx, fy - 0.015, fz, { color: vary('#8a7aa0', 0.1), rx: Math.sin(a) * 0.3 });                                   // lavender
        else if (kind === 2) k.geometry('painted', new THREE.SphereGeometry(0.01, 6, 5).scale(0.7, 1.8, 0.7), fx, fy + 0.012, fz, { color: vary('#b8a274', 0.08) });                                       // grass plume
        else blossom(fx, fy, fz, 0.02, vary('#b98a88', 0.1).getStyle(), 'painted');                                                                                                                // a dried rose-pink flower
      } }
    // a small stack of stationery: cream sheets, envelopes, and a box of correspondence cards tied with a ribbon
    for (let i = 0; i < 6; i++) k.box('paper', dp.x + 0.335, ty + 0.002 + i * 0.003, dp.z + 0.19, 0.15, 0.0028, 0.2, { color: PAPER[(i * 3) % PAPER.length], ry: 0.06 + (rnd() - 0.5) * 0.06 });
    k.box('paper', dp.x + 0.33, ty + 0.03, dp.z + 0.19, 0.11, 0.02, 0.15, { color: '#d9c8a8', ry: -0.1 });
    k.box('painted', dp.x + 0.33, ty + 0.03, dp.z + 0.19, 0.008, 0.021, 0.152, { color: '#6e2430', ry: -0.1 });
    shadows.push({ x: dp.x + 0.33, y: ty + 0.0012, z: dp.z + 0.19, size: 0.3, strength: 0.35 });
    // a stack of old notebooks and a candle on a brass holder
    for (let i = 0; i < 4; i++) k.geometry('leather', soft(0.15, 0.03, 0.21, 0.006), dp.x + 0.18, ty + 0.016 + i * 0.031, dp.z + 0.68, { color: ['#5a3524', '#2f4a3a', '#6a3a2a', '#3a3050'][i], ry: (rnd() - 0.5) * 0.3 });
    k.cyl('brass', dp.x - 0.33, ty + 0.01, dp.z + 0.2, 0.04, 0.045, 0.02);
    k.cyl('paper', dp.x - 0.33, ty + 0.07, dp.z + 0.2, 0.014, 0.014, 0.1, { color: '#f3ead8' });
    k.sphere('glow', dp.x - 0.33, ty + 0.13, dp.z + 0.2, 0.011);
    for (let j = 0; j < 4; j++) k.geometry('paper', new THREE.SphereGeometry(0.006, 5, 4).scale(1, 2.2, 1), dp.x - 0.33 + Math.cos(j * 1.7) * 0.014, ty + 0.1 - j * 0.012, dp.z + 0.2 + Math.sin(j * 1.7) * 0.014, { color: '#efe4cc' }); // wax drips
    for (let j = 0; j < 4; j++) k.box('brass', dp.x + 0.18 + 0.074, ty + 0.016 + j * 0.031, dp.z + 0.68, 0.002, 0.004, 0.16, { ry: 0 }); // gilt lines on the spines
    halos.push({ x: dp.x - 0.33, y: ty + 0.14, z: dp.z + 0.2, size: 0.35, strength: 0.45 });
  }
  const deskLight: [number, number, number] = [dp.x - 0.2, top + 0.95, dp.z - 0.2]; // high, so it pools softly instead of burning the desk
  // soft contact shadows under the things on the desk (lamp, inkpots, cup, vase, notebooks, candle, photo frame)
  for (const [dx, dz, sz] of [[0.15, -0.62, 0.26], [-0.05, 0.42, 0.11], [0.05, 0.52, 0.11], [0.22, 0.36, 0.17], [-0.22, -0.68, 0.17], [0.18, 0.68, 0.3], [-0.33, 0.2, 0.12], [-0.3, 0.6, 0.18], [-0.05, 0.6, 0.11], [-0.26, -0.32, 0.08]] as const)
    shadows.push({ x: dp.x + dx, y: top + 0.0052, z: dp.z + dz, size: sz, strength: 0.42 });
  // the writer's chair and the two visitors' chairs (models), and a hanging brass lantern over the desk
  { const w = place(CG.writer.x, CG.writer.z); woodChair(w.x, w.z, facing(-1, 0), UPHOLSTERY.sage, 'charcoal'); }
  // the two visitor chairs match: same chair, finish and burgundy cushions, no shawls
  (['visitor chair A', 'visitor chair B'] as const).forEach((id) => {
    const st = seat(id), p = place(st.x, st.z);
    woodChair(p.x, p.z, facing(1, 0) + (id.endsWith('A') ? 0.1 : -0.1), UPHOLSTERY.burgundy);
  });
  k.box('iron', dp.x, WH - 0.4, dp.z, 0.008, 0.6, 0.008);
  models.push({ model: 'lantern-brass', x: dp.x, y: WH - 1.18, z: dp.z, ry: 0.3, fit: { h: 0.5 }, lit: true });

  /* ---------- the letter wall: a pigeonhole cabinet behind the writer ---------- */
  {
    const f = fixed('letter wall'), p = place(f.x, f.z), x0 = p.x, z0 = p.z, depth = f.w, len = f.d;
    const xFront = x0, y0 = FLOOR + 0.55, y1 = 2.32, cols = 13, rows = 7, cw = len / cols, ch = (y1 - y0) / rows;
    // base cupboard with drawers and brass pulls
    k.box('walnut', x0 + depth / 2, FLOOR + 0.27, z0 + len / 2, depth, 0.54, len, { tile: 1 });
    for (let i = 0; i < 6; i++) {
      const zc = z0 + (i + 0.5) * (len / 6);
      k.geometry('walnut', soft(0.02, 0.4, len / 6 - 0.06, 0.008), xFront - 0.005, FLOOR + 0.28, zc, { tile: 0.4 });
      k.geometry('brass', new THREE.TorusGeometry(0.025, 0.005, 6, 12, Math.PI).rotateY(Math.PI / 2), xFront - 0.02, FLOOR + 0.34, zc);
      planes.push({ tex: 'label', x: xFront - 0.017, y: FLOOR + 0.22, z: zc, w: 0.08, h: 0.035, rot: [0, -Math.PI / 2, 0] });
    }
    k.box('walnut', x0 + depth / 2 + 0.01, y0 + (y1 - y0) / 2, z0 + len / 2, 0.03, y1 - y0, len, { tile: 1 }); // back
    k.box('walnut', x0 + depth / 2, y1 + 0.03, z0 + len / 2, depth + 0.06, 0.06, len + 0.08, { tile: 1 });
    k.box('carved', x0 - 0.02, y1 + 0.11, z0 + len / 2, 0.06, 0.12, len + 0.14, { tile: 1 });
    for (let s = z0; s <= z0 + len + 0.01; s += 0.25) rosette(x0 - 0.05, y1 + 0.11, s, 0.045, -Math.PI / 2);
    for (let c = 0; c <= cols; c++) k.box('walnut', x0 + depth / 2, (y0 + y1) / 2, z0 + c * cw, depth, y1 - y0, 0.018, { tile: 0.5 });
    for (let r = 0; r <= rows; r++) k.box('walnut', x0 + depth / 2, y0 + r * ch, z0 + len / 2, depth, 0.018, len, { tile: 0.5 });
    // every cell different (the signature feature): envelopes showing real fronts and backs (handwritten addresses,
    // stamps, postmarks, flaps and wax seals), bundles tied with twine, rolled letters, old photographs, handwritten
    // slips in Hindi and English, postcards and dried flowers; a few cells nearly empty. All the faces come from one
    // letter-wall atlas (wallPlanes), so the whole wall stays a handful of draw calls.
    const ENV = ['#efe4cc', '#e9dcc0', '#d9c4a0', '#b58a5a', '#c9a06a', '#9fb4c8', '#d9a5a5', '#a9b89a', '#f2ece0', '#e6d2c4', '#cfc0e0'];
    let envIx = 0, noteIx = 0, photoIx = 0, cardIx = 0;
    const nextEnv = (back?: boolean) => {
      let i = (envIx++ * 7) % WALL_ENVELOPES;
      if (back !== undefined && wallEnvelopeInfo(i).back !== back) i = (i + 1) % WALL_ENVELOPES;
      return i;
    };
    /** An envelope standing on one corner of its long edge, leaning a little sideways, its face toward the room. */
    const standEnv = (ex: number, by: number, cz: number, ew: number, eh: number, lean: number, thick: number, back?: boolean) => {
      const i = nextEnv(back), info = wallEnvelopeInfo(i), s = Math.abs(Math.sin(lean));
      const cy = by + (eh / 2) * Math.cos(lean) + (ew / 2) * s;
      k.box('paper', ex + thick / 2, cy, cz, thick, eh, ew, { color: vary(info.paper, 0.03), rx: lean });
      wallPlanes.push({ tex: `wenv:${i}`, x: ex - 0.0012, y: cy, z: cz, w: ew, h: eh, rot: [lean, -Math.PI / 2, 0] });
      if (info.seal) { // the seal stands proud of the paper
        const dy = -0.08 * eh;
        k.geometry('painted', new THREE.CylinderGeometry(ew * 0.062, ew * 0.068, 0.004, 10).rotateZ(Math.PI / 2), ex - 0.0025, cy + dy * Math.cos(lean), cz + dy * Math.sin(lean), { color: info.seal });
      }
    };
    /** A card (photograph, note, postcard) leaning back against the cell, with a little thickness behind its face. */
    const leanCard = (tex: string, x: number, by: number, cz: number, w: number, h: number, tilt: number, colour: string) => {
      const cy = by + (h / 2) * Math.cos(tilt), cx = x - Math.sin(tilt) * (h / 2);
      k.box('paper', cx + 0.0012 * Math.cos(tilt), cy + 0.0012 * Math.sin(tilt), cz, 0.0024, h, w, { color: colour, rz: tilt });
      wallPlanes.push({ tex, x: cx - 0.0006 * Math.cos(tilt), y: cy - 0.0006 * Math.sin(tilt), z: cz, w, h, rot: [tilt, -Math.PI / 2, 0], order: 'YXZ' });
    };
    /** A stack of letters lying flat, each a little askew, tied with twine and a bow; the top envelope shows its face. */
    const bundle = (cx: number, by: number, cz: number, n: number, twine: string, bow = true) => {
      const ew = cw - 0.045, ed = ew / 1.6;
      let y = by, top = 0, turn = 0;
      for (let e = 0; e < n; e++) {
        const t = 0.005 + rnd() * 0.006, i = nextEnv(); turn = (rnd() - 0.5) * 0.12; top = i;
        k.box('paper', cx + (rnd() - 0.5) * 0.012, y + t / 2, cz + (rnd() - 0.5) * 0.01, ed + (rnd() - 0.5) * 0.014, t, ew + (rnd() - 0.5) * 0.016, { color: vary(wallEnvelopeInfo(i).paper, 0.04), ry: turn });
        y += t;
      }
      wallPlanes.push({ tex: `wenv:${top}`, x: cx, y: y + 0.0008, z: cz, w: ew, h: ed, rot: [-Math.PI / 2, 0, -Math.PI / 2 + turn] });
      const H = y - by + 0.003, my = by + H / 2 - 0.001;
      k.box('painted', cx, my, cz, 0.003, H, ew + 0.004, { color: twine, ry: turn });
      k.box('painted', cx, my, cz, ed + 0.004, H, 0.003, { color: twine, ry: turn });
      if (bow) for (const e of [-1, 1]) {
        k.geometry('painted', new THREE.TorusGeometry(0.011, 0.0017, 4, 10).scale(1.3, 0.8, 1).rotateX(-Math.PI / 2 + 0.3), cx + e * 0.012, y + 0.004, cz, { color: twine, ry: e * 0.4 });
        k.box('painted', cx - e * 0.004, y + 0.002, cz + 0.012 + e * 0.006, 0.003, 0.002, 0.03, { color: twine, ry: e * 0.5 });
      }
      return y;
    };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const eye = r >= 2 && r <= 4;
      let roll = rnd();
      if (eye && roll < 0.1) roll = 0.1 + roll * 2.8;                     // the cells at eye level are never empty
      const cz = z0 + (c + 0.5) * cw, by = y0 + r * ch + 0.009, room = ch - 0.035;
      if (roll < 0.09) {                                                  // nearly empty: one envelope lying in it
        k.box('paper', xFront + 0.2, by + 0.003, cz, 0.12, 0.006, cw - 0.06, { color: vary(ENV[Math.floor(rnd() * ENV.length)], 0.05), ry: (rnd() - 0.5) * 0.3 });
        continue;
      }
      if (roll < 0.38) {                                                  // envelopes standing, fronts and backs, in many sizes
        const n = 1 + Math.floor(rnd() * 3);
        for (let e = n - 1; e >= 0; e--) {
          const ew = cw - 0.03 - rnd() * 0.05, eh = Math.min(room - 0.02, ew / (1.45 + rnd() * 0.3)), lean = (rnd() - 0.5) * 0.22;
          standEnv(xFront + 0.05 + e * 0.07 + rnd() * 0.015, by, cz + (rnd() - 0.5) * 0.02, ew, eh, lean, 0.004 + rnd() * 0.005, e === 0 && rnd() < 0.5 ? true : undefined);
        }
        if (rnd() < 0.3) leanCard(`wnote:${noteIx++ % WALL_NOTES.length}`, xFront + 0.2, by, cz + 0.03, 0.12, 0.085, -0.12, '#f2ead8'); // a slip tucked behind
        continue;
      }
      if (roll < 0.52) {                                                  // a bundle tied with twine or a ribbon
        bundle(xFront + 0.14 + rnd() * 0.05, by, cz, 5 + Math.floor(rnd() * 5), rnd() < 0.7 ? '#a47a4a' : ['#a8323a', '#3f6b8a', '#6e2430'][Math.floor(rnd() * 3)]);
        if (rnd() < 0.5) standEnv(xFront + 0.34, by, cz, cw - 0.04, Math.min(room - 0.02, 0.12), (rnd() - 0.5) * 0.1, 0.005);
        continue;
      }
      if (roll < 0.6) {                                                   // rolled letters tied with ribbon
        const n = 1 + Math.floor(rnd() * 3), ribbon = ['#a8323a', '#c9963a', '#3f6b8a', '#6e2430'][Math.floor(rnd() * 4)];
        for (let e = 0; e < n; e++) {
          const ry2 = (rnd() - 0.5) * 0.5, y = by + 0.021 + e * 0.041, len = cw - 0.03 - rnd() * 0.03;
          k.cyl('paper', xFront + 0.12 + e * 0.02, y, cz + (rnd() - 0.5) * 0.03, 0.02, 0.02, len, { rx: Math.PI / 2, ry: ry2, color: vary(ENV[Math.floor(rnd() * 4)], 0.06) });
          k.cyl('painted', xFront + 0.12 + e * 0.02, y, cz, 0.0215, 0.0215, 0.012, { rx: Math.PI / 2, ry: ry2, color: ribbon });
        }
        continue;
      }
      if (roll < 0.68) {                                                  // an old photograph leaning on the letters behind it
        standEnv(xFront + 0.26, by, cz, cw - 0.04, Math.min(room - 0.02, 0.13), 0.02, 0.006);
        leanCard(`photo:${photoIx++ % WALL_PHOTOS}`, xFront + 0.1, by, cz + (rnd() - 0.5) * 0.03, 0.1, 0.125, -0.16, '#efe8d8');
        continue;
      }
      if (roll < 0.76) {                                                  // a handwritten note propped up, an envelope behind
        standEnv(xFront + 0.25, by, cz + 0.01, cw - 0.035, Math.min(room - 0.02, 0.125), (rnd() - 0.5) * 0.12, 0.005, true);
        leanCard(`wnote:${noteIx++ % WALL_NOTES.length}`, xFront + 0.08, by, cz - 0.01, 0.15, 0.106, -0.2, '#f2ead8');
        continue;
      }
      if (roll < 0.83) {                                                  // postcards, one leaning on another
        for (let e = 0; e < 2; e++) leanCard(`postcard:${POSTCARD_SCENES[cardIx++ % POSTCARD_SCENES.length]}`, xFront + 0.08 + e * 0.1, by, cz + (e ? 0.015 : -0.01), 0.165, 0.11, -0.14 - e * 0.05, '#f3ead6');
        continue;
      }
      if (roll < 0.9) {                                                   // a bunch of dried flowers tied with thread, lying on a letter
        k.box('paper', xFront + 0.16, by + 0.003, cz, 0.17, 0.006, cw - 0.05, { color: vary(ENV[0], 0.05), ry: 0.1 });
        for (let e = 0; e < 6; e++) {
          const zz = cz + (rnd() - 0.5) * 0.05, a = (rnd() - 0.5) * 0.5;
          k.cyl('pine', xFront + 0.12, by + 0.01 + e * 0.003, zz, 0.0018, 0.0018, cw - 0.04, { rx: Math.PI / 2, ry: a, color: vary('#7a744a', 0.15) });
          const head = zz + (cw / 2 - 0.03), hx = xFront + 0.12 - Math.sin(a) * (cw / 2 - 0.03);
          for (let j = 0; j < 3; j++) k.sphere('painted', hx + (rnd() - 0.5) * 0.015, by + 0.014 + rnd() * 0.01, head + (rnd() - 0.5) * 0.02, 0.006 + rnd() * 0.004, { color: ['#a86a7a', '#c9a8a8', '#c9a24a', '#8a7aa0', '#d8c8a0'][(e + j) % 5] });
        }
        k.box('painted', xFront + 0.12, by + 0.014, cz - 0.02, 0.012, 0.012, 0.012, { color: '#a47a4a' });
        if (rnd() < 0.6) leanCard(`wnote:${noteIx++ % WALL_NOTES.length}`, xFront + 0.3, by, cz, 0.13, 0.092, -0.14, '#f2ead8');
        continue;
      }
      if (roll < 0.94) {                                                  // a little ink bottle and a letter waiting for its envelope
        k.cyl('glass', xFront + 0.08, by + 0.035, cz - 0.05, 0.022, 0.026, 0.07, {}, 10);
        k.cyl('painted', xFront + 0.08, by + 0.025, cz - 0.05, 0.019, 0.019, 0.045, { color: rnd() < 0.5 ? '#1b2340' : '#5a3a14' }, 10);
        k.cyl('wood', xFront + 0.08, by + 0.077, cz - 0.05, 0.012, 0.014, 0.018, { color: '#5a3a22' }, 8);
        standEnv(xFront + 0.18, by, cz + 0.02, cw - 0.07, Math.min(room - 0.02, 0.11), 0.05, 0.005, false);
        continue;
      }
      bundle(xFront + 0.18, by, cz, 3 + Math.floor(rnd() * 3), '#a47a4a', false); // a loose stack of letters, the string undone
    }
    // handwritten tags tied to the shelf lips here and there (names, places, years)
    for (let i = 0; i < 16; i++) {
      const r = 1 + Math.floor(rnd() * (rows - 1)), c = Math.floor(rnd() * cols);
      planes.push({ tex: `tag:${i % 12}`, x: xFront - 0.012, y: y0 + r * ch - 0.03, z: z0 + (c + 0.3 + rnd() * 0.4) * cw, w: 0.075, h: 0.034, rot: [0, -Math.PI / 2, (rnd() - 0.5) * 0.5] });
    }
    planes.push({ tex: 'plaque', x: x0 - 0.055, y: y1 + 0.11, z: z0 + len / 2, w: 0.55, h: 0.1, rot: [0, -Math.PI / 2, 0], glow: 0.1 });
  }

  /* ---------- writing corners: two small antique writing desks under the mountain windows ---------- */
  const desks: { x: number; z: number }[] = [];
  for (const [i, id] of [[0, 'visitor desk 1'], [1, 'visitor desk 2']] as const) {
    const f = fixed(id), p = place(f.x + f.w / 2, f.z + f.d / 2), y = FLOOR + 0.74, back = p.z + f.d / 2; // the window is behind the desk (+z)
    desks.push(p);
    // the desk: a walnut top with a moulded edge, a carved apron with a drawer, turned legs
    k.geometry('walnut', soft(f.w, 0.035, f.d, 0.012), p.x, y - 0.017, p.z, { tile: 1 });
    k.box('walnut', p.x, y - 0.075, p.z - f.d / 2 + 0.04, f.w - 0.1, 0.08, 0.02, { tile: 0.5 });
    rosette(p.x, y - 0.075, p.z - f.d / 2 + 0.025, 0.035, Math.PI);
    k.sphere('brass', p.x + 0.2, y - 0.075, p.z - f.d / 2 + 0.028, 0.012);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.geometry('wood', leg(0.7, 0.024), p.x + dx * (f.w / 2 - 0.06), FLOOR, p.z + dz * (f.d / 2 - 0.06), { tile: 0.4, color: '#c09a72' });
    // a little letter rack along the back edge, with envelopes and a postcard in its slots
    k.box('walnut', p.x - 0.18, y + 0.06, back - 0.07, 0.5, 0.12, 0.012, { tile: 0.3 });
    k.box('walnut', p.x - 0.18, y + 0.035, back - 0.115, 0.5, 0.07, 0.012, { tile: 0.3 });
    for (const dx of [-0.43, -0.3, -0.18, -0.06, 0.07]) k.box('walnut', p.x + dx, y + 0.04, back - 0.09, 0.012, 0.08, 0.06, { tile: 0.2 });
    for (const [dx, col] of [[-0.36, '#e9dcc0'], [-0.24, '#d9a5a5'], [-0.12, '#9fb4c8'], [0.0, '#efe4cc']] as const) k.box('paper', p.x + dx, y + 0.07, back - 0.095, 0.1, 0.12, 0.004, { color: col, rx: -0.12 });
    // a warm brass desk lamp with a cream fabric shade (the warm pool of light)
    const lx = p.x + (i ? -0.4 : 0.38), lz = p.z + 0.08;
    k.cyl('brass', lx, y + 0.012, lz, 0.065, 0.075, 0.024, {}, 16);
    k.cyl('brass', lx, y + 0.17, lz, 0.009, 0.009, 0.3, {}, 8);
    k.geometry('linen', new THREE.CylinderGeometry(0.075, 0.11, 0.12, 20, 1, true), lx, y + 0.36, lz, { color: '#efe2c8' });
    k.geometry('glow', new THREE.CylinderGeometry(0.07, 0.105, 0.115, 20, 1, true), lx, y + 0.36, lz, { color: '#ffd9a0' });
    k.sphere('glow', lx, y + 0.33, lz, 0.025, { color: '#fff2d0' });
    halos.push({ x: lx, y: y + 0.32, z: lz, size: 0.55, strength: 0.3 });
    spills.push({ x: p.x, y: y + 0.004, z: p.z, size: 0.9, strength: 0.16 }, { x: p.x, y: FLOOR + 0.012, z: p.z - 0.35, size: 1.8, strength: 0.18 });
    // handmade paper, a fountain pen, ink, pressed flowers, postcards, a cup of tea and a handwritten note
    planes.push({ tex: `letter:${i + 1}`, x: p.x - 0.06, y: y + 0.003, z: p.z - 0.04, w: 0.21, h: 0.27, rot: [-Math.PI / 2, 0, 0.12 - i * 0.24], alpha: true });
    planes.push({ tex: `letterhalf:${(i + 2) % 4}`, x: p.x + 0.04, y: y + 0.002, z: p.z + 0.02, w: 0.21, h: 0.27, rot: [-Math.PI / 2, 0, -0.2 + i * 0.3], alpha: true });
    k.cyl('painted', p.x + 0.1, y + 0.009, p.z - 0.13, 0.0065, 0.006, 0.14, { rz: Math.PI / 2, ry: 0.5, color: '#2a1a22' });
    k.cyl('brass', p.x + 0.16, y + 0.009, p.z - 0.16, 0.0068, 0.0068, 0.025, { rz: Math.PI / 2, ry: 0.5 });
    k.cyl('glass', p.x + (i ? 0.3 : -0.3), y + 0.035, p.z - 0.12, 0.026, 0.03, 0.07, {}, 12);
    k.cyl('painted', p.x + (i ? 0.3 : -0.3), y + 0.026, p.z - 0.12, 0.023, 0.023, 0.045, { color: i ? '#3a1420' : '#1b2340' }, 12);
    for (let j = 0; j < 4; j++) blossom(p.x - 0.2 + j * 0.035, y + 0.004, p.z + 0.12 + (j % 2) * 0.03, 0.014, ['#b8445a', '#e2a0b0', '#d8b04a', '#8a6aa8'][j]);
    for (let j = 0; j < 5; j++) k.box('paper', p.x + (i ? 0.3 : -0.32), y + 0.003 + j * 0.003, p.z + 0.02, 0.15, 0.003, 0.1, { color: PAPER[j % 5], ry: (rnd() - 0.5) * 0.25 });
    planes.push({ tex: `postcard:${POSTCARD_SCENES[(i * 3 + 1) % 7]}`, x: p.x + (i ? 0.3 : -0.32), y: y + 0.02, z: p.z + 0.02, w: 0.15, h: 0.1, rot: [-Math.PI / 2, 0, 0.1] });
    const tx = p.x + (i ? 0.18 : -0.17), tz = p.z - 0.16;
    for (const [sx, sz2, size] of [[lx, lz, 0.24], [tx, tz, 0.16], [p.x + (i ? 0.3 : -0.3), p.z - 0.12, 0.1], [p.x - 0.18, back - 0.09, 0.3]] as const) shadows.push({ x: sx, y: y + 0.0012, z: sz2, size, strength: 0.4 });
    k.geometry('ceramic', new THREE.CylinderGeometry(0.055, 0.05, 0.008, 16), tx, y + 0.004, tz, { color: '#f1ede4' });
    k.geometry('ceramic', cup(0.07, 0.033), tx, y + 0.008, tz, { color: i ? '#3f5f7a' : '#e8e2d6' });
    k.cyl('painted', tx, y + 0.066, tz, 0.029, 0.029, 0.004, { color: '#8a5a2a' });
    k.box('walnut', p.x - 0.05, y + 0.02, back - 0.16, 0.08, 0.04, 0.02, { tile: 0.2 });
    planes.push({ tex: `note:${i}`, x: p.x - 0.05, y: y + 0.07, z: back - 0.165, w: 0.12, h: 0.083, rot: [-0.25, Math.PI, 0] });
    // a handmade chair with a plump cushion and a woollen blanket over its back
    const st = seat(`writing corner chair ${i + 1}`), sp = place(st.x, st.z);
    woodChair(sp.x, sp.z, facing(0, 1), i ? UPHOLSTERY.cream : UPHOLSTERY.sage, i ? 'madder' : 'sage', false);
    shadow(p.x, p.z, 1.3, 0.45);
  }
  rugs.push({ x: 0.05, z: IZ / 2 - 1.0, w: 1.0, d: 3.4, ry: Math.PI / 2, style: 'pattu' });

  /* ---------- postcard and poetry rack by the entrance, framed poems above it ---------- */
  {
    const f = fixed('postcard rack'), p = place(f.x, f.z), x0 = p.x, x1 = p.x + f.w, zb = p.z + f.d;
    for (const x of [x0 + 0.03, x1 - 0.03]) k.box('walnut', x, 0.8, zb - f.d / 2, 0.04, 1.55, f.d, { tile: 0.6 });
    k.box('carved', (x0 + x1) / 2, 1.6, zb - f.d / 2, f.w + 0.06, 0.08, f.d + 0.02, { tile: 0.6 });
    POSTCARD_SCENES.forEach((scene, i) => {
      const tier = Math.floor(i / 3), slot = i % 3, y = 0.45 + tier * 0.4, x = x0 + 0.2 + slot * 0.34, zz = zb - 0.12 - tier * 0.07;
      if (slot === 0) { k.box('walnut', (x0 + x1) / 2, y - 0.09, zz + 0.02, f.w - 0.08, 0.025, 0.14, { tile: 0.5 }); k.box('walnut', (x0 + x1) / 2, y - 0.07, zz - 0.05, f.w - 0.08, 0.04, 0.012, { tile: 0.3 }); }
      planes.push({ tex: `postcard:${scene}`, x, y, z: zz, w: 0.28, h: 0.19, rot: [-0.3, Math.PI, 0] });
    });
    // framed poems and a sample personalised letter on the wall above
    for (const [i, x, y, w, h] of [[0, x0 + 0.22, 2.0, 0.3, 0.38], [1, x0 + 0.62, 2.05, 0.3, 0.38], [2, x1 - 0.15, 1.95, 0.26, 0.33]] as const) {
      k.box('walnut', x, y, IZ / 2 - 0.02, w + 0.06, h + 0.06, 0.03, { tile: 0.3 });
      planes.push({ tex: `poem:${i}`, x, y, z: IZ / 2 - 0.04, w, h, rot: [0, Math.PI, 0] });
    }
    planes.push({ tex: 'letter:0', x: x1 + 0.35, y: 1.75, z: IZ / 2 - 0.02, w: 0.3, h: 0.39, rot: [0, Math.PI, 0.04], alpha: true });
    k.sphere('brass', x1 + 0.35, 1.93, IZ / 2 - 0.03, 0.01);
    shadow((x0 + x1) / 2, zb - f.d / 2, 1.2, 0.4);
  }
  // clock on the south wall above the firewood, and armchairs (models) by the fire
  { const cp = place(4.6, 0);
    k.cyl('walnut', cp.x, 2.05, -IZ / 2 + 0.03, 0.2, 0.2, 0.05, { rx: Math.PI / 2, tile: 0.3 });
    planes.push({ tex: 'clock', x: cp.x, y: 2.05, z: -IZ / 2 + 0.058, w: 0.34, h: 0.34, rot: [0, 0, 0] });
    k.geometry('walnut', soft(0.12, 0.45, 0.04, 0.01), cp.x, 1.66, -IZ / 2 + 0.03, { tile: 0.3 });
    k.box('brass', cp.x, 1.55, -IZ / 2 + 0.06, 0.004, 0.2, 0.004); k.cyl('brass', cp.x, 1.45, -IZ / 2 + 0.06, 0.035, 0.035, 0.01, { rx: Math.PI / 2 }); }
  for (const [id, tint] of [['fireside armchair 1', '#b0706a'], ['fireside armchair 2', '#86a08c']] as const) {
    const st = seat(id), p = place(st.x, st.z);
    const ry = facing(fc.x - p.x, -IZ / 2 + 0.6 - p.z);
    models.push({ model: 'armchair-upholstered', x: p.x, y: FLOOR, z: p.z, ry, fit: { w: 0.78, h: 0.98 }, tint });
    k.at(p.x, FLOOR, p.z, ry, () => {
      pillow(0, 0.66, -0.2, 0.4, 0.13, 0.34, id.endsWith('1') ? '#d9cbb0' : '#8a3a40', { rx: Math.PI / 2 - 0.35 });
    });
    shadow(p.x, p.z, 1.0, 0.5);
    spills.push({ x: p.x, y: FLOOR + 0.012, z: p.z, size: 1.8, strength: 0.14 }); // the fire's glow reaches the seat
  }
  models.push({ model: 'basket-wicker', x: place(4.05, 0.75).x, y: FLOOR, z: place(4.05, 0.75).z, ry: 0.4, fit: { w: 0.45 } });
  rugs.push({ x: -IX / 2 + 0.8, z: (d0 + d1) / 2, w: 1.0, d: 1.9, ry: Math.PI / 2, style: 'pattu' });

  /* ---------- the window display behind the two front windows ---------- */
  for (const [wi, [a, b]] of CG.windows.west.entries()) {
    const z0 = a - IZ / 2, z1 = b - IZ / 2, zc = (z0 + z1) / 2, x = -IX / 2 + 0.17, y = 0.52;
    k.box('walnut', x, y - 0.02, zc, 0.34, 0.04, z1 - z0 + 0.1, { tile: 0.6 });
    k.box('walnut', x, (y - 0.04) / 2 + 0.02, zc, 0.32, y - 0.06, z1 - z0, { tile: 0.6 });
    k.geometry('fabric', soft(0.3, 0.012, z1 - z0 - 0.05, 0.005), x, y + 0.006, zc, { color: wi ? PAL.burgundy : PAL.forest });
    // letters on small stands, sealed envelopes, scrolls tied with ribbon, ink bottles, candles, a framed poem
    planes.push({ tex: `letter:${wi + 2}`, x: x - 0.02, y: y + 0.17, z: zc - 0.32, w: 0.22, h: 0.29, rot: [0, -Math.PI / 2 + 0.25, -0.05], alpha: true });
    k.box('walnut', x + 0.04, y + 0.08, zc - 0.32, 0.02, 0.18, 0.02, { rz: -0.3 });
    planes.push({ tex: `poem:${wi + 1}`, x: x - 0.01, y: y + 0.2, z: zc + 0.33, w: 0.2, h: 0.26, rot: [0, -Math.PI / 2 - 0.2, 0] });
    k.box('walnut', x + 0.01, y + 0.2, zc + 0.33, 0.02, 0.29, 0.23, { ry: -0.2, tile: 0.2 });
    for (let e = 0; e < 3; e++) {
      k.box('paper', x - 0.02, y + 0.012 + e * 0.008, zc + 0.02, 0.15, 0.007, 0.2, { color: PAPER[e + wi * 3], ry: (rnd() - 0.5) * 0.4 });
    }
    planes.push({ tex: `env:${wi * 3 + 1}`, x: x - 0.02, y: y + 0.036, z: zc + 0.02, w: 0.15, h: 0.2, rot: [-Math.PI / 2, 0, Math.PI / 2 + 0.2] });
    for (const [dz, col] of [[-0.1, '#a8323a'], [0.13, '#3f6b8a']] as const) {
      k.cyl('paper', x + 0.06, y + 0.03, zc + dz, 0.028, 0.028, 0.24, { rx: Math.PI / 2, ry: 0.3, color: '#ead8b4' });
      k.cyl('painted', x + 0.06, y + 0.03, zc + dz, 0.03, 0.03, 0.015, { rx: Math.PI / 2, ry: 0.3, color: col });
    }
    for (const [dz, col] of [[-0.48, '#1b2340'], [0.45, '#3a1420']] as const) { k.cyl('glass', x + 0.05, y + 0.04, zc + dz, 0.03, 0.035, 0.08, {}, 12); k.cyl('painted', x + 0.05, y + 0.03, zc + dz, 0.026, 0.026, 0.05, { color: col }, 12); }
    for (const dz of [-0.18, 0.2]) {
      const hgt = 0.1 + rnd() * 0.08;
      k.cyl('brass', x + 0.08, y + 0.01, zc + dz, 0.035, 0.04, 0.02);
      k.cyl('paper', x + 0.08, y + 0.02 + hgt / 2, zc + dz, 0.016, 0.016, hgt, { color: '#f3ead8' });
      k.sphere('glow', x + 0.08, y + 0.03 + hgt, zc + dz, 0.012);
      halos.push({ x: x + 0.05, y: y + 0.05 + hgt, z: zc + dz, size: 0.35, strength: 0.6 });
    }
    for (let i = 0; i < 4; i++) k.geometry('painted', new THREE.CircleGeometry(0.014, 5).rotateX(-Math.PI / 2), x - 0.06 + rnd() * 0.1, y + 0.014, zc - 0.15 + rnd() * 0.3, { color: ['#b8445a', '#e2a0b0', '#d8b04a', '#7a8ab8'][i] });
    // a string of postcards and envelopes across the upper part of the window
    const sy = 1.92, from = new THREE.Vector3(-IX / 2 + 0.08, sy, z0 + 0.06), to = new THREE.Vector3(-IX / 2 + 0.08, sy, z1 - 0.06);
    const pts = swag(from, to, 0.08, 18);
    for (let i = 0; i < pts.length - 1; i++) { const m = pts[i].clone().lerp(pts[i + 1], 0.5); k.box('painted', m.x, m.y, m.z, 0.003, 0.003, pts[i].distanceTo(pts[i + 1]), { color: '#a47a4a' }); }
    for (let i = 0; i < 4; i++) {
      const q = pts[3 + i * 4], post = (i + wi) % 2 === 0;
      k.box('wood', q.x, q.y - 0.01, q.z, 0.012, 0.035, 0.008, { color: '#c9a27c' });
      planes.push({ tex: post ? `postcard:${POSTCARD_SCENES[(i * 2 + wi) % 7]}` : `env:${(i + wi * 4) % 10}`, x: q.x + 0.005, y: q.y - 0.09, z: q.z, w: post ? 0.19 : 0.17, h: post ? 0.13 : 0.11, rot: [0, -Math.PI / 2, (rnd() - 0.5) * 0.25] });
    }
    spills.push({ x: x + 0.2, y: FLOOR + 0.012, z: zc, size: 1.4, strength: 0.15 });
  }

  /* ---------- curtains, embroidered textiles, framed poems and postcards (soften the room) ---------- */
  for (const w of W) {
    k.group = 'static';
    k.at(w.cx, 0, w.cz, w.ry, () => {
      w.openings.filter((o) => o.y0 > 0).forEach((o) => {
        const top = o.y1 + 0.22, low = o.display ? o.y0 - 0.05 : o.y0 - 0.16, hh = top - low, zIn = -T - 0.095;
        k.cyl('walnut', (o.a + o.b) / 2, top + 0.022, zIn, 0.014, 0.014, o.b - o.a + 0.78, { rz: Math.PI / 2, tile: 0.3 });   // wooden rod
        for (const e of [-1, 1]) {
          const ex = (o.a + o.b) / 2 + e * ((o.b - o.a) / 2 + 0.39);
          k.geometry('walnut', leg(0.07, 0.016), ex, top + 0.022, zIn, { rz: -e * Math.PI / 2, tile: 0.2 });              // turned finials
          k.box('brass', ex - e * 0.06, top + 0.05, zIn + 0.048, 0.012, 0.06, 0.096);                                          // brackets
        }
        // models: curtain-linen-tied-tall-left, curtain-linen-tied-tall-right, curtain-linen-tied-short-left, curtain-linen-tied-short-right
        // two independent linen panels on brass rings, drawn aside into cord tie-backs: the shared cloth-simulated models.
        // Model frame: origin on the rod's axis, +z toward the room, 'left' gathers to -x; turned by pi so +z faces inside.
        for (const [edge, dir] of [[o.a, -1], [o.b, 1]] as const) {
          const tall = hh > 1.65, drop = tall ? 1.9 : 1.45, at = fromWall(w, edge + dir * 0.12, zIn);
          fabrics.push({ model: `curtain-linen-tied-${tall ? 'tall' : 'short'}-${dir > 0 ? 'left' : 'right'}`, x: at.x, y: top + 0.022, z: at.z, ry: w.ry + Math.PI, scale: [1, hh / drop, 1] });
        }
        // the cool light of the evening comes in through the glass and falls on the floor inside
        const inside = fromWall(w, (o.a + o.b) / 2, -T - 0.8);
        coolSpills.push({ x: inside.x, y: FLOOR + 0.014, z: inside.z, size: (o.b - o.a) * 1.9, strength: 0.55 });
      });
    });
  }
  { // embroidered wall hanging on the back wall, beside the letter wall
    const x = IX / 2 - 0.03, z = 2.1;
    k.cyl('walnut', x - 0.02, 2.05, z, 0.015, 0.015, 1.0, { rx: Math.PI / 2 });
    k.geometry('shawl', soft(0.02, 1.05, 0.85, 0.008), x - 0.02, 1.5, z, { color: '#d8c4a0' });
    for (let i = 0; i < 9; i++) k.box('painted', x - 0.025, 0.95, z - 0.4 + i * 0.1, 0.004, 0.07, 0.01, { color: '#6e2430' });
  }
  { // a string of postcards and two framed poems over the fireside bench
    const y = 1.95, z = -IZ / 2 + 0.03;
    const pts = swag(new THREE.Vector3(-2.6, y, z + 0.02), new THREE.Vector3(-0.4, y, z + 0.02), 0.1, 16);
    for (let i = 0; i < pts.length - 1; i++) { const m = pts[i].clone().lerp(pts[i + 1], 0.5); k.box('painted', m.x, m.y, m.z, pts[i].distanceTo(pts[i + 1]), 0.003, 0.003, { color: '#a47a4a' }); }
    for (let i = 0; i < 5; i++) {
      const q = pts[2 + i * 3];
      planes.push({ tex: `postcard:${POSTCARD_SCENES[(i + 2) % 7]}`, x: q.x, y: q.y - 0.085, z: q.z + 0.006, w: 0.18, h: 0.12, rot: [0, 0, (rnd() - 0.5) * 0.2] });
      k.box('wood', q.x, q.y - 0.01, q.z + 0.008, 0.012, 0.03, 0.008, { color: '#c9a27c' });
    }
    for (const [i, x] of [[0, 0.9], [2, 1.35]] as const) {
      k.box('walnut', x, 1.55, z + 0.015, 0.28, 0.36, 0.025, { tile: 0.3 });
      planes.push({ tex: `poem:${i}`, x, y: 1.55, z: z + 0.03, w: 0.23, h: 0.3, rot: [0, 0, 0] });
    }
  }
  { // the desk made personal: an embroidered runner, an open notebook, a photograph, a tray of nibs, an amber ink
    k.geometry('shawl', soft(0.34, 0.006, 1.0, 0.003), dp.x - 0.25, top + 0.004, dp.z + 0.05, { color: '#e2d2b0' });
    k.geometry('shawl', soft(0.006, 0.22, 1.0, 0.003), dp.x - desk.w / 2 - 0.035, top - 0.1, dp.z + 0.05, { color: '#e2d2b0' });
    for (let i = 0; i < 10; i++) k.box('painted', dp.x - desk.w / 2 - 0.036, top - 0.23, dp.z - 0.42 + i * 0.1, 0.004, 0.05, 0.008, { color: '#8a2b2b' });
    const ny = top + 0.012;
    k.geometry('leather', soft(0.2, 0.014, 0.3, 0.004), dp.x - 0.02, ny, dp.z - 0.52, { color: '#5a3524', ry: 0.15 });
    planes.push({ tex: 'letterhalf:2', x: dp.x - 0.02, y: ny + 0.008, z: dp.z - 0.6, w: 0.13, h: 0.17, rot: [-Math.PI / 2, 0, Math.PI / 2 + 0.15], alpha: true });
    planes.push({ tex: 'letterhalf:3', x: dp.x - 0.04, y: ny + 0.008, z: dp.z - 0.45, w: 0.13, h: 0.17, rot: [-Math.PI / 2, 0, Math.PI / 2 + 0.15], alpha: true });
    k.box('walnut', dp.x - 0.3, top + 0.08, dp.z + 0.6, 0.02, 0.15, 0.12, { rz: 0.1, ry: 0.4, tile: 0.2 });
    k.box('painted', dp.x - 0.31, top + 0.08, dp.z + 0.6, 0.004, 0.11, 0.085, { rz: 0.1, ry: 0.4, color: '#5a4a3a' });
    k.cyl('brass', dp.x + 0.25, top + 0.008, dp.z - 0.12, 0.05, 0.05, 0.008);
    for (let i = 0; i < 4; i++) k.cyl('brass', dp.x + 0.23 + i * 0.012, top + 0.016, dp.z - 0.12, 0.003, 0.002, 0.035, { rz: Math.PI / 2, ry: i * 0.3 });
    k.cyl('glass', dp.x - 0.05, top + 0.04, dp.z + 0.6, 0.028, 0.034, 0.08, {}, 12);
    k.cyl('painted', dp.x - 0.05, top + 0.03, dp.z + 0.6, 0.026, 0.026, 0.055, { color: '#6a3a10' }, 12);
    for (let i = 0; i < 3; i++) planes.push({ tex: `postcard:${POSTCARD_SCENES[(i + 4) % 7]}`, x: dp.x - 0.3 + i * 0.03, y: top + 0.006 + i * 0.002, z: dp.z + 0.36 + i * 0.02, w: 0.14, h: 0.095, rot: [-Math.PI / 2, 0, Math.PI / 2 - 0.3 + i * 0.25] });
    for (let i = 0; i < 3; i++) { const fx = dp.x + 0.05 + i * 0.03, fz = dp.z - 0.05 + i * 0.04; k.cyl('pine', fx, top + 0.01, fz, 0.002, 0.002, 0.12, { rx: Math.PI / 2, ry: 0.6 + i * 0.3, color: '#5a6a3a' }); blossom(fx, top + 0.012, fz + 0.05, 0.016, ['#c86a8a', '#e8c050', '#a8546a'][i]); }
  }

  /* ---------- outside, softened: window boxes of flowers, hanging baskets, a berry vine, bushes, carved eave brackets ---------- */
  const FLOWERS = ['#c0262d', '#e07a93', '#f2ece0', '#d2545e', '#b8325a'];
  for (const w of W) {
    if (w.name === 'east') continue;
    k.group = w.group;
    k.at(w.cx, 0, w.cz, w.ry, () => {
      w.openings.filter((o) => o.y0 > 0).forEach((o) => {
        const mid = (o.a + o.b) / 2, wide = o.b - o.a + 0.1, y = o.y0 - 0.26;
        k.box('wood', mid, y, 0.22, wide, 0.2, 0.22, { tile: 0.6, color: '#7a5236' });
        for (const s2 of [o.a + 0.08, o.b - 0.08]) k.geometry('carved', bracket(0.16, 0.05), s2, y - 0.25, 0.2, { tile: 0.4 });
        greenery(mid, y + 0.08, 0.22, wide / 2 - 0.04, 0.14, 0.09, Math.round(wide * 34), FLOWERS, Math.round(wide * 6));
        for (let t = 0; t < wide * 4; t++) { // trailing stems over the front of the box
          const tx = o.a + rnd() * (o.b - o.a), len = 0.15 + rnd() * 0.25;
          for (let j = 0; j < 4; j++) leaf(tx + (rnd() - 0.5) * 0.04, y - j * len / 4, 0.35, 0.025);
          if (rnd() < 0.5) blossom(tx, y - len, 0.36, 0.022, FLOWERS[Math.floor(rnd() * FLOWERS.length)]);
        }
      });
    });
  }
  k.group = 'porch';
  for (const sgn of [-1, 1]) { // hanging baskets from the tie-beam
    const z = sgn * 2.25, y = 1.98;
    k.box('iron', postX, WH - 0.17 - (WH - 0.17 - y - 0.12) / 2, z, 0.006, WH - 0.17 - y - 0.12, 0.006);
    k.geometry('wood', new THREE.SphereGeometry(0.17, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), postX, y + 0.1, z, { color: '#9a7250' });
    greenery(postX, y + 0.08, z, 0.17, 0.14, 0.17, 30, FLOWERS, 6);
    for (let t = 0; t < 9; t++) { const a2 = rnd() * 6.28, len = 0.2 + rnd() * 0.35; for (let j = 0; j < 5; j++) leaf(postX + Math.cos(a2) * 0.16, y + 0.05 - (j * len) / 5, z + Math.sin(a2) * 0.16, 0.024); if (rnd() < 0.6) blossom(postX + Math.cos(a2) * 0.17, y - len, z + Math.sin(a2) * 0.17, 0.02, FLOWERS[t % 5]); }
  }
  { // a vine with red berries climbing the left post and running along the tie-beam
    const z0 = -postZ, path: THREE.Vector3[] = [];
    for (let y = 0.3; y < WH - 0.2; y += 0.08) path.push(new THREE.Vector3(postX + Math.sin(y * 7) * 0.09, y, z0 + Math.cos(y * 7) * 0.09));
    for (let z = z0; z < -0.9; z += 0.08) path.push(new THREE.Vector3(postX - 0.12 + Math.sin(z * 9) * 0.03, WH - 0.2 - 0.08 * Math.sin((z - z0) * 2.2), z));
    for (const p of path) {
      leaf(p.x + (rnd() - 0.5) * 0.06, p.y + (rnd() - 0.5) * 0.05, p.z + (rnd() - 0.5) * 0.06, 0.035);
      if (rnd() < 0.35) for (let b2 = 0; b2 < 3; b2++) k.sphere('painted', p.x + (rnd() - 0.5) * 0.05, p.y - 0.03 - rnd() * 0.03, p.z + (rnd() - 0.5) * 0.05, 0.012, { color: '#b0161c' });
      if (rnd() < 0.12) blossom(p.x - 0.03, p.y, p.z, 0.022, '#e07a93');
    }
  }
  // berry bushes at the front corners and beside the signature board
  for (const [x, z, s2] of [[-HX - 0.35, -HZ - 0.45, 1], [-HX - 0.35, HZ + 0.45, 1], [-HX - 2.0, 3.25, 0.8], [-HX - 1.65, -3.4, 0.9]] as const) {
    greenery(x, 0.05, z, 0.35 * s2, 0.55 * s2, 0.35 * s2, Math.round(60 * s2), ['#f2ece0'], Math.round(40 * s2));
    shadow(x, z, 0.9 * s2, 0.35, 0.05);
  }
  // carved brackets under the eaves along both long walls
  for (const sgn of [-1, 1]) {
    k.group = sgn > 0 ? 'wallS' : 'wallN';
    for (let x = -HX + 0.5; x < HX; x += 1.25) k.at(x, WH - 0.42, sgn * (HZ + 0.01), sgn > 0 ? 0 : Math.PI, () => k.geometry('carved', bracket(0.4, 0.07), 0, 0, 0.0, { tile: 0.5 }));
  }

  /* ---------- the resident writer (placeholder figure until a licensed, rigged character is chosen) ---------- */
  buildWriter(k, place(CG.writer.x, CG.writer.z), top);

  return {
    parts: k.build(), planes, wallPlanes, fabrics, rugs, halos, spills, shadows, models, smoke,
    coolSpills, writerSeat: { ...place(CG.writer.x, CG.writer.z), y: FLOOR + 0.52, facing: facing(-1, 0) }, lights: { fire: firePos, desk: deskLight, window: [(desks[0].x + desks[1].x) / 2, 1.9, IZ / 2 - 0.55] }, fireAnchor, pieceCount: k.pieceCount,
  };
}

/**
 * A seated woman writing, facing the door (-x): dark hair in a low bun, burgundy woollen kurta, a cream embroidered shawl
 * over her shoulders, simple gold earrings, a fountain pen in her right hand. Built from soft shapes as a stand-in: the
 * brief asks for a realistic, rigged character, which needs a licensed model (see docs/chitti_ghar/BUILD_REPORT.md).
 */
function buildWriter(k: Kit, seatAt: { x: number; z: number }, deskTop: number) {
  k.group = 'writer';
  const skin = '#a8714f', hair = '#1b1412', kurta = '#6e2430', shawl = '#ece0c6';
  const lathe = (pts: [number, number][], seg = 20, phiStart = 0, phiLength = Math.PI * 2) =>
    new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, phiStart, phiLength);
  const limb = (mat: string, a: THREE.Vector3, b: THREE.Vector3, r: number, color: string) => {
    const mid = a.clone().lerp(b, 0.5), dir = b.clone().sub(a), len = dir.length();
    const g = new THREE.CapsuleGeometry(r, len, 4, 12);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    k.geometry(mat, g, mid.x, mid.y, mid.z, { color });
  };
  // frame of the figure: +z is where she faces (the door), x across her shoulders, y up from the floor
  k.at(seatAt.x, FLOOR, seatAt.z, -Math.PI / 2, () => {
    const lean = 0.22, hip = new THREE.Vector3(0, 0.52, -0.02);
    // legs under the desk: salwar in a darker wine, juttis on the feet
    for (const e of [-1, 1]) {
      const knee = new THREE.Vector3(e * 0.1, 0.52, 0.36), ankle = new THREE.Vector3(e * 0.11, 0.1, 0.42);
      limb('fabric', new THREE.Vector3(e * 0.09, 0.5, 0.02), knee, 0.075, '#4a2230');
      limb('fabric', knee, ankle, 0.058, '#4a2230');
      k.geometry('leather', soft(0.08, 0.06, 0.22, 0.03), e * 0.11, 0.04, 0.48, { color: '#6a3a1a' });
    }
    // torso: a turned, softly tapering body (kurta), leaning toward the letter
    k.at(hip.x, hip.y, hip.z, 0, () => {
      const body = lathe([[0, 0], [0.17, 0.01], [0.16, 0.1], [0.14, 0.22], [0.155, 0.34], [0.17, 0.44], [0.12, 0.52], [0.05, 0.56], [0, 0.56]]);
      k.geometry('fabric', body.scale(1, 1, 0.72), 0, 0, 0.02, { color: kurta, rx: lean });
      // the shawl: wrapped round the shoulders and back, open at the front so the kurta shows; one end over her left shoulder
      const wrap = lathe([[0.2, 0.12], [0.19, 0.24], [0.2, 0.38], [0.21, 0.47], [0.15, 0.55], [0.06, 0.58]], 24, 0.75, Math.PI * 2 - 1.5);
      k.geometry('shawl', wrap.scale(1, 1, 0.78), 0, 0, 0.02, { color: shawl, rx: lean });
      k.geometry('shawl', soft(0.12, 0.42, 0.03, 0.015), -0.09, 0.3, 0.17, { color: shawl, rx: lean - 0.05, rz: 0.12 });
      // neck and head, bowed a little toward the page
      const neck = new THREE.Vector3(0, 0.58, 0.02).applyAxisAngle(new THREE.Vector3(1, 0, 0), lean);
      k.cyl('skin', neck.x, neck.y + 0.02, neck.z, 0.042, 0.048, 0.09, { color: skin, rx: lean });
      k.at(neck.x, neck.y + 0.14, neck.z + 0.04, 0, () => {
        const tilt = 0.38;
        k.geometry('skin', new THREE.SphereGeometry(0.092, 24, 18).scale(0.86, 1.1, 0.96), 0, 0, 0.0, { color: skin, rx: tilt });
        k.geometry('skin', new THREE.SphereGeometry(0.04, 12, 8).scale(1.3, 0.9, 1), 0, -0.06, 0.035, { color: skin, rx: tilt }); // jaw and chin
        // hair: covering the back and the crown, parted and drawn into a low bun
        k.geometry('painted', new THREE.SphereGeometry(0.099, 24, 16, Math.PI, Math.PI).scale(0.9, 1.1, 1.0), 0, 0.005, -0.004, { color: hair, rx: tilt });
        k.geometry('painted', new THREE.SphereGeometry(0.098, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.3).scale(0.9, 1.1, 1), 0, 0.006, 0.0, { color: hair, rx: tilt });
        k.geometry('painted', new THREE.SphereGeometry(0.052, 14, 10), 0, -0.07, -0.1, { color: hair });
        for (const e of [-1, 1]) {
          k.geometry('skin', new THREE.SphereGeometry(0.016, 8, 6).scale(0.6, 1, 0.8), e * 0.08, -0.01, 0.0, { color: skin });      // ears
          k.sphere('brass', e * 0.083, -0.045, 0.004, 0.011);                                                                       // jhumka
          k.geometry('painted', new THREE.SphereGeometry(0.011, 8, 6).scale(1.3, 0.35, 0.5), e * 0.032, 0.0, 0.082, { color: '#2a1a14', rx: tilt }); // lowered eyelids
          k.box('painted', e * 0.033, 0.026, 0.08, 0.03, 0.005, 0.004, { color: hair, rz: e * 0.08, rx: tilt });                    // brows
        }
        k.geometry('skin', new THREE.ConeGeometry(0.012, 0.035, 8), 0, -0.012, 0.094, { color: skin, rx: tilt + 1.4 });               // nose
        k.box('painted', 0, -0.048, 0.078, 0.028, 0.006, 0.004, { color: '#8a3a32', rx: tilt });                                      // lips
        k.sphere('painted', 0, 0.042, 0.082, 0.005, { color: '#8a1a1a' });                                                          // bindi
      });
      // arms in the shawl's sleeves; forearms resting on the desk; the right hand holds the pen
      const deskY = deskTop - hip.y - FLOOR + 0.03;
      for (const e of [-1, 1]) {
        const sh = new THREE.Vector3(e * 0.17, 0.5, 0.05).applyAxisAngle(new THREE.Vector3(1, 0, 0), lean);
        const el = new THREE.Vector3(e * 0.21, 0.14, 0.2), hand = new THREE.Vector3(e > 0 ? 0.07 : -0.15, deskY, e > 0 ? 0.47 : 0.43);
        limb('shawl', sh, el, 0.052, shawl);
        limb('fabric', el, hand, 0.042, kurta);
        k.geometry('skin', new THREE.SphereGeometry(0.036, 12, 8).scale(0.85, 0.5, 1.35), hand.x, hand.y + 0.005, hand.z + 0.035, { color: skin });
        k.geometry('brass', new THREE.TorusGeometry(0.036, 0.005, 6, 16).rotateX(Math.PI / 2 - 0.25), hand.x, hand.y + 0.01, hand.z - 0.03);
        if (e > 0) k.cyl('painted', hand.x - 0.02, hand.y + 0.045, hand.z + 0.07, 0.0055, 0.0045, 0.14, { color: '#1a1a22', rx: 0.75, rz: 0.35 });
      }
    });
  });
}
