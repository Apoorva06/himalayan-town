/** Named viewpoints for the stream playground and the review captures (camera, target; optional person x, z, yaw). */
export interface View {
  label: string; camera: [number, number, number]; target: [number, number, number]; person?: [number, number, number]; fov?: number;
  /** kneel and lean over the water (the ritual pose) */ pose?: 'stand' | 'kneel';
  /** looking through the person's own eyes: the body is drawn only in reflections */ selfView?: boolean;
}

export const VIEWS: Record<string, View> & Record<ViewIds, View> = {
  overview: { label: 'Overview (whole route)', camera: [64, 34, -62], target: [40, 0, -24] },
  square_waterfall: { label: 'Distant view from the square', camera: [0, 1.65, 0], target: [14.3, 58, -186.5], fov: 55 },
  rocky: { label: 'Rocky upstream', camera: [31.8, 3.4, -45.6], target: [25.6, 2.0, -56.5], person: [25.6, -50.2, 2.6] },
  spring_pool: { label: 'Spring pool', camera: [39.4, 2.6, -35.4], target: [33.6, -0.2, -39.8], person: [37.3, -39.9, 1.35] },
  reflection_spot: { label: 'Reflection spot (seen across the pool)', camera: [31.9, 0.75, -39.3], target: [35.9, 0.35, -39.55], person: [36.0, -39.55, 1.45], pose: 'kneel', fov: 45 },
  reflection_eye: { label: 'Reflection spot: kneel and look down (your face)', camera: [35.52, 1.02, -39.55], target: [35.2, -0.4, -39.55], person: [36.0, -39.55, 1.45], pose: 'kneel', selfView: true, fov: 60 },
  cafe: { label: 'Café reach from the balcony', camera: [33.15, 1.2, -18.0], target: [35.4, -0.6, -27.8], person: [32.4, -19.0, 2.9] },
  bridge: { label: 'Bridge and sign close-up', camera: [31.0, 1.55, -25.4], target: [33.3, 0.9, -28.0], person: [31.6, -29.0, -1.2], fov: 45 },
  bridge_from_balcony: { label: 'Bridge from a balcony seat', camera: [33.15, 1.2, -15.15], target: [35.0, 0.4, -28.6], fov: 55 },
  steps: { label: 'Steps into the deodars', camera: [38.3, 2.0, -36.6], target: [45.0, 2.6, -45.5], person: [41.6, -38.2, 2.2] },
  village: { label: 'Gentle village stretch', camera: [43.0, 1.8, -3.6], target: [53.0, -1.2, -1.6], person: [46.2, -4.0, -1.6] },
  cascade: { label: 'Downstream cascade', camera: [60.9, -1.2, 10.6], target: [57.7, -2.7, 7.3], person: [54.6, 4.8, 3.6], fov: 55 },
};

type ViewIds = 'overview' | 'square_waterfall' | 'rocky' | 'spring_pool' | 'reflection_spot' | 'reflection_eye' | 'cafe' | 'bridge' | 'bridge_from_balcony' | 'steps' | 'village' | 'cascade';
export type ViewId = ViewIds;
