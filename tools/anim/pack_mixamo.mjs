// Packs the user's Mixamo downloads into one clip file for the town: public/assets/animations/mixamo.glb.
//   blender -b --factory-startup -P tools/anim/mixamo_dump.py -- assets-src/animations/mixamo <dumpDir>
//   node tools/anim/pack_mixamo.mjs <dumpDir> public/assets/animations/mixamo.glb
// No mesh, skin or texture. The file is body-independent: each rotation track is the bone's turn AWAY FROM THE MIXAMO
// REST POSE in the character frame (not a local rotation), and src/anim/library/mixamo.ts fits it to each body when it
// loads. Node translations are the rest skeleton (metres). Do not play this file directly.
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, resample } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { Quaternion, Vector3 } from 'three'
import { readFileSync, statSync } from 'node:fs'

const [dir, out] = process.argv.slice(2)
if (!dir || !out) { console.error('usage: pack_mixamo.mjs <dumpDir> <out.glb>'); process.exit(2) }

// the bones the town's bodies have (src/anim/library/skeleton.ts SHARED_BONES)
const FINGERS = ['Thumb1', 'Thumb2', 'Thumb3', 'Index1', 'Index2', 'Index3']
const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  ...['Left', 'Right'].flatMap((s) => [`${s}Shoulder`, `${s}Arm`, `${s}ForeArm`, `${s}Hand`, ...FINGERS.map((f) => `${s}Hand${f}`)]),
  ...['Left', 'Right'].flatMap((s) => [`${s}UpLeg`, `${s}Leg`, `${s}Foot`, `${s}ToeBase`])]
const UP = new Vector3(0, 1, 0)

const dumps = new Map()
const dump = (name) => dumps.get(name) ?? dumps.set(name, JSON.parse(readFileSync(`${dir}/${name}.json`))).get(name)

/** A clip as frames: { q: {bone: Quaternion}, hips: Vector3 }. */
function load(name, from = 0, to = Infinity) {
  const c = dump(name), frames = []
  const a = Math.round(from * c.fps), b = Math.min(c.frames - 1, Math.round(Math.min(to, 1e4) * c.fps))
  for (let f = a; f <= b; f++) frames.push({ hips: new Vector3(...c.hips[f]), q: Object.fromEntries(BONES.map((n) => [n, new Quaternion(...c.bones[n].d[f])])) })
  return frames
}
const copy = (fr) => ({ hips: fr.hips.clone(), q: Object.fromEntries(Object.entries(fr.q).map(([k, v]) => [k, v.clone()])) })
const yawOf = (q) => { const v = new Vector3(0, 0, 1).applyQuaternion(q); return Math.atan2(v.x, v.z) }
/** Turn a whole frame about the vertical through the origin. */
function turn(fr, angle) {
  const r = new Quaternion().setFromAxisAngle(UP, angle)
  for (const n of BONES) fr.q[n].premultiply(r)
  fr.hips.applyQuaternion(r)
}
const shift = (frames, x, z) => frames.forEach((f) => { f.hips.x -= x; f.hips.z -= z })
const mean = (frames, k) => frames.reduce((s, f) => s + f.hips[k], 0) / frames.length
/** Take the forward travel out of a walk or run (the town moves the body itself). */
function inPlace(frames) {
  const n = frames.length - 1, dx = frames[n].hips.x - frames[0].hips.x, dz = frames[n].hips.z - frames[0].hips.z
  frames.forEach((f, i) => { f.hips.x -= (dx * i) / n; f.hips.z -= (dz * i) / n })
  shift(frames, mean(frames, 'x'), mean(frames, 'z'))
}
/** Take the body's own turning out of a turn-in-place clip (the player's heading turns the body). */
function noTurn(frames) {
  const y0 = yawOf(frames[0].q.Hips)
  for (const f of frames) turn(f, y0 - yawOf(f.q.Hips))
}
/** Make the last frames flow into the first. */
function seam(frames, seconds = 0.4) {
  const n = frames.length - 1, k = Math.min(Math.round(seconds * 30), Math.floor(n / 2))
  const first = copy(frames[0]), last = copy(frames[n])
  const fix = Object.fromEntries(BONES.map((b) => [b, first.q[b].clone().multiply(last.q[b].clone().invert())]))
  const d = first.hips.clone().sub(last.hips)
  for (let i = n - k; i <= n; i++) {
    const u = (i - (n - k)) / k, w = u * u * (3 - 2 * u)
    for (const b of BONES) frames[i].q[b].premultiply(new Quaternion().slerp(fix[b], w))
    frames[i].hips.addScaledVector(d, w)
  }
}
/** The upper body (the listed bones and everything on them) of `src`, kept relative to its parent, on `base`. */
function upper(base, src, roots) {
  const out = base.map(copy)
  const parent = Object.fromEntries(BONES.map((n) => [n, dump('idle_breathing').bones[n].parent]))
  const inSet = (n) => (roots.includes(n) ? true : parent[n] ? inSet(parent[n]) : false)
  out.forEach((f, i) => {
    const s = src[Math.min(i, src.length - 1)]
    for (const n of BONES) { // parents come first in BONES
      if (!inSet(n)) continue
      const p = parent[n]
      f.q[n] = f.q[p].clone().multiply(s.q[p].clone().invert()).multiply(s.q[n])
    }
  })
  return out
}
const cycle = (frames, n) => Array.from({ length: n }, (_, i) => copy(frames[i % (frames.length - 1)]))
const smooth = (u) => u * u * (3 - 2 * u)
function between(a, b, seconds) {
  const n = Math.round(seconds * 30)
  return Array.from({ length: n + 1 }, (_, i) => {
    const w = smooth(i / n), f = copy(a)
    for (const k of BONES) f.q[k].slerp(b.q[k], w)
    f.hips.lerp(b.hips, w)
    return f
  })
}

