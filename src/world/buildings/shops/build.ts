/**
 * The shared Kath-Kuni shopfront module: one builder, six variants from shops.json (width, roof form and pitch, sign style,
 * canopy, loft, carving level, seed for the hand-made irregularities), three states. Pure geometry (no React), so the unit
 * tests count triangles and check the state switch.
 *
 * Section (local frame, +z = street): stone plinth -> open counter between two carved corner posts -> carved lintel with
 * pendants -> painted sign band -> projecting floor beam -> small loft (balcony or window) -> slate roof with snow.
 * Side and back walls are Kath-Kuni: dry stone courses between deodar beams whose ends cross at the corners.
 */
import * as THREE from 'three';
import { SHOP_DEFAULTS, easelSpot, getShop, resolveState, stateFeatures, type ShopDef, type ShopState } from '../../config/shops';
import { ShopKit, atlasUV, block, canopyCloth, cylinder, lathe, quad, setBevel, slab, softSnow, sphere, triangle, type Group, type Pool } from './kit';
import { regionUV } from './signs';
import { buildGoods, type Inst } from './goods';
import type { GardenExtras } from './crochet';

export interface Glow { x: number; y: number; z: number; size: number; strength: number; flat?: boolean }
export interface BuiltShop {
  parts: Map<Group, Map<string, THREE.BufferGeometry>>;
  /** Instanced goods (local frame), batched across shops by goods kind. */
  goods: Inst[];
  /** Additive light sprites: halos (camera-facing) and pools (flat). */
  halos: Glow[];
  pools: Glow[];
  /** The Everlasting Garden's string-light bulbs and lace curtain panels (null for other shops). */
  garden: GardenExtras | null;
  /** Chimney smoke anchor (local, top of the stack) for the animation system. */
  chimney: [number, number, number];
  /** Pinjrakari lattice panels over the upper windows (Kashmiri crafts). */
  lattice: { x: number; y: number; z: number; w: number; h: number }[];
  /** Samovar steam anchor (local), or null. */
  steam: [number, number, number] | null;
  /** Warm-white light colours tinted by the shop's palette: halos and pools. */
  haloColour: string; poolColour: string;
  /** Blade sign pivot (local) for its sway. */
  blade: { x: number; y: number; z: number };
  dims: Dims;
}

export interface Dims {
  roof: { front: number; ridgeY: number; eaveY: number; span: number; tan: number };
  /** The upper window (centre y, width, height, wall z). */
  win: { y: number; w: number; h: number; z: number };
  /** The door: its side (+1/-1), width, and the counter's x range beside it. */
  ds: number; doorW: number; cx0: number; cx1: number;
  W: number; hw: number; hd: number; T: number; P: number; CF: number; counterH: number;
  lintelY: number; beamY: number; G: number; E: number; openX: number;
}

export function dims(s: ShopDef): Dims {
  const D = SHOP_DEFAULTS, W = s.footprint.width, G = D.groundHeight, T = 0.36;
  const loft = s.style.storeys === 2 ? D.upperHeight : s.style.storeys === 1.5 ? D.loftHeight : 0;
  const tan = Math.tan((s.style.pitchDeg * Math.PI) / 180), ov = s.style.overhang, E = G + loft;
  const front = D.counterFront + (s.style.loft === 'balcony' ? 0.55 : 0.3) + ov * 0.6;
  const roof = s.style.roof === 'gable-front'
    ? { front, ridgeY: E + (W / 2) * tan + 0.12, eaveY: E - ov * tan + 0.12, span: W / 2 + ov, tan }
    : { front, ridgeY: E + ((D.counterFront + s.footprint.depth / 2) / 2) * tan + 0.12, eaveY: E + 0.12 - (front - D.counterFront) * tan, span: W / 2 + ov * 0.7, tan };
  const openX = W / 2 - T, ds = s.style.door, doorW = 0.78;
  const cx0 = ds > 0 ? -openX : -openX + doorW, cx1 = ds > 0 ? openX - doorW : openX;
  const two = s.style.storeys === 2, wallZ = s.style.loft === 'balcony' ? D.counterFront - 0.12 : D.counterFront;
  const win = { y: G + (two ? loft * 0.44 : 0.75), w: s.style.loft === 'balcony' ? Math.min(1.5, W - 1.6) : s.style.loft === 'lattice' ? 0.7 : 0.8, h: two ? 0.95 : 0.72, z: wallZ };
  return { win, ds, doorW, cx0, cx1, roof, W, hw: W / 2, hd: s.footprint.depth / 2, T, P: D.plinth, CF: D.counterFront, counterH: D.counterHeight, lintelY: G - 1.08, beamY: G - 0.14, G, E: G + loft, openX: W / 2 - T };
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Paint on weathered wood under the lamp: the palette colour a little deeper and greyer (never a flat saturated red). */
function paint(c: string): string {
  const col = new THREE.Color(c), hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl);
  return '#' + col.setHSL(hsl.h, hsl.s * 0.7, hsl.l * 0.82).getHexString();
}

/** Builds one shop (close and far versions) in its local frame. */
/**
 * Options for the stone study (stoneTest.ts): courseUV gives each stone course its own part of the texture (the shipped
 * walls repeat the same band on every course); neutralStone uses grey course tints instead of the warm beige ones.
 */
export interface BuildOptions { courseUV?: boolean; neutralStone?: boolean }   // both on by default (the chosen stones); the study's A turns them off

