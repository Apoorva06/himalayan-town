/**
 * Shared material library (ML1). Town code imports from here:
 *
 *   import { createTownMaterial, createEmissiveMaterial, initLibraryTextures } from '../../materials';
 *   initLibraryTextures(gl);                                            // once, with the renderer
 *   const floor = createTownMaterial('floorboards', { venue: 'mountain-table' });
 *   const glow = createEmissiveMaterial('window-glow');
 *
 * Data: src/world/config/materials/catalogue/*.json. Rules and bands: rules.ts. Docs: docs/materials/CATALOGUE.md, MIGRATION.md.
 */
export * from './types';
export { COLOUR_SPACE, CHROMA_BANDS, OVERRIDE_LIMITS, RESOLUTION_BUDGET, colourReport, oklch, srgbToLinear } from './rules';
export {
  CATALOGUE, EMISSIVE_IDS, MATERIAL_IDS, catalogueErrors, getEmissive, getMaterial, resolveMaterial, texturesFor, venueGpuBytes,
  venueMaterialIds, venueTextureFiles,
} from './catalogue';
export { disposeLibraryTextures, initLibraryTextures, libraryTextureStats, onLibraryTextureLoaded, preloadLibraryMaps } from './textureCache';
export { createRugFringe, type FringeOptions } from './fringe';
export { prepareLibraryProp, transparentGlassFor, type PrepareOptions, type PrepareReport } from './props';
export { builtMaterials, createEmissiveLight, createEmissiveMaterial, createTownMaterial, libraryMaterialsReady, setGlowForLight, type TownMaterial } from './townMaterials';
