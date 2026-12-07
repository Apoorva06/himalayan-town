import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Kit } from '../../mountainTable/kit';
import { IC } from '../../../config/internationalCafe';
import { BALCONY_CANDLES, BALCONY_TABLE_TOP, BOOK_ROWS, PALETTE, SALON_FIXTURES, SALON_RUGS, type Rug } from '../../../config/cafeSalon';

/**
 * The travellers' sitting room: the pieces built in code (prototype, 4 Dec 2026). Everything with a library model is placed
 * by SalonProps; here only joinery and architecture that no model fits: the floor, slimmer ceiling beams, the chimney breast
 * with its slate hearth and walnut mantel, the panelled counter, the bookshelves and cup shelves, the stream-bay window bench,
 * the map board, the lamps (no fabric-shaded lamp exists in the library), and the rugs. Two placeholders stay until their
 * models are downloaded: the wood stove and the upright piano (docs/assets/SKETCHFAB_DOWNLOADS.md, items 5 and 6).
 *
 * Café-local coordinates: x = u − 5.6, z = v − 4.1 (the room's centre), y up from the ground; the floor's top is at 0.04.
 */
const IW = IC.interior.w, ID = IC.interior.d, WH = IC.heights.wall, FLOOR = 0.04;
export const local = (u: number, v: number) => ({ x: u - IW / 2, z: v - ID / 2 });

export interface SalonBuilt {
  parts: Map<string, Map<string, THREE.BufferGeometry>>;
  rugs: THREE.BufferGeometry;
  /** pieces that block light from the floor, for the floor's contact shadows: centre (u, v), size, turn, strength */
  footprints: { u: number; v: number; w: number; d: number; turn: number; dark: number }[];
}

