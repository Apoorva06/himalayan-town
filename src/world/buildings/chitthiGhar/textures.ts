import * as THREE from 'three';

/**
 * Textures for The Letter House — Chitthi Ghar, drawn in code (own work). Text uses real fonts, so the Devanagari is
 * spelled exactly: Kalam (handwritten, OFL) and Tiro Devanagari Hindi (OFL), self-hosted in public/assets/fonts.
 * Call loadFonts() before drawing any texture with text.
 */
const FONT_URL = (p: string) => `${import.meta.env.BASE_URL}assets/fonts/${p}`;
/** The approved texts (2 Dec 2026). Tests check these spellings; the textures draw exactly these strings. */
export const TEXT = {
  mainTitle: 'The Letter House',
  mainName: 'Chitthi Ghar',
  mainLine: 'Letters, Poetry & Personalised Keepsakes',
  hindiName: 'चिट्ठी घर',
  taglineHindi: ['कुछ बातें कही नहीं जातीं,', 'लिखी जाती हैं।'],
  taglineEnglish: ['Some things are not spoken.', 'They are written.'],
  invitation: ['Letters for the', 'ones you love', 'अपनों के लिए चिट्ठी', 'A letter', 'A poem', 'A postcard', 'Written for you, for your', 'near and dear ones.'],
};
export const HAND = "'Kalam', 'Nirmala UI', 'Mangal', cursive";
export const SERIF = "'Tiro Devanagari Hindi', 'Nirmala UI', 'Mangal', Georgia, serif";

let fontsReady: Promise<void> | null = null;
export function loadFonts(): Promise<void> {
  if (fontsReady) return fontsReady;
  const faces = [
    new FontFace('Kalam', `url(${FONT_URL('kalam/Kalam-Regular.ttf')})`, { weight: '400' }),
    new FontFace('Kalam', `url(${FONT_URL('kalam/Kalam-Bold.ttf')})`, { weight: '700' }),
    new FontFace('Tiro Devanagari Hindi', `url(${FONT_URL('tiro-devanagari-hindi/TiroDevanagariHindi-Regular.ttf')})`, { weight: '400' }),
  ];
  fontsReady = Promise.all(faces.map((f) => f.load().then((ff) => { document.fonts.add(ff); }).catch(() => undefined))).then(() => undefined);
  return fontsReady;
}

/* ---------- helpers ---------- */

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Aged wood: base colour, long grain strokes, knots, worn patches. */
function wood(c: CanvasRenderingContext2D, w: number, h: number, base: [string, string], seed: number, grain = 'rgba(30,15,5,', light = 'rgba(255,235,200,') {
  const r = rng(seed);
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, base[0]); g.addColorStop(1, base[1]);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < h / 2.2; i++) {
    c.strokeStyle = `${r() < 0.75 ? grain : light}${0.05 + 0.12 * r()})`; c.lineWidth = 0.8 + 2.2 * r();
    const y = r() * h; c.beginPath(); c.moveTo(-10, y);
    c.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 14, w * 0.7, y + (r() - 0.5) * 14, w + 10, y + (r() - 0.5) * 8); c.stroke();
  }
  for (let i = 0; i < 3; i++) { // knots
    const x = r() * w, y = r() * h, rx = 6 + r() * 14;
    for (let k = 4; k > 0; k--) { c.strokeStyle = `${grain}${0.12 + 0.04 * k})`; c.lineWidth = 1.5; c.beginPath(); c.ellipse(x, y, rx * k / 3, rx * k / 7, 0, 0, 7); c.stroke(); }
  }
  for (let i = 0; i < 10; i++) { // worn, lighter patches
    c.fillStyle = `${light}${0.03 + 0.04 * r()})`; c.beginPath(); c.ellipse(r() * w, r() * h, 30 + r() * 90, 10 + r() * 30, r(), 0, 7); c.fill();
  }
}

/** A small painted flower (five petals) with leaves. */
function flower(c: CanvasRenderingContext2D, x: number, y: number, s: number, petal: string, centre = '#e9c46a', leaf = '#5f7f4a') {
  c.fillStyle = leaf;
  for (const a of [0.6, 2.4]) { c.beginPath(); c.ellipse(x + Math.cos(a) * s * 1.3, y + Math.sin(a) * s * 1.3, s * 0.9, s * 0.35, a, 0, 7); c.fill(); }
  c.fillStyle = petal;
  for (let k = 0; k < 5; k++) { const a = (k * 2 * Math.PI) / 5; c.beginPath(); c.ellipse(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.6, s * 0.55, s * 0.38, a, 0, 7); c.fill(); }
  c.fillStyle = centre; c.beginPath(); c.arc(x, y, s * 0.28, 0, 7); c.fill();
}

/** A vine with flowers along a path, for borders. */
function vine(c: CanvasRenderingContext2D, pts: [number, number][], seed: number, petals = ['#c0392b', '#d98b9b', '#f1e3c2']) {
  const r = rng(seed);
  c.strokeStyle = '#4f6b3e'; c.lineWidth = 3; c.beginPath(); c.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]);
  c.stroke();
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (r() < 0.55) flower(c, x + (r() - 0.5) * 10, y + (r() - 0.5) * 10, 7 + r() * 5, petals[Math.floor(r() * petals.length)]);
    else { c.fillStyle = '#5f7f4a'; c.beginPath(); c.ellipse(x, y, 9, 4, r() * 6, 0, 7); c.fill(); }
  }
}

/** Envelope with a red wax seal (small icon for signs). */
function envelopeIcon(c: CanvasRenderingContext2D, x: number, y: number, w: number, stroke: string, fill = 'rgba(0,0,0,0)') {
  const h = w * 0.66;
  c.fillStyle = fill; c.fillRect(x - w / 2, y - h / 2, w, h);
  c.strokeStyle = stroke; c.lineWidth = Math.max(2, w / 22);
  c.strokeRect(x - w / 2, y - h / 2, w, h);
  c.beginPath(); c.moveTo(x - w / 2, y - h / 2); c.lineTo(x, y + h * 0.08); c.lineTo(x + w / 2, y - h / 2); c.stroke();
  c.fillStyle = '#9b1c1c'; c.beginPath();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, rr = w * (k % 2 ? 0.1 : 0.12); c.lineTo(x + Math.cos(a) * rr, y + h * 0.08 + Math.sin(a) * rr); }
  c.fill();
  c.fillStyle = '#c94a3a'; c.beginPath(); c.arc(x, y + h * 0.08, w * 0.06, 0, 7); c.fill();
}

/** Text with a soft painted shadow; optional slight wobble (hand-painted). */
function paint(c: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, colour: string, shadow = 'rgba(0,0,0,0.35)', maxW?: number) {
  c.font = font;
  c.fillStyle = shadow; c.fillText(text, x + 2, y + 3, maxW);
  c.fillStyle = colour; c.fillText(text, x, y, maxW);
}

/* ---------- signs (see docs/chitti_ghar/FLOOR_PLAN.md "signs", approved 2 Dec 2026) ---------- */

/**
 * Outline of the carved main sign, in [-1, 1] on both axes: a gently arched top, scrolled ends and a soft lower edge.
 * Shared by the texture (cut-out) and the carved board behind it (build.ts), so the two always match.
 */
export function signOutline(): [number, number][] {
  const pts: [number, number][] = [];
  const top = (u: number) => 0.72 + 0.2 * (1 - u * u), bottom = (u: number) => -0.74 - 0.06 * (1 - u * u);
  for (let i = 0; i <= 24; i++) { const u = -0.86 + (1.72 * i) / 24; pts.push([u, top(u)]); }
  // right end: a carved scroll, out, in, out again
  for (const [u, v] of [[0.93, 0.66], [0.99, 0.5], [0.97, 0.33], [0.9, 0.2], [0.89, 0.05], [0.94, -0.08], [1.0, -0.26], [0.99, -0.46], [0.93, -0.66]] as const) pts.push([u, v]);
  for (let i = 0; i <= 24; i++) { const u = 0.86 - (1.72 * i) / 24; pts.push([u, bottom(u)]); }
  for (const [u, v] of [[-0.93, -0.66], [-0.99, -0.46], [-1.0, -0.26], [-0.94, -0.08], [-0.89, 0.05], [-0.9, 0.2], [-0.97, 0.33], [-0.99, 0.5], [-0.93, 0.66]] as const) pts.push([u, v]);
  return pts;
}

