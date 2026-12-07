/**
 * The visitor's rigged body (bonfire brief, behind &bonfire=1 / &body=rig until approved): the CC0 Quaternius character on
 * the shared skeleton (Mixamo bone names) with the animation library's clips: idle, walk and run by speed (feet kept
 * planted), and the seated set through the seat state machine (seat.ts): sit down, the seated idle for the seat's height,
 * hands to the fire, rubbing hands, chai, stand up. Clips are asked for by name through BONFIRE_CLIPS (clips.ts), so a
 * downloaded Mixamo clip replaces the hand-keyed one without code changes.
 *
 * Mounted inside the Player's body group (which carries the position and heading); while sitting, the body is shifted so
 * its hips rest on the seat whatever the clip (auto-fit, so Mixamo clips fit too).
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCharacter } from '../anim/library/loader';
import { findBone } from '../anim/library/skeleton';
import { playerMotion } from './input';
import { playerSeat, SIT_DOWN_S } from './seat';
import { clipFor, seatHeightOf } from '../world/bonfire/clips';
import bodyUrl from '../anim/playground/assets/quaternius-woman-test.glb?url';

export const rigStats = { clip: '', state: '', hipsError: 0, unit: 0, hips: [0, 0, 0] as number[], model: [0, 0, 0] as number[] };

export function RigBody() {
  const ch = useCharacter(bodyUrl, 'player', 1.62); // the CC0 woman: the man test body's armature scale does not match the CC0 clip files (hips land far away)
  const holder = useRef<THREE.Group>(null);
  const hips = useMemo(() => findBone(ch.model, 'Hips') ?? null, [ch]);
  const state = useRef({ base: '', shift: new THREE.Vector3(), w: 0 });
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), t: new THREE.Vector3(), q: new THREE.Quaternion() }), []);
  useEffect(() => { ch.play(clipFor('idle')); state.current.base = 'idle'; (window as unknown as { __rig?: unknown }).__rig = ch; }, [ch]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = state.current, seat = playerSeat.seat, phase = playerSeat.phase;
    // which clip
    let want: string, speed = 1;
    if (phase === 'down') want = playerSeat.t < SIT_DOWN_S * 0.92 ? 'sit.down' : `seat.idle`;
    else if (phase === 'seated') want = playerSeat.gesture ? `seat.${playerSeat.gesture}` : 'seat.idle';
    else if (phase === 'up') want = 'stand.up';
    else {
      const v = Math.abs(playerMotion.speed);
      want = v < 0.12 ? 'idle' : v < 2.6 ? 'walk' : 'run';
      const fs = ch.footSpeeds[want] ?? 0;
      if (fs > 0) speed = Math.min(1.7, Math.max(0.6, v / fs));
    }
    const h = seat ? seatHeightOf(seat.kind) : 'bench';
    const id = want.startsWith('seat.') ? clipFor(want, h) : clipFor(want);
    if (id !== s.base) { ch.play(id, { fade: want === 'stand.up' ? 0.2 : 0.35, speed: want === 'walk' || want === 'run' ? speed : undefined }); s.base = id; rigStats.clip = id; }
    else if ((want === 'walk' || want === 'run') && ch.focus) ch.focus.timeScale = speed;
    rigStats.state = phase === 'none' ? want : phase;
    ch.update(dt);
    rigStats.unit = ch.unit;
    if (hips) { const w = hips.getWorldPosition(new THREE.Vector3()); rigStats.hips = [w.x, w.y, w.z]; const m = ch.model.getWorldPosition(new THREE.Vector3()); rigStats.model = [m.x, m.y, m.z]; }

    // sitting: shift the body so the hips rest on the seat top (eases in while sitting down, out while standing up)
    const target = phase === 'none' ? 0 : phase === 'up' ? Math.max(0, 1 - playerSeat.t / 0.6) : phase === 'down' ? Math.min(1, playerSeat.t / (SIT_DOWN_S * 0.8)) : 1;
    s.w += (target - s.w) * (1 - Math.exp(-dt * 10));
    const g = holder.current;
    if (!g || !hips) return;
    g.position.set(0, 0, 0);
    if (seat && s.w > 0.001) {
      g.parent?.updateMatrixWorld(true);
      ch.model.updateMatrixWorld(true);
      hips.getWorldPosition(tmp.v);
      // where the hips should be: on the seat top, a few centimetres back from its front edge
      tmp.t.set(seat.x - Math.sin(seat.heading) * 0.04, (g.parent ? g.parent.getWorldPosition(new THREE.Vector3()).y : 0) + seat.height + 0.1, seat.z - Math.cos(seat.heading) * 0.04);
      const dWorld = tmp.t.sub(tmp.v);
      rigStats.hipsError = dWorld.length();
      // into the holder's parent frame (the body group turns with the heading)
      g.parent?.getWorldQuaternion(tmp.q);
      dWorld.applyQuaternion(tmp.q.invert());
      s.shift.lerp(dWorld, 1);
      g.position.copy(s.shift).multiplyScalar(s.w);
    }
  });
  return <group ref={holder}><primitive object={ch.model} /></group>;
}
