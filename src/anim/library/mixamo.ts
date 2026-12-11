// The Mixamo clips (public/assets/animations/mixamo.glb, packed by tools/anim/pack_mixamo.mjs) fitted to one body.
// The file stores each bone's turn away from the Mixamo rest pose in the character frame; here that turn is applied to
// the body's own bind pose, limbs are first lined up with the Mixamo limbs (so an A-posed body works like a T-posed one),
// and the legs are solved again so feet rest on the ground and a seated body sits at the height of the seat it is on.
// Pure three.js maths; no React.
import * as THREE from 'three'
import type { ClipMarker, PropAttach } from './compile'
import { findBone, SHARED_BONES, type BoneName } from './skeleton'

const FPS = 30

/** How a clip meets the world: feet on the ground, hips on a seat (feet still grounded), or any joint on the floor. */
export type Ground = 'feet' | 'seat' | 'floor'
export interface MixamoDef {
  ground: Ground; loop: boolean
  /** for seat clips: which frame holds the seated hip height */
  seatFrame?: 'first' | 'last' | 'median'
  props?: PropAttach[]; markers?: ClipMarker[]; clap?: boolean
}
const CUP: PropAttach[] = [{ socket: 'hand_L', prop: 'cup' }] // where it sits in the hand: cupInHand()
const SIP: ClipMarker[] = [{ t: 4.2, event: 'cup.sip' }]
const stand = (loop: boolean, o: Partial<MixamoDef> = {}): MixamoDef => ({ ground: 'feet', loop, ...o })
const sit = (loop: boolean, o: Partial<MixamoDef> = {}): MixamoDef => ({ ground: 'seat', loop, seatFrame: 'median', ...o })

/** Every clip in the file, under the library's clip ids (they replace the CC0 / hand-keyed stand-ins of the same name). */
export const MIXAMO_CLIPS: Record<string, MixamoDef> = {
  idle: stand(true), 'idle.happy': stand(true), 'idle.shift': stand(true),
  'walk.male': stand(true), 'walk.female': stand(true), run: stand(true),
  'turn.left': stand(true), 'turn.right': stand(true),
  'sit.down': sit(false, { seatFrame: 'last' }), 'stand.up': sit(false, { seatFrame: 'first' }),
  'sit.idle': sit(true), 'sit.drink': sit(true, { props: CUP, markers: SIP }),
  'sit.clap': sit(false, { clap: true }), 'sit.clap.gentle': sit(false, { clap: true }), 'sit.clap.quick': sit(true, { clap: true }),
  'sit.laugh': sit(false), 'sit.talk': sit(true), 'sit.talk.crossed': sit(true), 'sit.talk.lean': sit(true),
  'sit.point': sit(false), 'sit.cheer': sit(false), 'sit.cheer.stand': sit(false),
  'sit.cross': { ground: 'floor', loop: true }, 'sit.cross.down': { ground: 'floor', loop: false }, 'sit.cross.up': { ground: 'floor', loop: false },
  'wave.hello': stand(false), clap: stand(true, { clap: true }), laugh: stand(false),
  'talk.gesture': stand(true), 'talk.b': stand(true), 'listen.nod': stand(true),
  'drink.cup': stand(true, { props: CUP, markers: SIP }), point: stand(false), bow: stand(false), celebrate: stand(false),
}

export interface MixamoSource {
  clips: Map<string, THREE.AnimationClip>
  /** rest joint positions of the Mixamo skeleton, metres, character frame */
  rest: Map<string, THREE.Vector3>
}

export function mixamoSource(scene: THREE.Object3D, animations: THREE.AnimationClip[]): MixamoSource {
  const rest = new Map<string, THREE.Vector3>()
  scene.updateMatrixWorld(true)
  for (const n of SHARED_BONES) { const b = scene.getObjectByName(n); if (b) rest.set(n, b.getWorldPosition(new THREE.Vector3())) }
  return { clips: new Map(animations.map((c) => [c.name, c])), rest }
}

// ---- the body being fitted ------------------------------------------------------------------------------------
interface BodyBone {
  node: THREE.Object3D; parent: BoneName | null
  /** bind-pose orientation and joint position (character frame, model units, heights above the soles) */
  bind: THREE.Quaternion; at: THREE.Vector3
  /** offset from the parent joint in the parent's frame, model units */
  offset: THREE.Vector3
}
export interface Body { bones: Map<BoneName, BodyBone>; rootQ: THREE.Quaternion; rootInverse: THREE.Matrix4 }