/**
 * 1. Main sign: a hand-carved board in the agreed hierarchy. "The Letter House" first and largest (for international
 * visitors), then "Chitthi Ghar", a sealed envelope, and the line "Letters, Poetry & Personalised Keepsakes".
 * Letters look cut into the wood and painted ivory; carved vines run along the scrolled ends.
 */
export function mainSignTexture(): THREE.CanvasTexture {
  const W = 1536, H = 640;
  return canvasTexture(W, H, (c) => {
    const P = (u: number, v: number): [number, number] => [W / 2 + (u * W) / 2 * 0.985, H / 2 - (v * H) / 2 * 0.985];
    const outline = signOutline();
    c.beginPath(); outline.forEach(([u, v], i) => (i ? c.lineTo(...P(u, v)) : c.moveTo(...P(u, v)))); c.closePath();
    c.save(); c.clip();
    wood(c, W, H, ['#4a301d', '#33200f'], 12, 'rgba(20,10,4,', 'rgba(255,225,180,');
    // weathering: darker edges, a few soft cracks along the grain
    const rim = c.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, W * 0.55);
    rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(10,5,0,0.5)');
    c.fillStyle = rim; c.fillRect(0, 0, W, H);
    const r = rng(13);
    for (let i = 0; i < 9; i++) { c.strokeStyle = 'rgba(15,8,3,0.5)'; c.lineWidth = 1.5; const y = 60 + r() * (H - 120), x = r() * W; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 40 + r() * 120, y + (r() - 0.5) * 6); c.stroke(); }
    // a carved border line following the outline, inset
    c.restore();
    c.save();
    c.beginPath(); outline.forEach(([u, v], i) => (i ? c.lineTo(...P(u * 0.94, v * 0.86)) : c.moveTo(...P(u * 0.94, v * 0.86)))); c.closePath();
    c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 7; c.stroke();
    c.strokeStyle = 'rgba(232,196,130,0.55)'; c.lineWidth = 3; c.stroke();
    c.restore();
    // carved vines and flowers along the scrolled ends
    vine(c, [[150, 470], [120, 400], [140, 330], [115, 260], [140, 190], [175, 150]], 3, ['#c0503a', '#e3a0a8', '#efe2c4']);
    vine(c, [[1386, 470], [1416, 400], [1396, 330], [1421, 260], [1396, 190], [1361, 150]], 4, ['#c0503a', '#e3a0a8', '#efe2c4']);
    // carved lettering: a dark cut, a light lower lip, then ivory paint inside
    const carve = (text: string, y: number, font: string, colour: string) => {
      c.font = font; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillText(text, W / 2 - 2, y - 3);
      c.fillStyle = 'rgba(255,220,170,0.35)'; c.fillText(text, W / 2 + 2, y + 3);
      c.fillStyle = colour; c.fillText(text, W / 2, y);
    };
    carve(TEXT.mainTitle, 250, `italic 700 150px Georgia, 'Times New Roman', serif`, '#f2e4c2');
    carve(TEXT.mainName, 365, `400 92px ${HAND}`, '#e6c98a');
    envelopeIcon(c, W / 2, 430, 70, '#f2e4c2', 'rgba(242,228,194,0.12)');
    carve(TEXT.mainLine, 535, `italic 400 50px Georgia, 'Times New Roman', serif`, '#ead9b0');
    for (const x of [W / 2 - 150, W / 2 + 150]) { c.strokeStyle = 'rgba(232,196,130,0.7)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - 90, 430); c.lineTo(x + 90, 430); c.stroke(); }
  });
}

/** 2. The signature board: honey-coloured, hand-lettered Hindi and English, floral border, mountains and deodars. Transparent ragged edge. */
export function taglineTexture(): THREE.CanvasTexture {
  const W = 1024, H = 1280;
  return canvasTexture(W, H, (c) => {
    const r = rng(21);
    // irregular board outline
    c.beginPath();
    const pts: [number, number][] = [];
    for (let i = 0; i <= 40; i++) pts.push([20 + (i / 40) * (W - 40), 18 + r() * 10]);
    for (let i = 0; i <= 50; i++) pts.push([W - 18 - r() * 10, 20 + (i / 50) * (H - 40)]);
    for (let i = 40; i >= 0; i--) pts.push([20 + (i / 40) * (W - 40), H - 18 - r() * 10]);
    for (let i = 50; i >= 0; i--) pts.push([18 + r() * 10, 20 + (i / 50) * (H - 40)]);
    c.moveTo(...pts[0]); for (const p of pts) c.lineTo(...p); c.closePath();
    c.save(); c.clip();
    wood(c, W, H, ['#e8cf9c', '#d6b57a'], 22, 'rgba(110,70,30,', 'rgba(255,248,225,');
    // darker, worn rim
    const rim = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.75);
    rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(80,45,15,0.45)');
    c.fillStyle = rim; c.fillRect(0, 0, W, H);
    // floral border
    const n = 16, top: [number, number][] = [], bottom: [number, number][] = [], left: [number, number][] = [], right: [number, number][] = [];
    for (let i = 0; i <= n; i++) { top.push([70 + (i / n) * (W - 140), 70 + Math.sin(i) * 6]); bottom.push([70 + (i / n) * (W - 140), H - 70 + Math.sin(i) * 6]); }
    for (let i = 0; i <= n + 4; i++) { left.push([70 + Math.sin(i) * 6, 70 + (i / (n + 4)) * (H - 140)]); right.push([W - 70 + Math.sin(i) * 6, 70 + (i / (n + 4)) * (H - 140)]); }
    for (const [k, v] of [top, bottom, left, right].entries()) vine(c, v, 30 + k);
    c.textAlign = 'center';
    paint(c, TEXT.taglineHindi[0], W / 2, 300, `700 92px ${HAND}`, '#3a2312', 'rgba(255,240,210,0.6)', W - 200);
    paint(c, TEXT.taglineHindi[1], W / 2, 430, `700 104px ${HAND}`, '#3a2312', 'rgba(255,240,210,0.6)', W - 200);
    // divider with a flower
    c.strokeStyle = '#6b4424'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(220, 520); c.bezierCurveTo(380, 505, 440, 535, 490, 520); c.moveTo(534, 520); c.bezierCurveTo(584, 505, 644, 535, 804, 520); c.stroke();
    flower(c, W / 2, 520, 16, '#b8322a');
    paint(c, TEXT.taglineEnglish[0], W / 2, 640, `400 70px ${HAND}`, '#3a2312', 'rgba(255,240,210,0.6)', W - 200);
    paint(c, TEXT.taglineEnglish[1], W / 2, 735, `400 70px ${HAND}`, '#3a2312', 'rgba(255,240,210,0.6)', W - 200);
    // mountains and deodars, softly painted
    const base = 1080;
    c.fillStyle = 'rgba(96,118,140,0.85)'; c.beginPath(); c.moveTo(150, base);
    for (const [x, y] of [[260, 930], [330, 990], [430, 860], [520, 960], [600, 900], [700, 980], [790, 920], [880, base]]) c.lineTo(x, y);
    c.closePath(); c.fill();
    c.fillStyle = 'rgba(250,250,255,0.95)';
    for (const [x, y, s] of [[430, 860, 46], [260, 930, 30], [600, 900, 34], [790, 920, 28]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + s, y + s * 0.8); c.lineTo(x + s * 0.3, y + s * 0.6); c.lineTo(x, y + s); c.lineTo(x - s * 0.4, y + s * 0.6); c.lineTo(x - s, y + s * 0.8); c.closePath(); c.fill(); }
    const deodar = (x: number, h: number) => {
      c.fillStyle = '#2f4a35';
      for (let k = 0; k < 5; k++) { const y = base - h * 0.15 - k * h * 0.17, w = h * 0.36 * (1 - k / 6); c.beginPath(); c.moveTo(x - w, y); c.lineTo(x + w, y); c.lineTo(x, y - h * 0.3); c.fill(); }
      c.fillStyle = '#5a3a22'; c.fillRect(x - 3, base - h * 0.15, 6, h * 0.15);
    };
    for (const [x, h] of [[180, 150], [235, 110], [800, 140], [860, 170], [905, 110]]) deodar(x, h);
    c.strokeStyle = 'rgba(90,60,30,0.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(150, base); c.lineTo(880, base); c.stroke();
    // a small sealed envelope tucked in the corner
    envelopeIcon(c, W - 190, H - 165, 90, '#6b4424', 'rgba(255,250,235,0.6)');
    c.restore();
  });
}

