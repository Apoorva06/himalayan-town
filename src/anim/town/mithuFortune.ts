// A visitor's fortune from Mithu (pure logic, tested): one complimentary slip per visitor per day, a stable event id so
// multiplayer can later replay the same sequence for onlookers, and the record kept in the browser (per visitor).
import fortunes from '../../world/config/mithuFortunes.json'

export interface Fortune { id: string; en: string; hi: string }
export interface MithuVisitRecord { day: string; cardId: string; eventId: string }

export const FORTUNES = (fortunes as unknown as { fortunes: Fortune[] }).fortunes
export const VISIT_TEXT = (fortunes as unknown as { visit: Record<string, string> }).visit
const KEY = 'town.mithu.visit', VISITOR = 'town.visitor'

/** The local calendar day (a new slip each day). */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** May this visitor ask today? (One complimentary fortune a day, as the sign says.) */
export function canAsk(rec: MithuVisitRecord | null, now: Date): boolean {
  return !rec || rec.day !== dayKey(now)
}

/** Mithu's choice: a slip from the deck, never the one this visitor had last time. */
export function chooseFortune(seed: number, previous?: string): string {
  const ids = FORTUNES.map((f) => f.id).filter((id) => id !== previous)
  const i = Math.abs(Math.floor(seed)) % ids.length
  return ids[i]
}

/** A stable id for one visit's sequence: the visitor and the moment (the same on every client that replays it). */
export function visitEventId(visitor: string, nowMs: number): string {
  return `mithu-${visitor}-${nowMs.toString(36)}`
}

export const fortuneById = (id: string): Fortune | undefined => FORTUNES.find((f) => f.id === id)

// ---- browser storage (per visitor; a private window simply starts fresh) ----------------------------------------
export function loadVisit(): MithuVisitRecord | null {
  try { const r = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return r && r.day && r.cardId ? r : null } catch { return null }
}
export function saveVisit(r: MithuVisitRecord) {
  try { localStorage.setItem(KEY, JSON.stringify(r)) } catch { /* storage off: the slip still opens */ }
}
export function visitorId(): string {
  try {
    let v = localStorage.getItem(VISITOR)
    if (!v) { v = Math.random().toString(36).slice(2, 10); localStorage.setItem(VISITOR, v) }
    return v
  } catch { return 'guest' }
}
