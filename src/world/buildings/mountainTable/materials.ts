import * as THREE from 'three';
import type { Surface } from '../../../playground/materials/builders';
import { SURFACES, surfaceColour } from './surfaces';
import { getTextureSet } from '../../../playground/materials/textures';
import library from '../../config/materials/library.json';

/**
 * Materials for The Mountain Table. Textured surfaces take the approved Heritage House textures, tints and roughness
 * (values in surfaces.ts) as standard materials; see surfaces.ts for why the playground's surface shader is not used here.
 * Every material accepts vertex colours, so pieces differ slightly in tone (hand-made variation).
 */
/** A standard material from a surface's texture, tint and roughness. The ORM texture supplies ambient occlusion and roughness. */
function surface(name: string, s: Surface, emissive?: [string, number], matte = false) {
  const m = new THREE.MeshStandardMaterial({ name, vertexColors: true, metalness: 0 });
  if (s.texture) {
    const set = getTextureSet(s.texture);
    m.map = set.color;
    m.normalMap = set.normal;
    m.normalScale.setScalar(Math.min(matte ? 0.6 : 1.4, 0.45 * s.depth));
    // matte surfaces (floor, ceiling, walls) take a fixed high roughness: the texture's own roughness gave glinting highlights
    if (!matte) m.roughnessMap = set.orm;
    m.aoMap = set.orm;
    m.aoMapIntensity = 0.8;
  }
  m.color.copy(surfaceColour(s));
  m.roughness = matte ? 0.96 : Math.min(1, s.roughness * (1 - 0.5 * s.polish));
  if (emissive) { m.emissive.set(emissive[0]); m.emissiveIntensity = emissive[1]; }
  return m;
}

/** Interior surfaces get a faint warm self-light: the town's ambient light reaches inside because walls cast no shadows yet. */
const INSIDE: [string, number] = ['#1d1915', 0.35]; // soft fill on indoor surfaces: warm but nearly neutral (was #201409, a strong brown)

function plain(name: string, p: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial({ name, vertexColors: true, metalness: 0, ...p });
}

