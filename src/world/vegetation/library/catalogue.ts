/**
 * Shared Himalayan vegetation library: the generated catalogue (tools/vegetation/build.py) and pure helpers.
 * One library for the whole town; venues and the town loader place items by id ("deodar_mature_a").
 */
import catalogueFile from '../../config/vegetation/catalogue.json';
import settingsFile from '../../config/vegetation/settings.json';
import reviewFile from '../../config/vegetation/review.json';

export interface VegItem {
  id: string; variant: string; nodes: string[]; triangles: number[]; drawCalls: number[]; height: number; radius: number;
  age: string; archetype: string; cards: number;
}
export interface VegSpecies {
  round: number; label: string; latin: string; note: string; archetype: string; impostor: boolean; lod: [number, number];
  file: string; rawBytes: number; bytes: number | null; materials: Record<string, { set: string | null; tint: string }>; items: VegItem[];
}
export interface VegCatalogue { atlas: { size: number; grid: number; cells: string[]; file: string }; species: Record<string, VegSpecies> }
export type ReviewStatus = 'READY_FOR_REVIEW' | 'approved' | 'rejected';

export const VEG_CATALOGUE = catalogueFile as unknown as VegCatalogue;
export const VEG_SETTINGS = settingsFile;
export const VEG_REVIEW = reviewFile.items as Record<string, ReviewStatus>;

/** Species id of an item id ("deodar_mature_a" -> "deodar"). Species ids never contain an underscore. */
export function speciesOf(itemId: string): string {
  return itemId.split('_')[0];
}

export function findItem(itemId: string): { species: VegSpecies; item: VegItem } | null {
  const species = VEG_CATALOGUE.species[speciesOf(itemId)];
  const item = species?.items.find((i) => i.id === itemId);
  return species && item ? { species, item } : null;
}

/** Items of one review round, in catalogue order. */
export function itemsOfRound(round: number, catalogue: VegCatalogue = VEG_CATALOGUE): string[] {
  return Object.values(catalogue.species).filter((s) => s.round === round).flatMap((s) => s.items.map((i) => i.id));
}

/** Review rounds. Round 0 holds hero specimens built for landmarks (the square's Christmas fir and wishing cherry): not a round. */
export function roundsOf(catalogue: VegCatalogue = VEG_CATALOGUE): number[] {
  return [...new Set(Object.values(catalogue.species).map((s) => s.round))].filter((r) => r > 0).sort();
}

export function statusOf(itemId: string, review: Record<string, ReviewStatus> = VEG_REVIEW): ReviewStatus {
  return review[itemId] ?? 'READY_FOR_REVIEW';
}
