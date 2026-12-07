// Binders: attach animation to things a venue already draws, without changing the venue's files. Each returns a cleanup
// that puts everything back exactly (materials restored, groups reset). Materials are cloned per mesh, so a venue's
// shared material is never touched and each toggle is independent. No lights are added or changed.
import * as THREE from 'three'
import { townBus, type TownEvent } from '../../events/bus'
import fortunes from '../../world/config/mithuFortunes.json'
import hof from '../../world/config/houseOfFortune.json'
import type { FlickerDef, SwayDef } from '../ambient'
import { IdleScheduler } from '../idle'
import type { IdleState } from '../idle'
import { MITHU_CONFIG } from '../mithu/MithuAnimator'
import { FORTUNE_DURATION, fortuneEventsBetween, fortunePose, toPerchFrame, type FortuneState, type FortuneStation } from '../mithu/fortune'
import { idlePose, restChannels, type MithuChannels } from '../mithu/pose'
import type { AnimTask } from '../scheduler'
import { patchAmbient } from '../shaders'
import { townScheduler } from '../town'
import { bellSettled, bellSwing } from './bell'
import { catApplier, makeCat, type CatParts } from './cat'
import { lanternPivots, selectMeshes, type Select } from './select'

export type Cleanup = () => void
export interface BindResult { found: number; cleanup: Cleanup; note?: string }

// ---- material patches (flicker, twinkle, sway) ------------------------------------------------------------------
export interface PatchItem {
  select: Select
  sway?: Omit<SwayDef, 'kind'>; flicker?: Omit<FlickerDef, 'kind'>; twinkle?: { depth: number; rate: number }
  pivot?: 'top'; groupBy?: 'parent' | 'instance'; minY?: number; phase?: 'origin' | 'pivot' | 'vertex' | 'cluster'
  /** a fixed sway pivot in every mesh's own (instance) space, e.g. the hook under a lamp post's cap */
  pivotAt?: [number, number, number]
  /** with sway: flicker only the meshes whose material name matches this (regex: the glass or flame of a lantern) */
  flickerMaterial?: string
  /** with flicker: the flame meshes also breathe and lean (fraction of their height, e.g. 0.12) */
  wobble?: number
  /** with flicker: dim the whole surface with the flame (see AmbientPatch.flickerWhole) */
  whole?: boolean
  /** with wobble: only meshes whose material name matches this regex wobble (the flame, not its glass) */
  wobbleMaterial?: string
}

/** One random 0..1 phase per separate lamp in a merged mesh: vertices joined through a 12 cm grid share it. */
export function clusterPhases(g: THREE.BufferGeometry, cell = 0.12): THREE.BufferAttribute {
  return clusters(g, cell).phase
}

/** The clusters of a merged mesh: a phase per lamp, and each lamp's root (bottom centre) and height. */
export function clusters(g: THREE.BufferGeometry, cell = 0.12): { phase: THREE.BufferAttribute; root: THREE.BufferAttribute } {
  const pos = g.getAttribute('position'), n = pos.count, key = (x: number, y: number, z: number) => `${x},${y},${z}`
  const cells = new Map<string, number[]>()
  for (let i = 0; i < n; i++) {
    const k = key(Math.floor(pos.getX(i) / cell), Math.floor(pos.getY(i) / cell), Math.floor(pos.getZ(i) / cell))
    let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(i)
  }
  const out = new Float32Array(n), root = new Float32Array(n * 4), seen = new Set<string>()
  let c = 0
  for (const start of cells.keys()) {
    if (seen.has(start)) continue
    const ph = (c++ * 0.618034) % 1, stack = [start]
    seen.add(start)
    const members: number[] = []
    while (stack.length) {
      const k = stack.pop()!, [x, y, z] = k.split(',').map(Number)
      for (const i of cells.get(k)!) { out[i] = ph; members.push(i) }
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const nk = key(x + dx, y + dy, z + dz)
        if (cells.has(nk) && !seen.has(nk)) { seen.add(nk); stack.push(nk) }
      }
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (const i of members) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
    for (const i of members) root.set([(x0 + x1) / 2, y0, (z0 + z1) / 2, Math.max(1e-3, y1 - y0)], i * 4)
  }
  return { phase: new THREE.BufferAttribute(out, 1), root: new THREE.BufferAttribute(root, 4) }
}

