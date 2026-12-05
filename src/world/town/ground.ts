/**
 * The town's ground for each arrangement: the current town (townGround.json) and layout revision 2 (approved 5 Dec 2026,
 * townGround.proposal.json from tools/layout/rev2_proposal.py). Roads, the square, the places, the protected corridors,
 * the sound zones and the slots for the Whispering Garden and the wishing tree. The store's `ground` picks which is shown.
 */
import currentData from '../config/townGround.json';
import suggestedData from '../config/townGround.proposal.json';
import { useTown, type Variant } from './store';
import { RULES, type Corridor } from './rules';
import type { Path } from './dressing';

export interface Area { name: string; centre: [number, number]; rx: number; rz: number; hidden: boolean; elevation?: number }
/** One slot of the Whispering Garden (seat, bench, chair, lantern glow, deodar, snowy shrub); rot in degrees, 0 = facing +z. */
export interface GardenSlot { kind: string; x: number; z: number; rot?: number; [k: string]: unknown }
export interface WhisperingGardenData { name: string; centre: [number, number]; radius: [number, number]; musicAllowance: number; quietZone: boolean; slots: GardenSlot[] }
export interface WishingTreeData {
  component: string;
  slot: { id: string; x: number; z: number; height: number; crown: number };
  ring: { id: string; centre: [number, number]; r: number };
  board: { id: string; x: number; z: number; rot: number; label: string };
}
export interface SoundZone { id: string; name: string; shape: 'circle' | 'ellipse'; centre: [number, number]; r?: number; rx?: number; rz?: number; musicAllowance: number; tags: string[] }
export interface TownGroundData {
  square: { outline: [number, number][]; tree: [number, number]; bays?: { id: string; centre: [number, number]; r: number }[] };
  areas: Area[];
  paths: Path[];
  corridors?: Corridor[];
  soundZones?: SoundZone[];
  whisperingGarden?: WhisperingGardenData;
  wishingTree?: WishingTreeData;
  /** the shared stream runs through this ground (config/streamTown.json) */
  stream?: { config: string; note?: string };
}

export const GROUNDS: Record<Variant, TownGroundData> = {
  current: currentData as unknown as TownGroundData,
  suggested: suggestedData as unknown as TownGroundData,
};
/** The ground shown now (outside React). */
export const activeGround = (): TownGroundData => GROUNDS[useTown.getState().ground];
/** The ground shown now (React: re-renders when it switches). */
export const useGround = (): TownGroundData => GROUNDS[useTown((s) => s.ground)];
/** The protected view corridors of a ground (revision 2 has its own; the current town uses townRules.json). */
export const corridorsOf = (g: TownGroundData): Corridor[] => g.corridors ?? RULES.corridors;
export const areaOf = (g: TownGroundData, name: string): Area | undefined => g.areas.find((a) => a.name === name);
/** Is a point in a quiet zone (music allowance 0)? For the spatial audio: the zones come with the ground. */
export function musicAllowanceAt(g: TownGroundData, x: number, z: number): number | null {
  for (const s of g.soundZones ?? []) {
    const inside = s.shape === 'circle'
      ? Math.hypot(x - s.centre[0], z - s.centre[1]) <= (s.r ?? 0)
      : ((x - s.centre[0]) / (s.rx ?? 1)) ** 2 + ((z - s.centre[1]) / (s.rz ?? 1)) ** 2 <= 1;
    if (inside) return s.musicAllowance;
  }
  return null;
}
