// A tiny typed event bus shared by animation and sound (and later the network layer).
// One emit -> every listener of that name and of '*'. Networked events carry an eventId (sender id + counter, see
// makeEventId); an id seen in the last ttl seconds is dropped, so an echo of our own action, a retransmit or a reconnect
// replay plays its animation and its sound once. Pure apart from the clock passed in; no per-emit allocation.
import { canonicalEventName, TOWN_EVENTS } from './names'

export type EventOrigin = 'local' | 'remote'
/** World position. Structurally compatible with the sound engine's Vec2 {x, z}. */
export interface EventPos { x: number; y?: number; z: number }
export interface TownEvent<D = unknown> {
  name: string
  pos?: EventPos
  /** sender id + counter; required on networked events, optional on local ambient ones */
  eventId?: string
  origin?: EventOrigin
  /** shared start time (seconds, server clock) for timed sequences such as mithu.pick.start */
  startAt?: number
  data?: D
}
export type Listener = (e: TownEvent) => void

/** Remembers event ids for `ttlS` seconds (same rule as the sound engine's EventDeduper, which can adopt this one). */
export class EventDeduper {
  private seen = new Map<string, number>()
  private readonly ttlS: number
  private readonly max: number
  constructor(ttlS = 30, max = 1024) {
    this.ttlS = ttlS
    this.max = max
  }

  /** true if this id is new, false if it is a duplicate. */
  accept(id: string, now: number): boolean {
    for (const [k, t] of this.seen) {
      if (now - t > this.ttlS || this.seen.size > this.max) this.seen.delete(k)
      else break // insertion order: the rest are newer
    }
    if (this.seen.has(id)) return false
    this.seen.set(id, now)
    return true
  }
}

export const makeEventId = (sender: string, counter: number) => `${sender}:${counter}`

export interface BusOptions {
  now?: () => number
  ttlS?: number
  isLocalOnly?: (name: string) => boolean
}

export class EventBus {
  private listeners = new Map<string, Listener[]>()
  private dedupe: EventDeduper
  private now: () => number
  private isLocalOnly: (name: string) => boolean
  /** emitted / dropped counters, for the playground and tests */
  readonly stats = { emitted: 0, duplicates: 0, blocked: 0 }

  constructor(o: BusOptions = {}) {
    this.dedupe = new EventDeduper(o.ttlS ?? 30)
    this.now = o.now ?? (() => (typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000))
    this.isLocalOnly = o.isLocalOnly ?? ((n) => TOWN_EVENTS[n]?.localOnly ?? false)
  }

  /** Subscribe to one name, or '*' for all. Returns the unsubscribe function. */
  on(name: string, fn: Listener): () => void {
    const key = name === '*' ? '*' : canonicalEventName(name)
    const list = this.listeners.get(key) ?? []
    list.push(fn)
    this.listeners.set(key, list)
    return () => {
      const l = this.listeners.get(key)
      if (l) l.splice(l.indexOf(fn), 1)
    }
  }

  /**
   * Deliver an event once. Returns false if it was dropped: a duplicate eventId, or a local-only event from a remote
   * origin. The payload object is passed to listeners as is (its `name` is set to the canonical name).
   */
  emit(name: string, payload: Omit<TownEvent, 'name'> & { name?: string } = {}): boolean {
    const e = payload as TownEvent
    e.name = canonicalEventName(name)
    if (e.origin === 'remote' && this.isLocalOnly(e.name)) { this.stats.blocked++; return false }
    if (e.eventId && !this.dedupe.accept(e.eventId, this.now())) { this.stats.duplicates++; return false }
    this.stats.emitted++
    const a = this.listeners.get(e.name)
    if (a) for (let i = 0; i < a.length; i++) a[i](e)
    const b = this.listeners.get('*')
    if (b) for (let i = 0; i < b.length; i++) b[i](e)
    return true
  }
}

/** The town's single bus. `anim.emit('wish.bloom', { pos })` is the same call. */
export const townBus = new EventBus()
export const anim = townBus
