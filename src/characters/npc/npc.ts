// One ambient NPC at runtime: a dressed person driven by its behaviour runner. Plain class, no React; per-frame work
// is the mixer plus a few comparisons. Events reach the town bus only from update(), which the scheduler skips for
// frozen (far / hidden-tab) NPCs, so a sound is never triggered by an action nobody can see.
import * as THREE from 'three'
import { townBus } from '../../events/bus'
import { STRIKE_AT, STRIKE_CYCLE } from '../clips'
import type { Person } from '../dress'
import { BehaviourRunner, strikePhase, type PlannedStep } from './runner'

/** Longest clock jump for which missed runner events are still emitted (beyond it they are skipped, not burst). */
export const MAX_EVENT_GAP = 0.5

export class NpcRuntime {
  private step: PlannedStep | null = null
  private stepKey = ''
  private prevT = -1
  /** the cup left on the counter by a serve (shown until the next cycle) */
  onLocal?: (event: string, t: number) => void
  events = 0
  readonly id: string; readonly person: Person; readonly runner: BehaviourRunner
  constructor(id: string, person: Person, runner: BehaviourRunner) { this.id = id; this.person = person; this.runner = runner }

  /** Advance to time t (seconds since startAt; deterministic) by dt of animation. */
  update(dt: number, t: number) {
    const ch = this.person.character
    const now = this.runner.at(t)
    const key = `${now.cycle.index}:${now.index}`
    if (key !== this.stepKey) {
      const s = now.step
      const sameClip = this.step?.clip === s.clip
      this.step = s
      this.stepKey = key
      if (!sameClip) {
        ch.play(s.clip, { fade: 0.35, speed: s.speed })
        // a late joiner (or a jump) lands inside the step: start the clip where it would be by now
        if (now.local > 0.2 && ch.focus && !s.strikes) ch.focus.time = Math.min(now.local, ch.focus.getClip().duration)
      }
    }
    if (this.step?.strikes && ch.focus) {
      ch.focus.timeScale = 0
      ch.focus.time = strikePhase(this.step.strikes, now.local, STRIKE_AT, STRIKE_CYCLE)
    }
    ch.update(dt)
    this.person.after(dt, t)
    if (this.prevT >= 0 && t - this.prevT > 0 && t - this.prevT <= MAX_EVENT_GAP) {
      this.runner.eventsBetween(this.prevT, t, (e) => {
        this.events++
        if (e.event.startsWith('npc.')) { this.onLocal?.(e.event, t); return }
        const p = ch.model.position
        townBus.emit(e.event, { pos: { x: p.x, y: p.y, z: p.z }, origin: 'local', eventId: `${this.id}:${e.event}:${t.toFixed(3)}`, data: e.data })
      })
    }
    this.prevT = t
  }

  /** The step now playing (gallery). */
  get current() { return this.step }
  /** Forget the previous time (after a scrub): no events between the old and the new time. */
  resetClock() { this.prevT = -1; this.step = null; this.stepKey = '' }
}

/** Places a model at an anchor: feet on `y`, facing `yawDeg` (0 = +z). */
export function placeAt(o: THREE.Object3D, x: number, y: number, z: number, yawDeg: number) {
  o.position.set(x, y, z)
  o.rotation.set(0, (yawDeg * Math.PI) / 180, 0)
}
