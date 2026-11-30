export type Phase = 'A' | 'B' | 'C' | 'D';
export type Vec2 = { x: number; z: number };
export type Bounds = { kind: 'circle'; r: number } | { kind: 'polygon'; points: Vec2[] };

export interface Location {
  id: string;
  name: string;
  position: Vec2;
  elevation: number; // metres; the ground is flat until W01
  orientation: number; // radians; 0 faces +z
  bounds: Bounds;
  pathNodes: string[]; // filled by the route graph (W02)
  activityIds: string[];
  soundZone: string;
  visibility: 'public' | 'hidden';
  phase: Phase;
  status: 'built' | 'placeholder' | 'reserved';
  /** "You are at" text. Locations without it are not announced yet. */
  readout?: { name: string; x: number; z: number; r: number };
  /** Floating 3D label; comingSoon adds "(coming)". */
  label?: { text: string; position: [number, number, number]; comingSoon?: boolean };
}

export interface RouteNode { id: string; position: Vec2; locationId?: string }
export interface RouteEdge { a: string; b: string; kind: 'main' | 'secondary' | 'trail'; stepFree: boolean }

export interface SoundZone {
  id: string;
  beds: string[];
  musicAllowance: number; // 0..1 share of main-stage music
  priority: number;
  quiet: boolean;
}

export interface Activity {
  id: string; venueId: string; type: string;
  status: 'scheduled' | 'open' | 'live' | 'full' | 'closed';
  capacity?: number; participationMode: 'watch' | 'join' | 'queue';
  host?: string; start?: string; end?: string; demo: boolean;
}

export interface AssetEntry {
  id: string; file: string; kind: 'model' | 'texture' | 'audio' | 'font' | 'hdri';
  source: string; author: string;
  license: 'CC0-1.0' | 'CC-BY-4.0' | 'OFL-1.1' | 'own-work' | 'mixamo-adobe-terms' | 'pixabay-content-license';
  attributionText?: string; modifications?: string; addedOn: string;
  budget?: string; // budget class in tools/audit/budgets.json
}
