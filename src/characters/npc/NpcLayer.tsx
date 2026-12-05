// The venue NPCs in the town, behind a flag (?town=new&npcs=1; dev and preview only until approved). Each NPC is
// placed from its venue's exported anchors in the venue's native frame and carried to the venue's live layout spot
// exactly like the venue itself (venueDelta). Ambient only: nothing is networked; the clock is shared per session
// (startAt = page load) so a future server can hand every client the same startAt.
import { Suspense, useEffect, useState } from 'react'
import { AnimHub } from '../../anim/AnimHub'
import { townScheduler } from '../../anim/town'
import { PARAMS } from '../../app/testMode'
import { useSettings } from '../../app/settings/store'
import { venueDelta } from '../../world/town/layout'
import { buildingById, useTown } from '../../world/town/store'
import { useGround } from '../../world/town/ground'
import { loadVenue } from '../../world/town/venues'
import type { Quality } from '../../app/settings/sanitise'
import { resolveAnchor, type ResolvedAnchor, type VenueAnchors } from './anchors'
import { NPC_CONFIG, type NpcDef } from './config'
import { NpcView } from './NpcView'
import { kashmiriAnchors, staticVenueAnchors } from './venueAnchors'

const START = Date.now() / 1000
const clock = () => Date.now() / 1000 - START

/** Hide NPCs beyond this distance (m); the scheduler freezes their animation well before that. */
export const NPC_HIDE: Record<Quality, number> = { high: 90, medium: 70, low: 45 }

/** Where each NPC stands in the town now (venue native frame -> layout spot), or null if its venue is missing. */
async function placements(squareTree: [number, number]): Promise<{ def: NpcDef; at: ResolvedAnchor }[]> {
  const venues: Record<string, VenueAnchors | undefined> = { ...staticVenueAnchors(), kashmiri_hall: await kashmiriAnchors(), square: { data: { tree: squareTree }, toWorld: (x, z) => ({ x, z }), rotDeg: 0 } }
  const out: { def: NpcDef; at: ResolvedAnchor }[] = []
  for (const def of NPC_CONFIG.npcs) {
    const a = def.anchor
    let v = venues
    if (a.venue === 'building') {
      const b = buildingById(a.building ?? '')
      if (!b) continue
      const r = (b.rotationY * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
      v = { ...venues, building: { data: {}, toWorld: (x, z) => ({ x: b.x + x * c + z * s, z: b.z - x * s + z * c }), rotDeg: b.rotationY } }
    }
    const at = resolveAnchor(a, v)
    if (!at) continue
    // carried with the venue: native frame -> its spot in the live layout
    const building = a.venue === 'building' || a.venue === 'square' || a.venue === 'town' ? null : useTown.getState().buildings.find((b) => b.venue === a.venue)
    if (building) {
      const venue = await loadVenue(a.venue)
      if (!venue) continue
      const d = venueDelta(venue.colliders.native, building)
      const p = d.apply(at.x, at.z)
      out.push({ def, at: { ...at, x: p.x, z: p.z, yawDeg: at.yawDeg + d.yawDeg } })
    } else out.push({ def, at })
  }
  return out
}

export default function NpcLayer() {
  const g = useGround()
  const version = useTown((s) => s.version)
  const [list, setList] = useState<{ def: NpcDef; at: ResolvedAnchor }[]>([])
  const settingsQuality = useSettings((s) => s.quality)
  const tier = PARAMS.get('tier') as Quality | null
  const quality: Quality = tier === 'low' || tier === 'high' || tier === 'medium' ? tier : settingsQuality
  useEffect(() => { let live = true; placements(g.square.tree).then((l) => { if (live) setList(l) }); return () => { live = false } }, [g, version])
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__npcs = { count: () => list.length, list: () => list.map((l) => ({ id: l.def.id, ...l.at })), stats: () => ({ ...townScheduler.stats }) }
  }, [list])
  return (
    <>
      <AnimHub quality={quality} />
      {list.map(({ def, at }) => <Suspense key={def.id} fallback={null}><NpcView def={def} at={at} clock={clock} hideBeyond={NPC_HIDE[quality]} /></Suspense>)}
    </>
  )
}
