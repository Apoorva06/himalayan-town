/**
 * Hand-painted signs, papers and the pinjrakari lattice, drawn on canvases at runtime (own work; no image files).
 * Fonts: the shared OFL fonts by path (Tiro Devanagari Hindi for the carved/painted titles, Kalam for handwriting), with
 * system Devanagari fonts as a fallback until they load. All signs share one 2048 px canvas atlas (one draw call).
 */
import * as THREE from 'three';
import { HOF } from '../../config/houseOfFortune';
import { mulberry } from './random';

const BASE = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
const FONTS = [
  { family: 'HOF Tiro', url: `${BASE}assets/fonts/tiro-devanagari-hindi/TiroDevanagariHindi-Regular.ttf` },
  { family: 'HOF Kalam', url: `${BASE}assets/fonts/kalam/Kalam-Regular.ttf` },
  { family: 'HOF Kalam Bold', url: `${BASE}assets/fonts/kalam/Kalam-Bold.ttf` },
];
const SERIF = "'HOF Tiro', 'Nirmala UI', 'Mangal', Georgia, serif";
const HAND = "'HOF Kalam', 'Nirmala UI', 'Segoe Print', cursive";
const HAND_BOLD = "'HOF Kalam Bold', 'HOF Kalam', 'Nirmala UI', 'Segoe Print', cursive";

/** Loads the shared fonts (resolves even if a file is missing: the fallback fonts are then used). */
export async function loadSignFonts(): Promise<boolean[]> {
  const ok = await Promise.all(FONTS.map(async (f) => {
    try { const face = new FontFace(f.family, `url(${f.url})`); await face.load(); document.fonts.add(face); return true; } catch { return false; }
  }));
  await document.fonts.ready;   // shaping (Devanagari conjuncts) uses the loaded faces only once they are ready
  return ok;
}

/** Atlas regions in pixels: x, y, w, h (y down). */
export const REGIONS: Record<string, [number, number, number, number]> = {
  main: [0, 0, 2048, 546],
  mithu: [0, 560, 480, 632],
  card: [496, 560, 480, 628],
  blade: [992, 560, 512, 512],
  kundali: [1520, 560, 512, 512],
  plaqueTarot: [992, 1630, 700, 200],
  plaqueAstro: [992, 1840, 700, 200],
  bookingSign: [1700, 1630, 348, 410],
  cardTag: [520, 1720, 470, 240],
  serving: [992, 1300, 512, 307],
  manuscript: [1520, 1300, 512, 315],
  starchart: [0, 1210, 700, 500],
  fortune: [720, 1210, 256, 384],
  mithuTag: [0, 1720, 512, 240],
};

export function regionUV(name: string, size = 2048): [number, number, number, number] {
  const [x, y, w, h] = REGIONS[name];
  return [x / size, 1 - (y + h) / size, (x + w) / size, 1 - y / size];
}

const P = HOF.palette;

function woodPanel(g: CanvasRenderingContext2D, w: number, h: number, base: string, seed: number, grain = 0.18) {
  const r = mulberry(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < h; i += 2) {
    const a = grain * (0.4 + 0.6 * Math.sin(i * 0.05 + r() * 2) * r());
    g.fillStyle = `rgba(20,10,4,${Math.abs(a) * 0.5})`;
    g.fillRect(0, i + Math.sin(i * 0.3) * 1.5, w, 1 + r() * 1.5);
  }
  for (let k = 0; k < 4; k++) {   // a few knots
    const x = r() * w, y = r() * h, rr = 6 + r() * 10;
    g.strokeStyle = 'rgba(25,12,5,0.25)';
    for (let j = 1; j < 4; j++) { g.beginPath(); g.ellipse(x, y, rr * j, rr * j * 0.45, 0, 0, Math.PI * 2); g.stroke(); }
  }
  const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
}

function brassBorder(g: CanvasRenderingContext2D, w: number, h: number, inset: number, line = 4) {
  g.strokeStyle = P.brass; g.lineWidth = line;
  g.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  g.lineWidth = Math.max(1, line / 3);
  g.strokeRect(inset + line * 2.5, inset + line * 2.5, w - (inset + line * 2.5) * 2, h - (inset + line * 2.5) * 2);
}

function crescent(g: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string) {
  // the moon disc minus an offset disc, as a clipped even-odd fill (no transparent hole: the KTX2 bake has no alpha)
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.clip();
  g.fillStyle = colour;
  g.beginPath(); g.rect(x - r, y - r, 2 * r, 2 * r); g.arc(x + r * 0.42, y - r * 0.2, r * 0.88, 0, Math.PI * 2, true); g.fill('evenodd');
  g.restore();
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, points = 4) {
  g.fillStyle = colour; g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2, rr = i % 2 ? r * 0.32 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}

