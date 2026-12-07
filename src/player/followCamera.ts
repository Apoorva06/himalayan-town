/**
 * The follow camera's place behind the player, kept out of buildings (pure, testable).
 *
 * `free(x, z)` says where the camera may rest. `solid(x, z)` says what the line from the player to the camera may never pass
 * through (a building). Places that are neither (the clear zone in front of a wall, where you may be standing) may be passed
 * through on the way out, but the camera does not stop there.
 */
export type Where = (x: number, z: number) => boolean;

/**
 * The distance behind (along `heading`'s back direction): walking out from the player, it stops before anything solid, and
 * before the first place it may not rest once it has been somewhere free.
 */
export function cameraBack(px: number, pz: number, heading: number, want: number, free: Where, solid: Where = (x, z) => !free(x, z), min = 0.2, step = 0.05): number {
  const dx = -Math.sin(heading), dz = -Math.cos(heading);
  let seenFree = false;
  let best = min;
  for (let d = step; d <= want + 1e-9; d += step) {
    const x = px + dx * d, z = pz + dz * d;
    if (free(x, z)) {
      seenFree = true;
      best = Math.max(min, d);
    } else if (seenFree || solid(x, z)) {
      return seenFree ? best : min;
    }
  }
  return seenFree ? want : min;
}

/** Swings to try when straight behind is blocked (radians off the heading's back direction), nearest first. The last ones
 * bring the camera round in front, looking back at you: for when you stand close to a wall with no room behind or beside. */
const SWINGS = [0.35, 0.7, 1.05, 1.4, Math.PI / 2, 2.0, 2.5, Math.PI];

/**
 * Where the camera goes: straight behind if there is room for most of `want`; otherwise it swings round to the side
 * (a wall behind you: it slides along the wall) to the smallest angle that has room, keeping to the side it was already on.
 * Returns the swing angle and the distance.
 */
export function cameraPlace(px: number, pz: number, heading: number, want: number, free: Where, solid?: Where, lastSwing = 0): { swing: number; d: number } {
  const enough = want * 0.6;
  const straight = cameraBack(px, pz, heading, want, free, solid);
  if (lastSwing !== 0) {
    // already swung round: stay on that angle while it still has room, and come back straight behind only once that has
    // clearly more room (stops the camera flipping between angles as you turn on the spot; town camera, 4 Dec 2026)
    const kept = cameraBack(px, pz, heading + lastSwing, want, free, solid);
    // ...and only if the way round to it is clear too (swinging back across a wall would pull the camera in on the way)
    const clearWayBack = () => {
      for (let a = Math.abs(lastSwing) - 0.15; a > 0.05; a -= 0.15) if (cameraBack(px, pz, heading + Math.sign(lastSwing) * a, want, free, solid) < enough) return false;
      return true;
    };
    if (straight >= want * 0.85 && (kept < enough || clearWayBack())) return { swing: 0, d: straight };
    if (kept >= enough) return { swing: lastSwing, d: kept };
  }
  if (straight >= enough) return { swing: 0, d: straight };
  const first = lastSwing < 0 ? -1 : 1;
  let best = { swing: 0, d: straight };
  const tryAt = (a: number, s: number) => {
    const d = cameraBack(px, pz, heading + s * a, want, free, solid);
    if (d > best.d + 0.3) best = { swing: s * a, d };
    return d >= enough ? { swing: s * a, d } : null;
  };
  if (lastSwing !== 0) {
    // already swung to one side: swing further on that side before crossing over to the other (crossing over would sweep
    // the camera through the wall behind and pull it in)
    for (const a of SWINGS) if (a > Math.abs(lastSwing)) { const r = tryAt(a, first); if (r) return r; }
  }
  for (const a of SWINGS) {
    for (const s of [first, -first]) { const r = tryAt(a, s); if (r) return r; }
  }
  return best;
}

/** Eases the camera out to a longer distance, but comes in at once so it never passes through a wall. */
export function easeBack(current: number, target: number, dt: number): number {
  if (target < current) return target;
  return current + (target - current) * (1 - Math.pow(0.02, dt));
}
