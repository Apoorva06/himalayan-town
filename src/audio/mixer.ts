// Pure zone mixer (TECHNICAL_SPEC §6.1, A05.2–A05.3). No Web Audio here: numbers in, numbers out, so the
// audio-bleed requirements (T01 / AUD-01 / AUD-02) are unit-tested in decibels.
//
// How it works, in data terms:
// 1. Each zone gets a membership weight w: 1 inside its shape, falling smoothly to 0 over `feather` metres outside.
// 2. Zones are visited from the highest priority down; each takes w × (whatever share is left). The current zone
//    therefore wins, and a neighbouring venue only gets what the current one leaves (no bleed by design).
//    The remainder is the open-air "outdoor" share (lanes).
// 3. Beds play with equal-power gains sqrt(share) so a crossfade keeps the total level steady.
// 4. Stage music = Σ share × musicAllowance; a venue's own sources reach other zones only through its `leak`
//    (walls, −12 dB + low-pass) and the listener zone's `isolation` (quiet zones: 0).
import type { MixResult, PositionalSource, SoundscapeConfig, Vec2, Zone, ZoneShape } from './types'

export const OPEN_LOWPASS_HZ = 22050

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** Distance (m) from p to the shape's boundary; 0 or negative when inside. */
export function distanceOutside(shape: ZoneShape, p: Vec2): number {
  if (shape.type === 'circle') return Math.hypot(p.x - shape.x, p.z - shape.z) - shape.r
  const dx = Math.abs(p.x - shape.x) - shape.w / 2
  const dz = Math.abs(p.z - shape.z) - shape.d / 2
  if (dx <= 0 && dz <= 0) return Math.max(dx, dz)
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0))
}

export function zoneWeight(zone: Zone, p: Vec2): number {
  const d = distanceOutside(zone.shape, p)
  if (d <= 0) return 1
  return 1 - smoothstep(0, zone.feather ?? 6, d)
}

/** Web Audio 'inverse' distance model (what a PannerNode applies), clamped at maxDistance. */
export function distanceGain(d: number, ref = 2, rolloff = 1, max = 10000): number {
  const dc = Math.min(Math.max(d, ref), max)
  return ref / (ref + rolloff * (dc - ref))
}

export function zoneShares(zones: Zone[], p: Vec2): { shares: Record<string, number>; outside: number } {
  const ordered = [...zones].sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))
  const shares: Record<string, number> = {}
  let left = 1
  for (const z of ordered) {
    const s = zoneWeight(z, p) * left
    shares[z.id] = s
    left -= s
  }
  return { shares, outside: Math.max(0, left) }
}

const isolationOf = (z: Zone) => z.isolation ?? (z.quiet ? 0 : 1)

/** Zone factor for one source (distance excluded) and its occlusion low-pass. */
export function sourceFactor(
  src: PositionalSource,
  zones: Zone[],
  shares: Record<string, number>,
  outside: number,
  outdoorAllowance: number,
): { gain: number; lowpass: number } {
  if (src.stage) {
    let g = outside * outdoorAllowance
    for (const z of zones) g += shares[z.id] * z.musicAllowance
    return { gain: g, lowpass: OPEN_LOWPASS_HZ }
  }
  const owner = src.zone ? zones.find((z) => z.id === src.zone) : undefined
  if (!owner) return { gain: 1, lowpass: OPEN_LOWPASS_HZ }
  const leak = owner.leak ?? 1
  const inside = shares[owner.id]
  let g = inside + outside * leak
  for (const z of zones) if (z.id !== owner.id) g += shares[z.id] * leak * isolationOf(z)
  let lowpass = OPEN_LOWPASS_HZ
  if (owner.occlusionLowpassHz) {
    // log-interpolate from the wall low-pass (fully outside) to open (fully inside)
    const lo = Math.log(owner.occlusionLowpassHz)
    lowpass = Math.exp(lo + (Math.log(OPEN_LOWPASS_HZ) - lo) * inside)
  }
  return { gain: g, lowpass }
}

export function mix(listener: Vec2, cfg: SoundscapeConfig): MixResult {
  const { zones, sources, outdoor } = cfg
  const { shares, outside } = zoneShares(zones, listener)
  let current: string | null = null
  let best = outside
  for (const z of zones) if (shares[z.id] > best) { best = shares[z.id]; current = z.id }

  // beds: power-sum per sound so a bed shared by two zones never plays twice
  const power: Record<string, number> = {}
  const addBeds = (beds: { sound: string; gain: number }[], share: number) => {
    for (const b of beds) power[b.sound] = (power[b.sound] ?? 0) + share * b.gain * b.gain
  }
  addBeds(outdoor.beds, outside)
  for (const z of zones) addBeds(z.beds, shares[z.id])
  const bedGains: Record<string, number> = {}
  for (const [k, v] of Object.entries(power)) bedGains[k] = Math.sqrt(v)

  let musicGain = outside * outdoor.musicAllowance
  for (const z of zones) musicGain += shares[z.id] * z.musicAllowance

  const sourceGains: Record<string, number> = {}
  const sourceLowpass: Record<string, number> = {}
  const audible: Record<string, number> = {}
  for (const s of sources) {
    const f = sourceFactor(s, zones, shares, outside, outdoor.musicAllowance)
    const g = f.gain * (s.gain ?? 1)
    sourceGains[s.id] = g
    sourceLowpass[s.id] = f.lowpass
    const d = Math.hypot(listener.x - s.pos.x, listener.z - s.pos.z)
    audible[s.id] = g * distanceGain(d, s.refDistance ?? 2, s.rolloffFactor ?? 1, s.maxDistance ?? 10000)
  }
  return { shares, outside, current, bedGains, musicGain, sourceGains, sourceLowpass, audible }
}

/** Gain smoothing used per frame by the engine: exponential approach, ~95% after `fadeS` seconds (1.5 s). */
export function smoothToward(current: number, target: number, dt: number, fadeS = 1.5): number {
  const tau = fadeS / 3
  return target + (current - target) * Math.exp(-dt / tau)
}

export const toDb = (g: number) => (g <= 0 ? -Infinity : 20 * Math.log10(g))
