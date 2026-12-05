/**
 * The Whispering Garden's geometry, built in code (own work): hand-varied benches, the storyteller's chair, boulders,
 * the dry-stone edge, lanterns and small details. Everything is bucketed by material and merged, so the whole garden is
 * one draw call per material; boulders, edge stones, lanterns, footprints and glows are instanced.
 * UVs are in metres (box projection) because the shared library materials tile by `tileMetres`.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../../seeded';
import { DEG, type GardenConfig, type Lantern, type ResolvedGarden, type Seat } from '../../config/whisperingGarden';

export type MatKey = 'weathered' | 'bark' | 'walnut' | 'slate' | 'snow' | 'wool' | 'shawl' | 'iron' | 'enamel' | 'deodar';
export type Buckets = Partial<Record<MatKey, THREE.BufferGeometry[]>>;

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();

/** Box-projected UVs in metres (after the part is placed, so the grain runs along the longest side of a plank). */
export function metricUV(g: THREE.BufferGeometry, scale = 1): THREE.BufferGeometry {
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Keeps position, normal and uv only, non-indexed (so every part merges with every other). */
function clean(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(k)) out.deleteAttribute(k);
  return out;
}

/** Places a part (position, Euler rotation, optional scale) and gives it metric UVs. */
export function place(g: THREE.BufferGeometry, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]): THREE.BufferGeometry {
  M.compose(V.set(...pos), Q.setFromEuler(E.set(...rot)), S.set(...scale));
  g.applyMatrix4(M);
  return metricUV(clean(g));
}

/** A soft snow cushion: a subdivided box whose top is domed and whose edges roll over (the snow on roofs and armrests). */
export function pillow(w: number, h: number, d: number, seed = 1, sag = 0.5): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, 8, 2, 4);
  const p = g.getAttribute('position'), r = seeded(seed * 97 + 13);
  const bumps = [r(), r(), r()].map((v) => v * 6);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2), z = p.getZ(i) / (d / 2), y = p.getY(i);
    const edge = (1 - Math.pow(Math.abs(x), 6)) * (1 - Math.pow(Math.abs(z), 4));
    if (y > 0) p.setY(i, y * (0.25 + 0.75 * Math.max(0, edge)) + 0.012 * Math.sin(x * 3 + bumps[0]) * Math.cos(z * 2 + bumps[1]));
    // the bottom hugs what it lies on, the sides bulge out a little (overhang) and droop at the ends
    p.setX(i, p.getX(i) * (1 + 0.04 * (y > 0 ? 1 : 0)));
    if (Math.abs(x) > 0.9) p.setY(i, p.getY(i) - h * sag * 0.3 * (Math.abs(x) - 0.9) * 10);
  }
  g.computeVertexNormals();
  return g;
}

