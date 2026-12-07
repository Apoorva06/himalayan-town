/**
 * The Whispering Garden's geometry, built in code (own work): hand-varied benches, the storyteller's chair, boulders,
 * the dry-stone edge, lanterns and small details. Everything is bucketed by material and merged, so the whole garden is
 * one draw call per material; boulders, edge stones, lanterns, footprints and glows are instanced.
 * UVs are in metres (box projection) because the shared library materials tile by `tileMetres`.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../../seeded';
import { DEG, routeDistance, type GardenConfig, type Lantern, type ResolvedGarden, type Seat } from '../../config/whisperingGarden';

export type MatKey = 'weathered' | 'bark' | 'walnut' | 'slate' | 'snow' | 'wool' | 'twill' | 'shawl' | 'iron' | 'enamel' | 'deodar' | 'flag' | 'rug' | 'leather' | 'paper' | 'brass';
export type Buckets = Partial<Record<MatKey, THREE.BufferGeometry[]>>;

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();

/**
 * Box-projected UVs in metres. `grain` (0 x, 1 y, 2 z) is put in u wherever a face can show it, so timber grain runs
 * along each piece's length; `offset` shifts the texture so neighbouring boards do not repeat the same patch.
 */
export function metricUV(g: THREE.BufferGeometry, scale = 1, grain = -1, offset: [number, number] = [0, 0]): THREE.BufferGeometry {
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const c = [p.getX(i), p.getY(i), p.getZ(i)];
    let axes = ay >= ax && ay >= az ? [0, 2] : ax >= az ? [2, 1] : [0, 1];
    if (grain >= 0 && axes[1] === grain) axes = [axes[1], axes[0]];
    uv[i * 2] = c[axes[0]] * scale + offset[0]; uv[i * 2 + 1] = c[axes[1]] * scale + offset[1];
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Keeps position, normal and uv only, non-indexed (so every part merges with every other). */
function clean(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) out.deleteAttribute(k);
  return out;
}

/** Places a part (position, Euler rotation, optional scale); UVs are made in the part's own frame, grain along its length. */
export function place(g: THREE.BufferGeometry, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]): THREE.BufferGeometry {
  const out = clean(g);
  out.computeBoundingBox();
  const size = out.boundingBox!.getSize(V);
  const grain = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
  if (!out.userData.keepUV) metricUV(out, 1, grain, [pos[0] * 1.37 + pos[2] * 0.71, pos[1] * 0.93 + pos[2] * 0.29]);
  M.compose(V.set(...pos), Q.setFromEuler(E.set(...rot)), S.set(...scale));
  out.applyMatrix4(M);
  return out;
}

/**
 * Sawn timber with chamfered (eased) long edges, as a carpenter planes them: length along x (axis 'x'), y or z.
 * c = chamfer in metres. About 28 triangles.
 */
export function timber(len: number, a: number, b: number, axis: 'x' | 'y' | 'z' = 'x', c = 0.008): THREE.BufferGeometry {
  const s = new THREE.Shape(), hw = a / 2, hh = b / 2, k = Math.min(c, hw * 0.4, hh * 0.4);
  s.moveTo(-hw + k, -hh); s.lineTo(hw - k, -hh); s.lineTo(hw, -hh + k); s.lineTo(hw, hh - k); s.lineTo(hw - k, hh);
  s.lineTo(-hw + k, hh); s.lineTo(-hw, hh - k); s.lineTo(-hw, -hh + k); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -len / 2);
  if (axis === 'x') g.rotateY(Math.PI / 2);         // profile a (along z) x b (along y)
  else if (axis === 'y') g.rotateX(Math.PI / 2);    // profile a (along x) x b (along z)
  g.computeVertexNormals();
  return g;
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
  const out = g.toNonIndexed();
  out.userData.keepUV = true;
  return out;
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

/** A hand-planed piece: chamfered, slightly out of true (twist, sag), each one a little different. */
function piece(len: number, a: number, bb: number, axis: 'x' | 'y' | 'z', pos: [number, number, number], r: () => number, rot: [number, number, number] = [0, 0, 0], c = 0.008) {
  return place(timber(len * (0.985 + r() * 0.03), a * (0.96 + r() * 0.08), bb * (0.96 + r() * 0.08), axis, c), pos,
    [rot[0] + (r() - 0.5) * 0.02, rot[1] + (r() - 0.5) * 0.025, rot[2] + (r() - 0.5) * 0.02]);
}

/** Seat of three planks with uneven gaps on two bearers, four splayed legs and stretchers (bench frame). */
function seatFrame(b: Buckets, L: number, H: number, r: () => number, legInset = 0.16) {
  for (const z of [-0.145 - r() * 0.01, 0, 0.142 + r() * 0.012]) add(b, 'weathered', piece(L, 0.13, 0.045, 'x', [0, H - 0.022, z], r, [0, 0, 0], 0.01));
  for (const s of [-1, 1]) {
    const x = s * (L / 2 - legInset);
    add(b, 'weathered', piece(0.46, 0.075, 0.075, 'z', [x, H - 0.08, 0], r));                          // bearer under the planks
    for (const zz of [-0.17, 0.17]) add(b, 'weathered', piece(H - 0.1, 0.07, 0.07, 'y', [x + s * 0.012, (H - 0.1) / 2, zz * 1.04], r, [zz * 0.12, 0, -s * 0.05], 0.01)); // splayed legs
    add(b, 'weathered', piece(0.38, 0.045, 0.05, 'z', [x, 0.13, 0], r));                              // low stretcher
  }
  add(b, 'weathered', piece(L - 2 * legInset, 0.045, 0.05, 'x', [0, 0.14, 0], r));                    // long stretcher
}

/** A soft cushion (wool), its base at y 0. */
export function cushion(w: number, d: number, seed: number): THREE.BufferGeometry {
  return pillow(w, 0.075, d, seed, 0.25);
}

