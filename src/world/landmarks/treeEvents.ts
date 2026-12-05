/**
 * The square's tree events on a tiny typed bus (pure, tested). Names follow the town's shared events: wish.tie,
 * wish.bloom, closing.glow (both trees react: the wishing tree's wave, the Christmas fir's lights). The ritual POC
 * emitted 'ceremony.glow'; it is accepted as an alias of 'closing.glow'. 'ritual.tieHere' asks the wishing tree to start
 * the ritual's "tie here" step for a visitor who arrived carrying a ribbon (quick travel uses it). When the town's
 * shared bus lands, this module re-exports it with the same names.
 */
export interface TreeEvents {
  'wish.tie': { index: number; position: [number, number, number]; at: number };
  'wish.bloom': { index: number; position: [number, number, number]; at: number };
  'closing.glow': { at: number; active: boolean };
  'ritual.tieHere': { visitor: [number, number, number]; text?: string };
}
export type TreeEventName = keyof TreeEvents;
export const EVENT_ALIASES: Record<string, TreeEventName> = { 'ceremony.glow': 'closing.glow' };

type Handler<K extends TreeEventName> = (payload: TreeEvents[K]) => void;

export function createTreeBus() {
  const handlers = new Map<TreeEventName, Set<Handler<TreeEventName>>>();
  const resolve = (name: string): TreeEventName => EVENT_ALIASES[name] ?? (name as TreeEventName);
  return {
    on<K extends TreeEventName>(name: K | 'ceremony.glow', fn: Handler<K>): () => void {
      const key = resolve(name);
      if (!handlers.has(key)) handlers.set(key, new Set());
      handlers.get(key)!.add(fn as Handler<TreeEventName>);
      return () => handlers.get(key)!.delete(fn as Handler<TreeEventName>);
    },
    emit<K extends TreeEventName>(name: K | 'ceremony.glow', payload: TreeEvents[K]) {
      handlers.get(resolve(name))?.forEach((fn) => fn(payload));
    },
  };
}
export const treeBus = createTreeBus();