/** 3. Invitation board beside the door: what you can get here. */
export function invitationTexture(): THREE.CanvasTexture {
  return canvasTexture(768, 1024, (c) => {
    wood(c, 768, 1024, ['#5a3a22', '#4a2e1a'], 41);
    c.fillStyle = 'rgba(246,236,214,0.96)'; c.fillRect(50, 50, 668, 924); // a sheet of handmade paper pinned to the board
    const r = rng(42);
    for (let i = 0; i < 600; i++) { c.fillStyle = `rgba(150,120,80,${0.05 * r()})`; c.fillRect(50 + r() * 668, 50 + r() * 924, 2, 2); }
    for (const [x, y] of [[80, 80], [688, 80], [80, 944], [688, 944]]) { c.fillStyle = '#7a6a50'; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); }
    c.textAlign = 'center';
    paint(c, TEXT.invitation[0], 384, 190, `700 76px ${HAND}`, '#3a2312', 'rgba(0,0,0,0)');
    paint(c, TEXT.invitation[1], 384, 275, `700 76px ${HAND}`, '#8a2b22', 'rgba(0,0,0,0)');
    paint(c, TEXT.invitation[2], 384, 360, `400 52px ${HAND}`, '#5a3a22', 'rgba(0,0,0,0)');
    c.strokeStyle = '#8a6a4a'; c.lineWidth = 2; c.beginPath(); c.moveTo(170, 400); c.lineTo(598, 400); c.stroke();
    TEXT.invitation.slice(3, 6).forEach((t, i) => { paint(c, t, 384, 495 + i * 82, `400 58px ${HAND}`, '#3a2312', 'rgba(0,0,0,0)'); });
    flower(c, 200, 477, 12, '#c0392b'); flower(c, 568, 641, 12, '#d98b9b');
    paint(c, TEXT.invitation[6], 384, 790, `400 44px ${HAND}`, '#5a3a22', 'rgba(0,0,0,0)');
    paint(c, TEXT.invitation[7], 384, 845, `400 44px ${HAND}`, '#5a3a22', 'rgba(0,0,0,0)');
    envelopeIcon(c, 384, 915, 90, '#6b4424', 'rgba(255,250,235,0.7)');
  });
}

/** 4. One plank of the service board (five planks). */
export const SERVICES = ['Write a Letter', 'A Poem Just for You', 'Send a Himalayan Postcard', 'A Letter to Your Future Self', 'Chitthi to a Stranger'];
export function servicePlankTexture(i: number): THREE.CanvasTexture {
  return canvasTexture(768, 160, (c) => {
    wood(c, 768, 160, ['#d9bf8e', '#c9a874'], 50 + i, 'rgba(100,60,25,', 'rgba(255,245,220,');
    c.strokeStyle = 'rgba(80,50,20,0.5)'; c.lineWidth = 3; c.strokeRect(6, 6, 756, 148);
    // small icons: envelope, quill, postcard, hourglass, heart
    const ix = 80, iy = 80;
    c.strokeStyle = '#3a2312'; c.lineWidth = 4; c.fillStyle = '#3a2312';
    if (i === 0) envelopeIcon(c, ix, iy, 70, '#3a2312');
    else if (i === 1) { c.beginPath(); c.moveTo(ix - 25, iy + 30); c.quadraticCurveTo(ix + 5, iy - 10, ix + 30, iy - 32); c.quadraticCurveTo(ix + 10, iy + 5, ix - 25, iy + 30); c.stroke(); }
    else if (i === 2) { c.strokeRect(ix - 34, iy - 24, 68, 48); c.beginPath(); c.moveTo(ix - 24, iy + 14); c.lineTo(ix - 8, iy - 8); c.lineTo(ix + 4, iy + 6); c.lineTo(ix + 14, iy - 4); c.lineTo(ix + 26, iy + 14); c.stroke(); }
    else if (i === 3) { c.beginPath(); c.moveTo(ix - 20, iy - 32); c.lineTo(ix + 20, iy - 32); c.lineTo(ix - 20, iy + 32); c.lineTo(ix + 20, iy + 32); c.closePath(); c.stroke(); }
    else { c.beginPath(); c.moveTo(ix, iy + 26); c.bezierCurveTo(ix - 46, iy - 6, ix - 18, iy - 40, ix, iy - 14); c.bezierCurveTo(ix + 18, iy - 40, ix + 46, iy - 6, ix, iy + 26); c.stroke(); }
    c.textAlign = 'left'; c.textBaseline = 'middle';
    paint(c, SERVICES[i], 140, 86, `700 ${SERVICES[i].length > 22 ? 50 : 58}px ${HAND}`, '#2e1c0e', 'rgba(255,240,210,0.5)', 600);
  });
}

/** Signpost at the street mouth: an arrow plank pointing left (toward the square and The Letter House). */
export function signpostTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 300, (c) => {
    c.beginPath(); c.moveTo(1014, 20); c.lineTo(164, 20); c.lineTo(14, 150); c.lineTo(164, 280); c.lineTo(1014, 280); c.closePath(); c.save(); c.clip();
    wood(c, 1024, 300, ['#3b2618', '#2c1c10'], 61);
    c.restore();
    c.strokeStyle = '#c9a25a'; c.lineWidth = 5; c.beginPath(); c.moveTo(1000, 34); c.lineTo(172, 34); c.lineTo(34, 150); c.lineTo(172, 266); c.lineTo(1000, 266); c.closePath(); c.stroke();
    c.textAlign = 'left';
    paint(c, 'The Letter House', 236, 130, 'italic 400 82px Georgia, serif', '#f4ead2');
    paint(c, 'चिट्ठी घर  ·  letters for your near and dear ones', 238, 222, `400 44px ${HAND}`, '#e3c98e', 'rgba(0,0,0,0.4)', 750);
    envelopeIcon(c, 124, 150, 70, '#f4ead2');
  });
}

/** Small brass-edged plaque on the letter wall. */
export function plaqueTexture(): THREE.CanvasTexture {
  return canvasTexture(640, 116, (c) => {
    wood(c, 640, 116, ['#7a5032', '#6a4228'], 71);
    c.strokeStyle = '#c9a25a'; c.lineWidth = 4; c.strokeRect(6, 6, 628, 104);
    c.textAlign = 'center';
    paint(c, 'चिट्ठियाँ  ·  Letters waiting to be sent', 320, 74, `700 44px ${HAND}`, '#f4e6c4', 'rgba(0,0,0,0.4)', 600);
  });
}

/** Tiny handwritten paper label for the drawers. */
export function labelTexture(): THREE.CanvasTexture {
  return canvasTexture(160, 70, (c) => {
    c.fillStyle = '#f1e6cc'; c.fillRect(0, 0, 160, 70);
    c.strokeStyle = '#8a6a4a'; c.lineWidth = 3; c.strokeRect(3, 3, 154, 64);
    c.textAlign = 'center'; c.font = `400 34px ${HAND}`; c.fillStyle = '#3a2312'; c.fillText('डाक', 80, 48);
  });
}

