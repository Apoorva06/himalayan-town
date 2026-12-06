// Runs Mithu: the idle scheduler between visits, the pick-card sequence when 'mithu.pick.start' arrives.
// Distance tier: every frame when close, slower further away, frozen far off. The sequence clock comes from the event's
// shared start time (startAt), so every client shows the same moment; its sub-events carry ids derived from the
// start event's id, so they play once even if the network relays them too.
import { useEffect, useMemo, useRef } from 'react'
import { townBus, type TownEvent } from '../../events/bus'
import cfgJson from '../../world/config/anim/mithu.json'
import { useAnimTask } from '../ambient'
import { IdleScheduler, type IdleConfig, type IdleState } from '../idle'
import type { AnimTask } from '../scheduler'
import { townScheduler } from '../town'
import type { MithuAdapter } from './adapters'
import { eventsBetween, idlePose, pickCardPose, PICK_CARD_DURATION, restChannels, type Vec3 } from './pose'

export const MITHU_CONFIG = cfgJson as unknown as { idle: IdleConfig; pick: { hopHeight: number; duration: number } }

export interface MithuAnimatorProps {
  adapter: MithuAdapter | null
  /** world position of the perch (for distance LOD and event positions) */
  perch: Vec3
  /** card chest relative to the perch, in the bird's local frame */
  chest: Vec3
  /** head yaw that faces the visitor's spot */
  visitorYaw?: number
  seed?: number
  /** clock for the pick-card start time; default the town animation clock */
  now?: () => number
}

export function MithuAnimator({ adapter, perch, chest, visitorYaw = 0.6, seed = 5, now }: MithuAnimatorProps) {
  const idle = useMemo(() => new IdleScheduler(MITHU_CONFIG.idle, seed), [seed])
  const seq = useRef<{ startAt: number; id: string; prev: number } | null>(null)
  const clock = useMemo(() => now ?? (() => townScheduler.time), [now])

  useEffect(() => townBus.on('mithu.pick.start', (e: TownEvent) => {
    const t = clock()
    if (seq.current && t - seq.current.startAt < PICK_CARD_DURATION) return // already picking
    const startAt = e.startAt ?? t
    seq.current = { startAt, id: e.eventId ?? `mithu-local-${Math.round(startAt * 1000)}`, prev: Math.max(-1, t - startAt - 1e-3) }
    idle.hold(t, startAt + PICK_CARD_DURATION)
  }), [clock, idle])

  const task = useMemo<AnimTask>(() => {
    const ch = restChannels()
    const st: IdleState = { action: null, u: 0, variant: 0 }
    const fired: { t: number; name: string }[] = []
    return {
      id: 'mithu', tier: 'distance', priority: 20, pos: perch,
      update: (_dt, t) => {
        if (!adapter) return
        const blink = idle.blink(t)
        const s = seq.current
        if (s) {
          const k = clock() - s.startAt
          for (const e of eventsBetween(s.prev, k, fired)) {
            townBus.emit(e.name, { pos: perch, eventId: `${s.id}/${e.name}`, origin: 'local' })
          }
          s.prev = k
          if (k >= PICK_CARD_DURATION) seq.current = null
          else { adapter.apply(pickCardPose(Math.max(0, k), chest, visitorYaw, MITHU_CONFIG.pick.hopHeight, blink, ch)); return }
        }
        adapter.apply(idlePose(idle.update(t, st), blink, t, ch))
      },
    }
  }, [adapter, perch, chest, visitorYaw, idle, clock])
  useAnimTask(task)
  return null
}
