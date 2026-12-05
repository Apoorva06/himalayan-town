/**
 * Water sound mix (pure, unit-tested): each loop sits at a point on the stream and fades with the listener's distance,
 * so walking downstream crossfades trickle -> rush -> murmur -> cascade. Equal-power normalisation keeps the total loudness
 * steady where two sources overlap, and each source is panned by its bearing from the listener.
 */
export interface Source { x: number; z: number; radius: number; gain: number }
export interface Listener { x: number; z: number; /** facing, radians: 0 looks towards -z (north), positive turns east */ yaw: number }
export interface Mix { gain: number; pan: number }

/** 1 at the source, easing to 0 at its radius (smoothstep from 15% of the radius). */
export function falloff(distance: number, radius: number): number {
  const t = Math.min(1, Math.max(0, (distance / radius - 0.15) / 0.85));
  return 1 - t * t * (3 - 2 * t);
}

export function streamMix(listener: Listener, sources: Source[], master = 1): Mix[] {
  const w = sources.map((s) => falloff(Math.hypot(s.x - listener.x, s.z - listener.z), s.radius));
  const power = Math.sqrt(Math.max(1, w.reduce((a, b) => a + b * b, 0)));
  return sources.map((s, i) => {
    const bearing = Math.atan2(s.x - listener.x, -(s.z - listener.z)); // 0 = north, east positive
    const near = Math.hypot(s.x - listener.x, s.z - listener.z) < 1.5;
    return { gain: (master * s.gain * w[i]) / power, pan: near ? 0 : Math.max(-1, Math.min(1, Math.sin(bearing - listener.yaw) * 0.8)) };
  });
}

/** Per-frame smoothing towards a target gain (no zipper noise): time constant in seconds. */
export const approach = (current: number, target: number, dt: number, tau = 0.25) => current + (target - current) * (1 - Math.exp(-dt / tau));
