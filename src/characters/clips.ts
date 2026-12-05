// Phase 2 character clips (hand-keyed, own work) on top of the shared library: what the venue NPCs and the hosts need
// that the library did not have. Same anatomical channels as src/anim/library/clips (degrees, character frame).
import type { Pose, PoseClipDef } from '../anim/library/compile'

const STEADY_L: Pose = { LeftArm: { fwd: 22, side: -4 }, LeftForeArm: { bend: 82, inward: 18 }, LeftHand: { bend: 8 } }
const LEAN = (deg: number): Pose => ({ Spine: { pitch: deg * 0.4 }, Spine1: { pitch: deg * 0.4 }, Spine2: { pitch: deg * 0.2 }, Head: { pitch: deg * 0.6 } })
const pestle = (k: number): Pose => ({ ...STEADY_L, ...LEAN(14), RightArm: { fwd: 24 - 6 * k, side: 6, twist: -10 }, RightForeArm: { bend: 106 - 32 * k, inward: 20 }, RightHand: { bend: 8 * k } })

/** Time of the pestle's impact inside 'crush.strike' and the clip's length (the runner phase-locks to these). */
export const STRIKE_AT = 0.3, STRIKE_CYCLE = 0.6

const BLESS_UP: Pose = { RightShoulder: { up: 4 }, RightArm: { fwd: 52, side: 18, twist: 30 }, RightForeArm: { bend: 92, inward: 4 }, RightHand: { bend: -30 } }
const SEAT_DESK: Pose = { RightArm: { fwd: 30, side: 6 }, RightForeArm: { bend: 70, inward: 16 }, LeftArm: { fwd: 26 }, LeftForeArm: { bend: 72, inward: 22 }, Spine1: { pitch: 6 }, Head: { pitch: 12 } }