/** Handwritten paper tags tied to the letter wall: names, places and years, collected over many years. */
const TAGS = ['माँ', 'Shimla 1987', 'For later', 'Nani', 'प्रिय', 'Kullu', 'Unsent', '1994', 'Riya', 'Winter letters', 'पापा', 'Kabir'];
export function tagTexture(i: number): THREE.CanvasTexture {
  return canvasTexture(200, 90, (c) => {
    const r = rng(500 + i);
    c.fillStyle = ['#f1e6cc', '#e9dcc0', '#efe2d8', '#e2d6b8'][i % 4]; c.beginPath(); c.moveTo(18, 0); c.lineTo(200, 0); c.lineTo(200, 90); c.lineTo(18, 90); c.lineTo(0, 45); c.closePath(); c.fill();
    for (let k = 0; k < 120; k++) { c.fillStyle = `rgba(120,90,50,${0.08 * r()})`; c.fillRect(r() * 200, r() * 90, 2, 2); }
    c.fillStyle = '#8a6a4a'; c.beginPath(); c.arc(24, 45, 6, 0, 7); c.fill();
    c.textAlign = 'center'; c.font = `400 ${TAGS[i % TAGS.length].length > 9 ? 26 : 34}px ${HAND}`; c.fillStyle = '#2e1c0e';
    c.fillText(TAGS[i % TAGS.length], 112, 56, 170);
  });
}

/** Small handwritten note cards for the writing desks: a gentle nudge to begin. */
const NOTES = [['Write what your', 'heart remembers.'], ['कुछ बातें कही नहीं जातीं,', 'लिखी जाती हैं।'], ['Dear someone,', 'take your time.']];
export function noteTexture(i: number): THREE.CanvasTexture {
  return canvasTexture(320, 220, (c) => {
    const r = rng(600 + i);
    c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, 320, 220);
    for (let k = 0; k < 300; k++) { c.fillStyle = `rgba(130,100,60,${0.07 * r()})`; c.fillRect(r() * 320, r() * 220, 2, 2); }
    c.strokeStyle = 'rgba(138,58,50,0.6)'; c.lineWidth = 3; c.strokeRect(10, 10, 300, 200);
    flower(c, 40, 40, 10, '#c0392b');
    c.textAlign = 'center'; c.fillStyle = '#2e1c0e';
    const [a2, b2] = NOTES[i % NOTES.length];
    c.font = `400 ${a2.length > 16 ? 30 : 38}px ${HAND}`; c.fillText(a2, 168, 105, 280);
    c.font = `400 ${b2.length > 16 ? 30 : 38}px ${HAND}`; c.fillText(b2, 168, 160, 280);
  });
}

/** The back of the signature board: plain aged wood. */
export function boardBackTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 320, (c) => wood(c, 256, 320, ['#b08a5a', '#9a7448'], 81));
}

/** Painted letters on the pillar postbox: पत्र पेटी / LETTER BOX. */
export function postboxTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = '#a3201b'; c.fillRect(0, 0, 256, 256);
    c.textAlign = 'center';
    paint(c, 'पत्र पेटी', 128, 96, `400 52px ${SERIF}`, '#f3e6c4', 'rgba(0,0,0,0.3)');
    paint(c, 'LETTER BOX', 128, 160, `700 34px Georgia, serif`, '#f3e6c4', 'rgba(0,0,0,0.3)');
    c.strokeStyle = '#f3e6c4'; c.lineWidth = 3; c.strokeRect(40, 190, 176, 40);
    c.font = `400 20px Georgia, serif`; c.fillStyle = '#f3e6c4'; c.fillText('NEXT CLEARANCE  6 PM', 128, 218);
  });
}

/* ---------- paper: postcards, envelopes, letters, poems ---------- */

export const POSTCARD_SCENES = ['mountains', 'cottages', 'deodars', 'square', 'bonfire', 'tower', 'evening'] as const;
/** Illustrated postcard (front). */
export function postcardTexture(scene: typeof POSTCARD_SCENES[number]): THREE.CanvasTexture {
  return canvasTexture(384, 256, (c) => {
    const r = rng(scene.length * 31 + scene.charCodeAt(0));
    c.fillStyle = '#f3ead6'; c.fillRect(0, 0, 384, 256);
    const x0 = 14, y0 = 14, w = 356, h = 228;
    c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip();
    const sky = c.createLinearGradient(0, y0, 0, y0 + h);
    const dusk = scene === 'evening' || scene === 'bonfire' || scene === 'square';
    sky.addColorStop(0, dusk ? '#2b3560' : '#7fa6c8'); sky.addColorStop(1, dusk ? '#c98a7a' : '#e9eef2');
    c.fillStyle = sky; c.fillRect(x0, y0, w, h);
    const range = (yb: number, col: string, peaks: number, amp: number, snow: boolean) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(x0, yb);
      const tops: [number, number][] = [];
      for (let i = 0; i <= peaks; i++) { const x = x0 + (i / peaks) * w, y = yb - amp * (0.4 + 0.6 * r()); tops.push([x, y]); c.lineTo(x, y); }
      c.lineTo(x0 + w, y0 + h); c.lineTo(x0, y0 + h); c.fill();
      if (snow) { c.fillStyle = 'rgba(255,255,255,0.9)'; for (const [x, y] of tops) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 16, y + 14); c.lineTo(x - 16, y + 14); c.fill(); } }
    };
    range(y0 + 140, dusk ? '#4a4f78' : '#6d86a3', 6, 90, true);
    range(y0 + 175, dusk ? '#33385a' : '#4f6a78', 9, 45, scene !== 'deodars');
    c.fillStyle = '#f4f6fa'; c.fillRect(x0, y0 + 180, w, 60);
    const tree = (x: number, y: number, s: number) => { c.fillStyle = '#2c4632'; for (let k = 0; k < 4; k++) { const ww = s * (1 - k / 5); c.beginPath(); c.moveTo(x - ww, y - k * s * 0.5); c.lineTo(x + ww, y - k * s * 0.5); c.lineTo(x, y - k * s * 0.5 - s * 0.9); c.fill(); } };
    const cottage = (x: number, y: number, s: number, lit = true) => {
      c.fillStyle = '#8a6a50'; c.fillRect(x - s, y - s * 1.1, s * 2, s * 1.1);
      for (let k = 0; k < 3; k++) { c.fillStyle = '#5a3a22'; c.fillRect(x - s, y - s * 1.1 + k * s * 0.38, s * 2, s * 0.08); }
      c.fillStyle = '#eef2f8'; c.beginPath(); c.moveTo(x - s * 1.35, y - s); c.lineTo(x, y - s * 2.1); c.lineTo(x + s * 1.35, y - s); c.fill();
      if (lit) { c.fillStyle = '#ffcf70'; c.fillRect(x - s * 0.5, y - s * 0.75, s * 0.35, s * 0.35); c.fillRect(x + s * 0.2, y - s * 0.75, s * 0.35, s * 0.35); }
    };
    if (scene === 'deodars') for (let i = 0; i < 14; i++) tree(x0 + 10 + r() * (w - 20), y0 + 190 + r() * 30, 12 + r() * 14);
    if (scene === 'cottages' || scene === 'evening') { cottage(x0 + 90, y0 + 205, 22); cottage(x0 + 200, y0 + 200, 18); cottage(x0 + 290, y0 + 210, 24, scene === 'evening'); for (let i = 0; i < 5; i++) tree(x0 + 20 + i * 80, y0 + 215, 12); }
    if (scene === 'square') { tree(x0 + w / 2, y0 + 210, 26); for (let i = 0; i < 30; i++) { c.fillStyle = ['#ffcf70', '#e05a4a', '#f4f0e0'][i % 3]; c.beginPath(); c.arc(x0 + w / 2 + (r() - 0.5) * 50, y0 + 120 + r() * 85, 2.5, 0, 7); c.fill(); } cottage(x0 + 60, y0 + 210, 18); cottage(x0 + 310, y0 + 212, 18); }
    if (scene === 'bonfire') { for (let i = 0; i < 6; i++) tree(x0 + 30 + i * 60, y0 + 200, 18); const g = c.createRadialGradient(x0 + w / 2, y0 + 205, 2, x0 + w / 2, y0 + 205, 80); g.addColorStop(0, 'rgba(255,190,90,0.95)'); g.addColorStop(1, 'rgba(255,120,40,0)'); c.fillStyle = g; c.fillRect(x0, y0 + 120, w, 120); c.fillStyle = '#ff9a3a'; c.beginPath(); c.moveTo(x0 + w / 2 - 16, y0 + 212); c.quadraticCurveTo(x0 + w / 2, y0 + 160, x0 + w / 2 + 16, y0 + 212); c.fill(); }
    if (scene === 'tower') { c.fillStyle = '#7a5a40'; c.fillRect(x0 + 160, y0 + 90, 46, 120); for (let k = 0; k < 7; k++) { c.fillStyle = '#4a2e1a'; c.fillRect(x0 + 160, y0 + 92 + k * 17, 46, 5); } c.fillStyle = '#5a3a22'; c.fillRect(x0 + 152, y0 + 70, 62, 22); c.fillStyle = '#eef2f8'; c.beginPath(); c.moveTo(x0 + 140, y0 + 72); c.lineTo(x0 + 183, y0 + 40); c.lineTo(x0 + 226, y0 + 72); c.fill(); }
    if (scene === 'mountains') { c.fillStyle = 'rgba(255,240,220,0.5)'; c.beginPath(); c.arc(x0 + 300, y0 + 50, 18, 0, 7); c.fill(); }
    c.restore();
    c.strokeStyle = '#d8ccb0'; c.lineWidth = 2; c.strokeRect(x0, y0, w, h);
    c.font = `400 22px ${HAND}`; c.fillStyle = 'rgba(255,255,255,0.9)'; c.textAlign = 'left';
    c.fillText({ mountains: 'Greetings from the hills', cottages: 'Home, under snow', deodars: 'Deodar forest', square: 'Our town square', bonfire: 'By the bonfire', tower: 'Koti-banal tower', evening: 'A winter evening' }[scene], x0 + 10, y0 + h - 12);
  });
}