export function createMaterials(env: THREE.Texture | null): Record<string, THREE.Material> {
  const S = SURFACES;
  const m: Record<string, THREE.Material> = {
    stone: surface('stone', S.stone, undefined, true), timber: surface('timber', S.timber, undefined, true), carved: surface('carved', S.carved),
    slate: surface('slate', S.slate),
    stoneI: surface('stone_interior', S.stoneI, INSIDE, true), timberI: surface('timber_interior', S.timberI, INSIDE, true),
    floor: surface('floor', S.floor, INSIDE, true), wood: surface('wood', S.wood, INSIDE), walnut: surface('walnut', S.walnut, INSIDE),
    ceiling: surface('ceiling', S.ceiling, INSIDE, true),
    embroidered: plain('embroidered', { color: '#ffffff', roughness: 1, map: embroideryTexture(), emissive: INSIDE[0], emissiveIntensity: 0.3 }),
    sheepskin: plain('sheepskin', { color: '#ffffff', roughness: 1, map: sheepskinTexture(), alphaTest: 0.5, emissive: INSIDE[0], emissiveIntensity: 0.3 }),
    fir: plain('fir_sprigs', { color: '#ffffff', roughness: 0.95, map: sprigTexture(), alphaTest: 0.45, side: THREE.DoubleSide }),
    snow: plain('snow', { color: '#f3f6fc', roughness: 0.8, emissive: '#3c4459', emissiveIntensity: 0.75 }),
    glass: new THREE.MeshStandardMaterial({ name: 'window_pane', color: '#fff0d8', emissive: '#ffb860', emissiveIntensity: 0.18, transparent: true, opacity: 0.16,
      roughness: 0.04, metalness: 0, depthWrite: false, envMap: env, envMapIntensity: 0.9 }),
    brass: plain('brass', { color: '#c79a52', metalness: 0.9, roughness: 0.32, envMap: env, envMapIntensity: 1.1 }),
    copper: plain('copper', { color: '#c0704a', metalness: 0.9, roughness: 0.36, envMap: env, envMapIntensity: 1.1 }),
    iron: plain('iron', { color: '#2a2622', metalness: 0.6, roughness: 0.55, envMap: env, envMapIntensity: 0.6 }),
    ceramic: plain('ceramic', { color: '#ffffff', roughness: 0.22, envMap: env, envMapIntensity: 0.7, emissive: INSIDE[0], emissiveIntensity: 0.25 }),
    fabric: plain('fabric', { color: '#ffffff', roughness: 1, map: weaveTexture(), emissive: INSIDE[0], emissiveIntensity: 0.3 }),
    leather: plain('leather', { color: '#ffffff', roughness: 0.55, envMap: env, envMapIntensity: 0.4, emissive: INSIDE[0], emissiveIntensity: 0.25 }),
    paper: plain('paper', { color: '#ffffff', roughness: 0.9, emissive: INSIDE[0], emissiveIntensity: 0.3 }),
    painted: plain('painted', { roughness: 0.75, emissive: INSIDE[0], emissiveIntensity: 0.25 }),
    paint_out: plain('painted_outdoor', { roughness: 0.7 }),
    pine: plain('pine', { color: '#ffffff', roughness: 0.95 }),
    glow: new THREE.MeshStandardMaterial({ name: 'WINDOW_GLOW', vertexColors: true, color: '#ffe3b8', emissive: library.emissive.glow.color, emissiveIntensity: 1.6, roughness: 0.6 }),
    fairy: new THREE.MeshStandardMaterial({ name: 'fairy_lights', vertexColors: true, color: '#fff2d0', emissive: '#ffcf7a', emissiveIntensity: 3.2 }),
    fire: new THREE.MeshStandardMaterial({ name: 'fire', vertexColors: true, color: '#ff9a40', emissive: '#ff7020', emissiveIntensity: 1.3, transparent: true, opacity: 0.85, depthWrite: false }),
    dark: plain('firebox', { color: '#14100d', roughness: 1 }),
    ice: new THREE.MeshStandardMaterial({ name: 'icicles', color: '#e8f1ff', roughness: 0.15, transparent: true, opacity: 0.75, envMap: env, envMapIntensity: 1 }),
  };
  return m;
}

/* ---------- textures drawn in code (own work, no files) ---------- */

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Fine woven texture, multiplied by each piece's colour (cushions, blankets, upholstery). Repeats every 10 cm. */
export function weaveTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 128, (c) => {
    const r = rng(5);
    c.fillStyle = '#d9d2c6'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 4) {
      for (let j = 0; j < 128; j += 4) {
        const over = ((i + j) / 4) % 2 === 0;
        const v = 200 + Math.floor(r() * 40) - (over ? 0 : 30);
        c.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
        c.fillRect(i, j, over ? 4 : 3, over ? 3 : 4);
      }
    }
  }, true);
}

/** The hand-painted board: "The Mountain Table", with "Khel Khilona" smaller underneath. */
export function signTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 384, (c) => {
    const r = rng(7);
    const g = c.createLinearGradient(0, 0, 0, 384); g.addColorStop(0, '#2a4636'); g.addColorStop(1, '#1d3327');
    c.fillStyle = g; c.fillRect(0, 0, 1024, 384);
    for (let i = 0; i < 160; i++) { // worn brush strokes and grain
      c.strokeStyle = `rgba(${r() < 0.5 ? '10,20,14' : '120,140,110'},${0.08 + 0.1 * r()})`; c.lineWidth = 1 + 2 * r();
      const y = r() * 384; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(300, y + (r() - 0.5) * 10, 700, y + (r() - 0.5) * 10, 1024, y + (r() - 0.5) * 6); c.stroke();
    }
    c.strokeStyle = '#d9b26a'; c.lineWidth = 5; c.strokeRect(26, 26, 972, 332);
    c.strokeStyle = '#e9dcbc'; c.lineWidth = 2; c.strokeRect(40, 40, 944, 304);
    // small painted pine sprigs in the corners
    for (const [x, y, s] of [[70, 70, 1], [954, 70, -1], [70, 314, 1], [954, 314, -1]] as const) {
      c.strokeStyle = '#6f8f5a'; c.lineWidth = 3;
      for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * (14 + i * 4), y + (y < 192 ? 1 : -1) * (6 + i * 5)); c.stroke(); }
      c.fillStyle = '#b0402f'; c.beginPath(); c.arc(x + s * 8, y + (y < 192 ? 10 : -10), 4, 0, 7); c.fill();
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const paint = (text: string, y: number, size: number, colour: string) => {
      c.font = `italic 700 ${size}px Georgia, 'Times New Roman', serif`;
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillText(text, 514, y + 3);
      c.fillStyle = colour; c.fillText(text, 512, y);
    };
    paint('The Mountain Table', 150, 94, '#f3e7c6');
    paint('Khel Khilona', 272, 62, '#e2b863');
  });
}

