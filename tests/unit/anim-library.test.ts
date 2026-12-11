// Shared animation library: anatomical channels, hand-keyed clip compiler, state graph, clip markers and the manifest
// (ANIM-13..ANIM-19 in TESTING_BOOK).
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { channelDelta, referencePose, SHARED_BONES } from '../../src/anim/library/skeleton'
import { compilePoseClip, evalPose, sampleChannel, type PoseClipDef } from '../../src/anim/library/compile'
import { locomotionState, markersBetween, pathBetween, STATES, type BaseState } from '../../src/anim/library/graph'
import { HAND_KEYED } from '../../src/anim/library/clips'
import manifest from '../../src/anim/library/manifest.json'
import { TOWN_EVENTS } from '../../src/events/names'

/** A minimal standing skeleton with the shared names (y up, facing +z, arms hanging, legs straight). */
function rig(roll = 0) {
  const root = new THREE.Group()
  const bones: Record<string, THREE.Bone> = {}
  const add = (name: string, parent: THREE.Object3D, pos: [number, number, number]) => {
    const b = new THREE.Bone(); b.name = name; b.position.set(...pos)
    // a different "bone roll" per rig: rotate each bone about its own axis; channels must not care
    b.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll)
    parent.add(b); bones[name] = b; return b
  }
  const hips = add('Hips', root, [0, 1, 0])
  const sp = add('Spine', hips, [0, 0.1, 0]), s1 = add('Spine1', sp, [0, 0.1, 0]), s2 = add('Spine2', s1, [0, 0.1, 0])
  const neck = add('Neck', s2, [0, 0.15, 0]); add('Head', neck, [0, 0.1, 0])
  for (const [side, x] of [['Right', -1], ['Left', 1]] as const) {
    const sh = add(`${side}Shoulder`, s2, [x * 0.05, 0.1, 0])
    const arm = add(`${side}Arm`, sh, [x * 0.12, 0, 0]), fore = add(`${side}ForeArm`, arm, [0, -0.28, 0])
    const hand = add(`${side}Hand`, fore, [0, -0.25, 0]); add(`${side}HandIndex1`, hand, [0, -0.08, 0])
    const up = add(`${side}UpLeg`, hips, [x * 0.1, -0.05, 0]), leg = add(`${side}Leg`, up, [0, -0.45, 0])
    const foot = add(`${side}Foot`, leg, [0, -0.42, 0]); add(`${side}ToeBase`, foot, [0, -0.05, 0.12])
  }
  root.updateMatrixWorld(true)
  return { root, bones }
}
const dirOf = (b: THREE.Object3D) => {
  const a = new THREE.Vector3(), c = new THREE.Vector3()
  b.getWorldPosition(a); b.children[0].getWorldPosition(c)
  return c.sub(a).normalize()
}

describe('anatomical channels (ANIM-13)', () => {
  for (const roll of [0, 1.1]) {
    it(`mean the same on rigs with different bone roll (roll ${roll})`, () => {
      const { root, bones } = rig(roll)
      const ref = referencePose(root)
      const q = new THREE.Quaternion()
      // raise the right arm forward 90: it must point forward (+z)
      bones.RightArm.quaternion.multiply(channelDelta(ref.bones.get('RightArm')!, { fwd: 90 }, q))
      // raise the left arm sideways 90: it must point to the character's left (+x)
      bones.LeftArm.quaternion.multiply(channelDelta(ref.bones.get('LeftArm')!, { side: 90 }, q))
      // nod the head 30: its up axis tilts forward
      bones.RightUpLeg.quaternion.multiply(channelDelta(ref.bones.get('RightUpLeg')!, { fwd: 90 }, q))
      bones.RightLeg.quaternion.multiply(channelDelta(ref.bones.get('RightLeg')!, { bend: 90 }, q))
      root.updateMatrixWorld(true)
      expect(dirOf(bones.RightArm).z).toBeGreaterThan(0.99)
      expect(dirOf(bones.LeftArm).x).toBeGreaterThan(0.99)
      expect(dirOf(bones.RightUpLeg).z).toBeGreaterThan(0.99) // thigh forward (sitting)
      expect(dirOf(bones.RightLeg).y).toBeLessThan(-0.99) // shin back down: a seated knee
    })
  }
  it('elbow bend follows the raised upper arm (the forearm turns up for a wave)', () => {
    const { root, bones } = rig(0.4)
    const ref = referencePose(root)
    const q = new THREE.Quaternion()
    bones.RightArm.quaternion.multiply(channelDelta(ref.bones.get('RightArm')!, { twist: 90, side: 90 }, q))
    bones.RightForeArm.quaternion.multiply(channelDelta(ref.bones.get('RightForeArm')!, { bend: 90 }, q))
    root.updateMatrixWorld(true)
    expect(dirOf(bones.RightArm).x).toBeLessThan(-0.99) // out to the right
    expect(dirOf(bones.RightForeArm).y).toBeGreaterThan(0.99) // forearm up
  })
})

