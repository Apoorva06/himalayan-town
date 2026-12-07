import * as THREE from 'three';
import { getTextureSet } from '../../playground/materials/textures';

/**
 * Shared textile materials for the town's draped fabric models (public/assets/models/props/curtain-linen-tied-*,
 * shawl-kullu-chair: cloth-simulated in Blender by tools/blender/export_fabrics.py, with soft self-shadowing baked into
 * their vertex colours). Patterns are drawn in code (own work); the wool relief reuses the shared CC0 wool-knit set.
 * Any venue can use them: load the models with FabricProps and pass these materials by the models' material names.
 */

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Plain-weave linen: warp and weft threads with slubs, in warm ivory. The models' UVs are in metres of cloth. */
export function linenWeaveTexture(): THREE.CanvasTexture {
  const t = canvasTexture(256, 256, (c) => {
    const r = rng(41);
    c.fillStyle = '#ece4d4'; c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) { c.fillStyle = `rgba(${r() < 0.5 ? '150,135,110' : '255,252,244'},${0.1 + r() * 0.12})`; c.fillRect(0, y, 256, 1); }
    for (let x = 0; x < 256; x += 2) { c.fillStyle = `rgba(${r() < 0.5 ? '150,135,110' : '255,252,244'},${0.08 + r() * 0.1})`; c.fillRect(x, 0, 1, 256); }
    for (let k = 0; k < 70; k++) { c.fillStyle = `rgba(170,150,120,${0.12 + r() * 0.12})`; c.fillRect(r() * 256, Math.floor(r() * 128) * 2, 6 + r() * 30, 1.5); } // slubs
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(9, 9); // about 11 cm per tile: threads near 1 mm
  return t;
}

export type ShawlColourway = 'oatmeal' | 'charcoal' | 'madder' | 'sage';
const SHAWL: Record<ShawlColourway, { field: string; bands: [string, string, string]; fleck: string }> = {
  oatmeal: { field: '#ad9c80', bands: ['#7a3b34', '#3f4f66', '#a88a4a'], fleck: '120,105,85' },
  charcoal: { field: '#5a5754', bands: ['#9a5a4a', '#c9b48a', '#5f7268'], fleck: '230,225,215' },
  madder: { field: '#8a5048', bands: ['#d8c8a8', '#3f4f66', '#c09a50'], fleck: '60,30,25' },
  sage: { field: '#9aa08a', bands: ['#6e3a36', '#e2d6bc', '#4a5a6e'], fleck: '60,70,55' },
};

/**
 * A Kullu woollen shawl in muted, sun-faded colours: a plain twill field, narrow selvedge stripes, and at both ends the
 * traditional woven border of small geometric bands (diamonds, steps, zigzags), finishing in a knotted fringe (cut out
 * with alpha). UV u runs across the shawl, v along it.
 */
export function kulluShawlTexture(colourway: ShawlColourway): THREE.CanvasTexture {
  const { field, bands, fleck } = SHAWL[colourway];
  return canvasTexture(512, 1024, (c) => {
    const r = rng(colourway.length * 97), W = 512, H = 1024, F = 40;
    c.fillStyle = field; c.fillRect(0, F, W, H - 2 * F);
    for (let y = F; y < H - F; y += 3) for (let x = (y / 3) % 4; x < W; x += 4) { c.fillStyle = `rgba(${fleck},${0.05 + r() * 0.07})`; c.fillRect(x, y, 2, 1); } // twill
    for (const x of [10, 22, W - 26, W - 14]) { c.fillStyle = bands[(x / 12) % 2 < 1 ? 0 : 1]; c.globalAlpha = 0.65; c.fillRect(x, F, 4, H - 2 * F); c.globalAlpha = 1; }
    const border = (y0: number, dir: number) => {
      let y = y0;
      const line = (h: number, col: string) => { c.fillStyle = col; c.fillRect(0, dir > 0 ? y : y - h, W, h); y += dir * (h + 3); };
      const motif = (h: number, col: string, kind: number) => {
        const top = dir > 0 ? y : y - h;
        c.fillStyle = col;
        for (let x = 4; x < W; x += h * 1.3) {
          c.beginPath();
          if (kind === 0) { c.moveTo(x, top + h / 2); c.lineTo(x + h / 2, top); c.lineTo(x + h, top + h / 2); c.lineTo(x + h / 2, top + h); }            // diamonds
          else if (kind === 1) { c.moveTo(x, top + h); c.lineTo(x, top + h / 2); c.lineTo(x + h / 3, top + h / 2); c.lineTo(x + h / 3, top); c.lineTo(x + h * 2 / 3, top); c.lineTo(x + h * 2 / 3, top + h / 2); c.lineTo(x + h, top + h / 2); c.lineTo(x + h, top + h); } // steps
          else { c.moveTo(x, top + h); c.lineTo(x + h / 2, top); c.lineTo(x + h, top + h); c.lineTo(x + h * 0.8, top + h); c.lineTo(x + h / 2, top + h * 0.4); c.lineTo(x + h * 0.2, top + h); } // zigzag
          c.fill();
        }
        y += dir * (h + 4);
      };
      line(5, bands[0]); motif(16, bands[1], 0); line(3, bands[2]); motif(22, bands[0], 1); line(3, bands[2]); motif(14, bands[1], 2); line(5, bands[0]);
    };
    border(F + 40, 1); border(H - F - 40, -1);
    for (let k = 0; k < 40; k++) { c.fillStyle = `rgba(255,248,235,${0.03 + r() * 0.04})`; c.beginPath(); c.ellipse(r() * W, F + r() * (H - 2 * F), 40 + r() * 120, 20 + r() * 60, r() * 3, 0, 7); c.fill(); } // softly faded
    for (const y0 of [0, H - F]) for (let x = 6; x < W - 6; x += 9) { // knotted fringe
      c.strokeStyle = bands[(x / 9) % 3 < 1 ? 0 : 2]; c.lineWidth = 4; c.globalAlpha = 0.85;
      c.beginPath(); c.moveTo(x, y0 === 0 ? F : H - F); c.lineTo(x + (r() - 0.5) * 6, y0 === 0 ? 4 + r() * 8 : H - 4 - r() * 8); c.stroke(); c.globalAlpha = 1;
    }
  });
}

/** Linen for the curtain models: fine weave, the baked self-shadowing from the vertex colours, both sides visible. */
export function curtainLinenMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ name: 'curtain-linen', color: '#f3ede2', vertexColors: true, map: linenWeaveTexture(), roughness: 0.95,
    side: THREE.DoubleSide, emissive: '#2a2620', emissiveIntensity: 0.16 });
}

/** A Kullu wool shawl (see kulluShawlTexture), with the shared knit's relief and the baked self-shadowing. */
export function kulluShawlMaterial(colourway: ShawlColourway): THREE.MeshStandardMaterial {
  const knit = getTextureSet('wool-knit').normal.clone(); // own copy: the shared texture object keeps its own tiling
  knit.wrapS = knit.wrapT = THREE.RepeatWrapping; knit.repeat.set(6, 10); knit.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ name: `shawl-${colourway}`, vertexColors: true, map: kulluShawlTexture(colourway), normalMap: knit,
    normalScale: new THREE.Vector2(0.7, 0.7), roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide, emissive: '#161412', emissiveIntensity: 0.14 });
}
