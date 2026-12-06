/**
 * Small textures drawn in code (own work): the lantern glow and its warm pool on the snow, a boot print, the ground tone
 * (trodden snow, the entrance path, soft contact shadows under seats and trees) and the sign's carved lettering.
 */
import * as THREE from 'three';
import { seeded } from '../../seeded';
import type { GardenConfig, ResolvedGarden } from '../../config/whisperingGarden';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Radial falloff (white, alpha): the glow sprite and the light pool share it, tinted by colour. */
export function radialTexture(power = 2): THREE.CanvasTexture {
  const n = 128, [c, g] = canvas(n, n), img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.min(1, Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2));
    const a = Math.pow(1 - d, power);
    img.data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
  }
  g.putImageData(img, 0, 0);
  return tex(c, false);
}

/** A soft boot print (toe up), alpha only: compressed snow reads as a blue-grey shadow. */
export function footprintTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(64, 160);
  g.filter = 'blur(3px)';
  g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(32, 52, 21, 38, 0.05, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(33, 120, 16, 22, 0, 0, Math.PI * 2); g.fill();
  return tex(c, false);
}

export const GROUND = { cx: 0, cz: -3.4, w: 22, d: 17, px: 1024 };

/** Ground tone in the local frame: trodden snow in the circle and along the entrance, contact shadows, darker under trees. */
export function groundTexture(gd: ResolvedGarden, cfg: GardenConfig): THREE.CanvasTexture {
  const { cx, cz, w, d, px } = GROUND, ppm = px / w, H = Math.round(d * ppm);
  const [c, g] = canvas(px, H);
  const X = (x: number) => (x - (cx - w / 2)) * ppm, Z = (z: number) => (z - (cz - d / 2)) * ppm;
  const blob = (x: number, z: number, rx: number, rz: number, rgba: string, rot = 0, blur = 10) => {
    g.save(); g.filter = `blur(${blur}px)`; g.fillStyle = rgba;
    g.beginPath(); g.ellipse(X(x), Z(z), rx * ppm, rz * ppm, rot, 0, Math.PI * 2); g.fill(); g.restore();
  };
  const r = seeded(17);
  if (cfg.ground.trodden) {
  // trodden snow: a loose ring where people walk to their seats, not a clean disc
    for (let i = 0; i < 40; i++) {
      const a = r() * Math.PI * 2, rr = 1.5 + r() * 2.6;
      blob(0.1 + Math.sin(a) * rr, -3.6 + Math.cos(a) * rr * 0.75, 0.5 + r() * 0.7, 0.4 + r() * 0.5, 'rgba(96,92,100,0.07)', r() * 3, 14);
    }
    // the entrance path, trodden from the upper path to the circle
    const e = cfg.entrance;
    g.save(); g.filter = 'blur(12px)'; g.strokeStyle = 'rgba(98,92,96,0.2)'; g.lineWidth = e.width * ppm; g.lineCap = 'round';
    g.beginPath(); g.moveTo(X(e.from[0]), Z(e.from[1])); g.quadraticCurveTo(X(e.via[0]), Z(e.via[1]), X(e.to[0]), Z(e.to[1])); g.stroke(); g.restore();
  }
  // contact shadows: tight and dark under each seat, wider and soft under the trees
  for (const s of gd.seats) {
    const rot = -s.rot * Math.PI / 180;
    if (s.kind === 'stone_seat') blob(s.x, s.z, (s.size?.[0] ?? 0.6) * 0.62, (s.size?.[2] ?? 0.5) * 0.62, 'rgba(40,48,70,0.55)', rot, 7);
    else blob(s.x, s.z, (s.length ?? 1.5) * 0.55, 0.38, 'rgba(40,48,70,0.42)', rot, 9);
  }
  blob(gd.storyteller.x, gd.storyteller.z, 0.4, 0.36, 'rgba(40,48,70,0.45)', 0, 7);
  blob(cfg.teaStone.x, cfg.teaStone.z, 0.32, 0.28, 'rgba(40,48,70,0.5)', 0, 6);
  for (const p of gd.plants) {
    if (/^(chinar|willow|cherry)_/.test(p.item)) blob(p.x, p.z, 1.3 * (p.scale ?? 1), 1.3 * (p.scale ?? 1), 'rgba(60,58,66,0.16)', 0, 18);
    else if (/^(deodar|bluepine)_/.test(p.item)) {
      // thinner snow under the canopy: needle litter and dark earth showing through in patches
      const k = p.scale ?? 1;
      blob(p.x, p.z, 2.2 * k, 2.2 * k, 'rgba(70,72,85,0.18)', 0, 26);
      for (let i = 0; i < 9; i++) { const a = r() * Math.PI * 2, d = r() * 1.5 * k; blob(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, 0.25 + r() * 0.45, 0.2 + r() * 0.35, `rgba(${88 + Math.round(r() * 20)},70,52,${(0.28 + r() * 0.2).toFixed(2)})`, r() * 3, 6); }
    }
    else if (/^(sarcococca|shrub)_/.test(p.item)) blob(p.x, p.z, 0.6, 0.55, 'rgba(45,55,80,0.35)', 0, 10);
  }
  // a shadow line along the stone edge's foot
  const ed = cfg.edge;
  g.save(); g.filter = 'blur(6px)'; g.strokeStyle = 'rgba(40,48,72,0.45)'; g.lineWidth = (ed.width + 0.15) * ppm;
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (ed.fromDeg + (i / 40) * (ed.toDeg - ed.fromDeg)) * Math.PI / 180;
    const x = X(ed.centre[0] + ed.radius * Math.sin(a)), z = Z(ed.centre[1] + ed.radius * Math.cos(a));
    if (i) g.lineTo(x, z); else g.moveTo(x, z);
  }
  g.stroke(); g.restore();
  return tex(c);
}

