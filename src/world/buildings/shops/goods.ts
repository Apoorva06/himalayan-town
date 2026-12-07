/**
 * What each shop shows, per state, with its own personality (user brief 5 Dec 2026):
 *   pashmina: understated luxury (draped shawls on carved walnut stands, a low walnut table, brass, soft spotlight pools)
 *   Kashmiri crafts: wonder (papier-mâché baubles at different heights, decorated boxes and bowls, a jewel-like window)
 *   kahwa: comfort (samovar with steam, glass jars of leaves, petals and spices, tea chests, dried herbs at the window)
 *   woollens: warmth (mittens on wooden pegs, yarn baskets, a knitting chair with an unfinished scarf, folded woollens)
 *   Everlasting Garden: romance (crochet.ts)
 *   pop-up: curiosity (modular exhibition panels, easels, a demonstration table; all from the config)
 * Repeated small goods are instances (batched across all shops by kind, goodsBatch.ts); one-off fixtures go into the kit.
 */
import type * as THREE from 'three';
import { stateFeatures, type ShopDef, type ShopState } from '../../config/shops';
import { ShopKit, atlasUV, block, cylinder, lathe, quad, setBevel, sphere } from './kit';
import type { Dims, Glow } from './build';
import { regionUV } from './signs';
import { buildGarden, type GardenExtras } from './crochet';

/** One instance: kind (see KINDS in goodsBatch.ts), local position, rotation (radians), scale, tint. */
export interface Inst { kind: string; p: [number, number, number]; r?: [number, number, number]; s?: number | [number, number, number]; c?: string }

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface GoodsOut { inst: Inst[]; garden: GardenExtras | null; spots: Glow[]; steam: [number, number, number] | null }

