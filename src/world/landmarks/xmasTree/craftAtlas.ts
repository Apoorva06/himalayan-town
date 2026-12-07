/**
 * One small hand-painted atlas for every craft piece on and around the tree (own work, painted at load on a canvas):
 * Kashmiri papier-mache patterns, crochet, felted wool, carved wood, kraft paper, block-printed cloth, brass, iron and
 * lantern glow. A second canvas carries roughness (G) and metalness (B), so all of it shares ONE material and one
 * draw call (a BatchedMesh). Cells are 128 px on a 4 x 4 grid.
 */
import * as THREE from 'three';
import { rng } from '../../../ritual/logic';

export const CELL = {
  baubleRed: 0, baubleGreen: 1, baubleGold: 2, crochet: 3,
  felt: 4, wood: 5, kraft: 6, cloth: 7,
  brass: 8, twine: 9, iron: 10, glow: 11,
  clothIndigo: 12, kraftDark: 13, woodPale: 14, thread: 15,
} as const;
export type CellName = keyof typeof CELL;
const N = 4, PX = 128, SIZE = N * PX;

/** UV rectangle of a cell, inset half a texel against bleeding: [u0, v0, u1, v1] (flipY = false, v down). */
export function cellRect(cell: CellName): [number, number, number, number] {
  const i = CELL[cell], cx = i % N, cy = Math.floor(i / N), e = 1.5 / SIZE;
  return [cx / N + e, cy / N + e, (cx + 1) / N - e, (cy + 1) / N - e];
}
/** Roughness and metalness per cell (0..1). */
const SURFACE: Record<CellName, [number, number]> = {
  baubleRed: [0.42, 0], baubleGreen: [0.42, 0], baubleGold: [0.38, 0.15], crochet: [0.95, 0], felt: [1, 0], wood: [0.78, 0],
  kraft: [0.9, 0], cloth: [0.92, 0], brass: [0.32, 1], twine: [0.95, 0], iron: [0.6, 0.85], glow: [0.6, 0], clothIndigo: [0.92, 0],
  kraftDark: [0.9, 0], woodPale: [0.75, 0], thread: [0.9, 0],
};

type Ctx = CanvasRenderingContext2D;

function paisley(g: Ctx, x: number, y: number, s: number, rot: number, fill: string, line: string) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  g.beginPath();
  g.moveTo(0, -10); g.bezierCurveTo(9, -10, 11, 4, 2, 9); g.bezierCurveTo(-6, 13, -10, 4, -6, -2);
  g.bezierCurveTo(-3, -6, 4, -5, 3, -1); g.closePath();
  g.fillStyle = fill; g.fill(); g.lineWidth = 1.3; g.strokeStyle = line; g.stroke();
  g.beginPath(); g.arc(1, 2, 2.6, 0, Math.PI * 2); g.fillStyle = line; g.fill();
  g.restore();
}
function blossom(g: Ctx, x: number, y: number, r: number, petal: string, centre: string) {
  g.fillStyle = petal;
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.8, r * 0.5, a, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = centre; g.beginPath(); g.arc(x, y, r * 0.5, 0, Math.PI * 2); g.fill();
}
function grain(g: Ctx, x0: number, y0: number, base: string, dark: string, r: () => number, lines = 22) {
  g.fillStyle = base; g.fillRect(x0, y0, PX, PX);
  g.strokeStyle = dark; g.globalAlpha = 0.35;
  for (let i = 0; i < lines; i++) {
    const y = y0 + (i + r()) * (PX / lines); g.lineWidth = 0.6 + r() * 1.4;
    g.beginPath(); g.moveTo(x0, y);
    for (let x = 0; x <= PX; x += 8) g.lineTo(x0 + x, y + Math.sin((x + i * 13) * 0.05) * 2 + (r() - 0.5));
    g.stroke();
  }
  g.globalAlpha = 1;
}
function speckle(g: Ctx, x0: number, y0: number, colours: string[], count: number, size: number, r: () => number) {
  for (let i = 0; i < count; i++) { g.fillStyle = colours[Math.floor(r() * colours.length)]; g.fillRect(x0 + r() * PX, y0 + r() * PX, size * (0.5 + r()), size * (0.5 + r())); }
}

