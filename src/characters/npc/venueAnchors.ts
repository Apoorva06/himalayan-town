// The venues' exported anchor data, read from their own configs (read-only), in the shape resolveAnchor() takes.
import { MT, toWorld as mtWorld } from '../../world/config/mountainTable'
import { IC, toWorld as icWorld } from '../../world/config/internationalCafe'
import { CG, ROT_Y as CG_ROT, place as cgPlace, toWorld as cgWorld } from '../../world/config/chitthiGhar'
import { HOF, ROT_Y as HOF_ROT, toWorld as hofWorld } from '../../world/config/houseOfFortune'
import type { VenueAnchors } from './anchors'

const deg = (r: number) => (r * 180) / Math.PI

/** Static venues (their configs ship with the code). The Kashmiri hall's data is fetched (public/assets/venues). */
export function staticVenueAnchors(): Record<string, VenueAnchors> {
  return {
    mountain_table: { data: MT, toWorld: mtWorld, rotDeg: 0, floorY: MT.elevation ?? 0 },
    international_cafe: { data: IC, toWorld: icWorld, rotDeg: 0 },
    // its seats and writer are in interior coordinates (from the inner corner): place() makes them local
    chitthi_ghar: { data: CG, toWorld: (x, z) => { const p = cgPlace(x, z); return cgWorld(p.x, p.z) }, rotDeg: deg(CG_ROT) },
    fortune_cabin: { data: HOF, toWorld: (x, z) => hofWorld(x, z), rotDeg: deg(HOF_ROT) },
  }
}

/** The hall's nav data is in Blender's frame (x, y on the floor): three.js z = -y (src/world/town/kashmiri.tsx). */
export const kashmiriToWorld = (x: number, y: number) => ({ x, z: -y })

let kashmiri: Promise<VenueAnchors | undefined> | null = null
/** The Kashmiri hall: its nav targets are in the hall's native frame already. */
export function kashmiriAnchors(): Promise<VenueAnchors | undefined> {
  kashmiri ??= fetch(`${import.meta.env.BASE_URL}assets/venues/kashmiri/venue.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j ? { data: j.nav, toWorld: kashmiriToWorld, rotDeg: 0 } : undefined))
    .catch(() => undefined)
  return kashmiri
}