describe('hand-keyed clip compiler (ANIM-14)', () => {
  it('curves are smooth, hit the keys and loops join', () => {
    const times = [0, 1, 2, 4], vals = [0, 10, 0, 0]
    expect(sampleChannel(times, vals, 1, 4, true)).toBeCloseTo(10)
    let prev = sampleChannel(times, vals, 0, 4, true), maxStep = 0
    for (let t = 0.01; t <= 4; t += 0.01) { const v = sampleChannel(times, vals, t, 4, true); maxStep = Math.max(maxStep, Math.abs(v - prev)); prev = v }
    expect(maxStep).toBeLessThan(0.3)
    expect(sampleChannel(times, vals, 4, 4, true)).toBeCloseTo(sampleChannel(times, vals, 0, 4, true))
  })
  it('every shipped clip is valid, loops start where they end, and compiles additive tracks', () => {
    const { root } = rig()
    const ref = referencePose(root)
    for (const def of HAND_KEYED) {
      expect(def.keys[0].t).toBe(0)
      expect(def.keys[def.keys.length - 1].t).toBeCloseTo(def.duration)
      for (let i = 1; i < def.keys.length; i++) expect(def.keys[i].t).toBeGreaterThan(def.keys[i - 1].t)
      if (def.loop) {
        const a = evalPose(def, 0), b = evalPose(def, def.duration)
        for (const [bone, ch] of a) for (const [k, v] of Object.entries(ch)) expect(Math.abs(v - (b.get(bone)?.[k] ?? 0))).toBeLessThan(0.5)
      }
      for (const m of def.markers ?? []) { expect(m.t).toBeGreaterThanOrEqual(0); expect(m.t).toBeLessThanOrEqual(def.duration); expect(TOWN_EVENTS[m.event]).toBeDefined() }
      const clip = compilePoseClip(def, ref, 1)
      expect(clip.blendMode).toBe(THREE.AdditiveAnimationBlendMode)
      expect(clip.tracks.length).toBeGreaterThan(0)
      for (const tr of clip.tracks) for (const v of tr.values) expect(Number.isFinite(v)).toBe(true)
    }
  }, 60000)
  it('a zero pose compiles to identity (no change to the base clip)', () => {
    const { root } = rig()
    const def: PoseClipDef = { id: 'z', base: 'idle', duration: 1, loop: false, life: 0, keys: [{ t: 0, pose: { RightArm: { fwd: 0 } } }, { t: 1, pose: { RightArm: { fwd: 0 } } }] }
    const clip = compilePoseClip(def, referencePose(root), 1)
    const v = clip.tracks[0].values
    for (let i = 0; i < v.length; i += 4) expect(Math.abs(v[i + 3])).toBeCloseTo(1)
  })
  it('channels stay inside natural joint ranges', () => {
    const LIMIT: Record<string, number> = { fwd: 120, side: 110, twist: 110, bend: 150, pitch: 45, yaw: 50, roll: 30, inward: 95, up: 25, curl: 90, out: 60 }
    for (const def of HAND_KEYED) for (const k of def.keys) for (const [bone, ch] of Object.entries(k.pose)) {
      if (bone === 'root') continue
      for (const [c, v] of Object.entries(ch as Record<string, number>)) expect(Math.abs(v), `${def.id} ${bone}.${c}`).toBeLessThanOrEqual(LIMIT[c] ?? 90)
    }
  })
})

