// Shared types for the town audio system (TECHNICAL_SPEC §6, docs/audio/SOUND_DESIGN_SPEC.md).
// Positions are world metres on the ground plane: x east, z south (three.js convention).

export type BusName = 'ambient' | 'music' | 'voice' | 'interaction'

export interface Vec2 { x: number; z: number }

/** One encoded file of a sound (pools have several). `file` has no extension: `.webm` or `.mp3` is added. */
export interface SoundVariant {
  file: string
  dur: number
  loopStart?: number
  loopEnd?: number
  bytes: { webm: number; mp3: number }
  lufs: number
  truePeak: number
}

export interface SoundSource {
  licence: 'CC0-1.0' | 'CC-BY-4.0' | 'own-work' | 'none'
  author: string
  url: string
  title: string
  attribution?: string
}

export interface SoundDef {
  id: string
  category: string
  kind: 'loop' | 'oneshot' | 'pool' | 'slot'
  title: string
  caption: string | null
  collections: string[]
  channels: number
  loop: boolean
  source: SoundSource
  variants: SoundVariant[]
}

export interface Catalogue {
  formats: string[]
  collections: Record<string, string>
  sounds: SoundDef[]
}

/** Zone shapes: circle or axis-aligned rectangle (centre x/z, width along x, depth along z). */
export type ZoneShape =
  | { type: 'circle'; x: number; z: number; r: number }
  | { type: 'rect'; x: number; z: number; w: number; d: number }

export interface BedRef { sound: string; gain: number }

export interface Zone {
  id: string
  shape: ZoneShape
  /** Metres outside the shape over which the zone fades out (smoothstep). Default 6. */
  feather?: number
  /** Higher wins: the listener's current zone takes the share before lower zones (no bleed). */
  priority: number
  /** Stage-music allowance (TECHNICAL_SPEC §6.1): square 1, lanes 0.5, bonfire 0.15, café 0.2, hall 0.1, quiet 0. */
  musicAllowance: number
  beds: BedRef[]
  /** Indoor zones occlude: their own sources leak out at `leak` with a low-pass, and outside sounds come in at `isolation`. */
  indoor?: boolean
  /** Gain of this zone's own sources heard from outside it (−12 dB ≈ 0.25). Default 1 (open air). */
  leak?: number
  /** Gain of other zones' ambient sources heard inside this zone. Default 1; quiet zones and walls lower it. */
  isolation?: number
  /** Low-pass (Hz) applied to this zone's sources heard from outside (wall occlusion). Default none. */
  occlusionLowpassHz?: number
  /** Quiet zone (spring, reading, stars): no stage music and nothing from neighbouring venues. */
  quiet?: boolean
  /** Collections to load on demand when the listener comes near this zone. */
  collections?: string[]
}

export interface PositionalSource {
  id: string
  sound: string
  bus: BusName
  pos: Vec2
  /** Owning zone (venue) id; unowned sources are pure distance-attenuated. */
  zone?: string
  /** Use the listener zone's music allowance (main and community stage music). */
  stage?: boolean
  gain?: number
  loop?: boolean
  refDistance?: number
  rolloffFactor?: number
  maxDistance?: number
}

export interface MixResult {
  /** Zone share 0..1 per zone id (sums to 1 together with `outside`). */
  shares: Record<string, number>
  outside: number
  /** The listener's current zone (highest share), or null outdoors. */
  current: string | null
  /** Bed gain per `${zoneId}:${soundId}` (equal-power shares × bed gain). */
  bedGains: Record<string, number>
  /** Effective stage-music allowance at the listener. */
  musicGain: number
  /** Zone factor per source (excluding distance, which the PannerNode applies). */
  sourceGains: Record<string, number>
  /** Low-pass cutoff per source (Hz; 22050 = open). */
  sourceLowpass: Record<string, number>
  /** zone factor × distance gain: the full linear gain at the listener (for tests, culling and meters). */
  audible: Record<string, number>
}

/** Random ambient one-shots (birds, dog, cups, parakeet). Active while the listener's share of `zone` is > 0.2
 *  (or the outdoor share, when zone is omitted). `pos` 'around' places each event 15–45 m from the listener. */
export interface EmitterDef {
  id: string
  sound: string
  bus: BusName
  minGap: number
  maxGap: number
  zone?: string
  pos?: Vec2 | 'around'
  gainDb?: number
}

/** A chai counter running the adrak-kutna chai cycle (TECHNICAL_SPEC §6.2). */
export interface ChaiCounter { id: string; zone: string; pos: Vec2; seed?: number }

export interface SoundscapeConfig {
  /** Zone used for the share left over outside every zone (lanes / open town). */
  outdoor: { id: string; musicAllowance: number; beds: BedRef[]; collections?: string[] }
  zones: Zone[]
  sources: PositionalSource[]
  emitters?: EmitterDef[]
  chai?: ChaiCounter[]
  /** Generative café crowds (src/audio/crowd.ts): voice fragments from a few spots around the tables. */
  crowds?: import('./crowd').CrowdDef[]
}
