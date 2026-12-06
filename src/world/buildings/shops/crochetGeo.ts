/**
 * Crochet flower geometry, round 2 (user review 5 Dec 2026: "they look like paper flowers"). Own work.
 * Real crochet forms with volume:
 *   - rose: the way crochet roses are made, a scalloped strip rolled into a spiral, with thickness and a rounded top edge
 *   - five-petal (padam, anemone-like jewellery flowers): two layers of puffy, pillowed petals and a bobble centre
 *   - tulip: a cupped, thick-walled bloom with pointed petal tips
 *   - bell cluster (buransh), night jasmine (harsingar), bud, leaf with a centre vein stitch
 * UVs: `uv` in stitch units (1 = 12 mm, rows following the rounds or the strip), so the stitch normal map tiles at yarn
 * scale; `uv1.y` = 0..1 towards the outer edge, where an alpha-tested fibre fringe (materials.ts) softens the silhouette.
 * Vertex colour: white takes the instance colour; centres and tubes are coloured.
 */
import * as THREE from 'three';

const ST = 0.014;   // metres per stitch-tile repeat (the photo tile covers about 22 mm of real crochet)
type RGB = [number, number, number];
const WHITE: RGB = [1, 1, 1];

interface Mesh { pos: number[]; uv: number[]; uv1: number[]; col: number[]; idx: number[] }
const mesh = (): Mesh => ({ pos: [], uv: [], uv1: [], col: [], idx: [] });
function vert(m: Mesh, p: [number, number, number], uv: [number, number], edge: number, c: RGB = WHITE, u1 = 0.5): number {
  m.pos.push(...p); m.uv.push(...uv); m.uv1.push(u1, edge); m.col.push(...c);
  return m.pos.length / 3 - 1;
}
function finish(parts: Mesh[]): THREE.BufferGeometry {
  const m = mesh();
  for (const p of parts) { const o = m.pos.length / 3; m.pos.push(...p.pos); m.uv.push(...p.uv); m.uv1.push(...p.uv1); m.col.push(...p.col); m.idx.push(...p.idx.map((i) => i + o)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(m.uv1, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(m.col, 3));
  g.setIndex(m.idx);
  g.computeVertexNormals();
  return g;
}
function grid(m: Mesh, rows: number, cols: number, at: (i: number, j: number) => { p: [number, number, number]; uv: [number, number]; edge: number; c?: RGB }, closeU = false, flip = false) {
  // uv1.x runs around/along the piece (the fibre fringe varies along the edge)
  const base = m.pos.length / 3;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const v = at(i, j); vert(m, v.p, v.uv, v.edge, v.c, i / cols); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (!closeU && i === cols) continue;
    const a = base + j * (cols + 1) + i, b = a + cols + 1;
    if (flip) m.idx.push(a, a + 1, b, a + 1, b + 1, b); else m.idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
}

/**
 * A round of puffy petals: a pillowed top surface and a flatter underside meeting at a rounded rim. Petals are separate
 * lobes (scalloped outline, a valley between them). `seg` = segments per petal, `rings` = rounds from centre to rim.
 */
export function puffyRound(r: number, petals: number, cup: number, puff: number, seg = 3, rings = 3, rot = 0): Mesh {
  const m = mesh(), n = petals * seg;
  const R = (a: number) => r * (0.5 + 0.5 * Math.pow(Math.abs(Math.cos(((a - rot) * petals) / 2)), 0.7));
  const lobe = (a: number) => 0.45 + 0.55 * Math.abs(Math.cos(((a - rot) * petals) / 2));
  const at = (top: boolean) => (i: number, j: number) => {
    const a = (i / n) * Math.PI * 2, t = 0.12 + (0.88 * j) / rings, rr = R(a) * t;
    const bulge = puff * Math.sqrt(Math.max(0, 1 - Math.pow(t, 4))) * lobe(a);
    const y = cup * t * t + (top ? bulge : -bulge * 0.45);
    return { p: [Math.cos(a) * rr, y, Math.sin(a) * rr] as [number, number, number], uv: [(a * rr) / ST, (t * r) / ST] as [number, number], edge: t };
  };
  grid(m, rings, n, at(true), true);
  grid(m, rings, n, at(false), true, true);
  return m;
}

/** A crochet bobble (the flower's centre): a small dome. */
function bobble(r: number, y: number, c: RGB, seg = 7, rows = 2): Mesh {
  const m = mesh();
  grid(m, rows, seg, (i, j) => {
    const a = (i / seg) * Math.PI * 2, t = j / rows, rr = r * Math.sin(Math.PI / 2 * (1 - t) + 0.05);
    return { p: [Math.cos(a) * rr, y + r * 0.7 * Math.sin((Math.PI / 2) * t), Math.sin(a) * rr], uv: [(a * r) / ST, (t * r) / ST], edge: 0, c };
  }, true);
  return m;
}

/**
 * Rolled crochet rose: a scalloped strip wound in a spiral from a tight centre outwards, getting taller then flaring, with
 * a 5 mm wall and a rounded top edge. `steps` along the strip (the triangle budget).
 */
export function rolledRose(r: number, turns = 2.1, steps = 30): THREE.BufferGeometry {
  const m = mesh(), wall = r * 0.2;   // a fat strip, as in the photos (4-6 mm yarn, two rows thick)
  const total = turns * Math.PI * 2;
  // cross-section: 0 inner base, 1 inner top, 2 round crest, 3 outer top, 4 outer base
  grid(m, 4, steps, (i, j) => {
    const s = i / steps, a = s * total, rad = r * (0.12 + 0.88 * Math.pow(s, 0.8));
    const scallop = 0.75 + 0.25 * Math.abs(Math.sin(a * 2.5));
    const h = r * (0.55 + 0.35 * Math.sin(Math.PI * Math.min(1, s * 1.2))) * scallop;
    const flare = s * s * r * 0.35;   // outer turns open outwards
    const side = j < 2 ? -1 : j > 2 ? 1 : 0, top = j === 0 || j === 4 ? 0 : 1;
    const rr = rad + side * wall * 0.5 + (top ? flare : 0);
    const y = top ? h + (j === 2 ? wall * 0.55 : 0) : r * 0.02 * s;
    return { p: [Math.cos(a) * rr, y, Math.sin(a) * rr], uv: [(a * rad) / ST, (j * wall * 1.5 + y) / ST], edge: j === 2 ? 0.97 : 0.4 };
  });
  return finish([m]);
}

/** Tulip: a thick-walled cup (outer and inner walls) with three to six pointed petal tips. */
export function tulip(r: number, h: number, petals = 6, seg = 18, rows = 4, walls = 2): THREE.BufferGeometry {
  const parts: Mesh[] = [];
  for (const inner of walls > 1 ? [false, true] : [false]) {
    const m = mesh(), k = inner ? 0.86 : 1;
    grid(m, rows, seg, (i, j) => {
      const a = (i / seg) * Math.PI * 2, t = j / rows;
      const tip = Math.pow(Math.abs(Math.cos((a * petals) / 4)), 2) * h * 0.22;
      const rr = r * k * Math.sin(0.5 + t * 1.6) * (1 - 0.15 * t * t);
      const y = t * h + (t > 0.7 ? tip * (t - 0.7) / 0.3 : 0) - (inner ? r * 0.08 : 0);
      return { p: [Math.cos(a) * rr, y, Math.sin(a) * rr], uv: [(a * r) / ST, (t * h) / ST], edge: t > 0.85 ? 0.95 : 0.3 };
    }, true, inner);
    parts.push(m);
  }
  return finish(parts);
}

/** A leaf with thickness and a centre vein stitch (a groove along the middle), pointing along +z. */
export function leaf(len: number, w: number, cols = 5, rows = 2): THREE.BufferGeometry {
  const parts: Mesh[] = [];
  for (const under of [false, true]) {
    const m = mesh();
    grid(m, rows, cols, (i, j) => {
      const u = i / cols, v = j / rows - 0.5, half = w * Math.sin(Math.PI * u) * (1 - 0.3 * u);
      const x = v * 2 * half, z = u * len;
      const vein = -0.004 * Math.exp(-Math.pow(v * 8, 2));
      const y = (under ? -1 : 1) * 0.004 * (1 - Math.pow(Math.abs(v) * 2, 2)) + (under ? 0 : vein) + 0.15 * len * u * u;
      return { p: [x, y, z], uv: [z / ST, x / ST], edge: Math.abs(v) > 0.42 ? 0.95 : 0.3 };
    }, false, under);
    parts.push(m);
  }
  return finish(parts);
}

const GOLD: RGB = [1.0, 0.85, 0.45], ORANGE: RGB = [1.0, 0.55, 0.22], GREEN: RGB = [0.62, 0.72, 0.52];

/** The flower kinds: `hero` close-up versions and `lite` for garlands and tiny jewellery pieces. */
export function flowerGeometry(kind: string, lite = false): THREE.BufferGeometry {
  // hero (shelves, window, door) and lite (garlands, jewellery) versions; triangle counts in the unit test budget
  switch (kind) {
    case 'fl-rose': case 'fl-bud': case 'fl-five': case 'fl-harsingar':
      return lite ? roseCard() : roseFace();   // photo cards: crossed far, camera-facing close (rose, five-petal)
    case 'fl-five': {
      const a = puffyRound(0.036, 5, 0.01, 0.007, 2, lite ? 1 : 2);
      const parts = [a, bobble(0.008, 0.008, GOLD, lite ? 5 : 6, 2)];
      if (!lite) { const b = puffyRound(0.022, 5, 0.012, 0.006, 2, 1, Math.PI / 5); b.pos.forEach((v, i) => { if (i % 3 === 1) b.pos[i] = v + 0.004; }); parts.push(b); }
      return finish(parts);
    }
    case 'fl-harsingar': {
      const a = puffyRound(0.028, 6, 0.004, 0.005, 2, lite ? 1 : 2);
      const tube = mesh();
      grid(tube, 1, 5, (i, j) => { const ang = (i / 5) * Math.PI * 2, r = 0.004; return { p: [Math.cos(ang) * r, -j * 0.03, Math.sin(ang) * r], uv: [i, j], edge: 0, c: ORANGE }; }, true);
      return finish([a, bobble(0.006, 0.002, ORANGE, 5, 1), tube]);
    }
    case 'fl-buransh': {
      // a truss of thick little bells around a top one
      const geos: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        const t = tulip(0.016, 0.026, 5, lite ? 5 : 6, lite ? 1 : 2, 1).rotateX(Math.PI);
        const a = (i / 5) * Math.PI * 2;
        geos.push(i === 5 ? t.translate(0, 0.04, 0) : t.rotateZ(0.8).rotateY(-a).translate(Math.cos(a) * 0.022, 0.03, Math.sin(a) * 0.022));
      }
      return mergeKeep(geos);
    }
    case 'fl-tulip': return lite ? tulip(0.022, 0.05, 6, 8, 2, 1) : tulip(0.022, 0.05, 6, 12, 3, 2);
    case 'fl-bud': return tulip(0.013, 0.03, 3, lite ? 5 : 6, lite ? 1 : 2, 1);
    case 'fl-leaf': return leaf(0.06, 0.016, lite ? 3 : 4, 2);
    case 'fl-sprig': {
      // deodar sprig: soft knitted needle tufts (small bobbles) along a twig
      const parts: Mesh[] = [];
      for (let i = 0; i < (lite ? 3 : 4); i++) parts.push(bobble(0.012, 0, GREEN, 5, 2));
      parts.forEach((p, i) => p.pos.forEach((v, k) => { if (k % 3 === 0) p.pos[k] = v + 0.022 * i; if (k % 3 === 1) p.pos[k] = v + (i % 2 ? 0.006 : -0.004); }));
      return finish(parts);
    }
    case 'fl-poinsettia': return mergeKeep([0, 1, 2, 3, 4, 5].map((i) => leaf(0.055, 0.014, 3, 2).rotateY((i / 6) * Math.PI * 2)));
    default: throw new Error(`no crochet geometry ${kind}`);
  }
}

/** The close rose: one quad that the roseFace material turns to the camera (no crossed planes at 1 m). */
export function roseFace(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(0.11, 0.11);
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(new Array(8).fill(0), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3));
  return g;
}

