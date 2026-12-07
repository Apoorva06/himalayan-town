/**
 * The town's shared interaction prompt (stabilisation fix 10): one style for every venue. A venue lists its prompt points
 * as data (the House of Fortune: houseOfFortune.json `prompts`, point + radius + English/Hindi label); the town carries
 * them to the venue's spot and the walking HUD shows the one the visitor stands at. No venue draws its own prompt.
 */
export interface Prompt { id: string; x: number; z: number; r: number; en: string; hi: string }
export const promptsNow: { list: Prompt[] } = { list: [] };

/** An action at a prompt (E key or a tap on the prompt's button), registered by whatever runs it (e.g. Mithu's fortune,
 *  src/anim/town/MithuVisit.tsx). The HUD shows "<en> (E / tap)" under the prompt's own lines. */
export interface PromptAction { en: string; hi: string; run: () => void }
export const promptActions: Record<string, PromptAction> = {};

/** The prompt at (x, z): the nearest one whose radius the visitor is inside (pure). */
export function promptAt(list: Prompt[], x: number, z: number): Prompt | null {
  let best: Prompt | null = null, bestD = Infinity;
  for (const p of list) { const d = Math.hypot(p.x - x, p.z - z); if (d < p.r && d < bestD) { best = p; bestD = d; } }
  return best;
}

// test only: the prompts in use (the signage check reads them)
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('test')) (window as unknown as { __promptsNow?: () => Prompt[] }).__promptsNow = () => promptsNow.list;
