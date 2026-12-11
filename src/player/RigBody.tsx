/**
 * The visitor's rigged body (bonfire brief, behind &bonfire=1 / &body=rig until approved): the CC0 Quaternius character on
 * the shared skeleton (Mixamo bone names) with the animation library's clips: idle, walk and brisk walk by speed (the
 * step lengthened and the playback matched to the ground speed, so the feet stay planted; backwards plays in reverse), and the seated set through the seat state machine (seat.ts): sit down, the seated idle for the seat's height,
 * hands to the fire, rubbing hands, chai, stand up. Clips are asked for by name through BONFIRE_CLIPS (clips.ts), so a
 * downloaded Mixamo clip replaces the hand-keyed one without code changes.
 *
 * Mounted inside the Player's body group (which carries the position and heading). Seated clips are fitted to the seat's
 * height when they load (src/anim/library/mixamo.ts), so the hips rest on the seat and the feet on the ground.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCharacter } from '../anim/library/loader';
import { findBone } from '../anim/library/skeleton';
import { playerMotion } from './input';
import { playerSeat, SIT_DOWN_S, STAND_UP_S } from './seat';
import { clipFor, seatHeightOf } from '../world/bonfire/clips';
import bodyUrl from '../anim/playground/assets/quaternius-woman-test.glb?url';

/** Turn-in-place clips: how fast each turns the body (radians a second, measured on the Mixamo clips). */
const TURN_RATE = { 'turn.left': 2.2, 'turn.right': 1.3 } as Record<string, number>;
/** Standing about: the breathing idle, now and then another. */
const IDLES = ['idle', 'idle.shift', 'idle', 'idle.happy'];
/** The brisk walk takes over above the first speed and hands back below the second, m/s. */
const BRISK_ABOVE = 2.7, BRISK_BELOW = 2.55;
/** Hip joint height above a seat top, metres. */
const HIP_OVER_SEAT = 0.1;

export const rigStats = { clip: '', state: '', hipsError: 0, unit: 0, hips: [0, 0, 0] as number[], model: [0, 0, 0] as number[] };

export function RigBody() {
  const ch = useCharacter(bodyUrl, 'player', 1.62); // the CC0 woman: the man test body's armature scale does not match the CC0 clip files (hips land far away)
  const holder = useRef<THREE.Group>(null);
  const hips = useMemo(() => findBone(ch.model, 'Hips') ?? null, [ch]);
  const state = useRef({ base: '', still: 0 });
  useEffect(() => { ch.play(clipFor('idle')); state.current.base = 'idle'; (window as unknown as { __rig?: unknown }).__rig = ch; }, [ch]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = state.current, seat = playerSeat.seat, phase = playerSeat.phase;
    // which clip
    let want: string, speed = 1;
    if (phase === 'down') want = playerSeat.t < SIT_DOWN_S * 0.92 ? 'sit.down' : `seat.idle`;
    else if (phase === 'seated') want = playerSeat.gesture ? `seat.${playerSeat.gesture}` : 'seat.idle';
    else if (phase === 'up' && playerSeat.t < STAND_UP_S * 0.75) want = 'stand.up';
    else {
      const v = Math.abs(playerMotion.speed);
      if (v >= 0.12) {
        // two walks, never a run; a little overlap so a speed near the change does not flicker between them
        want = v > (s.base === 'walk.brisk' ? BRISK_BELOW : BRISK_ABOVE) ? 'walk.brisk' : 'walk.town';
        const fs = ch.footSpeeds[want] ?? 0;
        if (fs > 0) speed = Math.min(2.3, Math.max(0.6, v / fs));
        if (playerMotion.speed < 0) speed = -speed;
        s.still = 0;
      } else if (phase === 'none' && Math.abs(playerMotion.turn) > 0.5) {
        want = playerMotion.turn > 0 ? 'turn.left' : 'turn.right';
        speed = Math.min(1.7, Math.max(0.6, Math.abs(playerMotion.turn) / TURN_RATE[want]));
        s.still = 0;
      } else {
        s.still += dt;
        want = IDLES[Math.floor(s.still / 14) % IDLES.length];
      }
    }
    const paced = want.startsWith('walk.') || want.startsWith('turn.');
    const h = seat ? seatHeightOf(seat.kind) : 'bench';
    let id = clipFor(want, h);
    // everything done on a seat is fitted to that seat's height (feet stay on the ground)
    if (seat && phase !== 'none' && (want.startsWith('seat.') || want === 'sit.down' || want === 'stand.up')) id = `${id}@${Math.round((seat.height + HIP_OVER_SEAT) * 100)}`;
    if (id !== s.base) {
      // the sit-down and stand-up clips are fitted to the time the seat takes
      const move = want === 'sit.down' ? SIT_DOWN_S : want === 'stand.up' ? STAND_UP_S : 0;
      const length = move ? ch.clip(id)?.duration : undefined;
      ch.play(id, { fade: want === 'stand.up' ? 0.2 : s.base.startsWith('turn.') || paced ? 0.25 : 0.35, speed: paced ? speed : length ? length / move : undefined, inStep: s.base.startsWith('walk.') && want.startsWith('walk.') });
      s.base = id; rigStats.clip = id;
    } else if (paced && ch.focus) ch.focus.timeScale = speed;
    rigStats.state = phase === 'none' ? want : phase;
    ch.update(dt);
    rigStats.unit = ch.unit;
    if (hips) { const w = hips.getWorldPosition(new THREE.Vector3()); rigStats.hips = [w.x, w.y, w.z]; const m = ch.model.getWorldPosition(new THREE.Vector3()); rigStats.model = [m.x, m.y, m.z]; }
    // how far the hips are from where they should rest on the seat (check only: the fitted clip puts them there)
    if (hips && seat && phase === 'seated') {
      const g = holder.current?.parent;
      const y = (g ? g.getWorldPosition(new THREE.Vector3()).y : 0) + seat.height + HIP_OVER_SEAT;
      rigStats.hipsError = Math.hypot(rigStats.hips[0] - seat.x, rigStats.hips[1] - y, rigStats.hips[2] - seat.z);
    }
  });
  return <group ref={holder}><primitive object={ch.model} /></group>;
}