/** One bench in its own frame (centre on the ground, length along x, front +z, seat 0.45 m). */
export function benchParts(seat: Seat, seed: number): Buckets {
  const b: Buckets = {}, r = seeded(seed * 7919 + 3), L = seat.length ?? 1.5, H = 0.45;
  const style = seat.style ?? 'plank_back';
  if (style === 'log') {
    // a split deodar log on two stumps: bark below, the adzed top worn flat; a folded twill blanket at one end
    add(b, 'bark', place(new THREE.CylinderGeometry(0.19, 0.205, L, 16, 3), [0, H - 0.07, 0], [0, 0, Math.PI / 2 + 0.01], [1, 1, 0.75]));
    add(b, 'weathered', place(new THREE.BoxGeometry(L - 0.06, 0.025, 0.23, 6, 1, 2), [0, H + 0.004, 0.01], [0, 0.012, 0]));
    for (const s of [-1, 1]) add(b, 'bark', place(new THREE.CylinderGeometry(0.15, 0.18, 0.32, 12), [s * (L / 2 - 0.28 - r() * 0.05), 0.16, (r() - 0.5) * 0.04], [0, r() * 3, (r() - 0.5) * 0.05]));
    for (const s of [-1, 1]) add(b, 'bark', place(new THREE.CircleGeometry(0.15, 12), [s * (L / 2 + 0.002), H - 0.07, 0], [0, s * Math.PI / 2, 0], [1, 0.75, 1])); // end grain
    add(b, 'snow', place(pillow(0.2, 0.045, 0.24, seed + 1), [L / 2 - 0.1, H + 0.03, 0]));
    add(b, 'twill', place(cushion(0.34, 0.28, seed + 5), [-L / 2 + 0.24, H + 0.012, 0.0], [0, 0.18, 0]));
    return b;
  }
  seatFrame(b, L, H, r);
  if (style === 'slate_roof') {
    // a small pergola: four posts on the bench's corners with knee braces, two top plates, five rafters, boarded and
    // slated mono-pitch roof with a carved fascia and a soft cushion of snow; a seat cushion and the draped blanket
    const back = -0.26, front = 0.33, hB = 1.98 + r() * 0.04, hF = 2.1 + r() * 0.03, px = L / 2 + 0.06;
    for (const s of [-1, 1]) {
      add(b, 'weathered', piece(hB, 0.1, 0.1, 'y', [s * px, hB / 2, back], r, [0, 0, s * 0.012], 0.012));
      add(b, 'weathered', piece(hF, 0.1, 0.1, 'y', [s * px, hF / 2, front], r, [0, 0, s * 0.01], 0.012));
      add(b, 'weathered', piece(front - back + 0.3, 0.08, 0.12, 'z', [s * px, (hB + hF) / 2 + 0.05, (front + back) / 2 + 0.05], r, [-Math.atan2(hF - hB, front - back), 0, 0]));
      for (const z of [back, front]) {
        const h = z === back ? hB : hF;
        add(b, 'weathered', piece(0.42, 0.055, 0.055, 'x', [s * (px - 0.15), h - 0.16, z], r, [0, 0, s * 0.75]));   // knee brace along the length
      }
    }
    add(b, 'weathered', piece(2 * px + 0.34, 0.09, 0.12, 'x', [0, hB + 0.02, back], r));                 // back top plate
    add(b, 'weathered', piece(2 * px + 0.34, 0.09, 0.12, 'x', [0, hF + 0.02, front], r));                // front top plate
    const pitch = Math.atan2(hF - hB, front - back);
    for (let i = 0; i < 5; i++) {
      const x = -px - 0.12 + (i / 4) * (2 * px + 0.24);
      add(b, 'weathered', piece(1.12, 0.06, 0.08, 'z', [x, (hB + hF) / 2 + 0.13, (front + back) / 2 + 0.06], r, [-pitch, 0, 0]));
    }
    const rw = 2 * px + 0.5, rd = 1.18, ry = (hB + hF) / 2 + 0.2, rz = (front + back) / 2 + 0.06;
    add(b, 'weathered', place(B(rw, 0.022, rd), [0, ry, rz], [-pitch, 0, 0]));
    add(b, 'slate', place(B(rw + 0.04, 0.035, rd + 0.04), [0, ry + 0.028, rz], [-pitch, 0, 0]));
    add(b, 'snow', place(pillow(rw - 0.04, 0.12, rd - 0.08, seed, 0.7), [0, ry + 0.09, rz], [-pitch, 0, 0]));
    const fy = ry - Math.sin(pitch) * rd / 2, fz = rz + Math.cos(pitch) * rd / 2;
    add(b, 'deodar', piece(rw + 0.04, 0.03, 0.13, 'x', [0, fy - 0.035, fz + 0.01], r));                 // fascia board
    for (let i = 0; i < 13; i++) add(b, 'deodar', place(new THREE.CylinderGeometry(0.018, 0.012, 0.05, 6), [-rw / 2 + 0.06 + i * (rw - 0.12) / 12, fy - 0.115, fz + 0.025])); // carved drops
    // backrest: two rails on the back posts, leaning a little
    for (const y of [0.66, 0.86]) add(b, 'weathered', piece(2 * px, 0.035, 0.1, 'x', [0, y, back + 0.03], r, [0.12, 0, 0]));
    add(b, 'wool', place(cushion(0.5, 0.36, seed + 2), [0.35, H + 0.012, 0.02], [0, -0.1, 0]));
    for (const l of pergolaLanterns(seat)) add(b, 'iron', place(B(0.005, hF - 0.04 - (l.y + 0.27), 0.005), [l.x, (hF - 0.04 + l.y + 0.27) / 2, l.z])); // fine chains
    return b;
  }
  if (style === 'carved_back') {
    // a tall back of five shaped boards and an arched, pierced crest rail; turned arm supports; a Kullu throw on one arm
    const backH = 1.2 + r() * 0.05;
    for (const s of [-1, 1]) add(b, 'weathered', piece(backH, 0.08, 0.08, 'y', [s * (L / 2 - 0.05), backH / 2, -0.22], r, [0.04, 0, 0], 0.012));
    for (let i = 0; i < 5; i++) {
      const x = -L / 2 + 0.24 + i * ((L - 0.48) / 4);
      add(b, 'weathered', piece(backH - 0.62, 0.15 + r() * 0.02, 0.025, 'y', [x, H + (backH - 0.62) / 2 + 0.06, -0.225], r, [0.08, 0, 0], 0.006));
    }
    add(b, 'weathered', piece(L - 0.1, 0.06, 0.05, 'x', [0, H + 0.07, -0.225], r));
    const crest = new THREE.Shape();
    const cw = L - 0.12;
    crest.moveTo(-cw / 2, 0); crest.lineTo(cw / 2, 0); crest.lineTo(cw / 2, 0.14);
    crest.quadraticCurveTo(cw / 4, 0.17, 0, 0.3); crest.quadraticCurveTo(-cw / 4, 0.17, -cw / 2, 0.14); crest.lineTo(-cw / 2, 0);
    for (const hx of [-cw / 3, 0, cw / 3]) {
      const hole = new THREE.Path(), hy = hx === 0 ? 0.14 : 0.085, hr = hx === 0 ? 0.055 : 0.035;
      for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2, rr = k % 2 ? hr * 0.55 : hr; const px = hx + Math.cos(a) * rr, py = hy + Math.sin(a) * rr; if (k) hole.lineTo(px, py); else hole.moveTo(px, py); }
      crest.holes.push(hole);
    }
    const crestG = new THREE.ExtrudeGeometry(crest, { depth: 0.035, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 6 });
    add(b, 'deodar', place(crestG, [0, backH - 0.2, -0.245]));
    add(b, 'snow', place(pillow(cw * 0.45, 0.03, 0.06, seed + 4, 0.8), [0.08, backH + 0.105, -0.228]));
    for (const s of [-1, 1]) {
      const x = s * (L / 2 - 0.02);
      add(b, 'walnut', place(turned(0.24, 0.026, seed + s), [x, H + 0.01, 0.17]));
      add(b, 'weathered', piece(0.52, 0.085, 0.045, 'z', [x, H + 0.26, -0.02], r, [0, 0, 0], 0.012));
      if (s > 0) add(b, 'snow', place(pillow(0.1, 0.04, 0.4, seed + 3, 0.4), [x, H + 0.3, -0.04]));
    }
    // a Kullu-border throw folded over the left arm, falling to both sides
    add(b, 'shawl', place(drape([[0.42, -0.16], [0.6, -0.1], [0.73, -0.05], [0.75, 0.0], [0.73, 0.05], [0.58, 0.1], [0.44, 0.14]], 0.5, seed + 7), [-(L / 2 - 0.02), 0, -0.04], [0, Math.PI / 2, 0]));
    add(b, 'twill', place(cushion(0.44, 0.34, seed + 8), [0.25, H + 0.012, 0.02], [0, 0.12, 0]));
    add(b, 'deodar', place(carvedApron(L - 0.36, seed + 1), [0, H - 0.2, 0.205]));
    return b;
  }
  // plank_back: two back rails on short posts, arms with snow, a cushion
  const backH = 0.86 + r() * 0.04;
  for (const s of [-1, 1]) {
    const x = s * (L / 2 - 0.04);
    add(b, 'weathered', piece(backH, 0.075, 0.075, 'y', [x, backH / 2, -0.2], r, [0.05, 0, 0], 0.01));
    add(b, 'weathered', piece(0.24, 0.065, 0.065, 'y', [x, H + 0.12, 0.18], r));
    add(b, 'weathered', piece(0.5, 0.09, 0.045, 'z', [x, H + 0.25, -0.01], r, [0, 0, 0], 0.012));
    add(b, 'snow', place(pillow(0.11, 0.05, 0.44, seed + s, 0.4), [x, H + 0.295, -0.02]));
  }
  for (const y of [0.64, 0.8]) add(b, 'weathered', piece(L - 0.04, 0.035, 0.11, 'x', [0, y, -0.22], r, [0.1, 0, 0]));
  add(b, 'snow', place(pillow(L - 0.25, 0.03, 0.05, seed + 9, 0.6), [0.05, 0.875, -0.225]));
  add(b, 'wool', place(cushion(0.42, 0.34, seed + 6), [-0.3, H + 0.012, 0.02], [0, -0.15, 0]));
  add(b, 'deodar', place(carvedApron(L - 0.36, seed), [0, H - 0.2, 0.205]));
  return b;
}