/** Read a body's bind pose (from the skin, whatever pose it stands in now). The model must be unscaled and at the origin. */
export function captureBody(model: THREE.Object3D): Body {
  model.updateMatrixWorld(true)
  const meshes: THREE.SkinnedMesh[] = []
  model.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) meshes.push(m) })
  const skeleton = meshes[0]?.skeleton
  const modelInv = model.matrixWorld.clone().invert()
  const raw = new Map<BoneName, { node: THREE.Object3D; p: THREE.Vector3; q: THREE.Quaternion; s: number }>()
  for (const name of SHARED_BONES) {
    const node = findBone(model, name)
    if (!node) continue
    const i = skeleton ? skeleton.bones.indexOf(node as THREE.Bone) : -1
    const m = i >= 0 ? skeleton!.boneInverses[i].clone().invert() : node.matrixWorld.clone().premultiply(modelInv)
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
    m.decompose(p, q, s)
    raw.set(name, { node, p, q, s: s.x })
  }
  const P = (n: BoneName) => raw.get(n)!.p
  // the bind pose can face and lie any way: stand it up (x = own left, y = up, z = forward)
  const feet = P('LeftFoot').clone().add(P('RightFoot')).multiplyScalar(0.5)
  const up = P('Head').clone().sub(feet).normalize()
  const left = P('LeftUpLeg').clone().sub(P('RightUpLeg'))
  left.addScaledVector(up, -left.dot(up)).normalize()
  const fwd = new THREE.Vector3().crossVectors(left, up)
  const turn = new THREE.Matrix4().makeBasis(left, up, fwd).transpose()
  const turnQ = new THREE.Quaternion().setFromRotationMatrix(turn)
  const hips = raw.get('Hips')!
  const k = hips.node.getWorldScale(new THREE.Vector3()).x / model.scale.x / hips.s
  // the soles: the lowest point of the mesh in the bind pose
  let floor = Infinity
  const v = new THREE.Vector3()
  for (const mesh of meshes) {
    const pos = mesh.geometry.getAttribute('position')
    for (let i = 0; i < pos.count; i++) floor = Math.min(floor, v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).applyQuaternion(turnQ).y * k)
  }
  if (!Number.isFinite(floor)) floor = 0
  const bones = new Map<BoneName, BodyBone>()
  const names = new Map<THREE.Object3D, BoneName>([...raw].map(([n, r]) => [r.node, n]))
  for (const [name, r] of raw) {
    const at = r.p.clone().applyQuaternion(turnQ).multiplyScalar(k)
    at.y -= floor
    const parent = r.node.parent ? names.get(r.node.parent) ?? null : null
    const parentScale = r.node.parent ? r.node.parent.getWorldScale(new THREE.Vector3()).x / model.scale.x : 1
    bones.set(name, { node: r.node, parent, bind: turnQ.clone().multiply(r.q), at, offset: r.node.position.clone().multiplyScalar(parentScale) })
  }
  const rootNode = hips.node.parent ?? model
  const rootMatrix = modelInv.clone().multiply(rootNode.matrixWorld)
  const rootQ = new THREE.Quaternion()
  rootMatrix.decompose(new THREE.Vector3(), rootQ, new THREE.Vector3())
  return { bones, rootQ, rootInverse: rootMatrix.invert() }
}

// ---- retargeting ----------------------------------------------------------------------------------------------
/** The joint a limb bone points at: these are lined up with Mixamo's rest limbs. Trunk, shoulders and feet are not. */
const AIM: Partial<Record<BoneName, BoneName>> = {}
for (const s of ['Left', 'Right'] as const) {
  Object.assign(AIM, {
    [`${s}Arm`]: `${s}ForeArm`, [`${s}ForeArm`]: `${s}Hand`, [`${s}Hand`]: `${s}HandIndex1`,
    [`${s}HandIndex1`]: `${s}HandIndex2`, [`${s}HandIndex2`]: `${s}HandIndex3`,
    [`${s}HandThumb1`]: `${s}HandThumb2`, [`${s}HandThumb2`]: `${s}HandThumb3`,
    [`${s}UpLeg`]: `${s}Leg`, [`${s}Leg`]: `${s}Foot`,
  })
}

