// Mithu's motion as named channels (radians, metres), independent of the model. The idle actions and the pick-card
// sequence write channels; an adapter (adapters.ts) maps them onto the stand-in's groups or a rigged model's bones.
// Birds move their heads in quick snaps with holds, not slow sweeps: the curves below use short eases and holds.
import type { IdleState } from '../idle'

export interface MithuChannels {
  headYaw: number; headPitch: number; headRoll: number
  bodyPitch: number; bodyRoll: number
  /** root offset in the perch's local frame (hop, walk to the chest) */
  x: number; y: number; z: number; yaw: number
  tailPitch: number; tailYaw: number
  wingL: number; wingR: number
  fluff: number; blink: number; beak: number
  /** 1 while a card is held in the beak */
  card: number
}

export const restChannels = (): MithuChannels => ({
  headYaw: 0, headPitch: 0, headRoll: 0, bodyPitch: 0, bodyRoll: 0, x: 0, y: 0, z: 0, yaw: 0,
  tailPitch: 0, tailYaw: 0, wingL: 0, wingR: 0, fluff: 1, blink: 0, beak: 0, card: 0,
})

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const ease = (x: number) => { const k = clamp01(x); return k * k * (3 - 2 * k) }
/** 0 -> 1 quickly (in `a` of the span), hold, back to 0 quickly at the end */
const envelope = (u: number, a = 0.15, b = 0.85) => ease(u / a) * (1 - ease((u - b) / (1 - b)))
const bump = (u: number, c: number, w: number) => Math.max(0, 1 - Math.abs(u - c) / w)

/** Channels for one idle frame. `t` drives the always-on breathing and micro head motion. */
export function idlePose(s: IdleState, blink: number, t: number, out: MithuChannels): MithuChannels {
  Object.assign(out, REST)
  out.bodyPitch = Math.sin(t * 2.4) * 0.012 // breathing
  out.fluff = 1 + Math.sin(t * 2.4) * 0.008
  // tiny alert head adjustments, in steps (a bird re-aims its eye)
  const step = Math.floor(t * 0.9)
  out.headYaw = (Math.sin(step * 12.9898) * 0.5) * 0.12
  out.headPitch = (Math.sin(step * 78.233) * 0.5) * 0.05
  out.blink = blink
  const side = s.variant < 0.5 ? -1 : 1
  const u = s.u
  switch (s.action) {
    case 'look': {
      // two snaps: to one side, then a little further or back, then home
      const a = 0.55 + 0.35 * s.variant
      out.headYaw += side * a * (u < 0.55 ? ease(u / 0.08) : 1 - 0.4 * ease((u - 0.55) / 0.06)) * (1 - ease((u - 0.9) / 0.1))
      out.headPitch += -0.12 * envelope(u)
      break
    }
    case 'tilt': // the classic parrot head cock: one eye turned to look
      out.headRoll = side * (0.42 + 0.2 * s.variant) * envelope(u, 0.12, 0.8)
      out.headYaw += side * 0.25 * envelope(u, 0.12, 0.8)
      break
    case 'preen': {
      const e = envelope(u, 0.15, 0.85)
      out.headYaw = side * 2.1 * e
      out.headPitch = 0.55 * e
      out.headRoll = side * 0.2 * e + Math.sin(u * 60) * 0.06 * e // nibbling
      out.beak = (0.5 + 0.5 * Math.sin(u * 45)) * 0.25 * e
      if (side < 0) out.wingL = 0.18 * e; else out.wingR = 0.18 * e
      out.fluff = 1 + 0.06 * e
      break
    }
    case 'hop': {
      // a sideways hop along the perch and back
      const h1 = clamp01((u - 0.05) / 0.3), h2 = clamp01((u - 0.55) / 0.3)
      out.y = 0.03 * (Math.sin(Math.PI * h1) + Math.sin(Math.PI * h2))
      out.x = side * 0.04 * (ease(h1) - ease(h2))
      out.wingL = out.wingR = 0.25 * (bump(u, 0.2, 0.12) + bump(u, 0.7, 0.12))
      out.tailPitch = 0.2 * (bump(u, 0.25, 0.15) + bump(u, 0.75, 0.15))
      break
    }
    case 'tailFlick':
      out.tailPitch = 0.32 * (bump(u, 0.15, 0.12) + 0.7 * bump(u, 0.5, 0.12))
      out.tailYaw = side * 0.12 * bump(u, 0.3, 0.2)
      break
    case 'flutter': {
      // a short burst of wing beats on the perch (stretching, balancing): wings half open, quick beats, tail spread
      const e = envelope(u, 0.15, 0.75)
      const beat = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 6)
      out.wingL = out.wingR = e * (0.35 + 0.55 * beat)
      out.tailPitch = 0.18 * e
      out.bodyPitch = -0.08 * e
      out.y = 0.006 * e * beat
      out.fluff = 1 + 0.05 * e
      break
    }
    case 'balance': {
      // shifting his grip on the bar: a slow body roll one way, the tail and a half-opened wing correcting it
      const e = envelope(u, 0.2, 0.8), w = Math.sin(u * Math.PI * 2) * e
      out.bodyRoll = side * 0.09 * w
      out.tailYaw = -side * 0.14 * w
      if (side < 0) out.wingR = 0.12 * Math.abs(w); else out.wingL = 0.12 * Math.abs(w)
      out.headRoll = -side * 0.08 * w
      break
    }
    case 'ruffle': {
      const e = envelope(u, 0.2, 0.7)
      out.fluff = 1 + 0.14 * e
      out.bodyRoll = Math.sin(u * 55) * 0.07 * bump(u, 0.75, 0.15)
      out.headRoll = Math.sin(u * 55 + 1) * 0.12 * bump(u, 0.75, 0.15)
      out.wingL = out.wingR = 0.1 * e
      break
    }
  }
  return out
}
const REST = restChannels()

