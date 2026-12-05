export const PARAMS = new URLSearchParams(window.location.search);
export const TEST = PARAMS.has('test');
export const POSES: Record<string, { x: number; z: number; heading: number }> = {
  entrance: { x: 0, z: 46, heading: Math.PI },
  'square-tree': { x: 3, z: 6, heading: Math.atan2(-8, -11) },
  'square-stage': { x: -2, z: -2, heading: Math.atan2(15, -1) },
  lane: { x: 0, z: 38, heading: Math.PI },
  cafe: { x: 20, z: -8, heading: Math.atan2(5, -14) },
  // moved on 2 Dec 2026: the old spot is now inside the café's planted screen. This is on the new path, facing the spring.
  spring: { x: 39.5, z: -31.2, heading: Math.atan2(-6.5, -6.3) },
  bonfire: { x: -22, z: -44, heading: Math.PI },
  'mt-doorstep': { x: 6.4, z: 10, heading: Math.PI / 2 },
  'mt-inside': { x: 11.6, z: 10.2, heading: Math.PI / 2 },
  'mt-fire-walk': { x: 15.6, z: 10, heading: Math.PI / 2 },
  'mt-approach': { x: 5.2, z: 10, heading: Math.PI / 2 }, // 4.3 m in front of the porch, facing the door
  // International café: the doorstep, inside facing the glass, on the balcony, and before the footbridge
  'ic-doorstep': { x: 23.3, z: -14.2, heading: Math.PI },
  'ic-inside': { x: 23.3, z: -20.2, heading: Math.PI / 2 },
  'ic-balcony': { x: 32.2, z: -19.4, heading: Math.PI / 2 },
  'ic-bridge': { x: 30.2, z: -29.0, heading: Math.PI / 2 },
  // the follow camera near the café (2 Dec 2026): inside facing the door, and outside with your back to the rear and front walls
  'ic-to-door': { x: 23.3, z: -20.2, heading: 0 },
  'ic-back-wall': { x: 24.0, z: -27.0, heading: Math.PI },
  'ic-front-wall': { x: 28.0, z: -17.0, heading: 0 },
  // UX audit walkthrough start (2 Dec 2026): on the lane 8 m in front of the café, facing its door
  'ic-approach': { x: 23.3, z: -9.0, heading: Math.PI },
};
// a pose also works without ?test=1 (normal animation, used by the recorded walkthrough)
export const POSE = POSES[PARAMS.get('pose') ?? ''];