export function buildSalon(): SalonBuilt {
  const k = new Kit();
  k.uv = { floor: { scale: 1, swap: false } };
  const footprints: SalonBuilt['footprints'] = [];
  const P = (u: number, v: number) => local(u, v);

  /* ---------------- floor: one plane, boards in metres (the texture is about 2 m across) ---------------- */
  k.group = 'floor';
  {
    const g = new THREE.PlaneGeometry(IW, ID).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv, pos = g.attributes.position, uv1 = new Float32Array(uv.count * 2);
    for (let i = 0; i < uv.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      uv.setXY(i, x / 2.0, z / 2.0);               // the plank texture: one tile = 2 m
      uv1[i * 2] = (x + IW / 2) / IW; uv1[i * 2 + 1] = 1 - (z + ID / 2) / ID; // the contact-shadow map, plan view
    }
    g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
    k.geometry('floor', g, 0, FLOOR, 0);
  }

  /* ---------------- ceiling beams: slimmer (12 × 16 cm instead of 14 × 20), oiled walnut ---------------- */
  k.group = 'beams';
  for (let x = -IW / 2 + 0.7; x < IW / 2; x += 1.4) k.box('beam', x, WH - 0.08, 0, 0.12, 0.16, ID, { tile: 1.2, jitter: 3 });
  // a slim wall plate along the long walls, where the beams land
  for (const z of [-ID / 2 + 0.05, ID / 2 - 0.05]) k.box('beam', 0, WH - 0.06, z, IW, 0.12, 0.1, { tile: 1.2 });

  /* ---------------- the fireplace: chimney breast, slate hearth, walnut mantel, iron stove (placeholder) ---------------- */
  k.group = 'fireplace';
  {
    const c = P(6.1, 0.225);
    k.box('plaster', c.x, WH / 2, c.z, 1.7, WH, 0.45, { tile: 1.5 });                       // the breast, lime-plastered
    const h = P(6.1, 0.95);
    k.box('slate', h.x, 0.07, h.z, 1.6, 0.06, 1.0, { tile: 0.8 });                          // hearth slab, raised 3 cm
    k.box('slate', h.x, 0.05, h.z, 1.66, 0.02, 1.06, { tile: 0.8, color: '#8a8d90' });       // its chamfered lip
    const m = P(6.1, 0.56);
    k.box('walnut', m.x, 1.33, m.z, 1.86, 0.06, 0.24, { tile: 0.9 });                        // mantel shelf
    k.box('walnut', m.x, 1.27, m.z - 0.04, 1.8, 0.06, 0.14, { tile: 0.9 });                  // its moulding
    for (const du of [-0.78, 0.78]) {                                                        // two corbels
      const b = P(6.1 + du, 0.53);
      k.box('walnut', b.x, 1.17, b.z, 0.08, 0.16, 0.14, { tile: 0.9 });
    }
    // the stove itself is the library model 'stove-iron' (SALON_PROPS)
    footprints.push({ u: 6.1, v: 0.9, w: 0.6, d: 0.5, turn: 0, dark: 0.35 });
  }

  /* ---------------- the café counter: panelled walnut front, slate top, brass foot rail ---------------- */
  k.group = 'counter';
  {
    const u0 = 0.85, u1 = 3.4, v0 = 1.55, v1 = 2.1, top = 1.05;
    const c = P((u0 + u1) / 2, (v0 + v1) / 2), w = u1 - u0, d = v1 - v0;
    k.box('walnut', c.x, 0.5, c.z, w, 0.92, d, { tile: 0.9 });                               // carcass
    k.box('walnutDark', c.x, 0.04, c.z + 0.02, w + 0.02, 0.08, d - 0.04, { tile: 0.9 });     // recessed plinth
    k.box('slate', c.x, top - 0.035, c.z, w + 0.1, 0.05, d + 0.1, { tile: 0.7 });            // slate top
    k.box('walnut', c.x, 0.985, c.z, w + 0.04, 0.05, d + 0.04, { tile: 0.9 });               // top rail under the slate
    // the front (facing south, +z): five inset panels between stiles
    const n = 5, pw = (w - 0.06 * (n + 1)) / n;
    for (let i = 0; i < n; i++) {
      const px = c.x - w / 2 + 0.06 + pw / 2 + i * (pw + 0.06);
      k.box('walnutDark', px, 0.55, c.z + d / 2 + 0.002, pw, 0.68, 0.006, { tile: 0.9 });
      k.box('walnut', px, 0.55, c.z + d / 2 + 0.012, pw - 0.08, 0.6, 0.014, { tile: 0.9 });  // raised field
    }
    // brass foot rail on two brackets
    const r = P((u0 + u1) / 2, v1 + 0.16);
    k.cyl('brass', r.x, 0.2, r.z, 0.018, 0.018, w - 0.2, { rz: Math.PI / 2 }, 12);
    for (const dx of [-w / 2 + 0.25, 0, w / 2 - 0.25]) k.box('brass', r.x + dx, 0.2, r.z - 0.08, 0.02, 0.02, 0.16, {});
    footprints.push({ u: (u0 + u1) / 2, v: (v0 + v1) / 2, w: w + 0.1, d: d + 0.1, turn: 0, dark: 0.55 });
  }

  /* ---------------- open walnut shelves for the cup collection (north wall, between counter and breast) ---------------- */
  k.group = 'shelves';
  for (const y of [1.2, 1.55, 1.9]) {
    const c = P(4.4, 0.13);
    k.box('walnut', c.x, y, c.z, 1.4, 0.035, 0.24, { tile: 0.9 });
    for (const du of [-0.6, 0.6]) k.box('brass', c.x + du, y - 0.06, c.z - 0.05, 0.02, 0.1, 0.12, {});
  }

  /* ---------------- bookshelves (west wall, v 2.55–4.95): walnut carcass, five shelves ---------------- */
  {
    const c = P(0.18, 3.75), d = 0.34, len = 2.4, h = 2.25;
    k.at(c.x, 0, c.z, 0, () => {
      for (const dz of [-len / 2, len / 2]) k.box('walnut', 0, h / 2, dz, d, h, 0.04, { tile: 0.9 });
      for (const dz of [-len / 2 + 0.8, len / 2 - 0.8]) k.box('walnut', 0, h / 2, dz, d, h, 0.03, { tile: 0.9 });
      k.box('walnut', 0.01, h - 0.02, 0, d + 0.04, 0.05, len + 0.06, { tile: 0.9 });           // cornice
      k.box('walnutDark', 0, 0.05, 0, d - 0.02, 0.1, len, { tile: 0.9 });                     // plinth
      for (const y of [0.45, 0.93, 1.41, 1.89]) k.box('walnut', 0, y - 0.02, 0, d - 0.02, 0.03, len - 0.02, { tile: 0.9 });
      k.box('walnutDark', -d / 2 + 0.01, h / 2, 0, 0.02, h, len, { tile: 0.9 });               // back
    });
    footprints.push({ u: 0.18, v: 3.75, w: 0.36, d: 2.45, turn: 0, dark: 0.5 });
  }

  /* ---------------- books: runs of real-sized volumes on the shelves (the library's book set is 20,000 triangles and
   * cannot be simplified: its hundreds of parts have texture seams). Each book is a box with a cloth-bound spine texture
   * (gilt bands), its own width, height and depth, a colour varied round the run's colour, and the odd one leaning. ---------------- */
  k.group = 'books';
  {
    let seed = 41;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // cloth bindings: deep, muted colours (a real shelf is darker than the wall behind it), varied book by book
    const CLOTH = ['#4f5d47', '#6b4a3a', '#3e4a5a', '#8a6d3b', '#5a5048', '#7a6a58', '#43524f', '#73514a'];
    for (const r of BOOK_ROWS) {
      let v = r.v0;
      while (v < r.v1 - 0.03) {
        const w = 0.024 + rnd() * 0.022, h = 0.22 + rnd() * 0.05, d = 0.16 + rnd() * 0.04;
        if (v + w > r.v1) break;
        const c = new THREE.Color(CLOTH[Math.floor(rnd() * CLOTH.length)]).lerp(new THREE.Color(r.tint), 0.25);
        const p = P(0.335 - d / 2, v + w / 2);
        k.box('books', p.x, r.y + 0.035 + h / 2, p.z, d, h, w, { color: c, tile: h });
        k.box('pages', p.x - 0.004, r.y + 0.035 + h + 0.001, p.z, d - 0.012, 0.004, w - 0.006, {});       // cream page edges on top
        v += w + 0.0015;
      }
      // the last book leans on its neighbour
      const h = 0.24, w = 0.03, p = P(0.335 - 0.09, Math.min(r.v1 - 0.06, v + 0.05));
      k.box('books', p.x, r.y + 0.035 + h / 2 - 0.01, p.z, 0.18, h, w, { color: CLOTH[1], tile: h, rx: 0.32 });
    }
  }

  /* ---------------- the map board (west wall, v 5.15–6.85): walnut frame round the world map ---------------- */
  {
    const c = P(0.02, 6.0);
    k.box('walnutDark', c.x + 0.015, 1.55, c.z, 0.03, 1.16, 1.78, { tile: 0.9 });
    k.geometry('map', new THREE.PlaneGeometry(1.64, 1.04).rotateY(Math.PI / 2), c.x + 0.034, 1.55, c.z, {}); // the whole map, once
  }

  /* ---------------- the stream-bay window bench (u 10.6–11.2, v 0.25–2.75) ---------------- */
  k.group = 'bench';
  {
    const c = P(10.9, 1.5), len = 2.5;
    k.at(c.x, 0, c.z, 0, () => {
      k.box('walnut', 0, 0.2, 0, 0.56, 0.36, len, { tile: 0.9 });
      for (let i = 0; i < 4; i++) k.box('walnutDark', -0.282, 0.2, -len / 2 + 0.33 + i * 0.61, 0.006, 0.26, 0.5, { tile: 0.9 });
      k.geometry('fabric', new RoundedBoxGeometry(0.56, 0.09, 1.22, 3, 0.035), 0, 0.425, -0.62, { color: PALETTE.oatmeal });
      k.geometry('fabric', new RoundedBoxGeometry(0.56, 0.09, 1.22, 3, 0.035), 0, 0.425, 0.62, { color: PALETTE.oatmeal });
      for (const dz of [-len / 2 + 0.12, len / 2 - 0.12]) k.cyl('fabric', 0, 0.56, dz, 0.09, 0.09, 0.5, { rz: Math.PI / 2, color: PALETTE.sage }, 16);
    });
    footprints.push({ u: 10.9, v: 1.5, w: 0.6, d: 2.55, turn: 0, dark: 0.45 });
  }

  /* ---------------- lamps: turned brass and linen shades (pendants, table lamp, floor lamp, wall sconces) ---------------- */
  k.group = 'lamps';
  const lathe = (pts: [number, number][], seg = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  for (const f of SALON_FIXTURES) {
    const p = P(f.u, f.v);
    if (f.kind === 'pendant') {
      // brass dome on a cord, bulb just showing under the rim
      const bottom = 1.98;
      k.cyl('iron', p.x, (f.y + bottom + 0.2) / 2, p.z, 0.004, 0.004, f.y - bottom - 0.2, {}, 6);
      // profile from the rim up, so the brass faces outwards (a lathe's faces point out when its profile rises)
      k.geometry('brass', lathe([[0.176, 0.0], [0.18, 0.0], [0.165, 0.03], [0.12, 0.1], [0.05, 0.17], [0.03, 0.2], [0.012, 0.2]]), p.x, bottom, p.z, {});
      k.geometry('shadeInside', lathe([[0.172, 0.002], [0.16, 0.03], [0.115, 0.095], [0.045, 0.165], [0.01, 0.19]]), p.x, bottom, p.z, {});
      k.sphere('bulb', p.x, bottom + 0.05, p.z, 0.04);
      k.cyl('brass', p.x, f.y - 0.01, p.z, 0.05, 0.05, 0.02, {}, 16);                         // ceiling rose
    } else if (f.kind === 'table') {
      k.geometry('brass', lathe([[0.0, 0.0], [0.08, 0.0], [0.085, 0.015], [0.05, 0.03], [0.07, 0.12], [0.075, 0.2], [0.04, 0.28], [0.018, 0.3], [0.012, 0.42], [0.0, 0.42]]), p.x, f.y, p.z, {});
      k.geometry('shade', lathe([[0.17, 0.0], [0.13, 0.22]], 32), p.x, f.y + 0.3, p.z, {});
      k.sphere('bulb', p.x, f.y + 0.38, p.z, 0.035);
    } else if (f.kind === 'floor') {
      k.geometry('brass', lathe([[0.0, 0.0], [0.17, 0.0], [0.17, 0.02], [0.05, 0.05], [0.016, 0.08], [0.014, 1.3], [0.025, 1.32], [0.0, 1.33]]), p.x, FLOOR, p.z, {});
      k.geometry('shade', lathe([[0.24, 0.0], [0.18, 0.28]], 36), p.x, FLOOR + 1.22, p.z, {});
      k.sphere('bulb', p.x, FLOOR + 1.3, p.z, 0.04);
    } else if (f.kind === 'sconce') {
      k.at(p.x, f.y, p.z, f.facing ?? 0, () => {
        k.box('brass', 0, 0, 0.01, 0.08, 0.16, 0.02, {});
        k.cyl('brass', 0, 0.02, 0.09, 0.008, 0.008, 0.16, { rx: Math.PI / 2 }, 8);
        k.geometry('shade', lathe([[0.085, 0.0], [0.06, 0.13]], 24), 0, 0.02, 0.17, {});
        k.sphere('bulb', 0, 0.07, 0.17, 0.025);
      });
    }
  }

  /* ---------------- balcony candles: a storm lantern on each table (walnut base, pillar candle, clear glass chimney) ---------------- */
  k.group = 'candles';
  for (const c of BALCONY_CANDLES()) {
    const p = P(c.u, c.v), y = FLOOR + BALCONY_TABLE_TOP;
    k.cyl('walnutDark', p.x, y + 0.008, p.z, 0.058, 0.062, 0.016, {}, 24);                    // turned base
    k.cyl('wax', p.x, y + 0.016 + 0.04, p.z, 0.026, 0.027, 0.08, {}, 18);                    // the pillar candle
    // the chimney: a profile rising from the base, so its faces point outwards (double-sided glass)
    k.geometry('glass', lathe([[0.05, 0], [0.062, 0.05], [0.064, 0.11], [0.052, 0.18], [0.045, 0.23]], 28), p.x, y + 0.016, p.z, {});
  }

  return { parts: k.build(), rugs: rugGeometry(SALON_RUGS), footprints };
}

/* ---------------- rugs: one plane each, all sharing one texture atlas (2 columns × 3 rows) ---------------- */
export const RUG_ATLAS = { cols: 2, rows: 3 };
function rugGeometry(rugs: Rug[]): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = [];
  rugs.forEach((r, i) => {
    const g = r.round ? new THREE.CircleGeometry(r.w / 2, 48) : new THREE.PlaneGeometry(r.w, r.d);
    g.rotateX(-Math.PI / 2);
    if (r.turn) g.rotateY(r.turn);
    const p = local(r.u, r.v);
    g.translate(p.x, FLOOR + 0.006 + i * 0.0005, p.z);
    // atlas cell
    const col = i % RUG_ATLAS.cols, row = Math.floor(i / RUG_ATLAS.cols), uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, (col + uv.getX(j)) / RUG_ATLAS.cols, 1 - (row + 1 - uv.getY(j)) / RUG_ATLAS.rows);
    list.push(g.index ? g.toNonIndexed() : g);
  });
  const geo = list.reduce((acc, g) => acc ? mergeTwo(acc, g) : g, null as THREE.BufferGeometry | null)!;
  geo.computeVertexNormals();
  return geo;
}
function mergeTwo(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const x = a.getAttribute(name) as THREE.BufferAttribute, y = b.getAttribute(name) as THREE.BufferAttribute;
    const arr = new Float32Array(x.array.length + y.array.length);
    arr.set(x.array as Float32Array); arr.set(y.array as Float32Array, x.array.length);
    out.setAttribute(name, new THREE.BufferAttribute(arr, x.itemSize));
  }
  return out;
}

