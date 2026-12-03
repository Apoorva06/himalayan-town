/**
 * The new town's live building list (V04). Starts from src/world/config/townBuildings.json; the placement tool
 * (?town=new&edit=1) changes positions, rotations and looks here, and the scene follows without re-rendering React for
 * moves (house batches and colliders subscribe and update their matrices).
 */
import { create } from 'zustand';
import data from '../config/townBuildings.json';
import { parseTownLayout, pushHistory, type LookId, type TownBuilding, type TownLayoutFile } from './layout';

export const TOWN_FILE = data as unknown as TownLayoutFile;
export const INITIAL_BUILDINGS: TownBuilding[] = parseTownLayout(TOWN_FILE);

export type Light = 'dusk' | 'twilight' | 'night';

interface TownState {
  buildings: TownBuilding[];
  selected: string | null;
  history: TownBuilding[][];
  /** bumps when any placement changes (cheap change signal for non-React listeners) */
  version: number;
  light: Light;
  /** the town is shown once its models and venues are in and every shader is compiled (one pass, no hitches later) */
  revealed: boolean;
  select: (id: string | null) => void;
  /** Changes one building; history = true records an undo step first (once per gesture). */
  update: (id: string, patch: Partial<Pick<TownBuilding, 'x' | 'z' | 'rotationY' | 'look'>>, history?: boolean) => void;
  checkpoint: () => void;
  undo: () => void;
  setLight: (l: Light) => void;
}

export const useTown = create<TownState>((set) => ({
  buildings: INITIAL_BUILDINGS,
  selected: null,
  history: [],
  version: 0,
  light: 'dusk',
  revealed: false,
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
}));

export const buildingById = (id: string): TownBuilding | undefined => useTown.getState().buildings.find((b) => b.id === id);

/** A key that changes only when the house groups change (a model or a look), not on moves. */
export const houseGroupKey = (s: TownState): string =>
  s.buildings.filter((b) => b.kind === 'house').map((b) => `${b.id}:${b.model}:${b.look ?? ''}`).join('|');

export type { LookId };