/** A track's own interpolant (slerp for rotations); three's types leave the factory out. */
const interpolant = (t: THREE.KeyframeTrack) => (t as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant()

interface Frame { q: Map<BoneName, THREE.Quaternion>; hips: THREE.Vector3 }

function readFrames(clip: THREE.AnimationClip, body: Body): Frame[] {
  const n = Math.round(clip.duration * FPS) + 1
  const sampler = (name: string) => {
    const t = clip.tracks.find((x) => x.name === name)
    if (!t) return null
    const it = interpolant(t)
    // quaternion tracks need slerp, which their own interpolant does
    return (time: number) => it.evaluate(time) as unknown as ArrayLike<number>
  }
  const rot = new Map([...body.bones.keys()].map((b) => [b, sampler(`${b}.quaternion`)]))
  const pos = sampler('Hips.position')!
  return Array.from({ length: n }, (_, i) => {
    const t = Math.min(clip.duration, i / FPS)
    const q = new Map<BoneName, THREE.Quaternion>()
    for (const [b, s] of rot) q.set(b, s ? new THREE.Quaternion().fromArray(s(t) as number[]).normalize() : new THREE.Quaternion())
    return { q, hips: new THREE.Vector3().fromArray(pos(t) as number[]) }
  })
}

/** Joint positions from world rotations of the Mixamo skeleton. */
function sourcePositions(f: Frame, body: Body, rest: Map<string, THREE.Vector3>): Map<BoneName, THREE.Vector3> {
  const out = new Map<BoneName, THREE.Vector3>()
  const at = (n: BoneName): THREE.Vector3 => {
    let p = out.get(n)
    if (p) return p
    const parent = body.bones.get(n)!.parent
    p = !parent || n === 'Hips' ? f.hips.clone() : rest.get(n)!.clone().sub(rest.get(parent)!).applyQuaternion(f.q.get(parent)!).add(at(parent))
    out.set(n, p)
    return p
  }
  for (const n of body.bones.keys()) at(n)
  return out
}

/** Joint positions on the body for world rotations W and the hips at `hips` (parents come first in SHARED_BONES). */
function bodyPositions(body: Body, W: Map<BoneName, THREE.Quaternion>, hips: THREE.Vector3) {
  const out = new Map<BoneName, THREE.Vector3>()
  for (const [n, b] of body.bones) {
    if (!b.parent) out.set(n, hips.clone())
    else out.set(n, b.offset.clone().applyQuaternion(W.get(b.parent)!).add(out.get(b.parent)!))
  }
  return out
}

/** Two-bone leg solve: turn the thigh and shin (the foot keeps its own angle) so the ankle reaches `target`. */
function reach(side: 'Left' | 'Right', body: Body, W: Map<BoneName, THREE.Quaternion>, hips: THREE.Vector3, target: THREE.Vector3) {
  solve([`${side}UpLeg`, `${side}Leg`, `${side}Foot`], body, W, hips, target)
}

/** The same for any limb: turn its two long bones so that the end joint reaches `target` (the end keeps its own angle). */
function solve([up, shin, foot]: [BoneName, BoneName, BoneName], body: Body, W: Map<BoneName, THREE.Quaternion>, hips: THREE.Vector3, target: THREE.Vector3) {
  const P = bodyPositions(body, W, hips)
  const A = P.get(up)!, B = P.get(shin)!, C = P.get(foot)!
  const a = A.distanceTo(B), b = B.distanceTo(C)
  const d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, A.distanceTo(target)))
  const BA = A.clone().sub(B).normalize(), BC = C.clone().sub(B).normalize()
  let axis = new THREE.Vector3().crossVectors(BA, BC)
  if (axis.lengthSq() < 1e-8) axis = new THREE.Vector3(-1, 0, 0) // a straight leg bends the natural way
  axis.normalize()
  const now = BA.angleTo(BC)
  const want = Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - d * d) / (2 * a * b))))
  const bend = new THREE.Quaternion().setFromAxisAngle(axis, want - now)
  W.get(shin)!.premultiply(bend)
  const C2 = C.clone().sub(B).applyQuaternion(bend).add(B)
  const aim = new THREE.Quaternion().setFromUnitVectors(C2.sub(A).normalize(), target.clone().sub(A).normalize())
  W.get(up)!.premultiply(aim)
  W.get(shin)!.premultiply(aim)
}

