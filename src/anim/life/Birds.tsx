// Birds on a roof ridge: one InstancedMesh. Wing beats run in the vertex shader (per-instance flap amount); the flight
// path is updated by a distance-tier task only while the flock is in the air. Perched birds cost nothing per frame.
// A lift comes from the flock's own dusk schedule or from 'birds.lift' on the bus (data.key = this flock's key).
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { townBus } from '../../events/bus'
import type { Quality } from '../../app/settings/sanitise'
import { useAnimTask } from '../ambient'
import type { AnimTask } from '../scheduler'
import { animUniforms } from '../town'
import { birdPose, DEFAULT_FLOCK, FlockTimeline, type BirdPose, type FlockConfig, type Perch } from './flock'

/** A small dark bird (chough / sparrow size, ~25 cm span): body + two wings; aWing = 0 body, up to 1 at the wing tips. */
function birdGeometry() {
  const p: number[] = [], w: number[] = []
  const tri = (a: number[], b: number[], c: number[], wa: number, wb: number, wc: number) => { p.push(...a, ...b, ...c); w.push(wa, wb, wc) }
  // body (diamond prism along +z)
  const nose = [0, 0, 0.09], tail = [0, 0.005, -0.1], l = [-0.022, 0, 0], r = [0.022, 0, 0], up = [0, 0.02, 0], dn = [0, -0.018, 0]
  for (const [a, b] of [[l, up], [up, r], [r, dn], [dn, l]]) { tri(nose, a, b, 0, 0, 0); tri(tail, b, a, 0, 0, 0) }
  // wings (both faces)
  for (const s of [-1, 1]) {
    const root0 = [s * 0.018, 0.004, 0.03], root1 = [s * 0.018, 0.004, -0.03], tip = [s * 0.13, 0.0, -0.035], mid = [s * 0.075, 0.003, 0.02]
    tri(root0, mid, root1, 0, 0.55, 0); tri(root1, mid, tip, 0, 0.55, 1)
    tri(root0, root1, mid, 0, 0, 0.55); tri(root1, tip, mid, 0, 1, 0.55)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(w, 1))
  g.computeVertexNormals()
  return g
}

function birdMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.8, side: THREE.DoubleSide })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = animUniforms.uTime
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aWing;\nattribute float aFlap;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  float ph = float(gl_InstanceID) * 1.618;
  float beat = sin(uTime * 15.0 + ph);
  transformed.y += aWing * aFlap * beat * 0.07 + aWing * (1.0 - aFlap) * 0.012;
  transformed.x *= 1.0 - aWing * aFlap * abs(beat) * 0.18;`)
  }
  m.customProgramCacheKey = () => 'anim-bird'
  return m
}

export function Birds({ perch, quality, flockKey = 'roof', timeOfDay, cfg = DEFAULT_FLOCK, seed = 21 }: {
  perch: Perch; quality: Quality; flockKey?: string; timeOfDay: RefObject<number>; cfg?: FlockConfig; seed?: number
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const n = Math.max(3, Math.round(cfg.count * (quality === 'low' ? 0.55 : 1)))
  const geo = useMemo(birdGeometry, [])
  const mat = useMemo(birdMaterial, [])
  const flap = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(cfg.count), 1).setUsage(THREE.DynamicDrawUsage), [cfg.count])
  useEffect(() => { geo.setAttribute('aFlap', flap) }, [geo, flap])
  const timeline = useMemo(() => new FlockTimeline(cfg, seed), [cfg, seed])
  const center = useMemo(() => ({ x: perch.x, y: perch.y, z: perch.z }), [perch])

  const place = useMemo(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1)
    const a: BirdPose = { x: 0, y: 0, z: 0, flap: 0 }, b: BirdPose = { x: 0, y: 0, z: 0, flap: 0 }
    const yawPerched = Math.atan2(perch.alongZ, -perch.alongX) // face across the ridge
    return (mesh: THREE.InstancedMesh, s: number, dur: number) => {
      for (let i = 0; i < n; i++) {
        birdPose(i, n, s, dur, perch, cfg, seed, a)
        birdPose(i, n, s + 0.08, dur, perch, cfg, seed, b)
        const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y
        const moving = dx * dx + dz * dz > 1e-6
        const yaw = moving ? Math.atan2(dx, dz) : yawPerched + Math.sin(i * 2.3) * 0.8
        const pitch = moving ? -Math.atan2(dy, Math.hypot(dx, dz)) * 0.6 : 0
        m.compose(v.set(a.x, a.y + 0.02, a.z), q.setFromEuler(e.set(pitch, yaw, 0, 'YXZ')), one)
        mesh.setMatrixAt(i, m)
        flap.array[i] = a.flap
      }
      mesh.instanceMatrix.needsUpdate = true
      flap.needsUpdate = true
    }
  }, [perch, cfg, seed, n, flap])

  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.count = n
    place(mesh, -1, 1)
    mesh.computeBoundingSphere()
    if (mesh.boundingSphere) mesh.boundingSphere.radius += cfg.radius * 1.5 + cfg.height[1]
  }, [n, place, cfg])

  const clock = useRef(0)
  useEffect(() => townBus.on('birds.lift', (e) => {
    const k = (e.data as { key?: string } | undefined)?.key
    if (!k || k === flockKey) timeline.lift(clock.current)
  }), [flockKey, timeline])

  const task = useMemo<AnimTask>(() => {
    let wasFlying = false
    return {
      id: `birds-${flockKey}`, tier: 'distance', priority: 20, pos: center,
      update: (_dt, t) => {
        clock.current = t
        if (timeline.shouldLift(t, timeOfDay.current ?? 0)) {
          townBus.emit('birds.lift', { pos: { x: perch.x, y: perch.y, z: perch.z }, origin: 'local', data: { key: flockKey } })
        }
        const mesh = ref.current
        if (!mesh) return
        const flying = timeline.flying(t)
        if (flying) place(mesh, t - timeline.liftAt, timeline.duration)
        else if (wasFlying) {
          place(mesh, -1, 1)
          townBus.emit('birds.settle', { pos: { x: perch.x, y: perch.y, z: perch.z }, origin: 'local', data: { key: flockKey } })
        }
        wasFlying = flying
      },
    }
  }, [flockKey, center, timeline, timeOfDay, perch, place])
  useAnimTask(task)
  return <instancedMesh ref={ref} args={[geo, mat, cfg.count]} />
}
