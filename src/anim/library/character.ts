// Runtime for one animated character on the shared skeleton: sizing, reference pose, the library's clips bound to
// it (CC0 clip files + hand-keyed clips compiled for this body), foot speeds, prop sockets, event markers, and an
// animator with a base layer (state graph) and an additive gesture layer. Plain class: no React, no per-frame
// allocation in update().
import * as THREE from 'three'
import { townBus } from '../../events/bus'
import { footSpeedFromSamples } from '../avatar/locomotion'
import { compilePoseClip, type ClipMarker, type PoseClipDef, type PropAttach } from './compile'
import { markersBetween } from './graph'
import { captureBody, cupInHand, fitClip, gestureOnSeat, MIXAMO_CLIPS, type Body, type MixamoSource } from './mixamo'
import { makeProp } from './props'
import { findBone, referencePose, SOCKETS, type ReferencePose } from './skeleton'

export interface CharacterOptions {
  height?: number; handKeyed: PoseClipDef[]; library: THREE.AnimationClip[]; name: string
  /** another Character of the same body: reuse its compiled clips, sizes and foot speeds (crowds) */
  share?: Character
  /** the Mixamo clip file: its clips replace the stand-ins of the same name */
  mixamo?: MixamoSource
  /** women walk with the women's walk */
  female?: boolean
}

/** The visitor's walks and how much longer each makes the step: the ordinary walk (2.4 m/s) and the brisk one. */
export const STRIDES: Record<string, number> = { 'walk.town': 1.22, 'walk.brisk': 1.4 }

/** Planted-foot speed (m/s) of an in-place clip on this body. */
function footSpeed(mixer: THREE.AnimationMixer, clip: THREE.AnimationClip, root: THREE.Object3D, foot: THREE.Object3D, unit: number) {
  const a = mixer.clipAction(clip)
  a.reset().setEffectiveWeight(1).play()
  const t: number[] = [], y: number[] = [], z: number[] = []
  const p = new THREE.Vector3(), inv = new THREE.Matrix4()
  for (let i = 0; i <= 60; i++) {
    mixer.setTime((clip.duration * i) / 60)
    root.updateMatrixWorld(true)
    inv.copy(root.matrixWorld).invert()
    foot.getWorldPosition(p).applyMatrix4(inv)
    t.push((clip.duration * i) / 60); y.push(p.y); z.push(p.z)
  }
  a.stop()
  return { speed: footSpeedFromSamples(t, y, z, 0.03 / unit) * unit, t, y }
}

/** Foot-plant times (local minima of foot height) -> 'foot.plant' markers for walk / run clips. */
function footMarkers(t: number[], y: number[]): ClipMarker[] {
  const minY = Math.min(...y), out: ClipMarker[] = []
  for (let i = 1; i < y.length - 1; i++) if (y[i] <= y[i - 1] && y[i] < y[i + 1] && y[i] - minY < 0.05 * (Math.max(...y) - minY + 1e-6)) out.push({ t: t[i], event: 'foot.plant' })
  return out
}

export class Character {
  readonly model: THREE.Object3D
  readonly mixer: THREE.AnimationMixer
  readonly clips = new Map<string, THREE.AnimationClip>()
  /** hand-keyed clips not compiled yet: compiled on first play (shared by every character of this body) */
  private pending = new Map<string, () => THREE.AnimationClip>()
  /** fits seated clips and gestures to a seat height, on first use */
  private seats: ((id: string, cm: number) => THREE.AnimationClip | undefined) | null = null
  /** ms spent compiling hand-keyed clips so far */
  compileMs = 0
  readonly ref: ReferencePose
  readonly unit: number
  readonly footSpeeds: Record<string, number> = {}
  readonly name: string
  private sockets = new Map<string, THREE.Object3D>()
  private props = new Map<string, THREE.Object3D>()
  private base: THREE.AnimationAction | null = null
  private used = new Set<THREE.AnimationAction>()
  private overlay: THREE.AnimationAction | null = null
  private prevTime = 0
  private fired: ClipMarker[] = []
  private passes = 0
  /** the action whose time the gallery shows and scrubs */
  focus: THREE.AnimationAction | null = null
  mixerMs = 0
  private updates = 0
  /** updates right after a play bind new tracks (one-off cost): left out of the average */
  private warm = 0