const PAPERS = ['#efe4cc', '#e9dcc0', '#d9c4a0', '#e6d2c4', '#d8dfe0', '#efe9dd', '#c9b48e'];
const NAMES = ['प्रिय माँ', 'To Ammi', 'For Riya, with love', 'प्रिय दोस्त', 'Dearest Nani', 'To my future self', 'For a stranger', 'प्रिय पापा', 'To Kabir', 'Meri behna'];
/** Envelope front: paper colour, handwritten name, stamp, red or burgundy wax seal (seen from the back side when flipped). */
export function envelopeTexture(i: number): THREE.CanvasTexture {
  return canvasTexture(320, 200, (c) => {
    const r = rng(100 + i);
    c.fillStyle = PAPERS[i % PAPERS.length]; c.fillRect(0, 0, 320, 200);
    for (let k = 0; k < 300; k++) { c.fillStyle = `rgba(120,90,50,${0.06 * r()})`; c.fillRect(r() * 320, r() * 200, 2, 2); }
    // flap lines and seal
    c.strokeStyle = 'rgba(110,80,50,0.45)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(160, 112); c.lineTo(320, 0); c.stroke();
    const seal = i % 3 === 1 ? '#6e1a2a' : '#9b1c1c';
    c.fillStyle = seal; c.beginPath();
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, rr = k % 2 ? 24 : 29; c.lineTo(160 + Math.cos(a) * rr, 112 + Math.sin(a) * rr); }
    c.fill();
    c.strokeStyle = 'rgba(255,200,180,0.5)'; c.lineWidth = 2; c.beginPath(); c.arc(160, 112, 15, 0, 7); c.stroke();
    c.font = `700 22px ${HAND}`; c.fillStyle = 'rgba(255,210,190,0.7)'; c.textAlign = 'center'; c.fillText('चि', 160, 120);
    // a thread tied round some
    if (i % 4 === 0) { c.strokeStyle = '#a47a4a'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 150); c.lineTo(320, 150); c.moveTo(240, 0); c.lineTo(240, 200); c.stroke(); }
    c.font = `400 26px ${HAND}`; c.fillStyle = '#3a2a1a'; c.textAlign = 'left'; c.fillText(NAMES[i % NAMES.length], 20, 182);
  });
}

const LINES = [
  ['प्रिय माँ,', 'आज पहाड़ों पर बर्फ़ गिरी,', 'और मुझे तुम्हारे हाथ की', 'चाय याद आ गई...'],
  ['Dear Riya,', 'The deodars are white tonight,', 'and every window here', 'is a small warm lantern...'],
  ['To my future self,', 'remember this evening:', 'the fire, the snow,', 'and how brave you were.'],
  ['प्रिय दोस्त,', 'कुछ बातें कही नहीं जातीं,', 'इसलिए यह चिट्ठी', 'लिख रही हूँ...'],
];
/** A handwritten letter on handmade paper with a deckled edge (transparent ragged border). */
export function letterTexture(i: number, half = false): THREE.CanvasTexture {
  return canvasTexture(400, 520, (c) => {
    const r = rng(200 + i);
    c.beginPath();
    for (let k = 0; k <= 30; k++) c.lineTo(8 + (k / 30) * 384, 6 + r() * 6);
    for (let k = 0; k <= 40; k++) c.lineTo(394 - r() * 6, 8 + (k / 40) * 504);
    for (let k = 30; k >= 0; k--) c.lineTo(8 + (k / 30) * 384, 514 - r() * 6);
    for (let k = 40; k >= 0; k--) c.lineTo(6 + r() * 6, 8 + (k / 40) * 504);
    c.closePath(); c.fillStyle = PAPERS[(i + 1) % 3]; c.fill();
    for (let k = 0; k < 500; k++) { c.fillStyle = `rgba(130,100,60,${0.07 * r()})`; c.fillRect(10 + r() * 380, 10 + r() * 500, 2, 2); }
    const lines = LINES[i % LINES.length];
    c.font = `400 34px ${HAND}`; c.fillStyle = '#1f2a44'; c.textAlign = 'left';
    const n = half ? 3 : lines.length;
    for (let k = 0; k < n; k++) c.fillText(lines[k], 34, 80 + k * 56, 340);
    if (!half) for (let k = n; k < 7; k++) { c.strokeStyle = 'rgba(31,42,68,0.55)'; c.lineWidth = 2; c.beginPath(); c.moveTo(34, 80 + k * 56 - 10); for (let x = 34; x < 340 - r() * 80; x += 12) c.lineTo(x, 80 + k * 56 - 10 + (r() - 0.5) * 8); c.stroke(); }
    else { c.fillStyle = '#1f2a44'; c.beginPath(); c.arc(34 + 180, 80 + n * 56 - 10, 3, 0, 7); c.fill(); }
  });
}

/** Short original poems for the frames (own work). */
const POEMS = [
  ['बर्फ़ की चादर ओढ़े', 'सोया है पूरा गाँव,', 'एक खिड़की जागती है', 'किसी की चिट्ठी के नाम।'],
  ['Snow on the slate,', 'tea going cold,', 'a pen that remembers', 'what the heart never told.'],
  ['पहाड़ों से आई है', 'यह छोटी सी बात,', 'तुम याद आए', 'आज सारी रात।'],
];
export function poemTexture(i: number): THREE.CanvasTexture {
  return canvasTexture(360, 460, (c) => {
    c.fillStyle = '#f2e8d2'; c.fillRect(0, 0, 360, 460);
    const r = rng(300 + i);
    for (let k = 0; k < 400; k++) { c.fillStyle = `rgba(130,100,60,${0.06 * r()})`; c.fillRect(r() * 360, r() * 460, 2, 2); }
    flower(c, 180, 60, 14, i % 2 ? '#c0392b' : '#d98b9b');
    c.textAlign = 'center'; c.font = `400 34px ${HAND}`; c.fillStyle = '#2e1c0e';
    POEMS[i % POEMS.length].forEach((l, k) => c.fillText(l, 180, 150 + k * 62, 320));
    c.font = `400 22px ${HAND}`; c.fillStyle = '#7a5a3a'; c.fillText('— चिट्ठी घर', 230, 420);
  });
}

