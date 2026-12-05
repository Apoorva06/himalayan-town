/**
 * The Everlasting Garden (crochet flowers and jewellery, the user's own brand): the street's showpiece and its pastel
 * accent. Own work throughout: low-poly crochet flower heads (a few dozen triangles each, instanced across the street),
 * a procedural crochet-stitch normal map and a lace curtain painted on canvases at runtime (no image files).
 *
 * Signature flowers, all in crochet: buransh (rhododendron, deep rose clusters), padam (wild Himalayan cherry blossom,
 * pale pink), harsingar (night jasmine: white with an orange tube), deodar sprigs, winter poinsettias, plus roses and
 * camellias for the bouquets. Outside, the garlands carry a dusting of snow (a shader mix towards white on upward faces).
 */
import * as THREE from 'three';
import type { ShopDef, ShopState } from '../../config/shops';
import { stateFeatures } from '../../config/shops';
import type { Dims } from './build';
import type { Inst } from './goods';
import { ShopKit, atlasUV, block, cylinder, lathe, quad, setBevel } from './kit';
import { regionUV } from './signs';
import { flowerGeometry } from './crochetGeo';

/* ---------- palette: soft, warm pastels (not candy) ---------- */
export const GARDEN = {
  rose: '#d49aa6', blush: '#f0cac8', cream: '#f6efe4', sky: '#c4c8dc', sage: '#aebd9c', lilac: '#bfaad4',
  buransh: '#c4707e', padam: '#f2cdd2', harsingar: '#f6f1e6', poinsettia: '#b4424a', leaf: '#6f8a5a', deodar: '#3f5a44', kraft: '#dcbf9a',
};

/* ---------- flower geometry (vertex colours: petals white = take the instance colour; centres coloured) ---------- */

function withColour(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number) => [number, number, number]): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  const pos = n.getAttribute('position') as THREE.BufferAttribute, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) col.set(fn(pos.getX(i), pos.getY(i), pos.getZ(i)), i * 3);
  n.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) n.deleteAttribute(a);
  if (!n.getAttribute('normal')) n.computeVertexNormals();
  return n;
}