/** Inlaid wooden chessboard. */
export function chessTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (c) => {
    const r = rng(3);
    c.fillStyle = '#4a2e1a'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      c.fillStyle = (i + j) % 2 ? '#5e3a20' : '#d6b88a';
      c.fillRect(40 + i * 54, 40 + j * 54, 54, 54);
      for (let k = 0; k < 6; k++) { // grain inside each square
        c.strokeStyle = `rgba(40,20,8,${0.08 + r() * 0.1})`; c.beginPath();
        const y = 40 + j * 54 + r() * 54; c.moveTo(40 + i * 54, y); c.lineTo(94 + i * 54, y + (r() - 0.5) * 4); c.stroke();
      }
    }
    c.strokeStyle = '#d6b88a'; c.lineWidth = 3; c.strokeRect(36, 36, 440, 440);
  });
}

/** Painted Ludo board on wood. */
export function ludoTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (c) => {
    c.fillStyle = '#e8d7b0'; c.fillRect(0, 0, 512, 512);
    const home = (x: number, y: number, col: string) => {
      c.fillStyle = col; c.fillRect(x + 8, y + 8, 186, 186);
      c.fillStyle = '#efe2c2'; c.fillRect(x + 38, y + 38, 126, 126);
      c.fillStyle = col; for (const [a, b] of [[70, 70], [132, 70], [70, 132], [132, 132]]) { c.beginPath(); c.arc(x + a, y + b, 18, 0, 7); c.fill(); }
    };
    home(0, 0, '#9c3a2e'); home(310, 0, '#3f6b45'); home(0, 310, '#2f4f7a'); home(310, 310, '#c08f2a');
    c.strokeStyle = '#6b4a2a'; c.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) for (const k of [0, 1, 2]) {
      c.strokeRect(202 + k * 36, 8 + i * 32, 36, 32); c.strokeRect(202 + k * 36, 312 + i * 32, 36, 32);
      c.strokeRect(8 + i * 32, 202 + k * 36, 32, 36); c.strokeRect(312 + i * 32, 202 + k * 36, 32, 36);
    }
    c.fillStyle = '#6b4a2a'; c.beginPath(); c.moveTo(202, 202); c.lineTo(310, 202); c.lineTo(256, 256); c.fill();
    c.fillStyle = '#9c3a2e'; c.beginPath(); c.moveTo(202, 202); c.lineTo(202, 310); c.lineTo(256, 256); c.fill();
    c.fillStyle = '#c08f2a'; c.beginPath(); c.moveTo(310, 310); c.lineTo(202, 310); c.lineTo(256, 256); c.fill();
    c.fillStyle = '#3f6b45'; c.beginPath(); c.moveTo(310, 310); c.lineTo(310, 202); c.lineTo(256, 256); c.fill();
  });
}

export function ticTacToeTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = '#b48a5a'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#4a2e18'; c.lineWidth = 5; c.lineCap = 'round';
    for (const p of [96, 160]) { c.beginPath(); c.moveTo(p, 28); c.lineTo(p, 228); c.moveTo(28, p); c.lineTo(228, p); c.stroke(); }
  });
}

