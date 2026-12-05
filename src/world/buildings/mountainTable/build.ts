import * as THREE from 'three';
import { Kit } from './kit';
import { HANGING_SIGNS, HANGING_SIGN_BOTTOM, MT } from '../../config/mountainTable';
import { seeded } from '../../seeded';
import { bell, bracket, cup, kettleBody, mortar, noise2, shade, snowPad, snowSlope, soft, swag, turnedPost } from './shapes';
import { MODEL_SEATS, TOPS } from './placements';
import { UV } from './surfaces';

/**
 * Builds The Mountain Table from src/world/config/mountainTable.json. The frame is the building's own centre: x east, z south,
 * y up. Interior coordinates (X, Z) of the data file are converted with place(). Furniture with a Poly Haven model is placed
 * by props.ts; everything here is procedural. Groups: wallN/S/E/W (drop away for the indoor camera), roof, ceil, porchTop
 * (hidden indoors), porch, static.
 */
export const HW = MT.outer.w / 2;
export const HD = MT.outer.d / 2;
export const T = MT.wall;
export const WH = MT.wallHeight;
const IW = MT.interior.w, ID = MT.interior.d;
export const PITCH = (32 * Math.PI) / 180;
export const RIDGE_Y = WH + HD * Math.tan(PITCH);
const COURSES = [0, 0.34, 0.51, 0.85, 1.02, 1.36, 1.53, 1.87, 2.04, 2.38, 2.55, WH];
export const SILL = 0.85, HEAD = 2.04;
const FLOOR = 0.05;

const place = (X: number, Z: number) => ({ x: X - IW / 2, z: Z - ID / 2 });
const PAL = { madder: '#8a3a32', forest: '#3d5a46', saffron: '#c39a4a', indigo: '#33476a', cream: '#e8dcc2', sage: '#8a9a78', rust: '#9a5a3a', wool: '#d9ccb0', charcoal: '#3a3634' };
const FRAME = ['#4f6b5a', '#7a3d3a', '#9a7a42', '#46597a', '#6a4a3a']; // muted painted window frames

/** rot: Euler angles; order 'YXZ' turns first, then tilts about the turned axis (for leaning boards). */
export type Plane = { tex: string; x: number; y: number; z: number; w: number; h: number; rot: [number, number, number] | [number, number, number, 'YXZ'] };
export type Rug = { x: number; z: number; w: number; d: number; ry: number; style: 'lotus' | 'kullu' | 'khaden' | 'dhurrie' | 'lattice' };
export type Spot = { x: number; y: number; z: number; size: number; strength: number };

export interface Built {
  parts: Map<string, Map<string, THREE.BufferGeometry>>;
  planes: Plane[];
  rugs: Rug[];
  halos: Spot[];
  spills: Spot[];
  shadows: Spot[];
  globe: { x: number; y: number; z: number; r: number };
  /** Things hanging from the ceiling or porch beam: where, and the height of their lowest point (head clearance checks). */
  hangers: { name: string; x: number; z: number; bottom: number }[];
  smoke: { x: number; y: number; z: number };
  pieceCount: number;
}

type Opening = { a: number; b: number; y0: number; y1: number };
type WallDef = { name: string; group: string; cx: number; cz: number; ry: number; len: number; openings: Opening[] };

function walls(): WallDef[] {
  const spanTo = (wall: string, flip: boolean, along: (v: number) => number) =>
    MT.windows.filter((w) => w.wall === wall).map((w) => {
      const [a, b] = w.span.map(along);
      return flip ? { a: -b, b: -a, y0: SILL, y1: HEAD } : { a, b, y0: SILL, y1: HEAD };
    });
  const [d0, d1] = MT.entrance.z.map((z) => z - ID / 2);
  return [
    { name: 'south', group: 'wallS', cx: 0, cz: HD, ry: 0, len: 2 * HW, openings: spanTo('south', false, (v) => v - IW / 2) },
    { name: 'north', group: 'wallN', cx: 0, cz: -HD, ry: Math.PI, len: 2 * HW, openings: spanTo('north', true, (v) => v - IW / 2) },
    { name: 'west', group: 'wallW', cx: -HW, cz: 0, ry: -Math.PI / 2, len: 2 * HD - 2 * T,
      openings: [{ a: d0, b: d1, y0: 0, y1: MT.entrance.height }, ...spanTo('west', false, (v) => v - ID / 2)] },
    { name: 'east', group: 'wallE', cx: HW, cz: 0, ry: Math.PI / 2, len: 2 * HD - 2 * T, openings: [] },
  ];
}

/** A point in a wall's frame (s along the wall, z outward) in the building frame. */
const fromWall = (w: { cx: number; cz: number; ry: number }, s: number, z: number) =>
  ({ x: w.cx + Math.cos(w.ry) * s + Math.sin(w.ry) * z, z: w.cz - Math.sin(w.ry) * s + Math.cos(w.ry) * z });

/** Free intervals of [s0, s1] left after removing every opening that overlaps the course's height range. */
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

