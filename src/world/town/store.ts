/**
 * The new town's live building list (V04). Starts from src/world/config/townBuildings.json; the placement tool
 * (?town=new&edit=1) changes positions, rotations and looks here, and the scene follows without re-rendering React for
 * moves (house batches and colliders subscribe and update their matrices).
 */
import { create } from 'zustand';
import data from '../config/townBuildings.json';
import proposalData from '../config/townBuildings.proposal.json';
import { parseTownLayout, pushHistory, type LookId, type TownBuilding, type TownLayoutFile } from './layout';

export const TOWN_FILE = data as unknown as TownLayoutFile;
export const INITIAL_BUILDINGS: TownBuilding[] = parseTownLayout(TOWN_FILE);
/** The suggested arrangement (townBuildings.proposal.json): shown on request, never written over townBuildings.json. */
export const PROPOSAL_FILE = proposalData as unknown as TownLayoutFile;
export const SUGGESTED_BUILDINGS: TownBuilding[] = parseTownLayout(PROPOSAL_FILE);
export type Variant = 'current' | 'suggested';

export type Light = 'dusk' | 'twilight' | 'night';

interface TownState {
  buildings: TownBuilding[];
  selected: string | null;
  history: TownBuilding[][];
  /** bumps when any placement changes (cheap change signal for non-React listeners) */
  version: number;
  light: Light;
  /** which arrangement is shown: the current town (what Save writes) or the suggested one (read only until "Use suggested") */
  variant: Variant;
  /** which ground (roads, square, places, slots) is shown: follows the arrangement, and stays 'suggested' after "Use suggested" */
  ground: Variant;
  /** the current town's buildings kept aside while the suggested one is shown */
  stashed: TownBuilding[] | null;
  /** the town is shown once its models and venues are in and every shader is compiled (one pass, no hitches later) */
  revealed: boolean;
  /** far venues still being prepared after the reveal (load time L2): the HUD says "still lighting distant lanterns…" */
  distantPending: number;
  select: (id: string | null) => void;
  /** Changes one building; history = true records an undo step first (once per gesture). */
  update: (id: string, patch: Partial<Pick<TownBuilding, 'x' | 'z' | 'rotationY' | 'look'>>, history?: boolean) => void;
  checkpoint: () => void;
  undo: () => void;
  setLight: (l: Light) => void;
  /** Shows the current town or the suggested arrangement (the current one, with its edits, is kept and comes back). */
  setVariant: (v: Variant) => void;
  /** Makes the suggested arrangement the current town (one undo step); Save then writes it. */
  useSuggested: () => void;
}

export const useTown = create<TownState>((set) => ({
  buildings: INITIAL_BUILDINGS,
  selected: null,
  history: [],
  version: 0,
  light: 'dusk',
  revealed: false,
  distantPending: 0,
  select: (id) => set({ selected: id }),
  update: (id, patch, history = false) => set((s) => ({
    history: history ? pushHistory(s.history, s.buildings) : s.history,
    buildings: s.buildings.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    version: s.version + 1,
  })),
  checkpoint: () => set((s) => ({ history: pushHistory(s.history, s.buildings) })),
  undo: () => set((s) => (s.history.length
    ? { buildings: s.history[s.history.length - 1], history: s.history.slice(0, -1), version: s.version + 1 }
    : s)),
  setLight: (light) => set({ light }),
  variant: 'current',
  ground: 'current',
  stashed: null,
  setVariant: (v) => set((s) => {
    if (v === s.variant) return s;
    if (v === 'suggested') return { variant: v, ground: v, stashed: s.buildings, buildings: SUGGESTED_BUILDINGS.map((b) => ({ ...b })), version: s.version + 1, selected: null };
    return { variant: v, ground: v, buildings: s.stashed ?? s.buildings, stashed: null, version: s.version + 1, selected: null };
  }),
  useSuggested: () => set((s) => {
    const current = s.stashed ?? s.buildings;
    return { variant: 'current', ground: 'suggested', stashed: null, history: pushHistory(s.history, current), buildings: SUGGESTED_BUILDINGS.map((b) => ({ ...b })), version: s.version + 1 };
  }),
}));

export const buildingById = (id: string): TownBuilding | undefined => useTown.getState().buildings.find((b) => b.id === id);

/** A key that changes only when the house groups change (a model or a look), not on moves. */
export const houseGroupKey = (s: TownState): string =>
  s.buildings.filter((b) => b.kind === 'house').map((b) => `${b.id}:${b.model}:${b.look ?? ''}`).join('|');

export type { LookId };