export type RugStyle = 'lotus' | 'kullu' | 'khaden' | 'dhurrie' | 'lattice';

/**
 * Himalayan-style woven rugs. lotus: Tibetan medallion rug; kullu: runner with Kullu shawl bands; khaden: Tibetan
 * chequer (chakshing); dhurrie: flat-woven stripes with diamonds; lattice: small diamond lattice. Fringes at both ends
 * are drawn on a transparent edge (the material uses alphaTest).
 */
export function rugTexture(style: RugStyle): THREE.CanvasTexture {
  const W = 512, H = 768, F = 34; // F: fringe length in pixels at the top and bottom
  return canvasTexture(W, H, (c) => {
    const r = rng(style.length * 13);
    const pal = {
      lotus: ['#7d2b28', '#23314a', '#e6d6b0', '#c08a3a', '#3f5a48'],
      kullu: ['#e7dcc2', '#8e2f2a', '#c49232', '#2f5a48', '#2b3d63'],
      khaden: ['#2b3a57', '#e2d3b0', '#9b4a2c', '#c7a25a', '#1b2438'],
      dhurrie: ['#c99a46', '#6f7f5a', '#e8dcc0', '#8a3b2b', '#3b3a2c'],
      lattice: ['#304a3a', '#d7c79f', '#8a3b2b', '#b88c3e', '#1f2f26'],
    }[style];
    const [field, border, a, b, d] = pal;
    // fringe
    for (let x = 6; x < W - 6; x += 5) for (const y0 of [0, H - F]) {
      c.strokeStyle = `rgba(230,220,195,${0.8 + 0.2 * r()})`; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, y0 + (y0 === 0 ? F : 0)); c.lineTo(x + (r() - 0.5) * 4, y0 + (y0 === 0 ? 4 * r() : F - 4 * r())); c.stroke();
    }
    const top = F, h = H - 2 * F;
    c.fillStyle = border; c.fillRect(0, top, W, h);
    c.fillStyle = a; c.fillRect(18, top + 18, W - 36, h - 36);
    c.fillStyle = border; c.fillRect(30, top + 30, W - 60, h - 60);
    c.fillStyle = field; c.fillRect(48, top + 48, W - 96, h - 96);
    // key (meander) band in the border
    c.strokeStyle = a; c.lineWidth = 3;
    for (let x = 36; x < W - 40; x += 16) { c.beginPath(); c.moveTo(x, top + 44); c.lineTo(x, top + 34); c.lineTo(x + 10, top + 34); c.lineTo(x + 10, top + 40); c.stroke();
      c.beginPath(); c.moveTo(x, top + h - 44); c.lineTo(x, top + h - 34); c.lineTo(x + 10, top + h - 34); c.lineTo(x + 10, top + h - 40); c.stroke(); }
    const fx = 48, fy = top + 48, fw = W - 96, fh = h - 96;
    if (style === 'lotus') {
      const cx = W / 2, cy = top + h / 2;
      for (let k = 0; k < 8; k++) { // eight lotus petals
        c.save(); c.translate(cx, cy); c.rotate((k * Math.PI) / 4); c.fillStyle = k % 2 ? b : a;
        c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(40, -40, 30, -110, 0, -130); c.bezierCurveTo(-30, -110, -40, -40, 0, 0); c.fill(); c.restore();
      }
      c.fillStyle = border; c.beginPath(); c.arc(cx, cy, 34, 0, 7); c.fill();
      c.fillStyle = a; c.beginPath(); c.arc(cx, cy, 18, 0, 7); c.fill();
      for (const [x, y] of [[fx + 50, fy + 50], [fx + fw - 50, fy + 50], [fx + 50, fy + fh - 50], [fx + fw - 50, fy + fh - 50]]) {
        c.strokeStyle = b; c.lineWidth = 6; c.beginPath(); c.arc(x, y, 24, 0, 7); c.stroke(); c.fillStyle = d; c.beginPath(); c.arc(x, y, 10, 0, 7); c.fill();
      }
    } else if (style === 'kullu') {
      for (let y = fy + 30; y < fy + fh - 40; y += 120) { // Kullu bands: rows of diamonds and steps
        for (const [dy, col] of [[0, border], [18, b], [36, d], [54, a]] as const) {
          c.fillStyle = col as string;
          for (let x = fx + 10; x < fx + fw - 20; x += 28) { c.beginPath(); c.moveTo(x, y + dy + 8); c.lineTo(x + 10, y + dy); c.lineTo(x + 20, y + dy + 8); c.lineTo(x + 10, y + dy + 16); c.fill(); }
        }
      }
    } else if (style === 'khaden') {
      const s = 44;
      for (let i = 0; i * s < fw; i++) for (let j = 0; j * s < fh; j++) { c.fillStyle = (i + j) % 2 ? field : a; c.fillRect(fx + i * s, fy + j * s, s, s);
        if ((i + j) % 2 === 0) { c.fillStyle = b; c.fillRect(fx + i * s + s / 2 - 4, fy + j * s + s / 2 - 4, 8, 8); } }
    } else if (style === 'dhurrie') {
      for (let y = fy; y < fy + fh; y += 46) { c.fillStyle = Math.floor((y - fy) / 46) % 2 ? b : field; c.fillRect(fx, y, fw, 46); }
      for (let y = fy + 23; y < fy + fh; y += 92) for (let x = fx + 30; x < fx + fw; x += 60) {
        c.fillStyle = d; c.beginPath(); c.moveTo(x, y - 16); c.lineTo(x + 16, y); c.lineTo(x, y + 16); c.lineTo(x - 16, y); c.fill();
        c.fillStyle = a; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 7, y); c.lineTo(x, y + 7); c.lineTo(x - 7, y); c.fill();
      }
    } else {
      c.strokeStyle = b; c.lineWidth = 3;
      for (let k = -fh; k < fw + fh; k += 36) { c.beginPath(); c.moveTo(fx + k, fy); c.lineTo(fx + k + fh, fy + fh); c.moveTo(fx + k, fy + fh); c.lineTo(fx + k + fh, fy); c.stroke(); }
    }
    // woven grain: fine horizontal weft lines and slight colour drift (no hard flat colour anywhere)
    for (let y = top; y < top + h; y += 3) { c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,240,220'},${0.04 + r() * 0.05})`; c.fillRect(0, y, W, 1); }
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,240,220'},0.05)`; c.fillRect(r() * W, top + r() * h, 40 + r() * 120, 20 + r() * 60); }
  });
}

