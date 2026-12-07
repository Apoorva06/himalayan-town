// P1 human clips, hand-keyed in anatomical channels (degrees; see skeleton.ts CHANNELS). Each layers additively on a
// CC0 base clip. Kept small: natural motion is mostly the trunk, head and one arm; nothing snaps or overshoots.
import type { Pose, PoseClipDef } from '../compile'

/** Mirror a right-side pose to the left (channel names are already mirrored in skeleton.ts). */
export function mirror(p: Pose): Pose {
  const out: Pose = {}
  for (const [k, v] of Object.entries(p)) {
    const m = k.startsWith('Right') ? k.replace('Right', 'Left') : k.startsWith('Left') ? k.replace('Left', 'Right') : k
    const flip = (o: Record<string, number>) => {
      const r = { ...o }
      if (!k.startsWith('Right') && !k.startsWith('Left') && k !== 'root') { if (r.yaw) r.yaw = -r.yaw; if (r.roll) r.roll = -r.roll }
      return r
    }
    ;(out as Record<string, unknown>)[m] = k === 'root' ? { ...(v as object), dx: -((v as { dx?: number }).dx ?? 0) } : flip(v as Record<string, number>)
  }
  return out
}
const both = (p: Pose): Pose => ({ ...p, ...mirror(Object.fromEntries(Object.entries(p).filter(([k]) => k.startsWith('Right'))) as Pose) })

// --- reusable arm poses -------------------------------------------------------------------------------------------
/** Right forearm vertical beside the head, palm forward (the start of a wave). */
const WAVE_UP: Pose = { RightShoulder: { up: 6 }, RightArm: { twist: 80, side: 72, fwd: 12 }, RightForeArm: { bend: 105 }, RightHand: { bend: -8 } }
/** Palms together in front of the chest. */
const NAMASTE: Pose = both({ RightArm: { fwd: 20, side: -2, twist: -15 }, RightForeArm: { bend: 104, inward: 30 }, RightHand: { bend: -38, side: 8 } })
/** Forearms forward at waist height, hands relaxed (talking, working at a table, holding). */
const FOREARMS_FWD: Pose = both({ RightArm: { fwd: 12, side: 6 }, RightForeArm: { bend: 78, inward: 12 }, RightHand: { bend: 10 } })

