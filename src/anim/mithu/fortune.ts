// Mithu's complete fortune sequence on the real station (anchors from HOF.anchors.mithu_station): he notices the
// visitor and calls, flies the short way from his perch to the chest of fortune slips, picks one with his beak, hops
// along the table to the visitor's side, lays the slip down, looks up at the visitor, and flies back to his perch.
// Pure: positions are in his parent frame (the perch group), so the same timeline works wherever the venue stands.
import { restChannels, type MithuChannels, type Vec3 } from './pose'

export interface FortuneStation {
  /** where his feet stand to reach into the chest (parent frame) */
  chest: Vec3
  /** where his feet stand to lay the slip down (parent frame) */
  delivery: Vec3
  /** the visitor's head position (parent frame): he looks at it from wherever he is */
  visitor: Vec3
}

/** Head yaw (relative to the body) that looks at the visitor, limited to what a parakeet's neck does. */
function lookAt(out: FortuneState, v: Vec3, amount = 1) {
  let a = Math.atan2(v.x - out.x, v.z - out.z) - out.yaw
  a = Math.atan2(Math.sin(a), Math.cos(a))
  return Math.max(-1.6, Math.min(1.6, a)) * amount
}

export interface FortuneState extends MithuChannels {
  /** where the slip is: 0 in the chest, 1 in his beak, 2 laid at the delivery spot */
  slip: 0 | 1 | 2
}

export const FORTUNE_DURATION = 9.6
export const FORTUNE_EVENTS: readonly { t: number; name: string }[] = [
  { t: 0.3, name: 'fortune.parakeet' },
  { t: 1.0, name: 'fortune.wings' },
  { t: 3.3, name: 'fortune.pick' },
  { t: 5.9, name: 'card.place' },
  { t: 7.3, name: 'fortune.wings' },
  { t: 9.4, name: 'mithu.pick.end' },
]

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const ease = (x: number) => { const k = clamp01(x); return k * k * (3 - 2 * k) }
const seg = (s: number, a: number, b: number) => clamp01((s - a) / (b - a))
const bump = (u: number, c: number, w: number) => Math.max(0, 1 - Math.abs(u - c) / w)
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** A short flight from p to q: ease along the line, an arc on top, wings beating hard then gliding in. */
function fly(out: FortuneState, k: number, p: Vec3, q: Vec3, arc: number, t: number) {
  const e = ease(k)
  out.x = lerp(p.x, q.x, e); out.z = lerp(p.z, q.z, e)
  out.y = lerp(p.y, q.y, e) + arc * Math.sin(Math.PI * k)
  out.yaw = Math.atan2(q.x - p.x, q.z - p.z)
  const beat = Math.sin(t * Math.PI * 2 * 9) // about 9 beats a second, like a parakeet's short hop-flight
  const open = Math.sin(Math.PI * Math.min(1, k * 1.1))
  out.wingL = out.wingR = open * (0.75 + 0.55 * beat)
  out.tailPitch = 0.25 * open
  out.bodyPitch = -0.12 * open
  out.fluff = 0.97
}

/** Small hops from p to q (n hops), wings flicking at each take-off. */
function hops(out: FortuneState, k: number, p: Vec3, q: Vec3, n: number) {
  const h = k * n, i = Math.min(n - 1, Math.floor(h)), u = h - i
  const a = i / n, b = (i + 1) / n
  out.x = lerp(p.x, q.x, lerp(a, b, ease(u))); out.z = lerp(p.z, q.z, lerp(a, b, ease(u)))
  out.y = lerp(p.y, q.y, lerp(a, b, ease(u))) + 0.035 * Math.sin(Math.PI * u)
  out.yaw = Math.atan2(q.x - p.x, q.z - p.z)
  out.wingL = out.wingR = 0.3 * bump(u, 0.25, 0.2)
  out.tailPitch = 0.18 * bump(u, 0.4, 0.3)
}

