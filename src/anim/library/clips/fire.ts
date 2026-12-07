// Bonfire clips (7 Dec 2026): seated poses and gestures for the two fires, hand-keyed on the CC0 sitting idle in
// anatomical channels (skeleton.ts), so they work on every body with Mixamo bone names. Each comes in three seat heights:
// bench (the chair height of the CC0 sitting idle), log (8 cm lower) and stone (11 cm lower: thighs rise, knees bend
// more, so the feet stay on the ground). The ids are what the bonfire code asks for through BONFIRE_CLIPS
// (src/world/bonfire/clips.ts); a Mixamo clip, once downloaded, replaces the hand-keyed one under the same name.
import type { Pose, PoseClipDef, PoseKey } from '../compile'

export type SeatHeight = 'bench' | 'log' | 'stone'
export const SEAT_HEIGHTS: SeatHeight[] = ['bench', 'log', 'stone']
/** Leg pose that lowers the seat (degrees) and how much lower the hips sit (metres). */
const LEGS: Record<SeatHeight, { pose: Pose; drop: number }> = {
  bench: { pose: {}, drop: 0 },
  log: { pose: { RightUpLeg: { fwd: 9, side: 4 }, LeftUpLeg: { fwd: 9, side: 5 }, RightLeg: { bend: 18 }, LeftLeg: { bend: 16 }, RightFoot: { up: 6 }, LeftFoot: { up: 6 } }, drop: 0.08 },
  stone: { pose: { RightUpLeg: { fwd: 13, side: 7 }, LeftUpLeg: { fwd: 13, side: 8 }, RightLeg: { bend: 27 }, LeftLeg: { bend: 25 }, RightFoot: { up: 9 }, LeftFoot: { up: 9 } }, drop: 0.11 },
}
export const seatDrop = (h: SeatHeight) => LEGS[h].drop

/** Channel-wise sum of two poses (the seat's legs under the gesture's upper body). */
function add(a: Pose, b: Pose): Pose {
  const out: Record<string, Record<string, number>> = {}
  for (const p of [a, b]) for (const [bone, ch] of Object.entries(p)) {
    if (bone === 'root') continue
    out[bone] = { ...(out[bone] ?? {}) }
    for (const [k, v] of Object.entries(ch as Record<string, number>)) out[bone][k] = (out[bone][k] ?? 0) + v
  }
  return out as Pose
}
const withLegs = (h: SeatHeight, keys: PoseKey[]): PoseKey[] => keys.map((k) => ({ t: k.t, pose: add(LEGS[h].pose, k.pose) }))

/** Natural seated idle by a fire: breathing, a slow weight shift, looking into the flames and now and then round. */
const IDLE: PoseKey[] = [
  { t: 0, pose: { Spine: { pitch: 6 }, Spine1: { pitch: 3 }, Spine2: { pitch: -0.5 }, Head: { pitch: 8 }, RightArm: { fwd: 10, side: -2 }, LeftArm: { fwd: 10, side: -2 }, RightForeArm: { bend: 40, inward: 18 }, LeftForeArm: { bend: 40, inward: 18 } } },
  { t: 2.2, pose: { Spine: { pitch: 6.5, roll: -1.5 }, Spine1: { pitch: 2.4 }, Spine2: { pitch: -2.2 }, Head: { pitch: 9, yaw: 3 }, RightShoulder: { up: 1.5 }, LeftShoulder: { up: 1.5 }, RightArm: { fwd: 10, side: -2 }, LeftArm: { fwd: 10, side: -2 }, RightForeArm: { bend: 41, inward: 18 }, LeftForeArm: { bend: 41, inward: 18 } } },
  { t: 4.6, pose: { Spine: { pitch: 5, roll: -3 }, Spine1: { pitch: 3 }, Spine2: { pitch: -0.5 }, Hips: { roll: -2 }, Head: { pitch: 6, yaw: 6, roll: 2 }, RightArm: { fwd: 12, side: -1 }, LeftArm: { fwd: 9, side: -3 }, RightForeArm: { bend: 44, inward: 20 }, LeftForeArm: { bend: 38, inward: 16 } } },
  { t: 6.8, pose: { Spine: { pitch: 5.5, roll: -2.5 }, Spine1: { pitch: 2.4 }, Spine2: { pitch: -2.2 }, Hips: { roll: -2 }, Head: { pitch: 4, yaw: -18 }, Neck: { yaw: -6 }, RightShoulder: { up: 1.5 }, LeftShoulder: { up: 1.5 }, RightArm: { fwd: 12, side: -1 }, LeftArm: { fwd: 9, side: -3 }, RightForeArm: { bend: 44, inward: 20 }, LeftForeArm: { bend: 38, inward: 16 } } },
  { t: 9.2, pose: { Spine: { pitch: 6, roll: 1.5 }, Spine1: { pitch: 3 }, Spine2: { pitch: -0.5 }, Hips: { roll: 1.5 }, Head: { pitch: 9, yaw: -2 }, RightArm: { fwd: 10, side: -2 }, LeftArm: { fwd: 11, side: -2 }, RightForeArm: { bend: 39, inward: 18 }, LeftForeArm: { bend: 42, inward: 19 } } },
  { t: 11.6, pose: { Spine: { pitch: 6.2, roll: 0.5 }, Spine1: { pitch: 2.4 }, Spine2: { pitch: -2.2 }, Head: { pitch: 8, yaw: 1 }, RightShoulder: { up: 1.5 }, LeftShoulder: { up: 1.5 }, RightArm: { fwd: 10, side: -2 }, LeftArm: { fwd: 10, side: -2 }, RightForeArm: { bend: 40, inward: 18 }, LeftForeArm: { bend: 40, inward: 18 } } },
  { t: 13.6, pose: { Spine: { pitch: 6 }, Spine1: { pitch: 3 }, Spine2: { pitch: -0.5 }, Head: { pitch: 8 }, RightArm: { fwd: 10, side: -2 }, LeftArm: { fwd: 10, side: -2 }, RightForeArm: { bend: 40, inward: 18 }, LeftForeArm: { bend: 40, inward: 18 } } },
]

