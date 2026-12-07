// The sleeping cat by Chitthi Ghar's hearth: slow breathing all the time, and now and then an ear twitch, a tail-tip
// movement or a sleepy stretch (the shared idle scheduler: no repeats, cooldowns). Pure pose + a parts applier.
import * as THREE from 'three'
import { IdleScheduler, type IdleConfig, type IdleState } from '../idle'

export const CAT_IDLE: IdleConfig = {
  rest: [4, 11],
  noRepeat: 1,
  blink: { gap: [1e6, 1e6], duration: 0.1, double: 0 }, // eyes stay closed: asleep
  actions: [
    { id: 'earL', weight: 2, duration: [0.5, 0.8] },
    { id: 'earR', weight: 2, duration: [0.5, 0.8] },
    { id: 'tail', weight: 2.5, duration: [2.5, 4] },
    { id: 'stir', weight: 1, duration: [2.5, 3.5], cooldown: 25 },
    { id: 'stretch', weight: 0.6, duration: [4, 5.5], cooldown: 60 },
  ],
}

export interface CatPose { breathe: number; stretch: number; headPitch: number; earL: number; earR: number; tail: number }

const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }
const env = (u: number, a: number, b: number) => ease(u / a) * (1 - ease((u - b) / (1 - b)))

/** Pose at time t: breathing (about 16 breaths a minute, a sleeping cat's slow rhythm) plus the current action. */
export function catPose(t: number, s: IdleState, out: CatPose): CatPose {
  // breathing: a slow rise, a slower fall, never perfectly regular
  const ph = (t / 3.7 + 0.08 * Math.sin(t * 0.21)) % 1
  out.breathe = ph < 0.4 ? ease(ph / 0.4) : 1 - ease((ph - 0.4) / 0.6)
  out.stretch = 0; out.headPitch = 0; out.earL = 0; out.earR = 0
  out.tail = 0.04 * Math.sin(t * 0.9 + 1.3) // the tail tip is never quite still
  const u = s.u
  switch (s.action) {
    case 'earL': out.earL = 0.45 * (Math.max(0, Math.sin(u * Math.PI * 4)) * (1 - u)); break // two quick flicks
    case 'earR': out.earR = 0.45 * (Math.max(0, Math.sin(u * Math.PI * 4)) * (1 - u)); break
    case 'tail': out.tail += 0.16 * Math.sin(u * Math.PI * 2) * env(u, 0.2, 0.7); break
    case 'stir': out.headPitch = -0.14 * env(u, 0.3, 0.6); out.earL = out.earR = 0.12 * env(u, 0.3, 0.6); break
    case 'stretch': // a long, lazy stretch: the body lengthens and flattens, the head lifts, then it settles deeper
      out.stretch = env(u, 0.35, 0.65)
      out.headPitch = -0.2 * env(u, 0.3, 0.6)
      out.earL = out.earR = -0.2 * env(u, 0.3, 0.6)
      out.tail = 0.1 * env(u, 0.4, 0.7)
      break
  }
  return out
}

export interface CatParts { body: THREE.Object3D; head: THREE.Object3D; earL: THREE.Object3D; earR: THREE.Object3D; tail: THREE.Object3D }

/** Applies poses to the cat's groups (identity groups over geometry baked in the parent frame): rotations and scale
 *  about pivots measured from the parts' own bounds. */
export function catApplier(p: CatParts) {
  const box = new THREE.Box3()
  const bounds = (o: THREE.Object3D) => { o.updateMatrixWorld(true); box.makeEmpty(); o.traverse((m) => { const g = (m as THREE.Mesh).geometry; if (g) { g.computeBoundingBox(); box.union(g.boundingBox!) } }); return box.clone() }
  const body = bounds(p.body), head = bounds(p.head), earL = bounds(p.earL), earR = bounds(p.earR), tail = bounds(p.tail)
  const bodyC = body.getCenter(new THREE.Vector3()), headC = head.getCenter(new THREE.Vector3())
  const L = new THREE.Vector3(headC.x - bodyC.x, 0, headC.z - bodyC.z).normalize() // along the cat, towards the head
  const A = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), L).normalize() // across the cat
  const bodyBase = new THREE.Vector3(bodyC.x, body.min.y, bodyC.z)
  const neck = bodyC.clone().lerp(headC, 0.6).setY(headC.y - 0.02)
  const earBase = (b: THREE.Box3) => new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2)
  const eL = earBase(earL), eR = earBase(earR), tailC = tail.getCenter(new THREE.Vector3())
  const q = new THREE.Quaternion(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  const about = (o: THREE.Object3D, pivot: THREE.Vector3, axis: THREE.Vector3, angle: number) => {
    q.setFromAxisAngle(axis, angle)
    o.quaternion.copy(q)
    o.position.copy(pivot).sub(v.copy(pivot).applyQuaternion(q))
  }
  // ears ride on the head: (rotation about the neck) after (rotation about the ear's base)
  const mH = new THREE.Matrix4(), mE = new THREE.Matrix4(), t1 = new THREE.Matrix4(), t2 = new THREE.Matrix4(), s1 = new THREE.Vector3()
  const rotAbout = (m: THREE.Matrix4, pivot: THREE.Vector3, axis: THREE.Vector3, angle: number) =>
    m.makeTranslation(pivot.x, pivot.y, pivot.z).multiply(t1.makeRotationAxis(axis, angle)).multiply(t2.makeTranslation(-pivot.x, -pivot.y, -pivot.z))
  const ear = (o: THREE.Object3D, pivot: THREE.Vector3, angle: number) => {
    rotAbout(mE, pivot, L, angle)
    mE.premultiply(mH)
    mE.decompose(o.position, o.quaternion, s1)
  }
  return (c: CatPose) => {
    // body: breathing lifts the back a few millimetres; a stretch lengthens it along the cat and flattens it
    const sy = 1 + 0.035 * c.breathe - 0.05 * c.stretch, sl = 1 + 0.07 * c.stretch
    p.body.scale.set(1 + (sl - 1) * Math.abs(L.x), sy, 1 + (sl - 1) * Math.abs(L.z))
    p.body.position.set(bodyBase.x * (1 - p.body.scale.x), bodyBase.y * (1 - sy), bodyBase.z * (1 - p.body.scale.z))
    const hp = c.headPitch + 0.01 * c.breathe
    about(p.head, neck, A, hp)
    rotAbout(mH, neck, A, hp)
    ear(p.earL, eL, c.earL)
    ear(p.earR, eR, -c.earR)
    about(p.tail, tailC, up, c.tail)
  }
}

export function makeCat(seed = 3) {
  const idle = new IdleScheduler(CAT_IDLE, seed)
  const st: IdleState = { action: null, u: 0, variant: 0 }
  const pose: CatPose = { breathe: 0, stretch: 0, headPitch: 0, earL: 0, earR: 0, tail: 0 }
  return (t: number) => catPose(t, idle.update(t, st), pose)
}
