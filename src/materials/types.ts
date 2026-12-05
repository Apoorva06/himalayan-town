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
  /** Crispness: the material's own normal map added again at 4.7x frequency with this strength (0 or absent = off). */
  micro?: number;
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
  /** Per-map scale (metres per repeat) where one map tiles differently from tileMetres, e.g. a pattern over a finer weave. */
  mapMetres?: Partial<Record<MapRole, number>>;
  /** The colour map covers the whole object once (a rug): its size in metres, with the object's UVs in metres from a corner. */
  fit?: { sizeMetres: [number, number] };
  /** Phase 2: present on textiles. */
  textile?: TextileBlock;
  /** The playground's rich surface-shader variant (dev comparison only). */
  rich: { kind: string; params: Record<string, number | string> } | null;
}

/** Textile details (ML2). sheen drives a cheap fibre-fuzz rim term (velvety edges), not a MeshPhysical sheen. */
export interface TextileBlock {
  weave: 'plain' | 'twill' | 'pile' | 'felt' | 'knit';
  /** Thread (or tuft) spacing in metres: the real scale the weave relief is checked against. */
  threadMetres: number;
  /** 0 flat .. 1 deep pile. */
  pile: number;
  /** 0..1: strength of the fuzz rim. */
  sheen: number;
  /** none = plain cloth; own = the library's own design in the colour map; venue = the venue supplies the colour map. */
  pattern: 'none' | 'own' | 'venue';
  fringe: boolean;
  /** Named colourways a venue may pick as tints (each must stay in the textile band, or be a named band exception). */
  palette?: Record<string, string>;
  /** Silk thread: MeshPhysicalMaterial sheen (used only for silk embroidery; everything else stays MeshStandard). */
  silk?: { sheenColor: string; sheenRoughness: number };
}

/** A colour approved outside, or at the edge of, its kind's chroma band: its own limit and the reason (textiles.json). */
export interface BandException { name: string; material: string; tint: string; limit: { c: number; s: number }; approved: string; reason: string }

/** A library material with its textile block (phase 2). */
export interface TextileDef extends MaterialDef { textile: TextileBlock }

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
