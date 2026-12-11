// Approve / Replace / Reject marks for each animation, kept in localStorage and (on the dev server) in
// src/anim/review.json through the /__anim-review endpoint (vite.config.ts, serve only).

export type Verdict = 'approved' | 'replace' | 'rejected' | 'pending'
export interface ReviewEntry { status: Verdict; note: string; at: string }
export interface ReviewFile { animations: Record<string, ReviewEntry> }

const KEY = 'himalayan-town-anim-review'

export function loadLocal(): ReviewFile {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ReviewFile>
    return { animations: v.animations ?? {} }
  } catch { return { animations: {} } }
}

export async function loadReview(): Promise<ReviewFile> {
  const local = loadLocal()
  if (!import.meta.env.DEV) return local // the endpoint exists only on the dev server
  try {
    const r = await fetch('/__anim-review')
    const server = (await r.json()) as Partial<ReviewFile>
    return { animations: { ...(server.animations ?? {}), ...local.animations } }
  } catch { return local }
}

export function saveReview(f: ReviewFile) {
  try { localStorage.setItem(KEY, JSON.stringify(f)) } catch { /* private mode: the server copy still saves */ }
  if (import.meta.env.DEV) void fetch('/__anim-review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) }).catch(() => {})
}
