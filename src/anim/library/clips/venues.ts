// P4 venue clips (hand-keyed, additive): the Kashmiri courtyard and stage, Chitthi Ghar, the House of Fortune, the
// games café, the wishing tree and the temple. Seated table work layers on the CC0 sitting idle; its channels are
// relative to that pose (hands resting on the thighs). Instruments and the Nati are honest placeholders where noted.
import type { Pose, PoseClipDef } from '../compile'
import { mirror } from './human'

const R = (p: Pose): Pose => p
/** Seated at a table: hands lifted from the thighs onto the table top, a slight lean in. */
const TABLE: Pose = {
  Spine: { pitch: 6 }, Spine1: { pitch: 4 }, Head: { pitch: 10 },
  RightArm: { fwd: 14, side: 4 }, RightForeArm: { bend: 24, inward: 10 }, RightHand: { bend: -6 },
  LeftArm: { fwd: 14, side: 4 }, LeftForeArm: { bend: 24, inward: 10 }, LeftHand: { bend: -6 },
}
const withTable = (p: Pose): Pose => ({ ...TABLE, ...p })
const seq = (times: number[], f: (i: number) => Pose) => times.map((t, i) => ({ t, pose: f(i) }))
const alt = (i: number, a: number, b: number) => (i % 2 ? b : a)

