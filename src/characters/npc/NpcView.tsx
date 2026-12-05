// One NPC in a scene (town or gallery): the dressed person at its anchor, its runner, its little stage props
// (a moodha stool, a bench, the served cup). Per-frame work runs as a 'distance' task of the town scheduler: every
// frame close by, slower further away, frozen far away (and while the tab is hidden).
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useAnimTask } from '../../anim/ambient'
import type { AnimTask } from '../../anim/scheduler'
import { makeProp } from '../../anim/library/props'
import { seatedHipsHeight } from '../dress'
import { usePerson } from '../usePerson'
import type { ResolvedAnchor } from './anchors'
import { runnerFor, type NpcDef } from './config'
import { NpcRuntime, placeAt } from './npc'

const wood = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 0.85 })
const cane = new THREE.MeshStandardMaterial({ color: '#b08a55', roughness: 0.9 })
const stoolGeo = new THREE.CylinderGeometry(0.2, 0.17, 0.42, 14).translate(0, 0.21, 0)
const benchGeo = new THREE.BoxGeometry(1.2, 0.06, 0.36).translate(0, 0.42, 0)
const legGeo = new THREE.BoxGeometry(0.06, 0.42, 0.3).translate(0, 0.21, 0)

export interface NpcViewProps {
  def: NpcDef
  /** where it stands in the scene's frame */
  at: ResolvedAnchor
  /** seconds since the NPC's startAt (deterministic clock) */
  clock: () => number
  routine?: string
  /** gallery: always every frame, and give the runtime to the caller */
  tier?: AnimTask['tier']
  onRuntime?: (r: NpcRuntime | null) => void
  speed?: () => number
  /** not drawn beyond this camera distance (m) */
  hideBeyond?: number
}

export function NpcView({ def, at, clock, routine, tier = 'distance', onRuntime, speed, hideBeyond }: NpcViewProps) {
  const camera = useThree((s) => s.camera)
  const person = usePerson(def.look, `npc-${def.id}`)
  const runtime = useMemo(() => new NpcRuntime(def.id, person, runnerFor(def, routine)), [def, person, routine])
  const model = person.character.model
  const unit = person.character.unit

  // placement: feet on the floor, or seated so the hips sit just above the seat top
  const extras = useMemo(() => {
    const g = new THREE.Group()
    let y = at.y
    if (at.pose === 'chair') {
      const top = at.y
      y = top + 0.11 - seatedHipsHeight(person)
      if (def.stool) { const s = new THREE.Mesh(stoolGeo, cane); s.scale.y = (top - at.floor) / 0.42; s.position.set(0, 0, -0.05); g.add(s) }
    }
    if (def.bench) {
      const b = new THREE.Mesh(benchGeo, wood); const l1 = new THREE.Mesh(legGeo, wood), l2 = new THREE.Mesh(legGeo, wood)
      l1.position.x = -0.5; l2.position.x = 0.5; b.position.z = l1.position.z = l2.position.z = -0.18
      g.add(b, l1, l2)
    }
    const cup = def.station === 'chai' ? makeProp('cup') : null
    if (cup) { cup.visible = false; cup.position.set(-0.3, 0.98 + at.y - at.floor, 0.5); cup.scale.setScalar(1.2); g.add(cup) }
    g.traverse((o) => { o.castShadow = true; o.receiveShadow = true })
    return { g, y, cup }
  }, [at, def, person])

  useEffect(() => {
    placeAt(model, at.x, extras.y, at.z, at.yawDeg)
    placeAt(extras.g, at.x, at.floor, at.z, at.yawDeg)
    runtime.onLocal = (e) => { if (e === 'npc.cup.place' && extras.cup) extras.cup.visible = true }
    onRuntime?.(runtime)
    return () => onRuntime?.(null)
  }, [model, at, extras, runtime, onRuntime, def])

  const task = useMemo<AnimTask>(() => {
    const isFairy = person.look.build === 'fairy'
    const baseY = extras.y
    let alpha = 1
    return {
      id: `npc-${def.id}`, tier, priority: 30, pos: model.position,
      update: (dt) => {
        const k = speed?.() ?? 1
        const t = clock()
        runtime.update(dt * k, t)
        const label = runtime.current?.label
        if (label === 'adrak kutna' || runtime.current?.strikes) { if (extras.cup) extras.cup.visible = false }
        if (isFairy) {
          // hover: a slow bob and sway; appear / vanish: a soft fade in scale with the halo (no lights)
          const target = label === 'vanish' || label === 'away' ? 0 : 1
          alpha += (target - alpha) * Math.min(1, dt * k * 1.6)
          model.visible = alpha > 0.02 && !model.userData.hidden
          model.scale.setScalar(unit * (0.82 + 0.18 * alpha))
          model.position.y = baseY + 0.12 * Math.sin(t * 1.3) + 0.04 * Math.sin(t * 0.47)
          model.rotation.z = 0.03 * Math.sin(t * 0.7)
        }
      },
    }
  }, [def, tier, model, runtime, clock, extras, person, unit, speed])
  useAnimTask(task)
  // far away: not drawn at all (the animation task is frozen long before this)
  const hide = useMemo<AnimTask | null>(() => hideBeyond ? {
    id: `npc-hide-${def.id}`, tier: 10, priority: 5,
    update: () => {
      const d = camera.position.distanceTo(model.position)
      const show = d < hideBeyond
      if (extras.g.visible !== show) { extras.g.visible = show; model.userData.hidden = !show; if (person.look.build !== 'fairy') model.visible = show }
    },
  } : null, [hideBeyond, camera, model, extras, def, person])
  useAnimTask(hide)

  return <><primitive object={model} /><primitive object={extras.g} /></>
}
