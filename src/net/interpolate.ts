/**
 * Smooth movement for other players (interpolation).
 *
 * Positions arrive about 12 times a second, and not evenly. Drawing each one as it arrives
 * would look jerky, so every remote player is shown slightly in the past (DELAY_MS) and
 * placed between the two updates around that moment. Pure functions, unit-tested.
 */
import { wrapAngle } from './protocol';

export const DELAY_MS = 120;
export const MAX_SAMPLES = 24;
/** If updates stop, hold the last position instead of guessing ahead. */
export type Sample = { t: number; x: number; z: number; h: number; m: 0 | 1 };

export function pushSample(buf: Sample[], s: Sample): void {
  if (buf.length && s.t <= buf[buf.length - 1].t) return; // out of order or duplicate
  buf.push(s);
  if (buf.length > MAX_SAMPLES) buf.splice(0, buf.length - MAX_SAMPLES);
}

/** Position at time t (ms, same clock as the samples). Null when there is nothing yet. */
export function sampleAt(buf: Sample[], t: number): Omit<Sample, 't'> | null {
  if (!buf.length) return null;
  if (t <= buf[0].t) return { x: buf[0].x, z: buf[0].z, h: buf[0].h, m: buf[0].m };
  const last = buf[buf.length - 1];
  if (t >= last.t) return { x: last.x, z: last.z, h: last.h, m: last.m };
  let i = buf.length - 1;
  while (buf[i - 1].t > t) i--;
  const a = buf[i - 1];
  const b = buf[i];
  const k = (t - a.t) / (b.t - a.t);
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, h: wrapAngle(a.h + wrapAngle(b.h - a.h) * k), m: k < 0.5 ? a.m : b.m };
}