// ---- drinking: the cup reaches the mouth -------------------------------------------------------------------------
/** Metres, from the head joint: where the lips are on the town's bodies (up, forward). */
const MOUTH = new THREE.Vector3(0, 0.045, 0.13)
/** From the middle of the hand (wrist to knuckle) to the held cup, metres (the left palm faces the body's right). */
const IN_PALM = new THREE.Vector3(-0.045, 0.005, 0.015)
/** From the mouth to the cup's own origin while sipping: below and in front, so that the tipped rim meets the lips. */
const AT_LIPS = new THREE.Vector3(0, -0.07, 0.045)
/** The finger joints that wrap the cup, and how far each bends beyond the one before, radians. */
const FINGERS = ['LeftHandIndex1', 'LeftHandIndex2', 'LeftHandIndex3'] as const
const CURL = 0.45
/** How far the cup tips towards the face at the sip, radians. */
export const SIP_TIP = 0.75

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k) }

/**
 * Bring the cup hand to the mouth while the clip lifts it (a shorter arm or a longer neck than the download's leaves it
 * at the chest). Returns how far into the sip each frame is, 0..1, for the cup's tipping.
 */
function sipToMouth(poses: { W: Map<BoneName, THREE.Quaternion>; hips: THREE.Vector3 }[], body: Body, unit: number): number[] {
  const P = poses.map((p) => bodyPositions(body, p.W, p.hips))
  const lift = P.map((p) => (p.get('LeftHand')!.y - p.get('Head')!.y) * unit)
  const top = Math.max(...lift)
  const weight = lift.map((h) => smooth((h - (top - 0.22)) / 0.18))
  const headBind = body.bones.get('Head')!.bind.clone().invert()
  poses.forEach((p, i) => {
    const w = weight[i]
    if (w <= 0) return
    const turn = p.W.get('Head')!.clone().multiply(headBind)
    const mouth = P[i].get('Head')!.clone().add(MOUTH.clone().add(AT_LIPS).applyQuaternion(turn).divideScalar(unit))
    // twice: turning the forearm turns the hand with it, which moves the cup's place in it
    for (let pass = 0; pass < 2; pass++) {
      const now = bodyPositions(body, p.W, p.hips)
      const wrist = now.get('LeftHand')!, knuckle = now.get('LeftHandIndex1') ?? wrist
      const grip = knuckle.clone().sub(wrist).multiplyScalar(0.5).add(IN_PALM.clone().divideScalar(unit))
      const goal = wrist.clone().lerp(mouth.clone().sub(grip), w)
      solve(['LeftArm', 'LeftForeArm', 'LeftHand'], body, p.W, p.hips, goal)
    }
  })
  // the fingers close round the cup instead of lying flat across the face
  for (const p of poses) {
    const now = bodyPositions(body, p.W, p.hips)
    const wrist = now.get('LeftHand')!, knuckle = now.get('LeftHandIndex1'), tip = now.get('LeftHandIndex2')
    if (!knuckle || !tip) break
    const cup = wrist.clone().lerp(knuckle, 0.5).addScaledVector(IN_PALM, 1 / unit)
    const axis = tip.clone().sub(knuckle).cross(cup.sub(knuckle))
    if (axis.lengthSq() < 1e-9) continue
    axis.normalize()
    FINGERS.forEach((n, i) => p.W.get(n)?.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, CURL * (i + 1))))
  }
  return weight
}

/** Where a held cup sits this frame, in the model's space: in the palm, upright, tipping towards the face by `sip`. */
export function cupInHand(wrist: THREE.Vector3, knuckle: THREE.Vector3, sip: number, unit: number, out: { at: THREE.Vector3; turn: THREE.Quaternion }) {
  out.at.copy(wrist).lerp(knuckle, 0.5).addScaledVector(IN_PALM, 1 / unit)
  out.turn.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -SIP_TIP * sip)
  return out
}

export interface FitOptions {
  /** metres per model unit of this body (Character.unit) */
  unit: number
  /** seat clips: hip joint height above the ground, metres (default: the clip's own, scaled to the body) */
  hips?: number
  /** walking clips: lengthen each step by this factor (the feet travel further, so the clip covers more ground) */
  stride?: number
}

/** The most the hips may sink for a lengthened stride, metres; the rest is taken by the heel lifting. */
const STRIDE_SINK = 0.045

