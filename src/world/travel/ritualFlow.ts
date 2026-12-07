/**
 * The guided wishing ritual (approved): reflection at the still spring pool → write a wish on a ribbon → carry it to
 * the wishing tree (the wild cherry beside the main stage) → tie it → the light-flower blooms.
 *
 * This file is the GUIDE only: a pure state machine (ritualStep) plus the adapter the real ritual plugs into
 * (RitualAdapter, set with setRitualAdapter). The buttons are shortcuts: every step can also be reached on foot
 * (the town's watcher sends ARRIVE_SPRING / ARRIVE_TREE when the visitor walks there during the guide).
 */

export type RitualStep = 'idle' | 'toSpring' | 'reflecting' | 'writing' | 'carrying' | 'atTree' | 'tying' | 'bloomed';

export interface WishDraft { text: string; /** private by default: only the writer can read it; others see a ribbon */ shared: boolean }

export interface RitualState { step: RitualStep; wish: WishDraft | null }

export type RitualEvent =
  | { type: 'START' }
  | { type: 'ARRIVE_SPRING' }
  | { type: 'REFLECTED' }
  | { type: 'WISH_WRITTEN'; wish: WishDraft }
  | { type: 'WISH_CANCELLED' }
  | { type: 'ARRIVE_TREE' }
  | { type: 'LEAVE_TREE' }
  | { type: 'TIE' }
  | { type: 'BLOOMED' }
  | { type: 'CANCEL' };

export const RITUAL_START: RitualState = { step: 'idle', wish: null };

/** The next state (unchanged when the event does not apply to the current step). */
export function ritualStep(s: RitualState, e: RitualEvent): RitualState {
  if (e.type === 'CANCEL') return RITUAL_START;
  switch (s.step) {
    case 'idle': case 'bloomed':
      return e.type === 'START' ? { step: 'toSpring', wish: null } : s;
    case 'toSpring':
      return e.type === 'ARRIVE_SPRING' ? { ...s, step: 'reflecting' } : s;
    case 'reflecting':
      return e.type === 'REFLECTED' ? { ...s, step: 'writing' } : s;
    case 'writing':
      if (e.type === 'WISH_WRITTEN') {
        const text = e.wish.text.trim();
        return text ? { step: 'carrying', wish: { text, shared: e.wish.shared } } : s;
      }
      return e.type === 'WISH_CANCELLED' ? { ...s, step: 'reflecting' } : s;
    case 'carrying':
      return e.type === 'ARRIVE_TREE' ? { ...s, step: 'atTree' } : s;
    case 'atTree':
      if (e.type === 'TIE') return { ...s, step: 'tying' };
      return e.type === 'LEAVE_TREE' ? { ...s, step: 'carrying' } : s;
    case 'tying':
      return e.type === 'BLOOMED' ? { ...s, step: 'bloomed' } : s;
  }
  return s;
}

/** The four guide steps shown to the visitor (1 spring, 2 write, 3 carry, 4 tie + bloom) for a ritual step. */
export function guideIndex(step: RitualStep): number {
  return ({ idle: 0, toSpring: 1, reflecting: 1, writing: 2, carrying: 3, atTree: 4, tying: 4, bloomed: 4 } as const)[step];
}

/**
 * What the real ritual (src/ritual on worktree-ritual, moving onto the wishing tree in worktree-xmas-tree) implements.
 * Every method is optional except where noted; anything left out falls back to the guide's built-in stub UI.
 */
export interface RitualAdapter {
  /** The visitor chose "Make a wish". */
  start?(): void;
  /** The visitor stands at the reflection spot: show the reflection (the guide moves on after reflectSeconds, or when
   *  the adapter calls ritualFlow.dispatch({ type: 'REFLECTED' }) itself and returns true here). */
  onArriveSpring?(): boolean | void;
  /** Open the real write-a-wish card. Resolve with the wish, or null if the visitor closed it. Leave out to use the
   *  guide's card (private by default). */
  openWishCard?(): Promise<WishDraft | null>;
  /** The ribbon is in the visitor's hand (show it while carrying). */
  onCarry?(wish: WishDraft): void;
  /** The visitor arrived at wishing_tree.arrival carrying the ribbon: show the "tie here" prompt. In the xmas-tree
   *  branch this is treeEvents.emit('ritual.tieHere', { visitor, text }). */
  onArriveTree?(wish: WishDraft, visitor: [number, number, number]): void;
  /** Tie the ribbon and play the bloom; resolve when the light-flower has bloomed. Leave out for the stub (a timer). */
  tie?(wish: WishDraft): Promise<void>;
  /** The visitor left the guide. */
  cancel?(): void;
}

/** The stub: nothing in the world changes; the guide's own panels carry each step. */
export const STUB_ADAPTER: RitualAdapter = {};