/** Clock face with Roman numerals. */
export function clockTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = '#efe4c8'; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill();
    c.strokeStyle = '#3a2a1a'; c.lineWidth = 4; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke();
    c.font = '700 26px Georgia, serif'; c.fillStyle = '#2a1a0e'; c.textAlign = 'center'; c.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, k) => { const a = (k / 12) * Math.PI * 2 - Math.PI / 2; c.fillText(t, 128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88); });
    c.lineCap = 'round'; c.lineWidth = 6; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + 40, 128 - 30); c.stroke();
    c.lineWidth = 4; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 - 10, 128 - 80); c.stroke();
    c.fillStyle = '#2a1a0e'; c.beginPath(); c.arc(128, 128, 7, 0, 7); c.fill();
  });
}

/** Embroidered shawl pattern (fine Kashmiri-style paisley on cream wool, with a border), multiplied by vertex colour. */
export function shawlTexture(): THREE.CanvasTexture {
  const t = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#ece2cc'; c.fillRect(0, 0, 512, 512);
    const r = rng(77);
    for (let k = 0; k < 4000; k++) { c.fillStyle = `rgba(120,95,65,${0.06 * r()})`; c.fillRect(r() * 512, r() * 512, 3, 1); } // wool weave
    const paisley = (x: number, y: number, s: number, a: number, col: string) => {
      c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s);
      c.beginPath(); c.moveTo(0, 12); c.bezierCurveTo(-10, 10, -10, -6, 0, -8); c.bezierCurveTo(8, -9, 9, -16, 4, -20); c.bezierCurveTo(14, -14, 12, 8, 0, 12);
      c.strokeStyle = col; c.lineWidth = 1.6; c.stroke();
      c.beginPath(); c.arc(-1, 1, 3.5, 0, 7); c.fillStyle = col; c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1;
      for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(-6 + i * 2.5, 9 - i * 0.5, 0.9, 0, 7); c.fill(); }
      c.restore();
    };
    const cols = ['#7a2430', '#4f6340', '#a8782a', '#34466a'];
    for (let y = 20; y < 470; y += 44) for (let x = 20 + ((y / 44) % 2) * 22; x < 500; x += 44) paisley(x, y, 1.1, (r() - 0.5) * 0.4, cols[Math.floor(r() * 4)]);
    // a border band of small flowers along one edge (shows on cushions and runners)
    c.fillStyle = '#6e1a2a'; c.fillRect(0, 474, 512, 38);
    for (let x = 10; x < 512; x += 22) { c.fillStyle = '#d8b04a'; c.beginPath(); c.arc(x, 493, 4, 0, 7); c.fill(); c.fillStyle = '#ece2cc'; c.beginPath(); c.arc(x, 493, 1.5, 0, 7); c.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2.5, 2.5);
  return t;
}

/* ---------- the letter wall: envelopes (fronts and backs), handwritten notes, old photographs (own work) ---------- */

/** Old paper: base colour, fibres, foxing spots and a darker, yellowed edge (more with `age`, 0..1). */
function agedPaper(c: CanvasRenderingContext2D, w: number, h: number, base: string, r: () => number, age: number) {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let k = 0; k < (w * h) / 90; k++) { c.fillStyle = `rgba(${r() < 0.5 ? '120,90,50' : '255,250,235'},${0.05 * r()})`; c.fillRect(r() * w, r() * h, 1 + r() * 3, 1); }
  const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(150,110,50,0)'); g.addColorStop(1, `rgba(140,100,45,${0.12 + age * 0.4})`);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let k = 0; k < age * 14; k++) { c.fillStyle = `rgba(140,90,40,${0.08 + 0.14 * r()})`; c.beginPath(); c.arc(r() * w, r() * h, 1 + r() * 3.5, 0, 7); c.fill(); }
  c.strokeStyle = `rgba(110,80,40,${0.15 + age * 0.25})`; c.lineWidth = 2; c.strokeRect(1, 1, w - 2, h - 2);
}

const WALL_PAPERS = ['#efe4cc', '#e9dcc0', '#dcc7a2', '#e8d6c4', '#dde2de', '#f1ebdd', '#cdb690', '#e6d3c2', '#d6dccd', '#e9e0cc', '#c9a87c', '#e4dacb'];
const ADDRESSEES = ['Smt. Kamla Devi', 'Shri Ramesh Thakur', 'Ms. Riya Negi', 'Kabir Rana', 'श्रीमती सुशीला', 'Dr. A. Sharma', 'प्रिय माँ', 'Arjun Kapoor', 'Mrs. D. Bhandari', 'राजू भैया', 'Pooja Chauhan', 'Mr. Tenzin Wangdi', 'Nani ji', 'Meera Sood'];
const PLACES = [['Mall Road', 'Shimla, H.P.'], ['Village Naggar', 'Distt. Kullu'], ['Old Manali', 'H.P. 175131'], ['McLeod Ganj', 'Dharamsala'], ['Landour', 'Mussoorie'], ['Chamba', 'H.P. 176310'], ['गाँव सराहन', 'ज़िला शिमला'], ['डाकघर कल्पा', 'किन्नौर'], ['Upper Bazaar', 'Kasauli'], ['Dalhousie', 'H.P. 176304']];
const POSTMARKS = ['SHIMLA', 'KULLU', 'MANALI', 'CHAMBA', 'KALPA', 'MUSSOORIE', 'KASAULI', 'DHARAMSALA'];
const SEAL_COLOURS = ['#9b1c1c', '#6e1a2a', '#7a2a12', '#2e3f6a', '#3f5a32'];

/** A wax seal: an irregular round blob with a raised rim and a pressed initial. */
function waxSeal(c: CanvasRenderingContext2D, x: number, y: number, rad: number, colour: string, letter: string, r: () => number) {
  c.fillStyle = colour; c.beginPath();
  for (let k = 0; k <= 18; k++) { const a = (k / 18) * Math.PI * 2, rr = rad * (0.9 + r() * 0.22); c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2; c.stroke();
  c.strokeStyle = 'rgba(255,220,200,0.35)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, rad * 0.62, Math.PI * 0.9, Math.PI * 1.9); c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(x, y, rad * 0.62, -0.1, Math.PI * 0.9); c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${Math.round(rad * 0.95)}px ${HAND}`;
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillText(letter, x + 1, y + 2);
  c.fillStyle = 'rgba(255,215,195,0.55)'; c.fillText(letter, x, y + 1);
  c.textBaseline = 'alphabetic';
}

/** A postage stamp with a perforated edge and a tiny picture (mountain, deodar, flower or sun) and a value. */
function stamp(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, i: number, paper: string) {
  c.fillStyle = '#f6f0e2'; c.fillRect(x, y, w, h);
  c.fillStyle = paper;
  for (let s = 0; s <= w; s += 5) { c.beginPath(); c.arc(x + s, y, 1.6, 0, 7); c.arc(x + s, y + h, 1.6, 0, 7); c.fill(); }
  for (let s = 0; s <= h; s += 5) { c.beginPath(); c.arc(x, y + s, 1.6, 0, 7); c.arc(x + w, y + s, 1.6, 0, 7); c.fill(); }
  const ix = x + 4, iy = y + 4, iw = w - 8, ih = h - 8;
  const bg = ['#7d97ad', '#a8584a', '#5f7a5a', '#c49a4a', '#6a5a8a'][i % 5];
  c.fillStyle = bg; c.fillRect(ix, iy, iw, ih);
  c.fillStyle = 'rgba(255,255,255,0.85)';
  if (i % 4 === 0) { c.beginPath(); c.moveTo(ix, iy + ih * 0.8); c.lineTo(ix + iw * 0.4, iy + ih * 0.3); c.lineTo(ix + iw * 0.65, iy + ih * 0.6); c.lineTo(ix + iw * 0.8, iy + ih * 0.45); c.lineTo(ix + iw, iy + ih * 0.8); c.fill(); }
  else if (i % 4 === 1) { c.fillStyle = '#2c4632'; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(ix + iw * 0.2, iy + ih * (0.8 - k * 0.2)); c.lineTo(ix + iw * 0.8, iy + ih * (0.8 - k * 0.2)); c.lineTo(ix + iw * 0.5, iy + ih * (0.45 - k * 0.2)); c.fill(); } }
  else if (i % 4 === 2) { c.fillStyle = '#f1d6dc'; for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.28; c.beginPath(); c.arc(ix + iw / 2 + Math.cos(a) * 4, iy + ih * 0.45 + Math.sin(a) * 4, 3.5, 0, 7); c.fill(); } c.fillStyle = '#e8c050'; c.beginPath(); c.arc(ix + iw / 2, iy + ih * 0.45, 2.5, 0, 7); c.fill(); }
  else { c.beginPath(); c.arc(ix + iw / 2, iy + ih * 0.5, iw * 0.22, 0, 7); c.fill(); }
  c.font = `700 10px Georgia, serif`; c.fillStyle = '#f6f0e2'; c.textAlign = 'right'; c.fillText(['15', '25', '50', '1₹', '2₹'][i % 5], ix + iw - 2, iy + ih - 3);
}