/** Cloth-bound spines: two thin gilt bands near the top and bottom, a faint title panel, and a soft wear at the edges. */
export function spineTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 32; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 32, 256);
  g.fillStyle = '#d8b46a';
  for (const y of [20, 26, 230, 236]) g.fillRect(0, y, 32, 2);   // gilt bands
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 64, 32, 30);    // a darker title label
  g.fillStyle = 'rgba(216,180,106,0.9)'; g.fillRect(6, 77, 20, 2); // its gilt title
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** The rug atlas: subtle patterns only (a fine border, a narrow kilim band, herringbone), drawn on a canvas. */
export function rugTexture(rugs: Rug[] = SALON_RUGS): THREE.CanvasTexture {
  const S = 512, c = document.createElement('canvas');
  c.width = S * RUG_ATLAS.cols; c.height = S * RUG_ATLAS.rows;
  const g = c.getContext('2d')!;
  let seed = 9;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  rugs.forEach((r, i) => {
    const x0 = (i % RUG_ATLAS.cols) * S, y0 = Math.floor(i / RUG_ATLAS.cols) * S;
    g.save(); g.translate(x0, y0);
    g.fillStyle = r.field; g.fillRect(0, 0, S, S);
    // wool: fine mottling
    for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '60,45,30'},${0.025 + rnd() * 0.03})`; g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 5, 1 + rnd() * 2); }
    g.strokeStyle = r.accent; g.fillStyle = r.accent;
    if (r.round) {
      g.lineWidth = 10; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 26, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 3; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 46, 0, Math.PI * 2); g.stroke();
      for (let a = 0; a < 48; a++) { const t = (a / 48) * Math.PI * 2; g.fillRect(S / 2 + Math.cos(t) * (S / 2 - 36) - 2, S / 2 + Math.sin(t) * (S / 2 - 36) - 2, 4, 4); }
    } else if (r.pattern === 'border') {
      g.lineWidth = 12; g.strokeRect(22, 22, S - 44, S - 44);
      g.lineWidth = 3; g.strokeRect(44, 44, S - 88, S - 88);
      for (let t = 60; t < S - 60; t += 18) { g.fillRect(t, 31, 6, 6); g.fillRect(t, S - 37, 6, 6); g.fillRect(31, t, 6, 6); g.fillRect(S - 37, t, 6, 6); }
    } else if (r.pattern === 'kilim') {
      // narrow bands across both ends, a small stepped motif inside them
      for (const yb of [34, S - 74]) {
        g.globalAlpha = 0.85; g.fillRect(18, yb, S - 36, 40); g.globalAlpha = 1;
        g.fillStyle = r.field;
        for (let t = 30; t < S - 40; t += 32) { g.beginPath(); g.moveTo(t, yb + 20); g.lineTo(t + 10, yb + 8); g.lineTo(t + 20, yb + 20); g.lineTo(t + 10, yb + 32); g.closePath(); g.fill(); }
        g.fillStyle = r.accent;
      }
      g.lineWidth = 2; g.strokeRect(14, 14, S - 28, S - 28);
    } else if (r.pattern === 'herringbone') {
      g.globalAlpha = 0.22; g.lineWidth = 3;
      for (let y = -S; y < S * 2; y += 14) for (let x = 0; x < S; x += 28) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 14, y + 14); g.lineTo(x + 28, y); g.stroke(); }
      g.globalAlpha = 1; g.lineWidth = 8; g.strokeRect(10, 10, S - 20, S - 20);
    }
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * The floor's contact shadows (an ambient-occlusion map, plan view): soft darkening along the walls and under furniture, so
 * nothing floats. Also darkens the lamp light on the floor, as a real shadow would.
 */
export function floorShadowTexture(footprints: SalonBuilt['footprints']): THREE.CanvasTexture {
  const W = 1024, H = Math.round((W * ID) / IW), c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const sx = W / IW, sz = H / ID;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  // along the walls: about 25 cm of soft darkening
  const edge = 0.3 * sx;
  const grad = (x0: number, y0: number, x1: number, y1: number) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,0.38)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); return gr; };
  g.fillStyle = grad(0, 0, edge, 0); g.fillRect(0, 0, edge, H);
  g.fillStyle = grad(W, 0, W - edge, 0); g.fillRect(W - edge, 0, edge, H);
  g.fillStyle = grad(0, 0, 0, edge); g.fillRect(0, 0, W, edge);
  g.fillStyle = grad(0, H, 0, H - edge); g.fillRect(0, H - edge, W, edge);
  // under furniture: a blurred dark shape a little larger than the footprint
  g.filter = 'blur(10px)';
  for (const f of footprints) {
    g.save();
    g.translate(f.u * sx, f.v * sz); g.rotate(-f.turn);
    g.fillStyle = `rgba(0,0,0,${f.dark})`;
    g.beginPath();
    g.ellipse(0, 0, (f.w / 2 + 0.06) * sx, (f.d / 2 + 0.06) * sz, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  g.filter = 'none';
  const t = new THREE.CanvasTexture(c);
  t.channel = 1;
  return t;
}
