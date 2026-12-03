/**
 * Types of the shared material library (ML1). Pure data: the JSON in src/world/config/materials/catalogue/ follows these.
 * A material is a recipe (texture sets + numbers); townMaterials.ts turns it into a lightweight three.js material.
 */

/** The three map roles. Colour is sRGB-encoded; normal and ORM hold data and are linear (rules.ts COLOUR_SPACE). */
export type MapRole = 'color' | 'normal' | 'orm';
export type Category = 'architecture' | 'decorative' | 'textile';
export type Kind = 'wood' | 'stone' | 'slate' | 'plaster' | 'metal' | 'metal-dark' | 'paper' | 'ceramic' | 'glass' | 'wax' | 'leather' | 'textile';
/** How a set is used, which sets its resolution budget: large surfaces 1024, decor 512, small details 256 (rules.ts). */
export type SetUse = 'large' | 'decor' | 'small';

export interface TextureSetDef {
  size: number;
  maps: MapRole[];
  source: string;
  /** Real-world width the source photo or scan covers, in metres. */
  sourceMetres: number;
  licence: string;
  use: SetUse;
  note?: string;
}

export interface AntiTiling {
  /** Metres per repeat of the macro-variation map (large, soft brightness and saturation changes). */
  macroMetres: number;
  /** Strength of the macro variation, 0..0.3. */
  macro: number;
  /** Blend of a second, rotated and scaled sample of the colour map where the macro field is high (0 = off). */
  detail: number;
}

export interface GlassParams { opacity: number; ior: number; specularIntensity: number; envMapIntensity: number }
export interface WaxParams { glow: string; strength: number }

export interface MaterialDef {
  id: string;
  label: string;
  category: Category;
  kind: Kind;
  use: string;
  /** Texture set id per map role; a material may borrow one map from another set. */
  maps: Partial<Record<MapRole, string>>;
  /** Metres per texture repeat (geometry UVs are in metres). */
  tileMetres: number;
  /** Required when tileMetres differs from the colour set's sourceMetres by more than 2x: why. */
  scaleNote?: string;
  tintNote?: string;
  tint: string;
  brightness: number;
  /** Multiplies the ORM green channel. */
  roughness: number;
  /** Multiplies the ORM blue channel (metals) or is the plain metalness. */
  metalness: number;
  normalScale: number;
  aoIntensity: number;
  envMapIntensity?: number;
  antiTiling: AntiTiling | null;
  glass?: GlassParams;
  wax?: WaxParams;
  dusk: string;
  twilight: string;
  /** The playground's rich surface-shader variant (dev comparison only). */
  rich: { kind: string; params: Record<string, number | string> } | null;
}

/** Phase 2 (textiles): a material with a textile block. Declared now so the schema is stable. */
export interface TextileDef extends MaterialDef {
  textile: {
    weave: 'plain' | 'twill' | 'pile' | 'felt' | 'knit';
    threadMetres: number;
    pile: number;
    sheen: number;
    pattern: 'none' | 'venue' | string;
    fringe: boolean;
    palette: Record<string, string>;
  };
}

export interface EmissiveDef {
  id: string;
  label: string;
  gltfName?: string;
  color: string;
  emissive: string;
  intensity: number;
  roughness?: number;
  opacity?: number;
  light?: { color: string; intensity: number; distance: number };
  use: string;
}

/** Per-venue changes that keep a venue's personality. Limits: rules.ts OVERRIDE_LIMITS. */
export interface Override { tint?: string; brightness?: number; roughness?: number; normalScale?: number; tileMetres?: number }

export interface VenueMapping { local: string; library: string; override?: Override; note?: string }
export interface VenueDef {
  label: string;
  source: string;
  materials: VenueMapping[] | 'all';
  emissive: { local: string; library: string }[] | 'all';
  notInLibrary: string[];
}

/** Measured by tools/materials/measure.py. */
export interface TextureStats { file: string; size: number; meanLinear: [number, number, number]; lumP05: number; lumP95: number }
