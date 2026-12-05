import data from './stream.json';

/**
 * The shared town stream (S01): pure data, typed. Geometry and rules live in src/world/stream/.
 * Sides: 'village' is the cafe and village bank, 'forest' the explorers' side (reached only over the bridge).
 */
export type Character = 'waterfall_far' | 'rocky' | 'spring_pool' | 'cafe' | 'calm' | 'cascade';
export type Side = 'village' | 'forest';
export type Pt = [number, number];

export interface StreamPoint {
  x: number; z: number; width: number; level: number; character: Character;
  /** bank-top (ground) level beside the water; groundForest overrides it on the forest side */
  ground: number; groundForest?: number;
  bankRun?: Partial<Record<Side, number>>;
  /** bed depth below the water at the centre, metres (default from defaults.bedDepth and the character) */
  bed?: number;
}
export interface CafeBank { x: number; z0: number; z1: number; topLevel: number; blend: number }
export interface RetainingWall { id: string; side: Side; from: number; to: number; top: number }
export interface Bridge { id: string; x0: number; x1: number; z: number; width: number; deck: number; railHeight: number; style: string; sag: number }
export interface Sign { id: string; x: number; z: number; y: number; yaw: number; tilt: number; width: number; height: number; en: string; hi: string; font: string }
export interface PathDef { id: string; width: number; points: Pt[] }
export interface Hill { x: number; z: number; r: number; h: number }
export interface Lantern { id: string; x: number; z: number; kind: string }
export interface Seat { id: string; kind: 'rock'; x: number; z: number; r: number; h: number; area: string }
export interface Outcrop { id: string; x: number; z: number; r: number; h: number }
export interface IceEdge { id: string; side: Side; from: number; to: number; reach: number }
export interface Mirror { id: string; from: number; to: number; tiers: ('low' | 'high')[]; resolution: Partial<Record<'low' | 'high', number>>;
  /** the mirror only re-renders when the camera is this close (metres) */ maxDistance?: number }
export interface SoundSource { id: string; file: string; u: number; radius: number; gain: number }
export interface MistRange { from: number; to: number; density: number }
export interface VegetationSlot { id: string; species: string; x: number; z: number; scale: number; note?: string }
export interface CafeStandIn {
  building: { x0: number; x1: number; z0: number; z1: number; wall: number; height: number };
  deck: { x0: number; x1: number; z0: number; z1: number; level: number };
  deckSeats: Pt[]; bayU: number; bayV: number[]; bayLedgeU: number[]; bayGlassV: number[];
  /** screen shrubs north of the bridge: x, z, radius */
  screen: [number, number, number][];
  viewRules: { bankMaxNearBridge: number; bankBandZ: Pt; signAboveDeck: number; signFaceTowards: Pt; lowPlantingCorner: [number, number, number] };
  eye: number; sill: number; ledge: number; toe: number; nearEdge: number; wide: number; shore: Pt[]; viewWater: number;
}

export interface StreamConfig {
  defaults: { bankRun: Record<Side, number>; bedDepth: number; sampleStep: number; farStep: number };
  points: StreamPoint[];
  cafeBank: CafeBank;
  retainingWalls: RetainingWall[];
  bridge: Bridge;
  sign: Sign;
  paths: PathDef[];
  steps: { id: string; points: Pt[]; width: number; footprints: number };
  hills: Hill[];
  lanterns: Lantern[];
  seats: Seat[];
  outcrops: Outcrop[];
  iceEdges: IceEdge[];
  cascadeSteps: { edges: number[]; plungePool: number };
  reflection_spot: { id: string; x: number; z: number; y: number; radius: number; section: Character };
  ritual_space: { id: string; x: number; z: number; r: number; edge: Pt; seats: string[]; people: number;
    /** flat kneeling stone reaching over the still water */
    ledge: { x: number; z: number; yaw: number; w: number; d: number; y: number } };
  mirrors: Mirror[];
  sounds: SoundSource[];
  mist: MistRange[];
  waterfall: { id: string; x: number; z: number; top: number; foot: number; width: number; yaw: number };
  vegetation_slots: VegetationSlot[];
  cafe: CafeStandIn;
}

export const STREAM_CONFIG = data as unknown as StreamConfig;
