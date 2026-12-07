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

/**
 * Multiplayer speed rule (S01 `acceptMove`: a move may cover at most MAX_SPEED x 1.5 x dt + 0.5 m) and quick travel: a
 * jump is acceptable only when it follows this visitor's own `travel.depart` and lands on that travel's arrival
 * (`travel.arrive`), within a short window. Pure, for the server and the tests.
 */
export const SPEED_RULE = { maxSpeed: 8, slack: 1.5, extra: 0.5, windowMs: 6000, landingM: 1.0 };
export function moveAllowed(
  prev: { x: number; z: number; t: number }, next: { x: number; z: number; t: number },
  travel?: { depart: TravelEvents['travel.depart']; arrive?: TravelEvents['travel.arrive'] },
): boolean {
  const dt = Math.max((next.t - prev.t) / 1000, 1 / 20);
  if (Math.hypot(next.x - prev.x, next.z - prev.z) <= SPEED_RULE.maxSpeed * SPEED_RULE.slack * dt + SPEED_RULE.extra) return true;
  if (!travel?.arrive || travel.arrive.travelId !== travel.depart.travelId || travel.arrive.who !== travel.depart.who) return false;
  if (next.t - travel.depart.at > SPEED_RULE.windowMs) return false;
  return Math.hypot(next.x - travel.arrive.x, next.z - travel.arrive.z) <= SPEED_RULE.landingM;
}
