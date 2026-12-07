// Avatar animation test (playground only, not wired into the town): one CC0 rigged character (Quaternius "Animated
// Woman", poly.pizza) with idle / walk / run / sit clips blended by AnimationMixer. The walk and run play at the rate
// that keeps the feet planted (foot speed measured from the clips at load). The mixer runs as a distance-tier task.
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { useAnimTask } from '../ambient'
import type { AnimTask } from '../scheduler'
import { clipTimeScale, footSpeedFromSamples, locomotionWeights, type LocoWeights } from './locomotion'
import url from '../playground/assets/quaternius-woman-test.glb?url'

export const avatarStats = { unit: 1, walkSpeed: 0, runSpeed: 0, mixerMs: 0, tris: 0, clips: '' as string, state: 'walk' }
export interface AvatarControl { speed: number; sit: boolean }

/** Sample a clip alone and measure its planted-foot speed (m/s, model space). */
function measureClip(mixer: THREE.AnimationMixer, clip: THREE.AnimationClip, root: THREE.Object3D, foot: THREE.Object3D) {
  const a = mixer.clipAction(clip)
  a.reset().setEffectiveWeight(1).play()
  const t: number[] = [], y: number[] = [], z: number[] = []
  const p = new THREE.Vector3(), inv = new THREE.Matrix4()
  const n = 60
  for (let i = 0; i <= n; i++) {
    mixer.setTime((clip.duration * i) / n)
    root.updateMatrixWorld(true)
    inv.copy(root.matrixWorld).invert()
    foot.getWorldPosition(p).applyMatrix4(inv)
    t.push((clip.duration * i) / n); y.push(p.y); z.push(p.z)
  }
  a.stop()
  return footSpeedFromSamples(t, y, z, 0.03 / (root.scale.y || 1))
}

export function AvatarTest({ control, centre = [0, 0, 0], radius = 2.6 }: {
  control: RefObject<AvatarControl>; centre?: [number, number, number]; radius?: number
}) {
  const gltf = useGLTF(url)
  const holder = useRef<THREE.Group>(null)
  const { mixer, actions, walkSpeed, runSpeed } = useMemo(() => {
    const scene = gltf.scene
    const mixer = new THREE.AnimationMixer(scene)
    const clip = (n: string) => gltf.animations.find((c) => c.name === n)!
    const foot = scene.getObjectByName('LeftFoot') ?? scene
    // normalise to a 1.62 m adult: the source's clips do not agree on its units, so measure the body as drawn
    // (skinned vertices) in each clip's first frame
    scene.scale.setScalar(1) // the memo may run twice (React StrictMode): always measure the unscaled model
    const heights: Record<string, number> = {}
    for (const c of gltf.animations) {
      const a = mixer.clipAction(c).reset().play()
      mixer.setTime(0)
      scene.updateMatrixWorld(true)
      scene.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) m.skeleton.update() })
      const b = new THREE.Box3().setFromObject(scene, true)
      heights[c.name] = +(b.max.y - b.min.y).toFixed(3)
      a.stop()
    }
    const unit = 1.62 / Math.max(1e-3, heights.walk ?? 1)
    scene.scale.setScalar(unit)
    scene.updateMatrixWorld(true)
    const walkSpeed = measureClip(mixer, clip('walk'), scene, foot) * unit
    const runSpeed = measureClip(mixer, clip('run'), scene, foot) * unit
    const actions = Object.fromEntries(['idle', 'walk', 'run', 'sit.down', 'sit.idle'].map((n) => [n, mixer.clipAction(clip(n))]))
    actions['sit.down'].setLoop(THREE.LoopOnce, 1).clampWhenFinished = true
    let tris = 0
    scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; tris += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 } })
    Object.assign(avatarStats, { walkSpeed, runSpeed, tris, unit, clips: gltf.animations.map((c) => `${c.name} ${c.duration.toFixed(2)}s`).join(', ') })
    return { mixer, actions, walkSpeed, runSpeed }
  }, [gltf])
  // start in an effect (React StrictMode runs effects, cleanups and effects again in development)
  useEffect(() => {
    for (const n of ['idle', 'walk', 'run']) actions[n].reset().setEffectiveWeight(0).play()
    return () => { mixer.stopAllAction() }
  }, [mixer, actions])

  const [cx, cy, cz] = centre
  const task = useMemo<AnimTask>(() => {
    const centre = [cx, cy, cz]
    const w: LocoWeights = { idle: 1, walk: 0, run: 0 }
    let angle = 0, sitting = false
    const pos = { x: centre[0], y: centre[1], z: centre[2] }
    const clock = () => performance.now()
    return {
      id: 'avatar-test', tier: 'distance', priority: 25, pos,
      update: (dt) => {
        const c = control.current
        const g = holder.current
        if (!c || !g) return
        const t0 = clock()
        if (c.sit !== sitting) {
          sitting = c.sit
          if (sitting) {
            for (const n of ['idle', 'walk', 'run']) actions[n].fadeOut(0.35)
            actions['sit.down'].reset().fadeIn(0.35).play()
            avatarStats.state = 'sit.down'
          } else {
            actions['sit.down'].fadeOut(0.4); actions['sit.idle'].fadeOut(0.4)
            for (const n of ['idle', 'walk', 'run']) actions[n].reset().fadeIn(0.4).play()
            avatarStats.state = 'walk'
          }
        }
        if (sitting) {
          const d = actions['sit.down']
          if (avatarStats.state === 'sit.down' && d.time >= d.getClip().duration - 0.05) {
            actions['sit.idle'].reset().fadeIn(0.5).play(); d.fadeOut(0.5); avatarStats.state = 'sit.idle'
          }
        } else {
          const speed = c.speed
          locomotionWeights(speed, walkSpeed, runSpeed, w)
          actions.idle.setEffectiveWeight(w.idle)
          actions.walk.setEffectiveWeight(w.walk).setEffectiveTimeScale(clipTimeScale(Math.max(speed, walkSpeed * 0.6), walkSpeed))
          actions.run.setEffectiveWeight(w.run).setEffectiveTimeScale(clipTimeScale(Math.max(speed, runSpeed * 0.6), runSpeed))
          // keep walk and run in step (same foot forward) while blending
          if (w.walk > 0 && w.run > 0) actions.run.time = (actions.walk.time / walkSpeedDur(actions)) * actions.run.getClip().duration
          angle += (speed * dt) / radius
          g.position.set(centre[0] + Math.cos(angle) * radius, centre[1], centre[2] + Math.sin(angle) * radius)
          g.rotation.y = -angle // facing along the circle
          pos.x = g.position.x; pos.z = g.position.z
        }
        mixer.update(dt)
        avatarStats.mixerMs += (clock() - t0 - avatarStats.mixerMs) * 0.05
      },
    }
  }, [control, actions, mixer, walkSpeed, runSpeed, cx, cy, cz, radius])
  useAnimTask(task)

  return (
    <group ref={holder}>
      <primitive object={gltf.scene} />
    </group>
  )
}

const walkSpeedDur = (a: Record<string, THREE.AnimationAction>) => Math.max(1e-3, a.walk.getClip().duration)
