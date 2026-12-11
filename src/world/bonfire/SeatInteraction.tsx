/**
 * Sitting at the fires: the visitor chooses, nothing happens on its own.
 * - Near a free seat a prompt shows "Sit (E)"; E or the button sits. A tap or click on a seat walks there with the shared
 *   assisted walking (src/nav) and sits on arrival; any key, joystick or new walk cancels that.
 * - Seated: "Hands to the fire (H)", "Rub hands (U)", "Chai (C)" switch gestures on and off; any movement stands up.
 * Seats are registered with stable ids in the shared seat registry (src/player/seat.ts), with its occupancy hook.
 */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { create } from 'zustand';
import { input, player } from '../../player/input';
import { groundHeight } from '../../physics/ground';
import { gesture, nearestSeat, occupantOf, playerSeat, registerSeats, sit, stand, unregisterSeats, type Gesture, type Seat } from '../../player/seat';
import { cancelWalk, currentTarget, walkTo } from '../../nav/walkHelp';
import type { FireLayout } from './config';
import { seatsOf } from './seats';

export interface SeatUi { near: string | null; nearKind: string | null; phase: string; gesture: Gesture | null; pending: string | null }
export const useSeatUi = create<SeatUi>(() => ({ near: null, nearKind: null, phase: 'none', gesture: null, pending: null }));

export const seatActions = {
  sitNear: () => { const id = useSeatUi.getState().near; const s = id ? allLocal.get(id) : null; if (s) sit(s, { x: player.x, z: player.z, heading: player.heading }); },
  stand: () => stand(),
  gesture: (g: Gesture) => gesture(g),
};
const allLocal = new Map<string, Seat>();

export { seatsOf };

export function SeatInteraction({ layouts }: { layouts: FireLayout[] }) {
  const seats = useMemo(() => seatsOf(layouts), [layouts]);
  const { gl, camera } = useThree();
  useEffect(() => {
    registerSeats('bonfire', seats);
    allLocal.clear(); seats.forEach((s) => allLocal.set(s.id, s));
    return () => { unregisterSeats('bonfire'); allLocal.clear(); };
  }, [seats]);

  // keys: E sits / stands, H U C gestures (not while typing)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'e') { if (playerSeat.phase === 'seated') stand(); else seatActions.sitNear(); }
      else if (k === 'h') gesture('hands');
      else if (k === 'u') gesture('rub');
      else if (k === 'c') gesture('chai');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  // a tap or click on a seat: walk to it with the shared walking help, then sit on arrival
  const ray = useMemo(() => new THREE.Raycaster(), []);
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number; t: number } | null = null;
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || performance.now() - down.t > 300) { down = null; return; }
      down = null;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      // the nearest seat the ray passes over (a 0.45 m sphere at each seat)
      let best: Seat | null = null, bd = Infinity;
      const c = new THREE.Vector3();
      for (const s of seats) {
        c.set(s.x, groundHeight(s.x, s.z) + s.height * 0.7, s.z);
        if (ray.ray.distanceSqToPoint(c) < 0.45 * 0.45) { const d = c.distanceTo(camera.position); if (d < bd && d < 40) { bd = d; best = s; } }
      }
      if (!best || occupantOf(best.id)) return;
      const target = best;
      // after the ground tap handler (ClickToWalk), so the seat wins
      setTimeout(() => {
        if (playerSeat.phase !== 'none') return;
        if (Math.hypot(player.x - target.approach.x, player.z - target.approach.z) < 0.9) { sit(target, { x: player.x, z: player.z, heading: player.heading }); return; }
        if (walkTo([player.x, player.z], [target.approach.x, target.approach.z])) playerSeat.pending = target.id;
      }, 0);
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp); };
  }, [gl, camera, ray, seats]);

  useFrame(() => {
    // a pending sit (tapped seat): cancelled by manual input or a new walk; done on arrival
    if (playerSeat.pending) {
      const manual = Math.abs(input.forward + input.joyForward) > 0.01 || Math.abs(input.turn + input.joyTurn) > 0.01;
      const s = allLocal.get(playerSeat.pending);
      if (manual || !s) { playerSeat.pending = null; }
      else if (Math.hypot(player.x - s.approach.x, player.z - s.approach.z) < 0.45 || (!currentTarget() && Math.hypot(player.x - s.approach.x, player.z - s.approach.z) < 1.0)) {
        cancelWalk();
        if (!occupantOf(s.id)) sit(s, { x: player.x, z: player.z, heading: player.heading });
        playerSeat.pending = null;
      } else if (!currentTarget()) playerSeat.pending = null;
    }
    const near = playerSeat.phase === 'none' ? nearestSeat(seats, player.x, player.z, 1.0, (id) => !occupantOf(id)) : null;
    const ui = useSeatUi.getState();
    const next = { near: near?.id ?? null, nearKind: near?.kind ?? null, phase: playerSeat.phase, gesture: playerSeat.gesture, pending: playerSeat.pending };
    if (ui.near !== next.near || ui.phase !== next.phase || ui.gesture !== next.gesture || ui.pending !== next.pending) useSeatUi.setState(next);
  });
  return null;
}

const KIND: Record<string, string> = { bench: 'bench', log: 'log', halfLog: 'log', stone: 'stone' };
const btn = (on = false): React.CSSProperties => ({
  padding: '8px 14px', borderRadius: 18, border: '1px solid #f3e9d855', cursor: 'pointer', fontSize: 14, fontFamily: 'Georgia, serif',
  background: on ? '#f28c28' : '#1d1b3acc', color: on ? '#3b1406' : '#f3e9d8',
});

/** The prompts (page overlay). */
export function SeatPrompts() {
  const ui = useSeatUi();
  if (ui.phase === 'none' && !ui.near) return null;
  return (
    <div data-testid="seat-prompt" style={{ position: 'fixed', bottom: 64, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 8, alignItems: 'center' }}>
      {ui.phase === 'none' && ui.near && <button style={btn()} onClick={seatActions.sitNear}>Sit on the {KIND[ui.nearKind ?? ''] ?? 'seat'} (E)</button>}
      {ui.phase === 'seated' && (
        <>
          <button style={btn(ui.gesture === 'hands')} onClick={() => seatActions.gesture('hands')}>Hands to the fire (H)</button>
          <button style={btn(ui.gesture === 'rub')} onClick={() => seatActions.gesture('rub')}>Rub hands (U)</button>
          <button style={btn(ui.gesture === 'chai')} onClick={() => seatActions.gesture('chai')}>Chai (C)</button>
          <button style={btn()} onClick={seatActions.stand}>Stand up (E or move)</button>
        </>
      )}
    </div>
  );
}
