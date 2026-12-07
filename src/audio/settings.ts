// Audio settings (A06.1): independent bus volumes, mute all, captions; persisted in localStorage.
import type { BusName } from './types'

export interface AudioSettings {
  master: number
  buses: Record<BusName, number>
  muted: boolean
  captions: boolean
}

export const AUDIO_SETTINGS_KEY = 'himalayan-town.audio.v1'

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 0.9,
  buses: { ambient: 0.8, music: 0.7, voice: 1.0, interaction: 0.7 },
  muted: false,
  captions: false,
}

const clamp01 = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d)

/** Parse stored settings, falling back field by field (pure; tested). */
export function parseAudioSettings(raw: string | null): AudioSettings {
  const d = DEFAULT_AUDIO_SETTINGS
  let o: Partial<AudioSettings> = {}
  try { o = raw ? JSON.parse(raw) : {} } catch { o = {} }
  const b: Partial<Record<BusName, number>> = (o && typeof o.buses === 'object' && o.buses) || {}
  return {
    master: clamp01(o.master, d.master),
    buses: {
      ambient: clamp01(b.ambient, d.buses.ambient), music: clamp01(b.music, d.buses.music),
      voice: clamp01(b.voice, d.buses.voice), interaction: clamp01(b.interaction, d.buses.interaction),
    },
    muted: typeof o.muted === 'boolean' ? o.muted : d.muted,
    captions: typeof o.captions === 'boolean' ? o.captions : d.captions,
  }
}

export function loadAudioSettings(): AudioSettings {
  try { return parseAudioSettings(localStorage.getItem(AUDIO_SETTINGS_KEY)) } catch { return parseAudioSettings(null) }
}

export function saveAudioSettings(s: AudioSettings) {
  try { localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(s)) } catch { /* private mode: keep in memory */ }
}