/** Where the pergola's two small lanterns hang (bench frame): from the front top plate. */
export function pergolaLanterns(seat: Seat): { x: number; y: number; z: number }[] {
  const L = seat.length ?? 1.5;
  return [{ x: -L * 0.28, y: 1.62, z: 0.33 }, { x: L * 0.31, y: 1.66, z: 0.33 }];
}

/** The storyteller's chair (own frame, front +z): carved walnut, turned legs, a pierced back splat and a crest. */
export function chairParts(seed: number, shawl: boolean): Buckets {
  const b: Buckets = {}, r = seeded(seed), W = 0.56, D = 0.5, H = 0.47;
  add(b, 'walnut', piece(W, D, 0.045, 'x', [0, H, 0], r, [0, 0, 0], 0.012));
  add(b, 'walnut', piece(W + 0.03, D + 0.03, 0.03, 'x', [0, H - 0.035, 0], r, [0, 0, 0], 0.01));
  for (const x of [-1, 1]) add(b, 'walnut', place(turned(H - 0.05, 0.03, seed + x * 3), [x * (W / 2 - 0.04), 0, D / 2 - 0.04]));
  const backH = 1.32;
  for (const s of [-1, 1]) {
    add(b, 'walnut', piece(backH, 0.055, 0.055, 'y', [s * (W / 2 - 0.035), backH / 2, -(D / 2 - 0.035)], r, [-0.06, 0, 0], 0.01));
    add(b, 'walnut', place(new THREE.SphereGeometry(0.038, 10, 8), [s * (W / 2 - 0.035), backH + 0.03, -(D / 2 - 0.035) - 0.04]));
    add(b, 'walnut', place(turned(0.22, 0.02, seed + s), [s * (W / 2 - 0.03), H + 0.01, D / 2 - 0.06]));
    add(b, 'walnut', piece(D + 0.04, 0.065, 0.035, 'z', [s * (W / 2 - 0.02), H + 0.245, 0.01], r, [0, 0, 0], 0.01));
    add(b, 'walnut', piece(D - 0.08, 0.03, 0.03, 'z', [s * (W / 2 - 0.04), 0.16, 0], r));
  }
  const splat = new THREE.Shape(), sw = 0.3;
  splat.moveTo(-sw / 2, 0); splat.lineTo(sw / 2, 0); splat.quadraticCurveTo(sw / 2 + 0.04, 0.3, sw / 2 - 0.02, 0.55);
  splat.lineTo(-sw / 2 + 0.02, 0.55); splat.quadraticCurveTo(-sw / 2 - 0.04, 0.3, -sw / 2, 0);
  const lotus = new THREE.Path();
  for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2, rr = 0.06 + 0.035 * Math.abs(Math.cos(a * 2.5)); const px = Math.cos(a) * rr * 0.8, py = 0.33 + Math.sin(a) * rr; if (k) lotus.lineTo(px, py); else lotus.moveTo(px, py); }
  splat.holes.push(lotus);
  splat.holes.push(new THREE.Path([new THREE.Vector2(0, 0.08), new THREE.Vector2(0.04, 0.14), new THREE.Vector2(0, 0.2), new THREE.Vector2(-0.04, 0.14)]));
  add(b, 'walnut', place(new THREE.ExtrudeGeometry(splat, { depth: 0.022, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1, curveSegments: 8 }), [0, H + 0.1, -(D / 2 - 0.03)], [-0.06, 0, 0]));
  const crest = new THREE.Shape(), cw = W - 0.02;
  crest.moveTo(-cw / 2, 0); crest.lineTo(cw / 2, 0); crest.lineTo(cw / 2, 0.08); crest.quadraticCurveTo(0.12, 0.1, 0, 0.2); crest.quadraticCurveTo(-0.12, 0.1, -cw / 2, 0.08); crest.lineTo(-cw / 2, 0);
  add(b, 'walnut', place(new THREE.ExtrudeGeometry(crest, { depth: 0.04, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 8 }), [0, backH - 0.12, -(D / 2 - 0.01) - 0.05], [-0.06, 0, 0]));
  add(b, 'wool', place(cushion(0.46, 0.42, seed + 1), [0, H + 0.022, 0.01]));
  if (shawl) {
    const zb = -0.27; // the crest's mid-depth
    add(b, 'shawl', place(drape([[0.72, zb - 0.085], [1.1, zb - 0.075], [1.37, zb - 0.045], [1.44, zb + 0.01], [1.39, zb + 0.07], [1.2, zb + 0.095], [1.04, zb + 0.105]], 0.4, seed), [0.03, 0, 0], [0, 0.03, 0]));
  }
  return b;
}

/** The storytelling corner's low platform: irregular cleft-slate flags, 8 cm high, and a dhurrie rug under the chair. */
export function platformParts(seed: number): Buckets {
  const b: Buckets = {}, r = seeded(seed);
  // one flat, irregular flagstone (a single cleft slab, worn round at the edges), 10 cm high
  {
    const s = new THREE.Shape(), n = 18, w = 1.55, d = 1.3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, k = 0.9 + r() * 0.1 + 0.04 * Math.sin(a * 3 + 1);
      const px = Math.cos(a) * w / 2 * k, pz = Math.sin(a) * d / 2 * k;
      if (i) s.lineTo(px, pz); else s.moveTo(px, pz);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 1 });
    g.computeVertexNormals();
    // UVs from above only (a flagstone shows its top), so the texture is never stretched down the sides
    const pp = g.getAttribute('position'), nn = g.getAttribute('normal'), uvs = new Float32Array(pp.count * 2);
    for (let i = 0; i < pp.count; i++) {
      if (Math.abs(nn.getZ(i)) > 0.5) { uvs[i * 2] = pp.getX(i) * 0.9 + 0.3; uvs[i * 2 + 1] = pp.getY(i) * 0.9 + 0.7; }
      else { uvs[i * 2] = Math.atan2(pp.getY(i), pp.getX(i)) * 0.65; uvs[i * 2 + 1] = pp.getZ(i) * 0.9; }   // the edge: around and down
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.userData.keepUV = true;
    add(b, 'flag', place(g, [0.03, 0.08, 0.1], [Math.PI / 2, 0, 0.12]));
  }
  const rug = new THREE.PlaneGeometry(1.15, 0.8, 6, 4);
  const p = rug.getAttribute('position'), uv = rug.getAttribute('uv');
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.004 * Math.sin(p.getX(i) * 9) * Math.cos(p.getY(i) * 7));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.0, uv.getY(i) * 1.4); // the dhurrie is fitted to 2 x 1.4 m: show it once
  rug.computeVertexNormals();
  rug.userData.keepUV = true;
  add(b, 'rug', place(rug, [0.04, 0.113, 0.08], [-Math.PI / 2, 0, 0.06]));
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
  const lift = (st as { platform?: boolean }).platform ? cfg.platform.height : 0;
  const chair = [transformBuckets(chairParts(5, st.shawl), st.x, st.z, st.rot * DEG, lift)];
  if (lift) chair.push(transformBuckets(platformParts(7), st.x, st.z, st.rot * DEG));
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

/* ---------- pine cones (own work): Himalayan blue pine, long, slender, slightly curved ---------- */

export type ConeDetail = 'hero' | 'mid' | 'low';

/**
 * One cone lying along +x (stalk at x 0, tip at x = length): a thin core and spiralled woody scales that lie along the
 * cone and curl open at their ends (the blue pine's long, open, slightly curved cone). Vertex colours run from dark
 * at each scale's base through warm brown to a lighter tip; `dusted` puts a light snow dusting on the upper scale tips.
 */
