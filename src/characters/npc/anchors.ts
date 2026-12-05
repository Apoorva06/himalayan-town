// Anchor resolution: an NPC's place comes from the venue's own exported data (counter, seats, stations, nav
// targets), in the venue's NATIVE frame (where the venue was built). The town carries each venue from its native pose
// to its layout spot (venueDelta), and NPCs ride along the same way. Pure: venue data is passed in.
export interface AnchorSpec {
  /** a venue id (mountain_table, international_cafe, chitthi_ghar, fortune_cabin, kashmiri_hall), or 'building' / 'town' */
  venue: string
  /** dotted path into the venue's data: 'anchors.CHAI_MAKER', 'writer', 'anchors.tarot_room.reader_seat', 'targets.samovar' */
  ref?: string
  /** for venue 'building': the town building id (the NPC stands in that building's frame) */
  building?: string
  /** metres in the venue's local frame (x, z), added to the anchor */
  offset?: [number, number]
  /** facing in the venue's local frame (degrees, 0 = +z); a seat's own faceDeg is used when this is absent */
  faceDeg?: number
  /** feet height above the venue's floor at the anchor (stand), or the seat top (chair) */
  y?: number
  pose?: 'stand' | 'chair' | 'floor' | 'hover'
  /** a raised floor under the anchor (a takht, a platform), metres above the venue floor */
  floor?: number
}

/** What a venue offers for anchors: its data, how its local frame maps to its native world frame, and its floor. */
export interface VenueAnchors {
  data: unknown
  /** local (x, z) -> native world (x, z) */
  toWorld: (x: number, z: number) => { x: number; z: number }
  /** rotation of the local frame in the native world (degrees, about +y; same sense as three's rotation.y) */
  rotDeg: number
  floorY?: number
}

/** y: feet (stand), seat top (chair) or hover height; floor: the floor under the anchor */
export interface ResolvedAnchor { frame: string; x: number; y: number; z: number; floor: number; yawDeg: number; pose: NonNullable<AnchorSpec['pose']> }

/** Value at a dotted path ('a.b.c'); keys may contain spaces. */
export function atPath(data: unknown, path: string): unknown {
  let v: unknown = data
  for (const k of path.split('.')) { if (v === null || typeof v !== 'object') return undefined; v = (v as Record<string, unknown>)[k] }
  return v
}

/** Reads a point from [x, z], {x, z}, {x, y, z, faceDeg} or a seat-like object. */
export function pointOf(v: unknown): { x: number; z: number; y?: number; faceDeg?: number } | null {
  if (Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number') return { x: v[0], z: v[1] }
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if (typeof o.x === 'number' && typeof o.z === 'number') return { x: o.x, z: o.z, y: typeof o.y === 'number' ? o.y : undefined, faceDeg: typeof o.faceDeg === 'number' ? o.faceDeg : typeof o.facing === 'number' ? o.facing : undefined }
  }
  return null
}

/** Resolve one anchor to a native-frame position; null when the venue or the ref is missing (the NPC is skipped). */
export function resolveAnchor(spec: AnchorSpec, venues: Record<string, VenueAnchors | undefined>): ResolvedAnchor | null {
  const pose = spec.pose ?? 'stand'
  if (spec.venue === 'town') {
    const [x, z] = spec.offset ?? [0, 0]
    return { frame: 'town', x, y: spec.y ?? 0, z, floor: 0, yawDeg: spec.faceDeg ?? 0, pose }
  }
  const v = venues[spec.venue]
  if (!v) return null
  const p = spec.ref ? pointOf(atPath(v.data, spec.ref)) : { x: 0, z: 0 }
  if (!p) return null
  const [ox, oz] = spec.offset ?? [0, 0]
  const w = v.toWorld(p.x + ox, p.z + oz)
  const face = spec.faceDeg ?? p.faceDeg ?? 0
  const y = spec.y ?? (pose === 'chair' && p.y !== undefined ? p.y : spec.floor ?? 0)
  return { frame: spec.venue === 'building' ? `building:${spec.building}` : spec.venue, x: w.x, y: (v.floorY ?? 0) + y, z: w.z, floor: (v.floorY ?? 0) + (spec.floor ?? 0), yawDeg: face + v.rotDeg, pose }
}
