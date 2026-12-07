/**
 * Generative fire sound (bonfire brief §E): no long fire loop carries the sound. A quiet bed (the library's seamless fire
 * loop, well under the crackles) plus many short CC0 one-shots placed at random times: crackles in clusters that follow the
 * fire's own flicker, occasional pops, rare log-settling knocks and sap hisses. Each one-shot is a different slice, pitch,
 * level and position in the fire, so nothing ever repeats as a pattern and there is no loop seam to hear.
 *
 * Through the shared audio engine (src/audio/engine.ts, the town's `townAudio`): positional, fading with distance
 * (inverse model, refDistance/rolloff from bonfires.json), nothing scheduled beyond maxDistance (so the Whispering
 * Garden's quiet zone, the stage and the cafés never hear it), ambient bus (the user's ambient volume applies).
 */
import type { AudioParams } from './config';

export type FireSoundKind = 'crackle' | 'pop' | 'settle' | 'hiss';
export interface FireSoundEvent { t: number; kind: FireSoundKind; sound: string; gainDb: number; rate: number; dx: number; dz: number }
export const CRACKLE_POOLS = ['fire.crackle.a', 'fire.crackle.b', 'fire.crackle.c'];
const SOUND: Record<Exclude<FireSoundKind, 'crackle'>, string> = { pop: 'fire.pop', settle: 'fire.settle', hiss: 'fire.hiss' };

/** A small seeded random source (pure). */
export function rand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export interface Timeline { nextCrackle: number; nextPop: number; nextSettle: number; nextHiss: number; burst: number; r: () => number }
export function timeline(now: number, seed: number, a: AudioParams): Timeline {
  const r = rand(seed);
  const u = (lo: number, hi: number) => lo + r() * (hi - lo);
  return { nextCrackle: now + r() * 0.3, nextPop: now + u(a.pops[0], a.pops[1]) * 0.5, nextSettle: now + u(a.settle[0], a.settle[1]) * 0.6, nextHiss: now + u(a.hiss[0], a.hiss[1]) * 0.5, burst: 0, r };
}

/**
 * The events due before `until` (pure apart from the timeline's state). `heat` (about 0.6..1.4) is the fire's flicker now:
 * a brighter moment crackles more. Crackles come in little bursts (3-7 quick ones) between calmer stretches.
 */
export function due(tl: Timeline, until: number, a: AudioParams, heat: number, spread: number, out: FireSoundEvent[] = []): FireSoundEvent[] {
  out.length = 0;
  const r = tl.r;
  const jitter = () => ({ dx: (r() - 0.5) * spread, dz: (r() - 0.5) * spread });
  while (tl.nextCrackle < until) {
    const pool = CRACKLE_POOLS[Math.floor(r() * CRACKLE_POOLS.length)];
    out.push({ t: tl.nextCrackle, kind: 'crackle', sound: pool, gainDb: a.crackleGainDb + (r() - 0.6) * 9, rate: 0.82 + r() * 0.42, ...jitter() });
    // inside a burst the gaps are short; otherwise exponential gaps at the (heat-scaled) average rate
    if (tl.burst > 0) { tl.burst--; tl.nextCrackle += 0.035 + r() * 0.12; }
    else {
      if (r() < 0.16) tl.burst = 2 + Math.floor(r() * 5);
      const rate = Math.max(0.2, a.cracklesPerSecond * heat);
      tl.nextCrackle += Math.min(2.5, -Math.log(1 - r() * 0.999) / rate);
    }
  }
  const u = (lo: number, hi: number) => lo + r() * (hi - lo);
  while (tl.nextPop < until) { out.push({ t: tl.nextPop, kind: 'pop', sound: SOUND.pop, gainDb: a.popGainDb + (r() - 0.5) * 6, rate: 0.85 + r() * 0.3, ...jitter() }); tl.nextPop += u(a.pops[0], a.pops[1]); }
  while (tl.nextSettle < until) { out.push({ t: tl.nextSettle, kind: 'settle', sound: SOUND.settle, gainDb: a.crackleGainDb - 1 + (r() - 0.5) * 4, rate: 0.8 + r() * 0.25, ...jitter() }); tl.nextSettle += u(a.settle[0], a.settle[1]); }
  while (tl.nextHiss < until) { out.push({ t: tl.nextHiss, kind: 'hiss', sound: SOUND.hiss, gainDb: a.crackleGainDb - 4 + (r() - 0.5) * 4, rate: 0.9 + r() * 0.2, ...jitter() }); tl.nextHiss += u(a.hiss[0], a.hiss[1]); }
  out.sort((x, y) => x.t - y.t);
  return out;
}

/** Inverse-distance gain the engine's panner applies (pure; for tests and the distance gate). */
export function distanceGain(d: number, a: AudioParams): number {
  return a.refDistance / (a.refDistance + a.rolloff * Math.max(0, d - a.refDistance));
}