/** A painted rose-ringed parakeet in profile (simple, hand-painted folk style). */
function parrot(g: CanvasRenderingContext2D, x: number, y: number, s: number, flip = false) {
  g.save(); g.translate(x, y); g.scale(flip ? -s : s, s);
  g.fillStyle = '#5f8f3e';
  g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(-30, 50, -20, 90); g.lineTo(-70, 150); g.lineTo(-55, 152); g.lineTo(-8, 100);
  g.quadraticCurveTo(25, 70, 18, 20); g.quadraticCurveTo(10, -10, -10, 0); g.fill();   // body and tail
  g.fillStyle = '#4c7a32';
  g.beginPath(); g.moveTo(-14, 25); g.quadraticCurveTo(-35, 60, -20, 95); g.quadraticCurveTo(0, 60, -14, 25); g.fill();   // wing
  g.fillStyle = '#6ea446';
  g.beginPath(); g.arc(8, -2, 17, 0, Math.PI * 2); g.fill();   // head
  g.fillStyle = '#b3261e';
  g.beginPath(); g.moveTo(22, -8); g.quadraticCurveTo(36, -4, 30, 12); g.quadraticCurveTo(26, 4, 21, 4); g.fill();   // red beak
  g.strokeStyle = '#1b1b1b'; g.lineWidth = 2.5; g.beginPath(); g.arc(6, 4, 15, 0.2, 1.9); g.stroke();   // neck ring
  g.strokeStyle = '#d98aa0'; g.lineWidth = 1.5; g.beginPath(); g.arc(6, 4, 17.5, -0.3, 1.2); g.stroke();
  g.fillStyle = '#111'; g.beginPath(); g.arc(13, -6, 2.6, 0, Math.PI * 2); g.fill();
  g.restore();
}

function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, colour: string, align: CanvasTextAlign = 'center', shadow = true, baseline: CanvasTextBaseline = 'middle') {
  g.font = font; g.textAlign = align; g.textBaseline = baseline;
  if (shadow) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillText(s, x + 2, y + 2); }
  g.fillStyle = colour; g.fillText(s, x, y);
}