/** A rounded, irregular boulder (unit radius, base at y 0), with an optionally flattened top for sitting. */
export function boulder(seed: number, detail = 3, flatTop = 0.42): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position'), r = seeded(seed * 131 + 7);
  const f = [r() * 3 + 1, r() * 3 + 1, r() * 3 + 1], ph = [r() * 6, r() * 6, r() * 6];
  for (let i = 0; i < p.count; i++) {
    V.set(p.getX(i), p.getY(i), p.getZ(i));
    const n = 1 + 0.12 * Math.sin(V.x * f[0] + ph[0]) * Math.cos(V.z * f[1] + ph[1]) + 0.06 * Math.sin(V.y * f[2] * 2 + ph[2]);
    V.multiplyScalar(n);
    V.y *= 0.62;
    if (V.y > flatTop * 0.62) V.y = flatTop * 0.62 + (V.y - flatTop * 0.62) * 0.18; // worn flat seat
    p.setXYZ(i, V.x, V.y + 0.5, V.z);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  const b = g.boundingBox!;
  g.translate(0, -b.min.y - 0.04, 0); // sunk 4 cm into the snow
  g.scale(1 / ((b.max.x - b.min.x) / 2), 1 / (b.max.y - b.min.y), 1 / ((b.max.z - b.min.z) / 2)); // unit: 2 wide, 1 high
  g.computeVertexNormals();
  // moss low on the shaded side, lichen-pale on top (vertex colours multiply the library stone)
  const c = new Float32Array(p.count * 3), n2 = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const low = 1 - Math.min(1, p.getY(i) * 1.6), north = Math.max(0, -n2.getZ(i)) * 0.6 + Math.max(0, -n2.getX(i)) * 0.25;
    const moss = Math.min(1, Math.max(0, low * 0.7 + north * 0.6 - 0.25 + 0.2 * Math.sin(p.getX(i) * 9 + seed)));
    c.set([1 - 0.42 * moss, 1 - 0.22 * moss, 1 - 0.5 * moss], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return metricUV(g, 0.6);
}

/** A cloth strip laid along a profile in a vertical plane (y, z), `width` along x: blankets and the shawl. */
export function drape(profile: [number, number][], width: number, seed = 1, segs = 10): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(profile.map(([y, z]) => new THREE.Vector3(0, y, z)));
  const n = profile.length * 6, pts = curve.getSpacedPoints(n), r = seeded(seed * 53 + 5);
  const ph = r() * 6, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= segs; j++) {
    const u = j / segs - 0.5, t = i / n;
    // soft folds across the width, growing towards the hanging ends
    const fold = 0.014 * Math.sin(u * 14 + ph + t * 5) * (0.4 + Math.abs(t - 0.5) * 1.6);
    pos.push(u * width * (1 + 0.04 * Math.sin(t * 9 + ph)), pts[i].y + fold * 0.4, pts[i].z + fold);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < segs; j++) {
    const a = i * (segs + 1) + j, b = a + segs + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // UVs along the cloth (so the Gaddi check and the shawl border run straight)
  const uv = new Float32Array((n + 1) * (segs + 1) * 2);
  let len = 0;
  for (let i = 0; i <= n; i++) {
    if (i) len += pts[i].distanceTo(pts[i - 1]);
    for (let j = 0; j <= segs; j++) { uv[(i * (segs + 1) + j) * 2] = (j / segs) * width; uv[(i * (segs + 1) + j) * 2 + 1] = len; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g.toNonIndexed();
}

/** A turned leg or finial (lathe), height h, base at y 0. */
function turned(h: number, r: number, seed: number): THREE.BufferGeometry {
  const rr = seeded(seed), pts: THREE.Vector2[] = [];
  const prof = [[1, 0], [1.1, 0.06], [0.75, 0.12], [0.8, 0.45], [1.15, 0.52], [0.7, 0.6], [0.78, 0.9], [1.05, 0.95], [0.9, 1]];
  for (const [k, t] of prof) pts.push(new THREE.Vector2(r * k * (0.96 + rr() * 0.08), h * t));
  return new THREE.LatheGeometry(pts, 8);
}

const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** Adds `g`, placed in the seat's frame, to a bucket. */
function add(b: Buckets, key: MatKey, g: THREE.BufferGeometry) { (b[key] ??= []).push(g); }

/** A rough deodar board: slightly out of true (twist and sag), as a hand-built bench is. */
function board(w: number, h: number, d: number, pos: [number, number, number], r: () => number, rot: [number, number, number] = [0, 0, 0]) {
  return place(B(w * (0.98 + r() * 0.04), h, d * (0.96 + r() * 0.08)), pos, [rot[0] + (r() - 0.5) * 0.02, rot[1] + (r() - 0.5) * 0.03, rot[2] + (r() - 0.5) * 0.015]);
}

/** One bench in its own frame (centre on the ground, length along x, front +z, seat 0.45 m). */
export function benchParts(seat: Seat, seed: number): Buckets {
  const b: Buckets = {}, r = seeded(seed * 7919 + 3), L = seat.length ?? 1.5, H = 0.45;
  const style = seat.style ?? 'plank_back';
  if (style === 'log') {
    // a split deodar log on two stumps, bark below, worn flat on top
    const log = new THREE.CylinderGeometry(0.19, 0.2, L, 14, 1);
    add(b, 'bark', place(log, [0, H - 0.07, 0], [0, 0, Math.PI / 2], [1, 1, 0.75]));
    add(b, 'weathered', place(B(L - 0.04, 0.02, 0.24), [0, H + 0.005, 0.01], [0, 0.01, 0]));
    for (const s of [-1, 1]) add(b, 'bark', place(new THREE.CylinderGeometry(0.15, 0.17, 0.32, 10), [s * (L / 2 - 0.28 - r() * 0.05), 0.16, (r() - 0.5) * 0.04]));
    for (const s of [-1, 1]) add(b, 'snow', place(pillow(0.22, 0.05, 0.26, seed + s), [s * (L / 2 - 0.1), H + 0.03, 0], [0, 0, 0]));
    return b;
  }
  // seat: three planks with uneven gaps, on two bearers and four legs
  const gaps = [-0.145 - r() * 0.01, 0, 0.142 + r() * 0.012];
  for (const z of gaps) add(b, 'weathered', board(L, 0.045, 0.13, [0, H - 0.02, z], r));
  for (const s of [-1, 1]) {
    const x = s * (L / 2 - 0.16);
    add(b, 'weathered', board(0.08, 0.07, 0.44, [x, H - 0.08, 0], r));
    for (const zz of [-0.17, 0.17]) add(b, 'weathered', board(0.075, H - 0.1, 0.075, [x, (H - 0.1) / 2, zz], r));
    add(b, 'weathered', board(0.05, 0.05, 0.36, [x, 0.12, 0], r)); // low stretcher
  }
  if (style === 'slate_roof') {
    // two back posts carry a small mono-pitch slate roof on brackets; a backrest of two rails
    const postH = 1.95 + r() * 0.06;
    for (const s of [-1, 1]) {
      const x = s * (L / 2 - 0.05);
      add(b, 'weathered', board(0.09, postH, 0.09, [x, postH / 2, -0.24], r));
      add(b, 'weathered', place(B(0.07, 0.07, 0.72), [x, postH - 0.02, 0.05], [-0.1, 0, 0]));            // roof beam
      add(b, 'weathered', place(B(0.05, 0.05, 0.42), [x, postH - 0.2, -0.08], [0.75, 0, 0]));            // bracket
    }
    for (const y of [0.66, 0.86]) add(b, 'weathered', board(L, 0.09, 0.04, [0, y, -0.23], r, [0.12, 0, 0]));
    const rw = L + 0.42, rd = 0.98, ry = postH + 0.1;
    add(b, 'weathered', place(B(rw, 0.025, rd), [0, ry - 0.03, 0.06], [-0.2, 0, 0]));                    // boarding
    add(b, 'slate', place(B(rw + 0.04, 0.035, rd + 0.04), [0, ry, 0.06], [-0.2, 0, 0]));
    add(b, 'snow', place(pillow(rw - 0.02, 0.11, rd - 0.06, seed, 0.7), [0, ry + 0.06, 0.07], [-0.2, 0, 0]));
    add(b, 'deodar', place(B(rw + 0.06, 0.07, 0.06), [0, ry - 0.07, 0.06 + Math.cos(0.2) * rd / 2], [0, 0, 0])); // carved fascia
    return b;
  }
  if (style === 'carved_back') {
    // a tall back of five boards and an arched, pierced crest rail; arms with snow
    const backH = 1.2 + r() * 0.05;
    for (const s of [-1, 1]) add(b, 'weathered', board(0.08, backH, 0.08, [s * (L / 2 - 0.05), backH / 2, -0.22], r));
    for (let i = 0; i < 5; i++) {
      const x = -L / 2 + 0.24 + i * ((L - 0.48) / 4);
      add(b, 'weathered', board(0.15 + r() * 0.02, backH - 0.62, 0.025, [x, H + (backH - 0.62) / 2 + 0.06, -0.225], r, [0.08, 0, 0]));
    }
    const crest = new THREE.Shape();
    const cw = L - 0.12;
    crest.moveTo(-cw / 2, 0); crest.lineTo(cw / 2, 0); crest.lineTo(cw / 2, 0.14);
    crest.quadraticCurveTo(cw / 4, 0.17, 0, 0.3); crest.quadraticCurveTo(-cw / 4, 0.17, -cw / 2, 0.14); crest.lineTo(-cw / 2, 0);
    for (const hx of [-cw / 3, 0, cw / 3]) {
      const hole = new THREE.Path(), hy = hx === 0 ? 0.14 : 0.085, hr = hx === 0 ? 0.055 : 0.035;
      // pierced rosettes: an eight-pointed cut-out
      for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2, rr = k % 2 ? hr * 0.55 : hr; const px = hx + Math.cos(a) * rr, py = hy + Math.sin(a) * rr; if (k) hole.lineTo(px, py); else hole.moveTo(px, py); }
      crest.holes.push(hole);
    }
    const crestG = new THREE.ExtrudeGeometry(crest, { depth: 0.035, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 6 });
    add(b, 'deodar', place(crestG, [0, backH - 0.2, -0.245]));
    add(b, 'snow', place(pillow(cw * 0.5, 0.035, 0.07, seed + 4, 0.8), [0, backH + 0.11, -0.228]));
    for (const s of [-1, 1]) {
      const x = s * (L / 2 - 0.02);
      add(b, 'weathered', board(0.065, 0.24, 0.065, [x, H + 0.12, 0.17], r));
      add(b, 'weathered', board(0.08, 0.045, 0.5, [x, H + 0.26, -0.02], r));
      add(b, 'snow', place(pillow(0.1, 0.045, 0.46, seed + s * 3, 0.4), [x, H + 0.3, -0.03]));
    }
    return b;
  }
  // plank_back: two back rails on short posts, arms with snow
  const backH = 0.86 + r() * 0.04;
  for (const s of [-1, 1]) {
    const x = s * (L / 2 - 0.04);
    add(b, 'weathered', board(0.075, backH, 0.075, [x, backH / 2, -0.2], r));
    add(b, 'weathered', board(0.065, 0.24, 0.065, [x, H + 0.12, 0.18], r));
    add(b, 'weathered', board(0.09, 0.045, 0.48, [x, H + 0.25, -0.01], r));
    add(b, 'snow', place(pillow(0.11, 0.05, 0.44, seed + s, 0.4), [x, H + 0.295, -0.02]));
  }
  for (const y of [0.64, 0.8]) add(b, 'weathered', board(L - 0.04, 0.11, 0.035, [0, y, -0.22], r, [0.1, 0, 0]));
  add(b, 'snow', place(pillow(L - 0.25, 0.03, 0.05, seed + 9, 0.6), [0.05, 0.875, -0.225]));
  return b;
}

/** The storyteller's chair (own frame, front +z): carved walnut, turned legs, a pierced back splat and a crest. */
export function chairParts(seed: number, shawl: boolean): Buckets {
  const b: Buckets = {}, r = seeded(seed), W = 0.56, D = 0.5, H = 0.47;
  add(b, 'walnut', place(B(W, 0.05, D), [0, H, 0]));
  add(b, 'walnut', place(B(W + 0.03, 0.03, D + 0.03), [0, H - 0.035, 0]));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    if (z < 0) continue;
    add(b, 'walnut', place(turned(H - 0.05, 0.03, seed + x * 3), [x * (W / 2 - 0.04), 0, z * (D / 2 - 0.04)]));
  }
  // back posts run from the floor to above the crest, with turned finials
  const backH = 1.32;
  for (const s of [-1, 1]) {
    add(b, 'walnut', place(B(0.055, backH, 0.055), [s * (W / 2 - 0.035), backH / 2, -(D / 2 - 0.035)], [-0.06, 0, 0]));
    add(b, 'walnut', place(new THREE.SphereGeometry(0.038, 10, 8), [s * (W / 2 - 0.035), backH + 0.03, -(D / 2 - 0.035) - 0.04]));
    // arms on turned supports
    add(b, 'walnut', place(turned(0.22, 0.02, seed + s), [s * (W / 2 - 0.03), H + 0.01, D / 2 - 0.06]));
    add(b, 'walnut', place(B(0.065, 0.035, D + 0.04), [s * (W / 2 - 0.02), H + 0.245, 0.01]));
  }
  for (const y of [0.16]) for (const s of [-1, 1]) add(b, 'walnut', place(B(0.03, 0.03, D - 0.08), [s * (W / 2 - 0.04), y, 0]));
  const splat = new THREE.Shape(), sw = 0.3;
  splat.moveTo(-sw / 2, 0); splat.lineTo(sw / 2, 0); splat.quadraticCurveTo(sw / 2 + 0.04, 0.3, sw / 2 - 0.02, 0.55);
  splat.lineTo(-sw / 2 + 0.02, 0.55); splat.quadraticCurveTo(-sw / 2 - 0.04, 0.3, -sw / 2, 0);
  const lotus = new THREE.Path();
  for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2, rr = 0.06 + 0.035 * Math.abs(Math.cos(a * 2.5)); const px = Math.cos(a) * rr * 0.8, py = 0.33 + Math.sin(a) * rr; if (k) lotus.lineTo(px, py); else lotus.moveTo(px, py); }
  splat.holes.push(lotus);
  const diamond = new THREE.Path([new THREE.Vector2(0, 0.08), new THREE.Vector2(0.04, 0.14), new THREE.Vector2(0, 0.2), new THREE.Vector2(-0.04, 0.14)]);
  splat.holes.push(diamond);
  add(b, 'walnut', place(new THREE.ExtrudeGeometry(splat, { depth: 0.022, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1, curveSegments: 8 }), [0, H + 0.1, -(D / 2 - 0.03)], [-0.06, 0, 0]));
  const crest = new THREE.Shape(), cw = W - 0.02;
  crest.moveTo(-cw / 2, 0); crest.lineTo(cw / 2, 0); crest.lineTo(cw / 2, 0.08); crest.quadraticCurveTo(0.12, 0.1, 0, 0.2); crest.quadraticCurveTo(-0.12, 0.1, -cw / 2, 0.08); crest.lineTo(-cw / 2, 0);
  add(b, 'walnut', place(new THREE.ExtrudeGeometry(crest, { depth: 0.04, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 8 }), [0, backH - 0.12, -(D / 2 - 0.01) - 0.05], [-0.06, 0, 0]));
  void r;
  if (shawl) {
    // a Kullu shawl folded over the crest: down the back, over the top, a short fall in front
    const zb = -0.27; // the crest's mid-depth
    add(b, 'shawl', place(drape([[0.72, zb - 0.085], [1.1, zb - 0.075], [1.37, zb - 0.045], [1.44, zb + 0.01], [1.39, zb + 0.07], [1.2, zb + 0.095], [1.04, zb + 0.105]], 0.4, seed), [0.03, 0, 0], [0, 0.03, 0]));
  }
  return b;
}

