/**
 * A tiny typed event bus for quick travel (no networking). The town has no shared bus yet (no src/events on this
 * branch); this one has the same shape as the tree events bus (on(name, fn) → off, emit(name, payload)), so it can be
 * swapped for the shared bus by re-exporting it here.
 *
 * Multiplayer-ready: every event carries a unique id and is delivered once per id, so the same event arriving twice
 * (echoed by a server, replayed after a reconnect) is ignored. A remote player's travel would arrive as the same two
 * events: fade their avatar out on travel.depart, in at the arrival on travel.arrive.
 */

export interface TravelEvents {
  'travel.depart': { id: string; travelId: string; who: string; to: string; from: { x: number; z: number }; at: number };
  'travel.arrive': { id: string; travelId: string; who: string; to: string; x: number; z: number; heading: number; at: number };
}
export type TravelEventName = keyof TravelEvents;
type Handler<K extends TravelEventName> = (payload: TravelEvents[K]) => void;

export function createEventBus(memory = 256) {
  const handlers = new Map<TravelEventName, Set<Handler<TravelEventName>>>();
  const seen = new Set<string>();
  const order: string[] = [];
  return {
    on<K extends TravelEventName>(name: K, fn: Handler<K>): () => void {
      if (!handlers.has(name)) handlers.set(name, new Set());
      handlers.get(name)!.add(fn as Handler<TravelEventName>);
      return () => { handlers.get(name)!.delete(fn as Handler<TravelEventName>); };
    },
    /** Delivers the event unless its id was seen already; returns whether it was delivered. */
    emit<K extends TravelEventName>(name: K, payload: TravelEvents[K]): boolean {
      if (seen.has(payload.id)) return false;
      seen.add(payload.id);
      order.push(payload.id);
      if (order.length > memory) seen.delete(order.shift()!);
      handlers.get(name)?.forEach((fn) => fn(payload));
      return true;
    },
  };
}

/** The town's travel events (one per page). */
export const travelEvents = createEventBus();