export function pineCone(dusted: boolean, detail: ConeDetail = 'mid', length = 0.2, seed = 3): THREE.BufferGeometry {
  const r = seeded(seed), parts: THREE.BufferGeometry[] = [];
  const N = detail === 'hero' ? 96 : detail === 'mid' ? 64 : 34, segU = detail === 'hero' ? 3 : detail === 'mid' ? 2 : 1;
  const axisY = (t: number) => 0.012 * Math.sin(Math.PI * t) * (1 + t);           // a gentle curve
  // the open blue-pine cone: narrow at the stalk, widest a third of the way, tapering to a rounded tip (about 6-7 cm across)
  const rad = (t: number) => 0.012 + 0.024 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 1.02)), 0.8) * (1 - 0.35 * t);
  const dark = new THREE.Color('#2e1d0e'), warm = new THREE.Color('#8a5a32'), tip = new THREE.Color('#d2ab7c'), snow = new THREE.Color('#f4f6fa');
  const c = new THREE.Color(), tmp = new THREE.Vector3();
  const core = clean(new THREE.CylinderGeometry(0.01, 0.006, length, 7, 1).rotateZ(-Math.PI / 2).translate(length / 2, 0, 0));
  core.setAttribute('color', new THREE.BufferAttribute(new Float32Array(core.getAttribute('position').count * 3).map((_, k) => [dark.r, dark.g, dark.b][k % 3]), 3));
  parts.push(core);
  const stalk = clean(new THREE.CylinderGeometry(0.004, 0.005, 0.03, 5, 1).rotateZ(-Math.PI / 2).translate(-0.012, 0, 0));
  stalk.setAttribute('color', new THREE.BufferAttribute(new Float32Array(stalk.getAttribute('position').count * 3).map((_, k) => [dark.r, dark.g, dark.b][k % 3]), 3));
  parts.push(stalk);
  for (let k = 0; k < N; k++) {
    // one scale per step of the golden angle: the visible spiral (parastichies) of a real cone
    const t = 0.02 + (k / (N - 1)) * 0.94, a = k * 2.39996, rr = rad(t);
    const len = 0.026 + 0.012 * Math.sin(Math.PI * Math.min(1, t * 1.15)), wid = 0.02 + 0.008 * Math.sin(Math.PI * t);
    // open: the scales stand out most in the middle, closed near the stalk and the tip
    const open = 0.35 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.05)) + (r() - 0.5) * 0.12;
    // a scale: a flattened, rounded petal (half an ellipsoid), thicker and cupped at its woody tip
    const sc = new THREE.SphereGeometry(1, segU === 3 ? 7 : segU === 2 ? 5 : 4, segU === 3 ? 4 : 3);
    sc.scale(len / 2, 0.0035, wid / 2).translate(0, 0, 0);
    const sp = sc.getAttribute('position'), cols = new Float32Array(sp.count * 3);
    for (let q = 0; q < sp.count; q++) {
      const u = sp.getX(q) / len + 0.5, v = sp.getZ(q) / (wid / 2);
      sp.setY(q, sp.getY(q) * (1 + 1.4 * u) + 0.004 * u * u - 0.003 * v * v * u);
      c.copy(dark).lerp(warm, Math.min(1, u * 1.5)).lerp(tip, Math.max(0, u - 0.62) * 2.4);
      cols.set([c.r, c.g, c.b], q * 3);
    }
    sc.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    sc.translate(len / 2, 0, 0);          // hinge at the scale's base
    sc.rotateZ(open);                     // tilt outwards, the free end pointing towards the tip
    sc.translate(-len * 0.25, rr * 0.55, 0);
    sc.rotateX(a);
    sc.translate(t * length, axisY(t), 0);
    sc.computeVertexNormals();
    parts.push(clean(sc));
  }
  const g = mergeGeometries(parts)!;
  if (dusted) {
    // snow on the upper-facing scale tips only (as it settles after a light fall)
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), col = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      tmp.set(p.getX(i), p.getY(i) - axisY(p.getX(i) / length), p.getZ(i));
      if (n.getY(i) > 0.35 && tmp.y > 0.01) {
        c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).lerp(snow, Math.min(0.85, (n.getY(i) - 0.35) * 1.6));
        col.setXYZ(i, c.r, c.g, c.b);
      }
    }
  }
  g.deleteAttribute('uv');
  g.computeBoundingSphere();
  return g;
}

/** A turned wooden bowl for the cone heap (own frame, base at y 0): 42 cm across, 12 cm high. */
export function turnedBowl(): THREE.BufferGeometry {
  const prof = [[0, 0.0], [0.12, 0.0], [0.15, 0.012], [0.19, 0.05], [0.21, 0.1], [0.212, 0.12], [0.2, 0.122], [0.19, 0.1], [0.17, 0.055], [0.12, 0.025], [0, 0.022]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(prof, 28);
  g.computeVertexNormals();
  return g;
}

export interface ConeSpot { x: number; y: number; z: number; yaw: number; roll: number; scale: number; dusted: boolean }

/** Where the cones lie (local): clusters under the blue pines, by bench legs, on the wall, on a bench, a heap in the basket. */
export function conePlacements(g: ResolvedGarden, cfg: GardenConfig): ConeSpot[] {
  // (spots: x, y, z, yaw, roll, scale, dusted; the component picks the hero/mid/low geometry by group and distance)
  const r = seeded(91), out: ConeSpot[] = [];
  const lying = (x: number, z: number, sunk = 0) => out.push({ x, y: 0.02 - sunk, z, yaw: r() * Math.PI * 2, roll: (r() - 0.5) * 0.6, scale: 0.85 + r() * 0.35, dusted: true });
  for (const p of g.plants.filter((q) => q.item.startsWith('bluepine_'))) {
    const n = 4 + Math.floor(r() * 3), base = r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = base + (r() - 0.5) * 1.6, d = 0.9 + r() * 1.6;   // in a loose cluster on one side, as they fall and roll
      lying(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, r() < 0.5 ? 0.02 + r() * 0.012 : 0); // some half-sunk in the snow
    }
  }
  g.seats.forEach((s, i) => {
    if (s.kind !== 'sheltered_bench') return;
    const rot = s.rot * DEG, L = s.length ?? 1.5, side = i % 2 ? 1 : -1;
    const lx = side * (L / 2 - 0.1), lz = 0.28;
    lying(s.x + Math.cos(rot) * lx + Math.sin(rot) * lz, s.z - Math.sin(rot) * lx + Math.cos(rot) * lz, 0.006);
  });
  // on the stone edge's snowy top
  const e = cfg.edge;
  for (const k of [0.18, 0.52, 0.83]) {
    const a = (e.fromDeg + k * (e.toDeg - e.fromDeg)) * DEG;
    out.push({ x: e.centre[0] + e.radius * Math.sin(a), y: e.height + 0.035, z: e.centre[1] + e.radius * Math.cos(a), yaw: a + r(), roll: 0.2, scale: 1, dusted: true });
  }
  // two on the log bench, beside the folded blanket
  const log = g.seats.find((s) => s.style === 'log');
  if (log) {
    const rot = log.rot * DEG;
    for (const [lx, lz] of [[0.05, 0.04], [0.16, -0.05]]) out.push({ x: log.x + Math.cos(rot) * lx + Math.sin(rot) * lz, y: 0.47, z: log.z - Math.sin(rot) * lx + Math.cos(rot) * lz, yaw: rot + r() * 2, roll: 0.1, scale: 1.05, dusted: false });
  }
  // a heap in the basket (not dusted: they were gathered and kept dry)
  const b = cfg.basket;
  for (let i = 0; i < b.cones; i++) {
    const a = i * 2.4, d = i < 4 ? 0.075 : 0.03;
    out.push({ x: b.x + Math.sin(a) * d - 0.08, y: 0.06 + (i < 4 ? 0 : 0.055) + r() * 0.015, z: b.z + Math.cos(a) * d * 0.6, yaw: 0.3 + (r() - 0.5) * 0.7 + (i % 2) * Math.PI, roll: (r() - 0.5) * 0.3, scale: 0.85 + r() * 0.12, dusted: false });
  }
  return out;
}

