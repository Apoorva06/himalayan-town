/**
 * Builds the House of Fortune from houseOfFortune.json: Kath-Kuni walls (stone and timber courses with notched timber
 * corners), a slate roof with snow and a carved wooden fringe (jhalar), a street-facing veranda on carved pillars, the
 * two private rooms and all furniture and props. Own-work geometry; surfaces come from the shared material library.
 * Pure geometry (no React). Output: merged geometry per group and material, plus card quads, sign quads, glow spots.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HOF, HX, HZ, T, BODY_FRONT } from '../../config/houseOfFortune';
import { block, cylinder, drapedCloth, Kit, lathe, quad, setBevel, sphere, tiedCurtain, torus, turnY, type Group, type Pool } from './kit';
import { mulberry } from './random';
import { fillShelf, flatStack, type BookInstance } from '../../props/books/layout';

export interface CardQuad { index: number; x: number; y: number; z: number; w: number; h: number; rx: number; ry: number; rz: number; faceUp: boolean }
export interface SignQuad { region: string; w: number; h: number; x: number; y: number; z: number; ry: number; rx?: number; rz?: number }
export interface Glow { x: number; y: number; z: number; size: number; strength: number }
export interface Built {
  parts: Map<Group, Map<string, THREE.BufferGeometry>>;
  cards: CardQuad[];
  signs: SignQuad[];
  lattices: { geometry: THREE.BufferGeometry };
  /** Thread fringes (rugs, the tablecloth hem): alpha-tested quads with the fringe texture. */
  fringes: THREE.BufferGeometry;
  panes: { warm: THREE.BufferGeometry; cool: THREE.BufferGeometry };
  flames: Glow[];
  pools: Glow[];
  stats: { lanterns: number };
  /** Every book, for the shared instanced book library (one draw call). */
  books: BookInstance[];
}

const F = HOF.heights.floor;          // top of the floor boards
const WALL = HOF.heights.wall;        // wall plate top
const CEIL = HOF.heights.ceiling;
const TAN = Math.tan((HOF.heights.roofPitchDeg * Math.PI) / 180);
const OVER = HOF.heights.overhang, GOVER = HOF.heights.gableOverhang;
const roofY = (z: number) => WALL + (HZ - Math.abs(z)) * TAN;   // underside of the roof boards along z
const item = (id: string) => HOF.items.find((i) => i.id === id)!;
const zone = HOF.zones;

/** Lantern positions (also the baked warm pools). */
const LANTERNS: { x: number; y: number; z: number; hang: boolean; scale: number }[] = [
  { x: -3.0, y: 2.05, z: 3.2, hang: true, scale: 1.0 },    // over Mithu's table, off the tarot door's axis (a camera on that axis must never pass through it)
  { x: -0.75, y: 2.15, z: 2.95, hang: true, scale: 1.2 },  // over the left bench (off the centre line, so the booking sign reads from the entrance)
  { x: 3.0, y: 2.05, z: 3.2, hang: true, scale: 1.0 },     // over the free card, off the astrology door's axis
  { x: -1.85, y: F + 0.74, z: -1.75, hang: false, scale: 0.8 },   // tarot table
  { x: -2.95, y: F + 0.6, z: -3.2, hang: false, scale: 1.0 },     // tarot lantern stand
  { x: 2.05, y: F + 0.76, z: -2.05, hang: false, scale: 0.75 },   // astrologer's desk
  { x: 0.55, y: 2.25, z: -0.4, hang: true, scale: 0.9 },          // astrology room, by the door
];

/**
 * The far version (beyond about 28 m): the shell as plain blocks (stone body with three timber bands, veranda floor,
 * pillars, front beam), the roof with its snow, gables, ridge and the signboard frame. The signs and the lantern glow
 * sprites of the close version are drawn on top. A few hundred triangles; 1 draw call per material.
 */
/**
 * Winter snow on the slate roof, one continuous soft blanket per slope from the ridge to the eave: thickest in the middle
 * of the slope, thinning to the gables, the ridge and behind the sign crest, gently undulating (layered sines), with smooth
 * normals. Where it is thinner than about 1 cm it sinks just under the slate top, so dark slate peeks through at the edges,
 * the corners and around the finials. seg: segments across / along (the far version uses fewer).
 */
export function snowBlanketGeo(front: 1 | -1, segX = 48, segZ = 20): THREE.BufferGeometry {
  const pitch = Math.atan(TAN), halfLen = (HZ + OVER) / Math.cos(pitch);
  const w = 2 * (HX + GOVER) - 0.04, len = halfLen - 0.02;
  const g = new THREE.PlaneGeometry(w, len, segX, segZ);
  g.rotateX(-Math.PI / 2).translate(0, 0, len / 2);
  const pos = g.getAttribute('position') as THREE.BufferAttribute, uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const ss = (a: number) => { const t = Math.min(1, Math.max(0, a)); return t * t * (3 - 2 * t); };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const noise = 0.5 + 0.22 * Math.sin(x * 2.1 + z * 1.3 + front * 1.7) + 0.16 * Math.sin(x * 4.7 - z * 3.1) + 0.12 * Math.sin(x * 9.3 + z * 6.7 + 0.4);
    let t = 0.1 * ss((w / 2 - Math.abs(x)) / 0.45) * (0.55 + 0.45 * ss(z / 0.9)) * ss((len - z) / 0.25 + 0.15) * (0.55 + 0.6 * noise);
    if (front > 0 && Math.abs(x) < 2.1 && z > halfLen - 0.95) t *= 0.35;                   // behind the sign crest
    if (Math.abs(x) > w / 2 - 0.5 && z < 0.7) t *= 0.4;                                       // around the ridge finials
    pos.setY(i, t < 0.012 ? 0.094 : 0.1 + t);
    uv.setXY(i, x, z);
  }
  g.computeVertexNormals();
  g.rotateX(pitch);
  if (front < 0) g.rotateY(Math.PI);
  return g.translate(0, roofY(0), 0);
}

/** The rounded snow lip curling over an eave (irregular radius and sag), and a few short icicles under it. */
export function snowLipGeo(front: 1 | -1, seed: number): { lip: THREE.BufferGeometry; icicles: THREE.BufferGeometry } {
  const rnd = mulberry(seed), pitch = Math.atan(TAN), halfLen = (HZ + OVER) / Math.cos(pitch);
  const x0 = -HX - GOVER + 0.25, x1 = HX + GOVER - 0.25, segs = 56, radial = 8;
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  const bumps = Array.from({ length: 6 }, () => [rnd() * 6 + 2, rnd() * 6]);
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, x = x0 + (x1 - x0) * u;
    const taper = Math.min(1, u / 0.06, (1 - u) / 0.06);
    const n = bumps.reduce((a, [f, ph]) => a + Math.sin(x * f + ph), 0) / bumps.length;
    const r = (0.045 + 0.02 * n) * (0.4 + 0.6 * taper), sag = 0.015 * (n + 1);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      // a squashed tube, just past the eave: out along the slope, down a little
      pos.push(x, 0.1 + Math.sin(a) * r * 0.75 - sag, halfLen - 0.03 + Math.cos(a) * r * 1.2);
      uv.push(x, a * r);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const lip = new THREE.BufferGeometry();
  lip.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  lip.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  lip.setIndex(idx); lip.computeVertexNormals();
  const ic: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 11; k++) {
    const x = x0 + 0.3 + rnd() * (x1 - x0 - 0.6), l = 0.05 + rnd() * 0.13;
    ic.push(new THREE.ConeGeometry(0.008 + rnd() * 0.006, l, 5).rotateX(Math.PI).translate(x, 0.1 - 0.035 - l / 2, halfLen - 0.01).toNonIndexed());
  }
  const icicles = mergeGeometries(ic)!;
  for (const g of [lip, icicles]) { g.rotateX(pitch); if (front < 0) g.rotateY(Math.PI); g.translate(0, roofY(0), 0); }
  return { lip, icicles };
}

/** A carved parrot in profile (own design), about 1 unit long facing +x; extrude and scale it. */
export function parrotShape(): THREE.Shape {
  const p = new THREE.Shape();
  p.moveTo(0.98, 0.6);
  p.quadraticCurveTo(0.97, 0.75, 0.86, 0.8); p.quadraticCurveTo(0.74, 0.86, 0.64, 0.76);
  p.quadraticCurveTo(0.5, 0.62, 0.38, 0.4); p.quadraticCurveTo(0.1, 0.05, -0.5, -0.42);
  p.lineTo(-0.47, -0.46); p.quadraticCurveTo(0.05, -0.08, 0.3, 0.12);
  p.quadraticCurveTo(0.42, 0.14, 0.55, 0.24); p.quadraticCurveTo(0.7, 0.36, 0.78, 0.5);
  p.quadraticCurveTo(0.86, 0.5, 0.9, 0.53); p.quadraticCurveTo(0.95, 0.52, 0.98, 0.6);
  return p;
}
/** A crescent moon (own design), radius 1. */
export function crescentShape(): THREE.Shape {
  const c = new THREE.Shape(); c.absarc(0, 0, 1, 0.5, Math.PI * 2 - 0.5, false);
  c.absarc(0.45, 0, 0.78, Math.PI * 2 - 0.85, 0.85, true);
  return c;
}
/** An eight-pointed star, radius 1. */
export function starShape(points = 8, inner = 0.45): THREE.Shape {
  const st = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) { const a = (i * Math.PI) / points + Math.PI / 2, r = i % 2 ? inner : 1; if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r); else st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return st;
}
const relief = (shape: THREE.Shape, scale: number, depth: number) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth / scale, bevelEnabled: true, bevelThickness: depth * 0.25 / scale, bevelSize: 0.03, bevelSegments: 1, curveSegments: 10 });
  return g.scale(scale, scale, scale);
};

