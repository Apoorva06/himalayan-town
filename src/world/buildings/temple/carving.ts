/**
 * Carving patterns for the temple, drawn on canvases (own work, no files): a height map where white is the raised
 * wood and black the cut-away ground. Used as bump map (relief) and ambient-occlusion map (dark recesses) on top of
 * the shared carved-wood texture. Motifs are foliate and geometric (scrolls, rosettes, lotus), as on Kullu temple
 * doors; no figures of deities.
 */
import * as THREE from 'three';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  return { c, g };
}

function finish(c: HTMLCanvasElement, repeat: [number, number]) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Soft relief: blur the drawing a little so the bump has rounded, hand-cut edges. */
function soften(g: CanvasRenderingContext2D, c: HTMLCanvasElement, px: number) {
  const copy = document.createElement('canvas');
  copy.width = c.width; copy.height = c.height;
  copy.getContext('2d')!.drawImage(c, 0, 0);
  g.filter = `blur(${px}px)`;
  g.drawImage(copy, 0, 0);
  g.filter = 'none';
}

function rosette(g: CanvasRenderingContext2D, x: number, y: number, r: number, petals: number) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = '#2a2a2a'; g.fill();
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.ellipse(r * 0.5, 0, r * 0.42, r * 0.17, 0, 0, Math.PI * 2);
    g.fillStyle = '#e8e8e8'; g.fill();
    g.restore();
  }
  g.beginPath(); g.arc(x, y, r * 0.22, 0, Math.PI * 2); g.fillStyle = '#f4f4f4'; g.fill();
  g.beginPath(); g.arc(x, y, r * 0.1, 0, Math.PI * 2); g.fillStyle = '#9a9a9a'; g.fill();
}

/** A running vine scroll between two beads, tiling along u: for carved beams, bands and brackets. */
export function scrollTexture(): THREE.CanvasTexture {
  const { c, g } = canvas(512, 128);
  g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#1e1e1e'; g.fillRect(0, 18, 512, 92);              // cut-away ground
  g.fillStyle = '#dadada'; g.fillRect(0, 6, 512, 10); g.fillRect(0, 112, 512, 10); // beads top and bottom
  for (let x = 4; x < 512; x += 16) { g.fillStyle = '#efefef'; g.beginPath(); g.arc(x, 11, 4, 0, Math.PI * 2); g.arc(x, 117, 4, 0, Math.PI * 2); g.fill(); }
  // the stem: a sine wave with curling tendrils and leaves in each bay
  g.strokeStyle = '#e4e4e4'; g.lineWidth = 9; g.lineCap = 'round';
  g.beginPath();
  for (let x = -10; x <= 522; x += 4) { const y = 64 + 26 * Math.sin((x / 256) * Math.PI * 2); if (x === -10) g.moveTo(x, y); else g.lineTo(x, y); }
  g.stroke();
  for (let k = 0; k < 4; k++) {
    const x = 64 + k * 128, up = k % 2 === 0;
    const y = 64 + (up ? -26 : 26) * 0.2;
    g.lineWidth = 6;
    g.beginPath(); g.arc(x + (up ? 18 : -18), y + (up ? 14 : -14), 20, 0, Math.PI * 1.6, !up); g.stroke();
    rosette(g, x + (up ? 18 : -18), y + (up ? 14 : -14), 11, 6);
    g.fillStyle = '#d6d6d6';
    g.beginPath(); g.ellipse(x - (up ? 22 : -22), y - (up ? 18 : -18), 16, 6, up ? -0.7 : 0.7, 0, Math.PI * 2); g.fill();
  }
  soften(g, c, 1.5);
  return finish(c, [1 / 0.6, 1 / 0.2]);
}

/** A carved panel: a beaded border, a lotus rosette in the centre and corner leaves. For doors and frieze panels. */
export function panelTexture(): THREE.CanvasTexture {
  const { c, g } = canvas(256, 256);
  g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#d8d8d8'; g.fillRect(10, 10, 236, 236);
  g.fillStyle = '#262626'; g.fillRect(24, 24, 208, 208);
  for (let i = 18; i < 240; i += 14) for (const [x, y] of [[i, 17], [i, 239], [17, i], [239, i]]) { g.fillStyle = '#f0f0f0'; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
  // lotus: two rings of petals
  for (const [r, n, rot] of [[78, 8, 0], [56, 8, Math.PI / 8]] as const) {
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      g.save(); g.translate(128, 128); g.rotate(a);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.55, -r * 0.3, r, 0); g.quadraticCurveTo(r * 0.55, r * 0.3, 0, 0);
      g.fillStyle = r > 60 ? '#bdbdbd' : '#e6e6e6'; g.fill();
      g.restore();
    }
  }
  rosette(g, 128, 128, 26, 10);
  // corner leaves
  for (const [x, y, a] of [[44, 44, 0.8], [212, 44, 2.35], [212, 212, -2.35], [44, 212, -0.8]] as const) {
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.ellipse(10, 0, 22, 8, 0, 0, Math.PI * 2); g.fillStyle = '#d0d0d0'; g.fill();
    g.restore();
  }
  soften(g, c, 1.2);
  return finish(c, [1, 1]);
}

/** A soft round glow, for lamp flames and lantern light (additive sprites). */
export function glowTexture(): THREE.CanvasTexture {
  const { c, g } = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,240,200,1)');
  grad.addColorStop(0.25, 'rgba(255,190,110,0.7)');
  grad.addColorStop(1, 'rgba(255,140,60,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