/** Folded woollen blanket (a soft slab, own frame, base at y 0). */
export function foldedBlanket(seed: number): THREE.BufferGeometry {
  return place(pillow(0.42, 0.075, 0.32, seed, 0.15), [0, 0.035, 0], [0, 0, 0]);
}

/** Blanket draped over a bench's backrest (bench frame): behind the back, over the rail, onto the seat. */
export function drapedBlanket(seed: number, x: number): THREE.BufferGeometry {
  return place(drape([[0.5, -0.36], [0.78, -0.32], [0.93, -0.25], [0.9, -0.19], [0.66, -0.17], [0.47, -0.12], [0.46, 0.05], [0.44, 0.16], [0.3, 0.22]], 0.62, seed), [x, 0.01, 0]);
}

/* ---------- lanterns ---------- */

/** One lantern, origin at its base (0.36 m tall): iron frame parts and the glowing pane. */
export function lanternGeometry(): { frame: THREE.BufferGeometry; pane: THREE.BufferGeometry; handleTop: number } {
  const f: THREE.BufferGeometry[] = [];
  f.push(place(B(0.15, 0.02, 0.15), [0, 0.01, 0]));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.push(place(B(0.012, 0.21, 0.012), [x * 0.065, 0.125, z * 0.065]));
  for (const y of [0.03, 0.225]) f.push(place(B(0.145, 0.012, 0.145), [0, y, 0]));
  f.push(place(new THREE.ConeGeometry(0.115, 0.08, 4, 1), [0, 0.27, 0], [0, Math.PI / 4, 0]));
  f.push(place(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 6), [0, 0.32, 0]));
  f.push(place(new THREE.TorusGeometry(0.03, 0.005, 4, 10), [0, 0.355, 0]));
  const frame = mergeGeometries(f)!;
  const pane = place(B(0.118, 0.19, 0.118), [0, 0.13, 0]);
  return { frame, pane, handleTop: 0.385 };
}