  constructor(model: THREE.Object3D, opts: CharacterOptions) {
    this.model = model
    this.name = opts.name
    model.scale.setScalar(1) // may run twice in development (React StrictMode): always measure unscaled
    this.mixer = new THREE.AnimationMixer(model)
    if (opts.share) {
      const o = opts.share
      this.ref = o.ref; this.unit = o.unit
      ;(this as { clips: Map<string, THREE.AnimationClip> }).clips = o.clips
      this.pending = o.pending
      this.seats = o.seats
      Object.assign(this.footSpeeds, o.footSpeeds)
      model.scale.setScalar(this.unit)
      model.updateMatrixWorld(true)
      model.traverse((m) => { const sm = m as THREE.SkinnedMesh; if (sm.isSkinnedMesh) sm.frustumCulled = false })
      for (const [id, sk] of Object.entries(SOCKETS)) this.makeSocket(id, sk.bone, sk.along, sk.palm, sk.side)
      return
    }
    for (const c of opts.library) this.clips.set(c.name, c)
    const idle = this.clips.get('idle') ?? opts.library[0]
    const a = this.mixer.clipAction(idle).reset().play()
    this.mixer.setTime(0)
    model.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.skeleton.update(); m.frustumCulled = false; m.castShadow = true } })
    const box = new THREE.Box3().setFromObject(model, true)
    this.unit = (opts.height ?? 1.62) / Math.max(1e-3, box.max.y - box.min.y)
    this.ref = referencePose(model)
    a.stop()
    const mixamo = opts.mixamo
    if (mixamo) this.useMixamo(model, mixamo, !!opts.female)
    else this.standIns()
    // each hand-keyed clip is authored against its base clip's pose: capture one reference per base
    const refs = new Map<string, ReferencePose>([['idle', this.ref]])
    const refFor = (base: string) => {
      let r = refs.get(base)
      if (r) return r
      const c = this.clip(base)
      if (!c) return this.ref
      const act = this.mixer.clipAction(c).reset().play()
      this.mixer.setTime(Math.min(0.5, c.duration * 0.5))
      r = referencePose(model)
      act.stop()
      refs.set(base, r)
      return r
    }
    // compile lazily: references are captured now (cheap), each clip is built the first time it plays
    for (const raw of opts.handKeyed) {
      if (mixamo?.clips.has(raw.id)) continue // replaced by the Mixamo clip of the same name
      // the seated fire gestures were authored on the CC0 sitting pose: keep that (see seats below)
      const def = mixamo && raw.base === 'sit.idle' && raw.id.startsWith('fire.') ? { ...raw, base: 'cc0.sit.idle' } : raw
      const ref = refFor(def.base)
      this.pending.set(def.id, () => compilePoseClip(def, ref, this.unit, (n) => findBone(model, n)?.name ?? n))
    }
    const foot = findBone(model, 'LeftFoot') ?? model
    const toe = findBone(model, 'LeftToeBase') ?? foot
    for (const id of ['walk', 'run', 'walk.b', 'run.b', 'run.sprint', 'walk.town', 'walk.brisk']) {
      const c = this.clip(id)
      if (!c) continue
      // the lengthened walks roll on to the toes: their ground speed is read from the toe
      const f = footSpeed(this.mixer, c, model, STRIDES[id] ? toe : foot, this.unit)
      this.footSpeeds[id] = f.speed
      c.userData = { ...(c.userData ?? {}), markers: footMarkers(f.t, f.y), footSpeed: f.speed }
    }
    // stand up = the sit-down clip played backwards
    const sd = this.clips.get('sit.down')
    if (sd && !mixamo) { const su = sd.clone(); su.name = 'stand.up'; su.userData = { reverse: true }; this.clips.set('stand.up', su) }
    model.scale.setScalar(this.unit)
    model.updateMatrixWorld(true)
    for (const [id, s] of Object.entries(SOCKETS)) this.makeSocket(id, s.bone, s.along, s.palm, s.side)
  }

  /** Without the Mixamo file: the visitor's walks, turns and idle variants reuse the plain walk and idle. */
  private standIns() {
    const alias = { 'walk.town': 'walk', 'walk.brisk': 'walk', 'turn.left': 'idle', 'turn.right': 'idle', 'idle.happy': 'idle', 'idle.shift': 'idle' }
    for (const [to, from] of Object.entries(alias)) {
      const c = this.clip(from)
      if (!c || this.clips.has(to)) continue
      const k = c.clone(); k.name = to; this.clips.set(to, k)
    }
  }

  /** Register the Mixamo clips (fitted to this body on first use) over the stand-ins. Model unscaled, at the origin. */
  private useMixamo(model: THREE.Object3D, src: MixamoSource, female: boolean) {
    model.scale.setScalar(1)
    const body: Body = captureBody(model)
    const keep = (from: string, to: string) => { const c = this.clips.get(from); if (c) { const k = c.clone(); k.name = to; this.clips.set(to, k) } }
    keep('sit.idle', 'cc0.sit.idle')
    keep('run', 'run.sprint') // the jog covers a real jogging pace; the town's fast run keeps the CC0 sprint
    const unit = this.unit
    const fit = (id: string, source: string, hips?: number, stride?: number) => {
      const c = fitClip(source, MIXAMO_CLIPS[source], src, body, { unit, hips, stride })
      if (c) c.name = id
      return c
    }
    for (const id of [...src.clips.keys(), 'walk']) {
      const source = id === 'walk' ? (female ? 'walk.female' : 'walk.male') : id
      if (!MIXAMO_CLIPS[source]) continue
      this.clips.delete(id)
      this.pending.set(id, () => fit(id, source)!)
    }
    // the visitor's two walks: the same steps, lengthened, so the legs keep up with the town's walking speeds
    for (const [id, stride] of Object.entries(STRIDES)) {
      const source = female ? 'walk.female' : 'walk.male'
      if (src.clips.has(source)) this.pending.set(id, () => fit(id, source, undefined, stride)!)
    }
    this.seats = (id, cm) => {
      const name = `${id}@${cm}`
      if (MIXAMO_CLIPS[id]?.ground === 'seat') return fit(name, id, cm / 100)
      const add = this.clip(id), lower = this.clip(`sit.idle@${cm}`), base = this.clips.get('cc0.sit.idle')
      return add && lower && base ? gestureOnSeat(name, lower, base, add, body) : undefined
    }
  }

  private makeSocket(id: string, boneName: string, along: number, palm: number, side: number) {
    const bone = findBone(this.model, boneName)
    const rb = this.ref.bones.get(boneName)
    if (!bone || !rb) return
    // palm direction in the reference pose: hands hang with the palm towards the thigh
    const palmDir = new THREE.Vector3(boneName.startsWith('Right') ? 1 : boneName.startsWith('Left') ? -1 : 0, 0, boneName.includes('Hand') ? 0 : 1)
    const offModel = rb.dir.clone().multiplyScalar(along).addScaledVector(palmDir, palm).add(new THREE.Vector3(side, 0, 0))
    const ws = new THREE.Vector3(); bone.getWorldScale(ws)
    const local = offModel.applyQuaternion(rb.worldQ.clone().invert()).divideScalar(ws.x || 1)
    const s = new THREE.Object3D()
    s.name = `socket_${id}`
    s.position.copy(local)
    // orient the socket like the character frame at the reference pose, so prop offsets read the same on every rig
    s.quaternion.copy(rb.worldQ).invert()
    s.scale.setScalar(1 / (ws.x || 1))
    bone.add(s)
    this.sockets.set(id, s)
  }

  socket(id: string) { return this.sockets.get(id) }

  /** Attach the props a clip uses (and remove others). */
  setProps(list: PropAttach[]) {
    for (const [, p] of this.props) p.removeFromParent()
    this.props.clear()
    list.forEach((pa, i) => {
      const s = this.sockets.get(pa.socket)
      if (!s) return
      const o = makeProp(pa.prop)
      if (pa.offset) o.position.fromArray(pa.offset)
      if (pa.rot) o.rotation.set(...(pa.rot.map((d) => (d * Math.PI) / 180) as [number, number, number]))
      o.userData = { from: pa.from ?? 0, to: pa.to ?? Infinity }
      s.add(o)
      this.props.set(`${pa.prop}#${i}`, o)
    })
  }

  /** A clip by id, compiling a hand-keyed one on first use. */
  clip(id: string): THREE.AnimationClip | undefined {
    let c = this.clips.get(id)
    if (c) return c
    const at = /^(.+)@(\d+)$/.exec(id)
    const make = at && this.seats ? () => this.seats!(at[1], Number(at[2])) : this.pending.get(id)
    if (!make) return undefined
    const t0 = performance.now()
    c = make()
    if (!c) return undefined
    this.compileMs += performance.now() - t0
    this.clips.set(id, c)
    this.pending.delete(id)
    return c
  }

  /** Play a library clip: a base clip directly, or a hand-keyed overlay on its base. */
  play(id: string, o: { loop?: boolean; fade?: number; speed?: number; inStep?: boolean } = {}) {
    const clip = this.clip(id)
    if (!clip) return false
    const fade = o.fade ?? 0.3
    const ud = (clip.userData ?? {}) as { base?: string; loop?: boolean; props?: PropAttach[]; reverse?: boolean }
    const isOverlay = clip.blendMode === THREE.AdditiveAnimationBlendMode
    const baseId = isOverlay ? ud.base ?? 'idle' : id
    const baseClip = this.clip(baseId)!
    const next = this.mixer.clipAction(baseClip)
    if (this.base !== next) {
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1)
      // from one walk to another: start at the same point of the step, so the legs do not jump
      if (o.inStep && this.base) next.time = (this.base.time / this.base.getClip().duration) * baseClip.duration
      if (this.base) next.crossFadeFrom(this.base, fade, false)
      next.play()
      this.base = next
    }
    const bud = (baseClip.userData ?? {}) as { loop?: boolean; mixamo?: boolean }
    const loopBase = bud.mixamo ? bud.loop !== false : !(baseId === 'sit.down' || baseId === 'pick.up' || ud.reverse)
    next.setLoop(loopBase || o.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity)
    next.clampWhenFinished = true
    if (ud.reverse && next === this.base) { next.time = baseClip.duration; next.timeScale = -1 }
    if (this.overlay) { this.overlay.fadeOut(fade); this.overlay = null }
    if (isOverlay) {
      const ov = this.mixer.clipAction(clip)
      ov.blendMode = THREE.AdditiveAnimationBlendMode
      ov.reset().setLoop(o.loop ?? ud.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity)
      ov.clampWhenFinished = true
      ov.fadeIn(fade).play()
      this.overlay = ov
    }
    this.used.add(next); if (this.overlay) this.used.add(this.overlay)
    this.focus = this.overlay ?? this.base
    if (o.speed) this.focus.timeScale = (ud.reverse ? -1 : 1) * o.speed
    this.setProps(ud.props ?? [])
    this.prevTime = this.focus.time
    this.passes = 0
    this.warm = 8
    return true
  }

  /** Jump to a time on the focused clip (gallery scrubber). */
  scrub(t: number) {
    if (!this.focus) return
    // settle cross-fades at once (the clock is stopped while scrubbing)
    for (const a of this.used) {
      if (a === this.base || a === this.overlay) { a.stopFading(); a.enabled = true; a.setEffectiveWeight(1); a.play() }
      else a.stop()
    }
    this.focus.time = t
    if (this.base && this.focus !== this.base) this.base.time = t % this.base.getClip().duration
    this.mixer.update(0)
    this.prevTime = t
  }

  /** A cup in the left hand stays upright in the palm and tips at the sip (the hand's own turning would bury it). */
  private holdCup(clip: THREE.AnimationClip, time: number) {
    const cup = this.props.get('cup#0'), sip = (clip.userData as { sip?: number[] }).sip
    if (!cup?.parent || !sip) return
    const wrist = findBone(this.model, 'LeftHand'), knuckle = findBone(this.model, 'LeftHandIndex1')
    if (!wrist || !knuckle) return
    this.model.updateWorldMatrix(true, true)
    const f = Math.min(sip.length - 1, Math.max(0, time * 30)), i = Math.floor(f)
    const w = sip[i] + ((sip[i + 1] ?? sip[i]) - sip[i]) * (f - i)
    const inverse = this.model.matrixWorld.clone().invert()
    const a = wrist.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse), b = knuckle.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse)
    const held = cupInHand(a, b, w, this.unit, { at: new THREE.Vector3(), turn: new THREE.Quaternion() })
    // the model's space -> the socket's (the cup keeps its own size in metres: the socket undoes the bone's scale)
    const world = new THREE.Matrix4().compose(held.at.applyMatrix4(this.model.matrixWorld), this.model.getWorldQuaternion(new THREE.Quaternion()).multiply(held.turn), new THREE.Vector3(1, 1, 1))
    cup.parent.matrixWorld.clone().invert().multiply(world).decompose(cup.position, cup.quaternion, cup.scale)
  }

  update(dt: number) {
    const t0 = performance.now()
    this.mixer.update(dt)
    // retire actions whose fade-out has finished, so they stop costing mixer time
    if ((this.updates & 15) === 0) for (const a of this.used) {
      if (a !== this.base && a !== this.overlay && a.getEffectiveWeight() <= 0.001) { a.stop(); this.used.delete(a) }
    }
    const f = this.focus
    if (f) {
      const clip = f.getClip()
      const markers = ((clip.userData ?? {}) as { markers?: ClipMarker[] }).markers
      const now = f.time
      if (markers?.length && dt > 0) {
        if (now < this.prevTime && f.timeScale > 0) this.passes++
        for (const m of markersBetween(markers, this.prevTime, now, clip.duration, this.fired)) {
          const p = this.model.position
          townBus.emit(m.event, { pos: { x: p.x, y: p.y, z: p.z }, origin: 'local', eventId: `${this.name}:${clip.name}:${this.passes}:${m.t}`, data: m.data })
        }
      }
      this.prevTime = now
      for (const [, p] of this.props) { const u = p.userData as { from: number; to: number }; p.visible = now >= u.from && now <= u.to }
      this.holdCup(clip, now)
    }
    // the first updates bind tracks and allocate mixers: leave them out of the cost average
    const ms = performance.now() - t0
    ++this.updates
    if (this.warm > 0) this.warm--
    else if (this.mixerMs === 0) this.mixerMs = ms
    else this.mixerMs += (ms - this.mixerMs) * 0.05
  }
}