export function buildGoods(s: ShopDef, state: ShopState, d: Dims, k: ShopKit): GoodsOut {
  const f = stateFeatures(state), r = rng(s.style.seed * 7 + 3), jit = (a: number) => (r() - 0.5) * 2 * a;
  const { hd, T, P, CF, counterH, openX, lintelY, cx0, cx1 } = d;
  const out: Inst[] = [], spots: Glow[] = [];
  let garden: GardenExtras | null = null, steam: [number, number, number] | null = null;
  const back = -hd + T + 0.18;                           // centre of the back shelves
  const wall = -hd + T + 0.04;
  const shelfY = [P + 0.62, P + 1.15, P + 1.68];
  const counterZ = CF - 0.22;
  const cm = (cx0 + cx1) / 2, chw = (cx1 - cx0) / 2;     // the counter beside the door
  const cx = (t: number) => cm + t * chw;                // -1..1 along the counter
  const A = s.palette.accents;
  const add = (g: THREE.BufferGeometry, mat: string, tint = '#ffffff', bake = true) => k.add('interior', mat, g, tint, bake);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const teaser = f.teaser;

  const foldStack = (x: number, y: number, z: number, n: number, kinds: string[], tints: string[], ry = 0) => {
    for (let i = 0; i < n; i++) out.push({ kind: pick(kinds), p: [x + jit(0.012), y + i * 0.066, z + jit(0.012)], r: [0, ry + jit(0.06), 0], c: pick(tints) });
  };
  const pegRail = (y: number, z: number, x0: number, x1: number, every: number, hang: (x: number) => void) => {
    add(block(x0, x1, y - 0.03, y + 0.03, z - 0.02, z + 0.02), 'carved', '#e8d4bc');
    for (let x = x0 + every / 2; x < x1 - every / 3; x += every) { add(cylinder(0, 0, 0.07, 0, 0.012, 0.01, 6).rotateX(Math.PI / 2 - 0.3).translate(x, y - 0.01, z + 0.02), 'carved'); hang(x); }
  };
  const basket = (x: number, y: number, z: number, rad: number, hgt: number, fill: (bx: number, top: number, bz: number) => void) => {
    add(lathe([[0.0, 0], [rad * 0.8, 0], [rad, hgt * 0.8], [rad * 1.05, hgt], [rad * 0.98, hgt * 1.02], [rad * 0.9, hgt * 0.4], [0.0, 0.01]], x, y, z, 14), 'linen', '#c9a77a');
    add(cylinder(0, 0, 0.025, 0, rad * 1.06, rad * 1.06, 14).translate(x, y + hgt - 0.01, z), 'linen', '#a8865a');
    fill(x, y + hgt, z);
  };
  const frame = (x: number, y: number, z: number, w: number, h: number, print: number, ry = 0, tint = '#f0dcc4') => {
    setBevel(0.006);
    const parts = [block(-w / 2 - 0.05, w / 2 + 0.05, h / 2, h / 2 + 0.05, -0.02, 0.02), block(-w / 2 - 0.05, w / 2 + 0.05, -h / 2 - 0.05, -h / 2, -0.02, 0.02),
      block(-w / 2 - 0.05, -w / 2, -h / 2, h / 2, -0.02, 0.02), block(w / 2, w / 2 + 0.05, -h / 2, h / 2, -0.02, 0.02)];
    setBevel(0);
    for (const g of parts) add(g.rotateY(ry).translate(x, y, z), 'carved', tint);
    add(atlasUV(quad(w, h, 0, 0, 0.005), regionUV(`print:${print % 5}`, 1)).rotateY(ry).translate(x, y, z), 'atlas', '#f0e8e0', false);
  };

  switch (s.theme) {
    case 'pashmina': {
      // ivory, cashmere beige, dusty burgundy: draped, not crowded
      const IV = ['#f4ede0', '#e6d8c0', '#d8c4a6'], BU = ['#a85a62', '#8a3a44'];
      const stand = (x: number, z: number, n: number) => {
        add(lathe([[0.16, 0], [0.17, 0.03], [0.05, 0.06], [0.035, 0.3], [0.05, 0.6], [0.03, 1.2], [0.04, 1.62], [0.0, 1.68]], x, P, z, 12), 'carved', '#f0dcc4');
        add(cylinder(0, -0.42, 0.42, 0, 0.014, 0.014, 8).rotateZ(Math.PI / 2).translate(x, P + 1.6, z), 'brass');
        for (const ex of [-0.44, 0.44]) add(sphere(x + ex, P + 1.6, z, 0.025, 1, 1, 1, 8, 6), 'brass');
        for (let i = 0; i < n; i++) out.push({ kind: pick(['hang-sozni', 'hang-kullu', 'hang-sozni']), p: [x - 0.2 + i * 0.4, P + 1.6, z], r: [0, jit(0.08), 0], s: [0.8, 0.95 - i * 0.12, 1], c: i % 2 ? pick(BU) : pick(IV) });
        spots.push({ x, y: P + 0.01, z: z + 0.1, size: 1.3, strength: 0.38, flat: true });
      };
      if (!teaser) {
        stand(cm - 0.7, 0.15, 2); stand(cm + 0.7, 0.15, 2);
        // a shawl spread on the back wall like a tapestry, on a brass rail
        add(cylinder(0, -0.75, 0.75, 0, 0.012, 0.012, 8).rotateZ(Math.PI / 2).translate(0, P + 2.05, wall + 0.06), 'brass');
        out.push({ kind: 'hang-sozni', p: [0, P + 2.05, wall + 0.06], s: [3.1, 1.25, 0.6], c: '#f2ead8' });
        // the low carved walnut table with two neat stacks and a brass bowl, under a soft spotlight
        const tz = -0.45;
        setBevel(0.01); add(block(-0.55, 0.55, P + 0.42, P + 0.47, tz - 0.3, tz + 0.3), 'carved', '#f2dcc4'); setBevel(0);
        for (const [lx, lz] of [[-0.48, tz - 0.24], [0.48, tz - 0.24], [-0.48, tz + 0.24], [0.48, tz + 0.24]]) add(lathe([[0.03, 0], [0.04, 0.1], [0.025, 0.25], [0.035, 0.42]], lx, P, lz, 8), 'carved');
        foldStack(-0.22, P + 0.47, tz, 3, ['fold-sozni', 'fold-kullu'], IV, 0.05); foldStack(0.2, P + 0.47, tz, 2, ['fold-kullu'], BU, -0.08);
        add(lathe([[0.0, 0], [0.06, 0.0], [0.1, 0.05], [0.11, 0.07], [0.0, 0.02]], 0.0, P + 0.47, tz + 0.18, 14), 'brass');
        spots.push({ x: 0, y: P + 0.48, z: tz, size: 1.4, strength: 0.42, flat: true });
        // the counter: one burgundy shawl thrown over its front, a small stack, a brass tray
        // in the bay window: a shawl draped over a low carved stand, a neat stack and a brass tray
        add(block(cx(-0.35) - 0.25, cx(-0.35) + 0.25, counterH, counterH + 0.04, counterZ - 0.1, counterZ + 0.1), 'carved', '#f0dcc4');
        out.push({ kind: 'hang-kullu', p: [cx(-0.35), counterH + 0.04, counterZ], r: [0, 0, 0], s: [0.9, 0.12, 1], c: '#b06a70' });
        foldStack(cx(0.45), counterH, counterZ, 3, ['fold-sozni'], IV);
        add(cylinder(cx(-0.6), counterH, counterH + 0.012, counterZ, 0.13, 0.14, 16), 'brass');
      } else {
        stand(cm, 0.55, 2);
        add(cylinder(0, -0.75, 0.75, 0, 0.012, 0.012, 8).rotateZ(Math.PI / 2).translate(0, P + 2.05, wall + 0.06), 'brass');
        out.push({ kind: 'hang-sozni', p: [0, P + 2.05, wall + 0.06], s: [3.1, 1.25, 0.6], c: '#f2ead8' });
        out.push({ kind: 'hang-kullu', p: [cx(-0.3), counterH + 0.01, CF + 0.06], c: '#b06a70' });
        foldStack(cx(0.15), counterH, counterZ, 4, ['fold-sozni', 'fold-kullu'], IV); foldStack(cx(0.5), counterH, counterZ, 2, ['fold-kullu'], BU);
      }
      break;
    }
    case 'papier_mache': {
      // baubles at different heights through the whole window, the jewel of the street
      const n = teaser ? 16 : Math.floor((cx1 - cx0) / 0.13) * 2;
      for (let i = 0; i < n; i++) {
        const x = cx0 + 0.12 + r() * (cx1 - cx0 - 0.24), y = lintelY - 0.25 - r() * (teaser ? 0.5 : 0.95), z = CF - 0.05 - r() * (teaser ? 0.2 : 0.9), sc = 0.75 + r() * 0.55;
        add(cylinder(x, y + 0.08, lintelY + 0.1, z, 0.0025, 0.0025, 3), 'linen', '#e8d8a8', false);
        out.push({ kind: `bauble-${i % 3}`, p: [x, y, z], r: [0, r() * 6, 0], s: sc });
        out.push({ kind: 'cap', p: [x, y + 0.068 * sc, z] });
      }
      if (!teaser) {
        for (const y of shelfY) for (let i = 0; i < 7; i++) {
          const x = -openX + 0.25 + (i * (2 * openX - 0.5)) / 6;
          if (i % 3 === 1) out.push({ kind: `pmbowl-${(i + Math.round(y * 10)) % 3}`, p: [x, y, back], r: [0, r() * 6, 0], s: 0.9 + r() * 0.3 });
          else { out.push({ kind: `pmbox-${(i + Math.round(y * 10)) % 3}`, p: [x, y, back], r: [0, r() * 6, 0], s: 0.8 + r() * 0.5 }); if (r() < 0.5) out.push({ kind: `pmbox-${i % 3}`, p: [x + jit(0.01), y + 0.09, back], r: [0, r() * 6, 0], s: 0.7 }); }
        }
        for (let i = 0; i < 3; i++) out.push({ kind: 'pmplate', p: [-openX + 0.5 + i * (openX - 0.5), shelfY[2] + 0.15, back - 0.12], r: [-0.12, 0, 0] });
        for (let i = 0; i < 8; i++) out.push({ kind: `pmbox-${i % 3}`, p: [cx(-0.8 + (i % 4) * 0.5) + jit(0.03), counterH + Math.floor(i / 4) * 0.09, counterZ + jit(0.05)], r: [0, r() * 6, 0], s: 0.9 + r() * 0.4 });
        for (const sx of [-1, 1]) for (const y of shelfY) out.push({ kind: `pmbowl-${(y * 10) % 3 | 0}`, p: [sx * (openX - 0.16), y, 0.2 + jit(0.3)], r: [0, r() * 6, 0] });
        spots.push({ x: cm, y: counterH + 0.01, z: counterZ, size: 1.6, strength: 0.32, flat: true });
      } else {
        for (let i = 0; i < 5; i++) out.push({ kind: `pmbox-${i % 3}`, p: [cx(-0.5 + i * 0.25), counterH + (i === 2 ? 0.09 : 0), counterZ], r: [0, r() * 6, 0], s: 1.1 });
        for (let i = 0; i < 2; i++) out.push({ kind: 'pmplate', p: [cx(-0.75 + i * 1.5), counterH + 0.14, counterZ - 0.08], r: [-0.25, 0, 0] });
        out.push({ kind: 'pmbowl-1', p: [cx(0.1), counterH + 0.17, counterZ] });
      }
      break;
    }
    case 'kahwa': {
      const FILLS = ['#4a5a2a', '#c8606a', '#8a4a28', '#c8401a', '#8a9a5a', '#6a3a24'];
      const jars = (y: number, x0: number, x1: number, z: number) => {
        for (let x = x0; x <= x1; x += 0.15) { out.push({ kind: 'bigjar', p: [x, y, z] }); out.push({ kind: 'jarfill', p: [x, y + 0.004, z], c: pick(FILLS), s: [1, 0.55 + r() * 0.35, 1] }); out.push({ kind: 'tinlid', p: [x, y + 0.165, z], s: [1.05, 1, 1.05] }); }
      };
      // the samovar (own lathe model), with its steam (Shop.tsx draws it at this anchor)
      const sx = teaser ? cx(0.2) : cx(-0.1), sz = counterZ - 0.05, y0 = counterH;
      add(lathe([[0.07, 0], [0.09, 0.03], [0.05, 0.06], [0.05, 0.09]], sx, y0, sz, 12), 'brass');
      add(lathe([[0.05, 0], [0.12, 0.05], [0.14, 0.16], [0.12, 0.28], [0.06, 0.32], [0.05, 0.36]], sx, y0 + 0.09, sz, 16), 'brass', '#ffe8c8');
      add(lathe([[0.06, 0], [0.07, 0.04], [0.035, 0.08], [0.02, 0.14], [0.03, 0.16], [0.0, 0.19]], sx, y0 + 0.45, sz, 12), 'brass');
      add(cylinder(0, 0, 0.11, 0, 0.012, 0.008, 6).rotateZ(Math.PI / 2 + 0.3).translate(sx - 0.13, y0 + 0.17, sz), 'brass');
      for (const hx of [-1, 1]) add(cylinder(0, 0, 0.12, 0, 0.008, 0.008, 5).rotateX(Math.PI / 2).translate(sx + hx * 0.15, y0 + 0.36, sz - 0.06), 'brass');
      steam = [sx, y0 + 0.64, sz];
      spots.push({ x: sx, y: counterH + 0.01, z: sz, size: 1.1, strength: 0.45, flat: true });
      // dried herbs hanging from a rod near the window
      add(cylinder(0, cx0 + 0.1, cx1 - 0.1, 0, 0.012, 0.012, 6).rotateZ(-Math.PI / 2).translate(0, lintelY - 0.12, CF - 0.12), 'carved');
      for (let x = cx0 + 0.2; x < cx1 - 0.15; x += teaser ? 0.3 : 0.16) {
        add(cylinder(x, lintelY - 0.3, lintelY - 0.12, CF - 0.12, 0.002, 0.002, 3), 'linen', '#8a6a44', false);
        out.push({ kind: 'herb', p: [x, lintelY - 0.3, CF - 0.12], r: [0, r() * 6, jit(0.1)], s: 0.8 + r() * 0.4, c: pick(['#7a8a5a', '#8a7a4a', '#6a7a4a', '#9a6a4a']) });
      }
      if (!teaser) {
        jars(shelfY[0], -openX + 0.2, openX - 0.2, back); jars(shelfY[1], -openX + 0.2, openX - 0.2, back);
        for (let i = 0; i < Math.floor((2 * openX - 0.3) / 0.13); i++) { const x = -openX + 0.2 + i * 0.13; out.push({ kind: ['tin-kahwa', 'tin-saffron', 'tin-tea'][Math.floor(i / 3) % 3], p: [x, shelfY[2], back], r: [0, 0.3, 0] }); out.push({ kind: 'tinlid', p: [x, shelfY[2] + 0.13, back] }); }
        // tea chests with handwritten labels, stacked at the side
        const chest = (x: number, y: number, z: number, i: number, ry: number) => {
          setBevel(0.008); add(block(-0.24, 0.24, 0, 0.36, -0.2, 0.2).rotateY(ry).translate(x, y, z), 'crate', '#d8c0a0'); setBevel(0);
          add(atlasUV(quad(0.34, 0.08, 0, 0.24, 0.205), regionUV(`chest:${i % 3}`, 1)).rotateY(ry).translate(x, y, z), 'atlas', '#ffffff', false);
        };
        const csx = -Math.sign(s.anchors.shopkeeper[0]) || 1;
        chest(csx * (openX - 0.35), P, 0.3, 0, -csx * 1.2); chest(csx * (openX - 0.35), P + 0.36, 0.32, 1, -csx * 1.3); chest(csx * (openX - 0.4), P, -0.3, 2, -csx * 1.1);
        // the counter: saffron jars on a brass tray, kahwa cups, gift boxes
        add(cylinder(cx(0.55), counterH, counterH + 0.015, counterZ, 0.2, 0.21, 16), 'brass');
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, x = cx(0.55) + Math.cos(a) * 0.12, z = counterZ + Math.sin(a) * 0.12; out.push({ kind: 'jar', p: [x, counterH + 0.015, z] }); out.push({ kind: 'saffron', p: [x, counterH + 0.02, z] }); }
        for (let i = 0; i < 4; i++) out.push({ kind: 'cup', p: [cx(0.1) + i * 0.1, counterH, counterZ + 0.14] });
        // the tea merchant's brass balance scale
        { const bx = cx(-0.35), bz = counterZ - 0.1;
          add(cylinder(bx, counterH, counterH + 0.02, bz, 0.07, 0.08, 12), 'brass'); add(cylinder(bx, counterH + 0.02, counterH + 0.34, bz, 0.008, 0.008, 6), 'brass');
          add(cylinder(0, -0.17, 0.17, 0, 0.006, 0.006, 6).rotateZ(-Math.PI / 2 + 0.06).translate(bx, counterH + 0.34, bz), 'brass');
          for (const sx of [-1, 1]) { add(cylinder(bx + sx * 0.16, counterH + 0.14, counterH + 0.33 - sx * 0.01, bz, 0.002, 0.002, 3), 'brass'); add(lathe([[0.0, 0], [0.06, 0.0], [0.07, 0.02], [0.0, 0.006]], bx + sx * 0.16, counterH + 0.12 - sx * 0.01, bz, 14), 'brass'); }
          out.push({ kind: 'jarfill', p: [bx - 0.16, counterH + 0.13, bz], s: [0.9, 0.12, 0.9], c: '#4a5a2a' }); }
        out.push({ kind: 'gift', p: [cx(-0.7), counterH, counterZ], r: [0, 0.2, 0], c: '#e8d0a8' });
        out.push({ kind: 'gift', p: [cx(-0.7), counterH + 0.12, counterZ], r: [0, -0.1, 0], c: '#c8d8b8', s: 0.8 });
      } else {
        jars(counterH, cx(-0.8), cx(-0.35), counterZ);
        add(cylinder(cx(0.6), counterH, counterH + 0.015, counterZ, 0.16, 0.17, 16), 'brass');
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, x = cx(0.6) + Math.cos(a) * 0.09, z = counterZ + Math.sin(a) * 0.09; out.push({ kind: 'jar', p: [x, counterH + 0.015, z] }); out.push({ kind: 'saffron', p: [x, counterH + 0.02, z] }); }
      }
      break;
    }
    case 'woollens': {
      const WOOL = ['#a33a32', '#d0a030', '#5a6f8a', '#3f5a40', '#efe6d6', '#b86a4a'];
      // mittens and socks on wooden pegs along a rail behind the lintel (the street sees them first)
      pegRail(lintelY - 0.16, CF - 0.1, cx0 + 0.05, cx1 - 0.05, teaser ? 0.36 : 0.2, (x) => out.push({ kind: r() < 0.6 ? 'mitten' : 'sock', p: [x, lintelY - 0.2, CF - 0.06], r: [0, jit(0.2), jit(0.1)], c: pick(WOOL) }));
      const topi = (x: number, y: number, z: number, ry = 0) => {
        out.push({ kind: 'topi', p: [x, y, z], r: [0, ry, 0], c: pick(['#4a4a4a', '#efe6d6', '#8a6a4a', '#5a6f8a', '#3f5a40']) }); out.push({ kind: 'topiband', p: [x, y, z], r: [0, ry, 0] });
      };
      const yarnBasket = (x: number, y: number, z: number) => basket(x, y, z, 0.2, 0.2, (bx, top, bz) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, rr = i ? 0.09 : 0; out.push({ kind: 'yarn', p: [bx + Math.cos(a) * rr, top + 0.02 + (i ? 0 : 0.05), bz + Math.sin(a) * rr], r: [r() * 6, r() * 6, 0], s: 1.0 + r() * 0.3, c: pick(WOOL) }); } });
      if (!teaser) {
        // folded woollens with their texture showing, by colour
        // folded woollens airing over the rungs of the two ladder racks, their colours and patterns showing
        for (const x of [-openX * 0.5, openX * 0.5]) for (let j = 0; j < 5; j++) out.push({ kind: pick(['hang-wool', 'hang-blanket', 'hang-kullu']), p: [x, P + 0.3 + j * 0.34 + 0.014, -hd + T + 0.09 + j * 0.026], s: [1.0, 0.28, 0.8], c: j % 2 ? pick(WOOL) : '#ffffff' });
        // a low bench with folded stacks under the racks
        add(block(-openX + 0.2, openX - 0.2, P + 0.38, P + 0.42, -hd + T + 0.35, -hd + T + 0.7), 'carved', '#e8d0b4');
        for (const x of [-openX + 0.3, openX - 0.3]) add(block(x - 0.03, x + 0.03, P, P + 0.38, -hd + T + 0.4, -hd + T + 0.65), 'carved');
        for (let i = 0; i < 4; i++) foldStack(-openX + 0.45 + i * ((2 * openX - 0.9) / 3), P + 0.42, -hd + T + 0.52, 2 + (i % 2), ['fold-wool', 'fold-kullu'], [WOOL[i], '#efe6d6'], jit(0.1));
        // the knitting chair with an unfinished scarf, a ball of yarn and needles
        const [kx, , kz] = s.anchors.shopkeeper, ky = P;
        setBevel(0.008);
        add(block(kx - 0.22, kx + 0.22, ky + 0.4, ky + 0.45, kz - 0.22, kz + 0.2), 'carved', '#e8d0b4');
        for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.17], [0.19, 0.17]]) add(block(kx + lx - 0.02, kx + lx + 0.02, ky, ky + 0.4, kz + lz - 0.02, kz + lz + 0.02), 'carved');
        add(block(kx - 0.22, kx + 0.22, ky + 0.45, ky + 0.95, kz - 0.24, kz - 0.2), 'carved', '#e8d0b4');
        setBevel(0);
        out.push({ kind: 'hang-wool', p: [kx + 0.05, ky + 0.95, kz - 0.22], s: [0.5, 0.55, 1], c: '#a33a32' });
        out.push({ kind: 'yarn', p: [kx + 0.1, ky + 0.5, kz], c: '#a33a32' });
        for (const a of [0.4, -0.3]) add(cylinder(0, 0, 0.32, 0, 0.004, 0.004, 4).rotateZ(Math.PI / 2 + a).translate(kx - 0.05, ky + 0.5, kz + 0.05), 'brass');
        yarnBasket(kx - Math.sign(kx || 1) * 0.45, P, kz + 0.25);
        yarnBasket(-Math.sign(kx || 1) * (openX - 0.35), P, 0.5);
        // topis on the counter: a little pyramid
        for (let i = 0; i < 4; i++) topi(cx(-0.6) + i * 0.22, counterH, counterZ, r());
        for (let i = 0; i < 3; i++) topi(cx(-0.6) + 0.11 + i * 0.22, counterH + 0.1, counterZ, r());
        for (let i = 0; i < 5; i++) out.push({ kind: 'muffler', p: [cx(0.45) + (i % 3) * 0.1, counterH + 0.05 + Math.floor(i / 3) * 0.1, counterZ], r: [0, 0.2, 0], c: pick(['#ffffff', '#f0e0d0']) });
      } else {
        // a full little window: mittens on a low line across the opening, topis, a yarn basket, a folded stack
        add(cylinder(0, cx0 + 0.1, cx1 - 0.1, 0, 0.004, 0.004, 4).rotateZ(-Math.PI / 2).translate(0, counterH + 0.95, CF - 0.25), 'linen', '#d8c8a8', false);
        for (let x = cx0 + 0.25; x < cx1 - 0.15; x += 0.19) out.push({ kind: r() < 0.6 ? 'mitten' : 'sock', p: [x, counterH + 0.94, CF - 0.25], r: [0, jit(0.2), jit(0.1)], c: pick(WOOL) });
        for (let i = 0; i < 3; i++) topi(cx(-0.65) + i * 0.22, counterH, counterZ, r());
        for (let i = 0; i < 2; i++) topi(cx(-0.65) + 0.11 + i * 0.22, counterH + 0.1, counterZ, r());
        yarnBasket(cx(0.55), counterH, counterZ);
        foldStack(cx(0.15), counterH, counterZ, 4, ['fold-wool', 'fold-kullu'], WOOL);
      }
      break;
    }
    case 'crochet': {
      garden = buildGarden(s, state, d, k, out);
      break;
    }
    case 'popup': {
      // modular: exhibition panels, easels and the demonstration table come from the config, so the pop-up changes per event
      const pop = s.popup!;
      const panel = (x: number, z: number, print: number) => {
        add(block(x - 0.36, x + 0.36, P + 0.35, P + 1.55, z - 0.025, z + 0.025), 'linen', '#efe4cc');
        for (const ex of [-0.3, 0.3]) add(block(x + ex - 0.03, x + ex + 0.03, P, P + 0.36, z - 0.15, z + 0.15), 'honey');
        frame(x, P + 1.05, z + 0.04, 0.38, 0.5, print, 0, '#e8d0b0');
      };
      const easel = (x: number, z: number, print: number, ry: number) => {
        for (const ex of [-0.2, 0.2]) add(block(-0.018, 0.018, 0, 1.45, -0.018, 0.018).rotateZ(-ex * 0.25).rotateX(-0.12).translate(x + ex, P, z + 0.08), 'honey');
        add(block(-0.016, 0.016, 0, 1.4, -0.016, 0.016).rotateX(0.35).translate(x, P, z - 0.35), 'honey');
        add(block(-0.26, 0.26, -0.02, 0.02, -0.03, 0.03).translate(x, P + 0.78, z + 0.12), 'honey');
        frame(x, P + 1.07, z + 0.1, 0.34, 0.44, print, ry);
      };
      if (!teaser) {
        const np = pop.panels.length;
        pop.panels.forEach((p, i) => panel(-openX + 0.5 + (i * (2 * openX - 1.0)) / Math.max(1, np - 1), -hd + T + 0.25, p.print));
        pop.easels.forEach((p, i) => easel((i ? 1 : -1) * (openX - 0.45), 0.25, p, (i ? -1 : 1) * 0.25));
        // the demonstration table: an embroidery hoop on linen, thread spools, a small lamp pool
        const tx = cm * 0.3, tz = -0.25;
        add(block(tx - 0.45, tx + 0.45, P + 0.7, P + 0.74, tz - 0.28, tz + 0.28), 'honey');
        for (const [lx, lz] of [[-0.4, -0.23], [0.4, -0.23], [-0.4, 0.23], [0.4, 0.23]]) add(block(tx + lx - 0.02, tx + lx + 0.02, P, P + 0.7, tz + lz - 0.02, tz + lz + 0.02), 'honey');
        add(block(tx - 0.42, tx + 0.42, P + 0.74, P + 0.744, tz - 0.25, tz + 0.25), 'dhurrie');
        add(cylinder(tx - 0.1, P + 0.744, P + 0.75, tz, 0.15, 0.15, 20), 'linen', '#f4ecdc');
        add(cylinder(tx - 0.1, P + 0.744, P + 0.765, tz, 0.16, 0.16, 20), 'honey', '#e8c89a');
        for (let i = 0; i < 6; i++) add(cylinder(tx + 0.18 + (i % 3) * 0.07, P + 0.744, P + 0.79, tz - 0.08 + Math.floor(i / 3) * 0.1, 0.018, 0.018, 8), 'linen', pick(['#b8684a', '#7f8456', '#d8b060', '#5a6f8a', '#a83a3a', '#efe4cc']));
        spots.push({ x: tx, y: P + 0.75, z: tz, size: 1.2, strength: 0.42, flat: true });
        if (pop.goods.includes('walnut')) for (let i = 0; i < 3; i++) out.push({ kind: 'wbox', p: [cx(0.2) + i * 0.22, counterH, counterZ + jit(0.04)], r: [0, jit(0.3), 0], s: 0.8 + i * 0.15 });
        if (pop.goods.includes('basket')) out.push({ kind: 'glb:basket-wicker', p: [cx(0.85), counterH, counterZ], r: [0, r() * 6, 0], s: 0.6 });
        add(block(-openX + 0.3, openX - 0.3, P, P + 0.006, -1.0, 0.6), 'dhurrie');
      } else {
        easel(cx(0.5), 0.75, pop.easels[0] ?? 0, -0.15);
        panel(cx(-0.3), -0.2, pop.panels[0]?.print ?? 0);
        if (pop.goods.includes('walnut')) for (let i = 0; i < 2; i++) out.push({ kind: 'wbox', p: [cx(0.15) + i * 0.22, counterH, counterZ], s: 0.9 });
      }
      // the featured-artisan sign (replaceable: the text is config), in every state
      add(atlasUV(quad(0.62, 0.36, 0, 0, 0, -0.15), regionUV('chalk', 2)).translate(cx(-0.45), counterH + 0.3, counterZ - 0.02), 'atlas', '#ffffff', false);
      add(block(-0.34, 0.34, -0.2, 0.2, -0.03, -0.005).rotateX(-0.15).translate(cx(-0.45), counterH + 0.3, counterZ - 0.02), 'carved');
      break;
    }
  }

  /* ---------- opening soon: crates, bundles, a little life ---------- */
  if (f.crates) {
    const crate = (x: number, y: number, z: number, w: number, h: number, dd: number, ry: number) => {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 3; i++) parts.push(block(-w / 2, w / 2, (i * h) / 3 + 0.01, ((i + 1) * h) / 3 - 0.01, -dd / 2, dd / 2));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(block(sx * w / 2 - 0.03 * (sx > 0 ? 1 : 0), sx * w / 2 + 0.03 * (sx < 0 ? 1 : 0), 0, h, sz * dd / 2 - 0.03 * (sz > 0 ? 1 : 0), sz * dd / 2 + 0.03 * (sz < 0 ? 1 : 0)));
      for (const g of parts) add(g.rotateY(ry).translate(x, y, z), 'crate', pick(['#ffffff', '#e8dcc8', '#d8ccb8']));
    };
    const bundle = (x: number, y: number, z: number, rr: number) => {
      add(sphere(x, y + rr * 0.55, z, rr, 1.25, 0.6, 1, 10, 7), 'linen', pick(['#d6c8a8', '#c8b090', '#e0d4bc']));
      add(cylinder(0, -rr * 0.02, rr * 0.02, 0, rr * 1.27, rr * 1.27, 12).translate(x, y + rr * 0.55, z), 'linen', '#8a6a44');
    };
    const side = -Math.sign(s.anchors.blade[0]) || -1;
    crate(side * (openX - 0.42), P, -0.55, 0.62, 0.42, 0.45, jit(0.15));
    crate(side * (openX - 0.42), P + 0.42, -0.58, 0.5, 0.36, 0.4, jit(0.25));
    crate(-side * (openX - 0.5), P, -1.0, 0.55, 0.38, 0.42, jit(0.2));
    bundle(-side * (openX - 0.45), P, -0.2, 0.22);
    bundle(side * (openX - 0.5), P + 0.78, -0.55, 0.16);
    // the window teaser is lit like a display: a soft pool on the counter
    spots.push({ x: cm, y: counterH + 0.01, z: counterZ, size: 2.0, strength: 0.9, flat: true });
    spots.push({ x: cm, y: P + 0.01, z: 0.3, size: 2.4, strength: 0.5, flat: true });
  }

  /* ---------- the shopkeeper's seat (open and link_out; the woollens have the knitting chair) ---------- */
  if (f.shopkeeperSeat && s.theme !== 'woollens') {
    const [sx, , sz] = s.anchors.shopkeeper;
    add(lathe([[0.17, 0], [0.18, 0.04], [0.14, 0.08], [0.11, 0.3], [0.17, 0.4], [0.17, 0.44], [0.0, 0.45]], sx, P, sz, 12), 'carved');
    out.push({ kind: 'fold-blanket', p: [sx, P + 0.45, sz], r: [0, 0.3, 0], s: [0.8, 0.8, 1.05], c: A[A.length - 1] });
  }
  // hand-finished details: a knotted fringe on every shawl and muffler fold, a ribbon and bow on every gift box
  const extra: Inst[] = [];
  for (const i of out) {
    const ry = i.r?.[1] ?? 0, sc: [number, number, number] = typeof i.s === 'number' ? [i.s, i.s, i.s] : i.s ?? [1, 1, 1];
    const at = (dx: number, dy: number, dz: number): [number, number, number] => [i.p[0] + Math.cos(ry) * dx + Math.sin(ry) * dz, i.p[1] + dy, i.p[2] - Math.sin(ry) * dx + Math.cos(ry) * dz];
    if (i.kind.startsWith('fold-')) extra.push({ kind: 'fringe', p: at(0, 0.004, 0.165 * sc[2]), r: [0, ry, 0], s: [sc[0], 1, 1], c: i.c });
    if (i.kind.startsWith('hang-') && sc[1] > 0.3) extra.push({ kind: 'fringe', p: at(0, -0.92 * sc[1] - 0.03, 0.03), r: [-Math.PI / 2, ry, 0], s: [sc[0] * 1.05, 1, 1], c: i.c });
    if (i.kind === 'gift' || (i.kind === 'jbox' && i.c && i.c !== '#26221f')) extra.push({ kind: 'ribbon', p: at(0, i.kind === 'gift' ? 0.12 * sc[1] : 0.026, 0), r: [0, ry, 0], s: i.kind === 'gift' ? sc : [0.55, 0.3, 0.55], c: pick(['#c8707e', '#b8433e', '#d8b060', '#8aa07a', '#f4ece0']) });
  }
  out.push(...extra);
  return { inst: out, garden, spots, steam };
}

/** Placements of the library GLB props among the goods (loaded once, cloned per placement). */
export const GLB_PROPS: Record<string, string> = {
  'glb:basket-wicker': 'models/props/basket-wicker.glb',
  'glb:plate-carved': 'models/props/plate-carved.glb',
};
