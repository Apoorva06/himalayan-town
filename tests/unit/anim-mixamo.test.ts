// The packed Mixamo clips fitted to a body: feet on the ground, hips at the seat's height, loops that join (ANIM-20).
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { captureBody, fitClip, MIXAMO_CLIPS, mixamoSource, type MixamoSource } from '../../src/anim/library/mixamo'

async function source(): Promise<MixamoSource> {
  const file = readFileSync('public/assets/animations/mixamo.glb')
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, '')
  return mixamoSource(gltf.scene, gltf.animations)
}

/** A small standing body with the shared bone names, legs shorter than Mixamo's. */
function body() {
  const root = new THREE.Group()
  const add = (name: string, parent: THREE.Object3D, pos: [number, number, number]) => {
    const b = new THREE.Bone(); b.name = name; b.position.set(...pos); parent.add(b); return b
  }
  const hips = add('Hips', root, [0, 0.9, 0])
  const s2 = add('Spine2', add('Spine1', add('Spine', hips, [0, 0.1, 0]), [0, 0.1, 0]), [0, 0.1, 0])
  add('Head', add('Neck', s2, [0, 0.15, 0]), [0, 0.1, 0])
  for (const [side, x] of [['Right', -1], ['Left', 1]] as const) {
    const arm = add(`${side}Arm`, add(`${side}Shoulder`, s2, [x * 0.05, 0.1, 0]), [x * 0.12, 0, 0])
    add(`${side}HandIndex1`, add(`${side}Hand`, add(`${side}ForeArm`, arm, [0, -0.26, 0]), [0, -0.23, 0]), [0, -0.08, 0])
    const leg = add(`${side}Leg`, add(`${side}UpLeg`, hips, [x * 0.1, -0.05, 0]), [0, -0.39, 0])
    add(`${side}ToeBase`, add(`${side}Foot`, leg, [0, -0.38, 0]), [0, -0.05, 0.12])
  }
  root.updateMatrixWorld(true)
  return root
}

/** World positions of some joints at a time of a clip. */
function at(model: THREE.Object3D, clip: THREE.AnimationClip, time: number, names: string[]) {
  const mixer = new THREE.AnimationMixer(model)
  const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  mixer.setTime(time)
  model.updateMatrixWorld(true)
  const out = names.map((n) => model.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()))
  mixer.stopAllAction(); mixer.uncacheRoot(model)
  return out
}

describe('Mixamo clips fitted to a body (ANIM-20)', () => {
  const FOOT = 0.9 - 0.05 - 0.39 - 0.38

  it('the packed file holds every clip the library lists', async () => {
    const src = await source()
    for (const id of Object.keys(MIXAMO_CLIPS)) expect(src.clips.has(id), id).toBe(true)
  })

  it('seated at a given hip height: hips on the seat, feet on the ground', async () => {
    const src = await source()
    const model = body(), b = captureBody(model)
    for (const hips of [0.55, 0.48]) {
      const clip = fitClip('sit.idle', MIXAMO_CLIPS['sit.idle'], src, b, { unit: 1, hips })!
      const [h, l, r] = at(model, clip, 1, ['Hips', 'LeftFoot', 'RightFoot'])
      expect(h.y).toBeCloseTo(hips, 2)
      expect(Math.abs(l.y - FOOT)).toBeLessThan(0.03)
      expect(Math.abs(r.y - FOOT)).toBeLessThan(0.03)
    }
  })

  it('sitting down ends on the seat; standing idle keeps both feet down; the walk loop joins', async () => {
    const src = await source()
    const model = body(), b = captureBody(model)
    const down = fitClip('sit.down', MIXAMO_CLIPS['sit.down'], src, b, { unit: 1, hips: 0.55 })!
    const [start] = at(model, down, 0, ['Hips'])
    const [end] = at(model, down, down.duration, ['Hips'])
    expect(end.y).toBeCloseTo(0.55, 2)
    expect(Math.abs(end.z)).toBeLessThan(0.03)
    expect(start.z).toBeGreaterThan(0.25) // it starts standing a step in front of the seat
    const idle = fitClip('idle', MIXAMO_CLIPS.idle, src, b, { unit: 1 })!
    for (const t of [0, 3, 7]) {
      const [l, r] = at(model, idle, t, ['LeftFoot', 'RightFoot'])
      expect(Math.max(Math.abs(l.y - FOOT), Math.abs(r.y - FOOT))).toBeLessThan(0.03)
    }
    const walk = fitClip('walk.female', MIXAMO_CLIPS['walk.female'], src, b, { unit: 1 })!
    const names = ['Hips', 'LeftFoot', 'RightFoot', 'LeftHand']
    const first = at(model, walk, 0, names), last = at(model, walk, walk.duration, names)
    first.forEach((p, i) => expect(p.distanceTo(last[i]), names[i]).toBeLessThan(0.02))
  })

  it('a lengthened walk covers more ground with the feet still on it, and the loop joins', async () => {
    const src = await source()
    const model = body(), b = captureBody(model)
    const reach = (stride?: number) => {
      const c = fitClip('walk.female', MIXAMO_CLIPS['walk.female'], src, b, { unit: 1, stride })!
      let z = 0, low = Infinity
      for (let i = 0; i <= 20; i++) {
        const [l] = at(model, c, (c.duration * i) / 20, ['LeftFoot'])
        z = Math.max(z, l.z); low = Math.min(low, l.y)
      }
      const [first] = at(model, c, 0, ['LeftFoot']), [last] = at(model, c, c.duration, ['LeftFoot'])
      expect(first.distanceTo(last)).toBeLessThan(0.02)
      expect(Math.abs(low - FOOT)).toBeLessThan(0.03)
      return z
    }
    expect(reach(1.4)).toBeGreaterThan(reach() * 1.15)
  })
})
