import * as THREE from 'three';
import { Kit } from '../mountainTable/kit';
import { IC, type Span } from '../../config/internationalCafe';
import { SAMPLES } from '../../config/cafeStream';
import { seeded } from '../../seeded';
import { CAFE_LOOK, type CafeLook } from './look';

/**
 * Builds the International café, its balcony on stilts, the stream trench, the footbridge, the path and the planting
 * from src/world/config/internationalCafe.json. The frame is the building's own centre (town x = 25, z = -22): x east,
 * z south, y up. Interior coordinates (u, v) of the data file are converted with place(); town coordinates with local().
 */
export const HW = IC.outer.w / 2, HD = IC.outer.d / 2, T = IC.wall;
const { wall: WH } = IC.heights;
const IW = IC.interior.w, ID = IC.interior.d;

const place = (u: number, v: number) => ({ x: u - IW / 2, z: v - ID / 2 });
const local = (x: number, z: number) => ({ x: x - IC.centre.x, z: z - IC.centre.z });
const PAL_V4 = { wool: '#d8c9a8', sage: '#7d8f6a', clay: '#a8573f', indigo: '#3d526b', cream: '#efe6d0', mustard: '#b9892f', red: '#9c3d35', green: '#2f5a43' };
/** v5 palette (approved 2 Dec 2026): oatmeal wool, warm grey, sage, pine, cream and brass-ochre; the reds and indigos muted. */
const PAL_V5 = { wool: '#d8ccb6', sage: '#7d8a6a', clay: '#9a6a52', indigo: '#5b6b7a', cream: '#ece3d2', mustard: '#b9a27a', red: '#8a5a48', green: '#3f5446' };
const GREY_WOOL = '#8f8a82';
let PAL = PAL_V4;
let BLANKETS = [PAL.red, PAL.indigo, PAL.mustard, PAL.red, PAL.indigo];

export interface Lamp { x: number; y: number; z: number; r?: number }
export interface Steam { x: number; y: number; z: number }
export interface Built {
  parts: Map<string, Map<string, THREE.BufferGeometry>>;
  lanterns: Lamp[];
  pendants: Lamp[];
  balconyLanterns: Lamp[];
  steam: Steam[];
  steamDeck: Steam[];
  water: THREE.BufferGeometry;
  pieceCount: number;
}

type Opening = { a: number; b: number; y0: number; y1: number };

/** Free intervals of [s0, s1] left after removing every opening that overlaps the height band [y0, y1]. */
function segments(s0: number, s1: number, y0: number, y1: number, openings: Opening[]): [number, number][] {
  const cuts = openings.filter((o) => o.y0 < y1 - 1e-6 && o.y1 > y0 + 1e-6).sort((p, q) => p.a - q.a);
  const out: [number, number][] = [];
  let at = s0;
  for (const c of cuts) {
    if (c.a > at) out.push([at, c.a]);
    at = Math.max(at, c.b);
  }
  if (at < s1) out.push([at, s1]);
  return out;
}

/** Along-wall interval of an interior span: the wall frame is turned so that local +z faces outward. */
function along(wall: 'south' | 'north' | 'east' | 'west', [a, b]: Span): [number, number] {
  if (wall === 'south') return [a - IW / 2, b - IW / 2];
  if (wall === 'north') return [-(b - IW / 2), -(a - IW / 2)];
  if (wall === 'east') return [-(b - ID / 2), -(a - ID / 2)];
  return [a - ID / 2, b - ID / 2];
}

