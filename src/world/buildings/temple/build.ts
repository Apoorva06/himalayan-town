/**
 * Geometry of the pagoda temple, as a pure function of src/world/config/temple.ts (testable without a browser).
 *
 * Everything is merged into one geometry per material ("part"), so the whole temple draws in about a dozen calls.
 * UVs are in metres (the town's surface shader scales them by each material's tile size), except the carved
 * panels, which carry 0..1 UVs per panel face for their carving texture.
 * Each piece gets a vertex colour: small seeded tint changes give the hand-made variation between planks and stones.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BELL, CELLA, CONE, DIYA_STAND, DOOR, DRUMS, PLATFORM, POSTS, RAMP, ROOFS, STEPS, VERANDA, type Tier } from '../../config/temple';

export type Part =
  | 'white'     // whitewashed lime plaster: wall infill and plinth
  | 'timber'    // dark Kath-Kuni beams, posts, eave boards
  | 'roof'      // weathered deodar roof planks (takes snow)
  | 'soffit'    // underside of the roofs, dark
  | 'stone'     // dressed stone: platform walls, steps, ramp
  | 'paving'    // platform paving slabs
  | 'carved'    // carved timber bands (scroll carving, metre UVs)
  | 'panel'     // carved panels (rosettes, 0..1 UVs)
  | 'metal'     // dark metal cone
  | 'brass'     // finial, bell, lamp
  | 'dark';     // the dim shrine interior

export type Model = {
  parts: Partial<Record<Part, THREE.BufferGeometry>>;
  /** Turned wooden pendants (jhalar) under the front beams: instance matrices. */
  pendants: THREE.Matrix4[];
  /** A grey tint per pendant (1 = as is): turned by hand, aged unevenly. */
  pendantTints: number[];
  /** Hanging brass lanterns (front corner posts) and the bell: positions. */
  lanterns: THREE.Vector3[];
  bell: THREE.Vector3;
  /** The small oil lamp deep inside the shrine (its glow is seen through the open door). */
  lamp: THREE.Vector3;
  triangles: number;
};

/** Small seeded random numbers, so the temple looks the same every time. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A box whose UVs are in metres on every face (BoxGeometry gives 0..1 per face). */
export function box(w: number, h: number, d: number, metres = true): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (!metres) return g;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const size: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // px nx py ny pz nz
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, uv.getX(i) * size[f][0], uv.getY(i) * size[f][1]);
  }
  return g;
}

/** A flat rectangle facing +z with UVs in metres. */
function quad(w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  return g;
}

/** Rescales a cylinder's or lathe's 0..1 UVs to metres (around, along). */
function metresUV(g: THREE.BufferGeometry, around: number, along: number): THREE.BufferGeometry {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * along);
  return g;
}

class Kit {
  private pieces = new Map<Part, THREE.BufferGeometry[]>();
  private random: () => number;
  constructor(random: () => number) { this.random = random; }
  /** Adds a piece with a transform and a tint (grey value; 1 = untinted), jittered by `vary`. */
  add(part: Part, g: THREE.BufferGeometry, m: THREE.Matrix4, tint = 1, vary = 0) {
    const geo = g;
    geo.applyMatrix4(m);
    const n = geo.attributes.position.count;
    const t = tint * (1 + (this.random() - 0.5) * 2 * vary);
    const warm = 1 + (this.random() - 0.5) * vary * 0.4;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = t * warm; col[i * 3 + 1] = t; col[i * 3 + 2] = t / warm; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!geo.index) geo.setIndex([...Array(n).keys()]);
    if (!this.pieces.has(part)) this.pieces.set(part, []);
    this.pieces.get(part)!.push(geo);
  }
  merge(): Partial<Record<Part, THREE.BufferGeometry>> {
    const out: Partial<Record<Part, THREE.BufferGeometry>> = {};
    for (const [part, list] of this.pieces) {
      const merged = mergeGeometries(list, false);
      if (!merged) throw new Error(`could not merge ${part}`);
      merged.computeBoundingSphere();
      out[part] = merged;
      list.forEach((g) => g.dispose());
    }
    return out;
  }
}

const M = () => new THREE.Matrix4();
const at = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) =>
  M().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
const QUARTER = Math.PI / 2;
/** How far the shrine's inside surfaces sit in from its walls. */
const INSET = 0.12;
/** Rotation about y that turns the +z side to side k (0 +z front, 1 +x, 2 -z, 3 -x). */
const side = (k: number) => M().makeRotationY(k * QUARTER);

/* ---------- walls ---------- */

