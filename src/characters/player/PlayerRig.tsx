// The rigged player-avatar option (not wired into the town: src/player/ is untouched; see
// docs/animation/PHASE2_CHARACTER_BACKLOG.md "Player avatar swap"). A dressed person whose idle / walk / run are
// blended from the ground speed with feet kept planted (clip rate = speed / the clip's own foot speed), plus the
// avatar state graph (locomotionState) for gestures and sitting. In the gallery it walks a 2.5 m circle.
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useAnimTask } from '../../anim/ambient'
import type { AnimTask } from '../../anim/scheduler'
import { clipTimeScale, locomotionWeights, type LocoWeights } from '../../anim/avatar/locomotion'
import { locomotionState, type BaseState } from '../../anim/library/graph'
import type { Character } from '../../anim/library/character'
import { usePerson } from '../usePerson'

/** Natural speeds (m/s): the town's Player should move at these for the feet to stay planted (P02.5). */
export const PLAYER_SPEEDS = { walk: 1.3, run: 3.2 } as const

/** Speed-driven locomotion on a Character: call update(dt, speed) every frame. No allocation per frame. */
export class LocomotionRig {
  private w: LocoWeights = { idle: 1, walk: 0, run: 0 }
  private acts: { idle: THREE.AnimationAction; walk: THREE.AnimationAction; run: THREE.AnimationAction }
  state: BaseState = 'idle'
  readonly ch: Character
  constructor(ch: Character) {
    this.ch = ch
    const a = (id: string) => ch.mixer.clipAction(ch.clip(id)!).play()
    this.acts = { idle: a('idle'), walk: a('walk'), run: a('run') }
    this.acts.walk.setEffectiveWeight(0); this.acts.run.setEffectiveWeight(0)
  }
  update(dt: number, speed: number) {
    const fw = this.ch.footSpeeds
    locomotionWeights(speed, fw.walk || 1.16, fw.run || 3.2, this.w)
    this.state = locomotionState(speed, this.state, fw.walk || 1.16, fw.run || 3.2)
    this.acts.idle.setEffectiveWeight(this.w.idle)
    this.acts.walk.setEffectiveWeight(this.w.walk)
    this.acts.run.setEffectiveWeight(this.w.run)
    // walk and run share one phase so the feet stay in step while blending
    const ws = clipTimeScale(Math.max(speed, 0.3), fw.walk || 1.16), rs = clipTimeScale(Math.max(speed, 1), fw.run || 3.2)
    this.acts.walk.timeScale = ws; this.acts.run.timeScale = rs
    if (this.w.run > 0 && this.w.walk > 0) this.acts.run.time = (this.acts.walk.time / this.acts.walk.getClip().duration) * this.acts.run.getClip().duration
    this.ch.update(dt)
  }
}

export const playerRigState = { state: 'idle' as BaseState }

export function PlayerRig({ look, speed }: { look: string; speed: () => number }) {
  const p = usePerson(look, `player-${look}`)
  const rig = useMemo(() => new LocomotionRig(p.character), [p])
  useEffect(() => { p.character.model.visible = true }, [p])
  const task = useMemo<AnimTask>(() => {
    let ang = 0
    const R = 2.5
    return { id: 'player-rig', tier: 'frame', priority: 25, update: (dt, t) => {
      const v = speed()
      ang += (v * dt) / R
      const m = p.character.model
      m.position.set(Math.cos(ang) * R, 0, Math.sin(ang) * R)
      m.rotation.set(0, -ang + Math.PI, 0) // tangent, walking anticlockwise
      rig.update(dt, v)
      p.after(dt, t)
      playerRigState.state = rig.state
    } }
  }, [p, rig, speed])
  useAnimTask(task)
  return <primitive object={p.character.model} />
}
