/**
 * The ground's height under the visitor (stabilisation fix 9, 7 Dec 2026): one shared hook for steps, platforms, ramps,
 * bridges and, later, terrain. Anything with a walkable surface registers a height function (world coordinates; null where
 * it has no surface); the highest answer wins, and the open ground is 0. The player's feet, eyes and camera follow it.
 * Terrain (the landscape branch's terrain B) registers here too, with no change to the player or the camera.
 */
export type HeightFn = (x: number, z: number) => number | null;
const providers = new Map<string, HeightFn>();

export function setGroundProvider(id: string, fn: HeightFn | null): void { if (fn) providers.set(id, fn); else providers.delete(id); }

export function groundHeight(x: number, z: number): number {
  let h = 0;
  for (const f of providers.values()) { const v = f(x, z); if (v !== null && v > h) h = v; }
  return h;
}

/**
 * The height the body and the camera use this frame (pure): it follows the ground quickly when stepping up or down a stair
 * (about 0.08 s), so each riser is a short smooth lift, not a jump; very large changes (a teleport) are taken at once.
 */
export function followGround(current: number, target: number, dt: number): number {
  if (Math.abs(target - current) > 1.5) return target;
  return current + (target - current) * (1 - Math.exp(-dt / 0.08));
}

// test only: the ground height at a point (diagnostics)
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('test')) Object.assign(window, { __groundHeight: groundHeight });