export function buildCafe(version: CafeLook = CAFE_LOOK): Built {
  PAL = version === 'v5' ? PAL_V5 : PAL_V4;
  BLANKETS = version === 'v5' ? [GREY_WOOL, PAL.sage, PAL.wool, PAL.green, PAL.mustard] : [PAL.red, PAL.indigo, PAL.mustard, PAL.red, PAL.indigo];
  // v5: small seeded turns and shifts so the chairs are not set out like a drawing (a separate sequence: nothing else moves)
  const jitter = seeded(77);
  let armchairs = 0;
  const k = new Kit();
  const rnd = seeded(2027);
  const lanterns: Lamp[] = [], pendants: Lamp[] = [], balconyLanterns: Lamp[] = [], steam: Steam[] = [], steamDeck: Steam[] = [];

  /* ---------------- the room's lining ----------------
   * The walls, roof, gallery, glass gable and doors are the Blender shell (public/assets/models/buildings/cafe_international.glb,
   * from tools/blender/build_cafe.py). Here only the pale plaster lining the room, cut at the same openings.
   */
  const opens: Record<'south' | 'north' | 'east' | 'west', Opening[]> = { south: [], north: [], east: [], west: [] };
  const { glass, doors } = IC;
  for (const s of glass.south) { const [a, b] = along('south', s); opens.south.push({ a, b, y0: glass.sillSouth, y1: glass.headSouth }); }
  { const [a, b] = along('south', doors.main.span); opens.south.push({ a, b, y0: 0, y1: doors.main.height }); }
  { const [a, b] = along('north', doors.rear.span); opens.north.push({ a, b, y0: 0, y1: doors.rear.height }); }
  { const [a, b] = along('east', glass.bay.span); opens.east.push({ a, b, y0: glass.bay.sill, y1: glass.bay.head }); }
  { const [a, b] = along('east', glass.tall.span); opens.east.push({ a, b, y0: glass.tall.sill, y1: glass.tall.head }); }
  for (const s of glass.west) { const [a, b] = along('west', s); opens.west.push({ a, b, y0: glass.sillWest, y1: glass.headWest }); }

  const walls: { name: 'south' | 'north' | 'east' | 'west'; group: string; cx: number; cz: number; ry: number; len: number }[] = [
    { name: 'south', group: 'wallS', cx: 0, cz: HD - T / 2, ry: 0, len: 2 * HW - 2 * T },
    { name: 'north', group: 'wallN', cx: 0, cz: -(HD - T / 2), ry: Math.PI, len: 2 * HW - 2 * T },
    { name: 'east', group: 'wallE', cx: HW - T / 2, cz: 0, ry: Math.PI / 2, len: 2 * HD - 2 * T },
    { name: 'west', group: 'wallW', cx: -(HW - T / 2), cz: 0, ry: -Math.PI / 2, len: 2 * HD - 2 * T },
  ];
  for (const w of walls) {
    k.group = w.group;
    const op = opens[w.name];
    const half = w.len / 2;
    k.at(w.cx, 0, w.cz, w.ry, () => {
      const cuts = [0, WH, ...op.flatMap((o) => [o.y0, o.y1]).filter((y) => y > 0 && y < WH)].sort((p, q) => p - q);
      for (let i = 0; i < cuts.length - 1; i++) {
        if (cuts[i + 1] - cuts[i] < 0.01) continue;
        for (const [a, b] of segments(-half, half, cuts[i], cuts[i + 1], op)) {
          k.box('plaster', (a + b) / 2, (cuts[i] + cuts[i + 1]) / 2, -T / 2 - 0.02, b - a, cuts[i + 1] - cuts[i], 0.03, { tile: 1.5, jitter: 4 });
        }
      }
    });
  }

  /* ---------------- interior: floor, ceiling, furniture ---------------- */
  k.group = 'floor';
  k.box('floor', 0, 0.02, 0, IW, 0.04, ID, { tile: 1.2 });
  k.group = 'ceil';
  k.box('ceilBoard', 0, WH + 0.06, 0, IW, 0.12, ID, { tile: 1 });
  for (let x = -IW / 2 + 0.7; x < IW / 2; x += 1.4) k.box('timber', x, WH - 0.1, 0, 0.14, 0.2, ID, { tile: 0.6 });

  k.group = 'furniture';
  const tableTop = (n: string) => (n.includes('bay') ? 0.65 : n.includes('counter') ? 1.05 : 0.74);
  const surfaces = IC.fixed.map((f) => ({ ...f, top: tableTop(f.name) }));
  const topAt = (u: number, v: number) => surfaces.find((s) => u >= s.x - 0.02 && u <= s.x + s.w + 0.02 && v >= s.z - 0.02 && v <= s.z + s.d + 0.02)?.top ?? 0.74;

  for (const f of IC.fixed) {
    const c = place(f.x + f.w / 2, f.z + f.d / 2);
    switch (f.name) {
      case 'coffee counter':
        k.box('walnut', c.x, 0.5, c.z, f.w, 1.0, f.d, { tile: 0.8 });
        k.box('wood', c.x, 1.03, c.z, f.w + 0.1, 0.06, f.d + 0.12, { tile: 0.8 });
        for (const dx of [-0.7, 0.2]) k.cyl('dark', c.x + dx, 1.17, c.z, 0.11, 0.14, 0.22, {}, 10); // kettles
        k.cyl('rock', c.x + 0.9, 1.1, c.z, 0.1, 0.12, 0.08, {}, 9); // the khal-batta mortar
        break;
      case 'stove shelves':
        k.box('walnut', c.x, 0.45, c.z, f.w, 0.9, f.d, { tile: 0.8 });
        k.box('wood', c.x, 0.93, c.z, f.w + 0.06, 0.05, f.d + 0.06);
        for (const y of [1.45, 1.95]) k.box('wood', c.x, y, c.z - 0.12, f.w, 0.04, 0.26);
        for (let x = -f.w / 2 + 0.25; x < f.w / 2; x += 0.34) {
          k.cyl('painted', c.x + x, 1.55, c.z - 0.12, 0.07, 0.07, 0.16, { color: rnd() > 0.5 ? PAL.cream : PAL.clay }, 8);
          k.cyl('painted', c.x + x + 0.1, 2.05, c.z - 0.12, 0.06, 0.06, 0.15, { color: rnd() > 0.5 ? PAL.wool : PAL.sage }, 8);
        }
        k.cyl('dark', c.x - 0.8, 1.1, c.z + 0.05, 0.13, 0.15, 0.24, {}, 10);
        k.cyl('dark', c.x + 0.5, 1.07, c.z + 0.05, 0.2, 0.22, 0.14, {}, 10);
        break;
      case 'cup wall':
        for (const y of [1.2, 1.55, 1.9]) k.box('wood', c.x, y, c.z, f.w, 0.04, 0.2);
        for (const y of [1.2, 1.55, 1.9]) for (let x = -f.w / 2 + 0.15; x < f.w / 2 - 0.05; x += 0.17) {
          k.cyl('painted', c.x + x, y + 0.07, c.z, 0.045, 0.035, 0.09, { color: [PAL.cream, PAL.clay, PAL.indigo, PAL.sage, PAL.mustard][Math.floor(rnd() * 5)] }, 8);
        }
        break;
      case 'bukhari': {
        k.cyl('rock', c.x, 0.03, c.z, 0.55, 0.55, 0.06, {}, 18); // stone hearth plate
        k.cyl('dark', c.x, 0.55, c.z, 0.27, 0.3, 0.9, {}, 14);
        k.cyl('dark', c.x, 1.05, c.z, 0.2, 0.27, 0.12, {}, 14);
        for (const a of [0.7, 2.4, 4.0, 5.5]) k.cyl('dark', c.x + Math.cos(a) * 0.2, 0.06, c.z + Math.sin(a) * 0.2, 0.025, 0.025, 0.14, {}, 5);
        k.box('fire', c.x, 0.45, c.z + 0.28, 0.2, 0.2, 0.03);
        k.cyl('dark', c.x, (1.1 + WH) / 2, c.z, 0.075, 0.075, WH - 1.1, {}, 10); // the flue, up into the stone chimney
        break;
      }
      case 'bookshelves': {
        k.box('walnut', c.x, 1.1, c.z, f.w, 2.2, f.d, { tile: 0.8 });
        for (let y = 0.4; y < 2.1; y += 0.42) {
          for (let z = -f.d / 2 + 0.06; z < f.d / 2 - 0.06;) {
            const bw = 0.04 + rnd() * 0.05, bh = 0.24 + rnd() * 0.12;
            k.box('painted', c.x + 0.02, y + bh / 2, c.z + z + bw / 2, 0.2, bh, bw, { color: [PAL.clay, PAL.indigo, PAL.green, PAL.mustard, PAL.cream, PAL.red][Math.floor(rnd() * 6)] });
            z += bw + 0.005;
          }
        }
        break;
      }
      case 'world map': {
        // the board and its postcards; the map picture is a textured plane added by the component
        k.box('walnut', c.x, 1.55, c.z, 0.05, 1.18, f.d + 0.1, { tile: 0.6 });
        for (let i = 0; i < 9; i++) {
          k.box('painted', c.x + 0.05, 0.75 + rnd() * 0.18, c.z - 0.75 + i * 0.19, 0.01, 0.1, 0.14, { color: [PAL.cream, PAL.clay, PAL.sage, PAL.indigo, PAL.mustard][i % 5], ry: 0 });
        }
        break;
      }
      case 'stream-bay table':
        k.box('wood', c.x, 0.62, c.z, f.w, 0.05, f.d, { tile: 0.6 });
        for (const dz of [-f.d / 2 + 0.2, f.d / 2 - 0.2]) k.box('walnut', c.x, 0.3, c.z + dz, 0.38, 0.6, 0.05);
        break;
      case 'piano': {
        k.box('dark', c.x, 0.65, c.z + 0.04, f.w, 1.3, f.d - 0.1, { color: '#2a211b' });
        k.box('dark', c.x, 1.32, c.z + 0.02, f.w + 0.04, 0.05, f.d - 0.06, { color: '#2a211b' });
        k.box('painted', c.x, 0.78, c.z - f.d / 2 + 0.04, f.w - 0.12, 0.05, 0.22, { color: PAL.cream });
        k.box('dark', c.x, 0.7, c.z - f.d / 2 + 0.02, f.w - 0.1, 0.05, 0.3, { color: '#17120f' });
        break;
      }
      default:
        if (f.name.includes('table')) {
          const top = tableTop(f.name);
          k.cyl('wood', c.x, top, c.z, f.w / 2, f.w / 2, 0.05, {}, 18);
          k.cyl('walnut', c.x, top / 2, c.z, 0.04, 0.06, top, {}, 8);
          k.cyl('walnut', c.x, 0.03, c.z, f.w * 0.3, f.w * 0.3, 0.05, {}, 14);
        }
    }
  }

  // chairs, armchairs and the piano stool
  const chair = (x: number, z: number, facing: number, kind: string, deck = false) => {
    if (version === 'v5' && kind === 'chair') {
      const a = (jitter() - 0.5) * 0.14, dx = (jitter() - 0.5) * 0.05, dz = (jitter() - 0.5) * 0.05;
      facing += a; x += dx; z += dz;
    }
    k.at(x, 0, z, facing, () => {
      if (kind === 'armchair') {
        let cloth = deck ? PAL.wool : [PAL.sage, PAL.clay, PAL.wool][Math.floor(rnd() * 3)];
        // v5: the two fireside armchairs, one muted sage and one warm grey (as the approved shortlist)
        if (version === 'v5' && !deck) cloth = armchairs++ % 2 ? GREY_WOOL : PAL.sage;
        k.box('fabric', 0, 0.22, 0, 0.74, 0.4, 0.72, { color: cloth, tile: 0.4 });
        // the back 1 cm narrower than the base, so their sides are not in one plane (z-fighting; 4 Dec 2026)
        k.box('fabric', 0, 0.62, -0.28, 0.73, 0.55, 0.18, { color: cloth, tile: 0.4 });
        for (const s of [-1, 1]) k.box('fabric', s * 0.33, 0.45, 0, 0.14, 0.3, 0.68, { color: cloth, tile: 0.4 });
        k.box('fabric', 0, 0.45, 0.04, 0.5, 0.1, 0.5, { color: PAL.cream, tile: 0.4 });
      } else if (kind === 'stool') {
        k.cyl('wood', 0, 0.45, 0, 0.19, 0.19, 0.05, {}, 12);
        k.cyl('walnut', 0, 0.22, 0, 0.04, 0.05, 0.44, {}, 8);
      } else {
        k.box('wood', 0, 0.44, 0, 0.42, 0.05, 0.42, { tile: 0.5 });
        for (const lx of [-0.17, 0.17]) for (const lz of [-0.17, 0.17]) k.box('walnut', lx, 0.21, lz, 0.04, 0.42, 0.04);
        k.box('wood', 0, 0.72, -0.2, 0.42, 0.45, 0.04, { tile: 0.5 });
        // the back posts stand 5 mm proud of the back panel and are 5 mm wider than the legs below them: flush faces in one
        // plane flicker as the view moves (the chair shimmer walking in from the balcony; 4 Dec 2026)
        for (const lx of [-0.17, 0.17]) k.box('walnut', lx, 0.5, -0.2, 0.045, 0.5, 0.05);
      }
    });
  };
  for (const s of IC.seats) { const w = place(s.x, s.z); chair(w.x, w.z, s.facing, s.kind); }

  // pendant lamps: a cord, a warm shade and a soft glow
  for (const [u, v] of IC.pendants) {
    const p = place(u, v);
    k.cyl('dark', p.x, (2.4 + WH) / 2, p.z, 0.008, 0.008, WH - 2.4, {}, 4);
    k.cyl('lamp', p.x, 2.3, p.z, 0.1, 0.2, 0.2, {}, 12);
    pendants.push({ x: p.x, y: 2.28, z: p.z });
  }

  /* ---------------- props: steaming cups, open books, shawls ---------------- */
  for (const [u, v] of IC.props.cups) {
    const p = place(u, v), y = topAt(u, v);
    k.cyl('painted', p.x, y + 0.045, p.z, 0.04, 0.032, 0.09, { color: PAL.cream }, 10);
    steam.push({ x: p.x, y: y + 0.12, z: p.z });
  }
  for (const [u, v] of IC.props.books) {
    const p = place(u, v), y = u === 5.05 ? 0.78 : topAt(u, v);
    k.box('painted', p.x, y + 0.01, p.z, 0.2, 0.02, 0.14, { color: '#f4ecd6', ry: 0.4 });
    k.box('painted', p.x, y + 0.005, p.z, 0.22, 0.012, 0.16, { color: PAL.red, ry: 0.4 });
  }
  for (const [u, v] of IC.props.shawls) {
    const p = place(u, v);
    k.box('fabric', p.x, 0.62, p.z - 0.22, 0.5, 0.5, 0.06, { color: PAL.mustard, rz: 0.1, tile: 0.4 });
    k.box('fabric', p.x + 0.12, 0.45, p.z - 0.02, 0.3, 0.06, 0.4, { color: PAL.mustard, tile: 0.4 });
  }

  /* ---------------- the balcony on stilts ---------------- */
  const deck = IC.balcony.deck;
  const dc = local((deck.x0 + deck.x1) / 2, (deck.z0 + deck.z1) / 2);
  const dw = deck.x1 - deck.x0, dd = deck.z1 - deck.z0;
  k.group = 'balcony';
  k.box('deck', dc.x, -0.08, dc.z, dw, 0.16, dd, { tile: 0.7, jitter: 4 });
  for (let z = deck.z0 + 0.3; z < deck.z1; z += 0.6) k.box('timber', dc.x, -0.2, local(0, z).z, dw - 0.1, 0.1, 0.1, { tile: 0.5 });
  // visible timber stilts, braced, standing in the shore under the deck
  const stiltRows = [deck.x1 - 0.35, deck.x0 + 1.3];
  const nStilts = Math.round(dd / 2.1);
  for (const sx of stiltRows) {
    const zs = Array.from({ length: nStilts + 1 }, (_, i) => deck.z0 + 0.25 + ((dd - 0.5) * i) / nStilts);
    zs.forEach((z, i) => {
      const p = local(sx, z);
      // the stilts stop under the deck boards (they used to run up into the deck surface: two surfaces in one plane flicker)
      k.box('timber', p.x, -0.93, p.z, 0.22, 1.54, 0.22, { tile: 0.5, jitter: 3 });
      if (i > 0) {
        const q = local(sx, zs[i - 1]);
        const len = Math.hypot(0, p.z - q.z);
        k.box('timber', p.x - 0.12, -0.5, (p.z + q.z) / 2, 0.09, 0.09, Math.hypot(len, 0.9), { rx: Math.atan2(0.9, len) * (i % 2 ? 1 : -1), tile: 0.4 });
      }
    });
  }
  // open safety railing: top rail, thin rods, toe board and posts, around every edge but the wall
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const a = local(x0, z0), b = local(x1, z1);
    const len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(len / 1.4));
    // the frame's local z axis runs along the railing
    k.at((a.x + b.x) / 2, 0, (a.z + b.z) / 2, Math.atan2(b.x - a.x, b.z - a.z), () => {
      k.box('timber', 0, 1.06, 0, 0.08, 0.07, len, { tile: 0.6 });
      for (const y of [0.76, 0.43]) k.box('dark', 0, y, 0, 0.025, 0.025, len);
      k.box('timber', 0, 0.15, 0, 0.08, 0.1, len, { tile: 0.6 });
      for (let i = 0; i <= n; i++) k.box('timber', 0, 0.55, -len / 2 + (len * i) / n, 0.09, 1.1, 0.09, { tile: 0.5 });
    });
  };
  rail(deck.x1 - 0.05, deck.z0, deck.x1 - 0.05, deck.z1);
  rail(deck.x0, deck.z0 + 0.05, deck.x1, deck.z0 + 0.05);
  rail(deck.x0, deck.z1 - 0.05, deck.x1, deck.z1 - 0.05);
  rail(deck.x0 + 0.05, IC.centre.z + HD, deck.x0 + 0.05, deck.z1);
  for (const [x, z] of IC.balcony.lanterns) {
    const p = local(x, z);
    k.cyl('lamp', p.x, 1.22, p.z, 0.07, 0.07, 0.18, {}, 8);
    balconyLanterns.push({ x: p.x, y: 1.22, z: p.z });
  }

  // tables, chairs, blankets and cups
  k.group = 'balconyProps';
  IC.balcony.tables.forEach(([x, z], i) => {
    const p = local(x, z);
    k.cyl('wood', p.x, 0.74, p.z, IC.balcony.tableRadius, IC.balcony.tableRadius, 0.04, {}, 16);
    k.cyl('walnut', p.x, 0.37, p.z, 0.03, 0.05, 0.74, {}, 8);
    k.cyl('lamp', p.x + 0.08, 0.8, p.z, 0.04, 0.04, 0.08, {}, 8);
    balconyLanterns.push({ x: p.x + 0.08, y: 0.82, z: p.z });
    void i;
  });
  IC.balcony.seats.forEach((s, i) => {
    const p = local(s.x, s.z);
    chair(p.x, p.z, s.facing, 'chair', true);
    // a folded woollen blanket over the chair back
    k.at(p.x, 0, p.z, s.facing, () => k.box('fabric', 0, 0.78, -0.22, 0.4, 0.36, 0.07, { color: BLANKETS[Math.floor(i / 2) % BLANKETS.length], rz: 0.06, tile: 0.4 }));
  });
  for (const [x, z] of IC.props.cupsDeck) {
    const p = local(x, z);
    k.cyl('painted', p.x, 0.8, p.z, 0.04, 0.032, 0.09, { color: PAL.cream }, 10);
    steamDeck.push({ x: p.x, y: 0.88, z: p.z });
  }
  for (const [x, z] of IC.props.shawlsDeck) {
    const p = local(x, z);
    k.box('fabric', p.x, 0.7, p.z, 0.5, 0.06, 0.4, { color: PAL.mustard, tile: 0.4 });
  }

  /* ---------------- the footbridge, the path, rocks and the screen of shrubs ---------------- */
  k.group = 'bridge';
  {
    const b = IC.stream.bridge;
    const c = local((b.x0 + b.x1) / 2, b.z);
    const len = b.x1 - b.x0;
    for (let x = -len / 2 + 0.15; x < len / 2; x += 0.3) k.box('deck', c.x + x, b.deckLevel + 0.03, c.z, 0.26, 0.06, b.width, { tile: 0.5, jitter: 3 });
    // the side beams sit just outside the planks (they used to overlap the plank ends with their tops flush: flicker)
    for (const dz of [-b.width / 2 - 0.05, b.width / 2 + 0.05]) {
      k.box('timber', c.x, b.deckLevel - 0.03, c.z + dz, len, 0.18, 0.09, { tile: 0.7 });
      k.box('timber', c.x, b.deckLevel + 1.02, c.z + dz, len, 0.07, 0.08, { tile: 0.7 });
      k.box('dark', c.x, b.deckLevel + 0.55, c.z + dz, len, 0.025, 0.025);
      for (let x = -len / 2; x <= len / 2 + 0.01; x += len / 6) k.box('timber', c.x + x, b.deckLevel + 0.52, c.z + dz, 0.09, 1.1, 0.09, { tile: 0.5 });
    }
    // stone abutments on the two banks, and two lanterns
    for (const sx of [-1, 1]) k.box('rock', c.x + sx * (len / 2 - 0.1), b.deckLevel - 0.35, c.z, 0.5, 0.7, b.width + 0.4, { tile: 1, jitter: 3 });
    for (const sx of [-1, 1]) { const x = c.x + sx * (len / 2 - 0.05); k.cyl('lamp', x, b.deckLevel + 1.22, c.z + b.width / 2 + 0.02, 0.06, 0.06, 0.16, {}, 8); balconyLanterns.push({ x, y: b.deckLevel + 1.22, z: c.z + b.width / 2 + 0.02 }); }
  }
  k.group = 'site';
  for (const sc of IC.screen) {
    const p = local(sc.x, sc.z);
    const n = sc.r > 1 ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd();
      const off = sc.r * 0.35;
      const r = sc.r * (0.7 + rnd() * 0.25);
      const y = r * 0.82;
      k.sphere('leaf', p.x + Math.cos(a) * off, y + 0.3, p.z + Math.sin(a) * off, r, { color: ['#1f3d2c', '#27493a', '#2d4a30'][i % 3] });
      k.sphere('snow', p.x + Math.cos(a) * off, y + 0.3 + r * 0.82, p.z + Math.sin(a) * off, r * 0.55, { color: '#f2f5fb' });
    }
    // a few rocks at the foot of each shrub
    for (let i = 0; i < 2; i++) {
      const a = rnd() * Math.PI * 2, r = 0.25 + rnd() * 0.25;
      const g = new THREE.DodecahedronGeometry(r); g.scale(1, 0.7, 1);
      k.geometry('rock', g, p.x + Math.cos(a) * sc.r * 0.9, r * 0.4, p.z + Math.sin(a) * sc.r * 0.9, { ry: rnd() * 3 });
      k.sphere('snow', p.x + Math.cos(a) * sc.r * 0.9, r * 0.78, p.z + Math.sin(a) * sc.r * 0.9, r * 0.45, { color: '#ffffff' });
    }
  }
  // rocks along the stream banks
  SAMPLES.forEach((s, i) => {
    if (i % 4 !== 0 || s.cafe > 0.5) return;
    for (const side of [s.west.water, s.east.water]) {
      const p = local(side[0], side[1]);
      const r = 0.2 + rnd() * 0.3;
      const g = new THREE.DodecahedronGeometry(r); g.scale(1, 0.65, 1);
      k.geometry('rock', g, p.x + (rnd() - 0.5) * 0.3, s.level + r * 0.1, p.z, { ry: rnd() * 3 });
      if (rnd() > 0.4) k.sphere('snow', p.x, s.level + r * 0.55, p.z, r * 0.5, { color: '#ffffff' });
    }
  });

  winterGreens(k, rnd);

  const parts = k.build();
  addLightMapUv(parts);
  // ground cover for the path: flat ribbons just above the snow, either side of the bridge
  const pathGeo = (pts: { x: number; z: number }[], width = 1.5) => {
    const pos: number[] = [], idx: number[] = [], col: number[] = [], uv: number[] = [];
    let s = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
      const q = local(p.x, p.z);
      if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      pos.push(q.x + nx * width / 2, 0.034, q.z + nz * width / 2, q.x - nx * width / 2, 0.034, q.z - nz * width / 2);
      col.push(0.72, 0.65, 0.58, 0.72, 0.65, 0.58);
      uv.push(0, s, 1, s);
      if (i) { const j = i * 2; idx.push(j - 2, j, j - 1, j - 1, j, j + 1); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const bridgeX0 = IC.stream.bridge.x0, bridgeX1 = IC.stream.bridge.x1;
  const before = IC.path.filter((p) => p.x <= bridgeX0 + 0.01 && !(p.x === bridgeX1)), after = IC.path.filter((p) => p.x >= bridgeX1 - 0.01);
  const pathParts = new Map<string, THREE.BufferGeometry>();
  pathParts.set('paintedOut', mergeStrips([pathGeo(before), pathGeo(after)]));
  parts.set('pathGround', pathParts);

  const { water, bank, wall } = buildStreamMeshes(local);
  parts.set('stream', new Map([['bank', bank], ['stone', wall]]));
  return { parts, lanterns, pendants, balconyLanterns, steam, steamDeck, water, pieceCount: k.pieceCount };
}

function mergeStrips(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  let base = 0;
  for (const s of list) {
    pos.push(...(s.attributes.position.array as Float32Array));
    col.push(...(s.attributes.color.array as Float32Array));
    uv.push(...(s.attributes.uv.array as Float32Array));
    idx.push(...Array.from(s.index!.array as Uint16Array | Uint32Array, (i) => i + base));
    base += s.attributes.position.count;
    s.dispose();
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * The trench: the water surface, the sloping banks (snow at the top, earth, then dark gravel at the water) and the stone
 * retaining wall under the café and balcony. Everything is a strip along the stream's samples.
 */
function buildStreamMeshes(local: (x: number, z: number) => { x: number; z: number }) {
  const strip = (rows: { p: [number, number, number]; c: [number, number, number]; uv: [number, number] }[][], closed = false) => {
    const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
    const cols = rows[0].length;
    rows.forEach((row, i) => {
      row.forEach((v) => { pos.push(...v.p); col.push(...v.c); uv.push(...v.uv); });
      if (i) for (let j = 0; j < cols - 1; j++) {
        const a = (i - 1) * cols + j, b = i * cols + j;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    });
    void closed;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const SNOW: [number, number, number] = [0.93, 0.95, 0.98], EARTH: [number, number, number] = [0.42, 0.35, 0.28], GRAVEL: [number, number, number] = [0.27, 0.25, 0.23];
  const lerp3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const waterRows: any[] = [], bedRows: any[] = [], westRows: any[] = [], eastRows: any[] = [], wallRows: any[] = [];
  for (const s of SAMPLES) {
    const wo = local(s.west.outer[0], s.west.outer[1]), ww = local(s.west.water[0], s.west.water[1]);
    const ew = local(s.east.water[0], s.east.water[1]), eo = local(s.east.outer[0], s.east.outer[1]);
    const L = s.level;
    waterRows.push([{ p: [ww.x, L, ww.z], c: [1, 1, 1], uv: [0, s.s / 2.5] }, { p: [ew.x, L, ew.z], c: [1, 1, 1], uv: [1, s.s / 2.5] }]);
    bedRows.push([{ p: [ww.x, L - 0.02, ww.z], c: GRAVEL, uv: [ww.x / 2, ww.z / 2] }, { p: [ew.x, L - 0.02, ew.z], c: GRAVEL, uv: [ew.x / 2, ew.z / 2] }].map((v) => ({ ...v, p: [v.p[0], L - 0.3, v.p[2]] as [number, number, number] })));
    const bank = (outer: { x: number; z: number }, water: { x: number; z: number }, y0: number, side: number) => {
      const at = (t: number, dy: number, c: [number, number, number]) => ({ p: [outer.x + (water.x - outer.x) * t, y0 + (L - y0) * dy, outer.z + (water.z - outer.z) * t] as [number, number, number], c, uv: [(outer.x + (water.x - outer.x) * t) / 2, (outer.z + (water.z - outer.z) * t) / 2] as [number, number] });
      void side;
      return [at(0, 0, SNOW), at(0.22, 0.12, lerp3(SNOW, EARTH, 0.55)), at(0.62, 0.7, EARTH), at(1, 1, GRAVEL)];
    };
    westRows.push(bank(wo, ww, s.west.outerLevel, 1));
    eastRows.push(bank(eo, ew, 0, -1).reverse());
    if (s.cafe > 0.005) wallRows.push([{ p: [wo.x, 0, wo.z], c: [1, 1, 1], uv: [s.s, 0] }, { p: [wo.x, s.west.outerLevel, wo.z], c: [1, 1, 1], uv: [s.s, Math.abs(s.west.outerLevel)] }]);
  }
  return { water: strip(waterRows), bank: mergeStrips([strip(bedRows), strip(westRows), strip(eastRows)]), wall: strip(wallRows) };
}

/* ---------------- winter greens: planters, a garland over the door, two potted firs ----------------
 * Foliage is drawn as crossed, alpha-tested cards carrying a hand-drawn evergreen texture (materials.ts): the usual way to show
 * believable branches cheaply. Berries are small spheres; the snow is in the texture and in a few soft dollops.
 */
const CARD = new THREE.PlaneGeometry(1, 1);
function card(k: Kit, mat: string, x: number, y: number, z: number, w: number, h: number, ry: number, colour = '#ffffff') {
  const g = CARD.clone();
  g.scale(w, h, 1);
  g.translate(0, h / 2, 0);
  k.geometry(mat, g, x, y, z, { ry, color: colour });
}

function sprigs(k: Kit, rnd: () => number, x: number, y: number, z: number, w: number, h: number) {
  const base = rnd() * Math.PI;
  for (let i = 0; i < 3; i++) card(k, 'foliage', x, y, z, w * (0.85 + rnd() * 0.3), h * (0.85 + rnd() * 0.3), base + (i * Math.PI) / 3, rnd() > 0.5 ? '#ffffff' : '#dfe8dc');
}

function winterGreens(k: Kit, rnd: () => number) {
  k.group = 'decor';
  const out = 0.21; // planter centre, metres out from the wall face (tools/blender/kathkuni/cafe.py)
  // south windows: planter top 12 cm under the sill
  for (const [u0, u1] of IC.glass.south) {
    const a = u0 - IC.interior.w / 2, b = u1 - IC.interior.w / 2, top = IC.glass.sillSouth - 0.12;
    for (let x = a + 0.12; x < b - 0.05; x += 0.22) {
      sprigs(k, rnd, x + (rnd() - 0.5) * 0.06, top - 0.06, HD + out, 0.34, 0.3);
      if (rnd() > 0.45) for (let j = 0; j < 3; j++) k.sphere('painted', x + (rnd() - 0.5) * 0.12, top + 0.08 + rnd() * 0.1, HD + out + (rnd() - 0.5) * 0.12, 0.016, { color: '#a5192a' });
    }
  }
  // west window
  for (const [v0, v1] of IC.glass.west) {
    const a = v0 - IC.interior.d / 2, b = v1 - IC.interior.d / 2, top = IC.glass.sillWest - 0.12;
    for (let z = a + 0.12; z < b - 0.05; z += 0.22) {
      sprigs(k, rnd, -HW - out, top - 0.06, z + (rnd() - 0.5) * 0.06, 0.34, 0.3);
      if (rnd() > 0.45) for (let j = 0; j < 3; j++) k.sphere('painted', -HW - out + (rnd() - 0.5) * 0.12, top + 0.08 + rnd() * 0.1, z + (rnd() - 0.5) * 0.12, 0.016, { color: '#a5192a' });
    }
  }
  // a garland along the door's lintel and down both sides of its frame, with red ribbon bows and tiny warm lights. Nothing
  // hangs below the door head (2.45 m), so the doorway stays tall and open
  const [d0, d1] = IC.doors.main.span.map((u) => u - IC.interior.w / 2);
  const H = IC.doors.main.height, zg = HD + 0.2, top = H + 0.24, side = 0.24, low = 1.15;
  const sprig = (x: number, y: number, i: number) => {
    for (let j = 0; j < 2; j++) card(k, 'foliage', x, y, zg, 0.28, 0.22, (j * Math.PI) / 2 + rnd() * 0.4);
    if (i % 2 === 1) k.sphere('lamp', x, y + 0.06, zg + 0.1, 0.018, {});
    if (i % 3 === 0) k.sphere('painted', x + 0.04, y + 0.08, zg + 0.12, 0.02, { color: '#a5192a' });
  };
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    sprig(d0 - side + (d1 - d0 + 2 * side) * t, top - 0.04 * Math.sin(Math.PI * t) - 0.1, i);
  }
  const drops = Math.round((top - 0.1 - low) / 0.17);
  for (const x of [d0 - side, d1 + side]) {
    for (let i = 1; i <= drops; i++) sprig(x + Math.sin(i * 1.7) * 0.03, top - 0.1 - i * 0.17, i);
    k.box('fabric', x, top + 0.02, zg + 0.08, 0.16, 0.1, 0.03, { color: '#9c1f2a', rz: 0.5 });
    k.box('fabric', x, top + 0.02, zg + 0.08, 0.16, 0.1, 0.03, { color: '#9c1f2a', rz: -0.5 });
    k.box('fabric', x + 0.02, top - 0.14, zg + 0.08, 0.04, 0.26, 0.02, { color: '#9c1f2a', rz: 0.15 });
  }
  // two small firs in wooden tubs either side of the door (their collision is in the data file)
  for (const c of IC.outdoor.circles) {
    const x = c.x - IC.centre.x, z = c.z - IC.centre.z;
    k.cyl('wood', x, 0.2, z, 0.3, 0.25, 0.4, {}, 14);
    for (const y of [0.12, 0.36]) k.cyl('dark', x, y, z, 0.305 - y * 0.12, 0.305 - y * 0.12, 0.03, {}, 14);
    k.cyl('bank', x, 0.41, z, 0.27, 0.27, 0.02, {}, 12);
    for (let i = 0; i < 4; i++) card(k, 'fir', x, 0.38, z, 0.9, 1.45, (i * Math.PI) / 4 + rnd() * 0.2);
  }
}

/**
 * Second texture coordinates (uv1) for the light baked in Blender (tools/blender/bake_cafe_light.py uses the same formulas):
 * the floor and the ceiling boards are mapped from above (x, z) over the room; the four plaster walls are unrolled into one
 * strip, north, east, south, west, round the room, with height up the strip.
 */
export function addLightMapUv(parts: Map<string, Map<string, THREE.BufferGeometry>>): void {
  const XI = IW / 2, ZI = ID / 2, P = 2 * (IW + ID);
  const set = (g: THREE.BufferGeometry | undefined, f: (x: number, y: number, z: number) => [number, number]) => {
    if (!g) return;
    const pos = g.getAttribute('position'), uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) [uv[i * 2], uv[i * 2 + 1]] = f(pos.getX(i), pos.getY(i), pos.getZ(i));
    g.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
  };
  const plan = (x: number, _y: number, z: number): [number, number] => [(x + XI) / IW, (z + ZI) / ID];
  set(parts.get('floor')?.get('floor'), plan);
  set(parts.get('ceil')?.get('ceilBoard'), plan);
  set(parts.get('wallN')?.get('plaster'), (x, y) => [(x + XI) / P, y / WH]);
  set(parts.get('wallE')?.get('plaster'), (_x, y, z) => [(IW + z + ZI) / P, y / WH]);
  set(parts.get('wallS')?.get('plaster'), (x, y) => [(IW + ID + XI - x) / P, y / WH]);
  set(parts.get('wallW')?.get('plaster'), (_x, y, z) => [(2 * IW + ID + ZI - z) / P, y / WH]);
}
