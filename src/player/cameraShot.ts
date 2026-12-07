import * as THREE from 'three';

/**
 * A short framed shot over the shared follow camera (the wish's bloom close-up). While a shot is set, the camera eases
 * (0.8 s) from the rig's view to the shot's, and back (1.0 s) when it is cleared; the rig keeps running underneath, so
 * leaving the shot is seamless. One shot at a time; per-frame state stays out of React.
 */
export type ShotFn = (pos: THREE.Vector3, look: THREE.Vector3) => void;
const shot = { fn: null as ShotFn | null, w: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() };

export function setShot(fn: ShotFn): void { shot.fn = fn; }
export function clearShot(): void { shot.fn = null; }
export const shotActive = () => shot.w > 0.001;

/** Blend the rig's camera (pos, look: changed in place) towards the shot for this frame. */
export function applyShot(pos: THREE.Vector3, look: THREE.Vector3, dt: number): void {
  const want = shot.fn ? 1 : 0;
  shot.w += Math.sign(want - shot.w) * Math.min(Math.abs(want - shot.w), dt / (want ? 0.8 : 1.0));
  if (shot.w <= 0.001) return;
  shot.fn?.(shot.pos, shot.look); // after clearing, the last framing is kept while easing out
  const k = shot.w * shot.w * (3 - 2 * shot.w);
  pos.lerp(shot.pos, k); look.lerp(shot.look, k);
}