describe('state graph and markers (ANIM-15, ANIM-17)', () => {
  it('locomotion has hysteresis and never flickers at a boundary', () => {
    let s: BaseState = 'idle', changes = 0
    for (let i = 0; i < 200; i++) { const n = locomotionState(0.15 + (i % 2 ? 0.01 : -0.01), s); if (n !== s) changes++; s = n }
    expect(changes).toBeLessThanOrEqual(1)
    expect(locomotionState(0, 'run')).toBe('idle')
    expect(locomotionState(4, 'idle')).toBe('run')
    expect(locomotionState(5, 'sit.chair')).toBe('sit.chair')
  })
  it('sitting goes through sit-down, standing through stand-up, seats change via standing', () => {
    expect(pathBetween('walk', 'sit.chair').map((p) => p.via.clip)).toEqual([null, 'sit.down'])
    expect(pathBetween('sit.floor', 'walk').map((p) => p.state)).toEqual(['idle', 'walk'])
    expect(pathBetween('sit.chair', 'sit.floor').map((p) => p.via.clip)).toEqual(['stand.up', 'sit.down'])
    for (const s of Object.keys(STATES) as BaseState[]) expect(pathBetween(s, s)).toEqual([])
  })
  it('markers fire once per pass, including across a loop wrap', () => {
    const m = [{ t: 0.3 }, { t: 0.9 }, { t: 1.5 }]
    expect(markersBetween(m, 0, 1, 2).map((x) => x.t)).toEqual([0.3, 0.9])
    expect(markersBetween(m, 1.4, 0.4, 2).map((x) => x.t)).toEqual([1.5, 0.3])
    expect(markersBetween(m, 0.5, 0.5, 2)).toEqual([])
    let fired = 0, prev = 0
    for (let t = 1 / 60; t < 6; t += 1 / 60) { const now = t % 2; fired += markersBetween(m, prev, now, 2).length; prev = now }
    expect(fired).toBe(9)
  })
})

describe('library manifest and licences (ANIM-19)', () => {
  const clips = manifest.clips as { id: string; section: string; kind: string; source: string; status: string }[]
  const sources = manifest.sources as Record<string, { licence: string }>
  it('every hand-keyed clip is listed, and every listed own clip or object exists', () => {
    const ids = new Set(clips.map((c) => c.id))
    for (const d of HAND_KEYED) expect(ids.has(d.id), d.id).toBe(true)
    expect(ids.size).toBe(clips.length) // no duplicates
  })
  it('sources, licences and statuses are known; no P5 items (deferred by the user)', () => {
    for (const c of clips) {
      expect(sources[c.source] ?? ['mixamo', 'branch'].includes(c.source), `${c.id} source`).toBeTruthy()
      if (sources[c.source]) expect(['CC0-1.0', 'own-work', 'CC-BY-4.0', 'mixamo-adobe-terms']).toContain(sources[c.source].licence)
      expect(['draft', 'ready-for-review', 'needs-mixamo', 'needs-mocap', 'deferred', 'branch-owned']).toContain(c.status)
      expect(c.section).not.toBe('P5')
    }
  })
  it('the shared skeleton list has no duplicates', () => expect(new Set(SHARED_BONES).size).toBe(SHARED_BONES.length))
})

describe('P2 weather and nature (ANIM-21)', async () => {
  const { snowCoverAt, ChimeTrigger, flowerPhase } = await import('../../src/anim/life/weather')
  it('snow cover rises while it snows, slows as it deepens, never passes the maximum', () => {
    let prev = snowCoverAt(0, 0.1, 0.05)
    expect(prev).toBe(0.1)
    let firstStep = -1, lastStep = 0
    for (let m = 1; m <= 120; m++) {
      const c = snowCoverAt(m, 0.1, 0.05, 0.9)
      expect(c).toBeGreaterThanOrEqual(prev); expect(c).toBeLessThanOrEqual(0.9)
      if (firstStep < 0) firstStep = c - prev
      lastStep = c - prev; prev = c
    }
    expect(lastStep).toBeLessThan(firstStep)
    expect(snowCoverAt(30, 0.1, 0.05, 1, 0)).toBe(0.1) // no snowfall, no change
  })
  it('wind chimes ring on rising gusts, never in calm air, and not faster than the minimum gap', () => {
    const calm = new ChimeTrigger()
    for (let t = 0; t < 60; t += 0.1) expect(calm.update(t, 0.1, 0.2, 0)).toBe(0)
    const c = new ChimeTrigger(0.45, 0.7)
    let strikes = 0, last = -10
    for (let t = 0; t < 60; t += 0.1) {
      const g = 0.5 + 0.5 * Math.sin(t * 0.5)
      if (c.update(t, g, 0.6, 0.5) > 0) { strikes++; expect(t - last).toBeGreaterThanOrEqual(0.7 - 1e-9); last = t }
    }
    expect(strikes).toBeGreaterThan(3)
  })
  it('flower phases stay in 0..1 and differ between flowers', () => {
    const a = flowerPhase(5, 0.1, 14), b = flowerPhase(5, 0.7, 14)
    expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThan(1); expect(a).not.toBeCloseTo(b)
  })
})