/* ---------- snow drifts ---------- */

/** A soft drift (unit: 2 long, 1 high, 2 deep; base at y 0), lumpy and lower at the ends. */
export function driftGeometry(seed = 5): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2), p = g.getAttribute('position'), r = seeded(seed);
  const ph = [r() * 6, r() * 6];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    p.setY(i, y * (0.75 + 0.25 * Math.sin(x * 3 + ph[0]) * Math.cos(z * 2 + ph[1])) * (1 - 0.3 * x * x));
  }
  g.computeVertexNormals();
  return clean(g);
}

/** Drift matrices (local): heaped against the inside and outside of the stone edge, behind benches and their legs, behind stone seats. */
export function driftMatrices(g: ResolvedGarden, cfg: GardenConfig): THREE.Matrix4[] {
  const r = seeded(33), out: THREE.Matrix4[] = [], e = cfg.edge;
  const put = (x: number, z: number, yaw: number, len: number, h: number, d: number) =>
    out.push(new THREE.Matrix4().compose(new THREE.Vector3(x, -0.01, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(len / 2, h, d / 2)));
  for (const side of [-1, 1]) {
    let a = e.fromDeg * DEG + r() * 0.1;
    while (a < e.toDeg * DEG) {
      const rad = e.radius + side * (e.width / 2 + 0.12), len = 0.8 + r() * 0.9;
      put(e.centre[0] + rad * Math.sin(a), e.centre[1] + rad * Math.cos(a), a + Math.PI / 2, len, side > 0 ? 0.32 + r() * 0.16 : 0.17 + r() * 0.1, side > 0 ? 0.7 + r() * 0.3 : 0.45 + r() * 0.2);
      a += (len * (0.75 + r() * 0.5)) / e.radius;
    }
  }
  for (const s of g.seats) {
    const rot = s.rot * DEG, bx = -Math.sin(rot), bz = -Math.cos(rot); // behind the seat
    if (s.kind === 'sheltered_bench') {
      const L = s.length ?? 1.5;
      put(s.x + bx * 0.5, s.z + bz * 0.5, rot, L * 0.9, 0.17 + r() * 0.07, 0.5);
      for (const k of [-1, 1]) put(s.x + Math.cos(rot) * k * (L / 2 - 0.16) + bx * 0.2, s.z - Math.sin(rot) * k * (L / 2 - 0.16) + bz * 0.2, rot + r(), 0.28, 0.07, 0.22);
    } else {
      put(s.x + bx * 0.36, s.z + bz * 0.36, rot, (s.size?.[0] ?? 0.6) * 1.0, 0.15 + r() * 0.05, 0.3);
    }
  }
  return out;
}

/* ---------- baked lantern light ---------- */

export interface BakeLight { x: number; y: number; z: number; k: number }
const AMBER = new THREE.Color('#ffa257');

/** Warm light per vertex (attribute `bake`), from the lanterns (local frame): soft inverse-square falloff and facing. */
export function bakeVertices(g: THREE.BufferGeometry, lights: BakeLight[], reach = 1.1): THREE.BufferGeometry {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    let s = 0;
    for (const l of lights) {
      const dx = l.x - p.getX(i), dy = l.y - p.getY(i), dz = l.z - p.getZ(i), d = Math.hypot(dx, dy, dz) || 1e-3;
      const facing = n ? Math.max(0, (dx * n.getX(i) + dy * n.getY(i) + dz * n.getZ(i)) / d) : 1;
      s += l.k * (0.25 + 0.75 * facing) / (1 + (d / reach) ** 2);
    }
    out.set([AMBER.r * s, AMBER.g * s, AMBER.b * s], i * 3);
  }
  g.setAttribute('bake', new THREE.BufferAttribute(out, 3));
  return g;
}

/** The same light for whole instances (at each instance's position): an instanced `bake` attribute. */
export function bakeInstances(matrices: THREE.Matrix4[], lights: BakeLight[], lift = 0.2, reach = 1.1): THREE.InstancedBufferAttribute {
  const out = new Float32Array(matrices.length * 3), v = new THREE.Vector3();
  matrices.forEach((m, i) => {
    v.setFromMatrixPosition(m);
    let s = 0;
    for (const l of lights) s += l.k * 0.6 / (1 + (Math.hypot(l.x - v.x, l.y - v.y - lift, l.z - v.z) / reach) ** 2);
    out.set([AMBER.r * s, AMBER.g * s, AMBER.b * s], i * 3);
  });
  return new THREE.InstancedBufferAttribute(out, 3);
}

/** Shared strength of the baked light (follows the time of day through the component's `glow`). */
export const bakeUniform = { value: 1 };

/** Adds the baked warm light to a material (keeps its own shader patches). Geometry without `bake` gets none. */
export function withBake<T extends THREE.Material>(m: T): T {
  if (m.userData.baked) return m;
  m.userData.baked = true;
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, renderer) => {
    prev(sh, renderer);
    sh.uniforms.uBake = bakeUniform;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 bake;\nvarying vec3 vBake;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = bake;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBake;\nuniform float uBake;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vBake * diffuseColor.rgb * uBake;');
  };
  m.customProgramCacheKey = () => `${prevKey()}-wgbake`;
  m.needsUpdate = true;
  return m;
}


/* ---------- traditional details (own work) ---------- */

/**
 * A Himachali carved apron board under a bench seat: a scalloped lower edge with a row of pierced rosettes and small
 * drops, as on old Kullu verandah benches and balcony rails. Width w, 0.14 high, 2.2 cm thick (front face +z).
 */
export function carvedApron(w: number, seed = 1): THREE.BufferGeometry {
  const r = seeded(seed), h = 0.14, s = new THREE.Shape(), n = Math.max(4, Math.round(w / 0.16));
  s.moveTo(-w / 2, h); s.lineTo(w / 2, h); s.lineTo(w / 2, 0.05);
  for (let i = n - 1; i >= 0; i--) {
    const x0 = -w / 2 + ((i + 1) / n) * w, x1 = -w / 2 + (i / n) * w, xm = (x0 + x1) / 2;
    s.quadraticCurveTo(xm, 0.01 + r() * 0.004, x1, 0.05);   // one scallop
    if (i) s.lineTo(x1, 0.035);                                 // a little drop between scallops
    if (i) s.lineTo(x1, 0.05);
  }
  s.lineTo(-w / 2, h);
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + ((i + 0.5) / n) * w, hole = new THREE.Path();
    for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI * 2, rr = k % 2 ? 0.012 : 0.022; const px = cx + Math.cos(a) * rr, py = 0.095 + Math.sin(a) * rr; if (k) hole.lineTo(px, py); else hole.moveTo(px, py); }
    s.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1, curveSegments: 5 });
  g.translate(0, 0, -0.011);
  return g;
}

/** A small stack of split firewood (own frame, base on the ground, about 0.7 x 0.45 m): two bearers, three rows. */
export function firewoodParts(seed = 3): Buckets {
  const b: Buckets = {}, r = seeded(seed);
  for (const z of [-0.14, 0.14]) add(b, 'bark', place(new THREE.CylinderGeometry(0.045, 0.05, 0.72, 7), [0, 0.045, z], [0, 0, Math.PI / 2]));
  const rows = [5, 4, 3];
  rows.forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const rad = 0.05 + r() * 0.025, x = (i - (count - 1) / 2) * 0.125 + (r() - 0.5) * 0.02;
      // split logs: 3 to 5 sided pieces with the bark outside, laid across the bearers
      const geo = new THREE.CylinderGeometry(rad, rad * (0.92 + r() * 0.1), 0.42 + r() * 0.08, 3 + Math.floor(r() * 3), 1);
      add(b, i % 3 === 1 ? 'weathered' : 'bark', place(geo, [x, 0.13 + row * 0.105, (r() - 0.5) * 0.04], [Math.PI / 2, r() * 6, (r() - 0.5) * 0.08]));
    }
  });
  add(b, 'snow', place(pillow(0.32, 0.05, 0.36, seed, 0.5), [0.02, 0.42, 0]));
  return b;
}