/** One Mixamo clip as an AnimationClip for this body. */
export function fitClip(id: string, def: MixamoDef, src: MixamoSource, body: Body, o: FitOptions): THREE.AnimationClip | undefined {
  const clip = src.clips.get(id)
  if (!clip) return undefined
  const frames = readFrames(clip, body)
  const rest = src.rest
  const scale = body.bones.get('Hips')!.at.y / rest.get('Hips')!.y
  const align = new Map<BoneName, THREE.Quaternion>()
  for (const [n, b] of body.bones) {
    const to = AIM[n]
    const q = new THREE.Quaternion()
    if (to && body.bones.has(to)) q.setFromUnitVectors(body.bones.get(to)!.at.clone().sub(b.at).normalize(), rest.get(to)!.clone().sub(rest.get(n)!).normalize())
    else if (n.endsWith('3') && b.parent) q.copy(align.get(b.parent) ?? q)
    align.set(n, q)
  }
  const stands = rest.get('Hips')!.y
  const ys = frames.map((f) => f.hips.y)
  const seatY = def.seatFrame === 'first' ? ys[0] : def.seatFrame === 'last' ? ys[ys.length - 1] : [...ys].sort((a, b) => a - b)[ys.length >> 1]
  const seat = o.hips === undefined ? seatY * scale : o.hips / o.unit

  const poses = frames.map((f) => {
    const W = new Map<BoneName, THREE.Quaternion>()
    for (const [n, b] of body.bones) W.set(n, f.q.get(n)!.clone().multiply(align.get(n)!).multiply(b.bind))
    const hips = f.hips.clone().multiplyScalar(scale)
    if (def.ground !== 'floor') {
      const S = sourcePositions(f, body, rest)
      const before = bodyPositions(body, W, hips)
      const targets = (['Left', 'Right'] as const).map((side) => {
        const n = `${side}Foot` as const
        const t = before.get(n)!.clone()
        t.y = body.bones.get(n)!.at.y + Math.max(0, S.get(n)!.y - rest.get(n)!.y) * scale
        if (o.stride) t.z = hips.z + (t.z - hips.z) * o.stride
        return [side, t] as const
      })
      if (def.ground === 'seat') hips.y = seat + ((f.hips.y - seatY) / (stands - seatY)) * (stands * scale - seat)
      // shorter legs than Mixamo's: bring the hips down until a planted foot can reach the ground
      let sunk = 0
      for (const [side, t] of targets) {
        const A = bodyPositions(body, W, hips).get(`${side}UpLeg`)!
        const len = body.bones.get(`${side}Leg`)!.offset.length() + body.bones.get(`${side}Foot`)!.offset.length()
        const flat = Math.hypot(A.x - t.x, A.z - t.z)
        const over = A.y - t.y - Math.sqrt(Math.max(0, (len * 0.999) ** 2 - flat * flat))
        if (over > 0 && def.ground === 'feet') {
          const drop = o.stride ? Math.min(over, Math.max(0, STRIDE_SINK / o.unit - sunk)) : over
          hips.y -= drop
          sunk += drop
        }
      }
      // a long step: a foot the leg cannot reach flat comes up on to its toes
      if (o.stride) for (const [side, t] of targets) {
        const A = bodyPositions(body, W, hips).get(`${side}UpLeg`)!
        const len = body.bones.get(`${side}Leg`)!.offset.length() + body.bones.get(`${side}Foot`)!.offset.length()
        const flat = Math.hypot(A.x - t.x, A.z - t.z)
        const up = A.y - t.y - Math.sqrt(Math.max(0, (len * 0.999) ** 2 - flat * flat))
        if (up <= 0) continue
        t.y += up
        const toe = body.bones.get(`${side}ToeBase`)
        if (toe && t.z < A.z) {
          const along = toe.at.z - body.bones.get(`${side}Foot`)!.at.z
          W.get(`${side}Foot`)!.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.asin(Math.min(0.9, up / Math.max(1e-4, along)))))
        }
      }
      for (const [side, t] of targets) reach(side, body, W, hips, t)
    }
    return { W, hips }
  })

  if (def.ground === 'floor') {
    // rest the lowest part on the floor: soles and ankles at their own height, the seat and knees padded by flesh
    const pad = 0.09 / o.unit
    const low = poses.map((p) => {
      let m = Infinity
      for (const [n, at] of bodyPositions(body, p.W, p.hips)) {
        if (/Foot|ToeBase/.test(n)) m = Math.min(m, at.y - body.bones.get(n)!.at.y)
        else if (/Hips|UpLeg|Leg$/.test(n)) m = Math.min(m, at.y - pad)
      }
      return m
    })
    const all = Math.min(...low)
    poses.forEach((p, i) => { p.hips.y -= def.loop ? all : low[i] })
  }

  const sip = def.props?.some((p) => p.prop === 'cup') ? sipToMouth(poses, body, o.unit) : undefined

  const times = Float32Array.from(poses, (_, i) => (i === poses.length - 1 ? clip.duration : i / FPS))
  const tracks: THREE.KeyframeTrack[] = []
  const local = new THREE.Quaternion()
  for (const [n, b] of body.bones) {
    const values = new Float32Array(poses.length * 4)
    poses.forEach((p, i) => {
      local.copy(b.parent ? p.W.get(b.parent)! : body.rootQ).invert().multiply(p.W.get(n)!).toArray(values, i * 4)
    })
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b.node.name}.quaternion`, times, values))
  }
  const at = new Float32Array(poses.length * 3)
  const v = new THREE.Vector3()
  poses.forEach((p, i) => v.copy(p.hips).applyMatrix4(body.rootInverse).toArray(at, i * 3))
  tracks.push(new THREE.VectorKeyframeTrack(`${body.bones.get('Hips')!.node.name}.position`, times, at))

  const markers = [...(def.markers ?? [])]
  if (def.clap) {
    const gap = frames.map((f) => { const S = sourcePositions(f, body, rest); return S.get('LeftHand')!.distanceTo(S.get('RightHand')!) })
    for (let i = 1; i < gap.length - 1; i++) if (gap[i] <= gap[i - 1] && gap[i] < gap[i + 1] && gap[i] < 0.14) markers.push({ t: times[i], event: 'hands.clap' })
  }
  const out = new THREE.AnimationClip(id, clip.duration, tracks)
  out.userData = { mixamo: true, loop: def.loop, markers, props: def.props ?? [], sip }
  return out
}

/**
 * A hand-keyed seated gesture (base pose + additive layer) put on a fitted seated clip: the legs and hips come from
 * `lower`, everything from the spine up keeps the gesture's pose.
 */
export function gestureOnSeat(id: string, lower: THREE.AnimationClip, base: THREE.AnimationClip, add: THREE.AnimationClip, body: Body): THREE.AnimationClip {
  const track = (c: THREE.AnimationClip, name: string) => c.tracks.find((t) => t.name === name)
  const sample = (t: THREE.KeyframeTrack, time: number) => new THREE.Quaternion().fromArray(Array.from(interpolant(t).evaluate(time) as unknown as ArrayLike<number>)).normalize()
  const n = Math.round(add.duration * FPS) + 1
  const times = Float32Array.from({ length: n }, (_, i) => (i === n - 1 ? add.duration : i / FPS))
  const hipsName = `${body.bones.get('Hips')!.node.name}.quaternion`
  const spineName = `${body.bones.get('Spine')!.node.name}.quaternion`
  const legs = new Set([...body.bones].filter(([k]) => /Hips|Leg|Foot|Toe/.test(k)).map(([, b]) => b.node.name))
  const tracks: THREE.KeyframeTrack[] = []
  for (const t of lower.tracks) {
    const [node, prop] = t.name.split('.')
    const size = t.getValueSize()
    const values = new Float32Array(n * size)
    const upper = prop === 'quaternion' && !legs.has(node)
    const b = upper ? track(base, t.name) : undefined, a = upper ? track(add, t.name) : undefined
    const it = interpolant(t)
    times.forEach((time, i) => {
      if (!upper || !b) { values.set(it.evaluate(time % lower.duration) as unknown as ArrayLike<number>, i * size); return }
      const q = sample(b, time % base.duration)
      if (a) q.multiply(sample(a, time))
      // keep the chest's lean in the world, although the pelvis under it is tilted differently
      if (t.name === spineName) q.premultiply(sample(track(lower, hipsName)!, time % lower.duration).invert().multiply(sample(track(base, hipsName)!, time % base.duration)))
      q.toArray(values, i * 4)
    })
    tracks.push(prop === 'quaternion' ? new THREE.QuaternionKeyframeTrack(t.name, times, values) : new THREE.VectorKeyframeTrack(t.name, times, values))
  }
  const out = new THREE.AnimationClip(id, add.duration, tracks)
  const ud = (add.userData ?? {}) as { markers?: ClipMarker[]; props?: PropAttach[] }
  out.userData = { mixamo: true, loop: true, markers: ud.markers ?? [], props: ud.props ?? [] }
  return out
}