/** Where a lantern hangs or stands (local): the lantern base position and the mount's own parts. */
export function lanternPose(l: Lantern): { x: number; y: number; z: number; rot: number } {
  const rot = l.rot * DEG, fx = Math.sin(rot), fz = Math.cos(rot);
  if (l.mount === 'crook') return { x: l.x + fx * 0.42, y: l.height - 0.12 - 0.385, z: l.z + fz * 0.42, rot };
  if (l.mount === 'post') return { x: l.x + fx * 0.32, y: l.height - 0.04 - 0.385, z: l.z + fz * 0.32, rot };
  return { x: l.x, y: l.height, z: l.z, rot };
}

/** The mounts: a crooked deodar pole with a hook, a post with an iron arm, a little stone pillar (boulders, instanced). */
export function lanternMounts(lanterns: Lantern[]): { buckets: Buckets; pillars: { x: number; z: number; y: number; s: [number, number, number]; rot: number }[] } {
  const b: Buckets = {}, pillars: { x: number; z: number; y: number; s: [number, number, number]; rot: number }[] = [];
  lanterns.forEach((l, i) => {
    const rot = l.rot * DEG, fx = Math.sin(rot), fz = Math.cos(rot);
    if (l.mount === 'crook') {
      const top = l.height;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(l.x, 0, l.z), new THREE.Vector3(l.x + 0.03, top * 0.5, l.z - 0.02), new THREE.Vector3(l.x - 0.01, top - 0.15, l.z),
        new THREE.Vector3(l.x + fx * 0.2, top + 0.04, l.z + fz * 0.2), new THREE.Vector3(l.x + fx * 0.42, top - 0.06, l.z + fz * 0.42)]);
      add(b, 'bark', metricUV(clean(new THREE.TubeGeometry(curve, 24, 0.035, 6, false))));
      add(b, 'iron', place(B(0.006, 0.07, 0.006), [l.x + fx * 0.42, top - 0.1, l.z + fz * 0.42]));
    } else if (l.mount === 'post') {
      add(b, 'weathered', place(B(0.095, l.height, 0.095), [l.x, l.height / 2, l.z], [0, rot + 0.1, 0]));
      add(b, 'weathered', place(B(0.1, 0.03, 0.1), [l.x, l.height + 0.015, l.z], [0, rot + 0.1, 0]));
      add(b, 'snow', place(pillow(0.11, 0.04, 0.11, i), [l.x, l.height + 0.045, l.z]));
      add(b, 'iron', place(B(0.018, 0.018, 0.36), [l.x + fx * 0.18, l.height - 0.04, l.z + fz * 0.18], [0, rot, 0]));
      add(b, 'iron', place(B(0.012, 0.012, 0.22), [l.x + fx * 0.1, l.height - 0.13, l.z + fz * 0.1], [0.8, rot, 0]));
    } else if (l.mount === 'stone') {
      // a low cairn: a broad base stone and a flatter one on top
      pillars.push({ x: l.x, z: l.z, y: 0, s: [0.42, 0.34, 0.36], rot });
      pillars.push({ x: l.x + 0.03, z: l.z - 0.02, y: 0.31, s: [0.3, l.height - 0.31, 0.26], rot: rot + 1.3 });
    }
  });
  return { buckets: b, pillars };
}