/** Kashmiri papier-mache: lacquered ground, gold rim bands, paisleys and small blossoms painted by hand. */
function papierMache(g: Ctx, x0: number, y0: number, ground: string, accent: string, r: () => number) {
  g.fillStyle = ground; g.fillRect(x0, y0, PX, PX);
  speckle(g, x0, y0, ['rgba(0,0,0,0.08)', 'rgba(255,255,255,0.05)'], 300, 3, r);
  g.fillStyle = '#c9a24a';
  for (const v of [0.08, 0.92]) g.fillRect(x0, y0 + PX * v - 3, PX, 6);
  g.fillStyle = '#8f6a26';
  for (const v of [0.14, 0.86]) g.fillRect(x0, y0 + PX * v - 1, PX, 2);
  for (let i = 0; i < 4; i++) {
    const x = x0 + (i + 0.5) * (PX / 4), y = y0 + PX * 0.5 + (i % 2 ? 16 : -14);
    paisley(g, x, y, 1.6, i * 1.3, accent, '#d8b25a');
    blossom(g, x + 14, y0 + PX * 0.5 + (i % 2 ? -18 : 18), 4, '#efe2c6', '#c9a24a');
  }
  g.strokeStyle = '#c9a24a'; g.lineWidth = 1;
  for (let i = 0; i < 16; i++) { const x = x0 + i * 8 + 4; g.beginPath(); g.arc(x, y0 + PX * 0.22, 2.5, 0, Math.PI); g.stroke(); g.beginPath(); g.arc(x, y0 + PX * 0.78, 2.5, Math.PI, 0); g.stroke(); }
}

export interface CraftAtlas { map: THREE.CanvasTexture; orm: THREE.CanvasTexture; dispose(): void }