/** A small book of poems (closed, a ribbon marker), lying on its back; base at y 0. */
export function bookParts(): Buckets {
  const b: Buckets = {};
  add(b, 'leather', place(timber(0.21, 0.15, 0.006, 'z', 0.002), [0, 0.003, 0]));
  add(b, 'leather', place(timber(0.21, 0.15, 0.006, 'z', 0.002), [0, 0.025, 0]));
  add(b, 'leather', place(new THREE.CylinderGeometry(0.0125, 0.0125, 0.21, 8, 1, false, Math.PI, Math.PI), [-0.075, 0.0145, 0], [Math.PI / 2, 0, 0]));
  add(b, 'paper', place(B(0.142, 0.017, 0.2), [0.003, 0.0145, 0]));
  add(b, 'shawl', place(B(0.008, 0.001, 0.07), [0.03, 0.002, 0.13], [0, 0.2, 0]));
  return b;
}

/** Wind chimes (own frame: the hanging point at y 0, everything below): a carved disc, five brass tubes, a clapper and sail. */
export function chimeParts(stringLen: number): Buckets {
  const b: Buckets = {};
  add(b, 'iron', place(B(0.003, stringLen, 0.003), [0, stringLen / 2, 0]));
  add(b, 'deodar', place(new THREE.CylinderGeometry(0.055, 0.055, 0.016, 12), [0, -0.01, 0]));
  const lens = [0.26, 0.22, 0.19, 0.16, 0.13];
  lens.forEach((len, i) => {
    const a = (i / lens.length) * Math.PI * 2;
    add(b, 'iron', place(B(0.0015, 0.05, 0.0015), [Math.cos(a) * 0.042, -0.045, Math.sin(a) * 0.042]));
    add(b, 'brass', place(new THREE.CylinderGeometry(0.0065, 0.0065, len, 8, 1, true), [Math.cos(a) * 0.042, -0.07 - len / 2, Math.sin(a) * 0.042]));
  });
  add(b, 'iron', place(B(0.0015, 0.2, 0.0015), [0, -0.11, 0]));
  add(b, 'deodar', place(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 10), [0, -0.16, 0]));       // clapper
  add(b, 'deodar', place(timber(0.09, 0.05, 0.005, 'y', 0.002), [0, -0.26, 0]));                     // wind sail
  return b;
}

/** The angithi: a low hand-forged iron brazier (own frame, base on the ground): bowl, rim, three legs, ring handles. */
export function angithiParts(): { buckets: Buckets; embers: THREE.BufferGeometry; coals: THREE.Matrix4[]; ash: THREE.Matrix4[] } {
  const b: Buckets = {};
  const prof = [[0.05, 0.14], [0.16, 0.15], [0.24, 0.19], [0.29, 0.26], [0.31, 0.3], [0.33, 0.31]].map(([x, y]) => new THREE.Vector2(x, y));
  add(b, 'iron', place(new THREE.LatheGeometry(prof, 18), [0, 0, 0]));
  add(b, 'iron', place(new THREE.TorusGeometry(0.33, 0.012, 5, 24), [0, 0.31, 0], [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    add(b, 'iron', place(timber(0.2, 0.025, 0.025, 'y', 0.004), [Math.cos(a) * 0.2, 0.08, Math.sin(a) * 0.2], [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25]));
    add(b, 'iron', place(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 8), [Math.cos(a) * 0.23, 0.005, Math.sin(a) * 0.23]));   // feet
  }
  for (const s of [-1, 1]) add(b, 'iron', place(new THREE.TorusGeometry(0.045, 0.006, 4, 12), [s * 0.35, 0.28, 0], [0, Math.PI / 2, 0]));
  // the ember bed: a low mound inside the bowl, and coal lumps on it
  const embers = new THREE.CircleGeometry(0.26, 18);
  const p = embers.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getY(i)); p.setZ(i, 0.04 * (1 - d / 0.26) + 0.008 * Math.sin(p.getX(i) * 40)); }
  embers.rotateX(-Math.PI / 2).translate(0, 0.235, 0);
  embers.computeVertexNormals();
  // charcoal lumps: most grey with ash, a few glowing through (two instanced sets)
  const r = seeded(13), coals: THREE.Matrix4[] = [], ash: THREE.Matrix4[] = [];
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.21, s = 0.014 + r() * 0.016;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * d, 0.24 + 0.032 * (1 - d / 0.21) + r() * 0.008, Math.sin(a) * d),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), new THREE.Vector3(s * 1.3, s * 0.8, s));
    (i % 3 === 0 ? coals : ash).push(m);
  }
  return { buckets: b, embers, coals, ash };
}

/** The angithi's two low seats: a deodar stump and a three-legged low stool, each with a blanket (own frame each). */
export function angithiSeatParts(kind: 'stump' | 'stool', blanket: 'folded' | 'draped', seed: number): Buckets {
  const b: Buckets = {}, r = seeded(seed);
  if (kind === 'stump') {
    add(b, 'bark', place(new THREE.CylinderGeometry(0.19, 0.23, 0.38, 12), [0, 0.19, 0]));
    add(b, 'weathered', place(new THREE.CircleGeometry(0.19, 12), [0, 0.381, 0], [-Math.PI / 2, 0, 0]));
  } else {
    add(b, 'weathered', place(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14), [0, 0.38, 0]));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      add(b, 'weathered', place(timber(0.38, 0.035, 0.035, 'y', 0.006), [Math.cos(a) * 0.11, 0.18, Math.sin(a) * 0.11], [Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18]));
    }
  }
  if (blanket === 'folded') add(b, 'wool', place(pillow(0.36, 0.07, 0.3, seed, 0.15), [0, 0.415, 0], [0, r(), 0]));
  else add(b, 'twill', place(drape([[0.12, -0.2], [0.33, -0.19], [0.42, -0.1], [0.43, 0.05], [0.4, 0.17], [0.2, 0.2]], 0.42, seed), [0, 0, 0]));
  return b;
}

/* ---------- buransh (Rhododendron arboreum), foliage only: a garden-built stand-in for the vegetation library ---------- */

/**
 * A winter buransh shrub (about 1.3 m): a few crooked woody stems, each ending in rosettes of long, glossy, dark green
 * leaves that droop and curl in the cold (as buransh leaves do in December); light snow on the uppermost leaves.
 * No flowers (they open in March). Returns { wood, leaves } (one instanced draw call each).
 */
