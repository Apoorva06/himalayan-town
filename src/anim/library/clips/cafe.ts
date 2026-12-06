// P3 café and kitchen clips (hand-keyed, additive on the standing idle). Work happens at counter height: forearms
// forward, a slight lean over the work. Markers use the sound branch's chai-cycle names (chai.ts: strike, scrape,
// kettle, bubbling, pour, cup) so the adrak-kutna sound lines up with the pestle.
import type { Pose, PoseClipDef } from '../compile'

/** Left hand steadying something on the counter (mortar, pot handle, glass). */
const STEADY_L: Pose = { LeftArm: { fwd: 22, side: -4 }, LeftForeArm: { bend: 82, inward: 18 }, LeftHand: { bend: 8 } }
const LEAN = (deg: number): Pose => ({ Spine: { pitch: deg * 0.4 }, Spine1: { pitch: deg * 0.4 }, Spine2: { pitch: deg * 0.2 }, Head: { pitch: deg * 0.6 } })

/** One pestle cycle: lift (bend more), strike down (bend less); `k` = 0 up, 1 down. */
const pestle = (k: number): Pose => ({ ...STEADY_L, ...LEAN(14), RightArm: { fwd: 24 - 6 * k, side: 6, twist: -10 }, RightForeArm: { bend: 104 - 30 * k, inward: 20 }, RightHand: { bend: 8 * k } })