export function buildFar(): Map<Group, Map<string, THREE.BufferGeometry>> {
  const kit = new Kit([], () => 1);
  const pitch = Math.atan(TAN), halfLen = (HZ + OVER) / Math.cos(pitch);
  // the body's front face sits just behind the window panes, so the lattice windows still glow from far away
  kit.add('shell', 'stone', block(-HX, HX, 0, WALL, -HZ, BODY_FRONT - T - 0.01), '#ffffff', false);
  for (const y of [0.85, 1.7, 2.55]) kit.add('shell', 'timber', block(-HX - 0.02, HX + 0.02, y, y + 0.17, -HZ - 0.02, BODY_FRONT - T + 0.01), '#ffffff', false);
  kit.add('shell', 'boards', block(-HX, HX, WALL, roofY(BODY_FRONT), BODY_FRONT - 0.1, BODY_FRONT - 0.05), '#ffffff', false);
  kit.add('shell', 'floorVeranda', block(-HX, HX, 0, F, BODY_FRONT, HZ), '#ffffff', false);
  for (const p of HOF.pillars) kit.add('shell', 'carved', block(p.x - 0.11, p.x + 0.11, 0, 2.6, p.z - 0.11, p.z + 0.11), '#ffffff', false);
  kit.add('shell', 'timber', block(-HX - 0.1, HX + 0.1, 2.6, WALL, HOF.pillars[0].z - 0.11, HOF.pillars[0].z + 0.11), '#ffffff', false);
  for (const front of [1, -1] as const) {
    const g = block(-HX - GOVER, HX + GOVER, 0, 0.1, 0, halfLen);
    g.rotateX(pitch); if (front < 0) g.rotateY(Math.PI);
    kit.add('roof', 'slate', g.translate(0, roofY(0), 0), '#ffffff', false);
    kit.add('roof', 'snow', snowBlanketGeo(front, 16, 7), '#ffffff', false);   // the same blanket, coarser
  }
  for (const sx of [-1, 1]) {
    const shape = new THREE.Shape([new THREE.Vector2(-HZ, 0), new THREE.Vector2(HZ, 0), new THREE.Vector2(0, roofY(0) - WALL)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
    kit.add('roof', 'boards', g.rotateY(Math.PI / 2).translate(sx * (HX - 0.02) - 0.03, WALL, 0), '#ffffff', false);
  }
  kit.add('roof', 'timber', block(-HX - GOVER, HX + GOVER, roofY(0) + 0.02, roofY(0) + 0.24, -0.11, 0.11), '#ffffff', false);
  const frame = block(-1.92, 1.92, -0.56, 0.56, -0.05, 0); frame.rotateX(-0.1).translate(0, 3.42, HZ + 0.22);
  kit.add('shell', 'carved', frame, '#ffffff', false);
  return kit.merged();
}

/** Far-version signs: only the ones that read from a distance (main board, blade sign). */
export const FAR_SIGNS = new Set(['main', 'blade']);

export function buildHouse(): Built {
  const pools: Pool[] = LANTERNS.map((l) => ({ x: l.x, y: l.y + (l.hang ? -0.1 : 0.15), z: l.z, strength: l.hang ? 0.4 : 0.45, radius: l.hang ? 1.2 : 0.85 }));
  // Mithu's station: the warmest spot on the veranda, its own baked pool over the table, perch and floor (no real light)
  pools.push({ x: -2.5, y: 0.95, z: 3.15, strength: 2.6, radius: 0.9 }, { x: -2.0, y: 0.5, z: 3.5, strength: 0.9, radius: 1.2 });
  // ambient: darker towards the floor and the room corners; the veranda is lighter (open to the sky)
  const ambient = (y: number, x: number, z: number) => {
    const inside = z < BODY_FRONT - 0.05 && Math.abs(x) < HX - 0.05;
    // a soft baked bounce: corners and floor stay readable (less contrast than before)
    const low = 0.82 + 0.18 * Math.min(1, Math.max(0, y / 1.6));
    const edge = inside ? 0.9 + 0.1 * Math.min(1, (HX - Math.abs(x)) / 0.8, (z + HZ) / 0.8) : 1;
    return low * edge;
  };
  const kit = new Kit(pools, ambient);
  const cards: CardQuad[] = [];
  const signs: SignQuad[] = [];
  const latticeParts: THREE.BufferGeometry[] = [], fringeParts: THREE.BufferGeometry[] = [];
  const warmPanes: THREE.BufferGeometry[] = [], coolPanes: THREE.BufferGeometry[] = [];
  const flames: Glow[] = [], glowPools: Glow[] = [];
  const rnd = mulberry(1909);
  const books: BookInstance[] = [];
  let bookSeed = 100;

  /* ---------------- walls ---------------- */
  // Kath-Kuni: stone courses between timber courses; timber proud of the stone, notched past the corners
  const bands: { y0: number; y1: number; timber: boolean }[] = [];
  for (let y = 0, k = 0; y < WALL - 1e-6; k++) {
    const timber = k % 2 === 1;
    const h = timber ? HOF.walls.timberCourse : HOF.walls.stoneCourse;
    bands.push({ y0: y, y1: Math.min(WALL, y + h), timber: timber || y + h >= WALL - 0.16 });
    y += h;
  }
  type Opening = [number, number, number, number];   // along0, along1, y0, y1
  const wall = (axis: 'x' | 'z', a0: number, a1: number, c0: number, c1: number, openings: Opening[], inner: 1 | -1, corners: boolean) => {
    for (const b of bands) {
      const cuts = openings.filter(([, , y0, y1]) => y0 < b.y1 - 1e-6 && y1 > b.y0 + 1e-6).sort((p, q) => p[0] - q[0]);
      let s = a0;
      const spans: [number, number][] = [];
      for (const [o0, o1] of cuts) { if (o0 > s) spans.push([s, o0]); s = Math.max(s, o1); }
      if (a1 > s) spans.push([s, a1]);
      const grow = b.timber ? 0.012 : -0.012;
      for (const [p, q] of spans) {
        const ext0 = corners && b.timber && p === a0 ? 0.14 : 0, ext1 = corners && b.timber && q === a1 ? 0.14 : 0;
        const g = axis === 'x' ? block(p - ext0, q + ext1, b.y0, b.y1, c0 - grow, c1 + grow) : block(c0 - grow, c1 + grow, b.y0, b.y1, p - ext0, q + ext1);
        // timber with its own slight tone variation per beam; stone tinted a touch per course
        kit.add('shell', b.timber ? 'timber' : 'stone', g, b.timber ? new THREE.Color(1, 1, 1).multiplyScalar(0.9 + rnd() * 0.18) : new THREE.Color(1, 1, 1).multiplyScalar(0.92 + rnd() * 0.12));
      }
    }
    // inner plaster face, with the same openings (floor to ceiling)
    const face = inner > 0 ? c1 : c0;
    const pc0 = inner > 0 ? face : face - 0.025, pc1 = inner > 0 ? face + 0.025 : face;
    const cuts = openings.slice().sort((p, q) => p[0] - q[0]);
    const ys = [...new Set([F, CEIL, ...cuts.flatMap(([, , y0, y1]) => [Math.max(F, y0), Math.min(CEIL, y1)])])].sort((p, q) => p - q);
    for (let i = 0; i < ys.length - 1; i++) {
      const y0 = ys[i], y1 = ys[i + 1];
      let s = a0 + (corners ? 0 : 0);
      const spans: [number, number][] = [];
      for (const [o0, o1, oy0, oy1] of cuts) if (oy0 < y1 - 1e-6 && oy1 > y0 + 1e-6) { if (o0 > s) spans.push([s, o0]); s = Math.max(s, o1); }
      if (a1 > s) spans.push([s, a1]);
      for (const [p, q] of spans) kit.add('interior', 'plaster', axis === 'x' ? block(p, q, y0, y1, pc0, pc1, 0.6) : block(pc0, pc1, y0, y1, p, q, 0.6));
    }
  };
  const doorOpen = HOF.doors.map((d) => [d.x0, d.x1, 0, d.height] as Opening);
  const winOpen = (wallName: string) => HOF.windows.filter((w) => w.wall === wallName).map((w) => [w.x0 ?? w.z0!, w.x1 ?? w.z1!, w.sill, w.top] as Opening);
  wall('x', -HX + T, HX - T, -HZ, -HZ + T, winOpen('back'), 1, false);                          // back
  wall('x', -HX + T, HX - T, BODY_FRONT - T, BODY_FRONT, [...doorOpen, ...winOpen('front')], -1, false);  // front (onto the veranda)
  wall('z', -HZ, BODY_FRONT, -HX, -HX + T, winOpen('left'), 1, true);                          // left side
  wall('z', -HZ, BODY_FRONT, HX - T, HX, winOpen('right'), -1, true);                          // right side
  // partition: timber frame and plaster both sides
  const pz0 = -HZ + T, pz1 = BODY_FRONT - T, ph = HOF.walls.partition / 2;
  kit.add('interior', 'plaster', block(-ph, ph, F, CEIL, pz0, pz1, 0.6));
  for (const z of [pz0 + 0.06, (pz0 + pz1) / 2, pz1 - 0.06]) kit.add('interior', 'timber', block(-ph - 0.015, ph + 0.015, F, CEIL, z - 0.06, z + 0.06));
  kit.add('interior', 'timber', block(-ph - 0.015, ph + 0.015, 0.95, 1.07, pz0, pz1));

  // plinth: a low dressed-stone base around the body (step-free veranda in front)
  kit.add('shell', 'stone', block(-HX - 0.05, HX + 0.05, 0, 0.12, -HZ - 0.05, -HZ + 0.02));
  for (const s of [-1, 1]) kit.add('shell', 'stone', block(s > 0 ? HX - 0.02 : -HX - 0.05, s > 0 ? HX + 0.05 : -HX + 0.02, 0, 0.12, -HZ - 0.05, BODY_FRONT));

  /* ---------------- floors ---------------- */
  kit.add('interior', 'floor', block(-HX + T, HX - T, 0, F, -HZ + T, BODY_FRONT - T, 0.5));
  kit.add('shell', 'floorVeranda', block(-HX, HX, 0, F, BODY_FRONT, HZ, 0.5));
  for (const d of HOF.doors) kit.add('shell', 'floorVeranda', block(d.x0, d.x1, 0, F + 0.004, BODY_FRONT - T, BODY_FRONT));   // thresholds, flush
  // front edge of the veranda: a long dressed stone kerb, flush with the boards (step-free)
  kit.add('shell', 'stone', block(-HX, HX, -0.25, F - 0.002, HZ - 0.02, HZ + 0.18));

  /* ---------------- veranda structure ---------------- */
  const ps = HOF.pillarSize / 2;
  for (const p of HOF.pillars) {
    kit.add('shell', 'stone', block(p.x - 0.19, p.x + 0.19, 0, 0.14, p.z - 0.19, p.z + 0.19));
    kit.add('shell', 'carved', block(p.x - ps - 0.03, p.x + ps + 0.03, 0.14, 0.36, p.z - ps - 0.03, p.z + ps + 0.03));
    kit.add('shell', 'carved', lathe([[0, 0], [0.105, 0], [0.105, 0.05], [0.09, 0.09], [0.095, 0.2], [0.085, 1.65], [0.1, 1.72], [0.085, 1.78], [0.11, 1.86], [0, 1.86]], p.x, 0.36, p.z, 8));
    for (const y of [0.62, 1.12]) kit.add('shell', 'carved', torus(p.x, y, p.z, 0.095, 0.018, Math.PI / 2));
    kit.add('shell', 'carved', block(p.x - 0.15, p.x + 0.15, 2.22, 2.34, p.z - 0.15, p.z + 0.15));
    // bracket capital (two stepped arms along the front, the lower one shorter)
    kit.add('shell', 'carved', block(p.x - 0.32, p.x + 0.32, 2.34, 2.46, p.z - 0.1, p.z + 0.1));
    kit.add('shell', 'carved', block(p.x - 0.5, p.x + 0.5, 2.46, 2.6, p.z - 0.1, p.z + 0.1));
    for (const s of [-1, 1]) kit.add('shell', 'brass', sphere(p.x + s * 0.47, 2.43, p.z + 0.1, 0.025));
    // lotus base, a carved collar at mid-height, flutes on the shaft, scrolled bracket ends with turned drops
    kit.add('shell', 'carved', lathe([[0, 0], [0.16, 0], [0.16, 0.03], [0.13, 0.06], [0.15, 0.1], [0.1, 0.16], [0, 0.16]], p.x, 0.36, p.z, 12));
    kit.add('shell', 'carved', lathe([[0, 0], [0.12, 0], [0.135, 0.04], [0.11, 0.08], [0.14, 0.12], [0.12, 0.17], [0, 0.17]], p.x, 1.2, p.z, 12));
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      const fl = block(-0.012, 0.012, 0.55, 1.18, 0.088, 0.104); fl.rotateY(a).translate(p.x, 0, p.z); kit.add('shell', 'carved', fl);
      const fu = block(-0.012, 0.012, 1.4, 2.05, 0.084, 0.1); fu.rotateY(a).translate(p.x, 0, p.z); kit.add('shell', 'carved', fu);
    }
    for (const y of [0.62, 1.12, 1.42, 2.08]) kit.add('shell', 'carved', torus(p.x, y, p.z, 0.1, 0.022, Math.PI / 2));
    for (const sx of [-1, 1]) {
      kit.add('shell', 'carved', sphere(p.x + sx * 0.5, 2.5, p.z, 0.06, 1, 1.1, 1.4, 10, 7));
      kit.add('shell', 'carved', lathe([[0, 0], [0.035, 0], [0.045, -0.05], [0.02, -0.1], [0.03, -0.14], [0, -0.19]].map(([r, h]) => [r, h + 0.19] as [number, number]), p.x + sx * 0.5, 2.27, p.z, 8));
    }
    // a lantern on an iron arm at the front of every pillar (emissive + glow sprite; no real light)
    kit.add('shell', 'iron', block(p.x - 0.012, p.x + 0.012, 2.15, 2.18, p.z + 0.1, p.z + 0.32));
    lantern(p.x, 2.13, p.z + 0.32, true, 0.72, 'veranda');
  }
  const pz = HOF.pillars[0].z;
  kit.add('shell', 'timber', block(-HX - 0.1, HX + 0.1, 2.6, WALL, pz - 0.11, pz + 0.11));            // front beam
  for (const s of [-1, 1]) kit.add('shell', 'timber', block(s * HX - 0.1, s * HX + 0.1, 2.6, WALL, BODY_FRONT, pz + 0.11));   // side beams
  // carved valance under the front beam between the middle pillars (a scalloped board)
  for (let i = 0; i < 9; i++) {
    const x = -0.96 + i * 0.24;
    kit.add('shell', 'carved', block(x - 0.11, x + 0.11, 2.52 - (i % 2) * 0.03, 2.6, pz + 0.08, pz + 0.12));
  }
  // pinjrakari side screens: frame + lattice
  for (const s of [-1, 1]) {
    const it = item(s < 0 ? 'screen_l' : 'screen_r');
    const [x0, x1, z0, z1] = it.box, xm = (x0 + x1) / 2;
    kit.add('shell', 'carved', block(x0, x1, F, F + 0.08, z0, z1));
    kit.add('shell', 'carved', block(x0 - 0.01, x1 + 0.01, it.h - 0.07, it.h, z0, z1));
    kit.add('shell', 'carved', block(x0, x1, F, it.h, z1 - 0.08, z1));
    latticeParts.push(quad(z1 - z0 - 0.08, it.h - F - 0.15, xm, (F + 0.08 + it.h - 0.07) / 2, (z0 + z1 - 0.08) / 2, 0, Math.PI / 2, 0, [0, 0, (z1 - z0) / 0.32, (it.h - F) / 0.32]));
    kit.add('roof', 'snow', block(x0 - 0.02, x1 + 0.02, it.h, it.h + 0.03, z0 + 0.05, z1 - 0.05));
  }

  /* ---------------- doors and windows ---------------- */
  for (const d of HOF.doors) {
    const j = 0.12, out0 = BODY_FRONT - T - 0.03, out1 = BODY_FRONT + 0.03;
    kit.add('shell', 'carved', block(d.x0 - j, d.x0, F, d.height, out0, out1));
    kit.add('shell', 'carved', block(d.x1, d.x1 + j, F, d.height, out0, out1));
    kit.add('shell', 'carved', block(d.x0 - j - 0.06, d.x1 + j + 0.06, d.height, d.height + 0.2, out0, out1 + 0.02));
    // carved overdoor: a small arched panel of five fluted pieces
    for (let i = 0; i < 5; i++) {
      const x = d.x0 + ((d.x1 - d.x0) * (i + 0.5)) / 5, h = 0.1 + Math.sin(((i + 0.5) / 5) * Math.PI) * 0.12;
      kit.add('shell', 'carved', block(x - 0.08, x + 0.08, d.height + 0.2, d.height + 0.2 + h, out1 - 0.03, out1 + 0.02));
    }
    for (const x of [d.x0 - j - 0.1, d.x1 + j]) kit.add('shell', 'carved', block(x, x + 0.1, F, d.height + 0.2, out1, out1 + 0.035));
    kit.add('shell', 'carved', block(d.x0 - j - 0.16, d.x1 + j + 0.16, d.height + 0.2, d.height + 0.3, out1 - 0.02, out1 + 0.05));
    for (const x of [d.x0 - j - 0.05, d.x1 + j + 0.05]) kit.add('shell', 'brass', lathe([[0, 0], [0.045, 0], [0.035, 0.012], [0.012, 0.022], [0, 0.026]], 0, 0, 0, 12).rotateX(Math.PI / 2).translate(x, d.height + 0.1, out1 + 0.035));
    for (let x = d.x0 + 0.06; x < d.x1 - 0.03; x += 0.1) kit.add('shell', 'carved', lathe([[0, 0], [0.016, 0], [0.024, -0.03], [0.01, -0.05], [0, -0.06]].map(([r, h]) => [r, h + 0.06] as [number, number]), x, d.height - 0.06, out1 - 0.02, 6));
    for (let k = 0; k < 7; k++) { const x = d.x0 - 0.02 + k * ((d.x1 - d.x0 + 0.04) / 6); kit.add('shell', 'carved', sphere(x, d.height + 0.25, out1 + 0.05, 0.03, 1, 1, 0.5, 8, 5)); }
    // the leaf, open inward against the side (walnut planks, carved panels, brass ring)
    const hinge = d.id.startsWith('tarot') ? d.x0 : d.x1, sx = d.id.startsWith('tarot') ? -1 : 1;
    const lx0 = hinge + (sx < 0 ? -0.07 : 0.02), lx1 = lx0 + 0.05, lz1 = BODY_FRONT - T, lz0 = lz1 - (d.x1 - d.x0);
    kit.add('interior', 'walnut', block(lx0, lx1, F, d.height - 0.05, lz0, lz1));
    for (const [y0, y1] of [[0.3, 0.95], [1.15, 1.85]]) kit.add('interior', 'carved', block(lx0 - 0.012, lx1 + 0.012, y0, y1, lz0 + 0.12, lz1 - 0.12));
    kit.add('interior', 'brass', torus(sx < 0 ? lx1 + 0.02 : lx0 - 0.02, 1.0, lz0 + 0.12, 0.045, 0.007, 0, Math.PI / 2));
  }
  for (const w of HOF.windows) {
    const along0 = w.x0 ?? w.z0!, along1 = w.x1 ?? w.z1!, f = 0.07;
    const onX = w.wall === 'front' || w.wall === 'back';
    const [c0, c1] = w.wall === 'front' ? [BODY_FRONT - T, BODY_FRONT] : w.wall === 'back' ? [-HZ, -HZ + T] : w.wall === 'left' ? [-HX, -HX + T] : [HX - T, HX];
    const outward = w.wall === 'front' || w.wall === 'right' ? 1 : -1;
    const B = (a0: number, a1: number, y0: number, y1: number, e0: number, e1: number, mat = 'carved', group: Group = 'shell') =>
      kit.add(group, mat, onX ? block(a0, a1, y0, y1, e0, e1) : block(e0, e1, y0, y1, a0, a1));
    B(along0 - f, along0, w.sill, w.top, c0 - 0.02, c1 + 0.02); B(along1, along1 + f, w.sill, w.top, c0 - 0.02, c1 + 0.02);
    B(along0 - f - 0.05, along1 + f + 0.05, w.top, w.top + 0.12, c0 - 0.03, c1 + 0.03);
    B(along0 - f - 0.04, along1 + f + 0.04, w.sill - 0.07, w.sill, c0 - 0.06, c1 + 0.06);
    if (w.wall !== 'front') B(along0 - f, along1 + f, w.sill, w.sill + 0.04, outward > 0 ? c1 : c0 - 0.06, outward > 0 ? c1 + 0.06 : c0, 'snow', 'roof');
    const mid = (c0 + c1) / 2, am = (along0 + along1) / 2, ym = (w.sill + w.top) / 2, aw = along1 - along0, ah = w.top - w.sill;
    const ry = onX ? 0 : Math.PI / 2;
    latticeParts.push(onX ? quad(aw, ah, am, ym, mid, 0, ry, 0, [0, 0, aw / 0.32, ah / 0.32]) : quad(aw, ah, mid, ym, am, 0, ry, 0, [0, 0, aw / 0.32, ah / 0.32]));
    // a pane that only faces outward: warm glow seen from outside, invisible from inside (culled back face)
    const paneAt = outward > 0 ? c0 + 0.02 : c1 - 0.02;
    const pane = onX ? quad(aw, ah, am, ym, paneAt, 0, outward > 0 ? 0 : Math.PI, 0) : quad(aw, ah, paneAt, ym, am, 0, outward > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    warmPanes.push(pane);
    if (w.wall !== 'front') {
      // looking out onto the snow: a cool, faint pane seen from inside
      const inAt = outward > 0 ? c0 + 0.03 : c1 - 0.03;
      coolPanes.push(onX ? quad(aw, ah, am, ym, inAt, 0, outward > 0 ? Math.PI : 0, 0) : quad(aw, ah, inAt, ym, am, 0, outward > 0 ? -Math.PI / 2 : Math.PI / 2, 0));
    }
  }

  /* ---------------- roof ---------------- */
  const halfLen = (HZ + OVER) / Math.cos(Math.atan(TAN));
  const pitch = Math.atan(TAN);
  const slab = (front: 1 | -1, y0: number, y1: number, mat: string, inset = 0, group: Group = 'roof', reach = 1) => {
    // a layer y0..y1 above the roof line, from the ridge towards the eave (reach = share of the slope), x over the gables
    const g = block(-HX - GOVER + inset, HX + GOVER - inset, y0, y1, 0, halfLen * reach - inset * 1.5, 0.8);
    g.rotateX(pitch);
    if (front < 0) g.rotateY(Math.PI);
    g.translate(0, roofY(0), 0);
    kit.add(group, mat, g, mat === 'slate' ? new THREE.Color(1, 1, 1).multiplyScalar(0.95) : '#ffffff', mat !== 'snow');
  };
  for (const s of [1, -1] as const) {
    slab(s, 0, 0.04, 'boards');
    slab(s, 0.04, 0.1, 'slate');
    // snow lies on the upper slope; the lower slates near the eaves are swept clear by the sun and the drip
    kit.add('roof', 'snow', snowBlanketGeo(s), '#ffffff', false);
    const { lip, icicles } = snowLipGeo(s, s > 0 ? 31 : 47);
    kit.add('roof', 'snow', lip, '#ffffff', false);
    kit.add('roof', 'ice', icicles, '#ffffff', false);
  }
  kit.add('roof', 'timber', block(-HX - GOVER - 0.05, HX + GOVER + 0.05, roofY(0) + 0.02, roofY(0) + 0.24, -0.11, 0.11));   // ridge beam
  kit.add('roof', 'snow', block(-HX - GOVER, HX + GOVER, roofY(0) + 0.24, roofY(0) + 0.3, -0.13, 0.13));
  for (const s of [-1, 1]) {
    kit.add('roof', 'carved', lathe([[0, 0], [0.07, 0], [0.05, 0.12], [0.09, 0.2], [0.03, 0.42], [0, 0.48]], s * (HX + GOVER + 0.02), roofY(0) + 0.24, 0, 8));
    // a small brass star finial on each ridge end
    kit.add('roof', 'brass', relief(starShape(), 0.07, 0.015).rotateY(Math.PI / 2).translate(s * (HX + GOVER + 0.02) - 0.008, roofY(0) + 0.8, 0));
    // gable medallion: a carved disc with the parrot emblem, facing along the street both ways
    const gx = s * (HX + 0.02);
    kit.add('roof', 'carved', lathe([[0, 0], [0.34, 0], [0.36, 0.02], [0.33, 0.05], [0, 0.05]], 0, 0, 0, 24).rotateZ(-s * Math.PI / 2).translate(gx, WALL + 0.95, 0));
    const bird = relief(parrotShape(), 0.48, 0.035); bird.translate(-0.24, -0.08, 0).rotateY(s * Math.PI / 2).translate(gx + s * 0.05, WALL + 0.95, s > 0 ? -0.03 : 0.03);
    kit.add('roof', 'paintGreen', bird);
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; kit.add('roof', 'brass', sphere(gx + s * 0.05, WALL + 0.95 + Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.018)); }
  }
  // gable triangles (weathered boards) and carved barge boards along both slopes
  for (const s of [-1, 1]) {
    const shape = new THREE.Shape([new THREE.Vector2(-HZ, 0), new THREE.Vector2(HZ, 0), new THREE.Vector2(0, roofY(0) - WALL)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
    g.rotateY(Math.PI / 2).translate(s * (HX - 0.02) - 0.03, WALL, 0);
    kit.add('roof', 'boards', g);
    for (const f of [1, -1] as const) {
      const b = block(s * (HX + GOVER) - 0.03, s * (HX + GOVER) + 0.03, -0.16, 0.06, 0, halfLen);
      b.rotateX(pitch); if (f < 0) b.rotateY(Math.PI);
      kit.add('roof', 'carved', b.translate(0, roofY(0), 0));
    }
  }
  // gable-end beam ends over the walls (the notched corners continue up)
  // jhalar: a carved wooden fringe of hanging pendants along both eaves
  for (const f of [1, -1]) {
    const ze = f * (HZ + OVER - 0.03), ye = roofY(HZ + OVER) - 0.02;
    kit.add('roof', 'carved', block(-HX - GOVER, HX + GOVER, ye - 0.12, ye + 0.02, ze - 0.02, ze + 0.02));
    for (let x = -HX - GOVER + 0.08; x < HX + GOVER - 0.05; x += 0.13) {
      const l = 0.1 + ((Math.round(x / 0.13) % 3) === 0 ? 0.06 : 0);
      kit.add('roof', 'carved', block(x - 0.022, x + 0.022, ye - 0.12 - l, ye - 0.12, ze - 0.012, ze + 0.012));
      kit.add('roof', 'carved', sphere(x, ye - 0.13 - l, ze, 0.026, 1, 1.3, 0.6, 5, 3));
    }
  }
  // exposed rafters over the veranda (seen from below)
  for (let x = -HX + 0.2; x <= HX - 0.15; x += 0.58) {
    const b = block(x - 0.05, x + 0.05, -0.12, 0, BODY_FRONT, HZ + OVER - 0.05);
    b.translate(0, 0, 0);
    // follow the roof line: shear by turning the bar to the pitch around the wall plate line
    b.translate(0, 0, -HZ).rotateX(pitch).translate(0, WALL, HZ);
    kit.add('roof', 'timber', b);
  }

  /* ---------------- ceilings (hidden with the roof indoors) ---------------- */
  for (const id of ['tarot_room', 'astrology_room'] as const) {
    const [x0, x1, z0, z1] = zone[id].box;
    kit.add('ceiling', 'boards', block(x0, x1, CEIL, CEIL + 0.03, z0, z1, 0.6));
    for (let z = z0 + 0.5; z < z1 - 0.2; z += 0.85) kit.add('ceiling', 'timber', block(x0, x1, CEIL - 0.13, CEIL, z - 0.07, z + 0.07));
  }

  /* ---------------- furniture kit (chamfered edges from here on) ---------------- */
  setBevel(0.008);
  const legs = (x0: number, x1: number, z0: number, z1: number, h: number, r = 0.03, inset = 0.05, mat = 'walnut', group: Group = 'interior') => {
    for (const [x, z] of [[x0 + inset, z0 + inset], [x1 - inset, z0 + inset], [x0 + inset, z1 - inset], [x1 - inset, z1 - inset]])
      kit.add(group, mat, lathe([[0, 0], [r * 0.8, 0], [r, 0.05], [r * 0.7, h * 0.3], [r * 1.25, h * 0.55], [r * 0.75, h * 0.8], [r, h], [0, h]], x, F, z, 8));
  };
  const table = (id: string, group: Group, topMat = 'walnut') => {
    const it = item(id), [x0, x1, z0, z1] = it.box, h = F + it.h;
    kit.add(group, topMat, block(x0, x1, h - 0.045, h, z0, z1));
    kit.add(group, 'carved', block(x0 + 0.04, x1 - 0.04, h - 0.15, h - 0.045, z0 + 0.04, z1 - 0.04));
    legs(x0, x1, z0, z1, it.h - 0.045, 0.032, 0.07, 'walnut', group);
    return { x0, x1, z0, z1, h };
  };
  const chair = (cx: number, cz: number, face: number, cushion: string, arms = false) => {
    const parts: [string, THREE.BufferGeometry][] = [];
    const sw = 0.54, sd = 0.5, sh = F + 0.44, bz = cz - sd / 2;
    parts.push(['walnut', block(cx - sw / 2, cx + sw / 2, sh - 0.06, sh, cz - sd / 2, cz + sd / 2)]);
    parts.push(['carved', block(cx - sw / 2 + 0.03, cx + sw / 2 - 0.03, sh - 0.14, sh - 0.06, cz + sd / 2 - 0.03, cz + sd / 2)]);   // carved front rail
    parts.push([cushion, block(cx - sw / 2 + 0.02, cx + sw / 2 - 0.02, sh, sh + 0.08, cz - sd / 2 + 0.03, cz + sd / 2 - 0.01)]);
    parts.push(['sozni', block(cx - sw / 2 + 0.07, cx + sw / 2 - 0.07, sh + 0.08, sh + 0.1, cz - sd / 2 + 0.08, cz + sd / 2 - 0.06)]);
    for (const [x, z, front] of [[cx - sw / 2 + 0.04, bz + 0.04, false], [cx + sw / 2 - 0.04, bz + 0.04, false], [cx - sw / 2 + 0.04, cz + sd / 2 - 0.04, true], [cx + sw / 2 - 0.04, cz + sd / 2 - 0.04, true]] as [number, number, boolean][])
      parts.push(['walnut', lathe(front ? [[0, 0], [0.024, 0], [0.032, 0.04], [0.02, 0.12], [0.034, 0.17], [0.022, 0.24], [0.03, 0.32], [0.026, sh - F - 0.06], [0, sh - F - 0.06]] : [[0, 0], [0.022, 0], [0.026, 0.1], [0.022, sh - F - 0.06], [0, sh - F - 0.06]], x, F, z, 8)]);
    // back: posts with turned finials, an arched carved crest, an upholstered panel and a sozni bolster
    for (const sx of [-1, 1]) {
      const px = cx + sx * (sw / 2 - 0.035);
      parts.push(['walnut', block(px - 0.026, px + 0.026, sh, sh + 0.58, bz - 0.01, bz + 0.045)]);
      parts.push(['carved', lathe([[0, 0], [0.028, 0], [0.018, 0.03], [0.03, 0.06], [0, 0.1]], px, sh + 0.58, bz + 0.017, 8)]);
    }
    for (let k = 0; k < 7; k++) {
      const u = (k + 0.5) / 7, x = cx - sw / 2 + 0.06 + u * (sw - 0.12), lift = Math.sin(u * Math.PI) * 0.07;
      parts.push(['carved', block(x - (sw - 0.12) / 14 - 0.002, x + (sw - 0.12) / 14 + 0.002, sh + 0.48, sh + 0.54 + lift, bz - 0.005, bz + 0.04)]);
    }
    parts.push([cushion, block(cx - sw / 2 + 0.07, cx + sw / 2 - 0.07, sh + 0.1, sh + 0.47, bz + 0.02, bz + 0.08)]);
    const bol = cylinder(0, -(sw / 2 - 0.1), sw / 2 - 0.1, 0, 0.055, 0.055, 10); bol.rotateZ(Math.PI / 2).translate(cx, sh + 0.16, bz + 0.13);
    parts.push(['sozni', bol]);
    if (arms) for (const sx of [-1, 1]) {
      const ax = cx + sx * (sw / 2 - 0.01);
      parts.push(['walnut', block(ax - 0.03, ax + 0.03, sh + 0.22, sh + 0.27, bz, cz + sd / 2 + 0.03)]);
      parts.push(['walnut', lathe([[0, 0], [0.018, 0], [0.026, 0.06], [0.016, 0.12], [0.022, 0.22], [0, 0.22]], ax, sh, cz + sd / 2 - 0.04, 8)]);
      parts.push(['carved', sphere(ax, sh + 0.27, cz + sd / 2 + 0.03, 0.032, 1, 0.8, 1, 8, 6)]);
    }
    for (const [m, g] of parts) kit.add('interior', m, turnY(g, face, cx, cz));
  };
  function lantern(x: number, y: number, z: number, hang: boolean, s: number, group: Group) {
    const h = 0.3 * s, r = 0.09 * s;
    const y0 = hang ? y - h : y;
    kit.add(group, 'brass', lathe([[0, 0], [r * 1.1, 0], [r * 1.15, 0.02 * s], [r, 0.035 * s], [0, 0.035 * s]], x, y0, z, 8));
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      kit.add(group, 'brass', cylinder(x + Math.cos(a) * r * 0.95, y0 + 0.03 * s, y0 + h * 0.72, z + Math.sin(a) * r * 0.95, 0.006 * s, 0.006 * s, 4));
    }
    kit.add(group, 'glass', cylinder(x, y0 + 0.035 * s, y0 + h * 0.72, z, r * 0.92, r * 0.92, 8), '#ffffff', false);
    kit.add(group, 'brass', lathe([[0, 0], [r * 1.15, 0], [r * 0.85, 0.06 * s], [r * 0.3, 0.14 * s], [0.012 * s, 0.2 * s], [0, 0.2 * s]], x, y0 + h * 0.72, z, 8));
    kit.add(group, 'brass', torus(x, y0 + h * 0.72 + 0.23 * s, z, 0.025 * s, 0.005 * s, 0, 0));
    kit.add(group, 'flame', sphere(x, y0 + 0.1 * s, z, 0.018 * s, 1, 1.8, 1, 6, 5), '#ffffff', false);
    if (hang) {
      kit.add(group, 'iron', cylinder(x, y0 + h * 0.72 + 0.25 * s, Math.max(y0 + h * 0.72 + 0.26 * s, group === 'interior' ? CEIL - 0.13 : y > 2.12 && y < 2.14 ? 2.16 : y > 1.99 && y < 2.01 ? 2.03 : 2.6), z, 0.005, 0.005, 4));
    }
    flames.push({ x, y: y0 + 0.11 * s, z, size: 0.55 * s, strength: 1 });
    glowPools.push({ x, y: hang ? F + 0.018 : y + 0.002, z, size: hang ? 2.6 * s : 1.3 * s, strength: hang ? 0.5 : 0.65 });
  }
  // books come from the shared library (src/world/props/books): one instanced draw call, real spines and titles
  /** One book lying flat: length w along x from x - w/2, thickness h, depth d. */
  const book = (x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) => {
    books.push(...flatStack(x - (w / 2) * Math.cos(ry), y, z + (w / 2) * Math.sin(ry), ry, 1, bookSeed++).map((bk) => ({ ...bk, w: h, h: w, d })));
  };
  const shelfOfBooks = (x0: number, x1: number, y: number, front: number, depth: number, along: 'x' | 'z', maxH: number, gaps?: [number, number][]) => {
    if (along === 'x') books.push(...fillShelf({ x0, x1, y, z: front, maxH, depth, seed: bookSeed++, gaps }));
    else books.push(...fillShelf({ x0, x1, y, z: -front, maxH, depth, ry: -Math.PI / 2, seed: bookSeed++, gaps }));
  };
  const runner = (x0: number, x1: number, z0: number, z1: number, y: number, mat: string, group: Group, drop = 0.12) => {
    kit.add(group, mat, block(x0, x1, y, y + 0.006, z0, z1), '#ffffff', true);
    if (drop > 0) for (const s of [-1, 1]) { const xe = s < 0 ? x0 : x1; kit.add(group, mat, block(Math.min(xe, xe + s * 0.006), Math.max(xe, xe + s * 0.006), y - drop, y + 0.006, z0, z1)); }
  };

  // thread fringes: alpha-tested quads (u = metres along the edge / 5 cm per texture tile)
  const fringeFlat = (len: number, x: number, y: number, z: number, ry: number) => fringeParts.push(quad(len, 0.07, x, y, z, -Math.PI / 2, ry, 0, [0, 0, len / 0.05, 1]));
  /* ---------------- veranda: Mithu's station ---------------- */
  {
    const t = table('mithu_table', 'veranda');
    runner(t.x0 + 0.08, t.x1 - 0.08, t.z0 + 0.12, t.z1 - 0.12, t.h, 'woolForest', 'veranda', 0.18);
    runner(t.x0 + 0.08, t.x1 - 0.08, t.z0 + 0.2, t.z1 - 0.2, t.h + 0.006, 'sozni', 'veranda', 0.17);
    // the fortune chest: walnut, brass corners and straps, lid open, cards standing inside
    const cx = -2.93, cz = 3.08, cw = 0.4, cd = 0.26, ch = 0.18, y = t.h + 0.012;
    kit.add('veranda', 'walnut', block(cx - cw / 2, cx + cw / 2, y, y + ch, cz - cd / 2, cz + cd / 2));
    for (const s of [-1, 1]) kit.add('veranda', 'brass', block(cx + s * cw * 0.28 - 0.015, cx + s * cw * 0.28 + 0.015, y - 0.002, y + ch + 0.002, cz - cd / 2 - 0.004, cz + cd / 2 + 0.004));
    const span = (c: number, half: number, s: number): [number, number] => (s > 0 ? [c + half - 0.04, c + half + 0.004] : [c - half - 0.004, c - half + 0.04]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [a0, a1] = span(cx, cw / 2, sx), [b0, b1] = span(cz, cd / 2, sz); kit.add('veranda', 'brass', block(a0, a1, y - 0.003, y + 0.05, b0, b1)); }
    const lid = block(-cw / 2, cw / 2, 0, 0.025, -cd, 0);
    lid.rotateX(-1.2).translate(cx, y + ch, cz - cd / 2);
    kit.add('veranda', 'walnut', lid);
    for (let i = 0; i < 9; i++) cards.push({ index: 78, x: cx - 0.14 + i * 0.035, y: y + ch - 0.02, z: cz, w: 0.06, h: 0.1, rx: 0, ry: 0, rz: (i - 4) * 0.03, faceUp: false });
    // a neat row of small fortune cards (parchment envelopes) for Mithu to pick from
    // brass bell and a warm lantern
    kit.add('veranda', 'brass', lathe([[0, 0], [0.045, 0], [0.04, 0.015], [0.03, 0.05], [0.012, 0.07], [0.006, 0.1], [0.012, 0.115], [0, 0.12]], -2.1, t.h + 0.006, 3.0, 12));
    // Mithu's carved floor perch at the veranda edge: a turned walnut post on a stone-weighted base, a crossbar with
    // brass end caps, a brass seed cup; its silhouette reads from the street against the lit wall
    const m = HOF.anchors.mithu_station.mithu, [px0, px1, pz0, pz1] = item('mithu_perch').box, pcx = (px0 + px1) / 2, pcz = (pz0 + pz1) / 2;
    kit.add('veranda', 'carved', lathe([[0, 0], [0.13, 0], [0.12, 0.04], [0.07, 0.08], [0.05, 0.12], [0, 0.12]], pcx, F, pcz, 12));
    kit.add('veranda', 'walnut', lathe([[0, 0], [0.03, 0], [0.04, 0.1], [0.025, 0.3], [0.036, 0.6], [0.024, 0.9], [0.034, 1.2], [0.026, m.y - F - 0.16], [0.04, m.y - F - 0.08], [0.02, m.y - F - 0.04], [0, m.y - F - 0.04]], pcx, F + 0.12, pcz, 10));
    const bar = cylinder(0, -0.2, 0.2, 0, 0.012, 0.012, 8); bar.rotateZ(Math.PI / 2).translate(m.x, m.y - 0.012, m.z);
    kit.add('veranda', 'walnut', bar);
    for (const sx of [-1, 1]) kit.add('veranda', 'brass', sphere(m.x + sx * 0.205, m.y - 0.012, m.z, 0.02));
    kit.add('veranda', 'brass', lathe([[0, 0], [0.025, 0], [0.04, 0.035], [0, 0.035]], m.x + 0.15, m.y - 0.05, m.z, 10));
    // a carved arch over the perch with a brass star at its crown: Mithu's little stage, readable from the street
    for (const sx of [-1, 1]) kit.add('veranda', 'carved', lathe([[0, 0], [0.018, 0], [0.022, 0.2], [0.016, 0.42], [0, 0.42]], m.x + sx * 0.24, m.y - 0.02, m.z - 0.04, 8));
    for (let k = 0; k <= 10; k++) {
      const an = (k / 10) * Math.PI, ax = m.x + Math.cos(an) * 0.24, ay = m.y + 0.4 + Math.sin(an) * 0.16;
      kit.add('veranda', 'carved', sphere(ax, ay, m.z - 0.04, 0.026, 1, 1, 0.8, 8, 6));
    }
    kit.add('veranda', 'brass', relief(starShape(), 0.06, 0.012).translate(m.x, m.y + 0.62, m.z - 0.046));
    glowPools.push({ x: m.x, y: F + 0.018, z: m.z + 0.2, size: 1.3, strength: 0.4 });
    // a soft pool on the table top and a wider one on the floor and kerb in front, and the arch's own glow around Mithu
    glowPools.push({ x: -2.5, y: t.h + 0.016, z: 3.12, size: 1.35, strength: 0.85 }, { x: -2.2, y: F + 0.02, z: 3.6, size: 2.6, strength: 0.55 });
    flames.push({ x: m.x, y: m.y + 0.15, z: m.z - 0.08, size: 0.9, strength: 0.45 }, { x: m.x, y: m.y + 0.62, z: m.z - 0.05, size: 0.3, strength: 0.6 });
    // a small two-sided hanging board under the beam: "Mithu" with a painted parrot
    kit.add('veranda', 'iron', cylinder(m.x - 0.15, 2.48, 2.6, HOF.pillars[0].z, 0.003, 0.003, 4));
    kit.add('veranda', 'iron', cylinder(m.x + 0.15, 2.48, 2.6, HOF.pillars[0].z, 0.003, 0.003, 4));
    kit.add('veranda', 'carved', block(m.x - 0.27, m.x + 0.27, 2.22, 2.49, HOF.pillars[0].z - 0.018, HOF.pillars[0].z + 0.018));
    signs.push({ region: 'mithuTag', w: 0.5, h: 0.235, x: m.x, y: 2.355, z: HOF.pillars[0].z + 0.02, ry: 0 });
    signs.push({ region: 'mithuTag', w: 0.5, h: 0.235, x: m.x, y: 2.355, z: HOF.pillars[0].z - 0.02, ry: Math.PI });
    // a fan of fortune slips in front of the chest for Mithu to pick from
    for (let i = 0; i < 9; i++) signs.push({ region: 'fortune', w: 0.06, h: 0.09, x: -2.5 + Math.sin((i - 4) * 0.16) * 0.2, y: t.h + 0.014 + i * 0.0006, z: 3.28 - Math.cos((i - 4) * 0.16) * 0.2, ry: -(i - 4) * 0.16, rx: -Math.PI / 2 });
    signs.push({ region: 'mithu', w: 0.44, h: 0.58, x: -2.36, y: t.h + 0.43, z: 2.93, ry: 0, rx: -0.12 });
    kit.add('veranda', 'carved', block(-2.6, -2.12, t.h, t.h + 0.73, 2.88, 2.91));
  }
  /* ---------------- veranda: the free card ---------------- */
  {
    const t = table('free_tarot_table', 'veranda');
    runner(t.x0 + 0.04, t.x1 - 0.04, t.z0 + 0.04, t.z1 - 0.04, t.h, 'woolIndigo', 'veranda', 0.22);
    runner(t.x0 + 0.15, t.x1 - 0.15, t.z0 + 0.1, t.z1 - 0.1, t.h + 0.006, 'sozni', 'veranda', 0);
    // a fan of face-down cards and one card turned over: "your card for the evening"
    const cx = 2.45, cz = 3.1;
    for (let i = 0; i < 13; i++) {
      const a = -0.6 + i * 0.1;
      cards.push({ index: 78, x: cx + Math.sin(a) * 0.17, y: t.h + 0.014 + i * 0.0004, z: cz + 0.05 - Math.cos(a) * 0.05, w: 0.07, h: 0.12, rx: -Math.PI / 2, ry: -a, rz: 0, faceUp: false });
    }
    cards.push({ index: 17, x: cx, y: t.h + 0.02, z: cz + 0.22, w: 0.08, h: 0.137, rx: -Math.PI / 2, ry: 0, rz: 0, faceUp: true });
    // antique card box and a brass candleholder with a candle
    kit.add('veranda', 'walnut', block(2.12, 2.26, t.h + 0.006, t.h + 0.06, 2.95, 3.13));
    kit.add('veranda', 'brass', block(2.11, 2.27, t.h + 0.06, t.h + 0.068, 2.94, 3.14));
    kit.add('veranda', 'brass', lathe([[0, 0], [0.05, 0], [0.04, 0.01], [0.012, 0.02], [0.01, 0.09], [0.03, 0.1], [0, 0.1]], 2.16, t.h + 0.006, 3.32, 10));
    kit.add('veranda', 'wax', cylinder(2.16, t.h + 0.1, t.h + 0.2, 3.32, 0.012, 0.012, 8));
    kit.add('veranda', 'flame', sphere(2.16, t.h + 0.215, 3.32, 0.008, 1, 2, 1, 6, 4), '#ffffff', false);
    flames.push({ x: 2.16, y: t.h + 0.22, z: 3.32, size: 0.25, strength: 0.8 });
    // in front of its backing board even with the backward lean (the top was sinking into the board)
    signs.push({ region: 'card', w: 0.42, h: 0.55, x: 2.62, y: t.h + 0.3, z: 2.935, ry: 0, rx: -0.12 });
    kit.add('veranda', 'carved', block(2.39, 2.85, t.h, t.h + 0.59, 2.85, 2.88));
  }
  /* ---------------- veranda: booking point and waiting benches ---------------- */
  {
    const it = item('booking_lectern'), [x0, x1, z0, z1] = it.box;
    kit.add('veranda', 'carved', block(x0 + 0.06, x1 - 0.06, F, F + 0.1, z0, z1));
    kit.add('veranda', 'walnut', lathe([[0, 0], [0.08, 0], [0.05, 0.1], [0.06, 0.5], [0.045, 0.85], [0.09, 0.92], [0, 0.92]], 0, F + 0.08, (z0 + z1) / 2, 8));
    const top = block(x0, x1, 0, 0.04, z0, z1); top.translate(0, -0.02, -(z0 + z1) / 2).rotateX(0.25).translate(0, F + it.h - 0.02, (z0 + z1) / 2);
    kit.add('veranda', 'walnut', top);
    kit.add('veranda', 'parchment', (() => { const g = block(-0.2, 0.2, 0, 0.004, -0.13, 0.13); g.rotateX(0.25).translate(0, F + it.h + 0.012, (z0 + z1) / 2); return g; })());
    // the "Now serving" board on the wall above, under the main sign
    const b = HOF.anchors.booking_point.board;
    signs.push({ region: 'serving', w: 0.5, h: 0.3, x: b.x, y: b.y, z: BODY_FRONT + 0.035, ry: 0 });
    kit.add('veranda', 'carved', block(b.x - 0.28, b.x + 0.28, b.y - 0.17, b.y + 0.17, BODY_FRONT, BODY_FRONT + 0.03));
    for (const id of ['bench_l', 'bench_r']) {
      const [bx0, bx1, bz0, bz1] = item(id).box, h = F + 0.42;
      kit.add('veranda', 'walnut', block(bx0, bx1, h - 0.05, h, bz0, bz1));
      kit.add('veranda', 'carved', block(bx0 + 0.03, bx1 - 0.03, h - 0.14, h - 0.05, bz1 - 0.05, bz1 - 0.02));
      legs(bx0, bx1, bz0, bz1, 0.37, 0.028, 0.06, 'walnut', 'veranda');
      // embroidered cushions: two seat pads and a bolster against the wall
      const mid = (bx0 + bx1) / 2;
      kit.add('veranda', id === 'bench_l' ? 'cushionMadder' : 'cushionMoss', block(bx0 + 0.03, mid - 0.01, h, h + 0.06, bz0 + 0.03, bz1 - 0.02));
      kit.add('veranda', 'sozni', block(mid + 0.01, bx1 - 0.03, h, h + 0.06, bz0 + 0.03, bz1 - 0.02));
      const bol = cylinder(0, -(bx1 - bx0) / 2 + 0.06, (bx1 - bx0) / 2 - 0.06, 0, 0.07, 0.07, 10);
      bol.rotateZ(Math.PI / 2).translate(mid, h + 0.12, bz0 + 0.09);
      kit.add('veranda', id === 'bench_l' ? 'cushionIndigo' : 'cushionMadder', bol);
    }
  }
  /* ---------------- tarot room ---------------- */
  {
    const a = HOF.anchors.tarot_room;
    // carved walnut round table on four turned legs with a moulded apron and a cross stretcher
    const th = F + 0.74;
    kit.add('interior', 'walnut', lathe([[0, 0], [0.44, 0], [0.455, 0.012], [0.45, 0.03], [0.44, 0.04], [0, 0.04]], a.x, th - 0.04, a.z, 32));
    kit.add('interior', 'carved', lathe([[0.36, 0], [0.4, 0], [0.4, 0.1], [0.36, 0.1]], a.x, th - 0.14, a.z, 24));
    for (let k = 0; k < 4; k++) {
      const ang = Math.PI / 4 + (k * Math.PI) / 2, lx = a.x + Math.cos(ang) * 0.33, lz = a.z + Math.sin(ang) * 0.33;
      kit.add('interior', 'walnut', lathe([[0, 0], [0.026, 0], [0.034, 0.05], [0.022, 0.12], [0.04, 0.2], [0.026, 0.3], [0.036, 0.42], [0.024, 0.52], [0.034, 0.6], [0.03, 0.7], [0, 0.7]], lx, F, lz, 10));
    }
    for (const r of [Math.PI / 4, -Math.PI / 4]) { const st = block(-0.33, 0.33, F + 0.12, F + 0.15, -0.015, 0.015); st.rotateY(r).translate(a.x, 0, a.z); kit.add('interior', 'walnut', st); }
    // a draped burgundy cloth with soft folds and a thread fringe at the hem; an embroidered sozni centre
    kit.add('interior', 'cloth', drapedCloth(a.x, th, a.z, 0.45, 0.32, 11, 64));
    kit.add('interior', 'sozni', lathe([[0, 0], [0.27, 0], [0.27, 0.003], [0, 0.003]], a.x, th + 0.006, a.z, 28));
    for (let k = 0; k < 64; k++) {
      const a0 = (k / 64) * Math.PI * 2, a1 = ((k + 1) / 64) * Math.PI * 2, am = (a0 + a1) / 2;
      const fold = Math.sin(am * 11 + Math.sin(am * 3) * 0.8) * 0.03, rr = 0.45 + 0.012 + 0.07 + fold + 0.004;
      const len = 2 * rr * Math.sin((a1 - a0) / 2) + 0.004;
      fringeParts.push(quad(len, 0.06, a.x + Math.cos(am) * rr, th - 0.32 - Math.max(0, fold) * 0.4 - 0.03, a.z + Math.sin(am) * rr, 0, Math.PI / 2 - am, 0, [0, 0, len / 0.05, 1]));
    }
    // a proper spread on the cloth: the Celtic cross (centre, the crossing card, four around) and the staff of four,
    // facing the visitor (+z); the rest of the deck squared beside the reader
    {
      const cw = 0.062, chh = 0.106, y = th + 0.012, ox = a.x - 0.08, oz = a.z + 0.02;
      const spread: [number, number, number, number][] = [[17, 0, 0, 0], [10, 0, 0.0005, Math.PI / 2], [19, 0, -0.13, 0], [18, 0, 0.13, 0], [1, -0.085, 0, 0], [2, 0.085, 0, 0],
        [21, 0.2, 0.17, 0], [3, 0.2, 0.055, 0], [6, 0.2, -0.06, 0], [9, 0.2, -0.175, 0]];
      spread.forEach(([index, dx, dz, r], i) => cards.push({ index, x: ox + dx, y: y + (i === 1 ? 0.0012 : 0), z: oz + dz, w: cw, h: chh, rx: -Math.PI / 2, ry: r, rz: 0, faceUp: true }));
      for (let i = 0; i < 8; i++) cards.push({ index: 78, x: a.x - 0.32, y: y + i * 0.002, z: a.z - 0.05, w: cw, h: chh, rx: -Math.PI / 2, ry: 0.3 + i * 0.015, rz: 0, faceUp: false });
    }
    // two antique card boxes: carved walnut, a raised lid panel, brass corners and clasp
    for (const [bx, bz, bry, bw] of [[a.x + 0.27, a.z - 0.3, 0.5, 0.13]] as const) {
      const by = th + 0.008, bd = bw * 0.68, bh = 0.06;
      const parts: [string, THREE.BufferGeometry][] = [['walnut', block(-bw / 2, bw / 2, 0, bh, -bd / 2, bd / 2)], ['carved', block(-bw / 2 + 0.012, bw / 2 - 0.012, bh, bh + 0.012, -bd / 2 + 0.012, bd / 2 - 0.012)]];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(['brass', block(sx * bw / 2 - (sx > 0 ? 0.018 : -0.002), sx * bw / 2 + (sx > 0 ? 0.002 : -0.018) + (sx > 0 ? 0 : 0.0), 0, bh + 0.004, sz * bd / 2 - (sz > 0 ? 0.018 : -0.002), sz * bd / 2 + (sz > 0 ? 0.002 : -0.018))]);
      parts.push(['brass', block(-0.012, 0.012, bh - 0.03, bh + 0.006, bd / 2, bd / 2 + 0.004)]);
      for (const [mat, g] of parts) kit.add('interior', mat, g.rotateY(bry).translate(bx, by, bz));
    }
    // loose embroidered cushions on both chairs
    for (const [cx, cz, face] of [[a.reader_seat.x, a.reader_seat.z, 0], [a.visitor_seat.x, a.visitor_seat.z, Math.PI]] as const) {
      const cush = block(-0.17, 0.17, 0, 0.26, -0.05, 0.05); cush.rotateX(-0.25).translate(0, F + 0.53, -0.16).rotateY(face).translate(cx, 0, cz);
      kit.add('interior', 'sozni', cush);
    }
    book(a.x + 0.26, th + 0.008, a.z - 0.1, 0.2, 0.035, 0.15, 0.4);
    lantern(LANTERNS[3].x, LANTERNS[3].y, LANTERNS[3].z, false, LANTERNS[3].scale, 'interior');
    const rs = a.reader_seat, vs = a.visitor_seat;
    chair(rs.x, rs.z, 0, 'cushionBurgundy', true);
    chair(vs.x, vs.z, Math.PI, 'cushionBurgundy', true);
    glowPools.push({ x: a.x, y: th + 0.012, z: a.z, size: 1.1, strength: 0.45 });
    // cabinet with books and small objects on the partition side
    const [cx0, cx1, cz0, cz1] = item('tarot_cabinet').box, ch = F + 1.05;
    kit.add('interior', 'walnut', block(cx0, cx1, F, ch, cz0, cz1));
    for (let z = cz0 + 0.05; z < cz1 - 0.3; z += 0.45) kit.add('interior', 'carved', block(cx0 - 0.012, cx0, F + 0.1, ch - 0.1, z, z + 0.38));
    const shelfZ = (cz0 + cz1) / 2;
    shelfOfBooks(cz0 + 0.05, cz0 + 0.7, ch, cx0 + 0.02, 0.25, 'z', 0.26);
    kit.add('interior', 'brass', lathe([[0, 0], [0.06, 0], [0.08, 0.06], [0.04, 0.16], [0.05, 0.2], [0, 0.2]], (cx0 + cx1) / 2, ch, shelfZ + 0.35, 10));
    kit.add('interior', 'walnut', block(cx0 + 0.05, cx1 - 0.05, ch, ch + 0.1, cz1 - 0.3, cz1 - 0.08));
    kit.add('interior', 'brass', block(cx0 + 0.04, cx1 - 0.04, ch + 0.1, ch + 0.106, cz1 - 0.31, cz1 - 0.07));
    // a sozni wall hanging on the partition, above the cabinet
    kit.add('interior', 'sozni', block(-0.1, -0.088, 1.2, 2.45, -3.3, -1.65));
    kit.add('interior', 'woolCrimson', block(-0.096, -0.086, 1.16, 2.49, -3.34, -1.61));      // a burgundy border behind it
    kit.add('interior', 'brass', cylinder(0, -3.42, -1.53, 0, 0.014, 0.014, 8).rotateX(Math.PI / 2).translate(-0.13, 2.5, 0));
    for (const z of [-3.44, -1.51]) kit.add('interior', 'brass', sphere(-0.13, 2.5, z, 0.028));
    for (const z of [-3.3, -2.475, -1.65]) kit.add('interior', 'woolCrimson', lathe([[0, 0], [0.018, -0.02], [0.012, -0.1], [0, -0.12]].map(([r, h]) => [r, h + 0.12] as [number, number]), -0.11, 1.04, z, 8));
    // lantern stand in the corner, by the snowy window
    const [sx0, sx1, sz0, sz1] = item('tarot_side_table').box;
    kit.add('interior', 'walnut', lathe([[0, 0], [0.18, 0], [0.18, 0.03], [0.04, 0.06], [0.05, 0.55], [0.2, 0.57], [0.2, 0.6], [0, 0.6]], (sx0 + sx1) / 2, F, (sz0 + sz1) / 2, 12));
    lantern(LANTERNS[4].x, LANTERNS[4].y, LANTERNS[4].z, false, LANTERNS[4].scale, 'interior');
    // small things: a brass bowl, a stack of books on the floor by the cabinet, a folded shawl over the reader's chair
    books.push(...flatStack(-0.82, F, -3.1, 0.3, 4, bookSeed++));
    // a Kullu shawl thrown over the visitor's chair back (over the crest and falling behind it)
    {
      // a bent drape: it lies over the crest, then falls behind in two segments (out, then nearly straight down), with a
      // short fall in front; each segment hangs from the end of the one before
      const seg = (x0: number, x1: number, py: number, pz: number, len: number, tilt: number, twist = 0) => {
        const g = block(x0, x1, -len, 0, -0.005, 0.005); g.rotateX(tilt).rotateZ(twist).translate(vs.x, py, pz);
        kit.add('interior', 'kulluShawl', g);
        return { y: py - len * Math.cos(tilt), z: pz - len * Math.sin(tilt) };
      };
      const cy = F + 1.075;
      const top = block(-0.16, 0.14, -0.008, 0.008, -0.075, 0.075); top.rotateZ(0.04).translate(vs.x, cy, vs.z + 0.265);
      kit.add('interior', 'kulluShawl', top);
      const e1 = seg(-0.155, 0.135, cy, vs.z + 0.34, 0.15, -0.55, 0.03);
      seg(-0.15, 0.14, e1.y, e1.z, 0.3, -0.1, 0.06);
      const f1 = seg(-0.15, 0.12, cy, vs.z + 0.19, 0.08, 0.6, -0.02);
      seg(-0.14, 0.11, f1.y, f1.z, 0.1, 0.12, -0.03);
    }
    // a cup of tea on its saucer by the visitor, an incense holder with a glowing tip on the cabinet
    kit.add('interior', 'ceramic', lathe([[0, 0], [0.06, 0], [0.065, 0.008], [0, 0.008]], a.x + 0.2, th + 0.008, a.z + 0.26, 16), '#e8dcc8');
    kit.add('interior', 'ceramic', lathe([[0, 0], [0.028, 0], [0.04, 0.05], [0.042, 0.06], [0.036, 0.06], [0.03, 0.012], [0, 0.012]], a.x + 0.2, th + 0.016, a.z + 0.26, 14), '#e8dcc8');
    kit.add('interior', 'woolCrimson', lathe([[0, 0], [0.036, 0], [0, 0.002]], a.x + 0.2, th + 0.06, a.z + 0.26, 12), '#6a3a1a');
    kit.add('interior', 'brass', lathe([[0, 0], [0.05, 0], [0.04, 0.02], [0, 0.02]], (cx0 + cx1) / 2, ch + 0.002, shelfZ - 0.2, 12));
    const stick = cylinder(0, 0, 0.2, 0, 0.002, 0.0015, 4); stick.rotateZ(0.25).translate((cx0 + cx1) / 2, ch + 0.02, shelfZ - 0.2); kit.add('interior', 'timber', stick);
    flames.push({ x: (cx0 + cx1) / 2 - 0.05, y: ch + 0.215, z: shelfZ - 0.2, size: 0.05, strength: 0.9 });
    // brass floor candle stand by the partition, and a pair of candlesticks on the cabinet
    const [fs0, fs1, fz0, fz1] = item('tarot_candle_stand').box, fx = (fs0 + fs1) / 2, fz = (fz0 + fz1) / 2;
    kit.add('interior', 'brass', lathe([[0, 0], [0.15, 0], [0.14, 0.03], [0.05, 0.08], [0.03, 0.2], [0.04, 0.3], [0.018, 0.6], [0.03, 0.62], [0.016, 1.0], [0.07, 1.08], [0.075, 1.1], [0, 1.1]], fx, F, fz, 12));
    kit.add('interior', 'wax', cylinder(fx, F + 1.1, F + 1.24, fz, 0.025, 0.025, 10));
    kit.add('interior', 'flame', sphere(fx, F + 1.26, fz, 0.011, 1, 2, 1, 6, 4), '#ffffff', false);
    flames.push({ x: fx, y: F + 1.265, z: fz, size: 0.35, strength: 0.9 });
    glowPools.push({ x: fx, y: F + 0.018, z: fz, size: 1.4, strength: 0.35 });
    for (const dz of [-0.15, 0.15]) {
      const z = cz0 + 0.95 + dz, x = (cx0 + cx1) / 2;
      kit.add('interior', 'brass', lathe([[0, 0], [0.04, 0], [0.012, 0.03], [0.014, 0.16], [0.028, 0.17], [0, 0.17]], x, ch, z, 10));
      kit.add('interior', 'wax', cylinder(x, ch + 0.17, ch + 0.26, z, 0.011, 0.011, 8));
      kit.add('interior', 'flame', sphere(x, ch + 0.272, z, 0.007, 1, 2, 1, 6, 4), '#ffffff', false);
      flames.push({ x, y: ch + 0.275, z, size: 0.22, strength: 0.8 });
    }
    // a wall shelf on the back wall: books, a brass pot, a lidded box, a little vase of dried flowers
    kit.add('interior', 'walnut', block(-2.75, -1.05, 1.55, 1.585, -3.45, -3.22));
    for (const x of [-2.6, -1.2]) kit.add('interior', 'carved', block(x - 0.02, x + 0.02, 1.38, 1.55, -3.45, -3.27));
    shelfOfBooks(-2.7, -2.0, 1.585, -3.24, 0.18, 'x', 0.24);
    kit.add('interior', 'brass', lathe([[0, 0], [0.04, 0], [0.07, 0.06], [0.05, 0.12], [0.03, 0.14], [0.04, 0.16], [0, 0.16]], -1.85, 1.585, -3.34, 12));
    kit.add('interior', 'walnut', block(-1.6, -1.42, 1.585, 1.66, -3.4, -3.28));
    kit.add('interior', 'brass', block(-1.61, -1.41, 1.66, 1.668, -3.41, -3.27));
    kit.add('interior', 'ceramic', lathe([[0, 0], [0.03, 0], [0.04, 0.05], [0.015, 0.11], [0.02, 0.13], [0, 0.13]], -1.2, 1.585, -3.34, 10), '#6a7f9a');
    for (let k = 0; k < 5; k++) { const st = cylinder(0, 0, 0.18 + k * 0.02, 0, 0.002, 0.002, 3); st.rotateZ((k - 2) * 0.16).translate(-1.2, 1.7, -3.34); kit.add('interior', 'boards', st); kit.add('interior', 'cushionMadder', sphere(-1.2 + Math.sin((k - 2) * 0.16) * -(0.18 + k * 0.02), 1.7 + Math.cos((k - 2) * 0.16) * (0.18 + k * 0.02), -3.34, 0.014)); }
  }
  /* ---------------- astrologer's study ---------------- */
  {
    const a = HOF.anchors.astrology_room;
    const [dx0, dx1, dz0, dz1] = item('astro_desk').box, dh = F + item('astro_desk').h;
    kit.add('interior', 'walnut', block(dx0 - 0.02, dx1 + 0.02, dh - 0.045, dh, dz0 - 0.02, dz1 + 0.02));
    for (const s of [-1, 1]) {
      const px0 = s < 0 ? dx0 : dx1 - 0.38, px1 = s < 0 ? dx0 + 0.38 : dx1;
      kit.add('interior', 'walnut', block(px0, px1, F, dh - 0.045, dz0 + 0.02, dz1 - 0.02));
      for (let k = 0; k < 3; k++) {
        const y0 = F + 0.06 + k * 0.21;
        kit.add('interior', 'carved', block(px0 + 0.02, px1 - 0.02, y0, y0 + 0.18, dz1 - 0.02, dz1 - 0.005));
        kit.add('interior', 'brass', sphere((px0 + px1) / 2, y0 + 0.09, dz1, 0.012));
      }
    }
    kit.add('interior', 'leather', block(dx0 + 0.35, dx1 - 0.35, dh, dh + 0.004, dz0 + 0.12, dz1 - 0.08), '#35483c');
    // papers: a kundali chart, a manuscript page, notebooks, ink, a pen, reading glasses, a brass lamp
    signs.push({ region: 'kundali', w: 0.32, h: 0.32, x: a.x - 0.05, y: dh + 0.007, z: a.z + 0.08, ry: 0, rx: -Math.PI / 2 });
    signs.push({ region: 'manuscript', w: 0.26, h: 0.16, x: a.x - 0.42, y: dh + 0.006, z: a.z + 0.12, ry: 0.15, rx: -Math.PI / 2 });
    books.push(...flatStack(a.x + 0.3, dh, a.z + 0.15, -0.2, 2, bookSeed++));
    // an open book (two pages lifting from the spine), a stack of loose manuscripts, a quill, a brass table lamp
    {
      const ox = a.x + 0.25, oz = a.z + 0.02, oy = dh + 0.004;
      kit.add('interior', 'leather', block(ox - 0.17, ox + 0.17, oy, oy + 0.006, oz - 0.12, oz + 0.12, -1), '#7a2e2a');
      for (const sx of [-1, 1]) { const pg = block(0, 0.16, 0, 0.012, -0.11, 0.11, -1); pg.rotateZ(sx * 0.08).translate(0, 0, 0); if (sx < 0) pg.rotateY(Math.PI); pg.translate(ox, oy + 0.006, oz); kit.add('interior', 'parchment', pg); }
      for (let k = 0; k < 4; k++) { const sh = block(-0.11, 0.11, 0, 0.003, -0.15, 0.15, -1); sh.rotateY(0.1 * k - 0.15).translate(a.x - 0.45, dh + 0.004 + k * 0.004, a.z - 0.12); kit.add('interior', 'parchment', sh); }
      const quill = cylinder(0, 0, 0.24, 0, 0.002, 0.012, 5); quill.rotateZ(-1.0).rotateY(0.6).translate(a.x - 0.22, dh + 0.06, a.z - 0.15); kit.add('interior', 'parchment', quill);
      const lx = a.x - 0.52, lz = a.z - 0.25;
      kit.add('interior', 'brass', lathe([[0, 0], [0.07, 0], [0.06, 0.02], [0.015, 0.04], [0.012, 0.3], [0.03, 0.32], [0, 0.32]], lx, dh, lz, 12));
      kit.add('interior', 'glass', lathe([[0.03, 0], [0.11, 0], [0.06, 0.12], [0.03, 0.12]], lx, dh + 0.26, lz, 14), '#ffffff', false);
      kit.add('interior', 'flame', sphere(lx, dh + 0.3, lz, 0.016, 1, 1.4, 1, 6, 4), '#ffffff', false);
      flames.push({ x: lx, y: dh + 0.3, z: lz, size: 0.4, strength: 0.9 });
      glowPools.push({ x: lx + 0.25, y: dh + 0.008, z: lz + 0.2, size: 0.9, strength: 0.5 });
    }
    // kundali charts pinned to the walls with brass pins
    for (const k of [{ x: 0.095, y: 1.58, z: -2.62, ry: Math.PI / 2, s: 0.42 }, { x: 0.62, y: 1.62, z: -3.42, ry: 0, s: 0.36 }, { x: 2.52, y: 1.6, z: -3.42, ry: 0, s: 0.36 }]) {
      signs.push({ region: 'kundali', w: k.s, h: k.s, x: k.x, y: k.y, z: k.z, ry: k.ry, rz: 0.02 });
      for (const [du, dv] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
        const off = k.s / 2 - 0.02;
        const px = k.ry ? k.x + 0.006 : k.x + du * off, pz = k.ry ? k.z - du * off : k.z + 0.006;
        kit.add('interior', 'brass', sphere(px, k.y + dv * off, pz, 0.008));
      }
    }
    kit.add('interior', 'ceramic', lathe([[0, 0], [0.028, 0], [0.03, 0.04], [0.012, 0.055], [0.012, 0.07], [0, 0.07]], a.x - 0.25, dh, a.z - 0.15, 8), '#1c2430');
    const pen = cylinder(0, 0, 0.16, 0, 0.004, 0.001, 5); pen.rotateZ(1.2).translate(a.x - 0.2, dh + 0.05, a.z - 0.13);
    kit.add('interior', 'brass', pen);
    for (const s of [-1, 1]) kit.add('interior', 'brass', torus(a.x + 0.12 + s * 0.035, dh + 0.012, a.z + 0.25, 0.024, 0.0025, Math.PI / 2));
    lantern(LANTERNS[5].x, LANTERNS[5].y, LANTERNS[5].z, false, LANTERNS[5].scale, 'interior');
    // a brass astrolabe lying on the desk: mater, rim scale, a pierced rete (star pointers) and an alidade
    {
      const ax = a.x + 0.05, az = a.z - 0.2, ay = dh + 0.004;
      kit.add('interior', 'brass', cylinder(ax, ay, ay + 0.008, az, 0.075, 0.075, 28));
      kit.add('interior', 'brass', torus(ax, ay + 0.009, az, 0.07, 0.004, Math.PI / 2));
      kit.add('interior', 'brass', torus(ax, ay + 0.011, az, 0.045, 0.0025, Math.PI / 2));
      for (let k = 0; k < 7; k++) { const an = k * 0.9; const b = block(0, 0.05, ay + 0.01, ay + 0.013, -0.002, 0.002); b.translate(-0.0, 0, 0).rotateY(an).translate(ax, 0, az); kit.add('interior', 'brass', b); }
      const ali = block(-0.08, 0.08, ay + 0.013, ay + 0.017, -0.006, 0.006); ali.rotateY(0.6).translate(ax, 0, az); kit.add('interior', 'brass', ali);
      kit.add('interior', 'brass', torus(ax, ay + 0.012, az + 0.08, 0.012, 0.003, 0, 0));
    }
    // handwritten manuscript pages pinned beside the window
    for (const [mx, my] of [[0.62, 1.15], [2.52, 1.2]]) {
      signs.push({ region: 'manuscript', w: 0.3, h: 0.19, x: mx, y: my, z: -3.42, ry: 0, rz: mx > 1 ? 0.04 : -0.03 });
      kit.add('interior', 'brass', sphere(mx, my + 0.08, -3.415, 0.007));
    }
    chair(a.astrologer_seat.x, a.astrologer_seat.z, 0, 'cushionForest', true);
    chair(a.visitor_seat.x, a.visitor_seat.z, Math.PI, 'cushionForest', true);
    // bookshelf along the right wall: carved frame, five shelves of varied books, a few objects
    const [bx0, bx1, bz0, bz1] = item('astro_bookshelf').box, bh = F + item('astro_bookshelf').h;
    kit.add('interior', 'walnut', block(bx1 - 0.03, bx1, F, bh, bz0, bz1));
    for (const z of [bz0, bz1 - 0.04]) kit.add('interior', 'carved', block(bx0, bx1, F, bh, z, z + 0.04));
    kit.add('interior', 'carved', block(bx0 - 0.03, bx1, bh, bh + 0.12, bz0 - 0.03, bz1 + 0.03));
    for (let k = 0; k < 5; k++) {
      const y = F + 0.08 + k * 0.42;
      kit.add('interior', 'walnut', block(bx0, bx1 - 0.03, y - 0.03, y, bz0 + 0.04, bz1 - 0.04));
      // a full shelf of individually varied books, spines facing the room (-x); gaps for the scrolls and the brass disc
      const gaps: [number, number][] = k === 4 ? [[bz0 + 0.42, bz0 + 0.66]] : k === 3 ? [[bz1 - 0.48, bz1 - 0.22]] : k === 1 ? [[bz0 + 1.1, bz0 + 1.3]] : k === 2 ? [[bz0 + 0.6, bz0 + 0.95]] : [];   // k = 2: the porcelain parakeet figurine
      shelfOfBooks(bz0 + 0.05, bz1 - 0.05, y, bx0 + 0.02, 0.28, 'z', 0.37, gaps);
    }
    // rolled manuscripts on the top shelf front, a brass astrolabe-like disc
    for (let i = 0; i < 3; i++) { const r = cylinder(0, -0.14, 0.14, 0, 0.022, 0.022, 8); r.rotateX(Math.PI / 2).translate(bx0 + 0.06, F + 0.08 + 4 * 0.42 + 0.025 + (i === 2 ? 0.04 : 0), bz0 + 0.5 + i * 0.05); kit.add('interior', 'parchment', r); }
    kit.add('interior', 'brass', cylinder(0, 0, 0.012, 0, 0.11, 0.11, 18).rotateZ(Math.PI / 2).translate(bx0 + 0.1, F + 0.08 + 3 * 0.42 + 0.12, bz1 - 0.35));
    // armillary sphere on a turned stand
    const [ax0, ax1, az0, az1] = item('armillary_stand').box, axc = (ax0 + ax1) / 2, azc = (az0 + az1) / 2;
    kit.add('interior', 'walnut', lathe([[0, 0], [0.17, 0], [0.17, 0.03], [0.05, 0.06], [0.04, 0.7], [0.07, 0.74], [0.02, 0.8], [0, 0.8]], axc, F, azc, 10));
    const ay = F + 0.97;
    kit.add('interior', 'brass', torus(axc, ay, azc, 0.15, 0.008, 0, 0));
    kit.add('interior', 'brass', torus(axc, ay, azc, 0.15, 0.008, Math.PI / 2, 0));
    kit.add('interior', 'brass', torus(axc, ay, azc, 0.15, 0.007, Math.PI / 2, 0, 0.41));
    kit.add('interior', 'brass', torus(axc, ay, azc, 0.13, 0.006, Math.PI / 2, Math.PI / 2));
    kit.add('interior', 'brass', torus(axc, ay, azc, 0.15, 0.01, Math.PI / 2 - 0.41, 0, 0, Math.PI));
    kit.add('interior', 'brass', sphere(axc, ay, azc, 0.03));
    kit.add('interior', 'brass', cylinder(axc, ay - 0.19, ay + 0.19, azc, 0.004, 0.004, 4));
    // a hanging lantern by the door and a framed star chart on the partition
    lantern(LANTERNS[6].x, LANTERNS[6].y, LANTERNS[6].z, true, LANTERNS[6].scale, 'interior');
    signs.push({ region: 'starchart', w: 0.7, h: 0.5, x: 0.095, y: 1.6, z: -1.7, ry: Math.PI / 2 });
    kit.add('interior', 'carved', block(0.08, 0.092, 1.32, 1.88, -2.08, -1.32));
  }
  /* ---------------- outside the rooms: signs ---------------- */
  // the front wall continues up to the roof as a boarded infill (the veranda's back wall above the plate)
  {
    const shape = new THREE.Shape([new THREE.Vector2(-HX, 0), new THREE.Vector2(HX, 0), new THREE.Vector2(HX, roofY(BODY_FRONT) - WALL + 0.02), new THREE.Vector2(-HX, roofY(BODY_FRONT) - WALL + 0.02)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
    kit.add('shell', 'boards', g.translate(0, WALL, BODY_FRONT - 0.1));
    for (let x = -HX + 0.3; x < HX; x += 0.9) kit.add('shell', 'timber', block(x - 0.05, x + 0.05, WALL, roofY(BODY_FRONT), BODY_FRONT - 0.05, BODY_FRONT + 0.02));
    kit.add('shell', 'timber', block(-HX, HX, WALL - 0.05, WALL + 0.12, BODY_FRONT - 0.05, BODY_FRONT + 0.04));
  }
  // main signboard: standing on the front eave above the veranda (as hill-bazaar shopfronts do), so the whole street sees
  // it over the hanging lanterns; carved walnut frame with brass corners, held by two posts and iron stays
  {
    const sz = HZ + 0.22, sy = 3.42, lean = -0.1;
    const frame = block(-1.92, 1.92, -0.56, 0.56, -0.05, 0);
    frame.rotateX(lean).translate(0, sy, sz);
    kit.add('shell', 'carved', frame);
    signs.push({ region: 'main', w: 3.6, h: 0.96, x: 0, y: sy, z: sz + 0.006, ry: 0, rx: lean });
    for (const sx of [-1, 1]) for (const yy of [-1, 1]) {
      const b = block(sx * 1.86 - 0.055, sx * 1.86 + 0.055, yy * 0.5 - 0.055, yy * 0.5 + 0.055, 0, 0.012);
      kit.add('shell', 'brass', b.rotateX(lean).translate(0, sy, sz));
    }
    for (const sx of [-1.45, 1.45]) {
      kit.add('shell', 'timber', block(sx - 0.05, sx + 0.05, roofY(sz - 0.15) - 0.05, sy + 0.4, sz - 0.22, sz - 0.12));
      kit.add('shell', 'carved', lathe([[0, 0], [0.05, 0], [0.03, 0.08], [0.045, 0.12], [0, 0.18]], sx, sy + 0.4, sz - 0.17, 8));
    }
    kit.add('roof', 'snow', (() => { const g = block(-1.9, 1.9, 0.56, 0.6, -0.05, 0.005); return g.rotateX(lean).translate(0, sy, sz); })());
    // crest over the board: an arched carved panel carrying the parrot emblem between a crescent and a star
    const crestShape = new THREE.Shape(); crestShape.moveTo(-0.62, 0); crestShape.quadraticCurveTo(-0.55, 0.6, 0, 0.66); crestShape.quadraticCurveTo(0.55, 0.6, 0.62, 0); crestShape.lineTo(-0.62, 0);
    const crest = new THREE.ExtrudeGeometry(crestShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 1, curveSegments: 12 });
    kit.add('shell', 'carved', crest.translate(0, 0.54, -0.05).rotateX(lean).translate(0, sy, sz));
    const emblem = relief(parrotShape(), 0.46, 0.03); emblem.translate(-0.23, 0.75, 0).rotateX(lean).translate(0, sy, sz);
    kit.add('shell', 'paintGreen', emblem);
    kit.add('shell', 'paintRed', sphere(0.215, 1.025, 0.035, 0.024, 1, 0.8, 0.6).rotateX(lean).translate(0, sy, sz));
    kit.add('shell', 'brass', relief(crescentShape(), 0.1, 0.012).translate(-0.45, 0.72, 0.0).rotateX(lean).translate(0, sy, sz));
    kit.add('shell', 'brass', relief(starShape(), 0.07, 0.012).translate(0.45, 0.72, 0.0).rotateX(lean).translate(0, sy, sz));
    kit.add('shell', 'brass', relief(starShape(8, 0.4), 0.09, 0.012).translate(0, 1.3, -0.01).rotateX(lean).translate(0, sy, sz));
  }
  // room plaques: a two-row carved board centred over each door ("Private Tarot Reading", "Astrology Consultation"),
  // with a small brass lantern above each door so the doors read as lit entrances
  for (const d of HOF.doors) {
    // directly over the lintel, in front of the overdoor carving: the line of sight from the entrance passes under the beam
    const x = (d.x0 + d.x1) / 2, y = d.height + 0.31, zf = BODY_FRONT + 0.11;
    kit.add('veranda', 'carved', block(x - 0.45, x + 0.45, y - 0.15, y + 0.15, BODY_FRONT + 0.08, zf - 0.003));
    signs.push({ region: d.room === 'tarot_room' ? 'plaqueTarot' : 'plaqueAstro', w: 0.84, h: 0.24, x, y, z: zf, ry: 0 });
    for (const sx of [-1, 1]) {
      const lx = x + sx * 0.62;
      kit.add('veranda', 'iron', block(lx - 0.01, lx + 0.01, 2.02, 2.04, BODY_FRONT, BODY_FRONT + 0.16));
      lantern(lx, 2.0, BODY_FRONT + 0.16, true, 0.55, 'veranda');
    }
    glowPools.push({ x, y: F + 0.02, z: BODY_FRONT + 0.45, size: 1.4, strength: 0.4 });
    // and a small two-sided board on an iron wall bracket out over the door's approach: seen from the entrance between
    // the middle pillars (the plaque over the door hides behind them from the centre line)
    const bz = 2.3, region = d.room === 'tarot_room' ? 'plaqueTarot' : 'plaqueAstro';
    kit.add('veranda', 'iron', block(x - 0.012, x + 0.012, 2.6, 2.63, BODY_FRONT, bz + 0.05));
    for (const dx of [-0.24, 0.24]) kit.add('veranda', 'iron', cylinder(x + dx, 2.49, 2.6, bz, 0.003, 0.003, 4));
    kit.add('veranda', 'carved', block(x - 0.32, x + 0.32, 2.3, 2.5, bz - 0.016, bz + 0.016));
    signs.push({ region, w: 0.6, h: 0.171, x, y: 2.4, z: bz + 0.018, ry: 0 });
    signs.push({ region, w: 0.6, h: 0.171, x, y: 2.4, z: bz - 0.018, ry: Math.PI });
  }
  // "Booking and Waiting Area": a carved board on the wall above the "Now serving" board
  kit.add('veranda', 'carved', block(-0.31, 0.31, 2.0, 2.72, BODY_FRONT + 0.005, BODY_FRONT + 0.035));
  signs.push({ region: 'bookingSign', w: 0.56, h: 0.66, x: 0, y: 2.36, z: BODY_FRONT + 0.04, ry: 0 });
  // "Complimentary Tarot Card": a hanging two-sided board over the free-card station, like Mithu's
  {
    const cx = HOF.anchors.free_tarot_station.x, pz = HOF.pillars[0].z;
    for (const dx of [-0.17, 0.17]) kit.add('veranda', 'iron', cylinder(cx + dx, 2.48, 2.6, pz, 0.003, 0.003, 4));
    kit.add('veranda', 'carved', block(cx - 0.25, cx + 0.25, 2.23, 2.48, pz - 0.018, pz + 0.018));
    signs.push({ region: 'cardTag', w: 0.47, h: 0.235, x: cx, y: 2.355, z: pz + 0.02, ry: 0 });
    signs.push({ region: 'cardTag', w: 0.47, h: 0.235, x: cx, y: 2.355, z: pz - 0.02, ry: Math.PI });
  }
  // wayfinding on the floor: dhurrie runners from the entrance rug to each room door, and flagstones from the street
  for (const sx of [-1, 1]) {
    const dx = sx * 2.3;
    const along = block(Math.min(sx * 1.0, dx), Math.max(sx * 1.0, dx), F, F + 0.008, 2.0, 2.6);
    kit.add('veranda', 'rugDhurrie', along);
    kit.add('veranda', 'rugDhurrie', block(dx - 0.3, dx + 0.3, F, F + 0.009, BODY_FRONT + 0.02, 2.0));
  }
  for (let k = 0; k < 6; k++) {
    const z = HZ + 0.35 + k * 0.48, w = 0.55 + rnd() * 0.25, d2 = 0.32 + rnd() * 0.1, x = (rnd() - 0.5) * 0.15;
    kit.add('shell', 'stone', block(x - w / 2, x + w / 2, -0.01, 0.025, z - d2 / 2, z + d2 / 2), new THREE.Color(1, 1, 1).multiplyScalar(0.9 + rnd() * 0.2));
  }
  // a projecting blade sign on the right corner, readable from both directions along the street
  {
    const p = HOF.pillars[3], y = 2.05;
    const arm = block(p.x - 0.05, p.x + 0.85, y + 0.28, y + 0.33, p.z - 0.03, p.z + 0.03);
    kit.add('shell', 'iron', arm);
    for (const x of [p.x + 0.25, p.x + 0.75]) kit.add('shell', 'iron', cylinder(x, y + 0.24, y + 0.28, p.z, 0.005, 0.005, 4));
    kit.add('shell', 'carved', block(p.x + 0.18, p.x + 0.82, y - 0.4, y + 0.24, p.z - 0.025, p.z + 0.025));
    signs.push({ region: 'blade', w: 0.58, h: 0.58, x: p.x + 0.5, y: y - 0.08, z: p.z + 0.027, ry: 0 });
    signs.push({ region: 'blade', w: 0.58, h: 0.58, x: p.x + 0.5, y: y - 0.08, z: p.z - 0.027, ry: Math.PI });
  }
  // a cluster of brass bells hanging by the entrance (left of the opening, above head height)
  for (let k = 0; k < 5; k++) {
    const bx = -0.88 + (k % 3) * 0.07 - 0.03, bzz = HOF.pillars[1].z + 0.02 + (k > 2 ? 0.06 : 0), by = 2.12 + (k % 2) * 0.09;
    kit.add('veranda', 'iron', cylinder(bx, by + 0.07, 2.6, bzz, 0.003, 0.003, 4));
    kit.add('veranda', 'brass', lathe([[0, 0], [0.04, 0], [0.036, 0.012], [0.026, 0.04], [0.012, 0.06], [0.008, 0.075], [0, 0.075]], bx, by, bzz, 12));
  }
  // deep burgundy curtains tied back at the two outer bays
  for (const sd of [-1, 1]) {
    const x0 = sd < 0 ? -HX + 0.02 : HX - 0.95, x1 = sd < 0 ? -HX + 0.95 : HX - 0.02;
    kit.add('veranda', 'curtain', tiedCurtain(x0, x1, 2.58, F + 0.02, 1.15, sd, HOF.pillars[0].z - 0.16));
    kit.add('veranda', 'brass', cylinder(0, x0, x1, 0, 0.012, 0.012, 6).rotateZ(-Math.PI / 2).translate(0, 2.58, HOF.pillars[0].z - 0.16));
    kit.add('veranda', 'kulluShawl', torus(sd * (HX - 0.12), 1.15, HOF.pillars[0].z - 0.16, 0.07, 0.016, Math.PI / 2));
  }
  // earthen pots with small snow-dusted deodars at the two front corners
  for (const id of ['planter_l', 'planter_r']) {
    const [x0, x1, z0, z1] = item(id).box, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    kit.add('veranda', 'ceramic', lathe([[0, 0], [0.15, 0], [0.2, 0.18], [0.22, 0.34], [0.2, 0.36], [0, 0.36]], x, 0, z, 16), '#a0603e');
    kit.add('veranda', 'stone', lathe([[0, 0], [0.19, 0], [0.19, 0.02], [0, 0.02]], x, 0.33, z, 14));
    for (let k = 0; k < 4; k++) {
      const r = 0.24 - k * 0.05, y0 = 0.42 + k * 0.17;
      kit.add('veranda', 'evergreen', lathe([[0, 0], [r, 0.05], [r * 0.4, 0.2], [0, 0.26]], x, y0, z, 9));
      kit.add('veranda', 'snow', lathe([[0, 0], [r * 0.55, 0.02], [r * 0.25, 0.13], [0, 0.17]], x + 0.01, y0 + 0.09, z - 0.01, 8), '#ffffff', false);
    }
    kit.add('veranda', 'timber', cylinder(x, 0.34, 0.45, z, 0.025, 0.02, 6));
  }
  // warm light spilling from the veranda onto the snow in front
  glowPools.push({ x: 0, y: 0.012, z: HZ + 1.1, size: 4.8, strength: 0.32 }, { x: -2.3, y: 0.012, z: HZ + 0.8, size: 2.6, strength: 0.28 }, { x: 2.3, y: 0.012, z: HZ + 0.8, size: 2.6, strength: 0.28 });
  // hanging lanterns along the veranda
  for (const l of LANTERNS.slice(0, 3)) lantern(l.x, l.y, l.z, true, l.scale, 'veranda');
  // rugs: room carpets and the veranda runner (fitted library rugs, UVs in metres from a corner) with fringes
  for (const r of HOF.rugs) {
    const g = block(0, r.w, 0, 0.012, 0, r.d);
    g.translate(-r.w / 2, F, -r.d / 2).rotateY((r.rot * Math.PI) / 180).translate(r.x, 0, r.z);
    kit.add(r.id === 'veranda_runner' ? 'veranda' : 'interior', r.material === 'rug-kashmiri-pile' ? 'rugPile' : 'rugDhurrie', g);
    for (const s of [-1, 1]) {
      // fringe along the two short ends (the rug's local x ends), lying on the floor
      const rot = (r.rot * Math.PI) / 180, ex = s * (r.w / 2 + 0.035);
      fringeFlat(r.d, r.x + Math.cos(rot) * ex, F + 0.004, r.z - Math.sin(rot) * ex, rot + Math.PI / 2);
    }
  }
  // floor pools under the hanging lanterns and on the tables come from glowPools; a soft dark shadow under furniture
  setBevel(0);
  return {
    parts: kit.merged(), cards, signs,
    lattices: { geometry: mergeQuads(latticeParts) }, fringes: mergeQuads(fringeParts),
    panes: { warm: mergeQuads(warmPanes), cool: mergeQuads(coolPanes) },
    flames, pools: glowPools, stats: { lanterns: LANTERNS.length }, books,
  };
}

function mergeQuads(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; });
  // three's merge utility via the kit would add colours; quads only need position, normal, uv
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const size = name === 'uv' ? 2 : 3;
    const total = parts.reduce((s, g) => s + g.getAttribute(name).count, 0);
    const arr = new Float32Array(total * size);
    let o = 0;
    for (const g of parts) { const a = g.getAttribute(name).array as Float32Array; arr.set(a, o); o += a.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.computeBoundingSphere();
  return out;
}