/* ---------- edge, footprints, ground ---------- */

/** Dry-stone edge: stone instances in two courses along the arc, and the snow cap's geometry. */
export function edgeStones(cfg: GardenConfig): { stones: THREE.Matrix4[]; cap: THREE.BufferGeometry } {
  const e = cfg.edge, r = seeded(e.seed), stones: THREE.Matrix4[] = [];
  const a0 = e.fromDeg * DEG, a1 = e.toDeg * DEG, arc = (a1 - a0) * e.radius;
  const courses = [{ y: 0, h: 0.22 }, { y: 0.21, h: 0.2 }, { y: 0.39, h: 0.08 }];
  courses.forEach((c, ci) => {
    let s = ci === 1 ? 0.18 : 0;
    while (s < arc) {
      const len = 0.28 + r() * 0.2, a = a0 + ((s + len / 2) / arc) * (a1 - a0), rad = e.radius + (r() - 0.5) * 0.08;
      if (ci === 2 && r() < 0.55) { s += len; continue; } // the top course is gappy: coping stones here and there
      const x = e.centre[0] + rad * Math.sin(a), z = e.centre[1] + rad * Math.cos(a);
      const h = c.h * (0.85 + r() * 0.3), d = e.width * (0.8 + r() * 0.25);
      M.compose(V.set(x, c.y - 0.02, z), Q.setFromEuler(E.set((r() - 0.5) * 0.12, a + (r() - 0.5) * 0.2, (r() - 0.5) * 0.12)), S.set(len / 2, h, d / 2));
      stones.push(M.clone());
      s += len * (0.9 + r() * 0.08);
    }
  });
  // snow cap: a pillowed strip along the top
  const n = 64, m = 7, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (i / n) * (a1 - a0), end = Math.min(1, Math.min(i, n - i) / 4);
    for (let j = 0; j <= m; j++) {
      const u = (j / m) * 2 - 1, rad = e.radius + u * e.width * 0.55;
      const h = 0.08 * end * Math.pow(Math.max(0, 1 - u * u), 0.6) * (0.75 + 0.25 * Math.sin(i * 1.7 + j)) + (Math.abs(u) > 0.98 ? -0.03 : 0);
      pos.push(e.centre[0] + rad * Math.sin(a), e.height - 0.03 + h, e.centre[1] + rad * Math.cos(a));
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = i * (m + 1) + j, q = p + m + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cap.setIndex(idx);
  cap.computeVertexNormals();
  return { stones, cap: metricUV(clean(cap)) };
}

/** Footprint decals along the trails: alternating feet, about 0.36 m apart, each turned a little. */
export function footprintMatrices(cfg: GardenConfig): THREE.Matrix4[] {
  const r = seeded(cfg.footprints.seed), out: THREE.Matrix4[] = [];
  for (const t of cfg.footprints.trails) {
    const curve = new THREE.CatmullRomCurve3(t.points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const n = Math.floor(curve.getLength() / 0.36);
    for (let i = 0; i <= n; i++) {
      const u = i / Math.max(1, n), p = curve.getPointAt(u), d = curve.getTangentAt(u);
      const side = i % 2 ? 1 : -1, heading = Math.atan2(d.x, d.z) + (r() - 0.5) * 0.25 + side * 0.08;
      const ox = Math.cos(heading) * side * 0.1, oz = -Math.sin(heading) * side * 0.1;
      // the plane lies flat (-90° about x puts its +y, the toe, at -z), then turns to the heading (+π: toe forward)
      M.compose(V.set(p.x + ox, 0.012, p.z + oz), Q.setFromEuler(E.set(-Math.PI / 2, heading + Math.PI, 0, 'YXZ')), S.set(side < 0 ? -1 : 1, 1, 1));
      out.push(M.clone());
    }
  }
  return out;
}

/** Merges a bucket list into one geometry per material. */
export function mergeBuckets(list: Buckets[]): Partial<Record<MatKey, THREE.BufferGeometry>> {
  const all: Buckets = {};
  for (const b of list) for (const [k, gs] of Object.entries(b) as [MatKey, THREE.BufferGeometry[]][]) (all[k] ??= []).push(...gs);
  const out: Partial<Record<MatKey, THREE.BufferGeometry>> = {};
  for (const [k, gs] of Object.entries(all) as [MatKey, THREE.BufferGeometry[]][]) {
    const g = mergeGeometries(gs.map(clean));
    if (g) { g.computeBoundingSphere(); out[k] = g; }
    gs.forEach((x) => x.dispose());
  }
  return out;
}

/** Applies a seat/chair transform (local frame) to every geometry of a bucket set. */
export function transformBuckets(b: Buckets, x: number, z: number, rotY: number, y = 0): Buckets {
  M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, rotY, 0)), S.set(1, 1, 1));
  for (const gs of Object.values(b)) for (const g of gs!) g.applyMatrix4(M);
  return b;
}

