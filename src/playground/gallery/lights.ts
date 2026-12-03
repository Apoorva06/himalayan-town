/**
 * Gallery lighting presets (ML1). Day, dusk and twilight use the Material Playground's values (Playground.tsx LIGHTS) so a
 * material judged here looks the same on the houses; lanterns = warm point lights along the swatch row, on at dusk and
 * twilight ("blue twilight with warm lantern light"). lamps = the scene's own lamps, candles and hearth (always lit, scaled).
 */
export type GalleryLight = 'day' | 'dusk' | 'twilight' | 'night';
export interface LightPreset {
  label: string; sun: string; sunIntensity: number; sunPos: [number, number, number]; sky: string; ground: string; hemi: number;
  background: string; env: number; lanterns: number; lamps: number;
}

export const GALLERY_LIGHTS: Record<GalleryLight, LightPreset> = {
  day: { label: 'Daylight', sun: '#fff6e8', sunIntensity: 3.2, sunPos: [10, 18, 8], sky: '#cfe3ff', ground: '#6b6a5e', hemi: 1.1, background: '#a9c4e0', env: 0.8, lanterns: 0, lamps: 0.6 },
  dusk: { label: 'Golden dusk', sun: '#ffb066', sunIntensity: 2.2, sunPos: [-14, 6, 9], sky: '#ffcf9e', ground: '#3a2f4a', hemi: 0.9, background: '#caa7a6', env: 0.35, lanterns: 1.2, lamps: 1 },
  night: { label: 'Starry night', sun: '#a9bcff', sunIntensity: 0.28, sunPos: [10, 20, 6], sky: '#22305a', ground: '#07080f', hemi: 0.4, background: '#060a18', env: 0.06, lanterns: 3.5, lamps: 1.8 },
  twilight: { label: 'Blue twilight + lanterns', sun: '#8ea4ff', sunIntensity: 0.55, sunPos: [-14, 3, 12], sky: '#5b6fae', ground: '#1b1a2c', hemi: 0.75, background: '#2e3a68', env: 0.18, lanterns: 3.5, lamps: 1.4 },
};
/** The three lights of the brief (side by side); night is an extra single view for checking window glow. */
export const LIGHT_ORDER: GalleryLight[] = ['day', 'dusk', 'twilight'];
export const ALL_LIGHTS: GalleryLight[] = ['day', 'dusk', 'twilight', 'night'];
