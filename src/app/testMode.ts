export const PARAMS = new URLSearchParams(window.location.search);
export const TEST = PARAMS.has('test');
export const POSES: Record<string, { x: number; z: number; heading: number }> = {
  entrance: { x: 0, z: 46, heading: Math.PI },
  'square-tree': { x: 3, z: 6, heading: Math.atan2(-8, -11) },
  'square-stage': { x: -2, z: -2, heading: Math.atan2(15, -1) },
  lane: { x: 0, z: 38, heading: Math.PI },
  cafe: { x: 20, z: -8, heading: Math.atan2(5, -14) },
  spring: { x: 34, z: -32, heading: Math.atan2(-3, -6) },
  bonfire: { x: -22, z: -44, heading: Math.PI },
};
export const POSE = TEST ? POSES[PARAMS.get('pose') ?? ''] : undefined;
