/**
 * The visitor's own ribbon: handspun off-white cotton with a mannat-red thread at each edge, the wish
 * written along it by hand in Kalam (OFL, Latin + Devanagari). Drawn to a canvas used both as the 3D
 * ribbon's texture and as the private preview card. The text never leaves the browser.
 */
import * as THREE from 'three';

export const FONT_URL = `${import.meta.env.BASE_URL}assets/fonts/kalam/Kalam-Regular.ttf`;
let fontReady: Promise<void> | null = null;

export function loadHandwriting(): Promise<void> {
  if (!fontReady) {
    const face = new FontFace('Kalam', `url(${FONT_URL})`);
    fontReady = face.load().then((f) => { document.fonts.add(f); }).catch(() => undefined);
  }
  return fontReady;
}

const W = 1024, H = 128;

export function drawRibbon(canvas: HTMLCanvasElement, text: string, face: 'text' | 'blank' = 'text'): void {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!;
  // cloth: warm off-white with slubby handspun streaks
  g.fillStyle = '#efe6d3';
  g.fillRect(0, 0, W, H);
  let s = 9;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${150 + r() * 60},${120 + r() * 50},${90 + r() * 40},${0.05 + r() * 0.07})`;
    g.fillRect(r() * W, r() * H, 20 + r() * 160, 1 + r() * 2);
  }
  // red edge threads, slightly wavy
  g.strokeStyle = '#a3222a'; g.lineWidth = 5;
  for (const y0 of [9, H - 9]) {
    g.beginPath();
    for (let x = 0; x <= W; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.05) * 1.2);
    g.stroke();
  }
  // frayed ends
  g.strokeStyle = 'rgba(160,140,110,0.6)'; g.lineWidth = 1.5;
  for (let y = 14; y < H - 14; y += 5) { g.beginPath(); g.moveTo(W - 2, y); g.lineTo(W - 10 - r() * 10, y + 1); g.stroke(); }
  if (face === 'blank') {
    // folded and private: the cloth is folded over the writing, so nobody else can read it
    g.fillStyle = 'rgba(90,60,40,0.18)';
    for (const x of [W * 0.33, W * 0.66]) { g.fillRect(x - 3, 0, 6, H); }
    g.fillStyle = 'rgba(255,255,255,0.18)';
    for (const x of [W * 0.33, W * 0.66]) { g.fillRect(x + 3, 0, 10, H); }
    return;
  }
  // the wish, in hand-written ink
  const msg = text || '…';
  let size = 64;
  g.font = `${size}px Kalam, cursive`;
  while (g.measureText(msg).width > W - 120 && size > 26) { size -= 2; g.font = `${size}px Kalam, cursive`; }
  g.fillStyle = '#5a1f1b';
  g.textBaseline = 'middle';
  g.save();
  g.translate(48, H / 2 + 4);
  g.rotate(-0.012);
  g.fillText(msg, 0, 0);
  g.restore();
}

/** A hanging ribbon mesh (0.07 × 0.55 m) whose texture is the canvas, text running down its length. */
export function createRibbonMesh(canvas: HTMLCanvasElement): { mesh: THREE.Mesh; texture: THREE.CanvasTexture } {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(0.55, 0.07, 12, 1);
  // hang from the knot: length along -Y, with a gentle cloth curve
  geo.rotateZ(-Math.PI / 2);
  geo.translate(0, -0.275, 0);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, Math.sin(y * 8) * 0.012 + y * y * 0.1); }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95, side: THREE.DoubleSide }));
  return { mesh, texture };
}

/** The "Wishes from the town" board: a few anonymous approved wishes, handwritten on warm paper. No names. */
export function drawBoard(canvas: HTMLCanvasElement, wishes: string[], fresh = 0): void {
  canvas.width = 1024; canvas.height = 640;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#4a3324'; g.fillRect(0, 0, 1024, 640);
  g.fillStyle = '#efe3c8'; g.fillRect(28, 28, 968, 584);
  g.fillStyle = '#6b2a1f'; g.font = '52px Kalam, cursive'; g.textBaseline = 'top';
  g.fillText('Wishes from the town · शहर की मन्नतें', 60, 44);
  g.fillStyle = '#a3222a'; g.fillRect(60, 112, 904, 3);
  g.fillStyle = '#4a2a20';
  wishes.slice(0, 4).forEach((w, i) => {
    let size = 40;
    g.font = `${size}px Kalam, cursive`;
    while (g.measureText(w).width > 880 && size > 24) { size -= 2; g.font = `${size}px Kalam, cursive`; }
    if (i < fresh) { g.fillStyle = 'rgba(255,200,120,0.35)'; g.fillRect(48, 130 + i * 112, 928, 70); g.fillStyle = '#4a2a20'; }
    g.fillText('✿ ' + w, 64, 140 + i * 112);
  });
  g.fillStyle = 'rgba(74,42,32,0.6)'; g.font = '24px Kalam, cursive';
  g.fillText('shared anonymously, checked by a moderator', 64, 582);
}
