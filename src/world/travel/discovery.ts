/**
 * Hidden places (secret spring, explorers' bridge, stargazing terrace) join the Go to list only after the visitor has
 * WALKED into them once: entering the place's radius by a walking step. Arriving by quick travel does not count.
 * Stored per visitor (this browser) in localStorage.
 */

export const DISCOVERED_KEY = 'himalayan-town-discovered';
/** Longer than any walking step between two samples (run 8 m/s at 4 Hz = 2 m); a jump further is a travel. */
export const MAX_WALK_STEP = 4;

export interface HiddenPlace { id: string; x: number; z: number; r: number }

/** The hidden places this walking step discovers (prev → cur entered the radius on foot). */
export function newlyDiscovered(
  prev: { x: number; z: number } | null, cur: { x: number; z: number }, places: HiddenPlace[], known: ReadonlySet<string>,
): string[] {
  if (!prev || Math.hypot(cur.x - prev.x, cur.z - prev.z) > MAX_WALK_STEP) return [];
  const out: string[] = [];
  for (const p of places) {
    if (known.has(p.id)) continue;
    const inside = Math.hypot(cur.x - p.x, cur.z - p.z) <= p.r;
    const wasInside = Math.hypot(prev.x - p.x, prev.z - p.z) <= p.r;
    if (inside && !wasInside) out.push(p.id);
  }
  return out;
}

/** The destinations to list: every open one, and hidden ones once discovered (config order kept). */
export function visibleDestinations<T extends { id: string; hidden?: boolean }>(all: T[], known: ReadonlySet<string>): T[] {
  return all.filter((d) => !d.hidden || known.has(d.id));
}

/** Parses the stored list (anything malformed = nothing discovered). */
export function parseDiscovered(raw: string | null): Set<string> {
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch { return new Set(); }
}

export function loadDiscovered(storage: Pick<Storage, 'getItem'> | null = safeStorage()): Set<string> {
  try { return parseDiscovered(storage?.getItem(DISCOVERED_KEY) ?? null); } catch { return new Set(); }
}

export function saveDiscovered(known: ReadonlySet<string>, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try { storage?.setItem(DISCOVERED_KEY, JSON.stringify([...known])); } catch { /* private window: this visit only */ }
}

function safeStorage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}
