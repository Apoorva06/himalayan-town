// The small avatar state graph (pure). Base states and how to get between them; gestures are overlays that layer on
// the current base. Multiplayer sends only { state, startAt, seat?, prop? } and every client walks this graph itself.

export type BaseState = 'idle' | 'walk' | 'run' | 'sit.chair' | 'sit.sofa' | 'sit.floor'
export type Transition = { clip: string | null; fade: number }

export const STATES: Record<BaseState, { loop: string; seated: boolean }> = {
  idle: { loop: 'idle', seated: false },
  walk: { loop: 'walk', seated: false },
  run: { loop: 'run', seated: false },
  'sit.chair': { loop: 'sit.idle', seated: true },
  'sit.sofa': { loop: 'sit.sofa', seated: true },
  'sit.floor': { loop: 'sit.cross', seated: true },
}

/** Locomotion state for a ground speed (m/s) with hysteresis so it never flickers at a boundary. */
export function locomotionState(speed: number, current: BaseState, walkSpeed = 1.2, runSpeed = 3.2): BaseState {
  if (STATES[current].seated) return current
  const toWalk = 0.15, toIdle = 0.08
  const toRun = (walkSpeed + runSpeed) / 2 + 0.15, toWalkBack = (walkSpeed + runSpeed) / 2 - 0.15
  if (current === 'idle') return speed > toWalk ? (speed > toRun ? 'run' : 'walk') : 'idle'
  if (current === 'walk') return speed < toIdle ? 'idle' : speed > toRun ? 'run' : 'walk'
  return speed < toWalkBack ? (speed < toIdle ? 'idle' : 'walk') : 'run'
}

/**
 * Steps from one base state to another: standing states cross-fade directly; sitting goes through the sit-down clip
 * from idle, standing up through the stand-up clip, and seated states change through standing.
 */
export function pathBetween(from: BaseState, to: BaseState): { state: BaseState; via: Transition }[] {
  if (from === to) return []
  const fs = STATES[from].seated, ts = STATES[to].seated
  if (!fs && !ts) return [{ state: to, via: { clip: null, fade: from === 'run' || to === 'run' ? 0.25 : 0.3 } }]
  if (!fs && ts) {
    const pre = from === 'idle' ? [] : [{ state: 'idle' as BaseState, via: { clip: null, fade: 0.35 } }]
    return [...pre, { state: to, via: { clip: 'sit.down', fade: 0.35 } }]
  }
  if (fs && !ts) {
    const up = { state: 'idle' as BaseState, via: { clip: 'stand.up', fade: 0.3 } }
    return to === 'idle' ? [up] : [up, { state: to, via: { clip: null, fade: 0.3 } }]
  }
  return [{ state: 'idle', via: { clip: 'stand.up', fade: 0.3 } }, { state: to, via: { clip: 'sit.down', fade: 0.35 } }]
}

/** Marker events passed between two clip times (handles loop wrap; each marker fires once per pass). */
export function markersBetween<M extends { t: number }>(markers: readonly M[], prev: number, now: number, duration: number, out: M[] = []): M[] {
  out.length = 0
  if (now === prev || markers.length === 0) return out
  if (now > prev) { for (const m of markers) if (m.t > prev && m.t <= now) out.push(m) }
  else { for (const m of markers) if (m.t > prev && m.t <= duration) out.push(m); for (const m of markers) if (m.t >= 0 && m.t <= now) out.push(m) }
  return out
}