/** The rose card: two crossed quads carrying the photo rose (an impostor for garlands and tiny jewellery roses). */
export function roseCard(): THREE.BufferGeometry {
  const a = new THREE.PlaneGeometry(0.11, 0.11).translate(0, 0.04, 0), b = a.clone().rotateY(Math.PI / 2), c = new THREE.PlaneGeometry(0.11, 0.11).rotateX(-Math.PI / 2).translate(0, 0.035, 0);
  const geos = [a, b, c].map((g) => { g.setAttribute('uv1', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count * 2).fill(0), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count * 3).fill(1), 3)); return g; });
  return mergeKeep(geos);
}

function mergeKeep(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], uv1: number[] = [], col: number[] = [], idx: number[] = [];
  for (const g of list) {
    const o = pos.length / 3;
    pos.push(...(g.getAttribute('position').array as Float32Array)); nor.push(...(g.getAttribute('normal').array as Float32Array));
    uv.push(...(g.getAttribute('uv').array as Float32Array)); uv1.push(...(g.getAttribute('uv1').array as Float32Array)); col.push(...(g.getAttribute('color').array as Float32Array));
    idx.push(...Array.from(g.index!.array as ArrayLike<number>).map((i) => i + o));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** The crochet stitch normal map (own work): rounds of single-crochet V stitches with the loop tops, 256 px, 2 x 2 stitches. */
export function stitchNormalMap(): THREE.DataTexture {
  const N = 256, h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const row = Math.floor(y / 128), off = (row % 2) * 64, u = ((x + off) % 128) / 128, v = (y % 128) / 128;
    // a V stitch: two plump legs leaning in, a loop top across the row, a gap between rows
    const legs = Math.max(0, 1 - Math.abs(Math.abs(u - 0.5) * 2 - 0.5 * (1 - v)) * 3.0) * Math.sin(Math.PI * Math.min(1, v * 1.15));
    const loop = v > 0.82 ? Math.max(0, 1 - Math.abs(v - 0.9) * 14) * (0.6 + 0.4 * Math.sin(u * Math.PI * 2)) : 0;
    // fine plied-yarn twist on top
    const ply = 0.08 * Math.sin((u + v) * Math.PI * 18);
    h[y * N + x] = Math.max(legs, loop) + ply * (legs > 0.2 ? 1 : 0);
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (xx: number, yy: number) => h[((yy + N) % N) * N + ((xx + N) % N)];
    const dx = (at(x + 1, y) - at(x - 1, y)) * 3.2, dy = (at(x, y + 1) - at(x, y - 1)) * 3.2, l = Math.hypot(dx, dy, 1);
    data.set([(-dx / l) * 127 + 128, (-dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], (y * N + x) * 4);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Fibre fringe as an alpha map on uv1: opaque inside, loose yarn fibres in the outer 10% of each petal (alpha-tested). */
export function fringeAlphaMap(): THREE.DataTexture {
  const W = 128, H = 64, data = new Uint8Array(W * H * 4);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const fibre = Array.from({ length: W }, () => (rnd() < 0.35 ? 0.95 + rnd() * 0.05 : 1.01));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = y / (H - 1), a = v < 0.95 || v < fibre[x] ? 255 : 0;
    data.set([a, a, a, 255], (y * W + x) * 4);
  }
  const t = new THREE.DataTexture(data, W, H);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(9, 1); t.channel = 1;
  t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}