/**
 * One Kath-Kuni wall face of a square block (the +z face; turned for the others): timber beams (proud) alternating with
 * whitewashed infill, timber studs, and beam ends crossing at the corners on alternate courses.
 * `gaps` are x-ranges left open (with their y range), e.g. the door.
 */
function kathKuniFace(kit: Kit, rnd: () => number, k: number, half: number, thick: number, y0: number, y1: number,
  courses: { white: number; timber: number; plinth?: number; infill?: Part }, gaps: { x0: number; x1: number; y1: number }[] = []) {
  const R = side(k);
  const infill = courses.infill ?? 'white';
  const z = half - thick / 2;
  const segs = (from: number, to: number, y: number): [number, number][] => {
    let out: [number, number][] = [[from, to]];
    for (const g of gaps) if (y < g.y1) out = out.flatMap(([a, b]) => (g.x1 <= a || g.x0 >= b ? [[a, b]] : [[a, g.x0], [g.x1, b]].filter(([p, q]) => q - p > 0.01)) as [number, number][]);
    return out;
  };
  let y = y0, row = 0;
  if (courses.plinth) {
    for (const [a, b] of segs(-half - 0.08, half + 0.08, y + 0.01)) kit.add('white', box(b - a, courses.plinth, thick + 0.16), R.clone().multiply(at((a + b) / 2, y + courses.plinth / 2, z)), 0.96, 0.03);
    y += courses.plinth;
  }
  while (y < y1 - 0.01) {
    const timber = row % 2 === 0;
    const h = Math.min(timber ? courses.timber : courses.white, y1 - y);
    const ext = timber && row % 4 === 0 ? 0.16 : 0; // beams cross at the corners on alternate courses
    for (const [a, b] of segs(-half - ext, half + ext, y + h / 2)) {
      // beams on the side faces are 3 mm shallower top and bottom, so where two beams cross at a corner their top
      // faces are not in one plane (that flickers)
      const trim = k % 2 === 1 ? 0.003 : 0;
      if (timber) kit.add('timber', box(b - a, h - 2 * trim, thick + 0.05), R.clone().multiply(at((a + b) / 2, y + h / 2, z + 0.015)), 0.95, 0.12);
      else kit.add(infill, box(b - a, h, thick - 0.04), R.clone().multiply(at((a + b) / 2, y + h / 2, z - 0.02)), 1, 0.04);
    }
    y += h; row++;
  }
  // timber studs dividing the white panels
  const n = Math.max(2, Math.round((2 * half) / 1.9));
  for (let i = 0; i <= n; i++) {
    const x = -half + (2 * half * i) / n + (i === 0 ? 0.09 : i === n ? -0.09 : 0);
    const from = y0 + (courses.plinth ?? 0);
    if (gaps.some((g) => x > g.x0 - 0.1 && x < g.x1 + 0.1)) continue;
    kit.add('timber', box(0.17, y1 - from, 0.08), R.clone().multiply(at(x, (from + y1) / 2, half + 0.01)), 0.9, 0.1);
  }
  void rnd;
}

/* ---------- roofs ---------- */

/**
 * A hipped roof of long deodar planks, laid in two lapped courses down the slope, with hip caps, an eave board and a
 * dark soffit underneath. Planks on each face shorten towards the hips (their ends are covered by the hip caps).
 */
