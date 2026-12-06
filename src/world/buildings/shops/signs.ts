/**
 * The shops' one 2048 px atlas (own work, painted on a canvas): main boards, blade signs, opening-soon easels, the artisan
 * note, the partner plaque, papier-mâché patterns, tin labels, the pop-up chalkboard, and five framed prints of public-domain
 * Kangra miniatures and Chamba rumals (drawn only at bake time, from assets-src/shops/art; the runtime fallback paints a
 * plain mount). Fonts: the shared OFL Tiro Devanagari Hindi (titles, all Devanagari) and Kalam (handwriting).
 * tools/shops/bake_signs.mjs bakes it to KTX2 after document.fonts.ready; the file name carries a hash of every text, so a
 * changed name in shops.json falls back to the canvas until the bake is re-run.
 */
import { SHOPS, SHOP_TEXT, signKey, signTexts, type ShopDef } from '../../config/shops';

const BASE = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
const FONTS = [
  { family: 'Shops Tiro', url: `${BASE}assets/fonts/tiro-devanagari-hindi/TiroDevanagariHindi-Regular.ttf` },
  { family: 'Shops Kalam', url: `${BASE}assets/fonts/kalam/Kalam-Regular.ttf` },
  { family: 'Shops Kalam Bold', url: `${BASE}assets/fonts/kalam/Kalam-Bold.ttf` },
];
const SERIF = "'Shops Tiro', 'Nirmala UI', 'Mangal', Georgia, serif";
const HAND = "'Shops Kalam', 'Segoe Print', cursive";
const HAND_BOLD = "'Shops Kalam Bold', 'Shops Kalam', 'Segoe Print', cursive";

/** Bump when the drawing code changes, so an old bake is not used. */
export const ATLAS_VERSION = 5;
export const ATLAS_SIZE = 2048;
export const atlasKey = () => signKey([...signTexts(), `v${ATLAS_VERSION}`]);
export const atlasFile = () => `textures/shops/signs-atlas-${atlasKey()}.ktx2`;
export const ART_FILES = ['kangra-ragini-telangi', 'kangra-sansar-chand', 'guler-govardhan-chand', 'chamba-rumal-met', 'chamba-rumal-gopis'];

export async function loadShopFonts(): Promise<boolean[]> {
  const ok = await Promise.all(FONTS.map(async (f) => {
    try { const face = new FontFace(f.family, `url(${f.url})`); await face.load(); document.fonts.add(face); return true; } catch { return false; }
  }));
  await document.fonts.ready;   // Devanagari conjuncts shape with the loaded faces only once they are ready
  return ok;
}

/* ---------- regions (pixels: x, y, w, h; y down) ---------- */

export const REGIONS: Record<string, [number, number, number, number]> = {};
SHOPS.forEach((s, i) => {
  REGIONS[`main:${s.id}`] = [(i % 2) * 1024, Math.floor(i / 2) * 256, 1024, 256];
  REGIONS[`blade:${s.id}`] = [i * 340, 776, 320, 320];
  REGIONS[`easel:${s.id}`] = [i * 340, 1104, 336, 448];
});
Object.assign(REGIONS, {
  note: [0, 1560, 288, 288],
  partner: [0, 1856, 288, 144],
  'pm:0': [296, 1560, 256, 256], 'pm:1': [560, 1560, 256, 256], 'pm:2': [824, 1560, 256, 256],
  'label:kahwa': [296, 1824, 256, 160], 'label:saffron': [560, 1824, 256, 160], 'label:tea': [824, 1824, 256, 160],
  chalk: [1088, 1816, 384, 224],
  'plate:pm': [1480, 1816, 224, 224],
  gifts: [1712, 1816, 320, 224],
  'chest:0': [296, 1988, 256, 58], 'chest:1': [558, 1988, 256, 58], 'chest:2': [820, 1988, 256, 58],
});
ART_FILES.forEach((_, i) => { REGIONS[`print:${i}`] = [1088 + i * 192, 1560, 188, 248]; });