/** A flame mesh's root and height in its own (instance) space: the bottom centre of its geometry's bounds. */
function flameRoot(m: THREE.Mesh, wobble: number) {
  m.geometry.computeBoundingBox()
  const b = m.geometry.boundingBox!
  return { base: [(b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2] as [number, number, number], height: Math.max(1e-3, b.max.y - b.min.y), wobble }
}

export function bindPatch(venue: THREE.Object3D, item: PatchItem): BindResult {
  const meshes = selectMeshes(venue, item.select)
  if (!meshes.length) return { found: 0, cleanup: () => {} }
  const pivots = item.pivot === 'top' ? lanternPivots(meshes, item.groupBy ?? 'parent') : null
  venue.updateMatrixWorld(true)
  const minYWorld = item.minY !== undefined ? new THREE.Vector3(0, item.minY, 0).applyMatrix4(venue.matrixWorld).y : undefined
  const undo: Cleanup[] = []
  for (const m of meshes) {
    const orig = m.material
    const one = (Array.isArray(orig) ? orig[0] : orig) as THREE.MeshStandardMaterial
    if (!one || !('emissive' in one || (item.whole && (one as THREE.Material).type === 'MeshBasicMaterial'))) continue
    const clone = one.clone()
    const name = one.name ?? ''
    const flick = item.flicker && (!item.sway || !item.flickerMaterial || new RegExp(item.flickerMaterial).test(name))
    patchAmbient(clone, {
      sway: item.sway ? { kind: 'sway', ...item.sway } : undefined,
      flicker: flick ? { kind: 'flicker', ...item.flicker! } : undefined,
      twinkle: item.twinkle,
      pivot: item.pivotAt ?? pivots?.get(m), minY: minYWorld,
      phase: item.phase ?? (pivots ? 'pivot' : 'origin'),
      flame: flick && item.wobble && (!item.wobbleMaterial || new RegExp(item.wobbleMaterial).test(name)) ? flameRoot(m, item.wobble) : undefined,
      flickerWhole: item.whole,
    })
    const addedPhase = item.phase === 'cluster' && !m.geometry.getAttribute('aFlkPh')
    if (addedPhase) { const c = clusters(m.geometry); m.geometry.setAttribute('aFlkPh', c.phase); m.geometry.setAttribute('aFlkRoot', c.root) }
    m.material = clone
    undo.push(() => { m.material = orig; clone.dispose(); if (addedPhase) { m.geometry.deleteAttribute('aFlkPh'); m.geometry.deleteAttribute('aFlkRoot') } })
  }
  return { found: meshes.length, cleanup: () => undo.forEach((f) => f()) }
}

// ---- the temple bell -------------------------------------------------------------------------------------------
export function bindBell(venue: THREE.Object3D, objectName: string, event: string): BindResult {
  const bell = venue.getObjectByName(objectName)
  if (!bell) return { found: 0, cleanup: () => {} }
  const rest = bell.rotation.x
  let struck = -1
  const off = townBus.on(event, () => { struck = townScheduler.time })
  const task: AnimTask = {
    id: `bell-${objectName}`, tier: 'distance', priority: 20, pos: bell.getWorldPosition(new THREE.Vector3()),
    update: (_dt, t) => {
      if (struck < 0) return
      const s = t - struck
      bell.rotation.x = rest + bellSwing(s)
      if (bellSettled(s)) { bell.rotation.x = rest; struck = -1 }
    },
  }
  const remove = townScheduler.add(task)
  return { found: 1, cleanup: () => { off(); remove(); bell.rotation.x = rest } }
}

// ---- the cat ---------------------------------------------------------------------------------------------------
export function bindCat(venue: THREE.Object3D): BindResult {
  const get = (n: string) => venue.getObjectByName(n)
  const parts = { body: get('cat-body'), head: get('cat-head'), earL: get('cat-ear-l'), earR: get('cat-ear-r'), tail: get('cat-tail') }
  if (Object.values(parts).some((p) => !p)) return { found: 0, cleanup: () => {}, note: 'the cat is not split into parts in this build' }
  const ps = parts as CatParts
  const saved = Object.values(ps).map((o) => ({ o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }))
  const apply = catApplier(ps)
  const pose = makeCat()
  const remove = townScheduler.add({
    id: 'chitthi-cat', tier: 'distance', priority: 25, pos: ps.body.getWorldPosition(new THREE.Vector3()),
    update: (_dt, t) => apply(pose(t)),
  })
  return { found: 5, cleanup: () => { remove(); for (const x of saved) { x.o.position.copy(x.p); x.o.quaternion.copy(x.q); x.o.scale.copy(x.s) } } }
}

// ---- Mithu -----------------------------------------------------------------------------------------------------
interface MithuParts { root: THREE.Group; body: THREE.Group; head: THREE.Group; beak: THREE.Group; wingL: THREE.Group; wingR: THREE.Group; tail: THREE.Group }

/** Channels onto the split stand-in (fortune branch, Mithu.tsx PIVOTS). Body pitch and roll lean the whole bird about
 *  his feet (the root), which keeps the head attached. */
function mithuApplier(p: MithuParts, lids: THREE.Object3D | null) {
  const rest = new Map<THREE.Object3D, { p: THREE.Vector3; r: THREE.Euler; s: THREE.Vector3 }>()
  for (const o of Object.values(p)) rest.set(o, { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone() })
  const r = (o: THREE.Object3D) => rest.get(o)!
  const apply = (c: MithuChannels) => {
    const R = r(p.root)
    p.root.position.set(R.p.x + c.x, R.p.y + c.y, R.p.z + c.z)
    p.root.rotation.set(R.r.x + c.bodyPitch, R.r.y + c.yaw, R.r.z + c.bodyRoll, 'YXZ')
    p.body.scale.copy(r(p.body).s).multiplyScalar(c.fluff)
    p.head.rotation.set(r(p.head).r.x + c.headPitch, r(p.head).r.y + c.headYaw, r(p.head).r.z + c.headRoll, 'YXZ')
    p.beak.rotation.x = r(p.beak).r.x - c.beak * 0.5
    // the left wing sits on -x: it opens towards -x (negative z rotation), the right one the other way
    p.wingL.rotation.z = r(p.wingL).r.z - c.wingL
    p.wingR.rotation.z = r(p.wingR).r.z + c.wingR
    p.tail.rotation.set(r(p.tail).r.x - c.tailPitch, r(p.tail).r.y + c.tailYaw, r(p.tail).r.z)
    if (lids) lids.visible = c.blink > 0.5
  }
  const reset = () => { for (const [o, v] of rest) { o.position.copy(v.p); o.rotation.copy(v.r); o.scale.copy(v.s) } if (lids) lids.visible = false }
  return { apply, reset }
}

export function bindMithu(venue: THREE.Object3D): BindResult {
  let root: THREE.Object3D | undefined
  venue.traverse((o) => { if (!root && o.name === 'mithu' && o.userData.parts) root = o })
  if (!root || !root.parent) return { found: 0, cleanup: () => {}, note: 'Mithu (split, with userData.parts) not found' }
  const parts = root.userData.parts as MithuParts
  let lids: THREE.Object3D | null = null
  parts.head.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.visible) lids = o })
  const { apply, reset } = mithuApplier(parts, lids)
  // the station anchors (venue's own frame) into his parent frame
  const st = hof.anchors.mithu_station as unknown as Record<string, { x: number; y?: number; z: number }>
  const parent = root.parent
  const perch = { x: parent.position.x, y: parent.position.y, z: parent.position.z }, yaw = parent.rotation.y
  const toward = (a: { x: number; z: number }, b: { x: number; z: number }, d: number) => {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1
    return { x: a.x + (dx / l) * d, z: a.z + (dz / l) * d }
  }
  const slot = st.chest_card_slot, del = st.delivery, vis = st.visitor
  const chestFeet = { ...toward(slot as { x: number; z: number }, perch, 0.09), y: slot.y! }
  const delFeet = { ...toward(del as { x: number; z: number }, slot as { x: number; z: number }, 0.06), y: del.y! - 0.06 }
  const station: FortuneStation = {
    chest: toPerchFrame(chestFeet, perch, yaw),
    delivery: toPerchFrame(delFeet, perch, yaw),
    visitor: toPerchFrame({ x: vis.x, y: 1.45, z: vis.z }, perch, yaw),
  }
  // the fortune slip: a small parchment envelope in his beak, then laid on the table in front of the visitor
  const slip = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.05), new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.9, side: THREE.DoubleSide }))
  slip.name = 'mithu-slip'
  slip.visible = false
  const laid = toPerchFrame({ x: del.x, y: del.y! + 0.002, z: del.z }, perch, yaw)
  const idle = new IdleScheduler(MITHU_CONFIG.idle, 7)
  const ist: IdleState = { action: null, u: 0, variant: 0 }
  const ch = restChannels()
  const fst = { ...restChannels(), slip: 0 } as FortuneState
  let seq: { startAt: number; id: string; prev: number; cardId: string } | null = null
  let lastSlip = -1
  const off = townBus.on('mithu.pick.start', (e: TownEvent) => {
    const t = townScheduler.time
    if (seq && t - seq.startAt < FORTUNE_DURATION) return // already picking
    const list = (fortunes as { fortunes: unknown[] }).fortunes
    const cardId = String((e.data as { cardId?: string } | undefined)?.cardId ?? `fortune-${Math.floor(Math.random() * list.length)}`)
    const startAt = e.startAt ?? t
    seq = { startAt, id: e.eventId ?? `mithu-${Math.round(startAt * 1000)}`, prev: Math.max(-1, t - startAt - 1e-3), cardId }
    idle.hold(t, startAt + FORTUNE_DURATION)
  })
  const fired: { t: number; name: string }[] = []
  const pos = root.getWorldPosition(new THREE.Vector3())
  const remove = townScheduler.add({
    id: 'mithu', tier: 'distance', priority: 20, pos,
    update: (_dt, t) => {
      const blink = idle.blink(t)
      if (seq) {
        const k = t - seq.startAt
        for (const e of fortuneEventsBetween(seq.prev, k, fired)) {
          townBus.emit(e.name, { pos: { x: pos.x, y: pos.y, z: pos.z }, eventId: `${seq.id}/${e.name}/${e.t}`, origin: 'local', data: e.name === 'fortune.pick' || e.name === 'card.place' ? { cardId: seq.cardId } : undefined })
        }
        seq.prev = k
        if (k < FORTUNE_DURATION) {
          fortunePose(Math.max(0, k), station, blink, fst)
          apply(fst)
          if (fst.slip !== lastSlip) {
            lastSlip = fst.slip
            if (fst.slip === 1) { parts.beak.add(slip); slip.position.set(0, -0.012, 0.03); slip.rotation.set(-0.3, 0, 0); slip.visible = true }
            else if (fst.slip === 2) { parent.add(slip); slip.position.set(laid.x, laid.y, laid.z); slip.rotation.set(-Math.PI / 2, 0, 0.4); slip.visible = true }
            else slip.visible = false
          }
          return
        }
        seq = null
      }
      apply(idlePose(idle.update(t, ist), blink, t, ch))
    },
  })
  return { found: 1, cleanup: () => { off(); remove(); reset(); slip.removeFromParent(); slip.geometry.dispose(); (slip.material as THREE.Material).dispose() } }
}