function hipRoof(kit: Kit, rnd: () => number, r: Tier & { topY: number }) {
  const { eave: E0, eaveY: y0, top: E1, topY: y1 } = r;
  const thick = 0.05;
  // soffit and the plank bed: four trapezoids
  for (const [part, lift] of [['soffit', -0.02], ['roof', 0.0]] as const) {
    const pos: number[] = [], uv: number[] = [];
    for (let k = 0; k < 4; k++) {
      const R = side(k);
      const v = [new THREE.Vector3(-E0, y0 + lift, E0), new THREE.Vector3(E0, y0 + lift, E0), new THREE.Vector3(E1, y1 + lift, E1), new THREE.Vector3(-E1, y1 + lift, E1)].map((p) => p.applyMatrix4(R));
      const slope = Math.hypot(E0 - E1, y1 - y0);
      const t = [[-E0, 0], [E0, 0], [E1, slope], [-E1, slope]];
      for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(v[i].x, v[i].y, v[i].z); uv.push(t[i][0], t[i][1]); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    kit.add(part, g, M(), part === 'roof' ? 0.55 : 1, 0);
  }
  const dy = y1 - y0, dz = E1 - E0;
  const L = Math.hypot(dy, dz);
  const angle = Math.atan2(dy, -dz);
  const normal = new THREE.Vector3(0, -dz / L, dy / L);
  const point = (s: number, t: number, lift: number) => new THREE.Vector3(s, y0 + dy * t, E0 + dz * t).addScaledVector(normal, lift);
  for (let k = 0; k < 4; k++) {
    const R = side(k);
    for (const [t0, t1, lift] of [[0, 0.56, 0.03], [0.5, 1.0, 0.075]] as const) {
      let s = -E0;
      while (s < E0) {
        const w = 0.22 + rnd() * 0.12;
        const c = s + w / 2;
        s += w;
        const tMax = Math.min(1, (E0 - Math.abs(c) - w / 2) / (E0 - E1));
        const a = t0 - (t0 === 0 ? 0.012 + rnd() * 0.01 : 0), b = Math.min(t1, tMax);
        if (b - a < 0.03) continue;
        const p0 = point(c, a, lift), p1 = point(c, b, lift);
        const len = p0.distanceTo(p1);
        const mid = p0.add(p1).multiplyScalar(0.5);
        const jitter = (rnd() - 0.5) * 0.012;
        kit.add('roof', box(w - 0.018, thick, len), R.clone().multiply(at(mid.x, mid.y, mid.z, jitter, angle)), 0.62 + rnd() * 0.22, 0.05);
      }
    }
    // eave board along the edge
    kit.add('timber', box(2 * E0 + 0.1, 0.2, 0.08), R.clone().multiply(at(0, y0 - 0.02, E0 + 0.02)), 0.75, 0.05);
    // hip cap: a timber ridge from the eave corner up to the top corner
    const c0 = new THREE.Vector3(E0, y0, E0), c1 = new THREE.Vector3(E1, y1, E1);
    const dir = c1.clone().sub(c0);
    const hipLen = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
    const mid = c0.add(c1).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.13, 0));
    const capM = M().compose(mid, q, new THREE.Vector3(1, 1, 1));
    // turn the cap about its own axis so its flat top faces up-and-out
    capM.multiply(M().makeRotationZ(Math.PI / 4));
    kit.add('roof', box(0.2, 0.2, hipLen + 0.25), R.clone().multiply(capM), 0.5, 0.05);
  }
}

/* ---------- carving and turned work ---------- */

function frame(kit: Kit, cx: number, y0: number, hw: number, top: number, w: number, depth: number, z: number, part: Part = 'carved') {
  kit.add(part, box(w, top - y0, depth), at(cx - hw - w / 2, (y0 + top) / 2, z));
  kit.add(part, box(w, top - y0, depth), at(cx + hw + w / 2, (y0 + top) / 2, z));
  kit.add(part, box(2 * hw + 2 * w, w, depth), at(cx, top + w / 2, z));
}

/** Lathe profile of a turned pendant (jhalar bead), hanging down from y = 0. */
export function pendantGeometry(): THREE.BufferGeometry {
  const pts = [[0.0, 0], [0.028, -0.01], [0.03, -0.05], [0.02, -0.07], [0.034, -0.1], [0.02, -0.13], [0.03, -0.16], [0.045, -0.2], [0.03, -0.25], [0.012, -0.29], [0.0, -0.31]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, 10);
}

/** Lathe profile of a temple bell (open at the bottom), about 0.36 m tall. */
export function bellGeometry(): THREE.BufferGeometry {
  const pts = [[0.0, 0.36], [0.035, 0.355], [0.05, 0.33], [0.06, 0.3], [0.1, 0.27], [0.12, 0.2], [0.13, 0.1], [0.155, 0.03], [0.17, 0.0], [0.16, 0.0]].reverse() // bottom to top, so the surface faces outwards
    .map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, 20);
}

/* ---------- the temple ---------- */