/** A disc of petals: radius scalloped by `petals`, cupped upwards, a raised centre. Faces +y. ~ 2 x seg triangles. */
function petalDisc(r: number, petals: number, cup: number, seg = 20): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  pos.push(0, cup * 0.6, 0); uv.push(0.5, 0.5);
  for (const ring of [0.45, 1]) for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, scallop = 0.72 + 0.28 * Math.abs(Math.cos((a * petals) / 2));
    const rr = r * ring * (ring === 1 ? scallop : 1);
    pos.push(Math.cos(a) * rr, cup * ring * ring, Math.sin(a) * rr); uv.push(0.5 + Math.cos(a) * ring * 0.5, 0.5 + Math.sin(a) * ring * 0.5);
  }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + i + 1, 1 + i);
  for (let i = 0; i < seg; i++) { const a = 1 + i, b = 1 + seg + 1 + i; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Rose / camellia: three nested cups, the inner ones tighter and taller (a crochet rosette). */
function rosette(r: number): THREE.BufferGeometry {
  const parts = [petalDisc(r, 5, r * 0.4, 12), petalDisc(r * 0.6, 4, r * 0.75, 8).rotateY(0.6).translate(0, r * 0.18, 0)];
  return mergeColoured(parts.map((p, i) => withColour(p, () => [1 - i * 0.06, 1 - i * 0.1, 1 - i * 0.08])));
}

function mergeColoured(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
  for (const p of parts) {
    pos.push(...(p.getAttribute('position').array as Float32Array)); nor.push(...(p.getAttribute('normal').array as Float32Array));
    uv.push(...(p.getAttribute('uv').array as Float32Array)); col.push(...(p.getAttribute('color').array as Float32Array));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const ORANGE: [number, number, number] = [1.0, 0.55, 0.22], GOLD: [number, number, number] = [1.0, 0.85, 0.45];

/** Flower kinds, unit size about 5-8 cm across; their material is the crochet stitch (instance colour = petal colour). */
export const FLOWER_GEOMETRY_OLD: Record<string, () => THREE.BufferGeometry> = {
  // roses and camellias for bouquets and garlands
  'fl-rose': () => rosette(0.04),
  // five petals with a coloured eye: padam (cherry blossom), harsingar (orange tube), anemone-like jewellery flowers
  'fl-five': () => withColour(petalDisc(0.032, 5, 0.008, 14), (x, _y, z) => (Math.hypot(x, z) < 0.008 ? GOLD : [1, 1, 1])),
  'fl-harsingar': () => mergeColoured([withColour(petalDisc(0.026, 6, 0.004, 18), (x, _y, z) => (Math.hypot(x, z) < 0.006 ? ORANGE : [1, 1, 1])),
    withColour(new THREE.CylinderGeometry(0.004, 0.003, 0.03, 5).translate(0, -0.015, 0), () => ORANGE)]),
  // buransh: a dome of five bells (a rhododendron truss)
  'fl-buransh': () => mergeColoured([0, 1, 2, 3, 4, 5].map((i) => {
    const a = (i / 5) * Math.PI * 2, up = i === 5;
    const bell = withColour(new THREE.ConeGeometry(0.018, 0.026, 7, 1, true).rotateX(Math.PI), () => [1, 1, 1]);
    return up ? bell.translate(0, 0.022, 0) : bell.rotateZ(0.7).rotateY(-a).translate(Math.cos(a) * 0.02, 0.01, Math.sin(a) * 0.02);
  })),
  // poinsettia: six long bracts in a star with a gold centre
  'fl-poinsettia': () => mergeColoured([...[0, 1, 2, 3, 4, 5].map((i) => withColour(new THREE.PlaneGeometry(0.022, 0.06).rotateX(-Math.PI / 2 + 0.25).translate(0, 0, 0.032).rotateY((i / 6) * Math.PI * 2 + 0.2), () => [1, 1, 1])),
    withColour(new THREE.SphereGeometry(0.008, 6, 4), () => GOLD)]),
  // a leaf (diamond) and a deodar sprig (a few needle tufts along a twig)
  // a half-open bud: a closed cup of petals
  'fl-bud': () => withColour(new THREE.ConeGeometry(0.016, 0.034, 7).rotateX(Math.PI).translate(0, 0.017, 0), () => [1, 1, 1]),
  'fl-leaf': () => withColour(new THREE.CircleGeometry(0.03, 6).scale(0.55, 1, 1).rotateX(-Math.PI / 2 + 0.3).translate(0, 0, 0.028), () => [1, 1, 1]),
  'fl-sprig': () => mergeColoured([0, 1, 2, 3].map((i) => withColour(new THREE.ConeGeometry(0.014, 0.06, 5).rotateZ(-Math.PI / 2 + (i % 2 ? 0.5 : -0.5)).translate(0.02 + i * 0.03, 0, 0), () => [1, 1, 1]))),
  // yarn ball (the wool texture reads as wound yarn)
  yarn: () => withColour(new THREE.SphereGeometry(0.06, 8, 6), () => [1, 1, 1]),
  // kraft paper cone for a bouquet (open top), and a jewellery box with its cream card
  kraft: () => withColour(new THREE.ConeGeometry(0.11, 0.3, 9, 1, true).rotateX(Math.PI).translate(0, 0.15, 0), () => [1, 1, 1]),
  jbox: () => { setBevel(0.004); const g = block(-0.06, 0.06, 0, 0.025, -0.075, 0.075); setBevel(0); return withColour(g, () => [1, 1, 1]); },
  jcard: () => withColour(new THREE.PlaneGeometry(0.1, 0.13).rotateX(-Math.PI / 2 + 0.35).translate(0, 0.045, 0), () => [1, 1, 1]),
  bulb: () => withColour(new THREE.SphereGeometry(0.022, 7, 5).scale(1, 1.3, 1), () => [1, 1, 1]),
};

/** Crochet kinds, round 2 (crochetGeo.ts): thick, rolled and pillowed forms; '~snow' and '~lite' use the lighter version. */
const CROCHET_KINDS = ['fl-rose', 'fl-five', 'fl-harsingar', 'fl-buransh', 'fl-tulip', 'fl-bud', 'fl-leaf', 'fl-sprig', 'fl-poinsettia'];
export const FLOWER_GEOMETRY: Record<string, () => THREE.BufferGeometry> = {
  // five-petal flowers use the lighter version everywhere (the hero roses carry the close-up detail now)
  ...Object.fromEntries(CROCHET_KINDS.map((k) => [k, () => flowerGeometry(k, k === 'fl-five')])),
  yarn: FLOWER_GEOMETRY_OLD.yarn, kraft: FLOWER_GEOMETRY_OLD.kraft, jbox: FLOWER_GEOMETRY_OLD.jbox, jcard: FLOWER_GEOMETRY_OLD.jcard, bulb: FLOWER_GEOMETRY_OLD.bulb,
};
export const FLOWER_GEOMETRY_LITE: Record<string, () => THREE.BufferGeometry> = Object.fromEntries(CROCHET_KINDS.map((k) => [k, () => flowerGeometry(k, true)]));

/** Material per goods kind added here (the batch looks these up). */
export const FLOWER_MAT: Record<string, string> = {
  'fl-rose': 'crochet', 'fl-tulip': 'crochet', 'fl-bud': 'crochet', 'fl-five': 'crochet', 'fl-harsingar': 'crochet', 'fl-buransh': 'crochet', 'fl-poinsettia': 'crochet', 'fl-leaf': 'crochet', 'fl-sprig': 'crochet',
  yarn: 'wool', kraft: 'kraft', jbox: 'jbox', jcard: 'jbox', bulb: 'bulb',
};

/* ---------- textures (own work, painted at runtime) ---------- */

/** Crochet stitch relief as a normal map: staggered rows of little V stitches (single crochet), 128 px tile. */
export function crochetNormalMap(): THREE.Texture {
  const N = 128, h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const row = Math.floor(y / 16), off = (row % 2) * 8, u = ((x + off) % 16) / 16, v = (y % 16) / 16;
    // a V: two lobes leaning outwards, a dip between rows
    const lobe = Math.max(0, 1 - Math.abs(Math.abs(u - 0.5) * 2 - 0.55 * (1 - v)) * 3.2) * Math.sin(v * Math.PI);
    h[y * N + x] = lobe;
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (xx: number, yy: number) => h[((yy + N) % N) * N + ((xx + N) % N)];
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2, dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
    const l = Math.hypot(dx, dy, 1);
    data.set([(-dx / l) * 127 + 128, (-dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], (y * N + x) * 4);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Crochet lace (filet with shell edging), cream on transparent: the window curtain. */
export function laceTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#f4ece0'; g.fillStyle = '#f4ece0'; g.lineWidth = 3;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, 128); g.stroke(); g.beginPath(); g.moveTo(0, i * 16); g.lineTo(128, i * 16); g.stroke(); }
  // filled blocks make a flower in the filet grid
  for (const [x, y] of [[3, 2], [4, 2], [2, 3], [5, 3], [3, 4], [4, 4], [3, 3], [4, 3], [2, 5], [5, 5]]) g.fillRect(x * 16, y * 16, 16, 16);
  for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(i * 16 + 8, 6, 7, Math.PI, 0); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- the garden's layout ---------- */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface GardenExtras { bulbs: [number, number, number][]; lace: { x: number; y: number; z: number; w: number; h: number; ry: number }[] }

/**
 * Everything that makes the Everlasting Garden: garlands (outside, snow-dusted), string lights, baskets of yarn and
 * bouquets by the door, a hanging flower basket on the lantern bracket, the lace curtain, and inside the white arched
 * shelves with kraft bouquets, the jewellery table (black and kraft boxes with cream cards) and the personalised-gifts corner.
 */
export function buildGarden(s: ShopDef, state: ShopState, d: Dims, k: ShopKit, out: Inst[]): GardenExtras {
  const f = stateFeatures(state), r = rng(s.style.seed * 13 + 5), jit = (a: number) => (r() - 0.5) * 2 * a;
  const { hw, hd, T, P, CF, counterH, openX, G, roof, cx0, cx1 } = d;
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const PASTEL = [GARDEN.rose, GARDEN.rose, GARDEN.blush, GARDEN.blush, GARDEN.cream, GARDEN.lilac, GARDEN.lilac, GARDEN.padam, GARDEN.sage];
  const flower = (p: [number, number, number], scale = 1, outside = false, kind?: string, colour?: string) => {
    const kd = kind ?? pick(['fl-rose', 'fl-rose', 'fl-rose', 'fl-five', 'fl-five', 'fl-tulip', 'fl-bud', 'fl-buransh', 'fl-harsingar']);
    const base = colour ?? (kd === 'fl-buransh' ? GARDEN.buransh : kd === 'fl-harsingar' ? GARDEN.harsingar : pick(PASTEL));
    // thread dye lots: each flower a touch lighter, darker or warmer than its neighbours
    const c = '#' + new THREE.Color(base).offsetHSL(jit(0.012), jit(0.05), jit(0.04)).getHexString();
    const k2 = outside ? `${kd}~snow` : kd;
    out.push({ kind: k2, p, r: [jit(0.5) + (outside ? 0.9 : 0), r() * 6, jit(0.4)], s: (kd === 'fl-rose' ? 0.95 : 0.72) * scale * (0.85 + r() * 0.3), c });
  };
  const leaf = (p: [number, number, number], outside = false) => out.push({ kind: outside ? 'fl-leaf~snow' : 'fl-leaf', p, r: [jit(0.6), r() * 6, jit(0.6)], s: 0.9 + r() * 0.4, c: pick([GARDEN.leaf, GARDEN.sage, '#7a9a66']) });
  const bulbs: [number, number, number][] = [];

  /** A garland between two points: a soft catenary of flowers, leaves and deodar sprigs. */
  const garland = (a: [number, number, number], b: [number, number, number], sag: number, step = 0.1) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(len / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag;
      const p: [number, number, number] = [a[0] + (b[0] - a[0]) * t + jit(0.02), y + jit(0.02), a[2] + (b[2] - a[2]) * t + jit(0.02)];
      if (i % 3 === 1) out.push({ kind: 'fl-sprig~snow', p, r: [0, r() * 6, jit(0.5)], s: 1.1, c: GARDEN.deodar });
      else flower(p, 2.6, true);
      if (i % 5 === 0) flower([p[0] + jit(0.03), p[1] - 0.06 + jit(0.02), p[2] + 0.03], 2.0, true, 'fl-bud');
      if (i % 3 === 0) leaf([p[0] + jit(0.04), p[1] - 0.04, p[2] + 0.02], true);
    }
  };
  /** String lights: bulbs hanging from a wire along a catenary. */
  const lights = (a: [number, number, number], b: [number, number, number], sag: number, step = 0.32) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(len / step));
    let prev = a;
    for (let i = 1; i <= n; i++) {
      const t = i / n, p: [number, number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
      const dl = Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
      const dir = new THREE.Vector3(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      k.add('shell', 'iron', cylinder(0, 0, dl, 0, 0.003, 0.003, 3).applyQuaternion(q).translate(...prev), '#3a3028', false);
      if (i < n) { out.push({ kind: 'bulb', p: [p[0], p[1] - 0.035, p[2]] }); bulbs.push([p[0], p[1] - 0.035, p[2]]); }
      prev = p;
    }
  };

  /* ---------- outside ---------- */
  // garlands along both bargeboards (gable to eave), across the balcony rail and over the sign
  const fz = roof.front + 0.05;
  for (const sx of [-1, 1]) {
    garland([sx * 0.15, roof.ridgeY - 0.22, fz], [sx * roof.span * 0.55, roof.ridgeY - 0.22 - (roof.ridgeY - roof.eaveY) * 0.55, fz], 0.06);
    garland([sx * roof.span * 0.55, roof.ridgeY - 0.22 - (roof.ridgeY - roof.eaveY) * 0.55, fz], [sx * roof.span * 0.95, roof.eaveY - 0.18, fz], 0.08);
    lights([sx * 0.1, roof.ridgeY - 0.12, fz + 0.04], [sx * roof.span * 0.98, roof.eaveY - 0.08, fz + 0.04], 0.22);
  }
  const bz = CF + 0.47;
  garland([-hw + 0.1, G + 0.86, bz + 0.04], [0, G + 0.84, bz + 0.04], 0.2, 0.085);
  garland([0, G + 0.84, bz + 0.04], [hw - 0.1, G + 0.86, bz + 0.04], 0.2, 0.085);
  lights([-hw - 0.1, G - 0.05, CF + 0.32], [hw + 0.1, G - 0.05, CF + 0.32], 0.25, 0.3);
  // swag over the counter opening (under the lintel pendants)
  garland([-openX + 0.05, d.lintelY - 0.12, CF + 0.2], [openX - 0.05, d.lintelY - 0.12, CF + 0.2], 0.16, 0.12);

  // baskets of yarn and bouquets by the door (both sides of the counter), on the snowy apron
  const wicker = (x: number, y: number, z: number, rad: number, hgt: number, group: 'shell' | 'interior' = 'shell') => {
    k.add(group, 'linen', lathe([[0.0, 0], [rad * 0.8, 0], [rad, hgt * 0.8], [rad * 1.05, hgt], [rad * 0.98, hgt * 1.02], [rad * 0.9, hgt * 0.4], [0.0, 0.01]], x, y, z, 14), '#c9a77a');
    k.add(group, 'linen', cylinder(0, 0, 0.025, 0, rad * 1.06, rad * 1.06, 14).translate(x, y + hgt - 0.01, z), '#a8865a');
  };
  const basket = (x: number, z: number, yarn: boolean) => {
    wicker(x, 0, z, 0.2, 0.22);
    for (let i = 0; i < (yarn ? 6 : 5); i++) {
      const a = (i / 6) * Math.PI * 2, rr = i === 0 ? 0 : 0.09;
      const p: [number, number, number] = [x + Math.cos(a) * rr, 0.24 + (i === 0 ? 0.06 : 0), z + Math.sin(a) * rr];
      if (yarn) out.push({ kind: 'yarn', p, r: [r() * 6, r() * 6, 0], s: 0.9 + r() * 0.3, c: pick([GARDEN.rose, GARDEN.sky, GARDEN.cream, GARDEN.sage, GARDEN.lilac]) });
      else { out.push({ kind: 'kraft', p: [p[0], 0.14, p[2]], r: [jit(0.25), 0, jit(0.25)], c: GARDEN.kraft }); for (let j = 0; j < 7; j++) flower([p[0] + jit(0.07), 0.47 + jit(0.04), p[2] + jit(0.07)], 2.4, true); }
    }
  };
  if (f.fullDisplay) {
    basket(-openX + 0.2, CF + 0.75, true);
    basket(-openX + 0.75, CF + 0.95, false);
    basket(openX - 0.75, CF + 0.95, true);
    basket(openX - 0.15, CF + 0.8, false);
  }
  // a hanging basket of crochet flowers below the lantern bracket (the lantern hangs on the other side of the post)
  const bladeSide = Math.sign(s.anchors.blade[0]) || 1, lx = -bladeSide * (hw - 0.18), ly = d.lintelY - 0.3;
  const hb: [number, number, number] = [lx + bladeSide * 0.32, ly - 0.25, CF + 0.32];
  k.add('shell', 'crate', lathe([[0.0, 0], [0.1, 0.02], [0.15, 0.1], [0.16, 0.14], [0.0, 0.13]], ...hb, 10), '#e0d0b0');
  for (const sx of [-1, 1]) k.add('shell', 'iron', cylinder(0, 0, 0.42, 0, 0.003, 0.003, 3).rotateZ(sx * 0.32).translate(hb[0] - sx * 0.12, hb[1] + 0.13, hb[2]), '#3a3028', false);
  k.add('shell', 'iron', block(-0.01, 0.01, -0.01, 0.01, -0.01, 0.01).scale(1, 1, 1).translate(hb[0], hb[1] + 0.53, hb[2]), '#3a3028', false);
  k.add('shell', 'iron', block(-0.012, 0.012, -0.012, 0.012, 0, 0.3).translate(hb[0], hb[1] + 0.55, CF + 0.05), '#3a3028', false);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; flower([hb[0] + Math.cos(a) * 0.12, hb[1] + 0.16 + (i % 2) * 0.04, hb[2] + Math.sin(a) * 0.12], 2.3, true); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.4; flower([hb[0] + Math.cos(a) * 0.14, hb[1] + 0.02, hb[2] + Math.sin(a) * 0.14], 1.9, true, 'fl-bud'); }
  flower([hb[0], hb[1] + 0.22, hb[2]], 1.8, true, 'fl-buransh');
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; leaf([hb[0] + Math.cos(a) * 0.15, hb[1] + 0.1, hb[2] + Math.sin(a) * 0.15], true); }

  // the loft window: a lace curtain (tied to the sides) and bouquets on the sill behind it
  const { y: winY, z: wallZ, w: winW } = d.win;
  const lace: GardenExtras['lace'] = [
    { x: -winW / 2 + 0.2, y: winY, z: wallZ - 0.05, w: 0.4, h: 0.72, ry: 0 },
    { x: winW / 2 - 0.2, y: winY, z: wallZ - 0.05, w: 0.4, h: 0.72, ry: 0 },
    { x: 0, y: winY + 0.28, z: wallZ - 0.048, w: winW, h: 0.16, ry: 0 },
  ];
  for (let i = 0; i < 16; i++) flower([-winW / 2 + 0.12 + i * ((winW - 0.24) / 15), winY - 0.36 + jit(0.02) + (i % 2) * 0.04, wallZ + 0.05 + (i % 3) * 0.02], 2.6, true);
  k.add('shell', 'linen', block(-winW / 2, winW / 2, winY - 0.46, winY - 0.37, wallZ + 0.02, wallZ + 0.13), '#b89a72');   // the window box
  for (const ex of [-winW / 2 + 0.12, winW / 2 - 0.12]) { out.push({ kind: 'kraft', p: [ex, winY - 0.37, wallZ + 0.08], r: [0, r() * 6, 0], s: 1.3, c: GARDEN.kraft }); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; flower([ex + Math.cos(a) * 0.08, winY + 0.02 + (i % 2) * 0.05, wallZ + 0.08 + Math.sin(a) * 0.06], 3.0, true); } }

  if (!f.fullDisplay) return { bulbs, lace };

  /* ---------- inside: white arched shelves ---------- */
  const back = -hd + T + 0.02, archW = Math.min(1.7, 2 * openX - 1.0), archTop = G - 0.45;
  const white = '#f6f2ea';
  const archR = archW / 2, springY = archTop - archR;
  // jambs and the arch (blocks along a semicircle), shelves inside and either side
  for (const sx of [-1, 1]) k.add('interior', 'plaster', block(sx * archR - 0.06, sx * archR + 0.06, P, springY, back, back + 0.3)
      , white);
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI, a1 = ((i + 1) / 12) * Math.PI, am = (a0 + a1) / 2;
    k.add('interior', 'plaster', block(-0.065, 0.065, -archR * (a1 - a0) / 2 - 0.01, archR * (a1 - a0) / 2 + 0.01, back, back + 0.3).rotateZ(am).translate(Math.cos(am) * archR, springY + Math.sin(am) * archR, 0), white);
  }
  const inShelf = [P + 0.45, P + 0.95, P + 1.45], outShelf = [P + 0.7, P + 1.25, P + 1.8];
  for (const y of inShelf) k.add('interior', 'plaster', block(-archR + 0.06, archR - 0.06, y - 0.03, y, back, back + 0.3), white);
  for (const sx of [-1, 1]) for (const y of outShelf) k.add('interior', 'plaster', block(sx > 0 ? archR + 0.06 : -openX + 0.02, sx > 0 ? openX - 0.02 : -archR - 0.06, y - 0.03, y, back, back + 0.28), white);
  // a soft painted rose-white back panel inside the arch
  k.add('interior', 'plaster', block(-archR, archR, P, springY + archR * 0.98, back - 0.005, back + 0.005), '#f3e2e0');

  /** A bouquet: kraft cone with 5-9 crochet flowers and leaves. */
  const bouquet = (x: number, y: number, z: number, tilt = 0, big = 1) => {
    out.push({ kind: 'kraft', p: [x, y, z], r: [tilt, r() * 6, jit(0.1)], s: big * 0.75, c: pick([GARDEN.kraft, '#d6b48a', '#efe6d6']) });
    const n = Math.round((6 + Math.floor(r() * 3)) * Math.min(1.4, big)), theme = pick([['fl-rose', 'fl-bud'], ['fl-tulip', 'fl-tulip', 'fl-bud'], ['fl-rose', 'fl-five', 'fl-bud'], ['fl-harsingar', 'fl-rose'], ['fl-tulip', 'fl-rose', 'fl-five'], ['fl-buransh', 'fl-rose', 'fl-bud'], ['fl-five', 'fl-sprig', 'fl-rose']]);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r();
      const ring = i === 0 ? 0 : i < n / 2 ? 1 : 1.9, kd = pick(theme), p: [number, number, number] = [x + Math.cos(a) * 0.065 * big * ring * 1.2, y + 0.23 * big + (2 - ring) * 0.035 * big + jit(0.015), z + Math.sin(a) * 0.065 * big * ring * 1.2 + tilt * 0.08];
      if (kd === 'fl-sprig') out.push({ kind: 'fl-sprig', p, r: [0, r() * 6, 0.6], c: GARDEN.deodar });
      else flower(p, 2.6 + big * 1.2, false, kd);
    }
    for (let i = 0; i < 3; i++) leaf([x + jit(0.07), y + 0.27 * big, z + jit(0.07)]);
  };
  // fewer, much fuller bouquets: two per arched shelf, big heads spilling over the kraft
  for (const [k, y] of inShelf.entries()) for (let i = 0; i < (k === 2 ? 1 : 2); i++) bouquet(k === 2 ? 0 : -archR * 0.45 + i * archR * 0.9, y, back + 0.15, 0, 1.25);
  bouquet(0, P, back + 0.2, 0, 1.6);
  // statement bouquets: two at the ends of the counter, seen from the street
  // statement bouquets: the camera-facing photo roses (they read better than the model at the shop's triangle budget;
  // the CC BY 4.0 model rose is used for the jewellery, where it is small)
  bouquet(cx0 + 0.18, counterH, CF - 0.3, -0.15, 1.7);
  bouquet(cx1 - 0.18, counterH, CF - 0.3, -0.15, 1.7);
  for (const sx of [-1, 1]) for (const y of outShelf) {
    const x = sx * (archR + (openX - archR) / 2);
    if (r() < 0.5) bouquet(x, y, back + 0.14, 0, 0.7);
    else { for (let i = 0; i < 4; i++) out.push({ kind: 'yarn', p: [x - 0.12 + i * 0.08, y + 0.05, back + 0.12], s: 0.75, c: pick(PASTEL) }); }
  }
  // tall bouquets in two floor baskets inside, flanking the arch
  for (const sx of [-1, 1]) { wicker(sx * (archR + 0.35), P, back + 0.55, 0.22, 0.26, 'interior'); for (let i = 0; i < 5; i++) bouquet(sx * (archR + 0.35) + jit(0.1), P + 0.14, back + 0.55 + jit(0.1), jit(0.3), 1.0); }

  // bouquets hung upside down to dry-look from a ceiling rail behind the lintel, each with a ribbon and a handwritten tag
  {
    const y = d.beamY - 0.2, z = CF - 0.55;
    k.add('interior', 'honey', cylinder(0, -openX + 0.2, openX - 0.2, 0, 0.012, 0.012, 6).rotateZ(-Math.PI / 2).translate(0, y, z), '#f4ece0');
    for (let x = -openX + 0.35; x < openX - 0.3; x += 0.42) {
      k.add('interior', 'linen', cylinder(x, y - 0.12, y, z, 0.003, 0.003, 3), '#d8a0a8', false);
      out.push({ kind: 'kraft', p: [x, y - 0.12, z], r: [Math.PI, r() * 6, jit(0.1)], s: 0.7, c: pick([GARDEN.kraft, '#efe6d6']) });
      for (let i = 0; i < 6; i++) flower([x + jit(0.05), y - 0.36 + jit(0.03), z + jit(0.05)], 1.4, false, pick(['fl-rose', 'fl-bud', 'fl-five', 'fl-bud']));
      out.push({ kind: 'jcard', p: [x + 0.06, y - 0.2, z + 0.06], r: [Math.PI / 2 - 0.35, 0, jit(0.3)], s: 0.45, c: '#f6efe2' });
    }
  }

  /* ---------- the jewellery table (the counter): black and kraft boxes with cream cards and tiny flowers ---------- */
  const cz = CF - 0.25;
  // a cream runner first
  k.add('interior', 'linen', block(cx0 + 0.08, cx1 - 0.08, counterH, counterH + 0.004, cz - 0.2, cz + 0.2), '#f4ece0');
  const nBox = Math.floor((cx1 - cx0 - 0.4) / 0.16);
  for (let i = 0; i < nBox; i++) for (let j = 0; j < 2; j++) {
    const x = cx0 + 0.2 + i * 0.16 + (j ? 0.05 : 0), z = cz - 0.08 + j * 0.17, y = counterH + 0.004;
    if ((i + j) % 5 === 4) continue;   // gaps, as on a real table
    const black = (i + j) % 3 !== 1;
    out.push({ kind: 'jbox', p: [x, y, z], r: [0, jit(0.08), 0], c: black ? '#26221f' : GARDEN.kraft });
    out.push({ kind: 'jcard', p: [x, y + 0.004, z], r: [0, jit(0.08), 0], c: '#f3ece0' });
    // earrings: a pair of tiny flowers; necklaces and brooches: one
    const kd = pick(['fl-five', 'fl-rose', 'fl-buransh', 'fl-harsingar', 'fl-five']);
    const col = kd === 'fl-five' ? pick([GARDEN.cream, GARDEN.padam, GARDEN.lilac, GARDEN.sky]) : undefined;
    const pair = r() < 0.6;
    for (const ex of pair ? [-0.022, 0.022] : [0]) out.push({ kind: `${kd}~lite`, p: [x + ex, y + 0.06, z - 0.012], r: [1.0, 0, 0], s: 0.36, c: col ?? (kd === 'fl-buransh' ? GARDEN.buransh : kd === 'fl-harsingar' ? GARDEN.harsingar : pick([GARDEN.rose, GARDEN.blush])) });
  }
  // a little tiered stand with brooches at one end
  k.add('interior', 'plaster', lathe([[0.0, 0], [0.12, 0], [0.12, 0.02], [0.02, 0.02], [0.02, 0.16], [0.08, 0.16], [0.08, 0.18], [0.0, 0.18]], cx1 - 0.2, counterH, cz, 14), white);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; flower([cx1 - 0.2 + Math.cos(a) * 0.09, counterH + 0.03, cz + Math.sin(a) * 0.09], 0.5, false); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; flower([cx1 - 0.2 + Math.cos(a) * 0.05, counterH + 0.19, cz + Math.sin(a) * 0.05], 0.45, false); }

  // a single rose in a little stem vase at eye level (the photo rose)
  {
    const vx = (cx0 + cx1) / 2 + 0.25, vz = CF - 0.44;
    k.add('interior', 'plaster', lathe([[0.0, 0], [0.035, 0], [0.045, 0.04], [0.03, 0.12], [0.018, 0.17], [0.024, 0.19], [0.0, 0.185]], vx, counterH, vz, 16), '#f4efe6');
    k.add('interior', 'linen', cylinder(vx, counterH + 0.17, counterH + 0.27, vz, 0.003, 0.003, 5), '#7f9a66', false);
    out.push({ kind: 'fl-rose', p: [vx, counterH + 0.22, vz], s: 1.35, c: GARDEN.blush });
    for (const a of [0.8, -0.9]) out.push({ kind: 'fl-leaf', p: [vx, counterH + 0.21, vz], r: [0.5, a, 0], s: 1.2, c: GARDEN.sage });
  }

  /* ---------- the personalised-gifts corner (side shelf, the side away from the shopkeeper) ---------- */
  const gs = -Math.sign(s.anchors.shopkeeper[0]) || -1, gx = gs * (openX - 0.18);
  for (let i = 0; i < 4; i++) out.push({ kind: 'gift', p: [gx, P + 1.15, -0.75 + i * 0.3], r: [0, Math.PI / 2 + jit(0.1), 0], c: pick(['#f0dede', '#e6efe6', '#efe6d6', '#e4e8f0']) });
  for (let i = 0; i < 3; i++) out.push({ kind: 'gift', p: [gx, P + 0.62, -0.6 + i * 0.35], r: [0, Math.PI / 2, 0], s: 1.2, c: pick(['#f0dede', '#efe6d6']) });
  k.add('interior', 'atlas', atlasUV(quad(0.34, 0.22, 0, 0, 0, 0, gs > 0 ? -Math.PI / 2 : Math.PI / 2), regionUV('gifts', 2)).translate(gx + gs * 0.15, P + 1.55, -0.3), '#ffffff', false);
  return { bulbs, lace };
}