export const CHARACTER_CLIPS: PoseClipDef[] = [
  {
    // ONE pestle stroke, impact at STRIKE_AT: the chai-maker's runner drives its time so each impact lands exactly on the
    // seeded chai-cycle scheduler's strike (no markers here: the runner emits chai.strike itself)
    id: 'crush.strike', base: 'idle', duration: STRIKE_CYCLE, loop: true, life: 0.15,
    props: [{ socket: 'hand_R', prop: 'pestle', offset: [0, -0.02, 0.02] }],
    keys: [{ t: 0, pose: pestle(0) }, { t: 0.22, pose: pestle(0.75) }, { t: STRIKE_AT, pose: pestle(1) }, { t: 0.42, pose: pestle(0.55) }, { t: STRIKE_CYCLE, pose: pestle(0) }],
  },
  {
    // the grinding tail after a bout: pestle pressed and twisted
    id: 'crush.grind', base: 'idle', duration: 1.4, loop: false, life: 0.2,
    props: [{ socket: 'hand_R', prop: 'pestle', offset: [0, -0.02, 0.02] }],
    keys: [
      { t: 0, pose: pestle(0.6) }, { t: 0.35, pose: { ...pestle(0.85), RightHand: { twist: 20, bend: 6 } } },
      { t: 0.7, pose: { ...pestle(0.85), RightHand: { twist: -18, bend: 6 } } }, { t: 1.05, pose: { ...pestle(0.85), RightHand: { twist: 16, bend: 6 } } }, { t: 1.4, pose: pestle(0.3) },
    ],
  },
  {
    // add the crushed ginger to the pan: scoop from the mortar (left), tip over the pan (right of the body)
    id: 'ginger.add', base: 'idle', duration: 2.6, loop: false,
    markers: [{ t: 1.5, event: 'chai.kettle' }],
    keys: [
      { t: 0, pose: {} },
      { t: 0.6, pose: { ...LEAN(16), RightArm: { fwd: 34, side: 0 }, RightForeArm: { bend: 92, inward: 34 }, RightHand: { bend: 20 } } },
      { t: 1.2, pose: { ...LEAN(12), RightArm: { fwd: 36, side: 18 }, RightForeArm: { bend: 88, inward: 6 }, RightHand: { bend: 10 }, Spine1: { yaw: -8 }, Head: { yaw: -12, pitch: 10 } } },
      { t: 1.5, pose: { ...LEAN(12), RightArm: { fwd: 36, side: 18 }, RightForeArm: { bend: 88, inward: 6, twist: 45 }, RightHand: { bend: 10 }, Spine1: { yaw: -8 }, Head: { yaw: -12, pitch: 10 } } },
      { t: 1.9, pose: { ...LEAN(10), RightArm: { fwd: 30, side: 16 }, RightForeArm: { bend: 85, inward: 8 }, Spine1: { yaw: -6 }, Head: { yaw: -8, pitch: 8 } } },
      { t: 2.6, pose: {} },
    ],
  },
  {
    id: 'letter.stamp', base: 'sit.idle', duration: 2.4, loop: false,
    props: [{ socket: 'hand_R', prop: 'sealStamp', offset: [0, 0.01, 0.01] }],
    markers: [{ t: 1.15, event: 'letter.stamp' }],
    keys: [
      { t: 0, pose: SEAT_DESK },
      { t: 0.7, pose: { ...SEAT_DESK, RightArm: { fwd: 36, side: 8 }, RightForeArm: { bend: 96, inward: 14 } } },
      { t: 1.15, pose: { ...SEAT_DESK, RightArm: { fwd: 30, side: 8 }, RightForeArm: { bend: 64, inward: 14 }, RightShoulder: { up: -3 }, Spine1: { pitch: 9 } } },
      { t: 1.5, pose: { ...SEAT_DESK, RightArm: { fwd: 34, side: 8 }, RightForeArm: { bend: 84, inward: 14 } } },
      { t: 2.4, pose: SEAT_DESK },
    ],
  },
  {
    // the elder's blessing: the right hand rises, palm forward, a small bow of the head, and comes down slowly
    id: 'blessing.raise', base: 'idle', duration: 3.6, loop: false, life: 0.3,
    markers: [{ t: 1.4, event: 'blessing.give' }],
    keys: [
      { t: 0, pose: {} },
      { t: 1.0, pose: { ...BLESS_UP, Head: { pitch: 6, roll: -3 }, Spine2: { pitch: 3 } } },
      { t: 1.4, pose: { ...BLESS_UP, RightArm: { ...BLESS_UP.RightArm, fwd: 56 }, Head: { pitch: 10, roll: -4 }, Spine2: { pitch: 4 } } },
      { t: 2.4, pose: { ...BLESS_UP, Head: { pitch: 8, roll: -3 }, Spine2: { pitch: 3 } } },
      { t: 3.6, pose: {} },
    ],
  },
  {
    // the elder's welcome: hands open a little towards the visitor, head tilted (between namaste and blessing)
    id: 'welcome.open', base: 'idle', duration: 3.0, loop: false,
    keys: [
      { t: 0, pose: {} },
      { t: 0.9, pose: { RightArm: { fwd: 26, side: 14, twist: 40 }, RightForeArm: { bend: 64 }, LeftArm: { fwd: 26, side: 14, twist: 40 }, LeftForeArm: { bend: 64 }, Head: { roll: 6, pitch: 4 }, Spine2: { pitch: 3 } } },
      { t: 2.0, pose: { RightArm: { fwd: 24, side: 14, twist: 40 }, RightForeArm: { bend: 60 }, LeftArm: { fwd: 24, side: 14, twist: 40 }, LeftForeArm: { bend: 60 }, Head: { roll: 5, pitch: 2 } } },
      { t: 3.0, pose: {} },
    ],
  },
  {
    // the fairy's hover: arms float a little away from the body, slow breathing sway; the body itself bobs (runtime)
    id: 'fairy.hover', base: 'idle', duration: 6.0, loop: true, life: 0.5,
    keys: [0, 3, 6].map((t, i) => ({
      t, pose: {
        RightArm: { side: 16 + (i === 1 ? 5 : 0), fwd: 6, twist: 20 }, LeftArm: { side: 16 + (i === 1 ? 5 : 0), fwd: 6, twist: 20 },
        RightForeArm: { bend: 22 + (i === 1 ? 6 : 0) }, LeftForeArm: { bend: 22 + (i === 1 ? 6 : 0) }, RightHand: { bend: -10 }, LeftHand: { bend: -10 },
        Head: { pitch: -3 + (i === 1 ? 2 : 0), roll: i === 1 ? 2 : -1 }, Spine2: { pitch: -2 },
        RightUpLeg: { fwd: 6 }, LeftUpLeg: { fwd: -2 }, RightLeg: { bend: 18 }, LeftLeg: { bend: 8 }, RightFoot: { up: -30 }, LeftFoot: { up: -30 },
      },
    })),
  },
  {
    // the fairy greets: a slow open-handed gesture and a bow, palms up
    id: 'fairy.greet', base: 'idle', duration: 3.4, loop: false, life: 0.4,
    keys: [
      { t: 0, pose: { RightArm: { side: 16, fwd: 6, twist: 20 }, LeftArm: { side: 16, fwd: 6, twist: 20 }, RightForeArm: { bend: 22 }, LeftForeArm: { bend: 22 } } },
      { t: 1.2, pose: { RightArm: { side: 30, fwd: 24, twist: 70 }, LeftArm: { side: 30, fwd: 24, twist: 70 }, RightForeArm: { bend: 40 }, LeftForeArm: { bend: 40 }, Spine1: { pitch: 8 }, Spine2: { pitch: 6 }, Head: { pitch: 12 } } },
      { t: 2.2, pose: { RightArm: { side: 30, fwd: 24, twist: 70 }, LeftArm: { side: 30, fwd: 24, twist: 70 }, RightForeArm: { bend: 40 }, LeftForeArm: { bend: 40 }, Spine1: { pitch: 4 }, Head: { pitch: 6 } } },
      { t: 3.4, pose: { RightArm: { side: 16, fwd: 6, twist: 20 }, LeftArm: { side: 16, fwd: 6, twist: 20 }, RightForeArm: { bend: 22 }, LeftForeArm: { bend: 22 } } },
    ],
  },
  {
    // the fairy guides: turns a little and points the way with an open hand, then looks back
    id: 'fairy.guide', base: 'idle', duration: 4.0, loop: false, life: 0.4,
    keys: [
      { t: 0, pose: {} },
      { t: 1.1, pose: { RightArm: { fwd: 62, side: 26, twist: 50 }, RightForeArm: { bend: 14 }, RightHand: { bend: -12 }, Spine1: { yaw: -10 }, Head: { yaw: -22 } } },
      { t: 2.6, pose: { RightArm: { fwd: 60, side: 28, twist: 50 }, RightForeArm: { bend: 16 }, RightHand: { bend: -12 }, Spine1: { yaw: -8 }, Head: { yaw: 6, pitch: -2 } } },
      { t: 4.0, pose: {} },
    ],
  },
  {
    // samovar attendant offers the cup of kahwa with both hands
    id: 'kahwa.offer', base: 'idle', duration: 3.2, loop: false,
    props: [{ socket: 'hand_R', prop: 'cup', offset: [0, 0.02, 0.03], to: 2.4 }],
    markers: [{ t: 1.6, event: 'chai.cup' }],
    keys: [
      { t: 0, pose: { RightArm: { fwd: 22 }, RightForeArm: { bend: 85, inward: 20 } } },
      { t: 1.2, pose: { ...LEAN(10), RightArm: { fwd: 46, side: 4 }, RightForeArm: { bend: 50, inward: 18 }, LeftArm: { fwd: 40 }, LeftForeArm: { bend: 52, inward: 28 }, Head: { pitch: 10 } } },
      { t: 2.0, pose: { ...LEAN(10), RightArm: { fwd: 46, side: 4 }, RightForeArm: { bend: 50, inward: 18 }, LeftArm: { fwd: 40 }, LeftForeArm: { bend: 52, inward: 28 }, Head: { pitch: 8 } } },
      { t: 3.2, pose: {} },
    ],
  },
]
