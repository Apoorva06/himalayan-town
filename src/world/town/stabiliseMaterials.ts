import * as THREE from 'three';

/**
 * Town-wide texture and edge settings against shimmer (stabilisation flicker hunt, 7 Dec 2026). Measured in the app
 * (scripts/diag/texture-audit.mjs, flicker-scan.mjs): walking slowly, fine patterns (lattice windows, tapestries, rugs,
 * fringes, foliage cards, lace) blinked pixel by pixel. Causes, all in materials the venues bring:
 *  - alpha-tested cut-outs without alpha-to-coverage (31 materials): their edges are all-or-nothing per pixel, so they
 *    crawl as the view moves; with alpha-to-coverage the canvas' multisampling smooths them (no extra pass);
 *  - colour maps at anisotropy 1 (105, mostly from glTF files): at a glancing angle the GPU picks a too-sharp mip level
 *    along the view and patterns alias;
 *  - an uncompressed alpha map without mipmaps (the crochet lace).
 * Alpha-to-coverage is OFF by default since 7 Dec 2026 (&a2c=1 turns it on): measured with the camera still, it made
 * foliage edges blink frame to frame on the laptop's driver (its coverage dither changes every frame).
 * Applied once per material/texture as things arrive (the town's reveal and its periodic sweep). No art change: same
 * textures, same colours.
 */
const doneMat = new WeakSet<THREE.Material>(), doneTex = new WeakSet<THREE.Texture>();
const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap'] as const;

export function stabiliseMaterials(root: THREE.Object3D, anisotropy: number, multisampled: boolean): { materials: number; textures: number } {
  let materials = 0, textures = 0;
  root.traverse((o) => {
    const m0 = (o as THREE.Mesh).material;
    if (!m0) return;
    for (const m of Array.isArray(m0) ? m0 : [m0]) {
      if (doneMat.has(m)) continue;
      doneMat.add(m);
      if (m.alphaTest > 0 && multisampled && !m.alphaToCoverage) { m.alphaToCoverage = true; m.needsUpdate = true; materials++; }
      for (const slot of SLOTS) {
        const t = (m as unknown as Record<string, THREE.Texture | null | undefined>)[slot];
        if (!t || doneTex.has(t)) continue;
        doneTex.add(t);
        let changed = false;
        if (t.anisotropy < anisotropy) { t.anisotropy = anisotropy; changed = true; }
        const img = t.image as { width?: number; height?: number } | undefined;
        const pot = !!img?.width && !!img?.height && (img.width & (img.width - 1)) === 0 && (img.height & (img.height - 1)) === 0;
        if (!(t as THREE.CompressedTexture).isCompressedTexture && pot && (t.minFilter === THREE.LinearFilter || t.minFilter === THREE.NearestFilter)) {
          t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; changed = true;
        }
        if (changed && img) { t.needsUpdate = true; textures++; }
      }
    }
  });
  return { materials, textures };
}
