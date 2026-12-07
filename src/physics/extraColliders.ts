/**
 * Colliders that places outside the venue adapters bring into the town's collision world (the bonfire clearings first):
 * a small registry the town's collision rebuild reads, so walking, the camera's solids and the walking-help map all see
 * them through the one shared world. Providers are plain data; registering or removing one asks for a rebuild.
 */
import type { Circle, OrientedBox } from './collision';

export interface ExtraColliders { boxes: OrientedBox[]; circles: Circle[] }
const providers = new Map<string, ExtraColliders>();
const listeners = new Set<() => void>();

export function setExtraColliders(id: string, c: ExtraColliders | null): void {
  if (c) providers.set(id, c); else providers.delete(id);
  listeners.forEach((f) => f());
}
export function extraColliders(): ExtraColliders {
  const out: ExtraColliders = { boxes: [], circles: [] };
  for (const c of providers.values()) { out.boxes.push(...c.boxes); out.circles.push(...c.circles); }
  return out;
}
export function onExtraColliders(fn: () => void): () => void { listeners.add(fn); return () => listeners.delete(fn); }
