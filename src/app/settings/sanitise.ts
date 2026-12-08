export type Quality = 'low' | 'medium' | 'high';
export type CameraView = 'close' | 'first' | 'overhead';
export interface Settings {
  quality: Quality;
  /** True while `quality` is still the auto-detected pick (autoTier.ts), not a choice the person made in Settings. Once
   * they change Picture quality themselves, this goes false and auto-detection never overrides it again. */
  qualityAuto: boolean;
  reducedMotion: boolean;
  music: number; ambient: number; voice: number; // 0..1
  muted: boolean;
  /** Floating place names while walking (off by default: immersive). The tour overview always shows them. */
  placeLabels: boolean;
  /** Walking view: close behind (default), first person, or the high overhead navigation view. */
  cameraMode: CameraView;
  /** Assisted walking (approved 7 Dec 2026): click or tap the ground to walk there. */
  assistedWalking: boolean;
  /** Gentle help along roads while holding forward (part of assisted walking). */
  roadHelp: boolean;
  /** Keep walking after a click-to-walk arrives or the keys are released (stop with S, E or a click on the avatar). */
  keepWalking: boolean;
}

export const DEFAULTS: Settings = { quality: 'medium', qualityAuto: true, reducedMotion: false, music: 0.7, ambient: 0.7, voice: 0.8, muted: false, placeLabels: false, cameraMode: 'close', assistedWalking: true, roadHelp: true, keepWalking: true };

/** Returns valid settings from untrusted input, falling back to defaults field by field. */
export function sanitise(input: unknown, fallback: Settings = DEFAULTS): Settings {
  const v = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const volume = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : d);
  const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
  return {
    quality: v.quality === 'low' || v.quality === 'medium' || v.quality === 'high' ? v.quality : fallback.quality,
    qualityAuto: bool(v.qualityAuto, fallback.qualityAuto),
    reducedMotion: bool(v.reducedMotion, fallback.reducedMotion),
    music: volume(v.music, fallback.music),
    ambient: volume(v.ambient, fallback.ambient),
    voice: volume(v.voice, fallback.voice),
    muted: bool(v.muted, fallback.muted),
    placeLabels: bool(v.placeLabels, fallback.placeLabels),
    cameraMode: v.cameraMode === 'close' || v.cameraMode === 'first' || v.cameraMode === 'overhead' ? v.cameraMode : fallback.cameraMode,
    assistedWalking: bool(v.assistedWalking, fallback.assistedWalking),
    roadHelp: bool(v.roadHelp, fallback.roadHelp),
    keepWalking: bool(v.keepWalking, fallback.keepWalking),
  };
}