/** Channels at `s` seconds into the sequence (blink is passed in from the idle scheduler's blink clock). */
export function fortunePose(s: number, st: FortuneStation, blink: number, out: FortuneState): FortuneState {
  Object.assign(out, restChannels())
  out.blink = blink
  out.slip = s >= 3.3 && s < 5.9 ? 1 : s >= 5.9 ? 2 : 0
  out.card = out.slip === 1 ? 1 : 0
  const home: Vec3 = { x: 0, y: 0, z: 0 }
  if (s < 0.8) { // notices the visitor: head snaps round, a call, a little crouch of excitement
    out.headYaw = lookAt(out, st.visitor, ease(s / 0.15))
    out.headRoll = 0.25 * bump(s, 0.45, 0.25)
    out.beak = 0.4 * bump(s, 0.32, 0.12)
    out.bodyPitch = 0.08 * ease(seg(s, 0.5, 0.8))
  } else if (s < 1.0) { // crouch to take off, head forward
    out.bodyPitch = 0.12; out.headPitch = 0.15
    out.wingL = out.wingR = 0.3 * seg(s, 0.85, 1.0)
  } else if (s < 2.2) { // fly to the chest
    fly(out, seg(s, 1.0, 2.2), home, st.chest, 0.14, s)
  } else if (s < 2.6) { // lands, wings fold, a balancing tail flick
    Object.assign(out, { x: st.chest.x, y: st.chest.y, z: st.chest.z, yaw: Math.atan2(st.chest.x, st.chest.z) })
    const k = seg(s, 2.2, 2.6)
    out.wingL = out.wingR = 0.5 * (1 - ease(k))
    out.tailPitch = 0.25 * bump(k, 0.4, 0.4)
    out.y += 0.01 * Math.sin(Math.PI * k)
  } else if (s < 3.6) { // peers into the chest and pulls a slip with his beak
    Object.assign(out, { x: st.chest.x, y: st.chest.y, z: st.chest.z, yaw: Math.atan2(st.chest.x, st.chest.z) })
    const dip = ease(seg(s, 2.6, 3.0)) * (1 - ease(seg(s, 3.35, 3.6)))
    out.headPitch = 0.9 * dip; out.bodyPitch = 0.4 * dip
    out.headYaw = 0.15 * Math.sin((s - 2.6) * 9) * dip // searching among the slips
    out.beak = 0.35 * bump(s, 3.2, 0.12)
  } else if (s < 4.0) { // lifts his head with the slip and looks at the visitor
    Object.assign(out, { x: st.chest.x, y: st.chest.y, z: st.chest.z, yaw: Math.atan2(st.chest.x, st.chest.z) })
    out.headYaw = lookAt(out, st.visitor, 0.85 * ease(seg(s, 3.6, 3.85))); out.headPitch = -0.1
  } else if (s < 5.4) { // hops down onto the table and along to the visitor's side
    hops(out, seg(s, 4.0, 5.4), st.chest, st.delivery, 3)
  } else if (s < 6.2) { // lays the slip down in front of the visitor
    Object.assign(out, { x: st.delivery.x, y: st.delivery.y, z: st.delivery.z, yaw: Math.atan2(st.visitor.x - st.delivery.x, st.visitor.z - st.delivery.z) * 0.5 })
    const dip = ease(seg(s, 5.4, 5.8)) * (1 - ease(seg(s, 6.0, 6.2)))
    out.headPitch = 0.8 * dip; out.bodyPitch = 0.35 * dip
    out.beak = 0.3 * bump(s, 5.9, 0.12)
  } else if (s < 7.0) { // looks up at the visitor with a head cock: "your card"
    Object.assign(out, { x: st.delivery.x, y: st.delivery.y, z: st.delivery.z, yaw: Math.atan2(st.visitor.x - st.delivery.x, st.visitor.z - st.delivery.z) * 0.5 })
    out.headYaw = lookAt(out, st.visitor); out.headRoll = 0.35 * ease(seg(s, 6.2, 6.5)) * (1 - ease(seg(s, 6.75, 7.0)))
  } else if (s < 7.3) { // crouch
    Object.assign(out, { x: st.delivery.x, y: st.delivery.y, z: st.delivery.z, yaw: Math.atan2(-st.delivery.x, -st.delivery.z) })
    out.bodyPitch = 0.12; out.wingL = out.wingR = 0.3 * seg(s, 7.15, 7.3)
  } else if (s < 8.5) { // flies back up to the perch
    fly(out, seg(s, 7.3, 8.5), st.delivery, home, 0.12, s)
  } else { // lands on the perch, settles and ruffles
    const k = seg(s, 8.5, FORTUNE_DURATION)
    out.wingL = out.wingR = 0.45 * (1 - ease(k * 2))
    out.yaw = Math.atan2(-st.delivery.x, -st.delivery.z) * (1 - ease(k * 1.5))
    out.fluff = 1 + 0.1 * bump(k, 0.6, 0.3)
    out.bodyRoll = Math.sin(k * 40) * 0.05 * bump(k, 0.6, 0.25)
  }
  return out
}

/** Events in (prev, now]: fired once each as the sequence clock passes them. */
export function fortuneEventsBetween(prev: number, now: number, out: { t: number; name: string }[] = []) {
  out.length = 0
  for (const e of FORTUNE_EVENTS) if (e.t > prev && e.t <= now) out.push(e)
  return out
}

/** Station anchors (the venue's own frame) into Mithu's parent frame: subtract the perch, turn by -perchYaw. */
export function toPerchFrame(p: { x: number; y: number; z: number }, perch: { x: number; y: number; z: number }, perchYaw: number): Vec3 {
  const dx = p.x - perch.x, dz = p.z - perch.z, c = Math.cos(-perchYaw), s = Math.sin(-perchYaw)
  return { x: dx * c + dz * s, y: p.y - perch.y, z: -dx * s + dz * c }
}
