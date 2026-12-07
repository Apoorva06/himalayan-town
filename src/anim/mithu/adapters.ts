// Adapters from Mithu's channels to a model. The same idle scheduler and pick-card sequence drive:
//  - standInAdapter: the own-work stand-in, built from separate groups (head, body, tail, wings, lids)
//  - boneAdapter: a rigged GLB, through the channel -> bone map in src/world/config/anim/mithu.json
// (A model that ships hand-made clips instead uses the "clips" map: play the clip named for the current action.)
import * as THREE from 'three'
import type { MithuChannels } from './pose'

export interface MithuAdapter { apply(c: MithuChannels): void }

export interface StandInRig {
  root: THREE.Object3D
  body?: THREE.Object3D
  head: THREE.Object3D
  lids?: THREE.Object3D
  tail?: THREE.Object3D
  wingL?: THREE.Object3D
  wingR?: THREE.Object3D
  card?: THREE.Object3D
}

/** Drives the stand-in's groups. Rest transforms are captured once, so the model keeps its own pose under the motion. */
export function standInAdapter(rig: StandInRig): MithuAdapter {
  const rest = new Map<THREE.Object3D, { p: THREE.Vector3; r: THREE.Euler; s: THREE.Vector3 }>()
  for (const o of Object.values(rig)) if (o) rest.set(o, { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone() })
  const R = (o: THREE.Object3D | undefined, x: number, y: number, z: number) => {
    if (!o) return
    const r = rest.get(o)!.r
    o.rotation.set(r.x + x, r.y + y, r.z + z)
  }
  return {
    apply(c) {
      const root = rest.get(rig.root)!
      rig.root.position.set(root.p.x + c.x, root.p.y + c.y, root.p.z + c.z)
      rig.root.rotation.set(root.r.x, root.r.y + c.yaw, root.r.z)
      R(rig.body, c.bodyPitch, 0, c.bodyRoll)
      if (rig.body) rig.body.scale.copy(rest.get(rig.body)!.s).multiplyScalar(c.fluff)
      // head: yaw about the neck first, then pitch and roll (parrot head order)
      if (rig.head) { const r = rest.get(rig.head)!.r; rig.head.rotation.set(r.x + c.headPitch, r.y + c.headYaw, r.z + c.headRoll, 'YXZ') }
      R(rig.tail, -c.tailPitch, c.tailYaw, 0)
      R(rig.wingL, 0, 0, c.wingL)
      R(rig.wingR, 0, 0, -c.wingR)
      if (rig.lids) rig.lids.visible = c.blink > 0.5
      if (rig.card) rig.card.visible = c.card > 0.5
    },
  }
}

export interface BoneMap { [channel: string]: { bone: string; axis: 'x' | 'y' | 'z'; scale?: number } }

/** Drives a skinned model's bones: each bone = rest rotation * the channel rotations mapped to it. No per-frame allocation. */
export function boneAdapter(root: THREE.Object3D, map: BoneMap, rigRoot?: THREE.Object3D): MithuAdapter {
  const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }
  const groups: { bone: THREE.Object3D; rest: THREE.Quaternion; ch: { key: keyof MithuChannels; axis: THREE.Vector3; scale: number }[] }[] = []
  for (const [key, m] of Object.entries(map)) {
    const bone = root.getObjectByName(m.bone)
    if (!bone) continue // a missing bone is skipped, so a partial rig still works
    let g = groups.find((x) => x.bone === bone)
    if (!g) groups.push((g = { bone, rest: bone.quaternion.clone(), ch: [] }))
    g.ch.push({ key: key as keyof MithuChannels, axis: AX[m.axis], scale: m.scale ?? 1 })
  }
  const q = new THREE.Quaternion()
  const r0 = rigRoot ? { p: rigRoot.position.clone(), y: rigRoot.rotation.y } : null
  return {
    apply(c) {
      for (const g of groups) {
        g.bone.quaternion.copy(g.rest)
        for (const ch of g.ch) g.bone.quaternion.multiply(q.setFromAxisAngle(ch.axis, (c[ch.key] as number) * ch.scale))
      }
      if (rigRoot && r0) { rigRoot.position.set(r0.p.x + c.x, r0.p.y + c.y, r0.p.z + c.z); rigRoot.rotation.y = r0.y + c.yaw }
    },
  }
}
