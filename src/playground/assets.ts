/** Where each asset variant lives (dev server only: assets-src is git-ignored and built locally). */
import type { Assets } from './store';
import type { TextureVariant } from './materials/textures';

export interface AssetSource { label: string; near: string; far: string; weights: string; textures: TextureVariant }

const ORIGINAL = '/assets-src/models/buildings';
const COMPRESSED = `${ORIGINAL}/compressed`;
const DRACO = '/assets-src/compare/draco';
const PNG_WEIGHTS = `${ORIGINAL}/textures/house_2f_a/atlas_weights.png`;
const KTX_WEIGHTS = `${COMPRESSED}/house_2f_a_far_weights.ktx2`;

export const ASSET_SOURCES: Record<Assets, AssetSource> = {
  original: { label: 'Original (GLB + JPEG)', near: `${ORIGINAL}/house_2f_a_lod0.glb`, far: `${ORIGINAL}/house_2f_a_far.glb`, weights: PNG_WEIGHTS, textures: 'jpeg' },
  compressed: { label: 'Compressed (chosen settings)', near: `${COMPRESSED}/house_2f_a_lod0.glb`, far: `${COMPRESSED}/house_2f_a_far.glb`, weights: KTX_WEIGHTS, textures: 'ktx2' },
  'draco-jpeg': { label: 'Compare: Draco + JPEG', near: `${DRACO}/house_2f_a_lod0.glb`, far: `${DRACO}/house_2f_a_far.glb`, weights: PNG_WEIGHTS, textures: 'jpeg' },
  'meshopt-jpeg': { label: 'Compare: meshopt + JPEG', near: `${COMPRESSED}/house_2f_a_lod0.glb`, far: `${COMPRESSED}/house_2f_a_far.glb`, weights: KTX_WEIGHTS, textures: 'jpeg' },
  'meshopt-etc1s': { label: 'Compare: meshopt + KTX2 ETC1S (UASTC normals)', near: `${COMPRESSED}/house_2f_a_lod0.glb`, far: `${COMPRESSED}/house_2f_a_far.glb`, weights: KTX_WEIGHTS, textures: 'etc1s' },
  'meshopt-etc1s-all': { label: 'Compare: meshopt + KTX2 ETC1S (normals too)', near: `${COMPRESSED}/house_2f_a_lod0.glb`, far: `${COMPRESSED}/house_2f_a_far.glb`, weights: KTX_WEIGHTS, textures: 'etc1s-all' },
  'meshopt-uastc': { label: 'Compare: meshopt + KTX2 UASTC', near: `${COMPRESSED}/house_2f_a_lod0.glb`, far: `${COMPRESSED}/house_2f_a_far.glb`, weights: KTX_WEIGHTS, textures: 'uastc' },
};

/** Load times in ms, filled in as files load (read by the stats overlay and by automated checks). */
export const timings: Record<string, number> = {};