/** Card back or face for the two decks. */
export function cardTexture(kind: 'stories-back' | 'stories-face' | 'postcard-back' | 'postcard-face', text = ''): THREE.CanvasTexture {
  return canvasTexture(256, 360, (c) => {
    const postcard = kind.startsWith('postcard');
    c.fillStyle = postcard ? '#e6e0cc' : '#efe5cf'; c.fillRect(0, 0, 256, 360);
    c.strokeStyle = postcard ? '#6f8a78' : '#7a5a34'; c.lineWidth = 6; c.strokeRect(10, 10, 236, 340);
    if (kind === 'stories-back') {
      c.fillStyle = '#7d9474'; // botanical vine border and a mountain at the centre
      for (let y = 30; y < 330; y += 26) { c.beginPath(); c.ellipse(28, y, 6, 12, 0.5, 0, 7); c.ellipse(228, y + 12, 6, 12, -0.5, 0, 7); c.fill(); }
      c.fillStyle = '#4f6b7a'; c.beginPath(); c.moveTo(60, 230); c.lineTo(110, 150); c.lineTo(140, 190); c.lineTo(165, 160); c.lineTo(200, 230); c.fill();
      c.fillStyle = '#f4f1e8'; c.beginPath(); c.moveTo(110, 150); c.lineTo(122, 168); c.lineTo(98, 168); c.fill();
      c.fillStyle = '#5a3a20'; c.textAlign = 'center'; c.font = 'italic 700 26px Georgia, serif';
      c.fillText('Strangers', 128, 80); c.fillText('to Stories', 128, 112);
    } else if (kind === 'postcard-back') {
      c.fillStyle = '#9fb4b0'; c.fillRect(24, 24, 208, 312);
      c.strokeStyle = '#e6e0cc'; c.setLineDash([6, 5]); c.lineWidth = 3; c.strokeRect(150, 40, 66, 80); c.setLineDash([]);
      c.fillStyle = '#c87a5a'; c.fillRect(158, 48, 50, 64);
      c.fillStyle = '#e6e0cc'; c.textAlign = 'center'; c.font = 'italic 700 24px Georgia, serif';
      c.fillText('Postcards', 128, 200); c.fillText('from Somewhere', 128, 232);
    } else {
      c.fillStyle = '#3b2a1e'; c.textAlign = 'center'; c.font = 'italic 22px Georgia, serif';
      const words = text.split(' '); let line = ''; let y = 120;
      for (const w of words) { if (c.measureText(line + w).width > 200) { c.fillText(line, 128, y); y += 30; line = ''; } line += w + ' '; }
      c.fillText(line, 128, y);
      c.fillStyle = postcard ? '#6f8a78' : '#a8382f'; c.beginPath(); c.arc(128, 300, 8, 0, 7); c.fill();
    }
  });
}