export function buildShop(id: string, stateIn?: ShopState, opts: BuildOptions = {}): BuiltShop {
  const s = getShop(id), state = resolveState(id, stateIn), f = stateFeatures(state);
  const d = dims(s), { W, hw, hd, T, P, CF, counterH, lintelY, beamY, G, E, openX } = d;
  const st = s.style, r = rng(st.seed);
  const k = new ShopKit();
  const pal = s.palette, doorPaint = paint(pal.door);
  // shutters: weathered wood with only a hint of the palette (the colour comes from the goods and the light)
  const shutterWood = '#' + new THREE.Color('#cfc6ba').lerp(new THREE.Color(pal.door), 0.22).getHexString();
  k.glow = new THREE.Color(pal.glow);
  const { ds, cx0, cx1 } = d;
  const lamp = { x: 0, y: G - 0.75, z: 0.55 };
  const bladeSide = Math.sign(s.anchors.blade[0]) || 1;
  const lantern = { x: -bladeSide * (hw - 0.18), y: lintelY - 0.3, z: CF + 0.42 };
  // baked light: the inside lamp (strong), the counter, the outside lantern; soft occlusion low down and deep inside
  const pools: Pool[] = [
    { ...lamp, strength: 1.6, radius: 1.5 },
    { x: 0, y: (lintelY + G) / 2 + 0.2, z: CF + 0.3, strength: 0.8, radius: 1.0 },
    { x: 0, y: counterH + 0.3, z: CF - 0.3, strength: 0.7, radius: 1.1 },
    { ...lantern, strength: 1.1, radius: 1.2 },
    { x: 0, y: (lintelY + 0.24 + beamY) / 2 + 0.25, z: CF + 0.45, strength: 0.7, radius: 1.1 },   // the sign lamp
    { x: 0, y: 1.3, z: CF + 0.35, strength: 0.9, radius: 1.4 },                                    // spill from the open front
  ];
  k.pools = pools;
  k.ambient = (x, y, z) => {
    const inside = z < CF - 0.15 && Math.abs(x) < openX + 0.01 && y < G;
    const low = 0.72 + 0.28 * Math.min(1, Math.max(0, y / 1.6));
    const deep = inside ? 0.78 + 0.22 * Math.min(1, (z + hd) / (CF + hd)) : 1;
    const corner = inside ? 1 - 0.18 * Math.max(0, (Math.abs(x) - (openX - 0.4)) / 0.4) : 1;
    return low * deep * corner;
  };
  const add = (g: THREE.BufferGeometry, mat: string, tint = '#ffffff', group: Group = 'shell', bake = true) => k.add(group, mat, g, tint, bake);
  const stoneJitter = { h: (r() - 0.5) * 0.02, s: (r() - 0.5) * 0.04, l: (r() - 0.5) * 0.04 };
  const jit = (a: number) => (r() - 0.5) * 2 * a;
  const warmWood = ['#ffffff', '#f2e6d8', '#e8dccb'];

  /* ---------- plinth, Kath-Kuni walls ---------- */
  add(block(-hw - 0.05, hw + 0.05, 0, P, -hd - 0.05, CF + 0.14), 'stone', '#d8d2c8');
  // courses: stone then a deodar beam pair, repeating to the eave; heights vary a little by course (hand-laid)
  let y = P;
  const courses: [number, number, 'stone' | 'timber'][] = [];
  while (y < E - 0.05) {
    const sh = Math.min(0.42 + jit(0.05), E - y);
    courses.push([y, y + sh, 'stone']); y += sh;
    if (y >= E - 0.05) break;
    const th = Math.min(0.13 + jit(0.015), E - y);
    courses.push([y, y + th, 'timber']); y += th;
  }
  for (const [y0, y1, kind] of courses) {
    if (kind === 'stone') {
      // neutral grey course tints with a per-building jitter (two shops with the same stone never look copied)
      const base = new THREE.Color((opts.neutralStone === false ? ['#e6e0d6', '#d9d2c6', '#ece4d8'] : ['#d6d6d4', '#cbc9c5', '#dedcd8'])[Math.floor(r() * 3)]);
      const tint = '#' + base.offsetHSL(stoneJitter.h, stoneJitter.s, stoneJitter.l + jit(0.02)).getHexString();
      const course = (g: THREE.BufferGeometry) => {
        if (opts.courseUV !== false) { const uv = g.getAttribute('uv') as THREE.BufferAttribute, du = r() * 5, dv = r() * 5; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv); }
        return g;
      };
      for (const sx of [-1, 1]) add(course(block(sx > 0 ? hw - T : -hw, sx > 0 ? hw : -hw + T, y0, y1, -hd, CF - 0.12)), 'stone', tint);
      add(course(block(-hw + T, hw - T, y0, y1, -hd, -hd + T)), 'stone', tint);
    } else {
      // beams proud of the stone by 3 cm; their ends cross out at the corners by about 10 cm
      const over = 0.1 + jit(0.03), tint = warmWood[Math.floor(r() * 3)];
      for (const sx of [-1, 1]) {
        const x0 = sx > 0 ? hw - T - 0.02 : -hw - 0.03, x1 = sx > 0 ? hw + 0.03 : -hw + T + 0.02;
        add(block(x0, x1, y0, y1, -hd - over, CF + 0.06), 'timber', tint);
      }
      add(block(-hw - over, hw + over, y0, y1, -hd - 0.03, -hd + T + 0.02), 'timber', tint);
    }
  }

  /* ---------- corner posts, lintel, pendants, sign band, floor beam ---------- */
  setBevel(0.012);
  for (const sx of [-1, 1]) {
    const x0 = sx > 0 ? openX - 0.02 : -hw - 0.02, x1 = sx > 0 ? hw + 0.02 : -openX + 0.02;
    add(block(x0, x1, P, lintelY, CF - 0.12, CF + 0.14), 'carved', '#f0e2d0');
    // carved capital and base (a stepped block) and a flute down the face
    add(block(x0 - 0.03, x1 + 0.03, lintelY - 0.16, lintelY - 0.06, CF - 0.14, CF + 0.17), 'carved');
    add(block(x0 - 0.02, x1 + 0.02, P, P + 0.14, CF - 0.13, CF + 0.16), 'carved', '#d8c8b4');
    if (st.carving >= 2) for (const fx of [0.35, 0.65]) add(block(x0 + (x1 - x0) * fx - 0.012, x0 + (x1 - x0) * fx + 0.012, P + 0.3, lintelY - 0.25, CF + 0.14, CF + 0.155), 'timberDark');
  }
  add(block(-hw - 0.04, hw + 0.04, lintelY, lintelY + 0.24, CF - 0.12, CF + 0.18), 'carved', '#f4e6d4');
  // the carved pendants (jhalar) under the lintel: a wooden fringe, denser with more carving
  const step = st.carving >= 3 ? 0.13 : st.carving === 2 ? 0.17 : 0.24;
  for (let x = -openX + step / 2; x < openX - step / 3; x += step) {
    const h = 0.09 + (Math.round((x + openX) / step) % 2 ? 0.04 : 0);
    add(block(x - 0.022, x + 0.022, lintelY - h, lintelY, CF + 0.08, CF + 0.14), 'carved', '#e8d8c4');
    add(sphere(x, lintelY - h - 0.02, CF + 0.11, 0.026, 1, 1.3, 1, 6, 4), 'carved', '#e8d8c4');
  }
  setBevel(0);
  // sign band: deodar planks between the posts, set back behind the sign
  for (let yy = lintelY + 0.24; yy < beamY - 0.01; yy += 0.18) add(block(-hw + 0.02, hw - 0.02, yy, Math.min(beamY, yy + 0.175), CF - 0.12, CF - 0.02), 'timber', warmWood[Math.floor(r() * 3)]);
  // the floor beam, projecting with carved beam ends
  add(block(-hw - 0.14, hw + 0.14, beamY, G, CF - 0.12, CF + 0.26), 'timberDark');
  for (let x = -hw + 0.2; x <= hw - 0.19; x += (W - 0.4) / Math.max(2, Math.round(W / 0.9))) add(block(x - 0.06, x + 0.06, beamY - 0.12, beamY, CF + 0.1, CF + 0.32), 'carved', '#e6d6c2');

  /* ---------- the main sign ---------- */
  const signW = Math.min(2.6, W - 0.95), signH = signW / 4, signY = (lintelY + 0.24 + beamY) / 2 + 0.02;
  const tilt = jit(0.012);   // hung by hand: never quite level
  const mount = st.front.signMount;
  if (mount === 'fascia') {
    // a framed board on the fascia, with a small brass lamp hood above it
    add(block(-signW / 2 - 0.06, signW / 2 + 0.06, signY - signH / 2 - 0.06, signY + signH / 2 + 0.06, CF - 0.02, CF + 0.04).rotateZ(tilt), 'carved', '#d8c4ac');
    add(atlasUV(quad(signW, signH, 0, signY, CF + 0.045, 0, 0, tilt), regionUV(`main:${s.id}`, 2)), 'atlas', '#ffffff', 'shell', false);
    add(cylinder(0, signY + signH / 2 + 0.1, signY + signH / 2 + 0.13, CF + 0.2, 0.06, 0.09, 10), 'brass');
  } else if (mount === 'lintel') {
    // carved into a deep lintel panel: mouldings above and below, the lettering flush with the timber
    for (const yy of [signY + signH / 2 + 0.02, signY - signH / 2 - 0.06]) add(block(-hw + 0.1, hw - 0.1, yy, yy + 0.05, CF - 0.04, CF + 0.06), 'carved', '#e8d4bc');
    add(block(-signW / 2 - 0.02, signW / 2 + 0.02, signY - signH / 2, signY + signH / 2 + 0.02, CF - 0.03, CF + 0.01), 'carved', '#c8b098');
    add(atlasUV(quad(signW, signH, 0, signY, CF + 0.015), regionUV(`main:${s.id}`, 2)), 'atlas', '#ffffff', 'shell', false);
  } else if (mount === 'hanging') {
    // a board hanging on two chains from the floor beam, in front of the plank band
    const hW = signW * 0.82, hH = hW / 4, hz = CF + 0.3, hy = signY - 0.04;
    add(block(-hW / 2 - 0.05, hW / 2 + 0.05, hy - hH / 2 - 0.05, hy + hH / 2 + 0.05, hz - 0.03, hz + 0.01), 'carved', '#d0b898');
    add(atlasUV(quad(hW, hH, 0, hy, hz + 0.015), regionUV(`main:${s.id}`, 2)), 'atlas', '#ffffff', 'shell', false);
    for (const sx of [-1, 1]) add(cylinder(sx * hW * 0.4, hy + hH / 2 + 0.05, beamY, hz - 0.01, 0.006, 0.006, 4), 'iron');
    add(block(-hW / 2 - 0.05, hW / 2 + 0.05, hy + hH / 2 + 0.05, hy + hH / 2 + 0.08, hz - 0.04, hz + 0.02), 'snow', '#ffffff', 'snow');
  } else {
    // painted straight onto the planks (no board), a little larger
    add(atlasUV(quad(signW * 1.12, signH * 1.12, 0, signY, CF - 0.012), regionUV(`main:${s.id}`, 2)), 'atlas', '#ffffff', 'shell', false);
  }

  /* ---------- upper floor or loft (exterior only: the family lives above) ---------- */
  const zc = (CF - hd) / 2, tanR = d.roof.tan;
  const roofY = (x: number, z: number) => (st.roof === 'gable-front' ? d.roof.ridgeY - Math.abs(x) * tanR : d.roof.ridgeY - Math.abs(z - zc) * tanR) - 0.1;
  const lattice: { x: number; y: number; z: number; w: number; h: number }[] = [];
  const extra: Inst[] = [];
  if (st.loft !== 'none') {
    const { y: winY, w: winW, h: winH, z: wallZ } = d.win;
    const wins = st.loft === 'lattice' ? [-0.62, 0.62] : [0];
    const inWin = (x0: number, x1: number, y0: number, y1: number) => wins.some((cx) => x1 > cx - winW / 2 && x0 < cx + winW / 2) && y1 > winY - winH / 2 && y0 < winY + winH / 2;
    // plank front, cut around the windows
    for (let yy = G; yy < E - 0.01; yy += 0.2) {
      const y1 = Math.min(E, yy + 0.195), tint = warmWood[Math.floor(r() * 3)];
      if (!inWin(-hw, hw, yy, y1)) { add(block(-hw + 0.02, hw - 0.02, yy, y1, wallZ - 0.1, wallZ), 'timber', tint); continue; }
      const edges = [-hw + 0.02, ...wins.flatMap((cx) => [cx - winW / 2, cx + winW / 2]), hw - 0.02];
      for (let k = 0; k < edges.length; k += 2) add(block(edges[k], edges[k + 1], yy, y1, wallZ - 0.1, wallZ), 'timber', tint);
    }
    for (const cx of wins) {
      add(quad(winW, winH, cx, winY, wallZ - 0.06), 'glow');
      setBevel(0.01);
      add(block(cx - winW / 2 - 0.08, cx + winW / 2 + 0.08, winY + winH / 2, winY + winH / 2 + 0.1, wallZ - 0.02, wallZ + 0.06), 'carved');
      add(block(cx - winW / 2 - 0.06, cx + winW / 2 + 0.06, winY - winH / 2 - 0.07, winY - winH / 2, wallZ - 0.02, wallZ + 0.1), 'carved');
      for (const x of [cx - winW / 2 - 0.04, cx + winW / 2 + 0.04]) add(block(x - 0.04, x + 0.04, winY - winH / 2, winY + winH / 2, wallZ - 0.02, wallZ + 0.04), 'carved');
      if (st.loft === 'lattice') lattice.push({ x: cx, y: winY, z: wallZ - 0.035, w: winW, h: winH });   // pinjrakari (Shop.tsx)
      else {
        for (let i = 1; i < 4; i++) add(block(cx - winW / 2 + (winW * i) / 4 - 0.015, cx - winW / 2 + (winW * i) / 4 + 0.015, winY - winH / 2, winY + winH / 2, wallZ - 0.04, wallZ - 0.01), 'timberDark');
        add(block(cx - winW / 2, cx + winW / 2, winY - 0.015, winY + 0.015, wallZ - 0.04, wallZ - 0.01), 'timberDark');
      }
      setBevel(0);
      add(block(cx - winW / 2 - 0.06, cx + winW / 2 + 0.06, winY - winH / 2 + 0.005, winY - winH / 2 + 0.05, wallZ, wallZ + 0.12), 'snow', '#ffffff', 'snow');
      // a winter flower box under the upper windows (evergreen sprigs, red berries); the garden has its own
      if (st.storeys === 2 && s.theme !== 'crochet') {
        add(block(cx - winW / 2, cx + winW / 2, winY - winH / 2 - 0.2, winY - winH / 2 - 0.08, wallZ + 0.02, wallZ + 0.16), 'crate', '#d8cfc2');
        for (let x = cx - winW / 2 + 0.07; x < cx + winW / 2 - 0.05; x += 0.1) {
          extra.push({ kind: 'fl-sprig~snow', p: [x, winY - winH / 2 - 0.07, wallZ + 0.09], r: [0, r() * 6, 0.5], s: 1.2, c: '#3f5a44' });
          if (r() < 0.6) extra.push({ kind: 'fl-bud~snow', p: [x + 0.03, winY - winH / 2 - 0.05, wallZ + 0.12], r: [0, r() * 6, 0], s: 0.5, c: '#a8323a' });
        }
        add(softSnow(cx - winW / 2, cx + winW / 2, wallZ + 0.03, winY - winH / 2 - 0.08, wallZ + 0.15, winY - winH / 2 - 0.08, 0.04), 'snow', '#ffffff', 'snow');
      }
    }
    if (st.loft === 'balcony') {
      const bz = CF + 0.42;
      add(block(-hw + 0.05, hw - 0.05, G, G + 0.07, CF - 0.1, bz + 0.04), 'carved', '#dccab4');
      add(block(-hw + 0.05, hw - 0.05, G + 0.78, G + 0.85, bz - 0.04, bz + 0.05), 'carved');
      add(block(-hw + 0.05, hw - 0.05, G + 0.85, G + 0.92, bz - 0.04, bz + 0.05), 'snow', '#ffffff', 'snow');
      const n = Math.round((W - 0.2) / (st.carving >= 3 ? 0.14 : 0.2));
      for (let i = 0; i <= n; i++) {
        const x = -hw + 0.1 + (i * (W - 0.2)) / n;
        add(lathe([[0.022, 0], [0.032, 0.08], [0.018, 0.2], [0.034, 0.38], [0.018, 0.56], [0.03, 0.66], [0.022, 0.71]], x, G + 0.07, bz, 6), 'carved', '#e4d2bc');
      }
      // posts up to the roof (never through it)
      for (const x of [-hw + 0.08, hw - 0.08]) add(block(x - 0.05, x + 0.05, G, Math.min(E + 0.05, roofY(x, bz)), bz - 0.05, bz + 0.05), 'carved');
    }
    if (st.loft === 'gallery') {
      // Kullu woollens: a drying rail under the eaves with a Kullu shawl and a few woollens airing
      const gz = CF + 0.38, gy = G + 0.95;
      add(cylinder(0, -hw + 0.1, hw - 0.1, 0, 0.022, 0.022, 8).rotateZ(-Math.PI / 2).translate(0, gy, gz), 'carved');
      for (const x of [-hw + 0.15, hw - 0.15]) add(block(x - 0.03, x + 0.03, G - 0.05, gy + 0.02, gz - 0.42, gz + 0.03).rotateX(0), 'carved');
      add(softSnow(-hw + 0.1, hw - 0.1, gz - 0.02, gy + 0.02, gz + 0.02, gy + 0.02, 0.025), 'snow', '#ffffff', 'snow');
      extra.push({ kind: 'hang-kullu', p: [-0.55, gy, gz], s: [1.6, 1.1, 1], c: '#ffffff' });
      extra.push({ kind: 'hang-wool', p: [0.35, gy, gz], s: [0.9, 0.8, 1], c: '#a33a32' });
      extra.push({ kind: 'hang-blanket', p: [0.95, gy, gz], s: [0.7, 0.7, 1], c: '#ffffff' });
    }
    // a gap between the wall top and the roof (side-gabled shops): close it with a timber wall plate
    if (st.roof === 'gable-side') add(block(-hw, hw, E - 0.02, roofY(0, wallZ) + 0.08, wallZ - 0.1, wallZ), 'timber', '#e0d8cc');
  }
  // the chimney: a stone stack behind the ridge, with a slate cap and snow; its smoke anchor is exported (animation system)
  const chx = (bladeSide > 0 ? -1 : 1) * hw * 0.42, chz = st.roof === 'gable-front' ? -hd * 0.45 : zc - 0.55;
  const chBase = roofY(chx, chz) - 0.1, chTop = Math.max(d.roof.ridgeY + 0.35, chBase + 0.7);
  add(block(chx - 0.22, chx + 0.22, chBase, chTop, chz - 0.2, chz + 0.2), 'stone', '#d0c8bc');
  add(block(chx - 0.27, chx + 0.27, chTop, chTop + 0.06, chz - 0.25, chz + 0.25), 'slate');
  add(softSnow(chx - 0.26, chx + 0.26, chz - 0.24, chTop + 0.06, chz + 0.24, chTop + 0.06, 0.05), 'snow', '#ffffff', 'snow');
  add(block(chx - 0.22, chx + 0.22, chBase, chTop, chz - 0.2, chz + 0.2), 'stone', '#a8a090', 'far');
  const chimney: [number, number, number] = [chx, chTop + 0.12, chz];

  /* ---------- roof ---------- */
  const tan = Math.tan((st.pitchDeg * Math.PI) / 180), ov = st.overhang;
  const front = CF + (st.loft === 'balcony' ? 0.55 : 0.3) + ov * 0.6, back = -hd - ov;
  const TH = 0.09, SN = 0.11;
  const snowOn = (c: [number, number, number][], group: Group = 'snow') => {
    // snow sits on the slab, a little short of the eave, thicker on the shallow part
    add(slab(c.map(([x, yy, z]) => [x, yy + SN, z]), SN), 'snow', '#ffffff', group);
  };
  let ridgeY: number;
  if (st.roof === 'gable-front') {
    const span = hw + ov, rise = hw * tan;
    ridgeY = E + rise + 0.12;
    const eaveY = E - ov * tan + 0.12;
    for (const sx of [-1, 1]) {
      const c: [number, number, number][] = sx > 0
        ? [[0, ridgeY, front], [span, eaveY, front], [span, eaveY, back], [0, ridgeY, back]]
        : [[-span, eaveY, front], [0, ridgeY, front], [0, ridgeY, back], [-span, eaveY, back]];
      add(slab(c, TH), 'slate', '#ffffff');
      const inset = (p: [number, number, number][]) => p.map(([x, yy, z]) => [x * 0.97, yy, z + (z > 0 ? -0.04 : 0.04)] as [number, number, number]);
      snowOn(inset(c));
      add(slab(c, TH), 'slate', '#ffffff', 'far'); snowOn(inset(c), 'farSnow');
      // eave lip of snow: a soft roll hanging a little over the edge
      add(cylinder(0, -(front - back) / 2, (front - back) / 2, 0, 0.07, 0.07, 6).rotateX(Math.PI / 2).translate(sx * span * 0.98, eaveY + 0.06, (front + back) / 2), 'snow', '#ffffff', 'snow');
    }
    // the front gable: deodar boards with a round vent, carved bargeboards and a finial
    const gz = st.loft === 'balcony' ? CF - 0.22 : CF - 0.1;
    add(triangle([-hw, E, gz], [hw, E, gz], [0, E + rise, gz]), 'timber', '#f0e4d4');
    add(triangle([-hw, E, -hd + 0.02], [0, E + rise, -hd + 0.02], [hw, E, -hd + 0.02]), 'timber', '#d8ccbc');
    add(cylinder(0, 0, 0.04, 0, 0.2, 0.2, 14).rotateX(Math.PI / 2).translate(0, E + rise * 0.42, gz), 'carved');
    for (const sx of [-1, 1]) {
      const len = Math.hypot(span, rise + ov * tan), ang = Math.atan2(rise + ov * tan, span);
      const bb = block(0, len, -0.12, 0.02, -0.03, 0.03).rotateZ(sx > 0 ? -ang : ang + Math.PI).translate(0, ridgeY - 0.04, front + 0.03);
      add(bb, 'carved', '#efdcc6');
      // scallops under the bargeboard
      for (let t = 0.08; t < 0.95; t += 0.09) add(sphere(sx * span * t, ridgeY - 0.16 - (ridgeY - eaveY) * t, front + 0.03, 0.03, 1, 1.4, 0.6, 6, 4), 'carved', '#e2ceb6');
    }
    add(lathe([[0.05, 0], [0.07, 0.1], [0.03, 0.25], [0.05, 0.32], [0.0, 0.45]], 0, ridgeY - 0.02, front + 0.02, 8), 'carved');
  } else {
    const zc = (CF + -hd) / 2, half = (CF + hd) / 2, rise = half * tan;
    ridgeY = E + rise + 0.12;
    const yAt = (z: number) => ridgeY - Math.abs(z - zc) * tan;
    const ex = hw + ov * 0.7;
    const planes: [number, number, number][][] = [
      [[-ex, yAt(front), front], [ex, yAt(front), front], [ex, ridgeY, zc], [-ex, ridgeY, zc]],
      [[-ex, ridgeY, zc], [ex, ridgeY, zc], [ex, yAt(back), back], [-ex, yAt(back), back]],
    ];
    for (const c of planes) {
      add(slab(c, TH), 'slate'); add(slab(c, TH), 'slate', '#ffffff', 'far');
      const inset = c.map(([x, yy, z]) => [x * 0.98, yy, z === zc ? z : z + (z > zc ? -0.05 : 0.05)] as [number, number, number]);
      snowOn(inset); snowOn(inset, 'farSnow');
    }
    add(cylinder(0, -ex, ex, 0, 0.075, 0.075, 6).rotateZ(Math.PI / 2).translate(0, yAt(front) + 0.07, front - 0.04), 'snow', '#ffffff', 'snow');
    // side gables (timber) and a carved fascia board with pendants along the front eave
    for (const sx of [-1, 1]) add(triangle([sx * hw, E, CF], [sx * hw, E, -hd], [sx * hw, ridgeY - 0.12, zc]), 'timber', '#e8dccc');
    add(block(-ex, ex, yAt(front) - 0.2, yAt(front) - 0.02, front - 0.02, front + 0.03), 'carved', '#efdcc6');
    for (let x = -ex + 0.1; x < ex - 0.05; x += 0.16) add(sphere(x, yAt(front) - 0.24, front, 0.028, 1, 1.5, 0.6, 6, 4), 'carved', '#e2ceb6');
  }

  /* ---------- canopy ---------- */
  const cy0 = lintelY + 0.12;
  if (st.canopy === 'cloth' || st.canopy === 'cloth-stripe') {
    const g = canopyCloth(-hw - 0.05, hw + 0.05, CF + 0.18, cy0, CF + 1.05, cy0 - 0.38);
    add(g, 'cloth', st.canopy === 'cloth' ? st.canopyColor : '#ffffff', 'interior');
    if (st.canopy === 'cloth-stripe') {
      // painted stripes: the baked colours multiplied by band (cream and the canopy colour)
      const a = new THREE.Color(st.canopyColor), b = new THREE.Color('#efe6d2');
      const list = k.parts.get('interior')!.get('cloth')!, last = list[list.length - 1];
      const lc = last.getAttribute('color') as THREE.BufferAttribute, lp = last.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < lc.count; i++) { const c = Math.floor((lp.getX(i) + hw + 0.05) / 0.3) % 2 ? a : b; lc.setXYZ(i, lc.getX(i) * c.r, lc.getY(i) * c.g, lc.getZ(i) * c.b); }
    }
    for (const sx of [-1, 1]) add(cylinder(0, 0, 0.95, 0, 0.012, 0.012, 5).rotateX(Math.PI / 2 + Math.atan2(0.38, 0.87)).translate(sx * (hw + 0.02), cy0 - 0.02, CF + 0.18), 'iron');
    add(softSnow(-hw * 0.94, hw * 0.94, CF + 0.24, cy0 - 0.02, CF + 1.0, cy0 - 0.38, 0.06), 'snow', '#ffffff', 'snow');
  } else if (st.canopy === 'slate') {
    const c: [number, number, number][] = [[-hw - 0.1, cy0 - 0.4, CF + 0.95], [hw + 0.1, cy0 - 0.4, CF + 0.95], [hw + 0.1, cy0, CF + 0.18], [-hw - 0.1, cy0, CF + 0.18]];
    add(slab(c, 0.06), 'slate');
    add(softSnow(-hw - 0.05, hw + 0.05, CF + 0.2, cy0 + 0.01, CF + 0.93, cy0 - 0.39, 0.08), 'snow', '#ffffff', 'snow');
    for (const sx of [-1, 1]) add(block(-0.04, 0.04, -0.4, 0.0, -0.03, 0.03).rotateX(-0.9).translate(sx * (hw - 0.05), cy0 - 0.1, CF + 0.35), 'carved');
  } else if (st.canopy === 'shutter-awning') {
    // the top shutter, propped out as an awning on two iron stays (the Old Manali way)
    const c: [number, number, number][] = [[-openX - 0.05, cy0 - 0.42, CF + 0.92], [openX + 0.05, cy0 - 0.42, CF + 0.92], [openX + 0.05, cy0 + 0.02, CF + 0.16], [-openX - 0.05, cy0 + 0.02, CF + 0.16]];
    add(slab(c, 0.05), 'plaster', doorPaint, 'interior');
    for (let i = 0; i < 4; i++) {
      const x = -openX + 0.3 + (i * (2 * openX - 0.6)) / 3;
      add(slab([[x - 0.25, cy0 - 0.4, CF + 0.84], [x + 0.25, cy0 - 0.4, CF + 0.84], [x + 0.25, cy0 - 0.06, CF + 0.26], [x - 0.25, cy0 - 0.06, CF + 0.26]].map(([a, b, cc]) => [a, b - 0.05, cc]) as [number, number, number][], 0.02), 'carved', '#e8d8c4', 'interior');
    }
    for (const sx of [-1, 1]) add(cylinder(0, 0, 0.95, 0, 0.012, 0.012, 5).rotateX(0.62).translate(sx * (openX - 0.1), counterH + 0.6, CF + 0.12), 'iron');
    add(softSnow(-openX, openX, CF + 0.18, cy0 + 0.03, CF + 0.9, cy0 - 0.4, 0.07), 'snow', '#ffffff', 'snow');
  }

  /* ---------- counter, interior ---------- */
  setBevel(0.01);
  add(block(cx0, cx1, P, counterH - 0.05, CF - 0.12, CF + 0.02), 'carved', '#e8d6c0', 'interior');
  // raised carved panels on the counter front
  const nPanels = Math.max(2, Math.round((cx1 - cx0) / 0.62));
  for (let i = 0; i < nPanels; i++) {
    const pw = (cx1 - cx0) / nPanels, x0 = cx0 + i * pw + 0.06, x1 = x0 + pw - 0.12;
    add(block(x0, x1, P + 0.1, counterH - 0.14, CF + 0.02, CF + 0.045), 'carved', '#f2e2cc', 'interior');
    if (st.carving >= 2) add(cylinder(0, 0, 0.02, 0, 0.07, 0.06, 10).rotateX(Math.PI / 2).translate((x0 + x1) / 2, (P + counterH) / 2 - 0.02, CF + 0.045), 'carved', '#fff0dc', 'interior');
  }
  add(block(cx0 - 0.03, cx1 + 0.03, counterH - 0.05, counterH, CF - 0.5, CF + 0.12), 'honey', '#ffffff', 'interior');
  setBevel(0);
  add(block(cx0 - 0.02, cx1 + 0.02, counterH, counterH + 0.025, CF + 0.07, CF + 0.12), 'snow', '#ffffff', 'snow');
  buildDoor(s, d, add, jit);
  add(block(-openX, openX, P - 0.04, P, -hd + T, CF - 0.12), 'floor', '#ffffff', 'interior');
  add(block(-openX, openX, P, G - 0.2, -hd + T, -hd + T + 0.02), 'plaster', pal.wall, 'interior');
  for (const sx of [-1, 1]) add(block(sx > 0 ? openX - 0.02 : -openX, sx > 0 ? openX : -openX + 0.02, P, G - 0.2, -hd + T, CF - 0.12), 'plaster', pal.wall, 'interior');
  // a painted band at dado height in the palette's first accent
  add(block(-openX + 0.02, openX - 0.02, P + 0.42, P + 0.5, -hd + T + 0.02, -hd + T + 0.03), 'plaster', pal.accents[0], 'interior');
  add(block(-openX, openX, beamY - 0.06, beamY, -hd + T, CF - 0.12), 'timber', '#c8b8a8', 'interior');
  for (const z of [-hd + 0.9, 0, CF - 0.6]) add(block(-openX, openX, beamY - 0.16, beamY - 0.06, z - 0.06, z + 0.06), 'timberDark', '#ffffff', 'interior');
  // back shelves and side shelves
  const shelfY = [P + 0.62, P + 1.15, P + 1.68];
  const disp = st.front.display;
  // the display furniture differs per shop: open shelves (tea), carved cabinets (crafts), racks (woollens), tables
  // (pashmina), panels (pop-up), arched shelves (the garden, crochet.ts)
  if (disp === 'shelves' || disp === 'cabinets') for (const yy of shelfY) {
    add(block(-openX + 0.04, openX - 0.04, yy - 0.035, yy, -hd + T, -hd + T + 0.36), disp === 'cabinets' ? 'carved' : 'honey', '#ffffff', 'interior');
    for (const sx of [-1, 1]) add(block(sx > 0 ? openX - 0.32 : -openX, sx > 0 ? openX : -openX + 0.32, yy - 0.035, yy, -hd + T + 0.5, CF - 0.55), 'honey', '#ffffff', 'interior');
  }
  if (disp === 'arches') for (const yy of shelfY) for (const sx of [-1, 1]) add(block(sx > 0 ? openX - 0.32 : -openX, sx > 0 ? openX : -openX + 0.32, yy - 0.035, yy, -hd + T + 0.5, CF - 0.55), 'plaster', '#f6f2ea', 'interior');
  if (disp === 'shelves') for (const x of [-openX + 0.06, 0, openX - 0.06]) add(block(x - 0.025, x + 0.025, P, shelfY[2], -hd + T + 0.3, -hd + T + 0.36), 'honey', '#e0d0c0', 'interior');
  if (disp === 'cabinets') {
    // two tall carved walnut cabinets with crowns, fluted stiles and open fronts, painted turquoise inside
    for (const sx of [-1, 1]) {
      const x0 = sx > 0 ? 0.02 : -openX + 0.04, x1 = sx > 0 ? openX - 0.04 : -0.02, z0 = -hd + T, z1 = -hd + T + 0.4;
      add(block(x0, x1, P, P + 0.12, z0, z1 + 0.02), 'carved', '#e8d0b4', 'interior');
      add(block(x0 - 0.02, x1 + 0.02, shelfY[2] + 0.28, shelfY[2] + 0.38, z0, z1 + 0.05), 'carved', '#f0dcc0', 'interior');
      for (const x of [x0, x1 - 0.05]) add(block(x, x + 0.05, P, shelfY[2] + 0.28, z1 - 0.02, z1 + 0.03), 'carved', '#e8d0b4', 'interior');
      add(block(x0 + 0.05, x1 - 0.05, P + 0.12, shelfY[2] + 0.28, z0, z0 + 0.01), 'plaster', pal.accents[0], 'interior');
      for (let i = 0; i < 6; i++) add(cylinder(0, 0, 0.015, 0, 0.03, 0.022, 8).rotateX(Math.PI / 2).translate(x0 + (x1 - x0) * ((i % 3) + 0.5) / 3, shelfY[2] + 0.33 + 0 * i, z1 + 0.05), 'brass', '#ffffff', 'interior');
    }
  }
  if (disp === 'racks') {
    // ladder racks against the back wall (woollens airing over the rungs) and peg rails
    for (const x of [-openX * 0.5, openX * 0.5]) {
      for (const sx of [-0.28, 0.28]) add(block(x + sx - 0.025, x + sx + 0.025, P, P + 1.9, -hd + T + 0.05, -hd + T + 0.1).rotateX(-0.08), 'carved', '#e8d0b4', 'interior');
      for (let j = 0; j < 5; j++) add(cylinder(0, -0.28, 0.28, 0, 0.014, 0.014, 6).rotateZ(-Math.PI / 2).translate(x, P + 0.3 + j * 0.34, -hd + T + 0.09 + j * 0.026), 'carved', '#e8d0b4', 'interior');
    }
  }

  /* ---------- hanging lamp inside (emissive; no real light) ---------- */
  add(cylinder(lamp.x, lamp.y + 0.2, G - 0.2, lamp.z, 0.006, 0.006, 4), 'iron', '#ffffff', 'interior');
  add(lathe([[0.0, 0], [0.09, 0.02], [0.11, 0.12], [0.08, 0.22], [0.02, 0.26]], lamp.x, lamp.y - 0.1, lamp.z, 10), 'lamp', '#ffffff', 'interior', false);
  add(lathe([[0.12, 0], [0.04, 0.06], [0.0, 0.08]], lamp.x, lamp.y + 0.14, lamp.z, 10), 'brass', '#ffffff', 'interior');

  /* ---------- outside lantern on its bracket ---------- */
  add(block(-0.015, 0.015, -0.015, 0.015, 0, 0.36).translate(lantern.x, lantern.y + 0.25, CF + 0.1), 'iron');
  add(cylinder(lantern.x, lantern.y + 0.1, lantern.y + 0.25, lantern.z, 0.005, 0.005, 4), 'iron');
  add(lathe([[0.0, 0], [0.07, 0.01], [0.075, 0.16], [0.05, 0.2], [0.0, 0.21]], lantern.x, lantern.y - 0.12, lantern.z, 8), 'lamp', '#ffffff', 'shell', false);
  add(lathe([[0.1, 0], [0.03, 0.07], [0.0, 0.09]], lantern.x, lantern.y + 0.08, lantern.z, 8), 'brass');
  add(cylinder(lantern.x, lantern.y - 0.15, lantern.y - 0.12, lantern.z, 0.08, 0.07, 8), 'brass');
  add(lathe([[0.1, 0], [0.03, 0.07], [0.0, 0.09]], lantern.x, lantern.y + 0.15, lantern.z, 8), 'snow', '#ffffff', 'snow');

  /* ---------- blade sign (perpendicular to the street) ---------- */
  const [bx, by, bz] = s.anchors.blade;
  const bs = 0.58;
  add(block(bx - 0.015, bx + 0.015, by + bs / 2 + 0.12, by + bs / 2 + 0.15, CF + 0.05, bz + bs / 2 + 0.12), 'iron');
  add(lathe([[0.012, 0], [0.012, 0.25], [0.0, 0.26]], 0, 0, 0, 5).rotateX(-0.75).translate(bx, by + bs / 2 - 0.1, CF + 0.08), 'iron');
  add(cylinder(bx, by + bs / 2 + 0.15, by + bs / 2 + 0.2, bz + bs / 2 + 0.1, 0.02, 0.012, 5), 'iron');
  // the board hangs from two rings (its own group: it sways)
  const blade = { x: bx, y: by + bs / 2 + 0.13, z: bz };

  /* ---------- glazed fronts: a projecting bay (pashmina, the garden) or a small-paned door-and-window (tea) ---------- */
  if (st.front.front !== 'counter') {
    const bay = st.front.front === 'bay' ? 0.32 : 0, y0 = counterH + 0.02, y1 = lintelY - 0.02, gz = CF + (bay ? 0.09 : 0.14);
    const panes: [number, number, number, number][] = bay
      ? [[cx0 + 0.25, gz + bay, cx1 - 0.25, gz + bay], [cx0, gz, cx0 + 0.25, gz + bay], [cx1 - 0.25, gz + bay, cx1, gz]]
      : [[cx0, gz, cx1, gz]];
    for (const [ax, az, bx, bz] of panes) {
      const len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax), mx = (ax + bx) / 2, mz = (az + bz) / 2;
      add(quad(len, y1 - y0, 0, 0, 0).rotateY(-ang).translate(mx, (y0 + y1) / 2, mz), 'glass', '#ffffff', 'interior', false);
      const cols = Math.max(1, Math.round(len / (bay ? 0.32 : 0.26))), rows = bay ? 3 : 4;
      for (let i = 0; i <= cols; i++) add(block(-0.018, 0.018, y0, y1, -0.03, 0.03).rotateY(-ang).translate(ax + ((bx - ax) * i) / cols, 0, az + ((bz - az) * i) / cols), 'carved', doorPaint, 'interior');
      for (let j = 0; j <= rows; j++) { const yy = y0 + ((y1 - y0) * j) / rows; add(block(-len / 2, len / 2, yy - 0.015, yy + 0.015, -0.03, 0.03).rotateY(-ang).translate(mx, 0, mz), 'carved', doorPaint, 'interior'); }
    }
    if (bay) {
      // the bay's sill and little roof, with snow
      add(slab([[cx0, counterH + 0.03, gz], [cx1, counterH + 0.03, gz], [cx1 - 0.25, counterH + 0.03, gz + bay + 0.06], [cx0 + 0.25, counterH + 0.03, gz + bay + 0.06]], 0.06), 'carved', '#e0c8a8');
      add(slab([[cx0 - 0.04, lintelY + 0.06, gz - 0.02], [cx1 + 0.04, lintelY + 0.06, gz - 0.02], [cx1 - 0.24, lintelY - 0.02, gz + bay + 0.1], [cx0 + 0.24, lintelY - 0.02, gz + bay + 0.1]], 0.05), 'slate');
      add(softSnow(cx0 + 0.1, cx1 - 0.1, gz, lintelY + 0.07, gz + bay + 0.06, lintelY - 0.0, 0.05), 'snow', '#ffffff', 'snow');
    }
  }
  /* ---------- carved timber hood (pashmina): a pent roof of boards on carved brackets, with a pendant fringe ---------- */
  if (st.front.hood === 'timber') {
    const hy = lintelY + 0.2, hz = CF + 0.75;
    add(slab([[-hw - 0.05, hy - 0.3, hz], [hw + 0.05, hy - 0.3, hz], [hw + 0.05, hy, CF + 0.14], [-hw - 0.05, hy, CF + 0.14]], 0.05), 'carved', '#d8c0a0');
    for (const sx of [-1, 0, 1]) add(block(-0.04, 0.04, -0.5, 0.0, -0.03, 0.03).rotateX(-0.85).translate(sx * (hw - 0.15), hy - 0.06, CF + 0.32), 'carved', '#e0c8a8');
    for (let x = -hw + 0.08; x < hw - 0.05; x += 0.12) add(block(x - 0.02, x + 0.02, hy - 0.42, hy - 0.3, hz - 0.03, hz + 0.01), 'carved', '#e0c8a8');
    add(softSnow(-hw, hw, CF + 0.2, hy + 0.02, hz - 0.02, hy - 0.27, 0.07), 'snow', '#ffffff', 'snow');
  }

  /* ---------- shutters ---------- */
  const ccx = (cx0 + cx1) / 2, chw = (cx1 - cx0) / 2;
  const leafW = (cx1 - cx0) / 4, leafY0 = counterH + 0.02, leafY1 = lintelY - 0.02, leafH = leafY1 - leafY0;
  const leaf = (cx: number, cz: number, ry: number, snow: boolean, dy = 0) => {
    // frame and two carved raised panels with rosettes, weathered and painted green-grey
    const parts: THREE.BufferGeometry[] = [];
    parts.push(block(-leafW / 2, leafW / 2, 0, 0.06, -0.025, 0.025), block(-leafW / 2, leafW / 2, leafH - 0.06, leafH, -0.025, 0.025));
    parts.push(block(-leafW / 2, -leafW / 2 + 0.06, 0, leafH, -0.025, 0.025), block(leafW / 2 - 0.06, leafW / 2, 0, leafH, -0.025, 0.025));
    parts.push(block(-leafW / 2 + 0.06, leafW / 2 - 0.06, leafH * 0.48, leafH * 0.52, -0.025, 0.025));
    for (const [y0, y1] of [[0.06, leafH * 0.48], [leafH * 0.52, leafH - 0.06]]) parts.push(block(-leafW / 2 + 0.06, leafW / 2 - 0.06, y0, y1, -0.015, 0.03));
    for (const g of parts) add(g.rotateY(ry).translate(cx, leafY0 + dy, cz), 'weathered', shutterWood, 'interior');
    if (st.carving >= 1) for (const yy of [leafH * 0.26, leafH * 0.76]) add(cylinder(0, 0, 0.02, 0, 0.06, 0.045, 8).rotateX(Math.PI / 2).translate(0, yy, 0.03).rotateY(ry).translate(cx, leafY0 + dy, cz), 'carved', '#f4e2c8', 'interior');
    if (snow) add(block(-leafW / 2, leafW / 2, leafH, leafH + 0.02, -0.03, 0.03).rotateY(ry).translate(cx, leafY0 + dy, cz), 'snow', '#ffffff', 'snow');
  };
  for (const sx of st.front.front === 'counter' ? [-1, 1] : []) {
    if (f.shuttersHalfClosed) {
      // propped open, not yet trading: each bifold pair folded together and swung out about 75 degrees, so the whole
      // window and its lit teaser show; the leaves frame it at the sides
      const al = 1.3 + jit(0.08), hx = ccx + sx * chw;
      const dx = -sx * Math.cos(al), dz = Math.sin(al), nx = sx * Math.sin(al), nz = Math.cos(al), ry = Math.atan2(-dz, dx);
      leaf(hx + dx * (leafW / 2), CF + 0.07 + dz * (leafW / 2), ry, true);
      leaf(hx + dx * (leafW / 2) + nx * 0.055, CF + 0.07 + dz * (leafW / 2) + nz * 0.055, ry, true);
    } else {
      // open: the leaves taken down and leaned inside against the side walls, behind the counter
      if (sx !== ds) for (let i = 0; i < 2; i++) leaf(sx * (openX - 0.05 - i * 0.06), CF - 0.62 - i * 0.05, Math.PI / 2 + sx * 0.04, false, P - leafY0);
    }
  }

  /* ---------- state dressing ---------- */
  if (f.openingSoonBoard) {
    // the easel board in front (painted A-frame)
    const [ex, , ez] = easelSpot(s);
    const bw = 0.56, bh = bw * (448 / 336), tiltX = -0.18;
    add(atlasUV(quad(bw, bh, 0, 0, 0, tiltX), regionUV(`easel:${s.id}`, 2)).translate(ex, 0.42 + bh / 2, ez + 0.02), 'atlas', '#ffffff', 'shell', false);
    add(block(-bw / 2 - 0.035, bw / 2 + 0.035, -bh / 2 - 0.035, bh / 2 + 0.035, -0.035, -0.005).rotateX(tiltX).translate(ex, 0.42 + bh / 2, ez + 0.02), 'carved');
    for (const sx of [-1, 1]) add(block(-0.022, 0.022, 0, 1.3, -0.022, 0.022).rotateX(-0.18).translate(ex + sx * (bw / 2 + 0.03), 0, ez + 0.12), 'carved');
    add(block(-0.02, 0.02, 0, 1.25, -0.02, 0.02).rotateX(0.33).translate(ex, 0, ez - 0.55), 'carved');
    add(block(-bw / 2 - 0.04, bw / 2 + 0.04, 0.42 + bh + 0.03, 0.42 + bh + 0.065, -0.05, 0.03).rotateX(tiltX * 0.3).translate(ex, 0, ez), 'snow', '#ffffff', 'snow');
  }
  if (f.artisanNote) {
    const [nx, ny, nz] = s.anchors.artisan_note;
    add(atlasUV(quad(0.3, 0.3, nx, ny, nz + 0.005, 0, 0, jit(0.05)), regionUV('note', 2)), 'atlas', '#ffffff', 'shell', false);
  }
  if (f.partnerLabel) {
    const [lx, ly] = s.anchors.link_anchor;
    add(atlasUV(quad(0.44, 0.22, lx, ly + 0.11, CF + 0.135, -0.35), regionUV('partner', 2)), 'atlas', '#ffffff', 'interior', false);
    add(block(lx - 0.25, lx + 0.25, ly - 0.02, ly + 0.01, CF - 0.05, CF + 0.11), 'carved', '#ffffff', 'interior');
  }

  const { inst: goods, garden, spots, steam } = buildGoods(s, state, d, k);

  /* ---------- far version: shell, roof, signs, glowing windows (a few hundred triangles) ---------- */
  add(block(-hw, hw, 0, E, -hd, CF - 0.12), 'stone', '#b8ac9c', 'far');
  add(block(-hw - 0.05, hw + 0.05, beamY, G, CF - 0.12, CF + 0.24), 'timberDark', '#ffffff', 'far');
  add(block(-hw, hw, lintelY, beamY, CF - 0.12, CF + 0.02), 'timber', '#ffffff', 'far');
  add(block(-hw, hw, 0, counterH, CF - 0.12, CF + 0.08), 'carved', '#ffffff', 'far');
  add(quad(2 * openX, lintelY - counterH, 0, (lintelY + counterH) / 2, CF - 0.1), 'glowFar', '#ffffff', 'far', false);
  add(atlasUV(quad(signW, signH, 0, signY, CF + 0.045), regionUV(`main:${s.id}`, 2)), 'atlas', '#ffffff', 'far', false);
  for (const flip of [false, true]) add(atlasUV(quad(bs, bs, 0, 0, 0, 0, flip ? -Math.PI / 2 : Math.PI / 2), regionUV(`blade:${s.id}`, 2)).translate(bx + (flip ? -0.025 : 0.025), by, bz), 'atlas', '#ffffff', 'far', false);
  if (st.loft !== 'none') for (const cx of st.loft === 'lattice' ? [-0.62, 0.62] : [0]) add(quad(d.win.w, d.win.h, cx, d.win.y, d.win.z - 0.05), 'glow', '#ffffff', 'far', false);

  const halos: Glow[] = [
    { ...lamp, size: 0.9, strength: state === 'opening_soon' ? 0.8 : 1 },
    { x: lantern.x, y: lantern.y - 0.03, z: lantern.z, size: 0.75, strength: 1 },
  ];
  const groundPools: Glow[] = [
    { x: 0, y: 0.02, z: CF + 1.25, size: Math.max(3.2, W * 0.95), strength: state === 'opening_soon' ? 0.32 : 0.42, flat: true },
    { x: lantern.x, y: 0.025, z: lantern.z + 0.4, size: 1.6, strength: 0.3, flat: true },
    { x: 0, y: counterH + 0.012, z: CF - 0.22, size: 1.6, strength: 0.22, flat: true },
  ];
  if (garden) for (const [i, b] of garden.bulbs.entries()) if (i % 3 === 0) halos.push({ x: b[0], y: b[1], z: b[2], size: 0.32, strength: 0.55 });
  groundPools.push(...spots);
  // halos and pools: a neutral warm white (about 3000 K) with only a hint of the palette, and gentler
  for (const g of groundPools) g.strength *= 0.65;
  for (const g of halos) g.strength *= 0.6;
  const tint = (c: string) => '#' + new THREE.Color(c).lerp(new THREE.Color('#fff0dc'), 0.6).multiply(new THREE.Color(pal.glow)).getHexString();
  goods.push(...extra);
  return { parts: k.merged(), goods, garden, steam, chimney, lattice, halos, pools: groundPools, blade, dims: d, haloColour: tint('#ffd8ac'), poolColour: tint(pal.pool) };
}