/** A round postmark with the town's name, and wavy cancellation lines. */
function postmark(c: CanvasRenderingContext2D, x: number, y: number, town: string, year: number, r: () => number) {
  c.save(); c.translate(x, y); c.rotate((r() - 0.5) * 0.5);
  c.strokeStyle = 'rgba(40,40,70,0.55)'; c.lineWidth = 1.6;
  c.beginPath(); c.arc(0, 0, 21, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, 15, 0, 7); c.stroke();
  c.fillStyle = 'rgba(40,40,70,0.6)'; c.textAlign = 'center'; c.font = '700 7px Georgia, serif'; c.fillText(town, 0, -6);
  c.font = '700 8px Georgia, serif'; c.fillText(`${12 + (year % 17)} XII ${year}`, 0, 5);
  for (let k = 0; k < 4; k++) { c.beginPath(); for (let s = 0; s < 70; s += 4) c.lineTo(-24 - s, -10 + k * 6 + Math.sin(s * 0.25) * 2.5); c.stroke(); }
  c.restore();
}

/**
 * A letter-wall envelope, 256 x 160. Even: the back (flaps, a wax seal on most, sometimes the sender's name on the
 * flap). Odd: the front (a handwritten address, a stamp, a postmark; a few with an airmail border).
 */
export function wallEnvelopeTexture(i: number): THREE.CanvasTexture {
  return canvasTexture(256, 160, (c) => {
    const r = rng(900 + i * 7), w = 256, h = 160, paper = WALL_PAPERS[i % WALL_PAPERS.length], age = (i * 37 % 10) / 10;
    agedPaper(c, w, h, paper, r, age);
    if (i % 2 === 0) {
      // the flaps: bottom flap first, then the side flaps, then the top flap with a soft shadow under its edge
      const tip = h * (0.55 + r() * 0.08);
      c.strokeStyle = 'rgba(100,70,40,0.35)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(0, h); c.lineTo(w * 0.5, h * 0.42); c.lineTo(w, h); c.stroke();
      c.beginPath(); c.moveTo(0, 0); c.lineTo(w * 0.36, h * 0.5); c.lineTo(0, h); c.moveTo(w, 0); c.lineTo(w * 0.64, h * 0.5); c.lineTo(w, h); c.stroke();
      c.fillStyle = 'rgba(90,60,30,0.16)'; c.beginPath(); c.moveTo(0, 2); c.lineTo(w / 2, tip + 4); c.lineTo(w, 2); c.lineTo(w, 0); c.lineTo(0, 0); c.fill();
      c.fillStyle = paper; c.beginPath(); c.moveTo(0, 0); c.lineTo(w / 2, tip); c.lineTo(w, 0); c.fill();
      c.fillStyle = 'rgba(255,250,235,0.18)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w / 2, tip); c.lineTo(w, 0); c.fill();
      c.strokeStyle = 'rgba(90,60,30,0.5)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(w / 2, tip); c.lineTo(w, 0); c.stroke();
      if (i % 6 !== 4) waxSeal(c, w / 2, tip - 2, 15 + r() * 4, SEAL_COLOURS[i % SEAL_COLOURS.length], ['चि', 'R', 'M', 'K', 'स', 'A', 'प्र'][i % 7], r);
      else { c.font = `400 17px ${HAND}`; c.fillStyle = '#3a2a1a'; c.textAlign = 'center'; c.fillText(`From: ${['Kabir, Kullu', 'माँ', 'Riya', 'Nani, Chamba'][Math.floor(i / 6) % 4]}`, w / 2, tip - 22); }
      if (i % 8 === 2) { c.strokeStyle = '#a47a4a'; c.lineWidth = 3; c.beginPath(); c.moveTo(w * 0.72, 0); c.lineTo(w * 0.72, h); c.stroke(); }
    } else {
      if (i % 5 === 3) for (let s = -20; s < w + h; s += 22) { // airmail border
        c.fillStyle = (s / 22) % 2 ? '#a83a3a' : '#2e4a7a';
        for (const [x0, y0] of [[s, 0], [s - h, h - 6]]) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + 10, y0); c.lineTo(x0 + 16, y0 + 6); c.lineTo(x0 + 6, y0 + 6); c.fill(); }
      }
      stamp(c, w - 50, 12, 36, 42, i, paper);
      postmark(c, w - 58, 38, POSTMARKS[i % POSTMARKS.length], 1958 + (i * 13) % 60, r);
      const ink = ['#1f2a44', '#2a2a2a', '#3a2412', '#1b3a5a'][i % 4];
      const name = ADDRESSEES[i % ADDRESSEES.length], [l1, l2] = PLACES[(i * 3) % PLACES.length];
      c.save(); c.translate(70, 92); c.rotate((r() - 0.5) * 0.06);
      c.fillStyle = ink; c.textAlign = 'left';
      c.font = `400 ${name.length > 15 ? 19 : 22}px ${HAND}`; c.fillText(name, 0, 0, 170);
      c.font = `400 17px ${HAND}`; c.fillText(l1, 12, 24, 160); c.fillText(l2, 24, 46, 150);
      c.strokeStyle = ink; c.lineWidth = 1; c.beginPath(); c.moveTo(24, 50); c.lineTo(24 + c.measureText(l2).width, 51); c.stroke();
      c.restore();
    }
  });
}

/** Handwritten slips tucked into the letter wall: short messages in Hindi and English (own words). */
export const WALL_NOTES = [
  ['माँ, जल्दी', 'घर आऊँगा।'], ['Read this', 'when it snows.'], ['तुम्हारी याद', 'आती है।'], ['Keep this', 'one safe.'],
  ['Wish you', 'were here.'], ['पहली चिट्ठी', '— 1962'], ['Thank you', 'for the tea.'], ['सब ठीक है,', 'चिंता मत करना।'],
  ['Never sent,', 'never forgotten.'], ['To be opened', 'in 2030'],
];
export function wallNoteTexture(i: number): THREE.CanvasTexture {
  return canvasTexture(240, 170, (c) => {
    const r = rng(1300 + i), [a, b] = WALL_NOTES[i % WALL_NOTES.length];
    agedPaper(c, 240, 170, ['#f4ecd8', '#efe6cf', '#f2e2d6', '#e8ecdf'][i % 4], r, 0.25);
    if (i % 3 === 0) { c.strokeStyle = 'rgba(80,110,160,0.35)'; c.lineWidth = 1; for (let y = 40; y < 170; y += 26) { c.beginPath(); c.moveTo(0, y); c.lineTo(240, y); c.stroke(); } }
    if (i % 3 === 1) { c.fillStyle = 'rgba(240,230,200,0.7)'; c.save(); c.translate(120, 6); c.rotate(-0.08); c.fillRect(-30, -8, 60, 18); c.restore(); }
    if (i % 3 === 2) { c.fillStyle = '#8a2a2a'; c.beginPath(); c.arc(120, 14, 5, 0, 7); c.fill(); }
    c.textAlign = 'center'; c.fillStyle = ['#1f2a44', '#3a2412', '#2a2a2a'][i % 3];
    c.font = `400 ${a.length > 11 ? 28 : 32}px ${HAND}`; c.fillText(a, 120, 74, 220);
    c.font = `400 ${b.length > 11 ? 28 : 32}px ${HAND}`; c.fillText(b, 120, 120, 220);
  });
}