/** Small carved wooden plaque with the game's name. */
export function plaqueTexture(text: string): THREE.CanvasTexture {
  return canvasTexture(512, 128, (c) => {
    const r = rng(9);
    c.fillStyle = '#8a5a34'; c.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 50; i++) { c.strokeStyle = `rgba(50,25,10,${0.1 + 0.15 * r()})`; c.beginPath(); const y = r() * 128; c.moveTo(0, y); c.bezierCurveTo(170, y + 6 * (r() - 0.5), 340, y + 6 * (r() - 0.5), 512, y); c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'italic 700 52px Georgia, serif';
    c.fillStyle = 'rgba(255,230,190,0.45)'; c.fillText(text, 257, 67); // carved edge highlight
    c.fillStyle = '#3a2210'; c.fillText(text, 256, 64);
  });
}

/** Soft round glow, used for halos, warm light on the snow and contact shadows (black). */
export function glowTexture(colour = '255,196,120'): THREE.CanvasTexture {
  return canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, `rgba(${colour},1)`); g.addColorStop(0.4, `rgba(${colour},0.45)`); g.addColorStop(1, `rgba(${colour},0)`);
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
}

/** Vertical gradient for the soft shadow where walls meet the floor and ceiling (fake ambient occlusion). */
export function edgeShadowTexture(): THREE.CanvasTexture {
  return canvasTexture(4, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.5, 'rgba(0,0,0,0.15)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 4, 64);
  });
}

/** Soft chimney smoke puff. */
export function smokeTexture(): THREE.CanvasTexture {
  return glowTexture('210,214,224');
}