export const HUMAN_CLIPS: PoseClipDef[] = [
  {
    id: 'breath', base: 'idle', duration: 4.4, loop: true, life: 0.5,
    keys: [
      { t: 0, pose: { Spine1: { pitch: 0.6 }, Spine2: { pitch: -0.8 }, RightShoulder: { up: 0 }, LeftShoulder: { up: 0 } } },
      { t: 1.8, pose: { Spine1: { pitch: -0.4 }, Spine2: { pitch: -2.2 }, RightShoulder: { up: 1.8 }, LeftShoulder: { up: 1.8 }, Neck: { pitch: -0.8 } } },
      { t: 4.4, pose: { Spine1: { pitch: 0.6 }, Spine2: { pitch: -0.8 }, RightShoulder: { up: 0 }, LeftShoulder: { up: 0 } } },
    ],
  },
  {
    id: 'turn.look', base: 'idle', duration: 3.2, loop: false,
    keys: [
      { t: 0, pose: {} },
      { t: 0.7, pose: { Head: { yaw: 25 }, Neck: { yaw: 15 }, Spine2: { yaw: 10 } } },
      { t: 1.1, pose: { Head: { yaw: 32 }, Neck: { yaw: 18 }, Spine2: { yaw: 16 }, Spine1: { yaw: 8 }, Hips: { yaw: 6 } } },
      { t: 2.4, pose: { Head: { yaw: 30 }, Neck: { yaw: 18 }, Spine2: { yaw: 16 }, Spine1: { yaw: 8 }, Hips: { yaw: 6 } } },
      { t: 3.2, pose: {} },
    ],
  },
  {
    id: 'wave.hello', base: 'idle', duration: 2.8, loop: false,
    keys: [
      { t: 0, pose: {} },
      { t: 0.55, pose: { ...WAVE_UP, Head: { roll: -4, yaw: -4 }, Spine2: { roll: -3 } } },
      { t: 0.85, pose: { ...WAVE_UP, RightArm: { ...WAVE_UP.RightArm, twist: 62 }, Head: { roll: -4 } } },
      { t: 1.15, pose: { ...WAVE_UP, RightArm: { ...WAVE_UP.RightArm, twist: 96 }, Head: { roll: -4 } } },
      { t: 1.45, pose: { ...WAVE_UP, RightArm: { ...WAVE_UP.RightArm, twist: 64 }, Head: { roll: -3 } } },
      { t: 1.75, pose: { ...WAVE_UP, RightArm: { ...WAVE_UP.RightArm, twist: 90 }, Head: { roll: -3 } } },
      { t: 2.8, pose: {} },
    ],
  },
  {
    id: 'wave.goodbye', base: 'idle', duration: 3.4, loop: false,
    keys: [
      { t: 0, pose: {} },
      { t: 0.8, pose: { RightArm: { twist: 70, side: 48, fwd: 18 }, RightForeArm: { bend: 95 }, Head: { pitch: 4, roll: -3 } } },
      { t: 1.3, pose: { RightArm: { twist: 56, side: 48, fwd: 18 }, RightForeArm: { bend: 95 }, RightHand: { bend: 10 }, Head: { pitch: 4, roll: -3 } } },
      { t: 1.8, pose: { RightArm: { twist: 78, side: 48, fwd: 18 }, RightForeArm: { bend: 95 }, RightHand: { bend: -6 }, Head: { pitch: 5, roll: -3 } } },
      { t: 2.3, pose: { RightArm: { twist: 62, side: 46, fwd: 18 }, RightForeArm: { bend: 92 }, Head: { pitch: 5, roll: -2 } } },
      { t: 3.4, pose: {} },
    ],
  },
  {
    id: 'namaste', base: 'idle', duration: 3.6, loop: false,
    keys: [
      { t: 0, pose: {} },
      { t: 0.8, pose: { ...NAMASTE } },
      { t: 1.4, pose: { ...NAMASTE, Spine1: { pitch: 6 }, Spine2: { pitch: 5 }, Neck: { pitch: 6 }, Head: { pitch: 12 } } },
      { t: 2.4, pose: { ...NAMASTE, Spine1: { pitch: 5 }, Spine2: { pitch: 4 }, Neck: { pitch: 5 }, Head: { pitch: 9 } } },
      { t: 2.9, pose: { ...NAMASTE } },
      { t: 3.6, pose: {} },
    ],
  },
  {
    id: 'clap', base: 'idle', duration: 2.4, loop: true,
    markers: [0.3, 0.9, 1.5, 2.1].map((t) => ({ t, event: 'hands.clap' })),
    keys: [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.4].map((t, i) => ({
      t, pose: both({ RightArm: { fwd: 28, side: -4, twist: -10 }, RightForeArm: { bend: 100, inward: i % 2 ? 46 : 30 }, RightHand: { bend: -20 } }),
    })),
  },
  {
    id: 'laugh', base: 'idle', duration: 3.0, loop: false, life: 0.6,
    keys: [
      { t: 0, pose: {} },
      { t: 0.35, pose: { Head: { pitch: -10 }, Neck: { pitch: -4 }, Spine2: { pitch: -3 }, RightShoulder: { up: 4 }, LeftShoulder: { up: 4 } } },
      { t: 0.6, pose: { Head: { pitch: -7 }, Spine2: { pitch: -1 }, RightShoulder: { up: 1 }, LeftShoulder: { up: 1 } } },
      { t: 0.85, pose: { Head: { pitch: -10 }, Spine2: { pitch: -3 }, RightShoulder: { up: 4 }, LeftShoulder: { up: 4 } } },
      { t: 1.3, pose: { Head: { pitch: 8, roll: 4 }, Spine1: { pitch: 8 }, Spine2: { pitch: 4 }, RightArm: { fwd: 22, side: -8 }, RightForeArm: { bend: 95, inward: 35 }, RightShoulder: { up: 2 } } },
      { t: 2.1, pose: { Head: { pitch: 4, roll: 3 }, Spine1: { pitch: 4 }, RightArm: { fwd: 18, side: -6 }, RightForeArm: { bend: 85, inward: 30 } } },
      { t: 3.0, pose: {} },
    ],
  },
  {
    id: 'talk.gesture', base: 'idle', duration: 6.4, loop: true, life: 0.6,
    keys: [
      { t: 0, pose: { ...FOREARMS_FWD } },
      { t: 1.0, pose: { ...FOREARMS_FWD, RightArm: { fwd: 18, side: 14, twist: 25 }, RightForeArm: { bend: 82, inward: 0 }, RightHand: { bend: -12 }, Head: { yaw: -5, pitch: 3 } } },
      { t: 1.9, pose: { ...FOREARMS_FWD, Head: { pitch: -2, yaw: 2 } } },
      { t: 3.0, pose: { ...FOREARMS_FWD, LeftArm: { fwd: 16, side: 14, twist: 25 }, LeftForeArm: { bend: 80, inward: 0 }, LeftHand: { bend: -12 }, Head: { yaw: 6, roll: 3 }, Spine2: { yaw: 4 } } },
      { t: 4.1, pose: { ...FOREARMS_FWD, Head: { pitch: 4 } } },
      { t: 5.0, pose: both({ RightArm: { fwd: 20, side: 12, twist: 20 }, RightForeArm: { bend: 88, inward: 6 }, RightHand: { bend: -8 } }) },
      { t: 6.4, pose: { ...FOREARMS_FWD } },
    ],
  },
  {
    id: 'listen.nod', base: 'idle', duration: 5.2, loop: true, life: 0.5,
    keys: [
      { t: 0, pose: { Head: { roll: 3, pitch: 2 } } },
      { t: 1.2, pose: { Head: { roll: 4, pitch: 2 } } },
      { t: 1.5, pose: { Head: { roll: 4, pitch: 10 }, Neck: { pitch: 3 } } },
      { t: 1.8, pose: { Head: { roll: 4, pitch: 1 } } },
      { t: 2.1, pose: { Head: { roll: 4, pitch: 8 }, Neck: { pitch: 2 } } },
      { t: 2.5, pose: { Head: { roll: 3, pitch: 2 } } },
      { t: 4.0, pose: { Head: { roll: 2, pitch: 3, yaw: 3 } } },
      { t: 5.2, pose: { Head: { roll: 3, pitch: 2 } } },
    ],
  },
  {
    id: 'drink.cup', base: 'idle', duration: 5.0, loop: false,
    props: [{ socket: 'hand_R', prop: 'cup', offset: [0.02, 0, 0.02] }],
    markers: [{ t: 2.0, event: 'cup.sip' }],
    keys: [
      { t: 0, pose: { ...FOREARMS_FWD } },
      { t: 1.2, pose: { RightArm: { fwd: 30, side: 12, twist: -10 }, RightForeArm: { bend: 132, inward: 32 }, RightHand: { bend: -10 }, LeftArm: { fwd: 8 }, LeftForeArm: { bend: 40 }, Head: { pitch: -2 } } },
      { t: 1.8, pose: { RightArm: { fwd: 36, side: 14, twist: -10 }, RightForeArm: { bend: 138, inward: 34 }, RightHand: { bend: -22 }, Head: { pitch: -9 }, Neck: { pitch: -3 } } },
      { t: 2.6, pose: { RightArm: { fwd: 34, side: 14, twist: -10 }, RightForeArm: { bend: 136, inward: 34 }, RightHand: { bend: -18 }, Head: { pitch: -7 } } },
      { t: 3.5, pose: { ...FOREARMS_FWD, Head: { pitch: 3 } } },
      { t: 5.0, pose: { ...FOREARMS_FWD } },
    ],
  },
  {
    id: 'point', base: 'idle', duration: 3.4, loop: false,
    keys: [
      { t: 0, pose: {} },
      { t: 0.7, pose: { RightArm: { fwd: 62, side: 24, twist: -15 }, RightForeArm: { bend: 12 }, RightHand: { bend: -6 }, RightHandIndex1: { curl: -6 }, RightHandThumb1: { curl: 25 }, Head: { yaw: -12 }, Spine2: { yaw: -6 } } },
      { t: 2.4, pose: { RightArm: { fwd: 60, side: 24, twist: -15 }, RightForeArm: { bend: 14 }, RightHand: { bend: -4 }, RightHandThumb1: { curl: 25 }, Head: { yaw: -14, pitch: -2 }, Spine2: { yaw: -6 } } },
      { t: 3.4, pose: {} },
    ],
  },
  // seated variants on the CC0 sitting idle
  {
    id: 'sit.sofa', base: 'sit.idle', duration: 6, loop: true, life: 0.5,
    keys: [
      { t: 0, pose: { Spine: { pitch: -10 }, Spine1: { pitch: -5 }, Head: { pitch: 6 }, RightArm: { side: 14 }, LeftArm: { side: 14 } } },
      { t: 3, pose: { Spine: { pitch: -11 }, Spine1: { pitch: -6 }, Head: { pitch: 5, yaw: 4 }, RightArm: { side: 14 }, LeftArm: { side: 14 } } },
      { t: 6, pose: { Spine: { pitch: -10 }, Spine1: { pitch: -5 }, Head: { pitch: 6 }, RightArm: { side: 14 }, LeftArm: { side: 14 } } },
    ],
  },
  {
    id: 'sit.cross', base: 'sit.idle', duration: 6, loop: true, life: 0.4,
    keys: [0, 3, 6].map((t) => ({
      t, pose: {
        root: { dy: -0.36 + (t === 3 ? 0.004 : 0) },
        RightUpLeg: { out: 42, fwd: -4 }, LeftUpLeg: { out: 42, fwd: -4 },
        RightLeg: { inward: 78, bend: 6 }, LeftLeg: { inward: 72, bend: 2 },
        Spine: { pitch: 6 }, Head: { pitch: 2 },
        RightArm: { fwd: 8, side: 4 }, LeftArm: { fwd: 8, side: 4 }, RightForeArm: { bend: 10 }, LeftForeArm: { bend: 10 },
      },
    })),
  },
  {
    id: 'nati.basic', base: 'idle', duration: 2.4, loop: true, life: 0.2,
    // Nati: a slow, swaying circle-dance step; arms at shoulder height, hands open. Placeholder rhythm only.
    markers: [{ t: 0, event: 'foot.plant' }, { t: 1.2, event: 'foot.plant' }],
    keys: [0, 0.6, 1.2, 1.8, 2.4].map((t, i) => ({
      t, pose: {
        ...both({ RightArm: { side: 52, fwd: 18, twist: 30 }, RightForeArm: { bend: 48 }, RightHand: { bend: -10 } }),
        RightArm: { side: i % 2 ? 50 : 56, fwd: 18, twist: 30 }, LeftArm: { side: i % 2 ? 56 : 50, fwd: 18, twist: 30 },
        RightUpLeg: { fwd: i === 1 ? 18 : 2 }, RightLeg: { bend: i === 1 ? 30 : 4 },
        LeftUpLeg: { fwd: i === 3 ? 18 : 2 }, LeftLeg: { bend: i === 3 ? 30 : 4 },
        root: { dy: i % 2 ? 0.02 : -0.03, dx: i === 1 ? 0.03 : i === 3 ? -0.03 : 0 },
        Spine: { roll: i === 1 ? 4 : i === 3 ? -4 : 0 }, Head: { roll: i === 1 ? -3 : i === 3 ? 3 : 0 },
      },
    })),
  },
]