// ---- the clips ------------------------------------------------------------------------------------------------
const clips = new Map()
const standing = (id, name, { from, to, loop = false } = {}) => {
  const f = load(name, from, to)
  shift(f, mean(f, 'x'), mean(f, 'z'))
  if (loop) seam(f)
  clips.set(id, f)
}
const seated = (id, name, { from, to, loop = true, blend = 0.6 } = {}) => {
  const f = load(name, from, to)
  const y = yawOf(f[0].q.Hips)
  shift(f, mean(f, 'x'), mean(f, 'z'))
  f.forEach((fr) => turn(fr, -y))
  if (loop) seam(f, blend)
  clips.set(id, f)
}

standing('idle', 'idle_breathing', { loop: true })
standing('idle.happy', 'idle_happy', { loop: true })
standing('idle.shift', 'idle_weight_shift', { loop: true })
for (const [id, name] of [['walk.male', 'walk'], ['walk.female', 'walk_female'], ['run', 'run']]) {
  const f = load(name); inPlace(f); seam(f, 0.15); clips.set(id, f)
}
for (const [id, name] of [['turn.left', 'turn_left'], ['turn.right', 'turn_right']]) {
  const f = load(name); noTurn(f); shift(f, mean(f, 'x'), mean(f, 'z')); seam(f, 0.3); clips.set(id, f)
}
{ // chair: the origin is where the hips rest, so the standing end of the clip is a step in front of the seat
  const down = load('stand_to_sit', 0.15, 2.0), end = down[down.length - 1].hips
  shift(down, end.x, end.z); clips.set('sit.down', down)
  const up = load('sit_to_stand', 0.2, 2.0), start = up[0].hips.clone()
  shift(up, start.x, start.z); clips.set('stand.up', up)
}
seated('sit.idle', 'sitting_idle')
seated('sit.cross', 'sit_ground')
seated('sit.clap', 'sitting_clap', { loop: false })
seated('sit.clap.gentle', 'sitting_clap_gentle', { loop: false })
seated('sit.clap.quick', 'sitting_clap_quick', { blend: 0.2 })
seated('sit.laugh', 'sitting_laughing', { loop: false })
seated('sit.talk', 'sitting_talking', { to: 14, blend: 1.2 })
seated('sit.talk.crossed', 'sitting_talking_legs_crossed', { to: 14, blend: 1.2 })
seated('sit.talk.lean', 'sitting_talking_lean')
seated('sit.point', 'sitting_pointing', { loop: false })
seated('sit.cheer', 'sitting_cheering', { loop: false })
seated('sit.cheer.stand', 'cheering_stand_up', { loop: false })
{ // drinking while seated: the head, neck and drinking (left) arm of "Drinking" on the seated body
  const drink = load('drinking')
  const base = cycle(clips.get('sit.idle'), drink.length)
  const f = upper(base, drink, ['LeftShoulder', 'Neck'])
  seam(f); clips.set('sit.drink', f)
}
{ // "one wave" is 0.6 s: four of them, hand already up (the town cross-fades in and out)
  const w = load('wave'); const f = cycle(w, (w.length - 1) * 4 + 1)
  shift(f, mean(f, 'x'), mean(f, 'z')); clips.set('wave.hello', f)
}
standing('clap', 'clapping', { loop: true })
standing('laugh', 'laughing')
standing('talk.gesture', 'talking_1', { loop: true })
standing('talk.b', 'talking_2', { loop: true })
standing('listen.nod', 'nodding', { loop: true })
standing('drink.cup', 'drinking', { loop: true })
standing('point', 'pointing')
standing('bow', 'bow')
{ // standing cheer: the arms and trunk of the jump-up fist pump (its standing moment) on the relaxed idle
  const pump = load('cheering_stand_up', 0.7, 2.4)
  const base = cycle(clips.get('idle'), pump.length)
  const f = upper(base, pump, ['Spine'])
  // ease in and out of the idle at both ends
  const n = f.length - 1
  for (let i = 0; i <= n; i++) {
    const w = smooth(Math.min(1, i / 8, (n - i) / 12))
    for (const b of BONES) f[i].q[b] = base[i].q[b].clone().slerp(f[i].q[b], w)
  }
  clips.set('celebrate', f)
}
{ // no floor transition was downloaded: a short blend, standing -> deep forward bend of "Stand To Sit" -> floor
  const stand = clips.get('idle')[0], low = clips.get('sit.down')[Math.round(1.0 * 30)], floor = clips.get('sit.cross')[0]
  const mid = copy(low); mid.hips.set(floor.hips.x, 0.62, floor.hips.z)
  const down = [...between(stand, mid, 0.8), ...between(mid, floor, 1.0).slice(1)]
  clips.set('sit.cross.down', down)
  clips.set('sit.cross.up', down.map(copy).reverse())
}

