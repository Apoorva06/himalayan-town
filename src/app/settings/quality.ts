import type { Quality } from './sanitise';
import { useSettings } from './store';

/**
 * What the Picture quality setting changes (stabilisation fix 8, 7 Dec 2026). One table for the whole town, so every system
 * reads the same profile instead of its own guess. "medium" is today's look; "low" is for weak laptops and phones.
 *
 * - dpr: device-pixel-ratio range for the canvas (live).
 * - antialias: multisampling; set when the canvas is created (the setting takes effect after a reload).
 * - lodScale: multiplies house LOD and venue small-prop distances (lower = simpler sooner).
 * - lightPool: real point lights in the town's light director. Fixed for the session (changing it recompiles every shader).
 */
export interface QualityProfile { dpr: [number, number]; antialias: boolean; lodScale: number; lightPool: number;
  /** post anti-aliasing against the shimmer of fine patterns while moving (AntiAlias.tsx), set when the page starts */
  aa: 'off' | 'smaa' | 'fxaa';
  /** falling snowflakes in the town (both layers together) */
  snow: number;
  /** model copies whose pictures stay compressed in graphics memory (materials/smallModels.ts), set when the town starts */
  smallModels: boolean }
export const QUALITY: Record<Quality, QualityProfile> = {
  low: { dpr: [1, 1], antialias: false, lodScale: 0.7, lightPool: 4, aa: 'fxaa', snow: 2400, smallModels: true },
  medium: { dpr: [1, 1.5], antialias: true, lodScale: 1, lightPool: 5, aa: 'fxaa', snow: 5000, smallModels: true },
  high: { dpr: [1, 2], antialias: true, lodScale: 1.25, lightPool: 5, aa: 'fxaa', snow: 8000, smallModels: false },
};
/** The profile now (outside React; per-frame code reads this). */
export const qualityNow = (): QualityProfile => QUALITY[useSettings.getState().quality];
/** The profile the page started with (for things fixed per session: antialias, the light pool). */
export const QUALITY_AT_START: QualityProfile = qualityNow();