export function buranshGeometry(seed = 7): { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const r = seeded(seed), wood: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [];
  const dark = new THREE.Color('#1d3320'), mid = new THREE.Color('#2f4d2c'), rust = new THREE.Color('#6b4a2c'), snow = new THREE.Color('#eef2f6'), c = new THREE.Color();
  const stems = 7, tips: THREE.Vector3[] = [];
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * Math.PI * 2 + r() * 0.5, lean = 0.25 + r() * 0.35, h = 0.85 + r() * 0.5;
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(a) * lean * 0.3, h * 0.45, Math.sin(a) * lean * 0.3),
      new THREE.Vector3(Math.cos(a + 0.3) * lean * 0.75, h * 0.8, Math.sin(a + 0.3) * lean * 0.75), new THREE.Vector3(Math.cos(a + 0.2) * lean, h, Math.sin(a + 0.2) * lean)];
    wood.push(clean(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.016, 5, false)));
    tips.push(pts[3]);
    if (r() > 0.4) tips.push(pts[2].clone().add(new THREE.Vector3((r() - 0.5) * 0.25, 0.05, (r() - 0.5) * 0.25)));
  }
  const top = Math.max(...tips.map((t) => t.y));
  for (const t of tips) {
    const n = 8 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      // a leaf: 15 cm, narrow, pointed, folded along the midrib, drooping 35-60 degrees
      const len = 0.12 + r() * 0.05, w = 0.035 + r() * 0.012;
      const leaf = new THREE.PlaneGeometry(len, w, 3, 2);
      const p = leaf.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / len + 0.5, v = p.getY(i) / (w / 2);
        p.setY(i, p.getY(i) * Math.sin(Math.PI * Math.min(1, u * 1.1)) * 1.1);          // pointed both ends, widest near the middle
        p.setZ(i, Math.abs(v) * 0.008 - u * u * 0.03);                                 // folded midrib, tip curling down
      }
      leaf.translate(len / 2, 0, 0).rotateX(-Math.PI / 2);
      leaf.rotateZ(-(0.6 + r() * 0.45));                                                // droop
      leaf.rotateY((k / n) * Math.PI * 2 + r() * 0.3);
      leaf.translate(t.x, t.y, t.z);
      leaf.computeVertexNormals();
      const lp = leaf.getAttribute('position'), ln = leaf.getAttribute('normal'), col = new Float32Array(lp.count * 3);
      const base = r() < 0.12 ? rust : r() < 0.5 ? mid : dark;                        // an old leaf turned rusty here and there
      for (let i = 0; i < lp.count; i++) {
        c.copy(base);
        if (lp.getY(i) > top - 0.18 && Math.abs(ln.getY(i)) > 0.6) c.lerp(snow, 0.55);
        col.set([c.r, c.g, c.b], i * 3);
      }
      leaf.setAttribute('color', new THREE.BufferAttribute(col, 3));
      leaves.push(clean(leaf));
    }
  }
  const lg = mergeGeometries(leaves)!;
  lg.deleteAttribute('uv');
  return { wood: mergeGeometries(wood)!, leaves: lg };
}

/* ---------- forest floor debris (own work, instanced): deodar cones, their scales and rosettes, needles, twigs ---------- */

function tint(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => THREE.Color): THREE.BufferGeometry {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const c = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const C1 = new THREE.Color();

/** A deodar cone, upright barrel (about 9 x 6 cm), flat top: stacked rings of broad, tight scales (it breaks apart on the tree). */
export function cedarCone(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rings = 7, per = 9;
  for (let i = 0; i < rings; i++) for (let j = 0; j < per; j++) {
    const t = i / (rings - 1), a = j * (Math.PI * 2 / per) + i * 0.35, r = 0.026 + 0.006 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.1));
    const s = new THREE.BoxGeometry(0.022, 0.004, 0.026).translate(0.011, 0, 0).rotateZ(0.95 - 0.2 * t).translate(r * 0.6, 0, 0)
      .rotateY(a).translate(0, 0.008 + t * 0.075, 0);
    parts.push(clean(s));
  }
  parts.push(clean(new THREE.CylinderGeometry(0.022, 0.024, 0.088, 8).translate(0, 0.045, 0)));
  const g = mergeGeometries(parts)!;
  g.computeVertexNormals();
  return tint(g, (_x, y, _z, _nx, ny) => C1.set('#5e4a33').lerp(new THREE.Color('#8f7556'), Math.min(1, y * 9)).lerp(new THREE.Color('#e9edf2'), ny > 0.7 && y > 0.08 ? 0.6 : 0));
}

/** The cedar "rose": the cone's top that falls whole, a flat rosette of 9 scales round a small boss (about 4 cm across). */
export function cedarRosette(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [clean(new THREE.CylinderGeometry(0.006, 0.008, 0.012, 6).translate(0, 0.006, 0))];
  for (let k = 0; k < 9; k++) {
    const a = k * (Math.PI * 2 / 9) + (k % 2) * 0.15;
    const s = new THREE.SphereGeometry(1, 5, 3).scale(0.012, 0.0025, 0.008).translate(0.012, 0.004 + (k % 2) * 0.002, 0).rotateZ(0.25).rotateY(a);
    parts.push(clean(s));
  }
  const g = mergeGeometries(parts)!;
  g.computeVertexNormals();
  return tint(g, (x, _y, z) => C1.set('#6b5238').lerp(new THREE.Color('#a98b65'), Math.min(1, Math.hypot(x, z) / 0.022)));
}

/** One loose cone scale: a broad, thin fan (about 2.5 x 2 cm), lightly cupped. */
export function cedarScale(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.quadraticCurveTo(0.014, 0.004, 0.013, 0.018); s.quadraticCurveTo(0.0, 0.026, -0.013, 0.018); s.quadraticCurveTo(-0.014, 0.004, 0, 0);
  const g = new THREE.ShapeGeometry(s, 3);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.003 * (p.getX(i) / 0.013) ** 2);
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return tint(clean(g), (_x, _y, z) => C1.set('#7a5c3c').lerp(new THREE.Color('#b8976d'), Math.min(1, -z / 0.022)));
}

/** A small tuft of fallen deodar needles (2-4 cm), dull brown-green: crossed thin strips. */
export function needleTuft(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) {
    const len = 0.025 + (k % 3) * 0.006;
    parts.push(clean(new THREE.PlaneGeometry(len, 0.0012).rotateX(-Math.PI / 2).translate(len / 2 - 0.006, 0.0015 * (k % 2), 0).rotateY(k * 0.7 + (k % 3) * 0.3)));
  }
  const g = mergeGeometries(parts)!;
  return tint(g, (x, _y, z) => C1.set(Math.hypot(x, z) > 0.015 ? '#6b5a3a' : '#4f4a2e'));
}

/** A fallen twig (about 35 cm) with two short side shoots. */
export function twig(): THREE.BufferGeometry {
  const parts = [clean(new THREE.CylinderGeometry(0.0035, 0.006, 0.36, 5).rotateZ(Math.PI / 2)),
    clean(new THREE.CylinderGeometry(0.002, 0.003, 0.09, 4).rotateZ(Math.PI / 2).translate(0.045, 0, 0).rotateY(0.6).translate(0.05, 0, 0)),
    clean(new THREE.CylinderGeometry(0.002, 0.003, 0.07, 4).rotateZ(Math.PI / 2).translate(0.035, 0, 0).rotateY(-0.7).translate(-0.08, 0, 0))];
  const g = mergeGeometries(parts)!;
  return tint(g, () => C1.set('#4a3a2c'));
}

/**
 * Fallen harsingar flowers (Nyctanthes arbor-tristis), about 2 cm across: five to seven delicate white petals round an
 * orange tube. Variants: 0 open, face up; 1 overturned (tube up); 2 wilted (petals curled in, browning at the tips);
 * 3 folded (half the petals lying over the others). Half-burial is done by the placement (lower y, tilt).
 */
export function harsingarFlower(variant: 0 | 1 | 2 | 3): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const n = variant === 3 ? 6 : 7, curl = variant === 2 ? 0.9 : variant === 3 ? 0.2 : 0.12;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + 0.2;
    const pg = new THREE.PlaneGeometry(0.0125, 0.0052, 3, 1); // about 2.5 cm across
    const p = pg.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.0105 + 0.5;
      p.setY(i, p.getY(i) * (0.6 + 0.6 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.1))));   // rounded, notched tip
      p.setZ(i, curl * 0.0095 * u * u);                                                    // the petal lifts or curls
    }
    pg.translate(0.0125 / 2 + 0.0015, 0, 0).rotateX(-Math.PI / 2);
    if (variant === 3 && k < 3) pg.rotateX(Math.PI * 0.85).translate(0, 0.0012, 0);       // folded over
    pg.rotateY(a);
    parts.push(clean(pg));
  }
  // the orange tube: lying on the snow beside the corolla (as fallen flowers rest), above the petals so it always shows
  const tube = new THREE.CylinderGeometry(0.0018, 0.0022, 0.013, 6).translate(0, -0.0065, 0);
  if (variant === 1) tube.rotateX(Math.PI).translate(0, 0.004, 0); else tube.rotateZ(Math.PI / 2 - 0.12).translate(0.0005, 0.0032, 0);
  const tubeG = clean(tube);
  tint(tubeG, () => C1.set('#ff7a1a'));
  const petals = mergeGeometries(parts)!;
  petals.computeVertexNormals();
  tint(petals, (x, _y, z) => {
    const r = Math.hypot(x, z);
    C1.set('#fbfaf5').lerp(new THREE.Color('#ffd9a8'), r < 0.003 ? 0.8 : 0);                // a warm throat round the tube
    if (variant === 2) C1.lerp(new THREE.Color('#c9b18a'), Math.min(1, r / 0.012) * 0.55); // wilted: browning tips
    return C1;
  });
  const g = mergeGeometries([petals, tubeG])!;
  if (variant === 1) g.rotateX(Math.PI).translate(0, 0.003, 0);
  return g;
}