/** Fixed review cameras (?test=1&shot=name). hide = the roof and ceiling are hidden, as when the player is inside. */
export const SHOTS: Record<string, { pos: [number, number, number]; look: [number, number, number]; hide?: boolean; fov?: number; ic?: boolean }> = {
  'mt-front': { pos: [1.5, 2.1, 14.8], look: [11, 2.3, 10] },
  'mt-corner': { pos: [5.5, 4.4, 2.4], look: [14, 2.9, 10] },
  'mt-porch': { pos: [5.2, 1.7, 10.6], look: [9.6, 1.9, 10], fov: 60 },
  'mt-top': { pos: [10.2, 8.4, 17.2], look: [14.2, 0.3, 9.7], hide: true },
  'mt-fire': { pos: [10.3, 1.55, 11.8], look: [18, 1.2, 9.6], fov: 62 },
  'mt-table': { pos: [17.5, 1.75, 12.6], look: [10.8, 0.9, 8.3], fov: 62 },
  'mt-counter': { pos: [10.4, 1.6, 12.9], look: [16.4, 1.1, 7.3], fov: 62 },
  'mt-door': { pos: [14.6, 1.6, 8.0], look: [9.5, 1.2, 10.2], fov: 62 },
  // The Mountain Table, eye-level review views (2 Dec 2026): entrance, the two signature tables, fireplace, whole room
  'mt-entrance': { pos: [3.6, 1.65, 11.2], look: [9.6, 2.0, 10.0], fov: 55 },
  'mt-evening': { pos: [1.2, 2.4, 17.5], look: [12.5, 2.6, 9.6], fov: 50 },
  'mt-communal': { pos: [11.5, 1.5, 10.6], look: [13.7, 0.75, 8.6], fov: 58 },
  'mt-traveller': { pos: [13.4, 1.45, 10.4], look: [11.8, 0.45, 11.9], fov: 58 },
  'mt-fireplace': { pos: [14.4, 1.45, 10.5], look: [17.6, 0.95, 9.95], fov: 60 },
  'mt-interior': { pos: [10.4, 1.7, 12.7], look: [16.6, 1.0, 8.2], fov: 72 },
  'mt-interior-2': { pos: [17.3, 1.7, 7.3], look: [11.0, 0.9, 12.2], fov: 72 },
  'mt-sign': { pos: [6.6, 3.1, 11.2], look: [9.5, 3.2, 10.0], fov: 55 },
  'mt-board': { pos: [5.4, 1.5, 13.6], look: [8.3, 0.8, 11.6], fov: 50 },
  'mt-crowd-top': { pos: [9.3, 9.2, 15.8], look: [14.1, 0.2, 9.8], hide: true, fov: 55 },
  // far-away low detail (T2, 4 Dec 2026): the same spots before and after; distances to The Mountain Table's footprint
  'vd-ic-window': { pos: [23.3, 1.65, -18.6], look: [14, 2.0, 10], fov: 60 },  // inside the International café, 25 m
  'vd-ic-door': { pos: [23.3, 1.7, -14.4], look: [14, 2.0, 10], fov: 60 },     // on its doorstep, 22 m
  'vd-street': { pos: [3.0, 1.7, -14.5], look: [14, 2.2, 10], fov: 60 },       // the lane south of the square, 22 m
  'vd-square': { pos: [-12.0, 1.7, 19.0], look: [14, 2.2, 10], fov: 60 },     // across the square, 22 m
  'vd-band': { pos: [-0.5, 1.7, 22.0], look: [14, 2.2, 10], fov: 60 },        // 13 m: always full detail (the porch side)
  // International café (ic: true hides its roof when hide is set)
  'ic-front': { pos: [24, 2.6, -3.0], look: [24.6, 3.5, -20], fov: 52 },
  'ic-entrance': { pos: [23.3, 1.6, -12.6], look: [23.3, 1.95, -18], fov: 62 },
  'ic-three-quarter': { pos: [38.5, 3.4, -7.5], look: [24.5, 2.8, -21], fov: 52 },
  'ic-gallery': { pos: [28.8, 2.4, -10.6], look: [23.8, 3.6, -17.6], fov: 54 },
  'ic-east': { pos: [47, 4.6, -21], look: [30, 1.6, -21], fov: 50 },
  'ic-corner': { pos: [40, 4.2, -9], look: [28, 2.4, -22] },
  'ic-balcony': { pos: [31.4, 1.7, -14.9], look: [33.2, 0.9, -22], fov: 62 },
  'ic-bay': { pos: [29.9, 1.25, -25.6], look: [36, -0.6, -24.6], hide: true, ic: true, fov: 62 },
  'ic-top': { pos: [24, 10.5, -13], look: [25.5, 0.4, -22], hide: true, ic: true },
  'ic-counter': { pos: [30.2, 1.7, -18.6], look: [21, 1.1, -24.2], hide: true, ic: true, fov: 64 },
  'ic-glass': { pos: [23.2, 1.7, -21.8], look: [31, 2.4, -21.2], hide: true, ic: true, fov: 64 },
  'ic-bridge': { pos: [30.5, 1.9, -31.5], look: [36.5, -0.4, -28.6], fov: 60 },
  'ic-stream': { pos: [39, 2.0, -25], look: [35, -0.6, -36], fov: 58 },
  'ic-mountains': { pos: [32.7, 1.2, -19.0], look: [95, 14, -20], fov: 58 },
  // International café visual pass (v5, 2 Dec 2026): identical cameras for before/after (?cafeLook=v4 shows the old look).
  // Inside views keep the roof and ceiling, as the visitor sees them.
  'icv-entrance': { pos: [23.9, 1.62, -18.25], look: [25.6, 1.25, -23.6], fov: 66 },
  'icv-communal': { pos: [26.6, 1.62, -19.0], look: [21.6, 0.95, -22.6], fov: 64 },
  'icv-fireplace': { pos: [25.5, 1.6, -19.4], look: [25.5, 0.85, -24.4], fov: 62 },
  'icv-piano': { pos: [24.9, 1.6, -22.6], look: [28.1, 1.0, -18.2], fov: 62 },
  'icv-balcony': { pos: [31.5, 1.65, -15.0], look: [33.0, 0.85, -22.0], fov: 64 },
  'icv-terrace': { pos: [37.6, 1.7, -24.6], look: [32.4, 0.7, -18.4], fov: 60 },
  'icv-exterior': { pos: [38.5, 3.4, -7.5], look: [24.5, 2.8, -21], fov: 52 },
};
export const SHOT = TEST ? SHOTS[PARAMS.get('shot') ?? ''] : undefined;
