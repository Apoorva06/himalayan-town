// Data-driven idle scheduler for creatures (Mithu first; the dog and the cat later). Rest gaps alternate with actions
// picked by weight, never repeating any of the last `noRepeat` actions and respecting per-action cooldowns, so the
// idle never loops visibly. Blinks run on their own clock (with the odd double blink). Pure and seeded.
import { pickWeighted, rng, uniform } from './random'

export interface IdleAction { id: string; weight: number; duration: [number, number]; cooldown?: number }
export interface IdleConfig {
  actions: IdleAction[]
  /** seconds of plain breathing between actions */
  rest: [number, number]
  noRepeat: number
  blink: { gap: [number, number]; duration: number; double: number }
}
export interface IdleState {
  /** current action id, or null while resting */
  action: string | null
  /** progress 0..1 through the action */
  u: number
  /** 0..1, fixed for one play of an action: side (left/right), size */
  variant: number
}

export class IdleScheduler {
  private r: () => number
  private cfg: IdleConfig
  private idx = -1
  private start = 0
  private end = 0
  private variant = 0
  private recent: number[] = []
  private lastPlayed: number[]
  private holdUntil = -1
  private blinkStart = -10
  private nextBlink: number
  private secondBlink = -1
  /** ids in the order played (tests, playground) */
  readonly history: string[] = []

  constructor(cfg: IdleConfig, seed: number, start = 0) {
    this.cfg = cfg
    this.r = rng(seed)
    this.lastPlayed = cfg.actions.map(() => -1e9)
    this.start = start
    this.end = start + uniform(this.r, cfg.rest[0], cfg.rest[1]) * 0.5
    this.nextBlink = start + uniform(this.r, cfg.blink.gap[0], cfg.blink.gap[1])
  }

  /** Pause the idle (a scripted sequence is playing) until time `until`; resumes with a rest. */
  hold(t: number, until: number) {
    this.holdUntil = until
    this.idx = -1
    this.start = t
    this.end = until + uniform(this.r, this.cfg.rest[0], this.cfg.rest[1]) * 0.5
  }

  get held() { return this.holdUntil }

  update(t: number, out: IdleState): IdleState {
    let guard = 0
    while (t >= this.end && guard++ < 64) this.advance()
    if (t < this.holdUntil || this.idx < 0) { out.action = null; out.u = 0; out.variant = this.variant; return out }
    out.action = this.cfg.actions[this.idx].id
    out.u = Math.min(1, (t - this.start) / Math.max(1e-3, this.end - this.start))
    out.variant = this.variant
    return out
  }

  private advance() {
    const t = this.end
    if (this.idx >= 0) {
      this.idx = -1
      this.start = t
      this.end = t + uniform(this.r, this.cfg.rest[0], this.cfg.rest[1])
      return
    }
    const acts = this.cfg.actions
    const i = pickWeighted(acts.map((a) => a.weight), this.recent, this.r, (k) => t - this.lastPlayed[k] < (acts[k].cooldown ?? 0))
    this.idx = i
    this.start = t
    this.end = t + uniform(this.r, acts[i].duration[0], acts[i].duration[1])
    this.variant = this.r()
    this.lastPlayed[i] = t
    this.recent.push(i)
    if (this.recent.length > Math.min(this.cfg.noRepeat, acts.length - 1)) this.recent.shift()
    this.history.push(acts[i].id)
    if (this.history.length > 256) this.history.shift()
  }

  /** Eyelid closure 0..1 at time t (call with increasing t). */
  blink(t: number): number {
    const b = this.cfg.blink
    if (t >= this.nextBlink) {
      this.blinkStart = this.nextBlink
      this.secondBlink = this.r() < b.double ? this.nextBlink + b.duration * 1.8 : -1
      this.nextBlink = this.nextBlink + uniform(this.r, b.gap[0], b.gap[1])
      if (t - this.blinkStart > b.duration * 4) this.blinkStart = -10 // long pause (tab hidden): skip the stale blink
    }
    if (this.secondBlink > 0 && t >= this.secondBlink) { this.blinkStart = this.secondBlink; this.secondBlink = -1 }
    const k = (t - this.blinkStart) / b.duration
    return k < 0 || k > 1 ? 0 : Math.sin(k * Math.PI)
  }
}