export function mapTexture(): THREE.Texture {
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/textures/maps/world-vintage.jpg`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Cream wool with Kashmiri-style chain-stitch flowers and paisleys (cushions, runner, throws). Repeats every 30 cm. */
export function embroideryTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (c) => {
    const r = rng(17);
    c.fillStyle = '#e9dfca'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { const v = 205 + Math.floor(r() * 40); c.fillStyle = `rgba(${v},${v - 8},${v - 22},0.35)`; c.fillRect(r() * 256, r() * 256, 2, 1); } // wool texture
    const stitch = (x: number, y: number, col: string) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, 2.4, 1.6, r() * 3, 0, 7); c.fill(); };
    const flower = (x: number, y: number, s: number, col: string, centre: string) => {
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        for (let t = 0.3; t < 1; t += 0.18) stitch(x + Math.cos(a) * s * t, y + Math.sin(a) * s * t, col);
      }
      stitch(x, y, centre); stitch(x + 1.5, y + 1, centre);
    };
    const paisley = (x: number, y: number, s: number, col: string) => {
      for (let t = 0; t < 6.2; t += 0.22) { const rr = s * (0.5 + 0.5 * Math.cos(t / 2)); stitch(x + Math.cos(t) * rr, y + Math.sin(t) * rr * 0.7 - (t > 3.1 ? s * 0.3 : 0), col); }
    };
    for (const [x, y] of [[64, 64], [192, 192]]) { flower(x, y, 22, '#9a3a32', '#c99a3a'); for (let k = 0; k < 4; k++) stitch(x + 26 + k * 5, y - 4 + k * 3, '#4f6b4a'); }
    for (const [x, y] of [[192, 64], [64, 192]]) paisley(x, y, 22, '#3a5070');
    for (let x = 0; x < 256; x += 8) { stitch(x, 128, '#c99a3a'); stitch(128, x, '#c99a3a'); }
  }, true);
}

/** Soft cream sheepskin with an irregular edge (alpha). */
export function sheepskinTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (c) => {
    const r = rng(23);
    c.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * (108 + 12 * Math.sin(a * 5) + 8 * Math.sin(a * 9));
      const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * 0.82, v = 222 + Math.floor(r() * 30);
      c.strokeStyle = `rgb(${v},${v - 6},${v - 18})`; c.lineWidth = 2 + r() * 2;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 10, y + (r() - 0.5) * 10); c.stroke();
    }
  });
}

/** A fir sprig seen from above: twig, rows of needles, a little snow on top (alpha). Used as cards for natural firs. */
export function sprigTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 128, (c) => {
    const r = rng(31);
    c.clearRect(0, 0, 256, 128);
    c.strokeStyle = '#4a3624'; c.lineWidth = 3; c.beginPath(); c.moveTo(4, 64); c.quadraticCurveTo(128, 60, 252, 70); c.stroke();
    for (let i = 0; i < 900; i++) {
      const t = r(), x = 4 + t * 246, y = 64 + 6 * t * t, side = r() < 0.5 ? -1 : 1, len = (1 - t * 0.55) * (34 + r() * 22);
      const a = side * (0.9 + r() * 0.5) + 0.25;
      const g = 52 + Math.floor(r() * 40);
      c.strokeStyle = `rgb(${18 + Math.floor(r() * 14)},${g},${30 + Math.floor(r() * 16)})`; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len * 0.35, y + Math.sin(a) * len); c.stroke();
    }
    for (let i = 0; i < 150; i++) { // snow resting on the upper needles
      const x = 20 + r() * 220, y = 30 + r() * 26;
      c.fillStyle = `rgba(242,246,252,${0.6 + r() * 0.4})`; c.beginPath(); c.ellipse(x, y, 4 + r() * 7, 2 + r() * 3, 0, 0, 7); c.fill();
    }
  });
}

/** The handwritten chalk board outside: "Chai, Games & Good Company". */
export function chalkboardTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 640, (c) => {
    const r = rng(41);
    c.fillStyle = '#2a302c'; c.fillRect(0, 0, 512, 640);
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(220,230,220,${0.02 + r() * 0.04})`; c.fillRect(r() * 512, r() * 640, 30 + r() * 120, 8 + r() * 30); } // old chalk smudges
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const write = (text: string, y: number, size: number, colour: string) => {
      c.font = `${size}px 'Segoe Print', 'Comic Sans MS', 'Bradley Hand', cursive`;
      c.fillStyle = colour; c.globalAlpha = 0.95; c.fillText(text, 256, y); c.globalAlpha = 0.3; c.fillText(text, 257.5, y + 1); c.globalAlpha = 1;
    };
    write('Chai,', 150, 78, '#f4efe2');
    write('Games', 250, 78, '#f2d27a');
    write('& Good', 350, 70, '#f4efe2');
    write('Company', 440, 70, '#f4efe2');
    // a small chalk cup with steam, and a die
    c.strokeStyle = '#f4efe2'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(150, 520); c.lineTo(160, 580); c.lineTo(214, 580); c.lineTo(224, 520); c.closePath(); c.stroke();
    c.beginPath(); c.arc(232, 545, 14, -1.4, 1.4); c.stroke();
    for (const x of [170, 190, 210]) { c.beginPath(); c.moveTo(x, 505); c.bezierCurveTo(x - 10, 490, x + 10, 480, x, 462); c.stroke(); }
    c.strokeStyle = '#e8a87c'; c.strokeRect(300, 520, 56, 56);
    c.fillStyle = '#e8a87c'; for (const [dx, dy] of [[14, 14], [42, 42], [28, 28]]) { c.beginPath(); c.arc(300 + dx, 520 + dy, 5, 0, 7); c.fill(); }
    c.strokeStyle = '#8a6a48'; c.lineWidth = 14; c.strokeRect(7, 7, 498, 626);
  });
}