/** An old sepia photograph with a white deckled border: hills, a cottage, two people, a deodar. */
export function photoTexture(i: number): THREE.CanvasTexture {
  return canvasTexture(160, 200, (c) => {
    const r = rng(1500 + i);
    c.fillStyle = '#efe8d8'; c.fillRect(0, 0, 160, 200);
    const x0 = 12, y0 = 12, w = 136, h = 150;
    const g = c.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, '#d9c6a2'); g.addColorStop(1, '#8a7356');
    c.fillStyle = g; c.fillRect(x0, y0, w, h);
    c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip();
    c.fillStyle = '#6a5640'; c.beginPath(); c.moveTo(x0, y0 + 90); for (let k = 0; k <= 6; k++) c.lineTo(x0 + (k / 6) * w, y0 + 60 + r() * 40); c.lineTo(x0 + w, y0 + h); c.lineTo(x0, y0 + h); c.fill();
    c.fillStyle = '#4a3a2a';
    if (i % 4 === 0) { c.fillRect(x0 + 40, y0 + 90, 56, 40); c.beginPath(); c.moveTo(x0 + 32, y0 + 92); c.lineTo(x0 + 68, y0 + 66); c.lineTo(x0 + 104, y0 + 92); c.fill(); }
    else if (i % 4 === 1) for (const dx of [50, 80]) { c.beginPath(); c.arc(x0 + dx, y0 + 82, 9, 0, 7); c.fill(); c.fillRect(x0 + dx - 11, y0 + 92, 22, 50); }
    else if (i % 4 === 2) for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x0 + 40, y0 + 130 - k * 22); c.lineTo(x0 + 96, y0 + 130 - k * 22); c.lineTo(x0 + 68, y0 + 92 - k * 22); c.fill(); }
    else { c.beginPath(); c.arc(x0 + 68, y0 + 80, 12, 0, 7); c.fill(); c.fillRect(x0 + 54, y0 + 93, 28, 60); }
    const v = c.createRadialGradient(80, 87, 20, 80, 87, 100); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(60,40,20,0.45)');
    c.fillStyle = v; c.fillRect(x0, y0, w, h);
    c.restore();
    c.font = `400 16px ${HAND}`; c.fillStyle = '#4a3a2a'; c.textAlign = 'center';
    c.fillText(['Naggar, 1971', 'Ma & Papa', 'Our deodar', 'Nani, 1958'][i % 4], 80, 188);
  });
}

/**
 * Himalayan woven rugs in muted, sun-faded colours, replacing the bright geometric ones inside:
 * pattu: a Kullu woollen runner, plain grey-cream field with narrow patterned bands at the ends;
 * tibetan: a hand-knotted rug, faded indigo field, a rust and ivory border with a simple cloud-scroll medallion;
 * gudma: a soft natural wool rug with brown stripes, for the hearth.
 */
export function himalayanRugTexture(style: 'pattu' | 'tibetan' | 'gudma'): THREE.CanvasTexture {
  const W = 512, H = 768, F = 30;
  return canvasTexture(W, H, (c) => {
    const r = rng(style.length * 41);
    for (let x = 6; x < W - 6; x += 5) for (const y0 of [0, H - F]) { // fringe
      c.strokeStyle = `rgba(222,212,190,${0.75 + 0.25 * r()})`; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, y0 + (y0 === 0 ? F : 0)); c.lineTo(x + (r() - 0.5) * 5, y0 + (y0 === 0 ? 4 * r() : F - 4 * r())); c.stroke();
    }
    const top = F, h = H - 2 * F;
    const band = (y: number, cols: string[]) => { // a narrow Kullu band of small diamonds between two lines
      c.fillStyle = cols[0]; c.fillRect(20, y, W - 40, 4); c.fillRect(20, y + 26, W - 40, 4);
      for (let x = 26; x < W - 34; x += 22) { c.fillStyle = cols[(x / 22) % 2 < 1 ? 1 : 2]; c.beginPath(); c.moveTo(x, y + 15); c.lineTo(x + 8, y + 7); c.lineTo(x + 16, y + 15); c.lineTo(x + 8, y + 23); c.fill(); }
    };
    if (style === 'pattu') {
      c.fillStyle = '#cfc6b4'; c.fillRect(0, top, W, h);
      for (let y = top; y < top + h; y += 6) { c.fillStyle = `rgba(${r() < 0.5 ? '90,80,70' : '245,240,230'},${0.05 + r() * 0.06})`; c.fillRect(0, y, W, 3); } // herringbone-ish weave rows
      for (const y of [top + 30, top + h - 60]) { band(y, ['#7a4a40', '#8a5a48', '#4f5f6e']); band(y + (y < H / 2 ? 40 : -40), ['#9a8a5a', '#6b7a5e', '#8a5a48']); }
      c.strokeStyle = 'rgba(120,80,60,0.5)'; c.lineWidth = 3; c.strokeRect(8, top + 6, W - 16, h - 12);
    } else if (style === 'tibetan') {
      c.fillStyle = '#8a6a52'; c.fillRect(0, top, W, h);
      c.fillStyle = '#d9ccb2'; c.fillRect(22, top + 22, W - 44, h - 44);
      c.fillStyle = '#4a5670'; c.fillRect(40, top + 40, W - 80, h - 80);
      c.strokeStyle = '#8a6a52'; c.lineWidth = 4; // a running scroll in the ivory border
      for (let x = 34; x < W - 40; x += 28) { c.beginPath(); c.arc(x, top + 31, 7, Math.PI, 0); c.stroke(); c.beginPath(); c.arc(x, top + h - 31, 7, 0, Math.PI); c.stroke(); }
      const cx = W / 2, cy = top + h / 2;
      c.strokeStyle = '#c9b48e'; c.lineWidth = 5;
      for (let k = 0; k < 4; k++) { c.save(); c.translate(cx, cy); c.rotate((k * Math.PI) / 2); c.beginPath(); c.moveTo(0, -20); c.bezierCurveTo(30, -40, 10, -80, -12, -64); c.bezierCurveTo(-26, -54, -10, -40, 2, -48); c.stroke(); c.restore(); }
      c.fillStyle = '#9a5a44'; c.beginPath(); c.arc(cx, cy, 16, 0, 7); c.fill();
      c.strokeStyle = '#c9b48e'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, 24, 0, 7); c.stroke();
      for (const [x, y] of [[90, top + 90], [W - 90, top + 90], [90, top + h - 90], [W - 90, top + h - 90]]) { c.strokeStyle = '#7a8aa0'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 12, 0, 5); c.stroke(); }
    } else {
      c.fillStyle = '#d6cbb6'; c.fillRect(0, top, W, h);
      for (let y = top + 50; y < top + h - 40; y += 90) { c.fillStyle = '#8a6e56'; c.fillRect(0, y, W, 10); c.fillStyle = '#a89070'; c.fillRect(0, y + 16, W, 4); }
    }
    // knotted wool: tiny irregular dots and gentle colour drift, worn a little in the middle
    for (let k = 0; k < 9000; k++) { c.fillStyle = `rgba(${r() < 0.5 ? '40,30,20' : '255,248,235'},${0.04 + r() * 0.06})`; c.fillRect(r() * W, top + r() * h, 2, 2); }
    for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(${r() < 0.6 ? '255,245,225' : '0,0,0'},0.05)`; c.beginPath(); c.ellipse(r() * W, top + r() * h, 30 + r() * 90, 15 + r() * 50, r() * 3, 0, 7); c.fill(); }
    const worn = c.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 300); worn.addColorStop(0, 'rgba(240,230,210,0.12)'); worn.addColorStop(1, 'rgba(240,230,210,0)');
    c.fillStyle = worn; c.fillRect(0, top, W, h);
  });
}

/** How many letter-wall envelope faces there are, and what the 3D model needs to match each one. */
export const WALL_ENVELOPES = 40;
export const WALL_PHOTOS = 4;
export function wallEnvelopeInfo(i: number): { paper: string; back: boolean; seal: string | null } {
  const back = i % 2 === 0;
  return { paper: WALL_PAPERS[i % WALL_PAPERS.length], back, seal: back && i % 6 !== 4 ? SEAL_COLOURS[i % SEAL_COLOURS.length] : null };
}
