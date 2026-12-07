/**
 * Small carved deodar boards for the square's trees ("Christmas Tree"; "Wishing Tree · मन्नत का पेड़"), lettered in
 * Kalam (OFL, correct Devanagari shaping by the browser). Painted once on a canvas as carved deodar (grooved letters with a lit lower lip
 * and a shadowed upper edge, a carved border and small blossoms), then baked to a shipped JPEG by the preview's capture
 * tool, so the town loads a plain texture and never the font.
 */
import * as THREE from 'three';
import { rng } from '../../ritual/logic';

export const SIGN_PX: [number, number] = [1024, 512];

async function kalam(): Promise<string> {
  const family = 'KalamSign';
  if (![...document.fonts].some((f) => f.family === family)) {
    const face = new FontFace(family, `url(${import.meta.env.BASE_URL}assets/fonts/kalam/Kalam-Regular.ttf)`);
    document.fonts.add(await face.load());
  }
  return family;
}

/** Paint the carved board. Returns the canvas (the capture tool saves it as the shipped JPEG). */
export async function paintSign(lines: string[]): Promise<HTMLCanvasElement> {
  const font = await kalam();
  const [W, H] = SIGN_PX;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const r = rng(77);
  // deodar board: warm honey-brown with long grain and a few knots, darker towards the weathered edges
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#8a5d36'); base.addColorStop(0.5, '#9b6a3f'); base.addColorStop(1, '#7a4f2d');
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    const y = r() * H, amp = 2 + r() * 6;
    g.strokeStyle = r() < 0.5 ? 'rgba(60,34,16,0.28)' : 'rgba(190,140,90,0.16)'; g.lineWidth = 0.8 + r() * 2.2;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x * 0.006 + i) * amp + (r() - 0.5) * 1.5);
    g.stroke();
  }
  for (let k = 0; k < 2; k++) {
    const kx = 120 + r() * (W - 240), ky = 60 + r() * (H - 120);
    for (let i = 0; i < 6; i++) { g.strokeStyle = `rgba(55,30,14,${0.35 - i * 0.05})`; g.lineWidth = 2; g.beginPath(); g.ellipse(kx, ky, 10 + i * 7, 5 + i * 3, 0, 0, Math.PI * 2); g.stroke(); }
  }
  const edge = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.62);
  edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(30,16,6,0.45)');
  g.fillStyle = edge; g.fillRect(0, 0, W, H);

  /** A carved groove: dark floor, lit lower lip, shadowed upper edge. */
  const carve = (draw: (ctx: CanvasRenderingContext2D) => void) => {
    g.save(); g.translate(2.5, 3); g.fillStyle = 'rgba(255,220,170,0.38)'; g.strokeStyle = 'rgba(255,220,170,0.38)'; draw(g); g.restore();
    g.save(); g.translate(-1.5, -2); g.fillStyle = 'rgba(20,10,4,0.75)'; g.strokeStyle = 'rgba(20,10,4,0.75)'; draw(g); g.restore();
    g.save(); g.fillStyle = '#3e2412'; g.strokeStyle = '#3e2412'; draw(g); g.restore();
  };
  // carved border with rounded corners and small five-petal blossoms at the corners
  carve((ctx) => { ctx.lineWidth = 5; ctx.beginPath(); ctx.roundRect(26, 24, W - 52, H - 48, 22); ctx.stroke(); });
  for (const [x, y] of [[62, 60], [W - 62, 60], [62, H - 60], [W - 62, H - 60]]) {
    carve((ctx) => { for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 9, y + Math.sin(a) * 9, 8, 4.5, a, 0, Math.PI * 2); ctx.fill(); } });
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (lines.length === 1) {
    carve((ctx) => { ctx.font = `700 150px ${font}`; ctx.fillText(lines[0], W / 2, H * 0.55); });
  } else {
    carve((ctx) => { ctx.font = `700 112px ${font}`; ctx.fillText(lines[0], W / 2, H * 0.36); });
    carve((ctx) => { ctx.font = `400 104px ${font}`; ctx.fillText(lines[1], W / 2, H * 0.7); });
    // the separating dot of "Wishing Tree · मन्नत का पेड़" as a small carved leaf on each side
    carve((ctx) => { for (const x of [W * 0.16, W * 0.84]) { ctx.beginPath(); ctx.ellipse(x, H * 0.53, 16, 6, 0.4, 0, Math.PI * 2); ctx.fill(); } });
  }
  return c;
}

/** The baked texture (shipped JPEG); if it is missing (before the first bake), paint it at runtime instead. */
export async function loadSignTexture(texture: string, lines: string[]): Promise<THREE.Texture> {
  const url = `${import.meta.env.BASE_URL}assets/${texture}`;
  try {
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  } catch {
    const t = new THREE.CanvasTexture(await paintSign(lines));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
}