/** Draws every sign into one canvas; call again after the fonts load (the texture is updated in place). */
export function drawSignAtlas(canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, canvas.width, canvas.height);
  const S = HOF.signs;
  const within = (name: string, fn: (w: number, h: number) => void) => {
    const [x, y, w, h] = REGIONS[name];
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(w, h); g.restore();
  };
  within('main', (w, h) => {
    woodPanel(g, w, h, P.walnut, 11);
    brassBorder(g, w, h, 18, 6);
    crescent(g, 150, h / 2 - 10, 72, P.brass);
    for (const [sx, sy, r] of [[250, 110, 16], [230, 400, 11], [300, 300, 9], [110, 420, 8], [1800, 120, 12], [1700, 430, 9]]) star(g, sx, sy, r, '#e6d7bd');
    parrot(g, 1830, 220, 1.55, true);
    text(g, S.main.en, w / 2, 150, `600 150px ${SERIF}`, P.parchment);
    text(g, `${S.main.translit}  ·  ${S.main.hi}`, w / 2, 300, `400 92px ${SERIF}`, P.brass);
    g.strokeStyle = P.brass; g.lineWidth = 2;
    g.beginPath(); g.moveTo(560, 372); g.lineTo(1488, 372); g.stroke();
    text(g, S.main.line, w / 2, 448, `400 74px ${SERIF}`, P.parchment);
  });
  within('mithu', (w, h) => {
    g.fillStyle = P.parchment; g.fillRect(0, 0, w, h);
    const r = mulberry(5);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(120,90,50,${r() * 0.06})`; g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6); }
    g.strokeStyle = P.forest; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
    parrot(g, w / 2 + 40, 150, 0.95);
    text(g, 'Meet Mithu', w / 2, 300, `700 56px ${HAND_BOLD}`, P.burgundy, 'center', false);
    text(g, 'The Little Oracle', w / 2, 352, `400 38px ${HAND}`, P.forest, 'center', false);
    // Devanagari in Tiro (full conjunct shaping: मिट्ठू), not the handwriting face
    text(g, S.mithu.hi, w / 2, 400, `400 36px ${SERIF}`, P.walnut, 'center', false);
    g.font = `400 27px ${HAND}`;
    wrap(g, S.mithu.line, w / 2, 452, w - 80, 34, P.walnut);
    text(g, S.mithu.foot, w / 2, h - 64, `700 25px ${HAND_BOLD}`, P.burgundy, 'center', false);
  });
  within('card', (w, h) => {
    woodPanel(g, w, h, P.indigo, 21, 0.1);
    brassBorder(g, w, h, 14, 5);
    crescent(g, w / 2, 110, 42, P.brass);
    for (const [sx, sy] of [[120, 90], [360, 80], [90, 170], [390, 175]]) star(g, sx, sy, 9, P.parchment);
    text(g, 'Your Card', w / 2, 220, `400 58px ${SERIF}`, P.parchment);
    text(g, 'for the Evening', w / 2, 284, `400 46px ${SERIF}`, P.parchment);
    text(g, S.card.hi, w / 2, 350, `400 36px ${SERIF}`, P.brass);
    g.font = `400 29px ${SERIF}`;
    wrap(g, S.card.line, w / 2, 430, w - 90, 40, P.parchment);
  });
  within('blade', (w, h) => {
    woodPanel(g, w, h, P.burgundy, 31, 0.12);
    brassBorder(g, w, h, 14, 5);
    crescent(g, 150, 150, 58, P.brass);
    star(g, 230, 95, 12, P.parchment); star(g, 95, 250, 8, P.parchment);
    parrot(g, 340, 200, 0.95);
    text(g, S.main.hi, w / 2, 350, `400 62px ${SERIF}`, P.parchment);
    text(g, 'House of Fortune', w / 2, 430, `400 44px ${SERIF}`, P.brass);
  });
  for (const [name, room] of [['plaqueTarot', 'tarot_room'], ['plaqueAstro', 'astrology_room']] as const) {
    within(name, (w, h) => {
      woodPanel(g, w, h, P.walnut, name.length * 7, 0.15);
      brassBorder(g, w, h, 10, 4);
      // two rows (English above Devanagari) with comfortable margins inside the brass border
      // each row in its own band inside the border (14 px), sized by its real ink so neither row is ever cut
      const top = 18, mid = h * 0.47, bottom = h - 16;
      fitText(g, S.rooms[room].en, w / 2, (top + mid) / 2, 58, SERIF, P.parchment, w - 70, mid - top);
      fitText(g, S.rooms[room].hi, w / 2, (mid + bottom) / 2, 54, SERIF, P.brass, w - 70, bottom - mid);
    });
  }
  within('serving', (w, h) => {
    g.fillStyle = '#2b2f2e'; g.fillRect(0, 0, w, h);
    const r = mulberry(9);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.04})`; g.fillRect(r() * w, r() * h, 4 + r() * 20, 1 + r() * 2); }
    g.strokeStyle = '#6b4a2e'; g.lineWidth = 16; g.strokeRect(0, 0, w, h);
    text(g, S.booking.en, w / 2 - 70, 90, `400 48px ${HAND}`, '#e9e4d8', 'center', false);
    text(g, `· ${S.booking.hi}`, w / 2 + 120, 92, `400 44px ${SERIF}`, '#e9e4d8', 'center', false);
    text(g, '— 7 —', w / 2, 200, `700 92px ${HAND_BOLD}`, '#f1ead0', 'center', false);
  });
  within('kundali', (w, h) => {
    g.fillStyle = P.parchment; g.fillRect(0, 0, w, h);
    const r = mulberry(13);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(110,80,40,${r() * 0.07})`; g.fillRect(r() * w, r() * h, 2 + r() * 5, 2 + r() * 5); }
    // the North Indian chart: a square, its diagonals and the inner diamond
    const m = 50, s = w - 2 * m;
    g.strokeStyle = '#7a2e2a'; g.lineWidth = 4;
    g.strokeRect(m, m, s, s);
    g.beginPath(); g.moveTo(m, m); g.lineTo(m + s, m + s); g.moveTo(m + s, m); g.lineTo(m, m + s);
    g.moveTo(m + s / 2, m); g.lineTo(m + s, m + s / 2); g.lineTo(m + s / 2, m + s); g.lineTo(m, m + s / 2); g.closePath(); g.stroke();
    const nums = ['१', '२', '३', '४', '५', '६', '७', '८', '९', '१०', '११', '१२'];
    const spots: [number, number][] = [[0.5, 0.3], [0.25, 0.12], [0.12, 0.25], [0.3, 0.5], [0.12, 0.75], [0.25, 0.88], [0.5, 0.7], [0.75, 0.88], [0.88, 0.75], [0.7, 0.5], [0.88, 0.25], [0.75, 0.12]];
    spots.forEach(([u, v], i) => text(g, nums[i], m + u * s, m + v * s, `400 26px ${SERIF}`, '#3a2a1a', 'center', false));
    const planets = ['सू', 'चं', 'मं', 'बु', 'गु', 'शु', 'श'];
    planets.forEach((p, i) => text(g, p, m + spots[(i * 5) % 12][0] * s + 22, m + spots[(i * 5) % 12][1] * s + 26, `400 22px ${SERIF}`, '#28374b', 'center', false));
  });
  within('manuscript', (w, h) => {
    g.fillStyle = '#e2cfa8'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#7a2e2a'; g.lineWidth = 3; g.strokeRect(16, 16, w - 32, h - 32);
    const lines = ['॥ श्री गणेशाय नमः ॥', 'नक्षत्र  ·  तिथि  ·  योग  ·  करण', 'अश्विनी भरणी कृत्तिका रोहिणी', 'मृगशिरा आर्द्रा पुनर्वसु पुष्य'];
    lines.forEach((l, i) => text(g, l, w / 2, 62 + i * 62, `400 ${i ? 30 : 36}px ${SERIF}`, i ? '#2b2118' : '#7a2e2a', 'center', false));
  });
  within('starchart', (w, h) => {
    g.fillStyle = '#1f2a3a'; g.fillRect(0, 0, w, h);
    const r = mulberry(77);
    g.strokeStyle = 'rgba(198,165,99,0.6)'; g.lineWidth = 2;
    for (const rr of [90, 160, 225]) { g.beginPath(); g.arc(w / 2, h / 2, rr, 0, Math.PI * 2); g.stroke(); }
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 90, h / 2 + Math.sin(a) * 90); g.lineTo(w / 2 + Math.cos(a) * 225, h / 2 + Math.sin(a) * 225); g.stroke(); }
    for (let i = 0; i < 160; i++) star(g, r() * w, r() * h, 1.5 + r() * 4, `rgba(230,215,189,${0.5 + r() * 0.5})`);
    crescent(g, w / 2, h / 2, 40, P.brass);
    brassBorder(g, w, h, 8, 5);
  });
  within('mithuTag', (w, h) => {
    woodPanel(g, w, h, P.forest, 41, 0.1);
    brassBorder(g, w, h, 8, 4);
    parrot(g, 62, 110, 0.6);
    fitText(g, S.mithuTag.en, 290, 90, 44, SERIF, P.parchment, w - 140);
    fitText(g, S.mithuTag.hi, 290, 170, 40, SERIF, P.brass, w - 140);
  });
  within('cardTag', (w, h) => {
    woodPanel(g, w, h, P.indigo, 43, 0.1);
    brassBorder(g, w, h, 8, 4);
    crescent(g, 52, 70, 26, P.brass); star(g, 62, 150, 10, P.parchment);
    fitText(g, S.freeCard.en, w / 2 + 30, 92, 42, SERIF, P.parchment, w - 120);
    fitText(g, S.freeCard.hi, w / 2 + 30, 170, 40, SERIF, P.brass, w - 120);
  });
  within('bookingSign', (w, h) => {
    woodPanel(g, w, h, P.walnut, 47, 0.12);
    brassBorder(g, w, h, 10, 4);
    const words = S.bookingArea.en.split(' and ');
    fitText(g, `${words[0]} and`, w / 2, 90, 46, SERIF, P.parchment, w - 50);
    fitText(g, words[1], w / 2, 150, 46, SERIF, P.parchment, w - 50);
    g.strokeStyle = P.brass; g.lineWidth = 2; g.beginPath(); g.moveTo(60, 200); g.lineTo(w - 60, 200); g.stroke();
    const hi = S.bookingArea.hi.split(' और ');
    fitText(g, `${hi[0]} और`, w / 2, 255, 44, SERIF, P.brass, w - 50);
    fitText(g, hi[1], w / 2, 320, 44, SERIF, P.brass, w - 50);
  });
  within('fortune', (w, h) => {
    g.fillStyle = '#e8d9bb'; g.fillRect(0, 0, w, h);
    g.strokeStyle = P.burgundy; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    g.beginPath(); g.moveTo(10, 10); g.lineTo(w / 2, h * 0.42); g.lineTo(w - 10, 10); g.stroke();
    g.fillStyle = P.burgundy; g.beginPath(); g.arc(w / 2, h * 0.42, 26, 0, Math.PI * 2); g.fill();
    star(g, w / 2, h * 0.42, 16, P.brass);
    parrot(g, w / 2 + 18, h * 0.74, 0.55);
  });
}

/**
 * One centred line that always fits its box (never cut): its real ink extent is measured (actualBoundingBoxAscent and
 * Descent, which for Devanagari include the matras above the shirorekha and the descenders below), the size is reduced
 * until the line fits maxW by maxH with `pad` pixels to spare, and it is centred on y by its ink, not its font box.
 * maxH defaults to 1.25 x size (the old behaviour for wide boxes). Stabilisation, 7 Dec 2026: "ज्योतिष परामर्श" was cut
 * at the bottom of the hanging astrology board.
 */
function fitText(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, font: string, colour: string, maxW: number, maxH = size * 1.25, pad = 4) {
  let sz = size, m: TextMetrics;
  for (;;) {
    g.font = `400 ${sz}px ${font}`;
    m = g.measureText(s);
    const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    if ((h <= maxH - 2 * pad && m.width <= maxW) || sz <= 12) break;
    // shrink towards the height that fits; width is handled below by a gentle horizontal squeeze (at most 12 %)
    if (h > maxH - 2 * pad) sz = Math.max(12, Math.floor(sz * Math.min(0.97, (maxH - 2 * pad) / h)));
    else if (m.width > maxW / 0.88) sz = Math.max(12, Math.floor(sz * 0.97));
    else break;
  }
  const k = Math.min(1, maxW / m.width);
  // centre the ink on y: with textBaseline 'middle', the ink's middle sits (descent - ascent) / 2 below y
  const dy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  g.save(); g.translate(x, 0); g.scale(k, 1);
  text(g, s, 0, y + dy, `400 ${sz}px ${font}`, colour, 'center', true, 'alphabetic');
  g.restore();
}

function wrap(g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, lh: number, colour: string) {
  const words = s.split(' ');
  let line = '', yy = y;
  g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const word of words) {
    const t = line ? `${line} ${word}` : word;
    if (g.measureText(t).width > maxW && line) { g.fillText(line, x, yy); line = word; yy += lh; } else line = t;
  }
  if (line) g.fillText(line, x, yy);
}

/** Kashmiri pinjrakari: interlocking eight-point stars in a square grid, walnut on transparent (alpha-tested). */
export function latticeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = '#5a3d29'; g.lineCap = 'square';
  const cell = 128;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const cx = i * cell, cy = j * cell;
    g.lineWidth = 11;
    // eight-point star: two overlapping squares
    for (const rot of [0, Math.PI / 4]) {
      g.beginPath();
      for (let k = 0; k < 4; k++) { const a = rot + (k * Math.PI) / 2 + Math.PI / 4; g.lineTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44); }
      g.closePath(); g.stroke();
    }
    // links to the neighbours
    g.lineWidth = 9;
    g.beginPath(); g.moveTo(cx + 44, cy); g.lineTo(cx + cell - 44, cy); g.moveTo(cx, cy + 44); g.lineTo(cx, cy + cell - 44); g.stroke();
    g.lineWidth = 7;
    g.beginPath(); g.arc(cx + cell / 2, cy + cell / 2, 18, 0, Math.PI * 2); g.stroke();
  }
  g.lineWidth = 10; g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Thread fringe: ivory wool threads with knotted heads, on transparent (alpha-tested); u tiles every 5 cm. */
export function fringeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d')!;
  const r = mulberry(3);
  for (let i = 0; i < 8; i++) {
    const x = 4 + i * 8 + (r() - 0.5) * 1.5, len = 50 + r() * 12;
    g.strokeStyle = `rgb(${226 - r() * 25},${214 - r() * 25},${190 - r() * 25})`; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + (r() - 0.5) * 4, len / 2, x + (r() - 0.5) * 5, len); g.stroke();
    g.fillStyle = '#d9ccb0'; g.fillRect(x - 2, 0, 4, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Lamp light seen through a lattice window: a soft pool, brightest low in the middle (where the lamp is) and falling off
 * to a dim warm edge, so the lit lattice reads as a room beyond, not as a glowing panel.
 */
export function windowLightTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(58,40,28)'; g.fillRect(0, 0, 128, 128);
  const grad = g.createRadialGradient(64, 78, 4, 64, 72, 82);
  grad.addColorStop(0, 'rgba(255,226,188,1)'); grad.addColorStop(0.45, 'rgba(214,160,108,0.75)'); grad.addColorStop(1, 'rgba(90,60,40,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft radial glow (light pools and halos), additive. */
export function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // warm white (about 2900 K), soft falloff
  grad.addColorStop(0, 'rgba(255,238,214,1)'); grad.addColorStop(0.3, 'rgba(255,226,192,0.42)'); grad.addColorStop(0.65, 'rgba(255,218,180,0.1)'); grad.addColorStop(1, 'rgba(255,214,176,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
