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
import { EventBus, townBus } from '../../events/bus';

export type TreeEventName = keyof TreeEvents;
export const EVENT_ALIASES: Record<string, TreeEventName> = { 'ceremony.glow': 'closing.glow' };

type Handler<K extends TreeEventName> = (payload: TreeEvents[K]) => void;

/**
 * A typed view of an EventBus (the town's shared `townBus` by default, src/events/bus.ts): wish.tie, wish.bloom and
 * closing.glow go out as town events (sound and animation react to them; the position goes in `pos`, the details in
 * `data`), so the trees and the rest of the town share one bus. The alias ceremony.glow → closing.glow is the town's own.
 */
export function createTreeBus(bus: EventBus = new EventBus()) {
  return {
    on<K extends TreeEventName>(name: K | 'ceremony.glow', fn: Handler<K>): () => void {
      return bus.on(EVENT_ALIASES[name] ?? name, (e) => fn(e.data as TreeEvents[K]));
    },
    emit<K extends TreeEventName>(name: K | 'ceremony.glow', payload: TreeEvents[K]) {
      const p = (payload as { position?: [number, number, number]; visitor?: [number, number, number] }).position
        ?? (payload as { visitor?: [number, number, number] }).visitor;
      bus.emit(EVENT_ALIASES[name] ?? name, { pos: p ? { x: p[0], y: p[1], z: p[2] } : undefined, origin: 'local', data: payload });
    },
  };
}
export const treeBus = createTreeBus(townBus);
