/**
 * The fire's light, through the town's shared light pool (lightDirector.ts): each fire is ONE data source (no new
 * three.js light, so the town's point-light count never changes and no shader recompiles). Its intensity follows a smooth,
 * irregular flicker (several slow noise octaves, a rare gentle dip, never a strobe), the same curve that drives the
 * flames' brightness, the coal breathing and the fire's own glow on its clearing.
 */
import * as THREE from 'three';
import type { LightParams } from './config';

/** Smooth 1D value noise in [0, 1] (pure). */
export function vnoise(t: number, seed: number): number {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  const h = (n: number) => { const s = Math.sin((n + seed * 101.3) * 127.1) * 43758.5453; return s - Math.floor(s); };
  return h(i) * (1 - u) + h(i + 1) * u;
}

/**
 * Flicker multiplier around 1 (pure): a slow swell (seconds), a mid flutter and a fine shimmer, plus now and then a soft
 * dip as a log settles. `depth` is the size of the variation (0.16 = about ±16%). Smooth: no step between frames.
 */
export function fireFlicker(t: number, seed: number, depth: number): number {
  const slow = vnoise(t * 0.55, seed) - 0.5;
  const mid = vnoise(t * 2.1, seed + 3) - 0.5;
  const fine = vnoise(t * 6.3, seed + 7) - 0.5;
  const dipGate = vnoise(t * 0.17, seed + 11);
  const dip = dipGate > 0.82 ? (dipGate - 0.82) / 0.18 : 0;
  return Math.max(0.55, 1 + depth * (1.1 * slow + 0.7 * mid + 0.3 * fine) * 1.4 - dip * depth * 1.2);
}

/** Largest change of the flicker between two frames at 60 fps over a time range (for the no-strobe test). */
export function maxFrameStep(seed: number, depth: number, seconds = 60, fps = 60): number {
  let prev = fireFlicker(0, seed, depth), worst = 0;
  for (let i = 1; i < seconds * fps; i++) { const v = fireFlicker(i / fps, seed, depth); worst = Math.max(worst, Math.abs(v - prev)); prev = v; }
  return worst;
}

/** The fire's data source for the light pool. The same object is updated every frame (the pool keys sources by identity). */
export interface FireSource { x: number; y: number; z: number; color: THREE.Color; intensity: number; distance: number; decay: number }
export function fireSource(x: number, groundY: number, z: number, p: LightParams): FireSource {
  return { x, y: groundY + p.height, z, color: new THREE.Color(p.colour), intensity: p.intensity, distance: p.range, decay: p.decay };
}