/** UV rect [u0, v0, u1, v1] of a region (three.js v up; the KTX2 bake uses --lower_left_maps_to_s0t0). */
export function regionUV(name: string, inset = 0): [number, number, number, number] {
  const r = REGIONS[name];
  if (!r) throw new Error(`no atlas region ${name}`);
  const [x, y, w, h] = r, S = ATLAS_SIZE;
  return [(x + inset) / S, 1 - (y + h - inset) / S, (x + w - inset) / S, 1 - (y + inset) / S];
}

/* ---------- painting helpers ---------- */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const INK = { cream: '#efe4cc', gold: '#c9a24a', green: '#2f4a36', red: '#7a2a24', walnut: '#4a3022', maroon: '#6b2a22', pink: '#d99aa0', amber: '#e3a54a', chalk: '#e8e6dc' };

/** Painted board: base colour, brush streaks along the grain, worn edges, a soft vignette. */
function board(g: CanvasRenderingContext2D, w: number, h: number, base: string, seed: number, wear = 0.25) {
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < h; i += 2) {
    g.fillStyle = `rgba(${r() < 0.5 ? '255,240,220' : '20,10,5'},${0.03 + r() * 0.05})`;
    g.fillRect(0, i + Math.sin(i * 0.21) * 1.2, w, 1 + r() * 1.4);
  }
  // worn paint at the edges and a few chips showing the wood below
  for (let i = 0; i < 160 * wear * (w / 512); i++) {
    const edge = r() < 0.5, x = edge ? (r() < 0.5 ? r() * 14 : w - r() * 14) : r() * w, y = edge ? r() * h : (r() < 0.5 ? r() * 10 : h - r() * 10);
    g.fillStyle = `rgba(90,60,38,${0.25 + r() * 0.4})`; g.fillRect(x, y, 2 + r() * 7, 1 + r() * 4);
  }
  const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.32)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
}

function woodGrain(g: CanvasRenderingContext2D, w: number, h: number, base: string, seed: number) {
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < h; i += 2) {
    g.fillStyle = `rgba(20,10,4,${Math.abs(Math.sin(i * 0.045 + r()) * 0.12 * r())})`;
    g.fillRect(0, i + Math.sin(i * 0.3) * 1.5, w, 1 + r() * 1.5);
  }
  for (let k = 0; k < 3; k++) {
    const x = r() * w, y = r() * h, rr = 5 + r() * 8;
    g.strokeStyle = 'rgba(25,12,5,0.22)';
    for (let j = 1; j < 4; j++) { g.beginPath(); g.ellipse(x, y, rr * j * 1.6, rr * j * 0.5, 0, 0, Math.PI * 2); g.stroke(); }
  }
}

function frameLine(g: CanvasRenderingContext2D, w: number, h: number, inset: number, colour: string, line = 4) {
  g.strokeStyle = colour; g.lineWidth = line;
  g.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  g.lineWidth = Math.max(1, line / 3);
  g.strokeRect(inset + line * 2.2, inset + line * 2.2, w - (inset + line * 2.2) * 2, h - (inset + line * 2.2) * 2);
}

