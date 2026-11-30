export type Quality = 'low' | 'medium' | 'high';
export interface Settings {
  quality: Quality;
  reducedMotion: boolean;
  music: number; ambient: number; voice: number; // 0..1
  muted: boolean;
}

export const DEFAULTS: Settings = { quality: 'medium', reducedMotion: false, music: 0.7, ambient: 0.7, voice: 0.8, muted: false };

/** Returns valid settings from untrusted input, falling back to defaults field by field. */
export function sanitise(input: unknown, fallback: Settings = DEFAULTS): Settings {
  const v = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const volume = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : d);
  const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
  return {
    quality: v.quality === 'low' || v.quality === 'medium' || v.quality === 'high' ? v.quality : fallback.quality,
    reducedMotion: bool(v.reducedMotion, fallback.reducedMotion),
    music: volume(v.music, fallback.music),
    ambient: volume(v.ambient, fallback.ambient),
    voice: volume(v.voice, fallback.voice),
    muted: bool(v.muted, fallback.muted),
  };
}