/** The harsingar flower beyond 4 m: a flat seven-pointed white star with an orange centre (10 triangles; same size and colours). */
export function harsingarFlowerFar(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], w = [0.984, 0.98, 0.96], o = [1, 0.48, 0.1];
  for (let k = 0; k < 7; k++) {
    const a0 = (k / 7) * Math.PI * 2, a1 = ((k + 0.5) / 7) * Math.PI * 2, a2 = ((k + 1) / 7) * Math.PI * 2;
    pos.push(0, 0.0012, 0, Math.cos(a1) * 0.0135, 0.001, Math.sin(a1) * 0.0135, Math.cos(a0) * 0.004, 0.001, Math.sin(a0) * 0.004);
    col.push(...o, ...w, ...w);
    void a2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export interface DebrisSet { cones: THREE.Matrix4[]; rosettes: THREE.Matrix4[]; scales: THREE.Matrix4[]; needles: THREE.Matrix4[]; twigs: THREE.Matrix4[]; flowers: THREE.Matrix4[][] }

/**
 * Debris under its parent trees (local frame): deodar cones (few whole), many more rosettes and loose scales, needle tufts
 * and twigs, scattered in drifting clumps (a cluster process, not a grid: clumps of different sizes, empty gaps between),
 * densest near the trunk and thinning to the crown's edge; partly buried (lower y, tilted), irregular turns.
 * Harsingar flowers under the harsingar only, densest on its downhill side. Nothing on the walking route.
 */
export function debrisPlacements(g: ResolvedGarden, cfg: GardenConfig, onRoute: (x: number, z: number) => boolean): DebrisSet {
  const r = seeded(4242), out: DebrisSet = { cones: [], rosettes: [], scales: [], needles: [], twigs: [], flowers: [[], [], [], []] };
  const m = (x: number, y: number, z: number, yaw: number, tilt: number, s: number) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt * (r() - 0.5), yaw, tilt * (r() - 0.5), 'YXZ')), new THREE.Vector3(s, s, s));
  const scatter = (cx: number, cz: number, crown: number, clumps: number, perClump: number, put: (x: number, z: number, d: number) => void) => {
    for (let c = 0; c < clumps; c++) {
      // a clump: its centre biased towards the trunk, its own size; some clumps are small and sparse
      const a = r() * Math.PI * 2, d = crown * Math.pow(r(), 0.7), cr = 0.25 + r() * 0.8, k = Math.round(perClump * (0.3 + r() * 1.2));
      const ux = cx + Math.sin(a) * d, uz = cz + Math.cos(a) * d;
      for (let i = 0; i < k; i++) {
        const b = r() * Math.PI * 2, e = cr * Math.sqrt(r());
        const x = ux + Math.sin(b) * e, z = uz + Math.cos(b) * e;
        if (!onRoute(x, z)) put(x, z, Math.hypot(x - cx, z - cz) / crown);
      }
    }
  };
  for (const p of g.plants) {
    const sp = p.item.split('_')[0], s = p.scale ?? 1;
    if (sp === 'deodar') {
      const crown = (p.item.includes('young') ? 2.2 : 3.4) * s;
      scatter(p.x, p.z, crown, 9, 7, (x, z, d) => {
        const q = r();
        if (q < 0.06) out.cones.push(m(x, -0.012 - r() * 0.03, z, r() * 6, 0.5, 0.9 + r() * 0.25));         // a few whole cones, sunk
        else if (q < 0.3) out.rosettes.push(m(x, 0.002 - r() * 0.006, z, r() * 6, 0.4, 0.8 + r() * 0.4));
        else if (q < 0.62) out.scales.push(m(x, 0.002 - r() * 0.003, z, r() * 6, 0.9, 0.8 + r() * 0.5));
        else out.needles.push(m(x, 0.001, z, r() * 6, 0.2, 0.8 + r() * 0.6 * (1 - d)));
      });
      scatter(p.x, p.z, crown * 1.1, 3, 2, (x, z) => out.twigs.push(m(x, 0.004 - r() * 0.006, z, r() * 6, 0.15, 0.6 + r() * 0.6)));
    } else if (sp === 'chinar' || sp === 'poplar') {
      scatter(p.x, p.z, 2.5 * s, 3, 2, (x, z) => out.twigs.push(m(x, 0.004, z, r() * 6, 0.15, 0.7 + r() * 0.6)));
    } else if (sp === 'harsingar' && !p.item.endsWith('fallen')) {
      // fallen night-jasmine: a soft carpet under the crown, gathered in drifts (where the night wind left them), thinning
      // outwards, most towards the garden; a few blown onto the stone edge and the nearest bench
      const toward = Math.atan2(cfg.edge.centre[0] - p.x, cfg.edge.centre[1] - p.z);
      const put = (x: number, z: number, y = 0) => {
        const q = r(), v = q < 0.5 ? 0 : q < 0.68 ? 1 : q < 0.86 ? 2 : 3, buried = y === 0 && r() < 0.28;
        out.flowers[v].push(m(x, y + (buried ? -0.004 : 0.001), z, r() * 6, buried ? 0.7 : 0.25, 0.95 + r() * 0.25));
      };
      const flowerFree = (x: number, z: number) => routeDistance(x, z) > 0.45; // the walked line itself stays clear
      for (let c = 0; c < 22; c++) {
        const a = toward + (r() - 0.5) * (r() < 0.7 ? 2.0 : 6.28), d = 2.3 * s * Math.pow(r(), 0.6), cr = 0.12 + r() * 0.45;
        const cx = p.x + Math.sin(a) * d, cz = p.z + Math.cos(a) * d, k = Math.round(10 + r() * 34 * (1 - d / (2.3 * s)));
        for (let i = 0; i < k; i++) {
          const b = r() * 6.283, e = cr * Math.sqrt(r()), x = cx + Math.sin(b) * e, z = cz + Math.cos(b) * e;
          if (flowerFree(x, z) && !onRoute(x, z)) put(x, z);
        }
      }
      // a scatter between the drifts
      for (let i = 0; i < 160; i++) {
        const a = toward + (r() - 0.5) * 3.2, d = 3.4 * s * Math.pow(r(), 0.8), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
        if (flowerFree(x, z)) put(x, z);
      }
      // blown onto the stone edge's snowy top nearest the tree, and onto the slate-roofed bench's seat
      const e = cfg.edge;
      for (let i = 0; i < 14; i++) {
        const a = toward + Math.PI + (r() - 0.5) * 0.35, rad = e.radius + (r() - 0.5) * e.width * 0.6;
        put(e.centre[0] + rad * Math.sin(a), e.centre[1] + rad * Math.cos(a), e.height + 0.04);
      }
      const bench = g.seats.find((q) => q.style === 'slate_roof');
      if (bench) for (let i = 0; i < 6; i++) {
        const t = (r() - 0.5) * 1.2, dz = (r() - 0.5) * 0.3, rot = bench.rot * DEG;
        put(bench.x + Math.cos(rot) * t + Math.sin(rot) * dz, bench.z - Math.sin(rot) * t + Math.cos(rot) * dz, 0.47);
      }
    }
  }
  return out;
}