/** Illustrated postcard fronts for the Postcards from Somewhere deck. */
export function postcardFrontTexture(scene: 'mountains' | 'sea' | 'desert' | 'city'): THREE.CanvasTexture {
  return canvasTexture(256, 180, (c) => {
    const sky = { mountains: ['#9fbfd6', '#e9d6b8'], sea: ['#8fc0d8', '#f0dcc0'], desert: ['#e8b884', '#f6e2b8'], city: ['#7f8fb8', '#e8c8a8'] }[scene];
    const g = c.createLinearGradient(0, 0, 0, 180); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]);
    c.fillStyle = '#f3ead6'; c.fillRect(0, 0, 256, 180);
    c.fillStyle = g; c.fillRect(10, 10, 236, 160);
    if (scene === 'mountains') { c.fillStyle = '#5a7088'; c.beginPath(); c.moveTo(10, 140); c.lineTo(80, 50); c.lineTo(120, 100); c.lineTo(170, 40); c.lineTo(246, 140); c.fill();
      c.fillStyle = '#f5f7fb'; c.beginPath(); c.moveTo(80, 50); c.lineTo(94, 68); c.lineTo(66, 68); c.fill(); c.beginPath(); c.moveTo(170, 40); c.lineTo(186, 62); c.lineTo(154, 62); c.fill();
      c.fillStyle = '#3f5a44'; c.fillRect(10, 140, 236, 30); }
    if (scene === 'sea') { c.fillStyle = '#3f7898'; c.fillRect(10, 110, 236, 60); c.fillStyle = '#f2c46a'; c.beginPath(); c.arc(190, 80, 18, 0, 7); c.fill();
      c.strokeStyle = '#2c4a5a'; c.lineWidth = 2; c.beginPath(); c.moveTo(60, 105); c.lineTo(100, 105); c.lineTo(92, 112); c.lineTo(68, 112); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(80, 105); c.lineTo(80, 78); c.lineTo(96, 100); c.stroke(); }
    if (scene === 'desert') { c.fillStyle = '#d49a5a'; c.beginPath(); c.moveTo(10, 140); c.quadraticCurveTo(90, 100, 160, 135); c.quadraticCurveTo(210, 115, 246, 130); c.lineTo(246, 170); c.lineTo(10, 170); c.fill();
      c.fillStyle = '#7a5a3a'; c.fillRect(110, 70, 30, 50); c.beginPath(); c.arc(125, 70, 15, Math.PI, 0); c.fill(); }
    if (scene === 'city') { c.fillStyle = '#4a4a6a'; for (const [x, h] of [[20, 60], [50, 90], [85, 50], [115, 100], [150, 70], [185, 85], [215, 55]]) c.fillRect(x, 150 - h, 28, h);
      c.fillStyle = '#f2d27a'; for (let i = 0; i < 30; i++) c.fillRect(24 + (i % 7) * 31 + 6, 100 + Math.floor(i / 7) * 10, 4, 4); c.fillStyle = '#3a3a52'; c.fillRect(10, 150, 236, 20); }
    c.fillStyle = '#3b2a1e'; c.font = "italic 16px Georgia, serif"; c.textAlign = 'left';
    c.fillText({ mountains: 'Greetings from the hills', sea: 'Greetings from the coast', desert: 'Greetings from the dunes', city: 'Greetings from the city' }[scene], 16, 30);
    c.strokeStyle = '#a8382f'; c.setLineDash([4, 3]); c.strokeRect(206, 16, 32, 38); c.setLineDash([]);
  });
}
