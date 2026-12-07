// Hand-keyed clips as data: a few key poses in anatomical channels (skeleton.ts), compiled per character into an
// ADDITIVE three.js AnimationClip that layers on a base clip (idle, sitting idle, ...). Between keys the channels
// follow smooth Hermite curves (no robotic linear moves); a small deterministic "life" noise keeps holds from
// looking frozen. Event markers and prop attachments travel with the clip (clip.userData).
import * as THREE from 'three'
import { noise1 } from '../random'
import { channelDelta, hipsOffsetLocal, type BoneName, type ReferencePose } from './skeleton'

export type Pose = Partial<Record<BoneName, Record<string, number>>> & { root?: { dx?: number; dy?: number; dz?: number } }
export interface PoseKey { t: number; pose: Pose }
export interface ClipMarker { t: number; event: string; data?: Record<string, unknown> }
export interface PropAttach {
  socket: 'hand_R' | 'hand_L' | 'head' | 'back' | 'hips'
  prop: string
  /** seconds the prop is held (default: the whole clip) */
  from?: number; to?: number
  /** metres in the socket frame and degrees */
  offset?: [number, number, number]; rot?: [number, number, number]
}
export interface PoseClipDef {
  id: string
  /** base clip this layers on (a library clip id) */
  base: string
  duration: number
  loop: boolean
  keys: PoseKey[]
  markers?: ClipMarker[]
  props?: PropAttach[]
  /** 0..1 amount of slow noise on trunk, neck, head and arms (default 0.4) */
  life?: number
}

const FPS = 30

/** Value of one channel at time t from keys (Hermite with finite-difference tangents; flat at the ends unless looping). */
export function sampleChannel(times: number[], values: number[], t: number, duration: number, loop: boolean): number {
  const n = times.length
  if (n === 0) return 0
  if (n === 1) return values[0]
  if (loop) t = ((t % duration) + duration) % duration
  if (t <= times[0] && !loop) return values[0]
  if (t >= times[n - 1] && !loop) return values[n - 1]
  // segment
  let i = n - 1
  for (let k = 0; k < n - 1; k++) if (t >= times[k] && t < times[k + 1]) { i = k; break }
  const wrapSeg = loop && (t >= times[n - 1] || t < times[0])
  const t0 = wrapSeg ? times[n - 1] : times[i]
  const t1 = wrapSeg ? times[0] + duration : times[i + 1]
  const v0 = wrapSeg ? values[n - 1] : values[i]
  const v1 = wrapSeg ? values[0] : values[i + 1]
  const tt = wrapSeg && t < times[0] ? t + duration : t
  const h = t1 - t0
  const u = h > 0 ? (tt - t0) / h : 0
  const at = (k: number) => {
    // index with wrap for loops
    const j = ((k % n) + n) % n
    const shift = loop ? Math.floor(k / n) * duration : 0
    return { t: times[j] + shift, v: values[j] }
  }
  const idx = wrapSeg ? n - 1 : i
  const tangent = (k: number) => {
    if (!loop && (k <= 0 || k >= n - 1)) return 0
    const a = at(k - 1), b = at(k + 1)
    const dt = b.t - a.t
    return dt > 0 ? (b.v - a.v) / dt : 0
  }
  const m0 = tangent(idx) * h, m1 = tangent(idx + 1) * h
  const u2 = u * u, u3 = u2 * u
  return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * m1
}

/** Every (bone, channel) used by any key; missing values in a key count as 0 (the base pose). */
export function channelsOf(def: PoseClipDef): [string, string][] {
  const set = new Set<string>()
  for (const k of def.keys) for (const [bone, ch] of Object.entries(k.pose)) for (const c of Object.keys(ch ?? {})) set.add(`${bone}|${c}`)
  return [...set].map((s) => s.split('|') as [string, string])
}

const LIFE_BONES: [string, string, number][] = [
  ['Spine1', 'pitch', 1.2], ['Spine2', 'yaw', 1.5], ['Neck', 'yaw', 2.5], ['Head', 'pitch', 2], ['Head', 'roll', 1.5],
  ['RightArm', 'fwd', 1.2], ['LeftArm', 'fwd', 1.2],
]