export type Merged = Partial<Record<MatKey, THREE.BufferGeometry>>;

/** The reviewable elements' own geometry, each merged per material (local frame). */
export function buildElements(g: ResolvedGarden, cfg: GardenConfig): { benches: Merged; chair: Merged; stones: Merged; sign: Merged } {
  const benches: Buckets[] = [];
  g.seats.forEach((s, i) => {
    if (s.kind !== 'sheltered_bench') return;
    const b = benchParts(s, i + 1);
    if (s.blanket === 'draped') add(b, 'wool', drapedBlanket(i, (s.length ?? 1.5) * 0.18));
    benches.push(transformBuckets(b, s.x, s.z, s.rot * DEG));
  });
  const st = g.storyteller;
  const chair = [transformBuckets(chairParts(5, st.shawl), st.x, st.z, st.rot * DEG)];
  // stone seats' companions: folded blankets, the thermos on the tea stone
  const stones: Buckets[] = [];
  g.seats.forEach((s, i) => {
    if (s.kind !== 'stone_seat' || s.blanket !== 'folded') return;
    stones.push(transformBuckets({ wool: [foldedBlanket(i)] }, s.x, s.z, s.rot * DEG + 0.3, (s.size?.[1] ?? 0.42) - 0.02));
  });
  const t = cfg.teaStone;
  if (t.thermos) {
    const tb: Buckets = {};
    add(tb, 'enamel', place(new THREE.CylinderGeometry(0.045, 0.048, 0.24, 14), [0.06, 0.12, 0.02]));
    add(tb, 'iron', place(new THREE.CylinderGeometry(0.04, 0.045, 0.05, 14), [0.06, 0.265, 0.02]));
    stones.push(transformBuckets(tb, t.x, t.z, t.rot * DEG, t.size[1] - 0.02));
  }
  // sign: board on two posts, a little snow along the top
  const sg = cfg.sign, sb: Buckets = {};
  for (const side of [-1, 1]) {
    add(sb, 'weathered', place(B(0.08, sg.postHeight, 0.08), [side * (sg.width / 2 - 0.05), sg.postHeight / 2, -0.04]));
    add(sb, 'snow', place(pillow(0.09, 0.035, 0.09, side + 20), [side * (sg.width / 2 - 0.05), sg.postHeight + 0.015, -0.04]));
  }
  add(sb, 'deodar', place(B(sg.width, sg.height, 0.05), [0, sg.postHeight - sg.height / 2 - 0.04, 0]));
  add(sb, 'snow', place(pillow(sg.width - 0.08, 0.04, 0.06, 31, 0.5), [0, sg.postHeight - 0.02, 0]));
  return { benches: mergeBuckets(benches), chair: mergeBuckets(chair), stones: mergeBuckets(stones), sign: mergeBuckets([transformBuckets(sb, sg.x, sg.z, sg.rot * DEG)]) };
}

/** The sign's lettering plane in the sign's frame: just proud of the board's face. */
export function signFace(cfg: GardenConfig): { w: number; h: number; y: number; z: number } {
  const sg = cfg.sign;
  return { w: sg.width - 0.06, h: sg.height - 0.05, y: sg.postHeight - sg.height / 2 - 0.04, z: 0.0265 };
}