/**
 * The door beside the counter: a stone threshold and a carved leaf painted in the shop's colour, standing ajar (inward),
 * with raised panels, rosettes and a brass ring pull. The Everlasting Garden's is sage green with a carved floral arch.
 */
function buildDoor(s: ShopDef, d: Dims, add: (g: THREE.BufferGeometry, mat: string, tint?: string, group?: Group, bake?: boolean) => void, jit: (a: number) => number) {
  const { ds, doorW, P, CF, lintelY, openX, counterH } = d;
  const hingeX = ds * openX, h = lintelY - P - 0.04, w = doorW - 0.05, door = s.theme === 'crochet' ? '#8fb08a' : paint(s.palette.door);
  const xl = Math.min(hingeX, hingeX - ds * doorW), xr = Math.max(hingeX, hingeX - ds * doorW);
  add(block(xl, xr, 0, P + 0.01, CF - 0.14, CF + 0.2), 'stone', '#e8e0d4');
  add(block(xl - 0.02, xl + 0.08, P + 0.01, P + 0.04, CF + 0.02, CF + 0.2), 'snow', '#ffffff', 'snow');
  const ang = -ds * (1.05 + jit(0.1));   // swung inward
  const parts: [THREE.BufferGeometry, string, string][] = [];
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => parts.push([block(x0, x1, y0, y1, z0, z1), 'plaster', door]);   // painted wood: the lime-paint texture keeps the colour true
  // the leaf spans local x from the hinge (0) towards the opening (-ds * w)
  const a = ds > 0 ? -w : 0, b = ds > 0 ? 0 : w;
  box(a, b, 0, 0.08, -0.025, 0.025); box(a, b, h - 0.08, h, -0.025, 0.025);
  box(a, a + 0.08, 0, h, -0.025, 0.025); box(b - 0.08, b, 0, h, -0.025, 0.025);
  for (const [y0, y1] of [[0.08, h * 0.38], [h * 0.42, h * 0.72], [h * 0.76, h - 0.08]]) { box(a + 0.08, b - 0.08, y0, y1, -0.012, 0.012); box(a + 0.14, b - 0.14, y0 + 0.06, y1 - 0.06, -0.012, 0.03); }
  box(a + 0.08, b - 0.08, h * 0.38, h * 0.42, -0.025, 0.025); box(a + 0.08, b - 0.08, h * 0.72, h * 0.76, -0.025, 0.025);
  const mid = (a + b) / 2;
  for (const yy of [h * 0.23, h * 0.57]) parts.push([cylinder(0, 0, 0.02, 0, 0.07, 0.05, 10).rotateX(Math.PI / 2).translate(mid, yy, 0.03), 'plaster', s.theme === 'crochet' ? '#f2ede0' : '#e8d8c0']);
  if (s.theme === 'crochet') {
    // the Everlasting Garden: a carved floral arch of small rosettes on the top panel
    for (let i = 0; i <= 8; i++) { const t = (i / 8) * Math.PI; parts.push([cylinder(0, 0, 0.018, 0, 0.026, 0.02, 8).rotateX(Math.PI / 2).translate(mid + Math.cos(t) * (w / 2 - 0.16), h * 0.8 + Math.sin(t) * 0.12, 0.03), 'plaster', '#f6f0e4']); }
  }
  const pullX = ds > 0 ? a + 0.1 : b - 0.1;
  parts.push([cylinder(0, 0, 0.012, 0, 0.035, 0.035, 10).rotateX(Math.PI / 2).translate(pullX, counterH - P + 0.05, 0.03), 'brass', '#ffffff']);
  // outside materials (not the inside's palette tint): the door keeps its true colour, lit by the façade glow
  for (const [g, mat, tint] of parts) add(g.rotateY(ang).translate(hingeX, P, CF - 0.04), mat, tint, 'shell');
}

