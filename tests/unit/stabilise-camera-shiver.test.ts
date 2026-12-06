// Stabilisation diagnostic (6 Dec 2026): the shared camera rig, turning on the spot at the poses of
// docs/cafe/v8/CAMERA_SHIVER.md, simulated frame by frame at 60 fps and at 20 fps (the laptop's worst case).
// Prints zigzags (head-to-camera distance reversing by > 2 cm on consecutive frames) and jumps (> 15 cm change of that
// distance in one frame). Pure: no browser.
import { describe, it, expect } from 'vitest';
import { stepCamera, EYE, type CameraState } from '../../src/player/cameraRig';

export function turnTrace(pose: { x: number; z: number; heading: number }, fps: number, seconds = 3.2, rate = 2.2) {
  let state: CameraState = { pos: { x: pose.x, y: EYE, z: pose.z }, swing: 0, room: null, mode: 'close' };
  const p = { ...pose }, dt = 1 / fps, dist: number[] = [], ys: number[] = [];
  for (const dir of [1, -1]) for (let i = 0; i < seconds * fps; i++) {
    p.heading += dir * rate * dt;
    const r = stepCamera(state, p, 'close', dt);
    state = r.state;
    dist.push(Math.hypot(r.frame.pos.x - p.x, r.frame.pos.z - p.z)); ys.push(r.frame.pos.y);
  }
  let zig = 0, jumps = 0, worst = 0;
  for (let i = 2; i < dist.length; i++) {
    const d1 = dist[i - 1] - dist[i - 2], d2 = dist[i] - dist[i - 1];
    if (Math.sign(d1) !== Math.sign(d2) && Math.abs(d1) > 0.02 && Math.abs(d2) > 0.02) zig++;
    if (Math.abs(d2) > 0.15) jumps++;
    worst = Math.max(worst, Math.abs(d2));
  }
  return { zig, jumps, worst: +worst.toFixed(2), min: +Math.min(...dist).toFixed(2), max: +Math.max(...dist).toFixed(2) };
}

const SPOTS = ['ic-back-wall', 'ic-front-wall', 'ic-balcony', 'ic-to-door', 'ic-doorstep', 'ic-inside', 'mt-inside', 'mt-doorstep'];
describe('camera shiver (diagnostic)', () => {
  it('reports', { timeout: 60000 }, async () => {
    (globalThis as unknown as { window: unknown }).window ??= { location: { search: '' } };
    const { POSES } = await import('../../src/app/testMode');
    const rows: Record<string, unknown> = {};
    for (const s of SPOTS) for (const fps of [60, 20]) rows[`${s}@${fps}`] = turnTrace(POSES[s], fps);
    if (process.env.SHIVER_OUT) (await import('node:fs')).writeFileSync(process.env.SHIVER_OUT, JSON.stringify(rows, null, 1));
    expect(Object.keys(rows).length).toBe(SPOTS.length * 2);
  });
});
