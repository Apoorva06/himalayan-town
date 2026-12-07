// The shared humanoid skeleton: Mixamo bone names without the "mixamorig:" prefix. Every body in the town (CC0 test
// characters now, MakeHuman / Mixamo bodies later) uses these names, so clips bind by name with no retargeting.
//
// Hand-keyed clips are authored in ANATOMICAL channels in the character's own frame (x = the character's left,
// y = up, z = forward), e.g. "right arm raised forward 40 degrees, elbow bent 90". Rigs that share names can still
// differ in bone roll (the local axes inside each bone); converting channels with each character's reference pose
// makes one authored clip correct on every rig (see referencePose / channelDelta).
import * as THREE from 'three'

export const SHARED_BONES = [
  'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftHandThumb1', 'LeftHandThumb2', 'LeftHandThumb3', 'LeftHandIndex1', 'LeftHandIndex2', 'LeftHandIndex3',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'RightHandThumb1', 'RightHandThumb2', 'RightHandThumb3', 'RightHandIndex1', 'RightHandIndex2', 'RightHandIndex3',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase',
] as const
export type BoneName = (typeof SHARED_BONES)[number]

/** Finds a shared bone in any model: exact name, or with a Mixamo prefix ("mixamorig:Hips", "mixamorigHips"). */
export function findBone(root: THREE.Object3D, name: string): THREE.Object3D | undefined {
  return root.getObjectByName(name) ?? root.getObjectByName(`mixamorig:${name}`) ?? root.getObjectByName(`mixamorig${name}`)
}

/**
 * Prop sockets on the skeleton. Offsets are in metres in the bone's frame AS MEASURED IN THE MODEL FRAME at the
 * reference pose (so they mean the same on every rig): for the hands, `along` runs from the wrist to the fingers and
 * `palm` towards the palm. Per-clip prop offsets are added on top (PoseClipDef.props).
 */
export interface SocketDef { bone: BoneName; along: number; palm: number; side: number }
export const SOCKETS: Record<string, SocketDef> = {
  hand_R: { bone: 'RightHand', along: 0.08, palm: 0.03, side: 0 },
  hand_L: { bone: 'LeftHand', along: 0.08, palm: 0.03, side: 0 },
  head: { bone: 'Head', along: 0.1, palm: 0, side: 0 },
  back: { bone: 'Spine2', along: 0.05, palm: -0.12, side: 0 }, // fairy wings, a shawl knot
  hips: { bone: 'Hips', along: 0, palm: 0, side: 0 },
}

// ---- anatomical channels -------------------------------------------------------------------------------------
// Each channel is a rotation about an axis of the character's frame (or about the bone's own direction for 'twist').
// Signs are chosen so that positive is the natural word: raise forward, raise sideways (outwards), bend, nod, ...
type Axis = 'x' | 'y' | 'z' | 'dir'
interface ChannelRule { axis: Axis; sign: 1 | -1 }
const R = (axis: Axis, sign: 1 | -1): ChannelRule => ({ axis, sign })

/** Channel names per bone kind. */
export const CHANNELS: Record<string, Record<string, ChannelRule>> = {
  // trunk and head: pitch = bend forward / nod, yaw = turn to own left, roll = lean to own right
  trunk: { pitch: R('x', 1), yaw: R('y', 1), roll: R('z', 1) },
  // shoulders (clavicle): up = shrug, fwd = round forward
  shoulderR: { up: R('z', -1), fwd: R('y', 1) },
  shoulderL: { up: R('z', 1), fwd: R('y', -1) },
  // upper arm: fwd = raise forward, side = raise outwards, twist = rotate about the arm (palm turning)
  armR: { fwd: R('x', -1), side: R('z', -1), twist: R('dir', 1) },
  armL: { fwd: R('x', -1), side: R('z', 1), twist: R('dir', -1) },
  // forearm: bend = elbow flexion (forearm comes forward / up), twist = pronation
  foreR: { bend: R('x', -1), twist: R('dir', 1), inward: R('y', 1) },
  foreL: { bend: R('x', -1), twist: R('dir', -1), inward: R('y', -1) },
  // hand (reference pose: hanging, palm facing the thigh): bend = flex towards the palm, side = towards the thumb
  handR: { bend: R('z', 1), side: R('x', -1), twist: R('dir', 1) },
  handL: { bend: R('z', -1), side: R('x', -1), twist: R('dir', -1) },
  // thigh: fwd = hip flexion, side = outwards, twist = turn the knee out
  // out = swing the knee outwards about the vertical (for a horizontal, seated thigh)
  legR: { fwd: R('x', -1), side: R('z', -1), twist: R('dir', 1), out: R('y', -1) },
  legL: { fwd: R('x', -1), side: R('z', 1), twist: R('dir', -1), out: R('y', 1) },
  // knee: bend = flexion; inward = the shin swings towards the other leg (cross-legged)
  kneeR: { bend: R('x', 1), inward: R('z', 1) },
  kneeL: { bend: R('x', 1), inward: R('z', -1) },
  foot: { up: R('x', -1) },
  // fingers: curl towards the palm (about the hand's side axis)
  fingerR: { curl: R('z', 1) },
  fingerL: { curl: R('z', -1) },
}