/** Blade board geometry (its own sway group, pivot at the origin = the bracket rings). Both faces read correctly. */
export function bladeBoard(id: string): { board: THREE.BufferGeometry; faces: THREE.BufferGeometry } {
  const bs = 0.58;
  const k = new ShopKit();
  setBevel(0.008);
  k.add('shell', 'carved', block(-0.02, 0.02, -bs - 0.03, -0.0, -bs / 2 - 0.03, bs / 2 + 0.03), '#d8c4ac', false);
  setBevel(0);
  for (const z of [-bs / 2 + 0.08, bs / 2 - 0.08]) k.add('shell', 'carved', block(-0.008, 0.008, -0.03, 0.03, z - 0.008, z + 0.008), '#ffffff', false);
  const faces = new ShopKit();
  faces.add('shell', 'atlas', atlasUV(quad(bs, bs, 0, 0, 0, 0, Math.PI / 2), regionUV(`blade:${id}`, 2)).translate(0.021, -bs / 2 - 0.015, 0), '#ffffff', false);
  faces.add('shell', 'atlas', atlasUV(quad(bs, bs, 0, 0, 0, 0, -Math.PI / 2), regionUV(`blade:${id}`, 2)).translate(-0.021, -bs / 2 - 0.015, 0), '#ffffff', false);
  k.add('snow', 'snow', block(-0.03, 0.03, -0.02, 0.012, -bs / 2 - 0.03, bs / 2 + 0.03), '#ffffff', false);
  const m = k.merged(), fm = faces.merged();
  return { board: m.get('shell')!.get('carved')!, faces: fm.get('shell')!.get('atlas')! };
}