export const CAFE_CLIPS: PoseClipDef[] = [
  {
    id: 'crush.ginger', base: 'idle', duration: 3.2, loop: true, life: 0.3,
    props: [{ socket: 'hand_R', prop: 'pestle', offset: [0, -0.02, 0.02] }],
    // four strikes, then a grinding scrape: the rhythm of adrak kutna
    markers: [0.42, 0.98, 1.54, 2.1].map((t) => ({ t, event: 'chai.strike' })).concat([{ t: 2.7, event: 'chai.scrape' }]),
    keys: [
      { t: 0, pose: pestle(0) }, { t: 0.42, pose: pestle(1) }, { t: 0.7, pose: pestle(0) }, { t: 0.98, pose: pestle(1) },
      { t: 1.26, pose: pestle(0) }, { t: 1.54, pose: pestle(1) }, { t: 1.82, pose: pestle(0) }, { t: 2.1, pose: pestle(1) },
      { t: 2.45, pose: { ...pestle(0.8), RightHand: { twist: 18, bend: 6 } } }, { t: 2.8, pose: { ...pestle(0.8), RightHand: { twist: -18, bend: 6 } } },
      { t: 3.2, pose: pestle(0) },
    ],
  },
  {
    id: 'chai.stir', base: 'idle', duration: 2.0, loop: true, life: 0.3,
    props: [{ socket: 'hand_R', prop: 'spoon', offset: [0, 0, 0.02] }],
    keys: [0, 0.5, 1.0, 1.5, 2.0].map((t, i) => ({
      t, pose: { ...STEADY_L, ...LEAN(10), RightArm: { fwd: 22 + [0, 4, 0, -4, 0][i], side: 8 + [4, 0, -4, 0, 4][i] }, RightForeArm: { bend: 92, inward: 18 + [0, 6, 0, -6, 0][i] }, RightHand: { bend: 12 } },
    })),
  },
  {
    id: 'chai.spice', base: 'idle', duration: 3.0, loop: false,
    markers: [{ t: 1.4, event: 'chai.kettle' }],
    keys: [
      { t: 0, pose: {} },
      { t: 0.7, pose: { ...LEAN(10), ...STEADY_L, RightArm: { fwd: 30, side: 6 }, RightForeArm: { bend: 100, inward: 22 }, RightHand: { bend: 10, twist: 0 } } },
      { t: 1.1, pose: { ...LEAN(10), ...STEADY_L, RightArm: { fwd: 30, side: 6 }, RightForeArm: { bend: 100, inward: 22 }, RightHand: { bend: 10, twist: 35 } } },
      { t: 1.4, pose: { ...LEAN(10), ...STEADY_L, RightArm: { fwd: 30, side: 6 }, RightForeArm: { bend: 100, inward: 22 }, RightHand: { bend: 10, twist: 15 } } },
      { t: 1.7, pose: { ...LEAN(10), ...STEADY_L, RightArm: { fwd: 30, side: 6 }, RightForeArm: { bend: 100, inward: 22 }, RightHand: { bend: 10, twist: 38 } } },
      { t: 3.0, pose: {} },
    ],
  },
  {
    id: 'pour.kettle', base: 'idle', duration: 4.6, loop: false,
    props: [{ socket: 'hand_R', prop: 'kettle', offset: [0, 0.02, 0], rot: [-80, 0, 0] }, { socket: 'hand_L', prop: 'glass', offset: [-0.01, 0.02, 0.02] }],
    markers: [{ t: 1.6, event: 'pour.start' }, { t: 3.0, event: 'pour.end' }],
    keys: [
      { t: 0, pose: { RightArm: { fwd: 8 }, RightForeArm: { bend: 30 } } },
      { t: 1.0, pose: { ...LEAN(8), RightArm: { fwd: 34, side: 14 }, RightForeArm: { bend: 70, inward: 10 }, LeftArm: { fwd: 26 }, LeftForeArm: { bend: 80, inward: 26 } } },
      // tilt the kettle (radial deviation + pronation) and lift it a little as the stream lengthens: the chai pull
      { t: 1.6, pose: { ...LEAN(8), RightArm: { fwd: 38, side: 14 }, RightForeArm: { bend: 74, inward: 12, twist: 25 }, RightHand: { side: -18 }, LeftArm: { fwd: 26 }, LeftForeArm: { bend: 80, inward: 26 } } },
      { t: 2.5, pose: { ...LEAN(8), RightArm: { fwd: 48, side: 16 }, RightForeArm: { bend: 82, inward: 12, twist: 30 }, RightHand: { side: -22 }, LeftArm: { fwd: 26 }, LeftForeArm: { bend: 80, inward: 26 } } },
      { t: 3.0, pose: { ...LEAN(8), RightArm: { fwd: 38, side: 14 }, RightForeArm: { bend: 74, inward: 12 }, RightHand: { side: 0 }, LeftArm: { fwd: 26 }, LeftForeArm: { bend: 80, inward: 26 } } },
      { t: 4.6, pose: { RightArm: { fwd: 8 }, RightForeArm: { bend: 30 } } },
    ],
  },
  {
    id: 'pour.samovar', base: 'idle', duration: 5.0, loop: false,
    props: [{ socket: 'hand_L', prop: 'glass', offset: [-0.01, 0.02, 0.02] }],
    markers: [{ t: 1.8, event: 'pour.start' }, { t: 3.4, event: 'pour.end' }],
    keys: [
      { t: 0, pose: {} },
      { t: 1.0, pose: { ...LEAN(12), LeftArm: { fwd: 32, side: -2 }, LeftForeArm: { bend: 62, inward: 8 }, RightArm: { fwd: 38, side: 4 }, RightForeArm: { bend: 64, inward: 14 }, RightHand: { bend: 10 } } },
      { t: 1.8, pose: { ...LEAN(12), LeftArm: { fwd: 32, side: -2 }, LeftForeArm: { bend: 62, inward: 8 }, RightArm: { fwd: 38, side: 4 }, RightForeArm: { bend: 64, inward: 14, twist: 40 }, RightHand: { bend: 10 } } },
      { t: 3.4, pose: { ...LEAN(12), LeftArm: { fwd: 32, side: -2 }, LeftForeArm: { bend: 62, inward: 8 }, RightArm: { fwd: 38, side: 4 }, RightForeArm: { bend: 64, inward: 14, twist: 0 }, RightHand: { bend: 10 } } },
      { t: 4.2, pose: { ...LEAN(4), LeftArm: { fwd: 18 }, LeftForeArm: { bend: 85, inward: 10 } } },
      { t: 5.0, pose: {} },
    ],
  },
  {
    id: 'serve.cups', base: 'idle', duration: 4.0, loop: false,
    props: [{ socket: 'hand_R', prop: 'tray', offset: [0.1, 0.03, 0.02], rot: [90, 0, 0], to: 4.0 }],
    markers: [{ t: 1.9, event: 'chai.cup' }],
    keys: [
      { t: 0, pose: { RightArm: { fwd: 22, side: 6 }, RightForeArm: { bend: 85, inward: 20 }, RightHand: { bend: -25 }, LeftArm: { fwd: 22 }, LeftForeArm: { bend: 80, inward: 30 } } },
      { t: 1.3, pose: { ...LEAN(14), RightArm: { fwd: 46, side: 6 }, RightForeArm: { bend: 50, inward: 16 }, RightHand: { bend: -25 }, LeftArm: { fwd: 36 }, LeftForeArm: { bend: 55, inward: 26 }, Head: { pitch: 14, roll: 3 } } },
      { t: 2.3, pose: { ...LEAN(14), RightArm: { fwd: 46, side: 6 }, RightForeArm: { bend: 50, inward: 16 }, RightHand: { bend: -25 }, LeftArm: { fwd: 36 }, LeftForeArm: { bend: 55, inward: 26 }, Head: { pitch: 10, roll: 3 } } },
      { t: 4.0, pose: { RightArm: { fwd: 22, side: 6 }, RightForeArm: { bend: 85, inward: 20 }, RightHand: { bend: -25 }, LeftArm: { fwd: 22 }, LeftForeArm: { bend: 80, inward: 30 } } },
    ],
  },
  {
    id: 'coffee.prepare', base: 'idle', duration: 4.4, loop: true, life: 0.3,
    // tamp twice, twist, then a small wait: generic barista rhythm for the International café
    markers: [{ t: 0.8, event: 'coffee.tamp' }, { t: 1.5, event: 'coffee.tamp' }],
    keys: [
      { t: 0, pose: { ...LEAN(12), ...STEADY_L, RightArm: { fwd: 26, side: 6 }, RightForeArm: { bend: 96, inward: 22 } } },
      { t: 0.8, pose: { ...LEAN(14), ...STEADY_L, RightArm: { fwd: 22, side: 6 }, RightForeArm: { bend: 78, inward: 22 }, RightShoulder: { up: -3 } } },
      { t: 1.15, pose: { ...LEAN(12), ...STEADY_L, RightArm: { fwd: 26, side: 6 }, RightForeArm: { bend: 96, inward: 22 } } },
      { t: 1.5, pose: { ...LEAN(14), ...STEADY_L, RightArm: { fwd: 22, side: 6 }, RightForeArm: { bend: 78, inward: 22 }, RightShoulder: { up: -3 } } },
      { t: 2.2, pose: { ...LEAN(12), ...STEADY_L, RightArm: { fwd: 24, side: 6 }, RightForeArm: { bend: 84, inward: 22, twist: 40 } } },
      { t: 3.2, pose: { ...LEAN(8), ...STEADY_L, RightArm: { fwd: 22, side: 6 }, RightForeArm: { bend: 90, inward: 22 }, Head: { yaw: -10 } } },
      { t: 4.4, pose: { ...LEAN(12), ...STEADY_L, RightArm: { fwd: 26, side: 6 }, RightForeArm: { bend: 96, inward: 22 } } },
    ],
  },
]