export function buildTemple(seed = 7): Model {
  const rnd = rng(seed);
  const kit = new Kit(rnd);
  const P = PLATFORM.height;
  const c = CELLA.half;

  // platform: stone retaining walls, a coping course and paving slabs
  const pw = PLATFORM.maxX - PLATFORM.minX, pd = PLATFORM.maxZ - PLATFORM.minZ;
  const pcx = (PLATFORM.maxX + PLATFORM.minX) / 2, pcz = (PLATFORM.maxZ + PLATFORM.minZ) / 2;
  kit.add('stone', box(pw, P + 0.3, pd), at(pcx, (P - 0.3) / 2 - 0.08, pcz), 0.95, 0.02);
  // coping: long dressed stones around the edge, slightly proud
  const coping = (x0: number, x1: number, z0: number, z1: number) => {
    const along = x1 - x0 > z1 - z0;
    const len = along ? x1 - x0 : z1 - z0;
    let s = 0;
    while (s < len - 0.05) {
      const l = Math.min(len - s, 0.7 + rnd() * 0.6);
      const m = s + l / 2;
      if (along) kit.add('stone', box(l - 0.02, 0.14, 0.5), at(x0 + m, P - 0.06, z0), 1.05, 0.08);
      else kit.add('stone', box(0.5, 0.14, l - 0.02), at(x0, P - 0.06, z0 + m), 1.05, 0.08);
      s += l;
    }
  };
  coping(PLATFORM.minX, -STEPS.halfWidth, PLATFORM.maxZ - 0.2, PLATFORM.maxZ - 0.2);
  coping(STEPS.halfWidth, PLATFORM.maxX, PLATFORM.maxZ - 0.2, PLATFORM.maxZ - 0.2);
  coping(PLATFORM.minX, PLATFORM.maxX, PLATFORM.minZ + 0.2, PLATFORM.minZ + 0.2);
  // the side runs stop short of the front and back runs, so no two stones overlap at the corners
  coping(PLATFORM.minX + 0.2, PLATFORM.minX + 0.2, PLATFORM.minZ + 0.45, PLATFORM.maxZ - 0.45);
  coping(PLATFORM.maxX - 0.2, PLATFORM.maxX - 0.2, PLATFORM.minZ + 0.45, RAMP.landingZ);
  coping(PLATFORM.maxX - 0.2, PLATFORM.maxX - 0.2, RAMP.topZ, PLATFORM.maxZ - 0.45);
  // paving: rows of slabs of varied length, leaving the shrine's footprint
  for (let z = PLATFORM.minZ + 0.45; z < PLATFORM.maxZ - 0.45; z += 0.8) {
    let x = PLATFORM.minX + 0.45 + rnd() * 0.3;
    while (x < PLATFORM.maxX - 0.45) {
      const l = Math.min(PLATFORM.maxX - 0.45 - x, 0.8 + rnd() * 0.7);
      const cx = x + l / 2, cz = z + 0.4;
      const settle = (rnd() - 0.5) * 0.008, tilt = (rnd() - 0.5) * 0.006, look = rnd();
      // most slabs within a few percent; one in eight weathered darker, one in ten paler and newer
      const tint = look < 0.125 ? 0.78 + rnd() * 0.06 : look > 0.9 ? 1.1 + rnd() * 0.05 : 0.9 + rnd() * 0.14;
      if (!(Math.abs(cx) < c + 0.1 && Math.abs(cz) < c + 0.1)) kit.add('paving', box(l - 0.03, 0.06, 0.77), at(cx, P + settle, cz, (rnd() - 0.5) * 0.012, tilt), tint, 0.07);
      x += l;
    }
  }
  // front steps: dressed treads in two or three stones each
  for (let i = 0; i < STEPS.count; i++) {
    const top = P - STEPS.riser * (i + 1);
    const z0 = PLATFORM.maxZ + STEPS.tread * i;
    let x = -STEPS.halfWidth;
    while (x < STEPS.halfWidth - 0.01) {
      const l = Math.min(STEPS.halfWidth - x, 1.2 + rnd() * 0.9);
      kit.add('stone', box(l - 0.02, top + 0.1, STEPS.tread + 0.04), at(x + l / 2, (top - 0.1) / 2, z0 + STEPS.tread / 2 + 0.02), 1.05 + rnd() * 0.1, 0.04);
      x += l;
    }
  }
  const sEnd = PLATFORM.maxZ + STEPS.tread * STEPS.count;
  for (const sx of [-1, 1]) kit.add('stone', box(0.22, P + 0.1, sEnd - PLATFORM.maxZ), at(sx * (STEPS.halfWidth + 0.11), (P - 0.1) / 2, (PLATFORM.maxZ + sEnd) / 2), 0.95, 0.04);
  // ramp along the east side, with a landing and a low parapet
  const r = RAMP, rw = r.maxX - r.minX, rl = r.bottomZ - r.topZ;
  const slope = Math.atan2(P, rl);
  kit.add('paving', box(rw, 0.12, Math.hypot(rl, P)), at((r.minX + r.maxX) / 2, P / 2 - 0.06, (r.topZ + r.bottomZ) / 2, 0, slope), 1, 0.03);
  kit.add('stone', box(rw, P + 0.2, r.topZ - r.landingZ), at((r.minX + r.maxX) / 2, (P - 0.2) / 2 - 0.01, (r.landingZ + r.topZ) / 2), 1, 0.03);
  kit.add('stone', box(r.maxX - r.minX + 0.1, P + 0.2, 0.2), at((r.minX + r.maxX) / 2, (P - 0.2) / 2, r.landingZ - 0.1), 0.95, 0.03);
  for (let i = 0; i < 12; i++) { // the parapet steps down with the ramp in short courses
    const z0 = r.landingZ - 0.2 + ((r.bottomZ - r.landingZ + 0.2) * i) / 12, z1 = r.landingZ - 0.2 + ((r.bottomZ - r.landingZ + 0.2) * (i + 1)) / 12;
    const g = Math.max(0, Math.min(P, (P * (r.bottomZ - z0)) / rl));
    kit.add('stone', box(r.parapet, g + 0.55, z1 - z0), at(r.maxX + r.parapet / 2, (g + 0.55) / 2, (z0 + z1) / 2), 1, 0.06);
  }

  // the shrine: Kath-Kuni walls on a whitewashed plinth; the front wall frames the carved doorway
  const doorOuter = DOOR.halfWidth + DOOR.frames * DOOR.frameWidth;
  const doorTop = P + DOOR.height + DOOR.frames * DOOR.frameRise + 0.55;
  for (let k = 0; k < 4; k++) {
    kathKuniFace(kit, rnd, k, c, CELLA.wall, P, CELLA.top, { white: 0.5, timber: 0.2, plinth: 0.75 }, k === 0 ? [{ x0: -doorOuter, x1: doorOuter, y1: doorTop }] : []);
  }
  // a dim room inside, seen through the door: inward-facing walls, floor and ceiling, set 12 cm in from the Kath-Kuni
  // walls so no two surfaces share a plane (shared planes flicker as the camera moves)
  const room = c - CELLA.wall - INSET, floorY = P + 0.02, ceilY = CELLA.top - 0.15, roomH = ceilY - floorY, midY = (floorY + ceilY) / 2;
  kit.add('dark', quad(2 * room, roomH), at(0, midY, -room));
  kit.add('dark', quad(2 * room, roomH), at(room, midY, 0, -QUARTER));
  kit.add('dark', quad(2 * room, roomH), at(-room, midY, 0, QUARTER));
  kit.add('dark', quad(2 * room, 2 * room), at(0, ceilY, 0, 0, QUARTER));
  kit.add('stone', quad(2 * room, 2 * room), at(0, floorY, 0, 0, -QUARTER), 0.5, 0);
  // the front wall's inside, around the door opening
  const hw0 = DOOR.halfWidth, side0 = room - hw0;
  for (const sx of [-1, 1]) kit.add('dark', quad(side0, roomH), at(sx * (hw0 + side0 / 2), midY, room, Math.PI));
  kit.add('dark', quad(2 * hw0, ceilY - (P + DOOR.height)), at(0, (ceilY + P + DOOR.height) / 2, room, Math.PI));
  // reveals: the wall's thickness around the doorway in dark timber, reaching back to (1 cm short of) the room's front
  const revealD = CELLA.wall + INSET - 0.01, zr = c - revealD / 2;
  for (const sx of [-1, 1]) kit.add('timber', box(doorOuter - DOOR.halfWidth, doorTop - P - 0.01, revealD), at(sx * (DOOR.halfWidth + doorOuter) / 2, (doorTop + P + 0.01) / 2, zr), 0.55, 0);
  kit.add('timber', box(2 * DOOR.halfWidth, doorTop - P - DOOR.height - 0.01, revealD), at(0, (doorTop + P + DOOR.height) / 2 - 0.005, zr), 0.55, 0);

  // carved doorway: four stepped frames, each a little further out, the innermost deepest
  const zf = c + 0.03;
  for (let i = 0; i < DOOR.frames; i++) {
    const hw = DOOR.halfWidth + i * DOOR.frameWidth;
    const top = P + DOOR.height + i * DOOR.frameRise;
    frame(kit, 0, P, hw, top, DOOR.frameWidth, 0.12 + 0.05 * (DOOR.frames - i), zf + 0.03 * (DOOR.frames - i));
  }
  // frieze of carved panels above the frames, then a projecting carved beam
  const fy = P + DOOR.height + DOOR.frames * DOOR.frameRise;
  const panels = 5, pwid = (2 * doorOuter) / panels;
  for (let i = 0; i < panels; i++) kit.add('panel', box(pwid - 0.04, 0.5, 0.12, false), at(-doorOuter + pwid * (i + 0.5), fy + 0.27, zf + 0.08));
  kit.add('carved', box(2 * doorOuter + 0.3, 0.16, 0.3), at(0, fy + 0.6, zf + 0.12));
  kit.add('timber', box(2 * doorOuter + 0.5, 0.12, 0.36), at(0, fy + 0.74, zf + 0.12), 0.8);
  // stone threshold and the two door leaves, open inwards
  kit.add('stone', box(2 * DOOR.halfWidth + 0.3, 0.14, 0.6), at(0, P + 0.07, c - 0.2), 1.1);
  for (const sx of [-1, 1]) {
    const leaf = box(DOOR.halfWidth, DOOR.height - 0.06, 0.07, false);
    leaf.translate(-sx * DOOR.halfWidth / 2, 0, 0); // hinge at the jamb
    const leafM = at(sx * DOOR.halfWidth, P + 0.14 + (DOOR.height - 0.06) / 2, c - 0.48, sx * 1.15);
    kit.add('panel', leaf, leafM.clone(), 0.85);
    // hand-beaten brass studs in rows, and a ring pull near the free edge
    const lh = DOOR.height - 0.06;
    for (const face of [-1, 1]) {
      for (let row = 0; row < 5; row++) for (const u of [0.22, 0.5, 0.78]) {
        const stud = new THREE.SphereGeometry(0.016, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(face * QUARTER);
        kit.add('brass', stud, leafM.clone().multiply(at(-sx * DOOR.halfWidth * u, -lh / 2 + lh * (0.12 + row * 0.19), face * 0.035)), 0.55, 0.15); // darkened by hands and lamp smoke
      }
      const ring = new THREE.TorusGeometry(0.045, 0.007, 5, 14);
      kit.add('brass', ring, leafM.clone().multiply(at(-sx * DOOR.halfWidth * 0.86, -0.02, face * 0.05)), 0.6);
    }
  }
  // small carved windows on the front wall, either side of the door
  for (const sx of [-1, 1]) {
    const x = sx * (doorOuter + (c - doorOuter) / 2);
    kit.add('dark', box(0.54, 0.6, 0.06), at(x, P + 1.64, c + 0.025));
    frame(kit, x, P + 1.32, 0.25, P + 1.96, 0.12, 0.1, c + 0.07);
    kit.add('carved', box(0.8, 0.12, 0.16), at(x, P + 1.28, c + 0.08));
    for (let i = -2; i <= 2; i++) kit.add('timber', box(0.035, 0.62, 0.035), at(x + i * 0.1, P + 1.65, c + 0.07), 0.7); // lattice bars
  }

  // veranda: posts on stone bases, carved brackets, a deep carved wall plate, and a carved frieze with pendants in front
  const h = VERANDA.half;
  for (const [x, z] of POSTS) {
    kit.add('stone', box(0.42, 0.22, 0.42), at(x, P + 0.11, z), 1.0, 0.05);
    kit.add('timber', box(VERANDA.post, VERANDA.postTop - P - 0.22, VERANDA.post), at(x, (VERANDA.postTop + P + 0.22) / 2, z), 0.85, 0.1);
    kit.add('carved', box(VERANDA.post + 0.05, 0.22, VERANDA.post + 0.05), at(x, P + 0.38, z), 0.9, 0.08); // carved collar
    // a two-step bracket capital, spreading along the wall plate
    const along = Math.abs(Math.abs(z) - h) < 0.01 && Math.abs(x) !== h ? 'x' : Math.abs(Math.abs(x) - h) < 0.01 && Math.abs(z) !== h ? 'z' : 'both';
    for (const [len, y] of [[0.55, VERANDA.postTop - 0.2], [0.95, VERANDA.postTop - 0.06]] as const) {
      if (along !== 'z') kit.add('carved', box(len, 0.14, 0.24), at(x, y, z));
      if (along !== 'x') kit.add('carved', box(0.24, 0.14, len), at(x, y, z));
    }
  }
  const plateH = VERANDA.plateTop - VERANDA.postTop;
  for (let k = 0; k < 4; k++) {
    const R = side(k);
    kit.add('timber', box(k % 2 === 0 ? 2 * h + 0.3 : 2 * h - 0.26, plateH, 0.26), R.clone().multiply(at(0, VERANDA.postTop + plateH / 2, h)), 0.8, 0.05);
    kit.add('carved', box(2 * h + 0.2, 0.2, 0.06), R.clone().multiply(at(0, VERANDA.postTop + plateH * 0.55, h + 0.15)), 1, 0);
    // tie beams from the posts back to the shrine wall
    for (const b of [-h, ...VERANDA.sidePosts, h]) kit.add('timber', box(0.16, 0.18, h - c), R.clone().multiply(at(b === -h || b === h ? b * 0.999 : b, VERANDA.postTop + 0.09, (h + c) / 2)), 0.75, 0.05);
  }
  const pendants: THREE.Matrix4[] = [];
  // each pendant turned by hand: a little longer or shorter, turned about its axis, hanging very slightly out of true
  const bead = (x: number, y: number, z: number, s: number) =>
    at(x, y, z, rnd() * Math.PI, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05).multiply(M().makeScale(s, s * (0.93 + rnd() * 0.12), s));
  // front frieze between the middle posts, over the approach to the door, with a row of turned pendants
  const fx0 = VERANDA.sidePosts[0], fx1 = VERANDA.sidePosts[1];
  // (raised so the pendants clear a visitor's head: their tips stay above 2 m)
  const frx0 = fx0 + 0.5, frx1 = fx1 - 0.5;
  kit.add('panel', box(frx1 - frx0, 0.3, 0.08, false), at(0, VERANDA.postTop - 0.2, h + 0.02));
  for (let x = frx0 + 0.1; x <= frx1 - 0.1 + 1e-6; x += 0.13) pendants.push(bead(x, VERANDA.postTop - 0.35, h + 0.02, 0.8));
  // and the same jhalar along the top of the doorway frieze
  for (let x = -doorOuter + 0.08; x <= doorOuter - 0.08 + 1e-6; x += 0.12) pendants.push(bead(x, fy + 0.02, zf + 0.16, 0.75));

  // the roofs, and the drums between them
  hipRoof(kit, rnd, ROOFS[0]);
  for (let k = 0; k < 4; k++) {
    kathKuniFace(kit, rnd, k, DRUMS[0].half, 0.4, DRUMS[0].from, ROOFS[1].eaveY + 0.78, { white: 0.36, timber: 0.18, infill: 'stone' });
  }
  hipRoof(kit, rnd, ROOFS[1]);
  // the gallery: a dark timber drum with slatted openings between corner posts and a carved rail
  const g = DRUMS[1];
  const gTop = ROOFS[2].eaveY + 0.5;
  for (let k = 0; k < 4; k++) {
    const R = side(k);
    kit.add('dark', box(2 * g.half - 0.5, gTop - g.from, 0.1), R.clone().multiply(at(0, (g.from + gTop) / 2, g.half - 0.25))); // ends tucked behind the corner posts
    const s0 = ROOFS[1].topY + 0.15, s1 = ROOFS[2].eaveY + 0.3; // slats run up under the top roof's overhang
    kit.add('timber', box(2 * g.half + 0.1, 0.16, 0.3), R.clone().multiply(at(0, ROOFS[1].topY + 0.08, g.half - 0.1)), 0.8);
    kit.add('carved', box(2 * g.half + 0.05, 0.14, 0.12), R.clone().multiply(at(0, s1 + 0.07, g.half - 0.06)));
    for (let x = -g.half + 0.12; x <= g.half - 0.12 + 1e-6; x += 0.17) {
      kit.add('timber', box(0.06, s1 - s0, 0.06), R.clone().multiply(at(x, (s0 + s1) / 2, g.half - 0.08)), 0.8, 0.1);
    }
    kit.add('timber', box(0.2, gTop - g.from, 0.2), R.clone().multiply(at(g.half - 0.1, (g.from + gTop) / 2, g.half - 0.1)), 0.75);
  }
  hipRoof(kit, rnd, ROOFS[2]);
  kit.add('roof', box(2 * ROOFS[2].top + 0.2, 0.12, 2 * ROOFS[2].top + 0.2), at(0, ROOFS[2].topY + 0.02, 0), 0.5); // cap under the cone

  // the metal cone: a dark collar, a flared cone with standing seams, and a brass finial (kalash)
  const cn = CONE;
  kit.add('timber', new THREE.CylinderGeometry(cn.collarR, cn.collarR + 0.05, cn.collarTo - cn.collarFrom, 24), at(0, (cn.collarFrom + cn.collarTo) / 2, 0), 0.6);
  const coneProfile: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    // slightly concave: wide flared lip, steepening to the top
    const rad = cn.baseR * (1 - t) ** 1.25 + 0.06 * (1 - t);
    coneProfile.push(new THREE.Vector2(Math.max(0.05, rad), cn.collarTo - 0.05 + cn.height * t));
  }
  coneProfile.unshift(new THREE.Vector2(cn.collarR, cn.collarTo - 0.05));
  kit.add('metal', new THREE.LatheGeometry(coneProfile, 32), M(), 1);
  const coneAt = (t: number) => new THREE.Vector2(Math.max(0.05, cn.baseR * (1 - t) ** 1.25 + 0.06 * (1 - t)), cn.collarTo - 0.05 + cn.height * t);
  for (let i = 0; i < 16; i++) { // standing seams, following the cone's curve in short pieces
    const a = (i / 16) * Math.PI * 2;
    for (let k = 0; k < 6; k++) {
      const p0 = coneAt(0.02 + k * 0.15), p1 = coneAt(0.02 + (k + 1) * 0.15);
      const v0 = new THREE.Vector3(p0.x + 0.01, p0.y, 0), v1 = new THREE.Vector3(p1.x + 0.01, p1.y, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v1.clone().sub(v0).normalize());
      const m = M().makeRotationY(a).multiply(M().compose(v0.clone().add(v1).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
      kit.add('metal', box(0.035, v0.distanceTo(v1) + 0.01, 0.035), m, 0.85);
    }
  }
  const fin = [[0.0, 0], [0.16, 0.02], [0.18, 0.12], [0.07, 0.22], [0.07, 0.28], [0.2, 0.42], [0.24, 0.55], [0.18, 0.68], [0.06, 0.74], [0.08, 0.8], [0.05, 0.92], [0.02, 1.05], [0.0, cn.finial]]
    .map(([rr, y]) => new THREE.Vector2(rr, y));
  kit.add('brass', new THREE.LatheGeometry(fin, 16), at(0, cn.collarTo + cn.height - 0.12, 0), 1);

  // a small oil lamp on a stone ledge at the back of the shrine
  const lamp = new THREE.Vector3(0, P + 0.75, -c + CELLA.wall + 0.45);
  kit.add('stone', box(0.9, 0.7, 0.5), at(0, P + 0.35, lamp.z - 0.05), 0.6);
  kit.add('brass', new THREE.LatheGeometry([[0.0, 0], [0.09, 0.01], [0.1, 0.04], [0.06, 0.05], [0.0, 0.05]].map(([rr, y]) => new THREE.Vector2(rr, y)), 12), at(lamp.x, lamp.y - 0.05, lamp.z), 1);

  // a stone diya stand in the courtyard: base, octagonal shaft, a dish with a brass plate and five small brass diyas
  const d = DIYA_STAND;
  kit.add('stone', box(d.base, 0.12, d.base), at(d.x, P + 0.06, d.z), 0.95, 0.04);
  kit.add('stone', metresUV(new THREE.CylinderGeometry(0.1, 0.13, 0.7, 8), 0.75, 0.7), at(d.x, P + 0.47, d.z, rnd()), 1.0, 0.04);
  kit.add('carved', new THREE.CylinderGeometry(0.135, 0.135, 0.08, 8), at(d.x, P + 0.3, d.z), 0.9); // a carved band
  kit.add('stone', metresUV(new THREE.CylinderGeometry(0.27, 0.12, 0.1, 12), 1.6, 0.2), at(d.x, P + 0.87, d.z), 1.05, 0.03);
  kit.add('brass', new THREE.CylinderGeometry(0.23, 0.22, 0.015, 18), at(d.x, d.topY - 0.0065, d.z), 0.55);
  const diya = () => new THREE.LatheGeometry([[0.0, 0], [0.03, 0.002], [0.042, 0.016], [0.048, 0.03], [0.04, 0.028], [0.0, 0.02]].map(([rr, y]) => new THREE.Vector2(rr, y)), 10);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    kit.add('brass', diya(), at(d.x + Math.cos(a) * 0.15, d.topY, d.z + Math.sin(a) * 0.15), 0.5 + rnd() * 0.15);
  }
  kit.add('brass', diya(), at(d.x, d.topY, d.z), 0.6);

  const parts = kit.merge();
  const triangles = Object.values(parts).reduce((s, gg) => s + (gg!.index ? gg!.index.count / 3 : gg!.attributes.position.count / 3), 0);
  return {
    parts,
    pendants,
    pendantTints: pendants.map(() => 0.78 + rnd() * 0.3),
    lanterns: [new THREE.Vector3(-h, VERANDA.postTop - 0.25, h), new THREE.Vector3(h, VERANDA.postTop - 0.25, h)],
    bell: new THREE.Vector3(BELL.x, BELL.hangY, BELL.z),
    lamp,
    triangles: triangles + pendants.length * 200,
  };
}