/** Hands held out to the fire, palms towards it, leaning in a little; fingers stretch now and then. */
const HANDS_POSE = (spread: number): Pose => ({
  Spine: { pitch: 12 }, Spine1: { pitch: 4 }, Head: { pitch: 4 },
  RightArm: { fwd: 52 + spread, side: 6, twist: -20 }, LeftArm: { fwd: 52 + spread, side: 6, twist: -20 },
  RightForeArm: { bend: 22, twist: -30 }, LeftForeArm: { bend: 22, twist: -30 },
  RightHand: { bend: -38, side: 4 }, LeftHand: { bend: -38, side: 4 },
  RightHandIndex1: { curl: 6 + spread }, LeftHandIndex1: { curl: 6 + spread }, RightHandThumb1: { curl: 8 }, LeftHandThumb1: { curl: 8 },
})
const HANDS: PoseKey[] = [
  { t: 0, pose: HANDS_POSE(0) }, { t: 1.6, pose: HANDS_POSE(3) }, { t: 3.0, pose: { ...HANDS_POSE(-2), Head: { pitch: 2, yaw: 4 } } }, { t: 4.4, pose: HANDS_POSE(0) },
]

/** Rubbing the hands together in front of the chest (a quick back-and-forth, then a pause to warm). */
const RUB_POSE = (i: number): Pose => ({
  Spine: { pitch: 10 }, Head: { pitch: 10 },
  RightArm: { fwd: 30, side: -12, twist: 6 }, LeftArm: { fwd: 30, side: -12, twist: 6 },
  RightForeArm: { bend: 92 + (i % 2 ? 6 : -6), inward: 44 + (i % 2 ? 8 : -6) }, LeftForeArm: { bend: 92 + (i % 2 ? -6 : 6), inward: 44 + (i % 2 ? -6 : 8) },
  RightHand: { bend: -6, side: 8 }, LeftHand: { bend: -6, side: 8 },
  RightShoulder: { up: 4, fwd: 4 }, LeftShoulder: { up: 4, fwd: 4 },
})
const RUB: PoseKey[] = [0, 0.18, 0.36, 0.54, 0.72, 0.9, 1.08, 1.26, 1.44, 2.1, 2.4].map((t, i) => ({ t, pose: i === 9 ? { ...RUB_POSE(0), Head: { pitch: 6 } } : RUB_POSE(i) }))

/** Holding a kulhad of chai in both hands; a sip; back to warming the hands round it. */
const CUP_HOLD: Pose = { Spine: { pitch: 7 }, RightArm: { fwd: 26, side: -6 }, LeftArm: { fwd: 22, side: -10 }, RightForeArm: { bend: 82, inward: 36 }, LeftForeArm: { bend: 78, inward: 40 }, RightHand: { bend: -10 }, LeftHand: { bend: -4, side: 10 }, Head: { pitch: 10 } }
const CHAI: PoseKey[] = [
  { t: 0, pose: CUP_HOLD },
  { t: 2.2, pose: { ...CUP_HOLD, Head: { pitch: 8, yaw: 3 } } },
  { t: 3.0, pose: { Spine: { pitch: 4 }, RightArm: { fwd: 34, side: 10, twist: -8 }, RightForeArm: { bend: 132, inward: 30 }, RightHand: { bend: -14 }, LeftArm: { fwd: 14, side: -4 }, LeftForeArm: { bend: 60, inward: 26 }, Head: { pitch: -6 }, Neck: { pitch: -3 } } },
  { t: 3.7, pose: { Spine: { pitch: 4 }, RightArm: { fwd: 36, side: 12, twist: -8 }, RightForeArm: { bend: 136, inward: 32 }, RightHand: { bend: -22 }, LeftArm: { fwd: 14, side: -4 }, LeftForeArm: { bend: 60, inward: 26 }, Head: { pitch: -10 }, Neck: { pitch: -3 } } },
  { t: 4.6, pose: CUP_HOLD },
  { t: 7.2, pose: CUP_HOLD },
]

const SECTIONS: { id: string; keys: PoseKey[]; duration: number; loop: boolean; life: number; cup?: boolean; marker?: { t: number; event: string } }[] = [
  { id: 'idle', keys: IDLE, duration: 13.6, loop: true, life: 0.45 },
  { id: 'hands', keys: HANDS, duration: 4.4, loop: true, life: 0.35 },
  { id: 'rub', keys: RUB, duration: 2.4, loop: true, life: 0.2 },
  { id: 'chai', keys: CHAI, duration: 7.2, loop: true, life: 0.3, cup: true, marker: { t: 3.6, event: 'cup.sip' } },
]

export const FIRE_CLIPS: PoseClipDef[] = SEAT_HEIGHTS.flatMap((h) => SECTIONS.map((s) => ({
  id: `fire.${s.id}.${h}`, base: 'sit.idle', duration: s.duration, loop: s.loop, life: s.life,
  keys: withLegs(h, s.keys),
  ...(s.cup ? { props: [{ socket: 'hand_R' as const, prop: 'cup', offset: [0.02, 0, 0.03] as [number, number, number] }] } : {}),
  ...(s.marker ? { markers: [s.marker] } : {}),
})))