/** Text fitted to a width (scaled down, never up), with an optional painted shadow or carved relief. */
function fitText(g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, size: number, family: string, colour: string, mode: 'paint' | 'carve' | 'flat' = 'paint', weight = 400) {
  g.font = `${weight} ${size}px ${family}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const k = Math.min(1, maxW / Math.max(1, g.measureText(s).width));
  g.save(); g.translate(x, y); g.scale(k, 1);
  if (mode === 'carve') {   // relief: dark cut on the upper left, light catch on the lower right
    g.fillStyle = 'rgba(15,8,3,0.75)'; g.fillText(s, -2, -2);
    g.fillStyle = 'rgba(255,230,190,0.35)'; g.fillText(s, 2, 2);
  } else if (mode === 'paint') { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillText(s, 2, 2); }
  g.fillStyle = colour; g.fillText(s, 0, 0);
  g.restore();
}

/** A small five-petal flower (Kashmiri painted motif). */
function flower(g: CanvasRenderingContext2D, x: number, y: number, r: number, petal: string, centre: string, rot = 0) {
  g.fillStyle = petal;
  for (let i = 0; i < 5; i++) {
    const a = rot + (i * Math.PI * 2) / 5;
    g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.55, r * 0.32, a, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = centre; g.beginPath(); g.arc(x, y, r * 0.28, 0, Math.PI * 2); g.fill();
}

function leaf(g: CanvasRenderingContext2D, x: number, y: number, len: number, a: number, colour: string) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = colour;
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -len * 0.35, len, 0); g.quadraticCurveTo(len * 0.5, len * 0.35, 0, 0); g.fill();
  g.restore();
}

/** Corner vine: a curl with leaves and a flower, the painted signboard ornament. */
function cornerVine(g: CanvasRenderingContext2D, x: number, y: number, s: number, flip: number, colour: string, bloom: string, seed: number) {
  const r = rng(seed);
  g.save(); g.translate(x, y); g.scale(flip * s, s);
  g.strokeStyle = colour; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(30, -10, 50, 20, 80, 8); g.stroke();
  for (let i = 0; i < 4; i++) leaf(g, 15 + i * 18, (i % 2 ? 6 : -4) + Math.sin(i) * 3, 16, (i % 2 ? 0.7 : -0.7) + r() * 0.3, colour);
  flower(g, 84, 8, 12, bloom, INK.gold, r());
  g.restore();
}

/** The paisley (boteh), the Kashmiri shawl emblem. */
function paisley(g: CanvasRenderingContext2D, x: number, y: number, s: number, fill: string, line: string) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = fill; g.strokeStyle = line; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 40); g.bezierCurveTo(-45, 35, -45, -25, 0, -30); g.bezierCurveTo(30, -32, 34, -55, 22, -62); g.bezierCurveTo(50, -50, 45, 30, 0, 40);
  g.fill(); g.stroke();
  for (let i = 0; i < 3; i++) flower(g, -8 + i * 6, 15 - i * 16, 7, line, fill, i);
  g.restore();
}

/** Small painted emblem per theme (blade signs and easels). */
function emblem(g: CanvasRenderingContext2D, theme: ShopDef['theme'], x: number, y: number, s: number, ink: string, accent: string) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineWidth = 4; g.strokeStyle = ink; g.fillStyle = accent;
  switch (theme) {
    case 'pashmina': paisley(g, 0, 0, 0.9, accent, ink); break;
    case 'papier_mache': {
      g.beginPath(); g.moveTo(0, -58); g.lineTo(0, -36); g.stroke();
      g.fillStyle = ink; g.fillRect(-9, -38, 18, 10);
      g.fillStyle = accent; g.beginPath(); g.arc(0, 0, 32, 0, Math.PI * 2); g.fill(); g.stroke();
      flower(g, 0, 0, 14, ink, accent); flower(g, -16, 14, 7, INK.cream, ink); flower(g, 17, -12, 7, INK.cream, ink);
      break;
    }
    case 'kahwa': {
      g.beginPath(); g.moveTo(-34, -10); g.lineTo(34, -10); g.quadraticCurveTo(30, 34, 0, 36); g.quadraticCurveTo(-30, 34, -34, -10); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(0, 42, 44, 7, 0, 0, Math.PI * 2); g.stroke();
      for (const dx of [-14, 0, 14]) { g.beginPath(); g.moveTo(dx, -20); g.bezierCurveTo(dx - 10, -34, dx + 10, -42, dx, -58); g.stroke(); }
      break;
    }
    case 'woollens': {
      g.beginPath(); g.moveTo(-42, 18); g.lineTo(-38, -22); g.quadraticCurveTo(0, -40, 38, -22); g.lineTo(42, 18); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = ink; g.fillRect(-42, 0, 84, 18);
      for (let i = 0; i < 7; i++) { g.fillStyle = [INK.amber, INK.pink, INK.cream, '#3f7a5a'][i % 4]; g.fillRect(-38 + i * 11, 4, 8, 10); }
      break;
    }
    case 'crochet': {
      leaf(g, -8, 20, 40, 2.4, '#8aa078'); leaf(g, 8, 20, 40, 0.7, '#8aa078');
      crochetRose(g, 0, -6, 30, accent); crochetRose(g, -34, 16, 16, '#efc4c4'); crochetRose(g, 34, 16, 16, '#9fb8d0');
      break;
    }
    case 'popup': {
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; leaf(g, 0, 0, 44, a, i % 2 ? accent : ink); }
      g.fillStyle = INK.cream; g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.fill();
      break;
    }
  }
  g.restore();
}

/** A crochet rosette: a spiral of stitches in rose, with a lighter edge (the Everlasting Garden motif). */
function crochetRose(g: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string) {
  g.save(); g.translate(x, y);
  g.fillStyle = colour; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,245,240,0.75)'; g.lineWidth = Math.max(1.5, r / 9);
  g.beginPath();
  for (let a = 0; a < Math.PI * 6; a += 0.2) { const rr = (a / (Math.PI * 6)) * r * 0.92; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.stroke();
  g.strokeStyle = 'rgba(90,40,40,0.35)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
  g.restore();
}

/** Short names for the blade signs: the part before ' & ' or ',' (Pashmina, Papier-mâché, Kahwa...). */
export function shortName(s: ShopDef): { en: string; hi: string } {
  const cut = (t: string, seps: string[]) => seps.reduce((acc, sep) => acc.split(sep)[0], t).trim();
  return { en: cut(s.name.en, [' & ', ',']), hi: cut(s.name.hi, [' और ', ',']) };
}

const STYLE: Record<ShopDef['style']['sign'], { base: string; ink: string; accent: string; bloom: string; mode: 'paint' | 'carve' }> = {
  // tea: forest green, saffron lettering
  'painted-green': { base: '#2c4734', ink: '#efc36a', accent: '#c9a24a', bloom: '#e09a2a', mode: 'paint' },
  // woollens: mountain red, mustard lettering, slate-blue flowers
  'painted-red': { base: '#8e322c', ink: '#f0c860', accent: '#e0b04a', bloom: '#9ab0c8', mode: 'paint' },
  // pashmina: ivory, burgundy lettering, antique gold
  'painted-ivory': { base: '#efe6d4', ink: '#6e2a34', accent: '#b8903e', bloom: '#8a3a44', mode: 'paint' },
  // Kashmiri crafts: deep turquoise, gold lettering, crimson flowers
  'painted-turquoise': { base: '#1f6a72', ink: '#f2d27a', accent: '#e0b44a', bloom: '#c0363a', mode: 'paint' },
  // pop-up: terracotta and linen
  'painted-terracotta': { base: '#b0603f', ink: '#f2e6d0', accent: '#e8d6b4', bloom: '#7f8456', mode: 'paint' },
  'painted-cream': { base: '#e6d8b8', ink: INK.maroon, accent: INK.green, bloom: '#b8443a', mode: 'paint' },
  'carved-walnut': { base: '#5a3a26', ink: '#efdcb8', accent: '#c79a52', bloom: '#d9a06a', mode: 'carve' },
  // the Everlasting Garden: warm white board, rose script, sage vines, crochet rosettes
  'painted-pastel': { base: '#f1e8dc', ink: '#a8505e', accent: '#7f9670', bloom: '#d88a98', mode: 'paint' },
};

/* ---------- the atlas ---------- */

export function drawAtlas(canvas: HTMLCanvasElement, art: (HTMLImageElement | null)[] = []): void {
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#3a2a20'; g.fillRect(0, 0, canvas.width, canvas.height);
  const within = (name: string, fn: (w: number, h: number) => void) => {
    const [x, y, w, h] = REGIONS[name];
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(w, h); g.restore();
  };
  const T = SHOP_TEXT;

  SHOPS.forEach((s, i) => {
    const st = STYLE[s.style.sign], seed = s.style.seed;
    within(`main:${s.id}`, (w, h) => {
      if (st.mode === 'carve') woodGrain(g, w, h, st.base, seed); else board(g, w, h, st.base, seed);
      frameLine(g, w, h, 12, st.accent, 5);
      cornerVine(g, 34, 40, 0.9, 1, st.accent, st.bloom, seed); cornerVine(g, w - 34, 40, 0.9, -1, st.accent, st.bloom, seed + 1);
      cornerVine(g, 34, h - 40, 0.9, 1, st.accent, st.bloom, seed + 2); cornerVine(g, w - 34, h - 40, 0.9, -1, st.accent, st.bloom, seed + 3);
      const pastel = s.style.sign === 'painted-pastel';
      if (pastel) for (const [rx, ry, rr, c] of [[120, 128, 34, '#d88a98'], [76, 96, 18, '#9fb8d0'], [86, 172, 16, '#efc4c4'], [w - 120, 128, 34, '#d88a98'], [w - 76, 96, 18, '#efc4c4'], [w - 86, 172, 16, '#bba6c8']] as [number, number, number, string][]) crochetRose(g, rx, ry, rr, c);
      fitText(g, s.name.en, w / 2, pastel ? 104 : 98, w - (pastel ? 330 : 280), pastel ? 96 : 88, pastel ? HAND_BOLD : SERIF, st.ink, pastel ? 'flat' : st.mode, pastel ? 700 : 600);
      fitText(g, s.name.hi, w / 2, 192, w - 300, 62, SERIF, st.accent === INK.green ? INK.green : st.accent, st.mode);
    });
    within(`blade:${s.id}`, (w, h) => {
      if (st.mode === 'carve') woodGrain(g, w, h, st.base, seed + 9); else board(g, w, h, st.base, seed + 9, 0.4);
      frameLine(g, w, h, 10, st.accent, 4);
      emblem(g, s.theme, w / 2, 112, 1.05, st.ink, st.mode === 'carve' ? '#8a5a3a' : st.bloom);
      const sn = shortName(s);
      fitText(g, sn.hi, w / 2, 218, w - 50, 50, SERIF, st.accent === INK.green ? INK.green : st.accent, st.mode);
      fitText(g, sn.en, w / 2, 272, w - 50, 40, SERIF, st.ink, st.mode, 600);
    });
    within(`easel:${s.id}`, (w, h) => {
      board(g, w, h, '#e9dfc6', seed + 17, 0.3);
      g.strokeStyle = INK.green; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24);
      for (const [fx, fy] of [[30, 30], [w - 30, 30], [30, h - 30], [w - 30, h - 30]]) flower(g, fx, fy, 13, '#c0574a', INK.gold, fx);
      fitText(g, T.openingSoon.en, w / 2, 70, w - 70, 54, HAND_BOLD, '#8a2b22', 'flat', 700);
      fitText(g, T.openingSoon.hi, w / 2, 128, w - 80, 46, SERIF, '#8a2b22', 'flat');
      g.strokeStyle = 'rgba(47,74,54,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(60, 162); g.quadraticCurveTo(w / 2, 172, w - 60, 160); g.stroke();
      emblem(g, s.theme, w / 2, 222, 0.6, INK.green, '#d9a0a0');
      fitText(g, s.name.en, w / 2, 300, w - 50, 36, HAND_BOLD, INK.green, 'flat', 700);
      fitText(g, s.name.hi, w / 2, 344, w - 50, 32, SERIF, INK.green, 'flat');
      fitText(g, s.tagline.en, w / 2, 392, w - 60, 24, HAND, '#5a4030', 'flat');
    });
    void i;
  });

  within('note', (w, h) => {
    board(g, w, h, '#efe6d0', 71, 0.1);
    const r = rng(5);
    for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(120,90,50,${r() * 0.06})`; g.fillRect(r() * w, r() * h, 2 + r() * 5, 2 + r() * 5); }
    g.fillStyle = '#9a3a2e'; g.beginPath(); g.arc(w / 2, 18, 8, 0, Math.PI * 2); g.fill();   // the pin
    fitText(g, T.artisan.en, w / 2, 62, w - 30, 34, HAND_BOLD, INK.green, 'flat', 700);
    fitText(g, T.artisan.hi, w / 2, 106, w - 40, 30, SERIF, INK.maroon, 'flat');
    g.font = `400 22px ${HAND}`; wrap(g, T.artisan.line, w / 2, 148, w - 40, 26, '#4a3a2a');
    g.setLineDash([6, 5]); g.strokeStyle = '#6b5a44'; g.lineWidth = 2; g.strokeRect(w / 2 - 44, 192, 88, 80); g.setLineDash([]);
    fitText(g, 'link soon', w / 2, 232, 80, 18, HAND, '#6b5a44', 'flat');
  });
  within('partner', (w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#c9a35a'); grad.addColorStop(0.5, '#a9823e'); grad.addColorStop(1, '#7d5e2a');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    frameLine(g, w, h, 8, '#5a4220', 3);
    fitText(g, `${T.partner.en}  ↗`, w / 2, 54, w - 40, 38, SERIF, '#2e2010', 'carve', 600);
    fitText(g, T.partner.hi, w / 2, 102, w - 40, 32, SERIF, '#2e2010', 'carve');
  });

  // papier-mâché lacquer patterns: dense flowers and leaves on red, green and ivory, outlined in gold
  // turquoise, royal blue and crimson grounds (the Kashmiri crafts palette), gold outlines
  const PM = [{ base: '#1f6f78', petal: ['#f0d27a', '#e8e0cc', '#c0363a'], leaf: '#8ab070' }, { base: '#22407e', petal: ['#e8b05a', '#e48a8a', '#f3e0b8'], leaf: '#6f9a6a' }, { base: '#9a2626', petal: ['#f0d27a', '#7fc0c4', '#f3e0b8'], leaf: '#4f7a3a' }];
  PM.forEach((p, k) => within(`pm:${k}`, (w, h) => {
    const r = rng(100 + k);
    g.fillStyle = p.base; g.fillRect(0, 0, w, h);
    for (let n = 0; n < 34; n++) {
      const x = r() * w, y = r() * h;
      g.strokeStyle = INK.gold; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 18, y - 14, x + 30, y + 10, x + 44, y - 4); g.stroke();
      leaf(g, x + 10, y - 4, 14, -0.6 + r(), p.leaf); leaf(g, x + 28, y + 2, 12, 0.6 + r(), p.leaf);
    }
    for (let n = 0; n < 46; n++) {
      const x = r() * w, y = r() * h, rr = 6 + r() * 9;
      g.fillStyle = INK.gold; g.beginPath(); g.arc(x, y, rr + 1.5, 0, Math.PI * 2); g.fill();
      flower(g, x, y, rr, p.petal[n % 3], INK.gold, r() * 6);
    }
    // the lacquer: a faint warm sheen band
    const sh = g.createLinearGradient(0, 0, w, h); sh.addColorStop(0, 'rgba(255,240,200,0.0)'); sh.addColorStop(0.5, 'rgba(255,240,200,0.08)'); sh.addColorStop(1, 'rgba(255,240,200,0.0)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
  }));

  const LABELS: Record<string, { base: string; ink: string; en: string; hi: string }> = {
    kahwa: { base: '#2c4a36', ink: '#e8cf8a', en: 'Kashmiri Kahwa', hi: 'कहवा' },
    saffron: { base: '#8a2a20', ink: '#f2d58a', en: 'Kesar · Saffron', hi: 'केसर' },
    tea: { base: '#e6d8b8', ink: '#2c4a36', en: 'Kangra Tea', hi: 'कांगड़ा चाय' },
  };
  for (const [k, l] of Object.entries(LABELS)) within(`label:${k}`, (w, h) => {
    board(g, w, h, l.base, k.length * 13, 0.05);
    frameLine(g, w, h, 8, l.ink, 3);
    flower(g, 30, h / 2, 12, l.ink, l.base); flower(g, w - 30, h / 2, 12, l.ink, l.base);
    fitText(g, l.en, w / 2, 58, w - 90, 32, SERIF, l.ink, 'flat', 600);
    fitText(g, l.hi, w / 2, 106, w - 90, 34, SERIF, l.ink, 'flat');
  });

  within('chalk', (w, h) => {
    g.fillStyle = '#2a2f2c'; g.fillRect(0, 0, w, h);
    const r = rng(9);
    for (let n = 0; n < 300; n++) { g.fillStyle = `rgba(255,255,255,${r() * 0.04})`; g.fillRect(r() * w, r() * h, 4 + r() * 20, 1 + r() * 2); }
    g.strokeStyle = '#6b4a2e'; g.lineWidth = 14; g.strokeRect(0, 0, w, h);
    const pop = SHOPS.find((s) => s.popup)?.popup;
    fitText(g, pop?.maker.en ?? '', w / 2, 62, w - 50, 30, HAND_BOLD, INK.chalk, 'flat', 700);
    fitText(g, pop?.maker.hi ?? '', w / 2, 112, w - 50, 30, SERIF, INK.chalk, 'flat');
    fitText(g, `${pop?.featured.en ?? ''} · ${pop?.event ?? ''}`, w / 2, 168, w - 40, 24, HAND, '#f0c890', 'flat');
  });
  ['Kashmiri Kahwa · कहवा', 'Rose petals · गुलाब', 'Kangra green · कांगड़ा'].forEach((t, i) => within(`chest:${i}`, (w, h) => {
    board(g, w, h, '#e8dcc0', 200 + i, 0.05);
    fitText(g, t, w / 2, h / 2 + 2, w - 24, 30, HAND_BOLD, '#4a3020', 'flat', 700);
  }));
  within('gifts', (w, h) => {   // the Everlasting Garden's personalised-gifts card
    board(g, w, h, '#f4ece2', 91, 0.08);
    g.strokeStyle = '#7f9670'; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20);
    crochetRose(g, 40, 44, 18, '#d88a98'); crochetRose(g, w - 40, 44, 18, '#9fb8d0');
    fitText(g, 'Personalised gifts', w / 2, 92, w - 60, 38, HAND_BOLD, '#a8505e', 'flat', 700);
    fitText(g, 'नाम के साथ उपहार', w / 2, 142, w - 60, 32, SERIF, '#5a6a4a', 'flat');
    fitText(g, 'a name, a date, a flower', w / 2, 186, w - 60, 24, HAND, '#6b5a44', 'flat');
  });
  within('plate:pm', (w, h) => {   // a papier-mâché plate face: medallion and border
    g.fillStyle = '#21402f'; g.fillRect(0, 0, w, h);
    const r = rng(77);
    g.strokeStyle = INK.gold; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 10, 0, Math.PI * 2); g.stroke();
    for (let n = 0; n < 24; n++) { const a = (n * Math.PI * 2) / 24; flower(g, w / 2 + Math.cos(a) * (w / 2 - 28), h / 2 + Math.sin(a) * (w / 2 - 28), 8, n % 2 ? INK.pink : '#e8b05a', INK.gold, r()); }
    g.fillStyle = '#7e2620'; g.beginPath(); g.arc(w / 2, h / 2, w / 4, 0, Math.PI * 2); g.fill();
    flower(g, w / 2, h / 2, 30, '#f3e0b8', INK.gold);
  });

  ART_FILES.forEach((_, k) => within(`print:${k}`, (w, h) => {
    g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, h);   // the mount
    const img = art[k], m = 18;
    if (img && img.width) {
      // cover the window, centred
      const k2 = Math.max((w - 2 * m) / img.width, (h - 2 * m) / img.height), iw = img.width * k2, ih = img.height * k2;
      g.save(); g.beginPath(); g.rect(m, m, w - 2 * m, h - 2 * m); g.clip();
      g.drawImage(img, m + (w - 2 * m - iw) / 2, m + (h - 2 * m - ih) / 2, iw, ih); g.restore();
    } else {
      const grad = g.createLinearGradient(0, m, 0, h - m); grad.addColorStop(0, '#d9c49a'); grad.addColorStop(1, '#a8865a');
      g.fillStyle = grad; g.fillRect(m, m, w - 2 * m, h - 2 * m);
      g.fillStyle = '#3f6a3a'; g.beginPath(); g.arc(w / 2, h * 0.45, 30, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = '#8a6a3a'; g.lineWidth = 2; g.strokeRect(m - 3, m - 3, w - 2 * m + 6, h - 2 * m + 6);
  }));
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

/** Bake entry (tools/shops/bake_signs.mjs): fonts ready, the public-domain art loaded, the atlas as a PNG data URL. */
export async function bakeAtlasPNG(): Promise<{ png: string; key: string; fonts: boolean[]; art: number }> {
  const fonts = await loadShopFonts();
  const art = await Promise.all(ART_FILES.map((f) => new Promise<HTMLImageElement | null>((res) => {
    const img = new Image(); img.onload = () => res(img); img.onerror = () => res(null); img.src = `${BASE}assets-src/shops/art/${f}.jpg`;
  })));
  const c = document.createElement('canvas'); c.width = c.height = ATLAS_SIZE;
  drawAtlas(c, art);
  return { png: c.toDataURL('image/png'), key: atlasKey(), fonts, art: art.filter(Boolean).length };
}
