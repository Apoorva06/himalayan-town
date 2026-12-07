/**
 * Review verdicts for the Whispering Garden (dev preview ?venue=garden): Approve / Replace / Reject per element with a
 * note, saved to src/world/config/whisperingGardenReview.json by the dev server (/__garden/review), like the town's Save.
 */
export const REVIEW_ELEMENTS = ['benches', 'stones', 'chair', 'lanterns', 'sign', 'plants'] as const;
export type ReviewElement = typeof REVIEW_ELEMENTS[number];
export type Verdict = 'READY_FOR_REVIEW' | 'approved' | 'replace' | 'rejected';
export interface ReviewFile { comment?: string; updated: string; items: Record<ReviewElement, { verdict: Verdict; note: string }> }

const VERDICTS: Verdict[] = ['READY_FOR_REVIEW', 'approved', 'replace', 'rejected'];

export function reviewErrors(data: unknown): string[] {
  const d = data as Partial<ReviewFile>;
  if (!d || typeof d !== 'object' || !d.items || typeof d.items !== 'object') return ['items missing'];
  const e: string[] = [];
  for (const k of Object.keys(d.items)) if (!(REVIEW_ELEMENTS as readonly string[]).includes(k)) e.push(`unknown element ${k}`);
  for (const k of REVIEW_ELEMENTS) {
    const it = d.items[k];
    if (!it) { e.push(`${k} missing`); continue; }
    if (!VERDICTS.includes(it.verdict)) e.push(`${k}: bad verdict`);
    if (typeof it.note !== 'string' || it.note.length > 600) e.push(`${k}: note must be text up to 600 characters`);
  }
  return e;
}
