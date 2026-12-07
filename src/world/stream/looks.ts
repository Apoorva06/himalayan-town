/**
 * Light moods for the stream (dusk -> twilight -> night, plus the lantern-lit evening). Pure data: the playground applies
 * the scene lights; StreamWorld.setLook applies the water, mist, lantern and sky parts.
 */
export type LookId = 'dusk' | 'evening' | 'twilight' | 'night';

export interface Look {
  label: string;
  sky: { top: string; horizon: string; glow: string };
  fog: { color: string; density: number };
  sun: { color: string; intensity: number; dir: [number, number, number] };
  hemi: { sky: string; ground: string; intensity: number };
  lanterns: number;
  windows: number;
  mist: { opacity: number; color: string };
  water: { shallow: string; deep: string; ambient: number };
  stars: number;
  waterfall: number;
}

export const LOOKS: Record<LookId, Look> = {
  dusk: {
    label: 'Golden dusk',
    sky: { top: '#6d7fb8', horizon: '#ffc995', glow: '#ffb066' },
    fog: { color: '#b9a3a6', density: 0.0065 },
    sun: { color: '#ffb066', intensity: 2.1, dir: [-0.82, 0.2, -0.3] },
    hemi: { sky: '#a9b6d6', ground: '#4a4048', intensity: 0.75 },
    lanterns: 0.5, windows: 0.7,
    mist: { opacity: 0.38, color: '#f1dcd2' },
    water: { shallow: '#86a89c', deep: '#0b2629', ambient: 0.95 },
    stars: 0, waterfall: 1.05,
  },
  evening: {
    label: 'Lantern-lit evening',
    sky: { top: '#16224a', horizon: '#4d4366', glow: '#6b4f6f' },
    fog: { color: '#262a44', density: 0.012 },
    sun: { color: '#7f8fd6', intensity: 0.22, dir: [-0.7, 0.25, -0.5] },
    hemi: { sky: '#5462a0', ground: '#100e17', intensity: 0.42 },
    lanterns: 1.7, windows: 1.6,
    mist: { opacity: 0.36, color: '#8a8fa8' },
    water: { shallow: '#587a70', deep: '#061518', ambient: 0.38 },
    stars: 0.35, waterfall: 0.5,
  },
  twilight: {
    label: 'Blue twilight',
    sky: { top: '#2e3a68', horizon: '#a47f9a', glow: '#c08a8a' },
    fog: { color: '#454868', density: 0.009 },
    sun: { color: '#8ea4ff', intensity: 0.55, dir: [-0.85, 0.12, -0.4] },
    hemi: { sky: '#5b6fae', ground: '#1b1a2c', intensity: 0.68 },
    lanterns: 1.1, windows: 1.2,
    mist: { opacity: 0.32, color: '#a9a8bf' },
    water: { shallow: '#6a8d82', deep: '#09201f', ambient: 0.6 },
    stars: 0.2, waterfall: 0.75,
  },
  night: {
    label: 'Starry night',
    sky: { top: '#050914', horizon: '#18203c', glow: '#1e2a4a' },
    fog: { color: '#0c1122', density: 0.013 },
    sun: { color: '#a9bcff', intensity: 0.32, dir: [0.35, 0.6, -0.35] },
    hemi: { sky: '#22305a', ground: '#07080f', intensity: 0.32 },
    lanterns: 1.9, windows: 1.8,
    mist: { opacity: 0.34, color: '#606a88' },
    water: { shallow: '#41594f', deep: '#040f12', ambient: 0.24 },
    stars: 1, waterfall: 0.35,
  },
};