export function createCraftAtlas(): CraftAtlas {
  const r = rng(2026);
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  const at = (cell: CellName) => [(CELL[cell] % N) * PX, Math.floor(CELL[cell] / N) * PX] as const;
  let [x, y] = at('baubleRed'); papierMache(g, x, y, '#7e1f1c', '#2f4a32', r);
  [x, y] = at('baubleGreen'); papierMache(g, x, y, '#24402c', '#8a2a22', r);
  [x, y] = at('baubleGold'); papierMache(g, x, y, '#d9c49a', '#7e1f1c', r);
  // crochet: off-white yarn with rows of stitches (tinted pink or white by the instance colour)
  [x, y] = at('crochet'); g.fillStyle = '#f1ece4'; g.fillRect(x, y, PX, PX);
  g.strokeStyle = 'rgba(120,100,90,0.35)'; g.lineWidth = 1.2;
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { g.beginPath(); g.ellipse(x + i * 8 + 4, y + j * 8 + 4, 3, 2.2, (j % 2) * 0.6 - 0.3, 0, Math.PI * 2); g.stroke(); }
  // felted wool: soft fibres
  [x, y] = at('felt'); g.fillStyle = '#e9e3da'; g.fillRect(x, y, PX, PX);
  g.lineWidth = 0.7;
  for (let i = 0; i < 700; i++) { g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(90,70,60,0.18)'; const px = x + r() * PX, py = y + r() * PX, a = r() * 6.3; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * 5, py + Math.sin(a) * 5); g.stroke(); }
  [x, y] = at('wood'); grain(g, x, y, '#8a5a34', '#4a2c18', r);
  [x, y] = at('woodPale'); grain(g, x, y, '#b58a5c', '#6e4a2c', r, 16);
  // kraft paper: warm brown, fibres and creases; the twine is a separate cell
  for (const [cell, base] of [['kraft', '#b38a5e'], ['kraftDark', '#8d6a46']] as const) {
    [x, y] = at(cell); g.fillStyle = base; g.fillRect(x, y, PX, PX);
    speckle(g, x, y, ['rgba(60,40,20,0.18)', 'rgba(255,240,210,0.12)'], 900, 1.5, r);
    g.strokeStyle = 'rgba(60,40,20,0.25)'; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(x + r() * PX, y); g.lineTo(x + r() * PX, y + PX); g.stroke(); }
  }
  // block-printed cloth (Kullu / Sanganeri-style small motifs)
  for (const [cell, base, ink] of [['cloth', '#e8dcc4', '#9e2a24'], ['clothIndigo', '#2c3a5a', '#e7dcc4']] as const) {
    [x, y] = at(cell); g.fillStyle = base; g.fillRect(x, y, PX, PX);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) blossom(g, x + i * 21 + 10 + (j % 2) * 10, y + j * 21 + 10, 3.2, ink, '#c9a24a');
    speckle(g, x, y, ['rgba(0,0,0,0.06)'], 300, 2, r);
  }
  [x, y] = at('brass'); { const gr = g.createLinearGradient(x, y, x + PX, y + PX); gr.addColorStop(0, '#d8b45a'); gr.addColorStop(0.5, '#a9802e'); gr.addColorStop(1, '#e0c070'); g.fillStyle = gr; g.fillRect(x, y, PX, PX); speckle(g, x, y, ['rgba(60,40,10,0.25)'], 250, 2, r); }
  [x, y] = at('twine'); g.fillStyle = '#c8b08a'; g.fillRect(x, y, PX, PX); g.strokeStyle = 'rgba(80,60,40,0.5)'; g.lineWidth = 2;
  for (let i = -PX; i < PX; i += 6) { g.beginPath(); g.moveTo(x + i, y); g.lineTo(x + i + PX, y + PX); g.stroke(); }
  [x, y] = at('iron'); g.fillStyle = '#2a2622'; g.fillRect(x, y, PX, PX); speckle(g, x, y, ['rgba(120,80,50,0.3)', 'rgba(0,0,0,0.3)'], 400, 2, r);
  [x, y] = at('glow'); { const gr = g.createRadialGradient(x + PX / 2, y + PX / 2, 4, x + PX / 2, y + PX / 2, PX * 0.7); gr.addColorStop(0, '#fff1cf'); gr.addColorStop(1, '#ffae52'); g.fillStyle = gr; g.fillRect(x, y, PX, PX); }
  [x, y] = at('thread'); g.fillStyle = '#9e2a24'; g.fillRect(x, y, PX, PX);

  const o = document.createElement('canvas'); o.width = o.height = SIZE;
  const og = o.getContext('2d')!;
  for (const [name, [rough, metal]] of Object.entries(SURFACE) as [CellName, [number, number]][]) {
    const [cx, cy] = at(name);
    og.fillStyle = `rgb(255, ${Math.round(rough * 255)}, ${Math.round(metal * 255)})`;
    og.fillRect(cx, cy, PX, PX);
  }
  // the painted gold on the baubles is metallic and smoother
  for (const name of ['baubleRed', 'baubleGreen', 'baubleGold'] as const) {
    const [cx, cy] = at(name);
    const data = g.getImageData(cx, cy, PX, PX), od = og.getImageData(cx, cy, PX, PX);
    for (let i = 0; i < data.data.length; i += 4) {
      const R = data.data[i], G = data.data[i + 1], B = data.data[i + 2];
      if (R > 150 && G > 110 && B < 110 && R - B > 70) { od.data[i + 1] = 90; od.data[i + 2] = 220; }
    }
    og.putImageData(od, cx, cy);
  }
  const tex = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  };
  const map = tex(c, true), orm = tex(o, false);
  return { map, orm, dispose() { map.dispose(); orm.dispose(); } };
}
