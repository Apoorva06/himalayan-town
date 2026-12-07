// Prints, for a rigged GLB in a given clip's first frame, where each bone's local axes point in the model's frame
// (character facing +z, y up). Used to author hand-keyed pose clips on the shared skeleton.
//   node tools/anim/bone_axes.mjs <file.glb> <clip name> [bone ...]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import * as THREE from 'three'

const [file, clipName, ...want] = process.argv.slice(2)
await MeshoptDecoder.ready
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(file)
const map = new Map()
const build = (n) => {
  const o = new THREE.Object3D(); o.name = n.getName()
  o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale())
  map.set(n, o); for (const c of n.listChildren()) o.add(build(c)); return o
}
const root = new THREE.Object3D()
for (const n of doc.getRoot().getDefaultScene().listChildren()) root.add(build(n))
const anim = doc.getRoot().listAnimations().find((a) => a.getName() === clipName)
if (anim) for (const ch of anim.listChannels()) {
  const o = map.get(ch.getTargetNode()); const out = ch.getSampler().getOutput()
  const v = []; out.getElement(0, v)
  if (ch.getTargetPath() === 'rotation') o.quaternion.fromArray(v)
  if (ch.getTargetPath() === 'translation') o.position.fromArray(v)
}
root.updateMatrixWorld(true)
const f = (v) => v.toArray().map((x) => x.toFixed(2).padStart(5)).join(' ')
const hips = root.getObjectByName('Hips')
const p = new THREE.Vector3(), q = new THREE.Quaternion()
for (const name of want.length ? want : ['Hips', 'Spine', 'Spine2', 'Neck', 'Head', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg']) {
  const o = root.getObjectByName(name); if (!o) { console.log(name, 'missing'); continue }
  o.getWorldPosition(p); o.getWorldQuaternion(q)
  const ax = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(q)
  console.log(name.padEnd(14), 'pos', f(p), '| X', f(ax(1, 0, 0)), '| Y', f(ax(0, 1, 0)), '| Z', f(ax(0, 0, 1)))
}
console.log('bones:', [...map.values()].filter((o) => !o.children.length || true).map((o) => o.name).join(','))