interface Prepared { times: number[]; channels: { bone: string; ch: string; values: number[] }[] }
const PREPARED = new WeakMap<PoseClipDef, Prepared>()
function prepare(def: PoseClipDef): Prepared {
  let p = PREPARED.get(def)
  if (p) return p
  const times = def.keys.map((k) => k.t)
  const channels = channelsOf(def).map(([bone, ch]) => ({
    bone, ch, values: def.keys.map((k) => ((k.pose as Record<string, Record<string, number> | undefined>)[bone]?.[ch]) ?? 0),
  }))
  p = { times, channels }
  PREPARED.set(def, p)
  return p
}

/** Channel values for the whole clip at time t (pure; used by compile and by tests). */
export function evalPose(def: PoseClipDef, t: number): Map<string, Record<string, number>> {
  const out = new Map<string, Record<string, number>>()
  const { times, channels } = prepare(def)
  for (const c of channels) {
    const rec = out.get(c.bone) ?? {}
    rec[c.ch] = sampleChannel(times, c.values, t, def.duration, def.loop)
    out.set(c.bone, rec)
  }
  const life = def.life ?? 0.4
  if (life > 0) {
    for (const [bone, ch, amp] of LIFE_BONES) {
      const seed = bone.length * 31 + ch.length
      // loop-safe noise: blend the noise at t and t - duration across the clip so the ends meet
      const w = def.loop ? t / def.duration : 0
      const n = (1 - w) * (noise1(t * 0.6, seed) - 0.5) + w * (noise1((t - def.duration) * 0.6, seed) - 0.5)
      const rec = out.get(bone) ?? {}
      rec[ch] = (rec[ch] ?? 0) + n * 2 * amp * life
      out.set(bone, rec)
    }
  }
  return out
}

/** Compile to an additive AnimationClip for one character (reference pose from its base clip's first frame). */
export function compilePoseClip(def: PoseClipDef, ref: ReferencePose, unitScale: number, boneNames: (n: string) => string = (n) => n): THREE.AnimationClip {
  const frames = Math.max(2, Math.round(def.duration * FPS) + 1)
  const times = new Float32Array(frames)
  for (let i = 0; i < frames; i++) times[i] = (def.duration * i) / (frames - 1)
  const samples = Array.from(times, (t) => evalPose(def, t))
  const tracks: THREE.KeyframeTrack[] = []
  const bones = new Set<string>()
  for (const s of samples) for (const b of s.keys()) bones.add(b)
  const q = new THREE.Quaternion(), v = new THREE.Vector3()
  for (const bone of bones) {
    if (bone === 'root') continue
    const rb = ref.bones.get(bone)
    if (!rb) continue
    const vals = new Float32Array(frames * 4)
    for (let i = 0; i < frames; i++) {
      channelDelta(rb, samples[i].get(bone) ?? {}, q)
      q.toArray(vals, i * 4)
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${boneNames(bone)}.quaternion`, times, vals))
  }
  if (def.keys.some((k) => k.pose.root)) {
    const hips = ref.bones.get('Hips')
    if (hips) {
      const vals = new Float32Array(frames * 3)
      const rt = def.keys.map((k) => k.t)
      const rootVals = { dx: def.keys.map((k) => k.pose.root?.dx ?? 0), dy: def.keys.map((k) => k.pose.root?.dy ?? 0), dz: def.keys.map((k) => k.pose.root?.dz ?? 0) }
      for (let i = 0; i < frames; i++) {
        const g = (c: 'dx' | 'dy' | 'dz') => sampleChannel(rt, rootVals[c], times[i], def.duration, def.loop)
        hipsOffsetLocal(hips, g('dx'), g('dy'), g('dz'), unitScale, v).toArray(vals, i * 3)
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${boneNames('Hips')}.position`, times, vals))
    }
  }
  const clip = new THREE.AnimationClip(def.id, def.duration, tracks, THREE.AdditiveAnimationBlendMode)
  clip.userData = { markers: def.markers ?? [], props: def.props ?? [], base: def.base, loop: def.loop, handKeyed: true }
  return clip
}