export const VENUE_CLIPS: PoseClipDef[] = [
  // ---- Kashmiri courtyard and main stage ------------------------------------------------------------------------
  {
    id: 'santoor.play', base: 'sit.idle', duration: 2.4, loop: true, life: 0.3,
    props: [{ socket: 'hand_R', prop: 'mallet' }, { socket: 'hand_L', prop: 'mallet' }],
    markers: [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1].map((t) => ({ t: t + 0.15, event: 'santoor.strike' })),
    // light wrist flicks, hands alternating: santoor mallets (qalam) bounce off the strings
    keys: seq([0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.2, 1.35, 1.5, 1.65, 1.8, 1.95, 2.1, 2.25, 2.4], (i) => withTable({
      Head: { pitch: 16, roll: 3 },
      RightArm: { fwd: 16, side: 6 + (Math.floor(i / 4) % 2) * 6 }, RightForeArm: { bend: 28, inward: 8 }, RightHand: { bend: i % 4 === 1 ? 14 : -10 },
      LeftArm: { fwd: 16, side: 6 }, LeftForeArm: { bend: 28, inward: 12 }, LeftHand: { bend: i % 4 === 3 ? 14 : -10 },
    })),
  },
  {
    id: 'guitar.play', base: 'idle', duration: 2.0, loop: true, life: 0.4,
    markers: [0.25, 0.75, 1.25, 1.75].map((t) => ({ t, event: 'guitar.strum' })),
    keys: seq([0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0], (i) => ({
      LeftArm: { fwd: 40, side: 28, twist: -20 }, LeftForeArm: { bend: 104, inward: 6 }, LeftHand: { bend: -20, side: 10 },
      RightArm: { fwd: 14, side: 8 }, RightForeArm: { bend: 78 + alt(i, 0, 14), inward: 30 }, RightHand: { bend: alt(i, 12, -8) },
      Head: { pitch: 10, yaw: 8 }, Spine2: { yaw: 4 },
    })),
  },
  {
    id: 'flute.play', base: 'idle', duration: 4.0, loop: true, life: 0.5,
    props: [{ socket: 'hand_L', prop: 'flute', offset: [0.02, 0.02, 0.03], rot: [0, 0, -15] }],
    // bansuri held to the right: both hands up by the mouth, head tilted over the blowing hole; fingers lift in turn
    keys: seq([0, 1, 2, 3, 4], (i) => ({
      LeftArm: { fwd: 58, side: -16 }, LeftForeArm: { bend: 112, inward: 42 }, LeftHand: { bend: -10 },
      RightArm: { fwd: 46, side: 30 }, RightForeArm: { bend: 104, inward: 30 }, RightHand: { bend: -10 },
      RightHandIndex1: { curl: alt(i, 8, 22) }, LeftHandIndex1: { curl: alt(i, 20, 6) },
      Head: { roll: -10, yaw: -8, pitch: 4 }, Spine2: { roll: -2 },
    })),
  },
  {
    id: 'dhol.play', base: 'idle', duration: 1.6, loop: true, life: 0.3,
    props: [{ socket: 'hand_R', prop: 'dholStick' }],
    // stick in the right hand on the bass side, open palm on the left: dha - tin - dha - dha
    markers: [{ t: 0.2, event: 'dhol.beat', data: { side: 'R' } }, { t: 0.6, event: 'dhol.beat', data: { side: 'L' } }, { t: 1.0, event: 'dhol.beat', data: { side: 'R' } }, { t: 1.2, event: 'dhol.beat', data: { side: 'R' } }],
    keys: seq([0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.1, 1.2, 1.6], (i) => ({
      RightArm: { fwd: 30, side: 22 }, RightForeArm: { bend: [110, 70, 110, 105, 110, 70, 100, 72, 110][i], inward: 10 },
      LeftArm: { fwd: 26, side: 20 }, LeftForeArm: { bend: [90, 90, 95, 70, 92, 90, 90, 90, 90][i], inward: 14 }, LeftHand: { bend: -18 },
      Spine1: { pitch: 4 }, root: { dy: [0, -0.015, 0, -0.01, 0, -0.015, 0, -0.015, 0][i] },
    })),
  },
  {
    id: 'sing.mic', base: 'idle', duration: 6.0, loop: true, life: 0.6,
    props: [{ socket: 'hand_R', prop: 'mic', offset: [0, 0.03, 0.02] }],
    keys: seq([0, 1.5, 3, 4.5, 6], (i) => ({
      RightArm: { fwd: 30, side: 6, twist: -10 }, RightForeArm: { bend: 128, inward: 28 }, RightHand: { bend: -12 },
      LeftArm: { fwd: alt(i, 8, 26), side: alt(i, 4, 22), twist: 20 }, LeftForeArm: { bend: alt(i, 30, 62) }, LeftHand: { bend: alt(i, 0, -14) },
      Head: { pitch: alt(i, -2, 4), roll: alt(i, 3, -3) }, Spine: { roll: alt(i, 1.5, -1.5) },
    })),
  },
  {
    id: 'poetry.recite', base: 'sit.idle', duration: 7.0, loop: true, life: 0.6,
    // the hand opens and rises on the second line of the couplet; the audience answers "Wah!"
    markers: [{ t: 4.4, event: 'poetry.couplet' }],
    keys: [
      { t: 0, pose: { Head: { pitch: 4 } } },
      { t: 2.0, pose: { RightArm: { fwd: 22, side: 10 }, RightForeArm: { bend: 70, inward: 10 }, RightHand: { bend: -10 }, Head: { pitch: -2, roll: 3 } } },
      { t: 3.6, pose: { RightArm: { fwd: 36, side: 18, twist: 30 }, RightForeArm: { bend: 64 }, RightHand: { bend: -22 }, Head: { pitch: -6, roll: 5 }, Spine2: { pitch: -3 } } },
      { t: 4.4, pose: { RightArm: { fwd: 44, side: 24, twist: 36 }, RightForeArm: { bend: 50 }, RightHand: { bend: -26 }, Head: { pitch: -8, roll: 6 }, Spine2: { pitch: -4 } } },
      { t: 5.8, pose: { RightArm: { fwd: 14, side: 6 }, RightForeArm: { bend: 40 }, Head: { pitch: 6 } } },
      { t: 7.0, pose: { Head: { pitch: 4 } } },
    ],
  },
  {
    id: 'story.tell', base: 'idle', duration: 7.2, loop: true, life: 0.6,
    keys: [
      { t: 0, pose: { Spine1: { pitch: 4 } } },
      { t: 1.4, pose: { Spine1: { pitch: 7 }, RightArm: { fwd: 26, side: 26, twist: 30 }, RightForeArm: { bend: 70 }, RightHand: { bend: -16 }, LeftArm: { fwd: 22, side: 26, twist: 30 }, LeftForeArm: { bend: 70 }, LeftHand: { bend: -16 }, Head: { pitch: -3 } } },
      { t: 3.0, pose: { Spine1: { pitch: 9 }, RightArm: { fwd: 30, side: 4 }, RightForeArm: { bend: 96, inward: 30 }, LeftArm: { fwd: 10 }, LeftForeArm: { bend: 30 }, Head: { pitch: 6, yaw: -6 } } },
      { t: 4.6, pose: { Spine1: { pitch: 5 }, LeftArm: { fwd: 52, side: 30, twist: -10 }, LeftForeArm: { bend: 20 }, Head: { yaw: 12 } } },
      { t: 6.0, pose: { Spine1: { pitch: 6 }, RightArm: { fwd: 18, side: 8 }, RightForeArm: { bend: 80, inward: 14 }, LeftArm: { fwd: 18, side: 8 }, LeftForeArm: { bend: 80, inward: 14 } } },
      { t: 7.2, pose: { Spine1: { pitch: 4 } } },
    ],
  },
  {
    id: 'audience.clap', base: 'sit.idle', duration: 2.4, loop: true,
    markers: [0.3, 0.9, 1.5, 2.1].map((t) => ({ t, event: 'hands.clap' })),
    keys: [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.4].map((t, i) => ({
      t, pose: { RightArm: { fwd: 24, side: -2 }, RightForeArm: { bend: 62, inward: i % 2 ? 40 : 26 }, RightHand: { bend: -16 }, LeftArm: { fwd: 24, side: -2 }, LeftForeArm: { bend: 62, inward: i % 2 ? 40 : 26 }, LeftHand: { bend: -16 }, Head: { pitch: -3 } },
    })),
  },
  {
    id: 'audience.wah', base: 'sit.idle', duration: 2.6, loop: false,
    markers: [{ t: 0.55, event: 'audience.wah' }],
    keys: [
      { t: 0, pose: {} },
      { t: 0.5, pose: { RightArm: { fwd: 46, side: 20, twist: 40 }, RightForeArm: { bend: 50 }, RightHand: { bend: -24 }, Head: { pitch: -6, roll: 6 }, Spine2: { pitch: -3 } } },
      { t: 1.4, pose: { RightArm: { fwd: 40, side: 18, twist: 40 }, RightForeArm: { bend: 56 }, RightHand: { bend: -20 }, Head: { pitch: 4, roll: 5 } } },
      { t: 2.6, pose: {} },
    ],
  },
  {
    id: 'performer.bow', base: 'idle', duration: 3.4, loop: false,
    markers: [{ t: 1.4, event: 'performance.bow' }],
    keys: [
      { t: 0, pose: {} },
      { t: 0.7, pose: { ...mirror({}), RightArm: { fwd: 14, side: -4 }, RightForeArm: { bend: 80, inward: 34 }, LeftArm: { fwd: 14, side: -4 }, LeftForeArm: { bend: 80, inward: 34 } } },
      { t: 1.4, pose: { Hips: { pitch: 18 }, Spine: { pitch: 8 }, Spine1: { pitch: 6 }, Head: { pitch: 10 }, RightArm: { fwd: 14, side: -4 }, RightForeArm: { bend: 80, inward: 34 }, LeftArm: { fwd: 14, side: -4 }, LeftForeArm: { bend: 80, inward: 34 } } },
      { t: 2.2, pose: { Hips: { pitch: 16 }, Spine: { pitch: 7 }, Spine1: { pitch: 5 }, Head: { pitch: 9 }, RightArm: { fwd: 14, side: -4 }, RightForeArm: { bend: 80, inward: 34 }, LeftArm: { fwd: 14, side: -4 }, LeftForeArm: { bend: 80, inward: 34 } } },
      { t: 3.4, pose: {} },
    ],
  },
  {
    id: 'host.token', base: 'idle', duration: 4.2, loop: false,
    props: [{ socket: 'hand_R', prop: 'token', from: 1.35 }],
    markers: [{ t: 1.35, event: 'token.draw' }],
    keys: [
      { t: 0, pose: {} },
      { t: 0.9, pose: { Spine: { pitch: 10 }, Spine1: { pitch: 8 }, Head: { pitch: 16 }, RightArm: { fwd: 46, side: 6 }, RightForeArm: { bend: 46, inward: 10 }, RightHand: { bend: 14 }, LeftArm: { fwd: 26 }, LeftForeArm: { bend: 70, inward: 26 } } },
      { t: 1.35, pose: { Spine: { pitch: 10 }, Spine1: { pitch: 8 }, Head: { pitch: 18 }, RightArm: { fwd: 48, side: 6 }, RightForeArm: { bend: 40, inward: 10 }, RightHand: { bend: 22 }, LeftArm: { fwd: 26 }, LeftForeArm: { bend: 70, inward: 26 } } },
      { t: 2.3, pose: { RightArm: { fwd: 64, side: 22, twist: 20 }, RightForeArm: { bend: 96 }, RightHand: { bend: -10 }, Head: { pitch: -4, yaw: -10 } } },
      { t: 3.3, pose: { RightArm: { fwd: 62, side: 22, twist: 20 }, RightForeArm: { bend: 94 }, Head: { pitch: -2, yaw: 6 } } },
      { t: 4.2, pose: {} },
    ],
  },
  {
    id: 'nati.group', base: 'idle', duration: 2.4, loop: true, life: 0.2,
    // in the group Nati dancers link arms (hands on the neighbours' shoulders / waists) and step sideways together
    markers: [{ t: 0, event: 'foot.plant' }, { t: 1.2, event: 'foot.plant' }],
    keys: seq([0, 0.6, 1.2, 1.8, 2.4], (i) => ({
      RightArm: { side: 62, fwd: 4, twist: 20 }, RightForeArm: { bend: 12 }, LeftArm: { side: 62, fwd: 4, twist: 20 }, LeftForeArm: { bend: 12 },
      RightUpLeg: { fwd: i === 1 ? 14 : 0, side: i === 1 ? 8 : 0 }, RightLeg: { bend: i === 1 ? 24 : 2 },
      LeftUpLeg: { fwd: i === 3 ? 12 : 0 }, LeftLeg: { bend: i === 3 ? 22 : 2 },
      root: { dy: i % 2 ? 0.02 : -0.025, dx: i === 1 ? -0.05 : i === 2 ? -0.08 : i === 3 ? -0.06 : 0 },
      Spine: { roll: i === 1 ? 3 : i === 3 ? -3 : 0 },
    })),
  },
  // ---- Chitthi Ghar ---------------------------------------------------------------------------------------------
  {
    id: 'write.pen', base: 'sit.idle', duration: 4.0, loop: true, life: 0.4,
    props: [{ socket: 'hand_R', prop: 'pen' }],
    keys: seq([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4], (i) => withTable({
      Head: { pitch: 20, roll: 4 }, Spine1: { pitch: 8 },
      RightArm: { fwd: 18 + (i % 4) * 1.5, side: 6 + i * 0.5 }, RightForeArm: { bend: 32, inward: 16 + alt(i, 0, 3) }, RightHand: { bend: alt(i, -4, 4), side: alt(i, 2, -2) },
    })),
  },
  {
    id: 'page.turn', base: 'sit.idle', duration: 2.6, loop: false,
    markers: [{ t: 1.1, event: 'page.turn' }],
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 0.6, pose: withTable({ RightArm: { fwd: 22, side: 14 }, RightForeArm: { bend: 30, inward: 0 }, RightHand: { bend: 10, twist: 20 }, Head: { pitch: 14, yaw: -6 } }) },
      { t: 1.1, pose: withTable({ RightArm: { fwd: 24, side: 0 }, RightForeArm: { bend: 40, inward: 30 }, RightHand: { bend: -6, twist: 70 }, Head: { pitch: 14 } }) },
      { t: 1.6, pose: withTable({ RightArm: { fwd: 22, side: -6 }, RightForeArm: { bend: 34, inward: 44, twist: 30 }, RightHand: { twist: 95 }, Head: { pitch: 14, yaw: 6 } }) },
      { t: 2.6, pose: withTable({}) },
    ],
  },
  {
    id: 'letter.fold', base: 'sit.idle', duration: 3.2, loop: false,
    props: [{ socket: 'hand_R', prop: 'letter', to: 2.6 }],
    markers: [{ t: 1.0, event: 'paper.fold' }, { t: 2.0, event: 'paper.fold' }],
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 1.0, pose: withTable({ RightArm: { fwd: 20, side: -2 }, RightForeArm: { bend: 50, inward: 30 }, LeftArm: { fwd: 20, side: -2 }, LeftForeArm: { bend: 50, inward: 30 }, Head: { pitch: 18 } }) },
      { t: 1.5, pose: withTable({ RightArm: { fwd: 18, side: 6 }, RightForeArm: { bend: 30, inward: 10 }, LeftArm: { fwd: 18, side: 6 }, LeftForeArm: { bend: 30, inward: 10 }, Head: { pitch: 18 } }) },
      { t: 2.0, pose: withTable({ RightArm: { fwd: 20, side: -2 }, RightForeArm: { bend: 48, inward: 32 }, RightHand: { bend: 12 }, LeftArm: { fwd: 20, side: -2 }, LeftForeArm: { bend: 48, inward: 32 }, Head: { pitch: 18 } }) },
      { t: 3.2, pose: withTable({}) },
    ],
  },
  {
    id: 'letter.envelope', base: 'sit.idle', duration: 3.0, loop: false,
    props: [{ socket: 'hand_L', prop: 'envelope' }, { socket: 'hand_R', prop: 'letter', to: 1.6 }],
    markers: [{ t: 1.6, event: 'letter.open' }],
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 0.8, pose: withTable({ LeftArm: { fwd: 30, side: 2 }, LeftForeArm: { bend: 70, inward: 24 }, LeftHand: { twist: -30 }, RightArm: { fwd: 26, side: 10 }, RightForeArm: { bend: 64, inward: 20 }, Head: { pitch: 12 } }) },
      { t: 1.6, pose: withTable({ LeftArm: { fwd: 30, side: 2 }, LeftForeArm: { bend: 70, inward: 24 }, LeftHand: { twist: -30 }, RightArm: { fwd: 26, side: -2 }, RightForeArm: { bend: 70, inward: 34 }, Head: { pitch: 14 } }) },
      { t: 3.0, pose: withTable({}) },
    ],
  },
  {
    id: 'wax.seal', base: 'sit.idle', duration: 5.0, loop: false,
    props: [{ socket: 'hand_R', prop: 'waxStick', to: 2.6 }, { socket: 'hand_R', prop: 'sealStamp', from: 2.8 }],
    markers: [{ t: 1.6, event: 'wax.drip' }, { t: 3.6, event: 'letter.seal' }],
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 1.0, pose: withTable({ RightArm: { fwd: 26, side: 8 }, RightForeArm: { bend: 50, inward: 16 }, RightHand: { side: -24 }, Head: { pitch: 20 } }) },
      { t: 2.2, pose: withTable({ RightArm: { fwd: 26, side: 6 }, RightForeArm: { bend: 46, inward: 18 }, RightHand: { side: -30, twist: 20 }, Head: { pitch: 22 } }) },
      { t: 3.0, pose: withTable({ RightArm: { fwd: 22, side: 4 }, RightForeArm: { bend: 54, inward: 20 }, RightHand: { bend: 10 }, Head: { pitch: 20 } }) },
      { t: 3.6, pose: withTable({ RightArm: { fwd: 20, side: 4 }, RightForeArm: { bend: 36, inward: 20 }, RightHand: { bend: 10 }, RightShoulder: { up: -3 }, Head: { pitch: 22 } }) },
      { t: 4.2, pose: withTable({ RightArm: { fwd: 22, side: 4 }, RightForeArm: { bend: 50, inward: 20 }, Head: { pitch: 16 } }) },
      { t: 5.0, pose: withTable({}) },
    ],
  },
  {
    id: 'letter.open', base: 'sit.idle', duration: 3.4, loop: false,
    props: [{ socket: 'hand_L', prop: 'envelope' }],
    markers: [{ t: 1.4, event: 'letter.open' }],
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 0.8, pose: withTable({ LeftArm: { fwd: 30, side: 0 }, LeftForeArm: { bend: 76, inward: 26 }, RightArm: { fwd: 30, side: 4 }, RightForeArm: { bend: 82, inward: 30 }, RightHand: { bend: 16 }, Head: { pitch: 10 } }) },
      { t: 1.4, pose: withTable({ LeftArm: { fwd: 30, side: 0 }, LeftForeArm: { bend: 76, inward: 26 }, RightArm: { fwd: 32, side: 12 }, RightForeArm: { bend: 90, inward: 10 }, RightHand: { bend: -10, twist: 30 }, Head: { pitch: 10 } }) },
      { t: 2.4, pose: withTable({ LeftArm: { fwd: 32 }, LeftForeArm: { bend: 82, inward: 20 }, RightArm: { fwd: 30, side: 6 }, RightForeArm: { bend: 84, inward: 22 }, Head: { pitch: 6, roll: 4 } }) },
      { t: 3.4, pose: withTable({}) },
    ],
  },
  {
    id: 'letter.handover', base: 'idle', duration: 3.4, loop: false,
    props: [{ socket: 'hand_R', prop: 'envelope', to: 2.2 }],
    markers: [{ t: 1.6, event: 'letter.give' }],
    keys: [
      { t: 0, pose: { RightArm: { fwd: 14 }, RightForeArm: { bend: 70, inward: 20 } } },
      { t: 1.2, pose: { Spine1: { pitch: 8 }, Head: { pitch: 10, roll: 3 }, RightArm: { fwd: 46, side: 4 }, RightForeArm: { bend: 34, inward: 10 }, LeftArm: { fwd: 30, side: -4 }, LeftForeArm: { bend: 44, inward: 30 } } },
      { t: 2.2, pose: { Spine1: { pitch: 8 }, Head: { pitch: 8, roll: 3 }, RightArm: { fwd: 46, side: 4 }, RightForeArm: { bend: 34, inward: 10 }, LeftArm: { fwd: 30, side: -4 }, LeftForeArm: { bend: 44, inward: 30 } } },
      { t: 3.4, pose: {} },
    ],
  },
  {
    id: 'letter.post', base: 'idle', duration: 3.0, loop: false,
    props: [{ socket: 'hand_R', prop: 'envelope', to: 1.5 }],
    markers: [{ t: 1.5, event: 'letter.post' }],
    keys: [
      { t: 0, pose: { RightArm: { fwd: 14 }, RightForeArm: { bend: 70, inward: 20 } } },
      { t: 0.9, pose: { RightArm: { fwd: 54, side: 4 }, RightForeArm: { bend: 50, inward: 6 }, RightHand: { twist: -70 }, Head: { pitch: 6 } } },
      { t: 1.5, pose: { Spine1: { pitch: 4 }, RightArm: { fwd: 66, side: 2 }, RightForeArm: { bend: 24, inward: 4 }, RightHand: { twist: -70, bend: 6 }, Head: { pitch: 4 } } },
      { t: 3.0, pose: {} },
    ],
  },
  // ---- House of Fortune ---------------------------------------------------------------------------------------
  {
    id: 'tarot.shuffle', base: 'sit.idle', duration: 3.0, loop: true, life: 0.3,
    props: [{ socket: 'hand_L', prop: 'deck' }],
    markers: [0.4, 1.15, 1.9, 2.65].map((t) => ({ t, event: 'fortune.shuffle' })),
    // overhand shuffle: the right hand lifts packets and drops them into the left
    keys: seq([0, 0.4, 0.75, 1.15, 1.5, 1.9, 2.25, 2.65, 3.0], (i) => withTable({
      Head: { pitch: 16 },
      LeftArm: { fwd: 22, side: 0 }, LeftForeArm: { bend: 60, inward: 30 }, LeftHand: { twist: -40 },
      RightArm: { fwd: 24, side: 2 }, RightForeArm: { bend: alt(i, 74, 62), inward: 32 }, RightHand: { bend: alt(i, 6, -6) },
    })),
  },
  {
    id: 'tarot.spread', base: 'sit.idle', duration: 2.8, loop: false,
    props: [{ socket: 'hand_R', prop: 'deck', to: 2.2 }],
    markers: [{ t: 1.0, event: 'tarot.spread' }],
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 0.6, pose: withTable({ RightArm: { fwd: 30, side: -12 }, RightForeArm: { bend: 40, inward: 40 }, Spine2: { yaw: 8 }, Head: { pitch: 18, yaw: 10 } }) },
      { t: 1.8, pose: withTable({ RightArm: { fwd: 30, side: 22 }, RightForeArm: { bend: 30, inward: -6 }, Spine2: { yaw: -8 }, Head: { pitch: 18, yaw: -14 } }) },
      { t: 2.8, pose: withTable({}) },
    ],
  },
  {
    id: 'tarot.select', base: 'sit.idle', duration: 3.4, loop: false,
    markers: [{ t: 2.2, event: 'tarot.select' }],
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 0.9, pose: withTable({ RightArm: { fwd: 36, side: 14 }, RightForeArm: { bend: 26 }, RightHand: { bend: -10 }, Head: { pitch: 20, yaw: -8 } }) },
      { t: 1.6, pose: withTable({ RightArm: { fwd: 36, side: 2 }, RightForeArm: { bend: 26, inward: 10 }, RightHand: { bend: -10 }, Head: { pitch: 20, yaw: 2 } }) },
      { t: 2.2, pose: withTable({ RightArm: { fwd: 34, side: 4 }, RightForeArm: { bend: 18, inward: 10 }, RightHand: { bend: 14 }, RightHandIndex1: { curl: -6 }, Head: { pitch: 22 } }) },
      { t: 3.4, pose: withTable({}) },
    ],
  },
  {
    id: 'tarot.flip', base: 'sit.idle', duration: 2.2, loop: false,
    props: [{ socket: 'hand_R', prop: 'card', from: 0.6, to: 1.6 }],
    markers: [{ t: 1.1, event: 'card.flip' }],
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 0.6, pose: withTable({ RightArm: { fwd: 30, side: 6 }, RightForeArm: { bend: 30, inward: 12 }, RightHand: { bend: 12 }, Head: { pitch: 20 } }) },
      { t: 1.1, pose: withTable({ RightArm: { fwd: 30, side: 6 }, RightForeArm: { bend: 44, inward: 12, twist: 80 }, RightHand: { bend: 0 }, Head: { pitch: 20 } }) },
      { t: 1.6, pose: withTable({ RightArm: { fwd: 30, side: 6 }, RightForeArm: { bend: 30, inward: 12, twist: 100 }, RightHand: { bend: 8, twist: 50 }, Head: { pitch: 22 } }) },
      { t: 2.2, pose: withTable({}) },
    ],
  },
  {
    id: 'reader.gesture', base: 'sit.idle', duration: 6.4, loop: true, life: 0.6,
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 1.4, pose: withTable({ RightArm: { fwd: 30, side: 16, twist: 30 }, RightForeArm: { bend: 50 }, RightHand: { bend: -16 }, Head: { pitch: 2, yaw: -6 } }) },
      { t: 3.0, pose: withTable({ RightArm: { fwd: 30, side: 4 }, RightForeArm: { bend: 30, inward: 10 }, RightHandIndex1: { curl: -4 }, Head: { pitch: 16 } }) },
      { t: 4.6, pose: withTable({ LeftArm: { fwd: 26, side: 16, twist: 30 }, LeftForeArm: { bend: 50 }, LeftHand: { bend: -14 }, Head: { pitch: 0, yaw: 6, roll: 3 } }) },
      { t: 6.4, pose: withTable({}) },
    ],
  },
  {
    id: 'astro.chart', base: 'sit.idle', duration: 6.0, loop: true, life: 0.4,
    props: [{ socket: 'hand_R', prop: 'pen' }],
    // writes a few figures, looks up to the visitor, points back to the chart while explaining
    keys: [
      { t: 0, pose: withTable({ Head: { pitch: 20 } }) },
      { t: 1.2, pose: withTable({ Head: { pitch: 22 }, RightArm: { fwd: 18, side: 8 }, RightForeArm: { bend: 32, inward: 18 }, RightHand: { side: 3 } }) },
      { t: 2.2, pose: withTable({ Head: { pitch: 20 }, RightArm: { fwd: 19, side: 10 }, RightForeArm: { bend: 32, inward: 16 }, RightHand: { side: -3 } }) },
      { t: 3.2, pose: withTable({ Head: { pitch: 0, yaw: -4 }, Spine1: { pitch: 0 } }) },
      { t: 4.4, pose: withTable({ Head: { pitch: 8 }, RightArm: { fwd: 28, side: 6 }, RightForeArm: { bend: 22, inward: 10 }, RightHandIndex1: { curl: -6 } }) },
      { t: 6.0, pose: withTable({ Head: { pitch: 20 } }) },
    ],
  },
  // ---- games café ---------------------------------------------------------------------------------------------
  {
    id: 'cards.shuffle', base: 'sit.idle', duration: 2.0, loop: true, life: 0.3,
    props: [{ socket: 'hand_L', prop: 'deck' }],
    markers: [{ t: 0.8, event: 'cards.shuffle' }],
    // riffle: thumbs bend the halves, cards fall together, then a bridge
    keys: seq([0, 0.5, 0.8, 1.2, 1.6, 2.0], (i) => withTable({
      Head: { pitch: 18 },
      RightArm: { fwd: 24, side: -2 }, RightForeArm: { bend: 46, inward: [30, 36, 30, 38, 32, 30][i] }, RightHand: { bend: [0, 12, 0, -8, 0, 0][i] },
      LeftArm: { fwd: 24, side: -2 }, LeftForeArm: { bend: 46, inward: [30, 36, 30, 38, 32, 30][i] }, LeftHand: { bend: [0, 12, 0, -8, 0, 0][i] },
    })),
  },
  {
    id: 'cards.deal', base: 'sit.idle', duration: 2.4, loop: true, life: 0.3,
    props: [{ socket: 'hand_L', prop: 'deck' }],
    markers: [0.45, 1.05, 1.65, 2.25].map((t, i) => ({ t, event: 'cards.deal', data: { seat: i } })),
    keys: seq([0, 0.45, 0.6, 1.05, 1.2, 1.65, 1.8, 2.25, 2.4], (i) => withTable({
      Head: { pitch: 10, yaw: [-10, -16, -4, -6, 4, 6, 12, 16, -10][i] },
      LeftArm: { fwd: 22 }, LeftForeArm: { bend: 58, inward: 28 }, LeftHand: { twist: -40 },
      RightArm: { fwd: alt(i, 24, 36), side: [-6, -14, 0, -4, 6, 8, 14, 22, -6][i] }, RightForeArm: { bend: alt(i, 56, 22), inward: 20 }, RightHand: { bend: alt(i, 10, -14) },
    })),
  },
  {
    id: 'card.place', base: 'sit.idle', duration: 2.4, loop: false,
    props: [{ socket: 'hand_R', prop: 'card', from: 0.7, to: 1.6 }],
    markers: [{ t: 0.7, event: 'card.pick' }, { t: 1.6, event: 'card.place' }],
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 0.7, pose: withTable({ RightArm: { fwd: 32, side: 12 }, RightForeArm: { bend: 24 }, RightHand: { bend: 12 }, Head: { pitch: 18 } }) },
      { t: 1.1, pose: withTable({ RightArm: { fwd: 26, side: 4 }, RightForeArm: { bend: 50, inward: 16 }, Head: { pitch: 14 } }) },
      { t: 1.6, pose: withTable({ RightArm: { fwd: 34, side: -4 }, RightForeArm: { bend: 24, inward: 20 }, RightHand: { bend: 10 }, Head: { pitch: 18, yaw: 6 } }) },
      { t: 2.4, pose: withTable({}) },
    ],
  },
  {
    id: 'dice.roll', base: 'sit.idle', duration: 2.6, loop: false,
    props: [{ socket: 'hand_R', prop: 'dice', to: 1.6 }],
    markers: [{ t: 1.6, event: 'dice.roll' }],
    keys: [
      { t: 0, pose: withTable({}) },
      ...[0.4, 0.6, 0.8, 1.0, 1.2].map((t, i) => ({ t, pose: withTable({ RightArm: { fwd: 26, side: 8 }, RightForeArm: { bend: 70 + alt(i, 0, 12), inward: 16 }, RightHand: { bend: alt(i, 14, 4) }, Head: { pitch: 10 } }) })),
      { t: 1.6, pose: withTable({ RightArm: { fwd: 40, side: 4 }, RightForeArm: { bend: 30, inward: 10, twist: 30 }, RightHand: { bend: -18 }, Head: { pitch: 16 } }) },
      { t: 2.6, pose: withTable({ Head: { pitch: 18 } }) },
    ],
  },
  {
    id: 'piece.move', base: 'sit.idle', duration: 2.6, loop: false,
    props: [{ socket: 'hand_R', prop: 'piece', from: 0.8, to: 1.8 }],
    markers: [{ t: 1.8, event: 'piece.place' }],
    keys: [
      { t: 0, pose: withTable({ Head: { pitch: 18 } }) },
      { t: 0.8, pose: withTable({ RightArm: { fwd: 34, side: 10 }, RightForeArm: { bend: 22 }, RightHand: { bend: 14 }, Head: { pitch: 22 } }) },
      { t: 1.3, pose: withTable({ RightArm: { fwd: 34, side: 4 }, RightForeArm: { bend: 32, inward: 10 }, RightHand: { bend: 6 }, Head: { pitch: 22 } }) },
      { t: 1.8, pose: withTable({ RightArm: { fwd: 36, side: -2 }, RightForeArm: { bend: 22, inward: 18 }, RightHand: { bend: 14 }, Head: { pitch: 22 } }) },
      { t: 2.6, pose: withTable({ Head: { pitch: 18 } }) },
    ],
  },
  {
    id: 'game.celebrate', base: 'sit.idle', duration: 2.8, loop: false, life: 0.5,
    markers: [{ t: 0.6, event: 'game.win' }],
    // a happy, contained celebration: both hands up, a laugh, a small clap
    keys: [
      { t: 0, pose: withTable({}) },
      { t: 0.6, pose: { RightArm: { fwd: 62, side: 26, twist: 30 }, RightForeArm: { bend: 70 }, LeftArm: { fwd: 62, side: 26, twist: 30 }, LeftForeArm: { bend: 70 }, Head: { pitch: -8 }, Spine2: { pitch: -5 } } },
      { t: 1.4, pose: { RightArm: { fwd: 30, side: -2 }, RightForeArm: { bend: 70, inward: 40 }, LeftArm: { fwd: 30, side: -2 }, LeftForeArm: { bend: 70, inward: 40 }, Head: { pitch: 4, roll: 4 } } },
      { t: 2.8, pose: withTable({}) },
    ],
  },
  // ---- wishing tree --------------------------------------------------------------------------------------------
  {
    id: 'wish.write', base: 'idle', duration: 5.0, loop: true, life: 0.4,
    props: [{ socket: 'hand_R', prop: 'pen' }, { socket: 'hand_L', prop: 'ribbon', offset: [0, 0.02, 0.03], rot: [-70, 0, 0] }],
    markers: [{ t: 0.6, event: 'wish.write' }],
    keys: seq([0, 0.6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.2, 5.0], (i) => ({
      Head: { pitch: 22 }, Spine1: { pitch: 6 },
      LeftArm: { fwd: 32, side: 2 }, LeftForeArm: { bend: 88, inward: 22 }, LeftHand: { twist: -30 },
      RightArm: { fwd: 30 + (i % 3), side: 8 }, RightForeArm: { bend: 100 - (i % 4) * 2, inward: 30 }, RightHand: { bend: alt(i, -6, 4) },
    })),
  },
  {
    id: 'ribbon.tie', base: 'idle', duration: 4.2, loop: false,
    props: [{ socket: 'hand_R', prop: 'ribbon', to: 3.2 }],
    markers: [{ t: 3.0, event: 'wish.tie' }],
    // reach up to a branch at head height, wrap, pull the knot snug
    keys: [
      { t: 0, pose: {} },
      { t: 1.0, pose: { RightArm: { fwd: 96, side: 12 }, RightForeArm: { bend: 50, inward: 14 }, LeftArm: { fwd: 92, side: 4 }, LeftForeArm: { bend: 54, inward: 24 }, Head: { pitch: -14 } } },
      { t: 1.7, pose: { RightArm: { fwd: 100, side: 6 }, RightForeArm: { bend: 60, inward: 30, twist: 60 }, LeftArm: { fwd: 92, side: 4 }, LeftForeArm: { bend: 54, inward: 24 }, Head: { pitch: -14 } } },
      { t: 2.4, pose: { RightArm: { fwd: 98, side: 14 }, RightForeArm: { bend: 52, inward: 10, twist: -20 }, LeftArm: { fwd: 94, side: 0 }, LeftForeArm: { bend: 58, inward: 30 }, Head: { pitch: -15 } } },
      { t: 3.0, pose: { RightArm: { fwd: 90, side: 24 }, RightForeArm: { bend: 40 }, LeftArm: { fwd: 90, side: 18 }, LeftForeArm: { bend: 40 }, Head: { pitch: -12 } } },
      { t: 4.2, pose: {} },
    ],
  },
  // ---- temple --------------------------------------------------------------------------------------------------
  {
    id: 'temple.pray', base: 'idle', duration: 6.0, loop: false,
    keys: [
      { t: 0, pose: {} },
      { t: 1.0, pose: R({ RightArm: { fwd: 20, side: -2, twist: -15 }, RightForeArm: { bend: 104, inward: 30 }, RightHand: { bend: -38, side: 8 }, LeftArm: { fwd: 20, side: -2, twist: -15 }, LeftForeArm: { bend: 104, inward: 30 }, LeftHand: { bend: -38, side: 8 } }) },
      { t: 1.8, pose: R({ RightArm: { fwd: 22, side: -2, twist: -15 }, RightForeArm: { bend: 110, inward: 30 }, RightHand: { bend: -38, side: 8 }, LeftArm: { fwd: 22, side: -2, twist: -15 }, LeftForeArm: { bend: 110, inward: 30 }, LeftHand: { bend: -38, side: 8 }, Head: { pitch: 18 }, Neck: { pitch: 6 }, Spine1: { pitch: 4 } }) },
      { t: 4.6, pose: R({ RightArm: { fwd: 22, side: -2, twist: -15 }, RightForeArm: { bend: 110, inward: 30 }, RightHand: { bend: -38, side: 8 }, LeftArm: { fwd: 22, side: -2, twist: -15 }, LeftForeArm: { bend: 110, inward: 30 }, LeftHand: { bend: -38, side: 8 }, Head: { pitch: 16 }, Neck: { pitch: 5 }, Spine1: { pitch: 4 } }) },
      { t: 6.0, pose: {} },
    ],
  },
  {
    id: 'offer.flowers', base: 'idle', duration: 4.4, loop: false,
    props: [{ socket: 'hand_R', prop: 'flowers', to: 2.4 }],
    markers: [{ t: 2.4, event: 'flowers.offer' }],
    keys: [
      { t: 0, pose: { RightArm: { fwd: 22, side: -4 }, RightForeArm: { bend: 80, inward: 34 }, LeftArm: { fwd: 22, side: -4 }, LeftForeArm: { bend: 80, inward: 34 } } },
      { t: 1.4, pose: { Spine: { pitch: 10 }, Spine1: { pitch: 8 }, Head: { pitch: 14 }, RightArm: { fwd: 52, side: -4 }, RightForeArm: { bend: 30, inward: 22 }, RightHand: { bend: 10 }, LeftArm: { fwd: 52, side: -4 }, LeftForeArm: { bend: 30, inward: 22 }, LeftHand: { bend: 10 } } },
      { t: 2.4, pose: { Spine: { pitch: 14 }, Spine1: { pitch: 10 }, Head: { pitch: 16 }, RightArm: { fwd: 54, side: 2 }, RightForeArm: { bend: 22, inward: 14 }, RightHand: { bend: -12, twist: 30 }, LeftArm: { fwd: 54, side: 2 }, LeftForeArm: { bend: 22, inward: 14 }, LeftHand: { bend: -12, twist: 30 } } },
      { t: 4.4, pose: {} },
    ],
  },
  {
    id: 'ring.bell', base: 'idle', duration: 3.0, loop: false,
    markers: [{ t: 1.15, event: 'temple.bell' }],
    keys: [
      { t: 0, pose: {} },
      { t: 0.8, pose: { RightArm: { fwd: 112, side: 10 }, RightForeArm: { bend: 30 }, RightHand: { bend: 20 }, Head: { pitch: -16 }, Spine2: { pitch: -4 } } },
      { t: 1.15, pose: { RightArm: { fwd: 100, side: 14 }, RightForeArm: { bend: 40, inward: 10 }, RightHand: { bend: 26 }, Head: { pitch: -14 } } },
      { t: 1.6, pose: { RightArm: { fwd: 108, side: 10 }, RightForeArm: { bend: 32 }, Head: { pitch: -15 } } },
      { t: 3.0, pose: {} },
    ],
  },
]