export const BONE_KIND: Record<string, string> = {
  Hips: 'trunk', Spine: 'trunk', Spine1: 'trunk', Spine2: 'trunk', Neck: 'trunk', Head: 'trunk',
  RightShoulder: 'shoulderR', LeftShoulder: 'shoulderL', RightArm: 'armR', LeftArm: 'armL',
  RightForeArm: 'foreR', LeftForeArm: 'foreL', RightHand: 'handR', LeftHand: 'handL',
  RightUpLeg: 'legR', LeftUpLeg: 'legL', RightLeg: 'kneeR', LeftLeg: 'kneeL', RightFoot: 'foot', LeftFoot: 'foot',
  RightHandIndex1: 'fingerR', RightHandIndex2: 'fingerR', RightHandIndex3: 'fingerR', RightHandThumb1: 'fingerR', RightHandThumb2: 'fingerR',
  LeftHandIndex1: 'fingerL', LeftHandIndex2: 'fingerL', LeftHandIndex3: 'fingerL', LeftHandThumb1: 'fingerL', LeftHandThumb2: 'fingerL',
}

/** A character's reference pose: each bone's orientation and direction in the character frame (root at identity). */
export interface RefBone { name: string; worldQ: THREE.Quaternion; dir: THREE.Vector3; parentQ: THREE.Quaternion; parentScale: number }
export interface ReferencePose { bones: Map<string, RefBone>; height: number; hipsHeight: number }

/** Capture the reference pose from the model as it stands now (call after posing the base clip's first frame). */
export function referencePose(model: THREE.Object3D): ReferencePose {
  model.updateMatrixWorld(true)
  const rootInv = new THREE.Quaternion()
  model.getWorldQuaternion(rootInv).invert()
  const bones = new Map<string, RefBone>()
  const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), s = new THREE.Vector3()
  for (const name of SHARED_BONES) {
    const bone = findBone(model, name)
    if (!bone) continue
    bone.getWorldQuaternion(q)
    const worldQ = rootInv.clone().multiply(q)
    const child = bone.children.find((c) => (c as THREE.Bone).isBone || c.type === 'Object3D') ?? null
    bone.getWorldPosition(a)
    const dir = new THREE.Vector3(0, -1, 0)
    if (child) { child.getWorldPosition(b); if (b.distanceToSquared(a) > 1e-10) dir.copy(b.sub(a)).applyQuaternion(rootInv).normalize() }
    if (bone.parent) bone.parent.getWorldQuaternion(pq); else pq.identity()
    bone.parent?.getWorldScale(s)
    bones.set(name, { name, worldQ, dir, parentQ: rootInv.clone().multiply(pq), parentScale: bone.parent ? s.x : 1 })
  }
  const box = new THREE.Box3().setFromObject(model, true)
  const hips = findBone(model, 'Hips')
  hips?.getWorldPosition(a)
  return { bones, height: box.max.y - box.min.y, hipsHeight: hips ? a.y - box.min.y : 1 }
}

const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }
const tmpR = new THREE.Quaternion(), tmpA = new THREE.Quaternion(), tmpInv = new THREE.Quaternion()

/**
 * Local delta quaternion (post-multiplied onto the bone's animated rotation) for anatomical channel values in degrees.
 * World effect: the character-frame rotation R is applied at the bone's reference orientation W: D = W^-1 R W.
 */
export function channelDelta(ref: RefBone, values: Record<string, number>, out: THREE.Quaternion): THREE.Quaternion {
  const rules = CHANNELS[BONE_KIND[ref.name]]
  tmpR.identity()
  if (rules) {
    // order: twist about the bone first, then forward / pitch, then sideways / roll, then yaw
    for (const key of ['twist', 'bend', 'curl', 'fwd', 'pitch', 'up', 'side', 'roll', 'inward', 'out', 'yaw']) {
      const v = values[key]
      const rule = rules[key]
      if (!v || !rule) continue
      const axis = rule.axis === 'dir' ? ref.dir : AX[rule.axis]
      tmpA.setFromAxisAngle(axis, (v * rule.sign * Math.PI) / 180)
      tmpR.premultiply(tmpA)
    }
  }
  tmpInv.copy(ref.worldQ).invert()
  return out.copy(tmpInv).multiply(tmpR).multiply(ref.worldQ)
}

/** A position offset in the character frame (metres, after the character is sized) as the Hips' local delta. */
export function hipsOffsetLocal(ref: RefBone, dx: number, dy: number, dz: number, unitScale: number, out: THREE.Vector3): THREE.Vector3 {
  tmpInv.copy(ref.parentQ).invert()
  return out.set(dx, dy, dz).divideScalar(unitScale * (ref.parentScale || 1)).applyQuaternion(tmpInv)
}