// ---- write ----------------------------------------------------------------------------------------------------
await MeshoptEncoder.ready; await MeshoptDecoder.ready
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('mixamo')
const rest = dump('idle_breathing').bones
const nodes = new Map()
for (const n of BONES) {
  const b = rest[n], p = b.parent ? rest[b.parent].head : [0, 0, 0]
  const node = doc.createNode(n).setTranslation([b.head[0] - p[0], b.head[1] - p[1], b.head[2] - p[2]])
  nodes.set(n, node)
  if (b.parent) nodes.get(b.parent).addChild(node)
  else scene.addChild(node)
}
const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
for (const [id, frames] of clips) {
  const anim = doc.createAnimation(id)
  const times = acc('SCALAR', Float32Array.from(frames, (_, i) => i / 30))
  const channel = (node, path, values) => {
    const s = doc.createAnimationSampler().setInput(times).setOutput(values).setInterpolation('LINEAR')
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setSampler(s).setTargetNode(node).setTargetPath(path))
  }
  for (const n of BONES) {
    // keep neighbouring quaternions on the same side, so interpolation takes the short way
    let prev = null
    const v = new Float32Array(frames.length * 4)
    frames.forEach((f, i) => {
      const q = f.q[n].clone().normalize()
      if (prev && q.dot(prev) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      prev = q
      q.toArray(v, i * 4)
    })
    channel(nodes.get(n), 'rotation', acc('VEC4', v))
  }
  const hips = new Float32Array(frames.length * 3)
  frames.forEach((f, i) => f.hips.toArray(hips, i * 3))
  channel(nodes.get('Hips'), 'translation', acc('VEC3', hips))
}
await doc.transform(resample({ tolerance: 5e-4 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
await io.write(out, doc)
const seconds = [...clips.values()].reduce((s, f) => s + (f.length - 1) / 30, 0)
console.log(JSON.stringify({ out, clips: clips.size, seconds: +seconds.toFixed(0), kB: Math.round(statSync(out).size / 1024) }))