export function buildMountainTable(): Built {
  const k = new Kit();
  k.uv = UV;
  const rnd = seeded(2026);
  const vary = (hex: string, amount = 0.08) => new THREE.Color(hex).multiplyScalar(1 + (rnd() - 0.5) * 2 * amount);
  const planes: Plane[] = [], rugs: Rug[] = [], halos: Spot[] = [], spills: Spot[] = [], shadows: Spot[] = [];
  const hangers: Built['hangers'] = [];
  const shadow = (x: number, z: number, size: number, strength = 0.5, y = FLOOR + 0.008) => shadows.push({ x, y, z, size, strength });

  /* ---------- garlands, fairy lights and bells ---------- */
  const garland = (pts: THREE.Vector3[], thickness = 0.11, lights = true, berries = true) => {
    const n = noise2(7);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = a.distanceTo(b), steps = Math.max(1, Math.round(len / 0.05));
      for (let j = 0; j < steps; j++) {
        const p = a.clone().lerp(b, j / steps);
        for (let q = 0; q < 2; q++) { // two needle tufts at each step, pointing every which way
          const g = new THREE.ConeGeometry(thickness * 0.38, thickness * 1.0, 5);
          const snowy = n(p.x * 9 + q, p.z * 9 + p.y * 3) > 0.9;
          k.geometry('pine', g, p.x + (rnd() - 0.5) * thickness * 0.5, p.y + (rnd() - 0.5) * thickness * 0.5, p.z + (rnd() - 0.5) * thickness * 0.5,
            { rx: rnd() * 6.3, ry: rnd() * 6.3, rz: rnd() * 6.3, color: snowy ? '#b9c6c0' : vary(rnd() < 0.5 ? '#2c4a34' : '#36573a', 0.15) });
        }
        if (berries && rnd() < 0.12) k.sphere('painted', p.x, p.y - 0.02, p.z + 0.03, 0.014, { color: '#9a2a22' });
        if (lights && j % 3 === 0) k.sphere('fairy', p.x + 0.01, p.y - 0.035, p.z + 0.04, 0.012);
      }
    }
  };
  const bellAt = (x: number, y: number, z: number, h = 0.08) => {
    k.box('painted', x, y + h + 0.05, z, 0.008, 0.1, 0.008, { color: '#8a2a22' });
    k.geometry('brass', bell(h), x, y, z);
    k.sphere('brass', x, y + 0.008, z, h * 0.12);
    k.box('painted', x - 0.025, y + h + 0.1, z, 0.04, 0.025, 0.012, { color: '#9a2a22', rz: 0.5 });
    k.box('painted', x + 0.025, y + h + 0.1, z, 0.04, 0.025, 0.012, { color: '#9a2a22', rz: -0.5 });
  };
  const fairyLine = (a: THREE.Vector3, b: THREE.Vector3, sag = 0.06, spacing = 0.16) => {
    const steps = Math.max(2, Math.round(a.distanceTo(b) / spacing));
    for (const p of swag(a, b, sag, steps)) k.sphere('fairy', p.x, p.y, p.z, 0.016);
  };

  /* ---------- walls: stone and timber courses, with real openings ---------- */
  for (const w of walls()) {
    k.group = w.group;
    k.at(w.cx, 0, w.cz, w.ry, () => {
      const half = w.len / 2;
      for (let c = 0; c < COURSES.length - 1; c++) {
        const y0 = COURSES[c], y1 = COURSES[c + 1], h = y1 - y0, stone = c % 2 === 0;
        const proud = !stone && (((w.name === 'north' || w.name === 'south') && c % 4 === 1) || ((w.name === 'west' || w.name === 'east') && c % 4 === 3));
        const extend = proud ? (w.name === 'north' || w.name === 'south' ? 0.12 : T + 0.12) : 0;
        for (const [a, b] of segments(-half - extend, half + extend, y0, y1, w.openings)) {
          if (stone) {
            // stone courses are laid as separate rough blocks, so the joints and tones are irregular
            let s = a;
            while (s < b - 0.01) {
              const len = Math.min(b - s, 0.45 + rnd() * 0.7);
              const mid = s + len / 2, bulge = (rnd() - 0.5) * 0.02;
              k.box('stone', mid, y0 + h / 2, -T / 4 + bulge / 2, len - 0.012, h - 0.012, T / 2 + bulge, { color: vary('#ffffff', 0.14), tile: 1, jitter: 8 });
              k.box('stoneI', mid, y0 + h / 2, -(3 * T) / 4, len, h, T / 2, { color: vary('#ffffff', 0.1), tile: 1, jitter: 8 });
              s += len;
            }
            k.box('dark', (a + b) / 2, y0 + h / 2, -0.06, b - a, h - 0.02, 0.1, { color: '#3a332c' }); // mortar behind the joints
          } else {
            const mid = (a + b) / 2, len = b - a;
            k.box('timber', mid, y0 + h / 2, -T / 4 - 0.015, len, h - 0.004, T / 2 - 0.03, { color: vary('#ffffff', 0.12), tile: 1, jitter: 6 });
            k.box('timberI', mid, y0 + h / 2, -(3 * T) / 4, len, h, T / 2, { color: vary('#ffffff', 0.1), tile: 1, jitter: 6 });
            if (proud) for (const end of [a, b]) if (Math.abs(Math.abs(end) - (half + extend)) < 0.01) {
              k.box('timber', end - Math.sign(end) * 0.05, y0 + h / 2, -T / 2, 0.1, h + 0.02, T + 0.06, { color: vary('#d8c8b4', 0.1), tile: 1 }); // log end, a little proud
            }
          }
        }
      }
      // carved windows: casing, small pediment, painted sash, muntins, clear glass, stone sill with snow
      w.openings.filter((o) => o.y0 > 0).forEach((o, i) => {
        const wide = o.b - o.a, mid = (o.a + o.b) / 2, hgt = o.y1 - o.y0, cy = o.y0 + hgt / 2;
        const col = vary(FRAME[(i + w.name.length) % FRAME.length], 0.05);
        // outer casing, proud of the wall
        k.box('carved', mid, o.y1 + 0.07, 0.04, wide + 0.32, 0.14, 0.08, { tile: 1 });
        k.box('carved', o.a - 0.07, cy, 0.04, 0.14, hgt + 0.02, 0.08, { tile: 1 });
        k.box('carved', o.b + 0.07, cy, 0.04, 0.14, hgt + 0.02, 0.08, { tile: 1 });
        // pediment: carved board, dentils and a low crown
        k.box('carved', mid, o.y1 + 0.24, 0.06, wide + 0.44, 0.16, 0.1, { tile: 1 });
        for (let s = o.a - 0.16; s <= o.b + 0.16; s += 0.09) k.box('carved', s, o.y1 + 0.145, 0.09, 0.045, 0.045, 0.06, { tile: 0.3 });
        const crown = new THREE.Shape([new THREE.Vector2(-wide / 2 - 0.2, 0), new THREE.Vector2(wide / 2 + 0.2, 0), new THREE.Vector2(0, 0.16)]);
        k.geometry('carved', new THREE.ExtrudeGeometry(crown, { depth: 0.06, bevelEnabled: false }), mid, o.y1 + 0.32, 0.03, { tile: 1 });
        // painted sash with three by two panes
        const bar = (x: number, y: number, bw: number, bh: number, depth = 0.06) => k.box('paint_out', x, y, -0.12, bw, bh, depth, { color: col });
        bar(mid, o.y1 - 0.035, wide, 0.07); bar(mid, o.y0 + 0.035, wide, 0.07);
        bar(o.a + 0.035, cy, 0.07, hgt); bar(o.b - 0.035, cy, 0.07, hgt);
        for (const f of [1 / 3, 2 / 3]) bar(o.a + wide * f, cy, 0.03, hgt - 0.1, 0.04);
        bar(mid, cy + 0.06, wide - 0.1, 0.03, 0.04);
        k.box('glass', mid, cy, -0.15, wide - 0.08, hgt - 0.08, 0.01);
        // inside casing
        for (const [x, y, bw, bh] of [[mid, o.y1 + 0.05, wide + 0.2, 0.1], [mid, o.y0 - 0.05, wide + 0.2, 0.1], [o.a - 0.05, cy, 0.1, hgt], [o.b + 0.05, cy, 0.1, hgt]]) {
          k.box('walnut', x, y, -T - 0.015, bw, bh, 0.03, { tile: 1 });
        }
        // stone sill with carved brackets and soft snow
        k.box('stone', mid, o.y0 - 0.04, 0.07, wide + 0.26, 0.08, 0.2, { tile: 1 });
        for (const s of [o.a + 0.08, o.b - 0.08]) k.geometry('carved', bracket(0.12, 0.05), s, o.y0 - 0.2, 0.09, { tile: 0.4 });
        k.geometry('snow', snowPad(wide + 0.18, 0.07, 0.16, i + w.name.length), mid, o.y0 + 0.02, 0.09, { tile: 2 });
        // warm window light on the snow outside
        const g = fromWall(w, mid, 1.2);
        spills.push({ x: g.x, y: 0.07, z: g.z, size: wide * 1.6, strength: 0.32 });
      });
    });
  }

  /* ---------- west front: carved door surround, panelled leaves, garland and wreath ---------- */
  const dh = MT.entrance.height, dw = (MT.entrance.z[1] - MT.entrance.z[0]) / 2;
  k.group = 'wallW';
  k.at(-HW, 0, 0, -Math.PI / 2, () => {
    for (const sgn of [-1, 1]) {
      k.box('carved', sgn * (dw + 0.13), dh / 2, 0.045, 0.26, dh, 0.09, { tile: 0.8 });     // stepped jambs
      k.box('carved', sgn * (dw + 0.03), dh / 2, 0.1, 0.07, dh, 0.06, { tile: 0.6 });
      k.box('carved', sgn * (dw + 0.13), dh - 0.08, 0.1, 0.32, 0.12, 0.1, { tile: 0.4 });   // capitals
      k.box('carved', sgn * (dw + 0.13), 0.1, 0.1, 0.32, 0.2, 0.1, { tile: 0.4 });          // plinths
      k.geometry('carved', new THREE.CylinderGeometry(0.07, 0.07, 0.04, 16).rotateX(Math.PI / 2), sgn * (dw + 0.2), dh + 0.18, 0.15, { tile: 0.3 });
      // leaves folded back against the porch: frame, raised panels and a brass ring
      k.at(sgn * (dw + 0.04), 0, 0.42, sgn * Math.PI / 2, () => {
        k.box('carved', 0, 1.17, 0, 0.78, 2.3, 0.06, { tile: 0.7, jitter: 5 });
        for (const y of [0.62, 1.62]) for (const side of [-1, 1]) {
          k.box('carved', 0, y, side * 0.04, 0.56, 0.8, 0.03, { tile: 0.5 });
          k.box('carved', 0, y, side * 0.055, 0.44, 0.66, 0.02, { tile: 0.5, color: '#e8dccc' });
        }
        k.geometry('brass', new THREE.TorusGeometry(0.05, 0.008, 6, 16), -0.26, 1.05, sgn * 0.05);
      });
    }
    // lintel with dentils and a carved arch board above
    k.box('carved', 0, dh + 0.16, 0.07, 2 * dw + 0.7, 0.32, 0.14, { tile: 0.9 });
    for (let s = -dw - 0.3; s <= dw + 0.3; s += 0.1) k.box('carved', s, dh + 0.01, 0.13, 0.05, 0.05, 0.06, { tile: 0.3 });
    const arch = new THREE.Shape();
    arch.moveTo(-dw - 0.1, 0); arch.absarc(0, 0, dw + 0.1, Math.PI, 0, true); arch.lineTo(dw - 0.05, 0); arch.absarc(0, 0, dw - 0.05, 0, Math.PI, false); arch.closePath();
    k.geometry('carved', new THREE.ExtrudeGeometry(arch, { depth: 0.05, bevelEnabled: false, curveSegments: 20 }).scale(1, 0.32, 1), 0, dh + 0.32, 0.05, { tile: 0.6 });
    k.box('stone', 0, 0.03, 0.22, 2 * dw + 0.2, 0.06, 0.5, { tile: 1 });
    // garland round the door with a wreath at the top
    const gp = [new THREE.Vector3(-dw - 0.3, 0.3, 0.16), new THREE.Vector3(-dw - 0.3, dh + 0.1, 0.17),
      ...swag(new THREE.Vector3(-dw - 0.3, dh + 0.42, 0.2), new THREE.Vector3(dw + 0.3, dh + 0.42, 0.2), 0.12, 8),
      new THREE.Vector3(dw + 0.3, dh + 0.1, 0.17), new THREE.Vector3(dw + 0.3, 0.3, 0.16)];
    garland(gp, 0.1);
    const wy = dh + 0.47; // on the carved arch board, clear of the porch roof
    k.geometry('pine', new THREE.TorusGeometry(0.14, 0.05, 8, 20), 0, wy, 0.17, { color: '#2f4d36' });
    for (let a = 0; a < 6.28; a += 0.9) k.sphere('painted', Math.cos(a) * 0.14, wy + Math.sin(a) * 0.14, 0.22, 0.016, { color: '#9a2a22' });
    k.box('painted', -0.04, wy - 0.15, 0.22, 0.08, 0.045, 0.02, { color: '#9a2a22', rz: 0.5 });
    k.box('painted', 0.04, wy - 0.15, 0.22, 0.08, 0.045, 0.02, { color: '#9a2a22', rz: -0.5 });
  });

  /* ---------- porch: deck, turned posts, carved brackets, railings, roof with soft snow ---------- */
  const [pz0, pz1] = MT.porch.zSpan, depth = MT.porch.depth, pw = pz1 - pz0, pc = (pz0 + pz1) / 2;
  const postS = [pc - pw / 2 + 0.12, pc + pw / 2 - 0.12], postZ = depth - 0.12, postH = 2.5;
  const westWall = { cx: -HW, cz: 0, ry: -Math.PI / 2 };
  k.group = 'porch';
  k.at(-HW, 0, 0, -Math.PI / 2, () => {
    for (let z = 0.07; z < depth; z += 0.143) k.box('carved', pc, 0.035, z, pw, 0.065, 0.135, { color: vary('#d9c2a6', 0.1), tile: 1, jitter: 6 });
    k.box('dark', pc, 0.02, depth / 2, pw, 0.03, depth, { color: '#2a241e' });
    for (const s of postS) {
      k.box('stone', s, 0.12, postZ, 0.3, 0.24, 0.3, { tile: 1 });
      k.geometry('carved', turnedPost(postH, 0.08), s, 0.24, postZ, { tile: 0.6 });
      k.geometry('snow', snowPad(0.3, 0.05, 0.3, s * 10), s, 0.26, postZ, { tile: 2 });
    }
    // railings on the two short sides, open at the front for a step-free way in
    for (const s of postS) {
      for (const y of [0.88, 0.2]) k.box('timber', s, y, (postZ + 0.05) / 2, 0.07, 0.06, postZ - 0.05, { tile: 1 });
      for (let z = 0.12; z < postZ - 0.08; z += 0.13) k.box('timber', s, 0.54, z, 0.035, 0.64, 0.035, { tile: 0.5 });
      k.geometry('snow', snowPad(0.1, 0.04, postZ - 0.05, s * 3), s, 0.92, (postZ + 0.05) / 2, { tile: 2 });
    }
    // benches under the windows, each with a cushion; a folded blanket on one
    for (const sgn of [-1, 1]) {
      const s = sgn * 1.9;
      k.geometry('wood', soft(1.1, 0.06, 0.4, 0.02), s, 0.47, 0.22, { color: vary('#ffffff', 0.08), tile: 1 });
      for (const e of [-1, 1]) k.geometry('wood', bracket(0.42, 0.06), s + e * 0.48, 0.02, 0.22, { ry: Math.PI / 2, tile: 0.5 });
      k.geometry('fabric', soft(0.9, 0.06, 0.34, 0.025), s, 0.53, 0.22, { color: sgn < 0 ? PAL.madder : PAL.indigo, tile: 0.1 });
    }
    k.geometry('fabric', soft(0.36, 0.07, 0.3, 0.03), 2.2, 0.6, 0.22, { color: PAL.wool, ry: 0.2 });
    k.group = 'porchTop';
    for (const s of postS) for (const side of [-1, 1]) {
      k.geometry('carved', bracket(0.5, 0.07, side < 0), s, postH + 0.24 - 0.52, postZ, { tile: 0.5 });
    }
    k.box('carved', pc, postH + 0.3, postZ, pw + 0.3, 0.16, 0.2, { tile: 1.2 });
    k.box('carved', pc, postH + 0.17, postZ + 0.08, pw + 0.2, 0.08, 0.04, { tile: 1 });
    for (let s = pc - pw / 2; s <= pc + pw / 2; s += 0.11) k.box('carved', s, postH + 0.11, postZ + 0.1, 0.05, 0.05, 0.05, { tile: 0.3 });
    // lean-to roof: boards underneath, slate, then soft snow rolling over the edge
    const z0 = -0.15, z1 = depth + 0.38, top0 = 3.14, slope = Math.atan2(0.48, z1 - z0), L = (z1 - z0) / Math.cos(slope);
    const mid = new THREE.Vector3(0, top0 - (L / 2) * Math.sin(slope), z0 + (L / 2) * Math.cos(slope));
    const nrm = new THREE.Vector3(0, Math.cos(slope), Math.sin(slope));
    k.box('slate', pc, mid.y - nrm.y * 0.05, mid.z - nrm.z * 0.05, pw + 0.5, 0.1, L, { rx: slope, tile: 1 });
    k.box('timber', pc, mid.y - nrm.y * 0.13, mid.z - nrm.z * 0.13, pw + 0.45, 0.04, L, { rx: slope, tile: 1, color: '#d8c8b4' });
    for (let s = pc - pw / 2 + 0.2; s < pc + pw / 2; s += 0.6) k.box('timber', s, mid.y - nrm.y * 0.2, mid.z - nrm.z * 0.2, 0.08, 0.1, L, { rx: slope, tile: 1 });
    k.at(pc, top0, z0, 0, () => k.geometry('snow', snowSlope(pw + 0.5, L, slope, 31, 0.16, 0.55), 0, 0, 0, { tile: 2 }));
    // pine swags along the beam, with brass bells where they dip, and fairy lights
    const bl = postH + 0.08;
    const sw1 = swag(new THREE.Vector3(postS[0], bl, postZ + 0.14), new THREE.Vector3(pc, bl, postZ + 0.14), 0.22, 10);
    const sw2 = swag(new THREE.Vector3(pc, bl, postZ + 0.14), new THREE.Vector3(postS[1], bl, postZ + 0.14), 0.22, 10);
    garland(sw1, 0.09); garland(sw2, 0.09);
    for (const sw of [sw1, sw2]) { const low = sw[5]; bellAt(low.x, low.y - 0.18, low.z + 0.02); hangers.push({ name: 'porch bell', ...fromWall(westWall, low.x, low.z), bottom: low.y - 0.18 }); }
    for (const s of postS) bellAt(s, bl - 0.28, postZ + 0.14, 0.07);
    fairyLine(new THREE.Vector3(postS[0], postH + 0.42, postZ + 0.12), new THREE.Vector3(postS[1], postH + 0.42, postZ + 0.12), 0.0, 0.14);
    // hanging chains for the two porch lanterns (the lanterns are models)
    for (const s of [-1.2, 1.2]) k.box('iron', s, postH + 0.02, postZ, 0.01, 0.34, 0.01);
  });
  for (const s of [-1.9, 1.9]) shadow(fromWall(westWall, s, 0.25).x, fromWall(westWall, s, 0.25).z, 1.2, 0.4, 0.075);
  for (const s of [-1.2, 1.2]) halos.push({ x: -HW - depth + 0.12, y: 2.2, z: s, size: 1.5, strength: 0.75 });
  for (const s of [-1.12, 1.12]) halos.push({ x: -HW - depth + 0.22, y: 0.25, z: s, size: 0.9, strength: 0.6 });

  /* ---------- gables, bargeboards, roof, soft snow, icicles and chimney ---------- */
  k.group = 'roof';
  for (const sgn of [-1, 1]) {
    const tri = new THREE.Shape();
    tri.moveTo(-HD, 0); tri.lineTo(HD, 0); tri.lineTo(0, RIDGE_Y - WH); tri.closePath();
    const g = new THREE.ExtrudeGeometry(tri, { depth: T, bevelEnabled: false });
    g.rotateY(sgn < 0 ? Math.PI / 2 : -Math.PI / 2);
    k.geometry('timber', g, sgn * HW, WH, 0, { tile: 1 });
    // vertical board-and-batten on the gable face
    for (let s = -HD + 0.25; s < HD; s += 0.32) {
      const top = WH + (HD - Math.abs(s)) * Math.tan(PITCH) - 0.05;
      if (top - WH > 0.1) k.box('timber', sgn * (HW + 0.015), (WH + top) / 2, s, 0.03, top - WH, 0.05, { tile: 1, color: '#d8c8b4' });
    }
    // carved bargeboards following the roof edge, with fairy lights along them
    for (const side of [-1, 1]) {
      const len = (HD + 0.6) / Math.cos(PITCH);
      const mz = side * (HD + 0.6) / 2, my = RIDGE_Y - ((HD + 0.6) / 2) * Math.tan(PITCH) - 0.12;
      k.box('carved', sgn * (HW + 0.6), my, mz, 0.06, 0.24, len, { rx: side * PITCH, tile: 1 });
      fairyLine(new THREE.Vector3(sgn * (HW + 0.64), RIDGE_Y - 0.25, 0), new THREE.Vector3(sgn * (HW + 0.64), RIDGE_Y - (HD + 0.55) * Math.tan(PITCH) - 0.25, side * (HD + 0.55)), 0.0, 0.15);
    }
  }
  // a small round attic window glowing above the sign
  k.geometry('glow', new THREE.CircleGeometry(0.2, 20).rotateY(-Math.PI / 2), -HW - 0.02, 4.55, 0, { color: '#ffd9a0' });
  k.geometry('carved', new THREE.TorusGeometry(0.22, 0.04, 6, 24).rotateY(Math.PI / 2), -HW - 0.03, 4.55, 0, { tile: 0.4 });
  halos.push({ x: -HW - 0.1, y: 4.55, z: 0, size: 0.9, strength: 0.35 });
  const ls = (HD + 0.6) / Math.cos(PITCH);
  for (const sgn of [-1, 1]) {
    const dz = sgn * (HD + 0.6) / 2, rx = sgn * PITCH;
    const yMid = (RIDGE_Y + (RIDGE_Y - (HD + 0.6) * Math.tan(PITCH))) / 2;
    k.box('slate', 0, yMid - 0.06, dz, 2 * HW + 1.1, 0.12, ls, { rx, tile: 1, jitter: 4 });
    // soft snow; the north slope keeps a thicker load (less sun)
    k.at(0, RIDGE_Y, 0, sgn > 0 ? 0 : Math.PI, () => k.geometry('snow', snowSlope(2 * HW + 1.05, ls, PITCH, sgn > 0 ? 3 : 4, sgn > 0 ? 0.2 : 0.26), 0, 0, 0, { tile: 2 }));
    // a few icicles along the eave
    const eaveY = RIDGE_Y - (HD + 0.6) * Math.tan(PITCH), ez = sgn * (HD + 0.62);
    for (let x = -HW - 0.4; x < HW + 0.4; x += 0.22 + rnd() * 0.25) {
      if (rnd() < 0.45) continue;
      const h = 0.06 + rnd() * 0.18;
      k.geometry('ice', new THREE.ConeGeometry(0.012 + rnd() * 0.01, h, 5).rotateX(Math.PI), x, eaveY - 0.12 - h / 2, ez);
    }
  }
  k.geometry('snow', new THREE.CapsuleGeometry(0.19, 2 * HW + 0.4, 4, 12).rotateZ(Math.PI / 2).scale(1, 0.7, 1), 0, RIDGE_Y + 0.11, 0, { tile: 2 });
  const chimney = place(IW - 0.2, MT.hearth.z);
  k.box('stone', chimney.x + 0.25, (WH + 6.2) / 2 - 0.2, chimney.z, 0.85, 6.2 - WH + 0.4, 1.0, { tile: 1 });
  k.box('stone', chimney.x + 0.25, 6.25, chimney.z, 1.05, 0.12, 1.2, { tile: 1 });
  k.geometry('snow', snowPad(1.0, 0.1, 1.15, 5), chimney.x + 0.25, 6.33, chimney.z, { tile: 2 });
  for (const dx of [-0.15, 0.15]) k.cyl('stone', chimney.x + 0.25 + dx, 6.5, chimney.z, 0.1, 0.11, 0.3, { tile: 1 }, 10);
  const smoke = { x: chimney.x + 0.25, y: 6.75, z: chimney.z };

  /* ---------- sign on the west gable, in a carved frame ---------- */
  k.group = 'porchTop';
  k.box('walnut', -HW - 0.06, 3.75, 0, 0.08, 1.0, 2.6, { tile: 1 });
  for (const [y, h, s, l] of [[4.27, 0.08, 0, 2.76], [3.23, 0.08, 0, 2.76], [3.75, 1.1, -1.34, 0.08], [3.75, 1.1, 1.34, 0.08]] as const) {
    k.box('carved', -HW - 0.11, y, s, 0.06, h, l, { tile: 0.5 });
  }
  for (const s of [-1.1, 1.1]) k.box('iron', -HW - 0.08, 4.36, s, 0.12, 0.03, 0.03);

  /* ---------- outdoor: decorated firs by the porch, snow drifts along the walls ---------- */
  k.group = 'porch';
  for (const o of MT.outdoor.filter((x) => x.kind === 'fir')) {
    // a natural-looking fir: a slim trunk and whorls of drooping needle sprigs (crossed cards with snow on their upper side)
    k.cyl('wood', o.x, 0.16, o.z, 0.26, 0.22, 0.32, { tile: 0.5, color: '#9a6a48' });
    k.geometry('snow', snowPad(0.5, 0.06, 0.5, 9), o.x, 0.32, o.z, { tile: 2 });
    k.cyl('wood', o.x, 1.15, o.z, 0.025, 0.045, 1.7, { color: '#5a4030', tile: 0.3 });
    const whorls = 11;
    for (let w = 0; w < whorls; w++) {
      const f = w / (whorls - 1), y = 0.46 + f * 1.48 + (rnd() - 0.5) * 0.05, len = 0.62 * (1 - f) + 0.14, n = Math.round(10 - f * 5);
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + w * 1.3 + (rnd() - 0.5) * 0.6;
        for (let s = 0; s < 3; s++) { // three sprigs along the branch, each drooping a little more
          const start = s * 0.3 * len, sl = len * (0.55 - s * 0.08), droop = 0.25 + s * 0.18 + rnd() * 0.12, roll = (rnd() - 0.5) * 0.9;
          const card = new THREE.PlaneGeometry(sl, sl * 0.75).translate(sl / 2 + start, -start * Math.sin(0.25 + s * 0.1), 0)
            .rotateX(-Math.PI / 2 + roll).rotateZ(-droop).rotateY(ang);
          k.geometry('fir', card, o.x, y, o.z, { color: vary('#ffffff', 0.12) });
        }
      }
    }
    k.geometry('fir', new THREE.PlaneGeometry(0.22, 0.34).translate(0, 0.17, 0), o.x, 1.92, o.z);
    k.geometry('fir', new THREE.PlaneGeometry(0.22, 0.34).translate(0, 0.17, 0).rotateY(Math.PI / 2), o.x, 1.92, o.z);
    for (let i = 0; i < 30; i++) { // a spiral of warm lights
      const tt = i / 30, an = tt * Math.PI * 7, r = 0.5 * (1 - tt) + 0.08;
      k.sphere('fairy', o.x + Math.cos(an) * r, 0.5 + tt * 1.45, o.z + Math.sin(an) * r, 0.014);
    }
    k.sphere('glow', o.x, 2.27, o.z, 0.04, { color: '#ffe0a0' });
    halos.push({ x: o.x, y: 1.2, z: o.z, size: 1.4, strength: 0.22 });
    shadow(o.x, o.z, 0.9, 0.45, 0.02);
  }
  // the handwritten A-frame board by the path: "Chai, Games & Good Company"
  for (const o of MT.outdoor.filter((x) => x.kind === 'board')) {
    const ry = -Math.PI / 2 - 0.25; // faces west, towards visitors coming from the square, turned a little to the path
    k.at(o.x, 0, o.z, ry, () => {
      for (const side of [1, -1]) {
        k.at(0, 0, side * 0.16, side > 0 ? 0 : Math.PI, () => {
          k.box('wood', 0, 0.5, 0, 0.62, 1.0, 0.03, { rx: -0.17, color: '#a07850', tile: 0.6 });
          k.box('dark', 0, 0.56, 0.018, 0.5, 0.66, 0.006, { rx: -0.17, color: '#2a302c' });
        });
      }
      k.box('wood', 0, 1.02, 0, 0.66, 0.05, 0.06, { tile: 0.4 });
      k.geometry('snow', snowPad(0.62, 0.04, 0.12, 51), 0, 1.06, 0, { tile: 2 });
    });
    const fx = Math.sin(ry), fz = Math.cos(ry);
    planes.push({ tex: 'chalkboard', x: o.x + fx * 0.182, y: 0.56, z: o.z + fz * 0.182, w: 0.46, h: 0.6, rot: [-0.17, ry, 0, 'YXZ'] });
    shadow(o.x, o.z, 0.9, 0.4, 0.02);
    spills.push({ x: o.x + fx * 0.6, y: 0.07, z: o.z + fz * 0.6, size: 1.3, strength: 0.18 });
  }
  // pine branches in the milk can by the door
  {
    const mc = { x: -HW - 0.25, z: -1.2 };
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, lean = 0.25 + rnd() * 0.2;
      const card = new THREE.PlaneGeometry(0.4, 0.16).translate(0.2, 0, 0).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2 - lean).rotateY(a);
      k.geometry('fir', card, mc.x, 0.5, mc.z);
    }
  }
  // a soft, uneven blanket of snow round the café, banked against the walls; it sinks below the ground at its edges, under the building and on the path
  {
    const gw = 2 * HW + 7, gd = 2 * HD + 6, ox = -1.2, n = noise2(77); // shifted west, towards the porch and the path
    const g = new THREE.PlaneGeometry(gw, gd, 72, 52).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const bx = p.getX(i) + ox, bz = p.getZ(i); // in the building's frame
      const edge = Math.min(gw / 2 - Math.abs(p.getX(i)), gd / 2 - Math.abs(bz));
      const underBuilding = Math.abs(bx) < HW + 0.05 && Math.abs(bz) < HD + 0.05;
      const underPorch = bx < -HW + 0.05 && bx > -HW - depth - 0.1 && Math.abs(bz) < pw / 2 + 0.1;
      const onPath = bx < -HW - depth + 0.2 && Math.abs(bz) < 1.25;
      let y = 0.03 + 0.06 * n(bx * 0.7, bz * 0.7) + 0.02 * n(bx * 3, bz * 3);
      // drifts banked against the walls (not in front of the porch)
      const wallGap = Math.max(Math.abs(bx) - HW, Math.abs(bz) - HD);
      const byPorch = bx < 0 && Math.abs(bz) < pw / 2 + 0.3;
      if (wallGap > 0 && wallGap < 0.9 && !byPorch) y += 0.2 * (1 - wallGap / 0.9) ** 2 * (0.7 + 0.6 * n(bx * 1.3 + 4, bz * 1.3));
      y *= Math.min(1, Math.max(0, edge / 1.6));
      if (underBuilding || underPorch) y = -0.06;
      else if (onPath) y = Math.min(y, 0.0);
      p.setY(i, y - (edge < 0.4 ? 0.05 : 0));
    }
    g.computeVertexNormals();
    k.geometry('snow', g, ox, 0, 0, { tile: 2, color: '#f6f8fc' });
  }

  /* ---------- interior shell: plank floor and ceiling, beams ---------- */
  k.group = 'static';
  k.box('dark', 0, 0.015, 0, IW, 0.03, ID, { color: '#1e1812' });
  for (let z = -ID / 2; z < ID / 2 - 0.01;) { // boards of uneven width and length, joints staggered
    const bw = Math.min(ID / 2 - z, 0.15 + rnd() * 0.07);
    let x = -IW / 2;
    while (x < IW / 2 - 0.01) {
      const len = Math.min(IW / 2 - x, 1.6 + rnd() * 2.2);
      k.box('floor', x + len / 2, 0.04, z + bw / 2, len - 0.006, 0.02, bw - 0.006, { color: vary('#ffffff', 0.12), tile: 1, jitter: 6 });
      x += len;
    }
    z += bw;
  }
  k.group = 'ceil';
  for (let x = -IW / 2; x < IW / 2 - 0.01;) {
    const bw = Math.min(IW / 2 - x, 0.16 + rnd() * 0.06);
    k.box('ceiling', x + bw / 2, WH + 0.03, 0, bw - 0.005, 0.05, ID, { color: vary('#ffffff', 0.1), tile: 1, jitter: 6 });
    x += bw;
  }
  for (const bx of [1.2, 3.1, 5.0, 6.9]) k.box('timberI', place(bx, 0).x, WH - 0.12, 0, 0.22, 0.24, ID, { tile: 1, jitter: 5 });
  k.box('timberI', 0, WH - 0.1, 0, IW, 0.18, 0.2, { tile: 1 });
  // a short string of faded prayer flags under a beam, over the open floor
  hangers.push({ name: 'prayer flags', ...place(1.5, 2.6), bottom: WH - 0.36 - 0.12 - 0.1 });
  for (let i = 0; i < 11; i++) {
    const t = i / 10, p = place(0.3 + t * 2.4, 2.6);
    k.box('paper', p.x, WH - 0.36 - 0.12 * 4 * t * (1 - t), p.z, 0.16, 0.2, 0.004, { color: ['#4a6a9a', '#e8e2d2', '#a84a3a', '#4f7a52', '#d8b04a'][i % 5], rz: (rnd() - 0.5) * 0.15 });
  }

  /* ---------- fireplace: dressed stone surround, carved mantel, firewood ---------- */
  k.group = 'static';
  const hz = MT.hearth.z;
  const fc = place(IW - 0.275, hz);
  k.at(fc.x, 0, fc.z, 0, () => {
    k.geometry('stoneI', soft(0.85, 0.09, 2.3, 0.02), -0.18, FLOOR + 0.045, 0, { tile: 1 });
    for (const sgn of [-1, 1]) { // jambs of dressed stones
      let y = FLOOR + 0.09;
      while (y < 1.08) {
        const h = Math.min(1.1 - y, 0.2 + rnd() * 0.12);
        k.geometry('stoneI', soft(0.56 + rnd() * 0.04, h - 0.01, 0.44 + rnd() * 0.06, 0.025), -0.02, y + h / 2, sgn * 0.66, { color: vary('#ffffff', 0.12), tile: 1 });
        y += h;
      }
    }
    k.geometry('stoneI', soft(0.6, 0.22, 1.86, 0.03), -0.02, 1.2, 0, { tile: 1 });
    // carved walnut mantel on two corbels, a carved fascia and a winter garland
    k.geometry('walnut', soft(0.42, 0.07, 2.1, 0.015), -0.28, 1.36, 0, { tile: 1 });
    k.box('walnut', -0.22, 1.29, 0, 0.05, 0.08, 1.9, { tile: 0.8 });
    for (const sgn of [-1, 1]) k.geometry('walnut', bracket(0.22, 0.08, true), -0.07, 1.1, sgn * 0.85, { ry: Math.PI / 2, tile: 0.4 });
    k.geometry('stoneI', soft(0.44, WH - 1.4, 1.45, 0.03), 0.06, (1.4 + WH) / 2, 0, { tile: 1 });
    for (let i = 0; i < 6; i++) k.geometry('stoneI', soft(0.1, 0.16, 0.3, 0.02), -0.17, 1.55 + rnd() * 1.1, (rnd() - 0.5) * 1.1, { color: vary('#ffffff', 0.12), tile: 1 });
    garland(swag(new THREE.Vector3(-0.42, 1.43, -1.0), new THREE.Vector3(-0.42, 1.43, 1.0), 0.0, 10), 0.08);
    for (const z of [-0.7, 0.75]) { k.cyl('brass', -0.3, 1.45, z, 0.03, 0.04, 0.06); k.cyl('paper', -0.3, 1.54, z, 0.018, 0.018, 0.12, { color: '#f3ead8' }); k.sphere('glow', -0.3, 1.62, z, 0.012); }
    // firebox, ash bed, andirons, logs and flames (space kept for animated flames later)
    k.box('dark', 0.1, 0.62, 0, 0.32, 1.0, 0.86);
    k.box('painted', 0.0, FLOOR + 0.1, 0, 0.3, 0.02, 0.7, { color: '#5a5550' });
    for (const z of [-0.25, 0.25]) k.box('iron', -0.06, FLOOR + 0.15, z, 0.28, 0.04, 0.03);
    for (const [y, z, r] of [[0.2, -0.1, 0.4], [0.2, 0.12, -0.35], [0.29, 0, 0.1]] as const) {
      k.geometry('painted', new THREE.CylinderGeometry(0.055, 0.065, 0.55, 8).rotateZ(Math.PI / 2).rotateY(Math.PI / 2 + r), 0.02, FLOOR + y, z, { color: '#3a2a1c' });
    }
    for (const [x, z, h, r] of [[0.0, 0, 0.42, 0.12], [0.02, 0.13, 0.3, 0.08], [0.02, -0.14, 0.28, 0.08], [-0.02, 0.04, 0.2, 0.06]] as const) {
      k.geometry('fire', new THREE.ConeGeometry(r, h, 8), x, FLOOR + 0.3 + h / 2, z, { color: h > 0.35 ? '#ffd27a' : '#ffb25a' });
    }
    k.sphere('fire', 0, FLOOR + 0.22, 0, 0.12, { color: '#ff7a2a' });
  });
  halos.push({ x: fc.x - 0.15, y: 0.6, z: fc.z, size: 1.6, strength: 0.4 });
  { // a stack of folded woollen blankets on the hearth stone
    const st = place(IW - 0.75, hz + 1.0);
    [PAL.wool, PAL.madder, PAL.forest].forEach((col, f) => k.geometry('fabric', soft(0.42, 0.045, 0.32, 0.016), st.x, FLOOR + 0.115 + f * 0.045, st.z, { color: col, ry: 0.08 * (f - 1) }));
  }
  // firewood stacked by the hearth, end grain facing the room
  const fw = MT.fixed.find((f) => f.id === 'firewood_stack')!, fp = place(fw.x, fw.z);
  for (let row = 0; row < 5; row++) for (let i = 0; i < 4; i++) {
    const z = fp.z - fw.d / 2 + 0.08 + i * 0.15 + (row % 2) * 0.05, y = FLOOR + 0.07 + row * 0.13;
    if (z > fp.z + fw.d / 2 - 0.06) continue;
    k.geometry('wood', new THREE.CylinderGeometry(0.065, 0.068, fw.w - 0.02, 7).rotateZ(Math.PI / 2), fp.x, y, z, { color: vary('#7a5a3e', 0.15), tile: 0.4 });
    k.geometry('painted', new THREE.CircleGeometry(0.06, 7).rotateY(-Math.PI / 2), fp.x - fw.w / 2 + 0.005, y, z, { color: vary('#c9a272', 0.1) });
  }
  // a few logs in the wicker basket (the basket is a model)
  const lb = MT.fixed.find((f) => f.id === 'log_basket')!, lp = place(lb.x, lb.z);
  for (const [dz, y, r] of [[-0.08, 0.16, 0.2], [0.07, 0.16, -0.15], [0, 0.25, 0.05]] as const) {
    k.geometry('wood', new THREE.CylinderGeometry(0.05, 0.055, 0.5, 7).rotateZ(Math.PI / 2).rotateY(r), lp.x, FLOOR + y, lp.z + dz, { color: vary('#6e5038', 0.15), tile: 0.4 });
  }

  /* ---------- furniture without a model ---------- */
  const A = MT.tables.find((t) => t.id === 'A')!, B = MT.tables.find((t) => t.id === 'B')!;
  const D = MT.tables.find((t) => t.id === 'D')!, E = MT.tables.find((t) => t.id === 'E')!, C = MT.tables.find((t) => t.id === 'C')!;
  const a = place(A.x, A.z), b = place(B.x, B.z), c = place(C.x, C.z), d = place(D.x, D.z), e = place(E.x, E.z);
  const turnedLeg = (x: number, z: number, h: number, mat = 'walnut') => k.geometry(mat, turnedPost(h, 0.025), x, FLOOR, z, { tile: 0.4 });
  const mug = (x: number, y: number, z: number, colour: string, ry = 0) => {
    k.geometry('ceramic', cup(0.085, 0.038), x, y, z, { color: colour });
    k.geometry('ceramic', new THREE.TorusGeometry(0.024, 0.006, 6, 12, Math.PI).rotateZ(-Math.PI / 2).rotateY(ry), x + Math.cos(ry) * 0.045, y + 0.045, z - Math.sin(ry) * 0.045, { color: colour });
  };

  // a carved wooden plaque standing on a table, its name engraved on both faces (one looks towards (fx, fz)), so the
  // game can be named from anywhere round the table (third review: larger, 0.48 m, and two-sided)
  const plaque = (x: number, y: number, z: number, name: string, fx: number, fz: number, s = 1) => {
    const ry = Math.atan2(fx - x, fz - z);
    k.at(x, y, z, ry, () => {
      k.geometry('walnut', soft(0.52 * s, 0.02, 0.11, 0.006), 0, 0.01, 0, { tile: 0.3 });
      k.geometry('walnut', soft(0.48 * s, 0.14 * s, 0.03, 0.008), 0, 0.02 + 0.07 * s, 0, { tile: 0.3 });
    });
    for (const side of [1, -1]) {
      planes.push({ tex: `plaque:${name}`, x: x + side * Math.sin(ry) * 0.0155, y: y + 0.02 + 0.07 * s, z: z + side * Math.cos(ry) * 0.0155, w: 0.45 * s, h: 0.116 * s, rot: [0, side === 1 ? ry : ry + Math.PI, 0] });
    }
  };
  const door = place(0, (MT.entrance.z[0] + MT.entrance.z[1]) / 2);

  // A: Strangers to Stories: cream embroidered runner, illustrated deck, cards turned up, carved plaque, mugs
  {
    const y = TOPS.A;
    k.box('embroidered', a.x, y + 0.002, a.z, 0.32, 0.004, 1.22, { ry: 0.35 });
    k.box('paper', a.x - 0.05, y + 0.017, a.z - 0.05, 0.075, 0.026, 0.105, { ry: 0.3, color: '#efe5cf' });
    planes.push({ tex: 'stories-back', x: a.x - 0.05, y: y + 0.0305, z: a.z - 0.05, w: 0.075, h: 0.105, rot: [-Math.PI / 2, 0, 0.3] });
    const questions = ['What is a small memory that still makes you smile?', 'What makes a place feel like home to you?', 'Which fictional world would you spend a weekend in?'];
    questions.forEach((q, i) => planes.push({ tex: `stories:${q}`, x: a.x + 0.12 + i * 0.07, y: y + 0.008 + i * 0.001, z: a.z + 0.05 - i * 0.015, w: 0.075, h: 0.105, rot: [-Math.PI / 2, 0, -0.25 + i * 0.22] }));
    plaque(a.x - 0.46, y, a.z + 0.12, 'Strangers to Stories', door.x, door.z);
    MT.seats.filter((s) => s.area === 'A').forEach((s, i) => {
      const p = place(s.x, s.z);
      if (i % 2 === 0) mug(a.x + (p.x - a.x) * 0.62, y, a.z + (p.z - a.z) * 0.62, ['#f1ede4', '#2f5f7a', '#9a5a3a'][i / 2], i);
    });
    rugs.push({ x: a.x, z: a.z, w: 2.6, d: 2.9, ry: 0.06, style: 'lotus' });
    shadow(a.x, a.z, 2.0, 0.5);
  }
  // B: Postcards from Somewhere: unrolled map, journals, a distinctive postcard deck in its wooden box, globe, plaque; floor cushions
  let globe = { x: 0, y: 0, z: 0, r: 0.1 };
  {
    const y = TOPS.B;
    planes.push({ tex: 'map', x: b.x - 0.06, y: y + 0.004, z: b.z + 0.02, w: 0.56, h: 0.38, rot: [-Math.PI / 2, 0, 0.06] });
    k.cyl('paper', b.x - 0.06, y + 0.02, b.z - 0.2, 0.02, 0.02, 0.5, { rz: Math.PI / 2, ry: 0.06, color: '#e3d3ad' });
    for (const [i, col] of [[0, '#5a3524'], [1, '#2f4a3a'], [2, '#6a3a2a']] as const) {
      k.geometry('leather', soft(0.15, 0.03, 0.21, 0.006), b.x - 0.36, y + 0.016 + i * 0.031, b.z - 0.18, { color: col, ry: 0.25 - i * 0.15 });
    }
    k.box('painted', b.x - 0.36, y + 0.06, b.z - 0.18, 0.152, 0.008, 0.02, { color: '#2a1c14', ry: 0.25 });
    // the deck: a small wooden box with a hinged lid and a stamp label, the backs on top, four illustrated fronts fanned out
    const dx = b.x + 0.3, dz = b.z + 0.18;
    k.box('walnut', dx, y + 0.03, dz, 0.17, 0.06, 0.12, { tile: 0.3, ry: -0.3 });
    k.box('walnut', dx - 0.06, y + 0.09, dz - 0.04, 0.17, 0.1, 0.012, { tile: 0.3, ry: -0.3, rx: -0.4 });
    k.box('paper', dx, y + 0.064, dz, 0.15, 0.01, 0.105, { color: '#e6e0cc', ry: -0.3 });
    planes.push({ tex: 'postcard-back', x: dx, y: y + 0.0695, z: dz, w: 0.105, h: 0.15, rot: [-Math.PI / 2, 0, -0.3 + Math.PI / 2] });
    (['mountains', 'sea', 'desert', 'city'] as const).forEach((sc, i) => planes.push({ tex: `postcard-front:${sc}`, x: b.x + 0.12 + i * 0.045, y: y + 0.006 + i * 0.001, z: b.z - 0.14 + i * 0.02, w: 0.148, h: 0.105, rot: [-Math.PI / 2, 0, 0.5 - i * 0.28] }));
    const prompts = ['Teach us a beautiful word from your language.', 'What sound or smell reminds you of home?'];
    prompts.forEach((q, i) => planes.push({ tex: `postcard:${q}`, x: b.x + 0.36 - i * 0.07, y: y + 0.004 + i * 0.001, z: b.z - 0.27, w: 0.075, h: 0.105, rot: [-Math.PI / 2, 0, -0.2 + i * 0.3] }));
    // globe on a brass stand
    const gx = b.x - 0.38, gz = b.z + 0.2;
    k.cyl('walnut', gx, y + 0.012, gz, 0.06, 0.07, 0.024, { tile: 0.2 });
    k.cyl('brass', gx, y + 0.08, gz, 0.008, 0.008, 0.12);
    k.geometry('brass', new THREE.TorusGeometry(0.105, 0.005, 6, 32, Math.PI * 1.2).rotateZ(-0.5), gx, y + 0.19, gz);
    globe = { x: gx, y: y + 0.19, z: gz, r: 0.095 };
    plaque(b.x - 0.1, y, b.z - 0.33, 'Postcards from Somewhere', door.x, door.z, 0.72);
    // travel cushions on the floor (the seats), each with a cream embroidered cushion on top
    MT.seats.filter((s) => s.area === 'B').forEach((s, i) => {
      const p = place(s.x, s.z), col = [PAL.indigo, PAL.madder, PAL.saffron, PAL.sage][i];
      k.geometry('fabric', soft(0.52, 0.16, 0.52, 0.07), p.x, FLOOR + 0.08, p.z, { color: col, ry: s.facing + (rnd() - 0.5) * 0.2 });
      k.geometry('embroidered', soft(0.42, 0.05, 0.42, 0.02), p.x, FLOOR + 0.18, p.z, { ry: s.facing + 0.78 });
      shadow(p.x, p.z, 0.75, 0.4);
    });
    rugs.push({ x: b.x, z: b.z, w: 2.1, d: 2.1, ry: -0.04, style: 'dhurrie' });
    shadow(b.x, b.z, 1.4, 0.5);
  }
  // the large vintage world map, framed on the south wall above the booth
  {
    const bq = MT.fixed.find((f) => f.id === 'booth_banquette')!, m = place(bq.x, ID);
    k.box('walnut', m.x, 1.86, m.z - 0.025, 1.56, 0.84, 0.04, { tile: 1 });
    planes.push({ tex: 'map', x: m.x, y: 1.86, z: m.z - 0.047, w: 1.44, h: 0.72, rot: [0, Math.PI, 0] });
    k.cyl('brass', m.x, 2.33, m.z - 0.08, 0.015, 0.015, 0.5, { rz: Math.PI / 2 }); // picture light bar
    k.box('glow', m.x, 2.31, m.z - 0.09, 0.46, 0.012, 0.02);
  }
  // C: chess window: board and a handful of turned pieces (the table and lamp are models)
  {
    const y = TOPS.C;
    k.box('walnut', c.x, y + 0.012, c.z, 0.44, 0.024, 0.44, { tile: 0.4 });
    planes.push({ tex: 'chess', x: c.x, y: y + 0.0245, z: c.z, w: 0.42, h: 0.42, rot: [-Math.PI / 2, 0, 0] });
    const piece = (x: number, z: number, h: number, col: string) => {
      k.geometry('painted', new THREE.LatheGeometry([[0, 0], [0.014, 0], [0.014, 0.006], [0.008, 0.012], [0.006, h * 0.7], [0.01, h * 0.8], [0.008, h], [0, h]].map(([px, py]) => new THREE.Vector2(px, py)), 10), x, y + 0.025, z, { color: col });
    };
    [[-0.13, -0.15, 0.05], [-0.03, -0.15, 0.05], [0.09, -0.1, 0.07], [0.02, -0.19, 0.08]].forEach(([dx, dz, h]) => piece(c.x + dx, c.z + dz, h, '#e8dcc0'));
    [[0.1, 0.15, 0.05], [-0.06, 0.1, 0.05], [-0.12, 0.18, 0.07], [0.03, 0.19, 0.08]].forEach(([dx, dz, h]) => piece(c.x + dx, c.z + dz, h, '#3a2618'));
    shadow(c.x, c.z, 1.2, 0.45);
  }
  // D: card and Ludo booth: upholstered banquette, rounded table on turned legs, Ludo board
  {
    const bq = MT.fixed.find((f) => f.id === 'booth_banquette')!, bp = place(bq.x, bq.z);
    k.box('walnut', bp.x, 0.22, bp.z, bq.w, 0.4, bq.d, { tile: 1 });
    k.geometry('fabric', soft(bq.w - 0.04, 0.12, bq.d - 0.04, 0.05), bp.x, 0.47, bp.z, { color: PAL.madder });
    k.geometry('fabric', soft(bq.w - 0.04, 0.5, 0.14, 0.06), bp.x, 0.82, bp.z + bq.d / 2 - 0.08, { color: PAL.madder, rx: -0.1 });
    k.box('walnut', bp.x, 0.6, bp.z + bq.d / 2 - 0.01, bq.w + 0.1, 1.2, 0.03, { tile: 1 });
    k.geometry('embroidered', soft(0.36, 0.34, 0.1, 0.05), bp.x - 0.5, 0.72, bp.z + 0.06, { rx: -0.3, ry: 0.3 });
    k.geometry('fabric', soft(0.34, 0.32, 0.1, 0.05), bp.x + 0.5, 0.72, bp.z + 0.06, { color: PAL.indigo, rx: -0.3, ry: -0.25 });
    k.geometry('walnut', soft(D.w, 0.045, D.d, 0.02), d.x, FLOOR + 0.72, d.z, { tile: 1 });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) turnedLeg(d.x + dx * (D.w / 2 - 0.07), d.z + dz * (D.d / 2 - 0.07), 0.7);
    k.box('walnut', d.x - 0.12, FLOOR + 0.752, d.z, 0.48, 0.016, 0.48, { tile: 0.4 });
    planes.push({ tex: 'ludo', x: d.x - 0.12, y: FLOOR + 0.761, z: d.z, w: 0.46, h: 0.46, rot: [-Math.PI / 2, 0, 0] });
    [[0.2, -0.16], [0.27, -0.05]].forEach(([dx, dz]) => k.geometry('painted', soft(0.04, 0.04, 0.04, 0.006), d.x + dx, FLOOR + 0.762, d.z + dz, { color: '#f3ead2', ry: 0.5 }));
    [['#9c3a2e', -0.28, -0.18], ['#3f6b45', 0.04, -0.18], ['#2f4f7a', -0.28, 0.16], ['#c08f2a', 0.04, 0.16]].forEach(([col, dx, dz]) => k.cyl('painted', d.x + (dx as number), FLOOR + 0.775, d.z + (dz as number), 0.012, 0.016, 0.03, { color: col as string }));
    mug(d.x + 0.35, FLOOR + 0.745, d.z - 0.15, '#f1ede4', 1);
    MT.seats.filter((s) => s.area === 'D' && s.kind === 'bench').forEach((s) => shadow(place(s.x, s.z).x, place(s.x, s.z).z, 0.8, 0.35));
    rugs.push({ x: d.x, z: d.z - 0.25, w: 1.9, d: 1.5, ry: 0, style: 'lattice' });
    shadow(d.x, d.z, 1.3, 0.5);
  }
  // E: little game table with tic-tac-toe and turned wooden pieces
  {
    k.geometry('wood', soft(E.w, 0.04, E.d, 0.015), e.x, FLOOR + 0.5, e.z, { tile: 0.5 });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) turnedLeg(e.x + dx * (E.w / 2 - 0.05), e.z + dz * (E.d / 2 - 0.05), 0.48, 'wood');
    planes.push({ tex: 'tictactoe', x: e.x, y: FLOOR + 0.521, z: e.z, w: 0.38, h: 0.38, rot: [-Math.PI / 2, 0, 0] });
    [[-0.12, -0.12, '#3d5a46'], [0.12, 0.12, '#8a3a32'], [0, -0.12, '#8a3a32'], [-0.12, 0.12, '#3d5a46'], [0, 0, '#3d5a46']].forEach(([dx, dz, col]) =>
      k.geometry('painted', new THREE.LatheGeometry([[0, 0], [0.024, 0], [0.024, 0.01], [0.012, 0.025], [0.016, 0.04], [0, 0.045]].map(([px, py]) => new THREE.Vector2(px, py)), 10), e.x + (dx as number), FLOOR + 0.522, e.z + (dz as number), { color: col as string }));
    shadow(e.x, e.z, 1.0, 0.45);
  }
  // F: fireside: blankets over two armchairs, cushions on the middle two, the hearth rug
  MT.seats.filter((s) => s.area === 'F').forEach((s, i) => {
    const p = place(s.x, s.z);
    k.at(p.x, FLOOR, p.z, s.facing, () => { // an embroidered cream cushion against the back of each armchair
      k.geometry('embroidered', soft(0.38, 0.34, 0.12, 0.06), 0.02 * (i % 2 ? 1 : -1), 0.66, -0.17, { rx: -0.22, ry: (i - 1.5) * 0.08 });
    });
    shadow(p.x, p.z, 1.0, 0.5);
  });
  const tt = place(MT.tables.find((x) => x.id === 'F')!.x, MT.tables.find((x) => x.id === 'F')!.z);
  shadow(tt.x, tt.z, 0.8, 0.45);
  planes.push({ tex: 'sheepskin', x: tt.x + 0.42, y: FLOOR + 0.012, z: tt.z, w: 0.75, h: 1.0, rot: [-Math.PI / 2, 0, 0.15] });
  rugs.push({ ...place(MT.hearth.x - 1.0, hz), w: 2.0, d: 3.0, ry: 0, style: 'khaden' });
  rugs.push({ ...place(1.25, 3.1), w: 1.0, d: 2.0, ry: Math.PI / 2, style: 'kullu' }); // runner inside the door

  // chai counter: panelled front, walnut top, copper kettles, a stone khal-batta with ginger, spice jars
  {
    const f = MT.fixed.find((m) => m.id === 'chai_counter')!, p = place(f.x, f.z), top = FLOOR + 0.9;
    k.box('wood', p.x, FLOOR + 0.43, p.z, f.w, 0.86, f.d, { tile: 1 });
    for (let i = 0; i < 4; i++) k.geometry('walnut', soft(f.w / 4 - 0.08, 0.6, 0.03, 0.01), p.x - f.w / 2 + (i + 0.5) * (f.w / 4), FLOOR + 0.43, p.z + f.d / 2 + 0.01, { tile: 0.5 });
    k.geometry('walnut', soft(f.w + 0.1, 0.05, f.d + 0.1, 0.015), p.x, top - 0.025, p.z + 0.02, { tile: 1 });
    for (const [dx, col] of [[0.1, '#b8643c'], [-0.62, '#9a5236']] as const) {
      k.geometry('copper', kettleBody(0.2, 0.1), p.x + dx, top, p.z - 0.1, { color: col });
      k.geometry('copper', new THREE.CylinderGeometry(0.012, 0.02, 0.15, 8).rotateZ(-0.9), p.x + dx + 0.13, top + 0.1, p.z - 0.1, { color: col });
      k.geometry('iron', new THREE.TorusGeometry(0.075, 0.008, 6, 16, Math.PI).rotateY(Math.PI / 2), p.x + dx, top + 0.2, p.z - 0.1);
    }
    k.geometry('stoneI', mortar(0.1, 0.08), p.x + 0.4, top, p.z + 0.12, { tile: 0.3, color: '#bfb6aa' });
    k.cyl('wood', p.x + 0.5, top + 0.08, p.z + 0.12, 0.012, 0.016, 0.18, { rz: 0.5, tile: 0.2 });
    for (let i = 0; i < 4; i++) k.sphere('painted', p.x + 0.25 + i * 0.03, top + 0.012, p.z + 0.2 + (i % 2) * 0.02, 0.012, { color: '#d9c08a' });
    for (const [dx, col] of [[0.62, '#c08f2a'], [0.7, '#7a3a2a'], [0.78, '#3d5a46']] as const) {
      k.cyl('glass', p.x + dx, top + 0.07, p.z - 0.15, 0.03, 0.03, 0.14);
      k.cyl('painted', p.x + dx, top + 0.05, p.z - 0.15, 0.026, 0.026, 0.09, { color: col });
      k.cyl('wood', p.x + dx, top + 0.15, p.z - 0.15, 0.032, 0.032, 0.02, { tile: 0.1 });
    }
    shadow(p.x, p.z, 1.6, 0.45);
    // dresser behind: panelled cupboard, open shelves of mugs and plates
    const s = MT.fixed.find((m) => m.id === 'kettle_shelf')!, sp = place(s.x, s.z);
    k.box('walnut', sp.x, FLOOR + 0.43, sp.z, s.w, 0.86, s.d, { tile: 1 });
    for (let i = 0; i < 3; i++) k.geometry('walnut', soft(s.w / 3 - 0.07, 0.62, 0.025, 0.01), sp.x - s.w / 2 + (i + 0.5) * (s.w / 3), FLOOR + 0.43, sp.z + s.d / 2 + 0.01, { tile: 0.5 });
    const mugColours = ['#f1ede4', '#2f5f7a', '#c08f2a', '#9a5a3a', '#e8dcc2', '#4f6b5a'];
    [1.3, 1.65, 2.0].forEach((y, row) => {
      k.box('wood', sp.x, y, sp.z - 0.02, s.w, 0.03, s.d - 0.04, { tile: 1 });
      for (let i = 0; i < 6; i++) mug(sp.x - s.w / 2 + 0.16 + i * 0.27, y + 0.015, sp.z - 0.02, mugColours[(i + row * 2) % 6], 1.5);
    });
    for (const sgn of [-1, 1]) k.box('wood', sp.x + sgn * (s.w / 2 - 0.02), 1.45, sp.z - 0.02, 0.04, 1.1, s.d - 0.04, { tile: 1 });
    for (let i = 0; i < 4; i++) k.geometry('ceramic', new THREE.CylinderGeometry(0.1, 0.1, 0.012, 20).rotateX(Math.PI / 2 - 0.25), sp.x - 0.5 + i * 0.3, FLOOR + 0.98, sp.z - 0.05, { color: ['#e8dcc2', '#2f5f7a'][i % 2] });
  }
  // shelves of board games, cards and wooden toys on the east wall
  {
    const f = MT.fixed.find((m) => m.id === 'game_shelves')!, p = place(f.x, f.z);
    const rr = seeded(99);
    for (const sgn of [-1, 1]) k.box('walnut', p.x, 0.95, p.z + sgn * (f.d / 2 - 0.02), f.w, 1.9, 0.04, { tile: 1 });
    k.box('walnut', p.x + f.w / 2 - 0.02, 0.95, p.z, 0.04, 1.9, f.d, { tile: 1 });
    const colours = [PAL.madder, PAL.forest, PAL.saffron, PAL.indigo, PAL.rust, PAL.wool, '#4a6a8a'];
    for (let level = 0; level < 5; level++) {
      const y = FLOOR + level * 0.45;
      k.box('wood', p.x, y, p.z, f.w, 0.03, f.d, { tile: 1 });
      let z = p.z - f.d / 2 + 0.06;
      while (z < p.z + f.d / 2 - 0.12) {
        const kind = rr();
        if (level >= 1 && level <= 3 && kind < 0.15) {
          k.geometry('painted', new THREE.LatheGeometry([[0, 0], [0.04, 0.05], [0.045, 0.07], [0.01, 0.1], [0.006, 0.13], [0, 0.13]].map(([px, py]) => new THREE.Vector2(px, py)), 10), p.x - 0.02, y + 0.015, z + 0.05, { color: colours[Math.floor(rr() * 7)] });
          z += 0.11;
        } else if (kind < 0.3) { // a stack of boxed games lying flat
          for (let i = 0; i < 3; i++) k.geometry('painted', soft(0.26, 0.045, 0.2, 0.006), p.x - 0.02, y + 0.04 + i * 0.047, z + 0.1, { color: colours[Math.floor(rr() * 7)], ry: (rr() - 0.5) * 0.15 });
          z += 0.22;
        } else {
          const w = 0.05 + rr() * 0.05, h = 0.26 + rr() * 0.12;
          k.geometry('painted', soft(0.26, h, w, 0.006), p.x - 0.02, y + 0.015 + h / 2, z + w / 2, { color: colours[Math.floor(rr() * 7)] });
          z += w + 0.012;
        }
      }
    }
    // wreath on the north wall
    const wp = place(2.8, 0);
    k.geometry('pine', new THREE.TorusGeometry(0.2, 0.06, 8, 20), wp.x, 1.75, wp.z + 0.08, { color: '#2f4d36' });
    for (let an = 0; an < 6.28; an += 0.8) k.sphere('painted', wp.x + Math.cos(an) * 0.2, 1.75 + Math.sin(an) * 0.2, wp.z + 0.14, 0.018, { color: '#9a2a22' });
  }

  // candle jars and a pine sprig on the inside sills of the north windows
  for (const w of MT.windows.filter((x) => x.wall === 'north')) {
    const [s0, s1] = w.span, sill = place((s0 + s1) / 2, 0);
    k.box('walnut', sill.x, SILL - 0.01, sill.z + 0.08, s1 - s0 + 0.1, 0.03, 0.16, { tile: 0.5 });
    [-0.45, 0, 0.42].forEach((dx, i) => {
      const x = sill.x + dx * (s1 - s0) / 1.6;
      k.cyl('glass', x, SILL + 0.06, sill.z + 0.08, 0.035, 0.035, 0.1 + i * 0.02);
      k.cyl('paper', x, SILL + 0.04, sill.z + 0.08, 0.025, 0.025, 0.05, { color: '#f3ead8' });
      k.sphere('glow', x, SILL + 0.075, sill.z + 0.08, 0.008);
    });
    garland([new THREE.Vector3(sill.x + 0.2, SILL + 0.03, sill.z + 0.12), new THREE.Vector3(sill.x + 0.45, SILL + 0.03, sill.z + 0.1)], 0.05, false);
  }

  /* ---------- lamps: fabric drums over the booth and the little table, a copper dome over the counter ---------- */
  k.group = 'ceil';
  const pendant = (X: number, Z: number, drop: number, kind: 'drum' | 'dome', col: string) => {
    const p = place(X, Z), y = WH - drop;
    hangers.push({ name: `${kind} lamp`, x: p.x, z: p.z, bottom: y - (kind === 'drum' ? 0.26 : 0.22) });
    k.cyl('iron', p.x, WH - drop / 2, p.z, 0.006, 0.006, drop);
    k.cyl('brass', p.x, WH - 0.02, p.z, 0.05, 0.05, 0.04);
    if (kind === 'drum') {
      k.geometry('fabric', shade(0.26, 0.24, 0.2), p.x, y - 0.26, p.z, { color: col });
      k.geometry('glow', shade(0.24, 0.235, 0.195), p.x, y - 0.25, p.z, { color: '#ffd9a0' });
    } else {
      k.geometry('copper', shade(0.22, 0.2, 0.04, true), p.x, y - 0.22, p.z, { color: col });
    }
    k.sphere('glow', p.x, y - 0.2, p.z, 0.04);
  };
  pendant(D.x, D.z, 0.85, 'drum', '#d9c8a0');
  pendant(E.x, E.z, 0.95, 'drum', '#c9b48a');
  pendant(MT.fixed.find((f) => f.id === 'chai_counter')!.x, 1.0, 0.8, 'dome', '#b8643c');

  // the two signature games' names on carved boards hung from the ceiling beside their tables (third review): seen from the
  // door and across the room, engraved on both faces; the lower edge at 2.15 m clears a tall adult (1.9 m)
  for (const s of HANGING_SIGNS) {
    const p = place(s.x, s.z), ry = Math.atan2(door.x - p.x, door.z - p.z), bottom = HANGING_SIGN_BOTTOM, h = 0.17, top = bottom + h;
    hangers.push({ name: `${s.name} sign`, x: p.x, z: p.z, bottom });
    k.at(p.x, 0, p.z, ry, () => {
      k.geometry('walnut', soft(0.64, h, 0.035, 0.01), 0, bottom + h / 2, 0, { tile: 0.3 });
      for (const sx of [-0.25, 0.25]) k.cyl('iron', sx, (top + WH - 0.26) / 2, 0, 0.005, 0.005, WH - 0.26 - top);
    });
    for (const side of [1, -1]) {
      planes.push({ tex: `plaque:${s.name}`, x: p.x + side * Math.sin(ry) * 0.019, y: bottom + h / 2, z: p.z + side * Math.cos(ry) * 0.019, w: 0.6, h: 0.155, rot: [0, side === 1 ? ry : ry + Math.PI, 0] });
    }
  }
  // warm pools of light on the floor under the lamps and around the fire
  for (const [x, z, s, st] of [[A.x, A.z, 2.4, 0.18], [B.x, B.z, 1.8, 0.16], [D.x, D.z, 1.6, 0.14], [MT.hearth.x - 0.9, hz, 2.8, 0.22]] as const) {
    const p = place(x, z);
    spills.push({ x: p.x, y: FLOOR + 0.012, z: p.z, size: s, strength: st });
  }
  // the porch light on the snow
  spills.push({ x: -HW - 2.2, y: 0.08, z: 0, size: 6.5, strength: 0.45 });

  // seats drawn by models still need their contact shadows
  for (const s of MT.seats) if (MODEL_SEATS.has(s.id) && s.area !== 'F') shadow(place(s.x, s.z).x, place(s.x, s.z).z, 0.7, 0.4);

  return { parts: k.build(), planes, rugs, halos, spills, shadows, globe, hangers, smoke, pieceCount: k.pieceCount };
}