// ---- pick a card ---------------------------------------------------------------------------------------------
// The visitor asks; Mithu looks at them and calls, hops down to the card chest, dips, pulls one card with the beak,
// hops back to the perch and holds it out. Events fire at fixed points so the sound (and the card reveal UI) line up.

export const PICK_CARD_DURATION = 5.2
export const PICK_CARD_EVENTS: readonly { t: number; name: string }[] = [
  { t: 0.15, name: 'fortune.parakeet' },
  { t: 2.35, name: 'fortune.pick' },
  { t: PICK_CARD_DURATION, name: 'mithu.pick.end' },
]

/** Events whose time lies in (prev, now]: fired once each as the sequence clock passes them. */
export function eventsBetween(prev: number, now: number, out: { t: number; name: string }[] = []) {
  out.length = 0
  for (const e of PICK_CARD_EVENTS) if (e.t > prev && e.t <= now) out.push(e)
  return out
}

export interface Vec3 { x: number; y: number; z: number }

/**
 * Pose at `s` seconds into the pick-card sequence. `chest` is the card chest relative to the perch (local frame);
 * `visitorYaw` the head yaw that faces the visitor.
 */
export function pickCardPose(s: number, chest: Vec3, visitorYaw: number, hopHeight: number, blink: number, out: MithuChannels): MithuChannels {
  Object.assign(out, REST)
  out.blink = blink
  const seg = (a: number, b: number) => clamp01((s - a) / (b - a))
  // 0 - 0.6: look at the visitor and call
  out.headYaw = visitorYaw * ease(s / 0.2) * (1 - ease(seg(0.6, 0.8)))
  out.beak = 0.35 * bump(s, 0.25, 0.15)
  // 0.6 - 1.5: hop down to the chest (parabola), wings open to balance
  const go = seg(0.6, 1.5), back = seg(3.0, 3.9)
  const k = ease(go) * (1 - ease(back))
  out.x = chest.x * k; out.z = chest.z * k
  out.y = chest.y * k + hopHeight * (Math.sin(Math.PI * go) + Math.sin(Math.PI * back))
  out.yaw = Math.atan2(chest.x, chest.z) * (bump(go, 0.5, 0.5) + bump(back, 0.5, 0.5)) * 0.6
  out.wingL = out.wingR = 0.9 * (bump(go, 0.5, 0.45) + bump(back, 0.5, 0.45))
  out.tailPitch = 0.3 * (bump(go, 0.9, 0.2) + bump(back, 0.9, 0.2))
  // 1.5 - 2.4: settle, dip to the cards, pull one
  const dip = seg(1.6, 2.0) * (1 - seg(2.35, 2.7))
  out.headPitch = 0.75 * ease(dip)
  out.bodyPitch = 0.35 * ease(dip)
  out.beak = Math.max(out.beak, 0.3 * bump(s, 2.15, 0.2))
  out.card = s >= 2.35 && s < PICK_CARD_DURATION ? 1 : 0
  // 3.9 - 5.2: back on the perch, hold the card out to the visitor, a small head cock
  const present = seg(3.9, 4.3) * (1 - seg(4.9, PICK_CARD_DURATION))
  out.headYaw += visitorYaw * 0.8 * present
  out.headRoll = 0.3 * present
  out.headPitch += -0.1 * present
  return out
}
