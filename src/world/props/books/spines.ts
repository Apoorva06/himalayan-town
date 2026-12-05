/**
 * Shared book library (VR.2, started by the House of Fortune, 4 Dec 2026): the spine atlas. One 2048 × 1024 texture of
 * 64 cells (32 × 2, each 64 × 512 px): 63 hand-designed spines (own work; titles in titles.json are public-domain classics
 * or invented) and one page-edge cell. Painted on a canvas with the shared OFL fonts, baked offline to KTX2 by
 * tools/books/bake_spines.mjs (public/assets/textures/books/spines-atlas.ktx2); the canvas path is the fallback.
 */
import data from './titles.json';

export interface BookTitle { title: string; author: string; style: 'leather' | 'cloth' | 'label' | 'paper' | 'pothi'; colour: string; lang?: string }
export const TITLES = data.titles as BookTitle[];
export const ATLAS = { width: 2048, height: 1024, cols: 32, rows: 2, cellW: 64, cellH: 512, pagesCell: 63, file: 'textures/books/spines-atlas.ktx2' } as const;

/** UV origin and size of a cell (v up; row 0 at the top of the image). */
export function cellUV(cell: number): { u: number; v: number; w: number; h: number } {
  const col = cell % ATLAS.cols, row = Math.floor(cell / ATLAS.cols);
  return { u: col / ATLAS.cols, v: 1 - (row + 1) / ATLAS.rows, w: 1 / ATLAS.cols, h: 1 / ATLAS.rows };
}

function rand(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const BASE = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
const FONTS = [
  { family: 'Books Tiro', url: `${BASE}assets/fonts/tiro-devanagari-hindi/TiroDevanagariHindi-Regular.ttf` },
  { family: 'Books Kalam', url: `${BASE}assets/fonts/kalam/Kalam-Regular.ttf` },
];
export function loadBookFonts(): Promise<boolean[]> {
  return Promise.all(FONTS.map(async (f) => { try { const face = new FontFace(f.family, `url(${f.url})`); await face.load(); document.fonts.add(face); return true; } catch { return false; } }));
}
const SERIF = "'Books Tiro', 'Nirmala UI', serif";
const HAND = "'Books Kalam', 'Nirmala UI', cursive";

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};

/** Paints the whole atlas. */
export function drawSpineAtlas(canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d')!;
  const W = ATLAS.cellW, H = ATLAS.cellH;
  TITLES.slice(0, ATLAS.pagesCell).forEach((b, i) => {
    const x0 = (i % ATLAS.cols) * W, y0 = Math.floor(i / ATLAS.cols) * H, r = rand(i * 97 + 13);
    g.save(); g.translate(x0, y0); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    // ground: the binding colour with a soft vertical sheen and wear
    const grad = g.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, shade(b.colour, 0.62)); grad.addColorStop(0.35, shade(b.colour, 1.08)); grad.addColorStop(0.65, shade(b.colour, 1.0)); grad.addColorStop(1, shade(b.colour, 0.6));
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 260; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,240,220' : '0,0,0'},${r() * 0.06})`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 8); }
    const gilt = '#d4b56a', ink = b.style === 'paper' ? '#2a2018' : '#efe2c4';
    if (b.style === 'leather') {
      for (const y of [70, 120, 392, 442]) { g.fillStyle = shade(b.colour, 0.55); g.fillRect(0, y - 6, W, 12); g.fillStyle = shade(b.colour, 1.25); g.fillRect(0, y - 6, W, 3); g.strokeStyle = gilt; g.lineWidth = 1.5; g.beginPath(); g.moveTo(4, y + 9); g.lineTo(W - 4, y + 9); g.moveTo(4, y - 9); g.lineTo(W - 4, y - 9); g.stroke(); }
      g.fillStyle = gilt; for (const y of [36, 476]) { g.beginPath(); g.arc(W / 2, y, 6, 0, Math.PI * 2); g.fill(); }
    } else if (b.style === 'cloth') {
      g.fillStyle = gilt; g.fillRect(6, 30, W - 12, 3); g.fillRect(6, H - 33, W - 12, 3);
      if (r() < 0.5) { g.fillStyle = shade(b.colour, 0.7); g.fillRect(0, 44, W, 28); }
    } else if (b.style === 'label') {
      g.fillStyle = '#e7d8b6'; g.fillRect(9, 110, W - 18, 290); g.strokeStyle = '#6a4a2a'; g.lineWidth = 2; g.strokeRect(12, 113, W - 24, 284);
    } else if (b.style === 'pothi') {
      // a manuscript wrapped in cloth and tied with a cord
      g.strokeStyle = shade(b.colour, 0.6); g.lineWidth = 2; for (let y = 10; y < H; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 4); g.stroke(); }
      g.fillStyle = '#e9c870'; g.fillRect(0, 240, W, 7); g.fillRect(0, 265, W, 7);
    } else {
      g.fillStyle = shade(b.colour, 0.75); g.fillRect(0, H - 70, W, 70);
    }
    // the title, running down the spine (English convention); Devanagari titles too, in Tiro
    g.save();
    g.translate(W / 2 + 2, b.style === 'label' ? 255 : 250);
    g.rotate(Math.PI / 2);
    const long = b.title.length > 18;
    const size = b.lang === 'hi' ? 30 : long ? 21 : b.title.length > 11 ? 26 : 32;
    const font = b.style === 'paper' && r() < 0.5 ? HAND : SERIF;
    g.font = `400 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (r() < 0.25 && b.lang !== 'hi') g.transform(1, 0, -0.18, 1, 0, 0);   // an italic-like slant on some
    const t = b.style === 'leather' && b.lang !== 'hi' && r() < 0.6 ? b.title.toUpperCase() : b.title;
    g.fillStyle = b.style === 'label' ? '#3a2416' : b.style === 'leather' ? gilt : ink;
    let fit = Math.min(1, (b.style === 'label' ? 270 : 300) / g.measureText(t).width);
    g.save(); g.scale(fit, 1); g.fillText(t, 0, b.author ? -6 : 0); g.restore();
    if (b.author) {
      g.font = `400 ${b.lang === 'hi' ? 17 : 14}px ${SERIF}`;
      fit = Math.min(1, 280 / g.measureText(b.author).width);
      g.globalAlpha = 0.85; g.save(); g.scale(fit, 1); g.fillText(b.author, 0, 20); g.restore(); g.globalAlpha = 1;
    }
    g.restore();
    // worn edges top and bottom
    const edge = g.createLinearGradient(0, 0, 0, H);
    edge.addColorStop(0, 'rgba(0,0,0,0.35)'); edge.addColorStop(0.03, 'rgba(0,0,0,0)'); edge.addColorStop(0.97, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = edge; g.fillRect(0, 0, W, H);
    g.restore();
  });
  // page edges: cream with fine leaf lines (used for the top, bottom and fore-edge)
  const p = ATLAS.pagesCell, px = (p % ATLAS.cols) * W, py = Math.floor(p / ATLAS.cols) * H, r = rand(5);
  g.fillStyle = '#e8dcc0'; g.fillRect(px, py, W, H);
  for (let y = 0; y < H; y += 2) { g.fillStyle = `rgba(120,96,60,${0.08 + r() * 0.12})`; g.fillRect(px, py + y, W, 1); }
}