/** Sign lettering, carved into the board: dark cut with a light lower lip (alpha elsewhere). Used by the bake tool. */
/** Power-of-two texture (1024 x 512); the design is drawn in a 1024 x 400 space stretched to it (the board is about 2.6:1). */
export const SIGN_SIZE = { w: 1024, h: 512, designH: 400 };
export const SIGN_TEXT: Record<string, { en: string; hi: string }> = {
  phusphusata: { en: 'The Whispering Garden', hi: 'फुसफुसाता बाग़' },
  kisson: { en: 'The Whispering Garden', hi: 'किस्सों का बाग़' },
};
export function drawSign(c: HTMLCanvasElement, variant: string, family = "'Tiro Devanagari Hindi', 'Nirmala UI', 'Mangal', serif"): void {
  c.width = SIGN_SIZE.w; c.height = SIGN_SIZE.h;
  const g = c.getContext('2d')!, t = SIGN_TEXT[variant] ?? SIGN_TEXT.phusphusata;
  g.clearRect(0, 0, c.width, c.height);
  g.setTransform(1, 0, 0, SIGN_SIZE.h / SIGN_SIZE.designH, 0, 0);
  const H = SIGN_SIZE.designH;
  const carve = (draw: (dx: number, dy: number) => void) => {
    g.fillStyle = 'rgba(20,12,6,0.9)'; draw(0, -2.5);               // the cut's shadowed upper wall
    g.fillStyle = 'rgba(232,206,150,0.95)'; draw(0, 0);             // letters cut and painted in old ochre-cream, as village signs are
    g.fillStyle = 'rgba(120,80,40,0.35)'; draw(0, 1.5);             // paint worn into the grain at the lower edge
  };
  // an inset carved border with small rosettes at the corners
  g.lineWidth = 5;
  for (const [dy, col] of [[-2.5, 'rgba(20,12,6,0.85)'], [0, 'rgba(232,206,150,0.8)']] as const) {
    g.strokeStyle = col; g.beginPath(); g.roundRect(26, 24 + dy, c.width - 52, H - 50, 18); g.stroke();
  }
  for (const [x, y] of [[54, 52], [c.width - 54, 52], [54, H - 54], [c.width - 54, H - 54]]) {
    carve((dx, dy) => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.moveTo(x + dx, y + dy); g.ellipse(x + dx + Math.cos(a) * 7, y + dy + Math.sin(a) * 7, 6, 2.6, a, 0, Math.PI * 2); } g.fill(); });
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `400 76px ${family}`;
  carve((dx, dy) => g.fillText(t.en, c.width / 2 + dx, 138 + dy));
  // a small carved leaf-and-dot divider
  carve((dx, dy) => { g.beginPath(); g.ellipse(c.width / 2 + dx, 205 + dy, 46, 4, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(c.width / 2 - 66 + dx, 205 + dy, 5, 0, Math.PI * 2); g.arc(c.width / 2 + 66 + dx, 205 + dy, 5, 0, Math.PI * 2); g.fill(); });
  g.font = `400 92px ${family}`;
  carve((dx, dy) => g.fillText(t.hi, c.width / 2 + dx, 282 + dy));
  g.setTransform(1, 0, 0, 1, 0, 0);
}
