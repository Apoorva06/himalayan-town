import cafe from './config/internationalCafe.json';

/**
 * Closable areas: places a host can close so people gather elsewhere (first use: the International café's balcony).
 * Plain module state, outside React, so collision and drawing read it every frame without re-rendering.
 * In the walkable prototype there is one player, so the control is a demo switch; later only authorised hosts can use it.
 *
 * Only areas listed in CLOSABLE can be closed. The piano is deliberately not on the list: it is never closed.
 */
export const CLOSABLE: readonly string[] = cafe.host.closable;
export const NOT_CLOSABLE: readonly string[] = cafe.host.notClosable;

const closed = new Set<string>();
const listeners = new Set<() => void>();

export const isClosed = (id: string): boolean => closed.has(id);

/** Returns false (and changes nothing) for an area that cannot be closed. */
export function setAreaClosed(id: string, value: boolean): boolean {
  if (!CLOSABLE.includes(id)) return false;
  if (value === closed.has(id)) return true;
  if (value) closed.add(id); else closed.delete(id);
  listeners.forEach((l) => l());
  return true;
}

export function onAreasChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Test helper: everything open again. */
export function resetAreas(): void {
  closed.clear();
  listeners.forEach((l) => l());
}
