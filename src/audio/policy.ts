// Small pure policies used by the engine: format choice, multiplayer event de-duplication, ducking envelope,
// voice limiting and footsteps. Each is unit-tested (tests/unit/audio-*.test.ts).

// ---- format (A01.3, AUD-08) ---------------------------------------------------------------------------------
export type AudioFormat = 'webm' | 'mp3'

/** Opus in WebM when the browser says it can play it ("probably" or "maybe"), otherwise MP3. */
export function chooseFormat(canPlayType: (mime: string) => string): AudioFormat {
  const opus = canPlayType('audio/webm; codecs="opus"')
  return opus === 'probably' || opus === 'maybe' ? 'webm' : 'mp3'
}

// ---- multiplayer safety (no networking here; rules in SOUND_DESIGN_SPEC §8) ----------------------------------
export type EventOrigin = 'local' | 'remote'

/**
 * Remembers event ids for `ttlS` seconds so an event that arrives twice (echo of our own action, retransmit,
 * reconnect replay) plays once. Pure apart from the clock passed in.
 */
export class EventDeduper {
  private seen = new Map<string, number>()
  private readonly ttlS: number
  private readonly max: number
  constructor(ttlS = 30, max = 1024) {
    this.ttlS = ttlS
    this.max = max
  }

  /** true if this id is new (play it), false if it is a duplicate. */
  accept(id: string, now: number): boolean {
    for (const [k, t] of this.seen) {
      if (now - t > this.ttlS || this.seen.size > this.max) this.seen.delete(k)
      else break // Map keeps insertion order: the rest are newer
    }
    if (this.seen.has(id)) return false
    this.seen.set(id, now)
    return true
  }
}

/** Should this client play the event? Local-only sounds (own footsteps, UI) never play for remote events. */
export function shouldPlay(localOnly: boolean, origin: EventOrigin): boolean {
  return !(localOnly && origin === 'remote')
}

// ---- ducking (A06.4, AUD-04) --------------------------------------------------------------------------------
export const DUCK_DB = -6
export const DUCK_ATTACK_S = 0.15
export const DUCK_RELEASE_S = 1.0

/**
 * One step of the ducking envelope in dB: moves toward −6 dB while voice/performance is active (reaching it
 * within 150 ms) and back to 0 dB within 1 s after it stops. Linear in dB.
 */
export function duckStep(currentDb: number, active: boolean, dt: number): number {
  if (active) return Math.max(DUCK_DB, currentDb + (DUCK_DB / DUCK_ATTACK_S) * dt)
  return Math.min(0, currentDb - (DUCK_DB / DUCK_RELEASE_S) * dt)
}

// ---- voice limiting (A01.7, AUD-09) -------------------------------------------------------------------------
export const MAX_VOICES = 32
export const MOBILE_MAX_VOICES = 16
export const INAUDIBLE = 0.001 // −60 dB

/** Keep the loudest audible voices up to the limit; returns the ids to keep, loudest first. */
export function selectVoices(audible: Record<string, number>, max = MAX_VOICES): string[] {
  return Object.entries(audible)
    .filter(([, g]) => g >= INAUDIBLE)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([id]) => id)
}

// ---- footsteps (A04.1) --------------------------------------------------------------------------------------
export type GroundMaterial = 'snow' | 'stone' | 'wood' | 'bridge'

export const FOOTSTEP_SOUND: Record<GroundMaterial, string> = {
  snow: 'steps.snow', stone: 'steps.stone', wood: 'steps.wood', bridge: 'steps.bridge',
}

/** Gain and playback rate for a footstep at `speed` m/s (walk ≈ 1.4, run ≈ 3.5): faster = a little louder and brighter. */
export function footstepParams(speed: number, jitter: number): { gainDb: number; rate: number } {
  const s = Math.min(1, Math.max(0, (speed - 0.5) / 3))
  return { gainDb: -6 + 6 * s + (jitter - 0.5) * 3, rate: 0.97 + 0.06 * s + (jitter - 0.5) * 0.04 }
}
