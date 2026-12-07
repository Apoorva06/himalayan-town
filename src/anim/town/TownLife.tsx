// ?town=new&anim=town: venue life in the new town. Finds each venue's group (venue-<id>, which carries the venue's own
// frame to its town spot), binds the approved animations to what the venue already draws (src/world/config/anim/
// venues.json), and adds overlays (steam, smoke, embers, incense, the diya flame) as children of that group, in the
// venue's own coordinates. No lights are added or changed. Reversible: toggle an item off and its binding is undone.
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { create } from 'zustand'
import { useSettings } from '../../app/settings/store'
import config from '../../world/config/anim/venues.json'
import { AnimHub } from '../AnimHub'
import { Drift } from '../life/Drift'
import { preset } from '../ambient'
import { QUALITY_ANIM } from '../scheduler'
import { driftMaterial, flameMaterial, steamGeometry } from '../shaders'
import { findCups, type CupFind } from './select'
import { Swags } from './Swags'
import type { SwagPath } from './swag'
import { useTown } from '../../world/town/store'
import { useOccupancy } from './occupancy'
import { useAnimTask } from '../ambient'
import type { AnimTask } from '../scheduler'
import { activeVoices, mixInfo, applyStoredAudioSettings, bridgeEvents, buildSoundscape, preloadVenueSounds, townAudio, unlockOnGesture, type VenuePlace } from './TownSound'
import { bindBell, bindCat, bindMithu, bindPatch, type BindResult, type PatchItem } from './binders'

export interface VenueItem extends Partial<PatchItem> {
  id: string; label: string; kind: 'sway' | 'flicker' | 'twinkle' | 'drift' | 'roofSmoke' | 'flame' | 'bell' | 'cat' | 'mithu' | 'cupSteam' | 'swag'
  find?: CupFind
  preset?: string; at?: [number, number, number]; atXZ?: [number, number]; anchor?: string; offset?: [number, number, number]
  size?: [number, number]; object?: string; event?: string
  paths?: SwagPath[]; ampDeg?: number; glow?: number[][]
}
/** `groups`: places that are not one venue group (the six shops, the road lanterns): every scene object whose name
 *  matches, bound together through one stand-in group (world frame). */
export const VENUES = (config as unknown as { venues: Record<string, { title: string; groups?: string; items: VenueItem[] }> }).venues

/** A stand-in group whose traverse walks several real groups (world frame: matrixWorld stays identity). */
function isAncestor(a: THREE.Object3D, o: THREE.Object3D): boolean { for (let q: THREE.Object3D | null = o; q; q = q.parent) if (q === a) return true; return false }

function multiGroup(parts: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group()
  g.name = 'multi'
  g.traverse = (fn) => { for (const p of parts) p.traverse(fn) }
  g.userData.parts = parts
  return g
}

type Status = 'waiting' | 'bound' | 'missing' | 'off'
interface LifeStore {
  off: Record<string, boolean>
  status: Record<string, { s: Status; found?: number; note?: string }>
  toggle: (key: string) => void
  setVenue: (venue: string, on: boolean) => void
  report: (key: string, s: Status, found?: number, note?: string) => void
}
export const useTownLife = create<LifeStore>((set) => ({
  off: {},
  status: {},
  toggle: (key) => set((st) => ({ off: { ...st.off, [key]: !st.off[key] } })),
  setVenue: (venue, on) => set((st) => ({ off: { ...st.off, ...Object.fromEntries(VENUES[venue].items.map((i) => [`${venue}/${i.id}`, !on])) } })),
  report: (key, s, found, note) => set((st) => ({ status: { ...st.status, [key]: { s, found, note } } })),
}))
;(window as unknown as { __townLife: unknown }).__townLife = useTownLife

/** Imperative items: bind once the venue's parts exist (venues load their models after the group appears). */
function Binder({ venue, venueId, item }: { venue: THREE.Group; venueId: string; item: VenueItem }) {
  const key = `${venueId}/${item.id}`
  const report = useTownLife((s) => s.report)
  useEffect(() => {
    let result: BindResult | null = null, tries = 0
    const attempt = () => {
      tries++
      const r = item.kind === 'bell' ? bindBell(venue, item.object!, item.event!)
        : item.kind === 'cat' ? bindCat(venue)
        : item.kind === 'mithu' ? bindMithu(venue)
        : bindPatch(venue, item as PatchItem)
      if (r.found > 0) { result = r; report(key, 'bound', r.found); return true }
      if (tries >= 40) { report(key, 'missing', 0, r.note ?? 'nothing in this venue matches the selection'); return true }
      return false
    }
    report(key, 'waiting')
    const id = attempt() ? 0 : window.setInterval(() => { if (attempt()) window.clearInterval(id) }, 1500)
    return () => { window.clearInterval(id); result?.cleanup(); report(key, 'off') }
  }, [venue, venueId, item, key, report])
  return null
}

/** A point in the venue's frame: `at`, or a named anchor object plus an offset, or the roof found by a ray. */
function useVenuePoint(venue: THREE.Group, item: VenueItem): [number, number, number] | null {
  const [p, setP] = useState<[number, number, number] | null>(item.at ?? null)
  useEffect(() => {
    if (item.at) return
    let tries = 0
    const find = () => {
      tries++
      venue.updateMatrixWorld(true)
      const inv = venue.matrixWorld.clone().invert()
      if (item.anchor) {
        const a = venue.getObjectByName(item.anchor)
        if (!a) return tries > 40
        const w = a.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv)
        const o = item.offset ?? [0, 0, 0]
        setP([w.x + o[0], w.y + o[1], w.z + o[2]])
        return true
      }
      if (item.atXZ) { // the roof above a point: cast down onto the venue's own meshes
        const from = new THREE.Vector3(item.atXZ[0], 40, item.atXZ[1]).applyMatrix4(venue.matrixWorld)
        const ray = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0))
        const meshes: THREE.Object3D[] = []
        venue.traverse((o) => { if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && o.visible) meshes.push(o) })
        const hit = ray.intersectObjects(meshes, false)[0]
        if (!hit) return tries > 40
        const l = hit.point.clone().applyMatrix4(inv)
        setP([l.x, l.y + 0.15, l.z])
        return true
      }
      return true
    }
    if (find()) return
    const id = window.setInterval(() => { if (find()) window.clearInterval(id) }, 1500)
    return () => window.clearInterval(id)
  }, [venue, item])
  return p
}

function Overlay({ venue, venueId, item }: { venue: THREE.Group; venueId: string; item: VenueItem }) {
  const quality = useSettings((s) => s.quality)
  const p = useVenuePoint(venue, item)
  const report = useTownLife((s) => s.report)
  const key = `${venueId}/${item.id}`
  useEffect(() => { report(key, p ? 'bound' : 'waiting', p ? 1 : 0); return () => report(key, 'off') }, [p, key, report])
  const flame = useMemo(() => (item.kind === 'flame' ? flameMaterial(3.7) : null), [item.kind])
  const geo = useMemo(() => (item.size ? new THREE.PlaneGeometry(item.size[0], item.size[1], 1, 4).translate(0, item.size[1] / 2, 0) : null), [item.size])
  if (!p) return null
  if (item.kind === 'flame' && flame && geo) {
    return <group position={p}><mesh geometry={geo} material={flame} /><mesh geometry={geo} material={flame} rotation={[0, Math.PI / 2, 0]} /></group>
  }
  return <Drift presetName={item.preset!} quality={quality} position={p} seed={item.id.length * 7 + venueId.length} />
}

/** Steam over every cup the venue draws (found from its own meshes): one shared particle system, one draw call,
 *  each cup on its own rhythm, fading out with distance (LOD); fewer particles per cup on the low tier. */
function CupSteam({ venue, venueId, item }: { venue: THREE.Group; venueId: string; item: VenueItem }) {
  const quality = useSettings((s) => s.quality)
  const report = useTownLife((s) => s.report)
  const key = `${venueId}/${item.id}`
  const [cups, setCups] = useState<[number, number, number][] | null>(null)
  useEffect(() => {
    let tries = 0
    const find = () => {
      tries++
      const c = findCups(venue, item.find!)
      if (c.length) { setCups(c); report(key, 'bound', c.length); return true }
      if (tries > 40) { report(key, 'missing', 0, 'no cups found'); return true }
      return false
    }
    report(key, 'waiting')
    if (find()) return () => report(key, 'off')
    const id = window.setInterval(() => { if (find()) window.clearInterval(id) }, 1500)
    return () => { window.clearInterval(id); report(key, 'off') }
  }, [venue, item, key, report])
  const per = Math.max(2, Math.round(6 * QUALITY_ANIM[quality].counts))
  const def = preset(item.preset ?? 'steam.chai', 'drift')
  const geo = useMemo(() => (cups ? steamGeometry(cups, per, def.spread, item.id.length) : null), [cups, per, def, item.id])
  const mat = useMemo(() => driftMaterial(def, true, 22), [def])
  const height = useThree((s) => s.size.height), dpr = useThree((s) => s.viewport.dpr), camera = useThree((s) => s.camera)
  useEffect(() => { mat.uniforms.uScale.value = (height * dpr) / (2 * Math.tan((((camera as THREE.PerspectiveCamera).fov ?? 50) * Math.PI) / 360)) }, [height, dpr, camera, mat])
  useEffect(() => () => { geo?.dispose() }, [geo])
  useEffect(() => () => mat.dispose(), [mat])
  return geo ? <points geometry={geo} material={mat} /> : null
}

function SwagItem({ venueId, item }: { venueId: string; item: VenueItem }) {
  const report = useTownLife((s) => s.report)
  const key = `${venueId}/${item.id}`
  const onReady = useCallback((cards: number) => report(key, 'bound', cards), [report, key])
  useEffect(() => { report(key, 'waiting'); return () => report(key, 'off') }, [report, key])
  return <Swags paths={item.paths!} ampDeg={item.ampDeg} glow={item.glow} onReady={onReady} />
}

function VenueLife({ venueId, group }: { venueId: string; group: THREE.Group }) {
  const off = useTownLife((s) => s.off)
  return (
    <>
      {VENUES[venueId].items.filter((i) => !off[`${venueId}/${i.id}`]).map((i) =>
        i.kind === 'cupSteam' ? <CupSteam key={i.id} venue={group} venueId={venueId} item={i} />
          : i.kind === 'swag' ? <SwagItem key={i.id} venueId={venueId} item={i} />
          : ['drift', 'roofSmoke', 'flame'].includes(i.kind)
          ? <Overlay key={i.id} venue={group} venueId={venueId} item={i} />
          : <Binder key={i.id} venue={group} venueId={venueId} item={i} />)}
    </>
  )
}

const SOUND = !new URLSearchParams(location.search).has('mute')

/** Sound for the venues present: soundscape in world coordinates, the event bridge, the listener at the camera. */
function TownSoundHost({ groups }: { groups: Record<string, THREE.Group> }) {
  const buildings = useTown((s) => s.buildings)
  const occupancy = useOccupancy((s) => s.level)
  const camera = useThree((s) => s.camera)
  const places = useMemo(() => {
    const out: Record<string, VenuePlace> = {}
    for (const [vid, g] of Object.entries(groups)) {
      const b = buildings.find((x) => x.venue === vid || x.id === vid)
      if (!b) continue
      const turned = Math.abs(Math.round(((b.rotationY ?? 0) / 90))) % 2 === 1
      const fw = b.footprint?.w ?? 10, fd = b.footprint?.d ?? 10
      out[vid] = { group: g, centre: { x: b.x, z: b.z }, size: { w: turned ? fd : fw, d: turned ? fw : fd } }
    }
    return out
  }, [groups, buildings])
  const ref = useMemo(() => ({ places }), [])
  ref.places = places
  useEffect(() => {
    applyStoredAudioSettings()
    const offU = unlockOnGesture(() => { preloadVenueSounds() })
    const offB = bridgeEvents(() => ref.places)
    ;(window as unknown as { __townSound: unknown }).__townSound = { stats: () => townAudio.stats(), voices: activeVoices, mix: mixInfo, crowd: () => townAudio.crowdLog, unlock: () => townAudio.unlock().then(() => preloadVenueSounds()) }
    return () => { offU(); offB(); townAudio.setSoundscape(null) }
  }, [ref])
  useEffect(() => { townAudio.setSoundscape(buildSoundscape(places)) }, [places, occupancy])
  const task = useMemo<AnimTask>(() => {
    const dir = new THREE.Vector3()
    return { id: 'town-sound', tier: 'frame', priority: 40, update: (dt) => {
      camera.getWorldDirection(dir)
      townAudio.update({ x: camera.position.x, z: camera.position.z }, Math.atan2(dir.x, -dir.z), dt)
    } }
  }, [camera])
  useAnimTask(task)
  return null
}

export default function TownLife() {
  const scene = useThree((s) => s.scene)
  const quality = useSettings((s) => s.quality)
  const reducedMotion = useSettings((s) => s.reducedMotion)
  const [groups, setGroups] = useState<Record<string, THREE.Group>>({})
  // debug: try a cup search against the live venue (tools and tuning)
  ;(window as unknown as { __findCups: unknown }).__findCups = (vid: string, f: CupFind) => { const g = scene.getObjectByName(`venue-${vid}`); return g ? findCups(g, f) : [] }
  useEffect(() => {
    const scan = () => {
      const found: Record<string, THREE.Group> = {}
      for (const [id, v] of Object.entries(VENUES)) {
        if (v.groups) {
          const rx = new RegExp(v.groups), parts: THREE.Object3D[] = []
          scene.traverse((o) => { if (o.name && rx.test(o.name) && !parts.some((p) => isAncestor(p, o))) parts.push(o) })
          if (parts.length) found[id] = multiGroup(parts)
        } else { const g = scene.getObjectByName(`venue-${id}`); if (g) found[id] = g as THREE.Group }
      }
      const same = (a: THREE.Group, b: THREE.Group) => a === b || (a.name === 'multi' && b.name === 'multi' && (a.userData.parts as unknown[]).length === (b.userData.parts as unknown[]).length && (a.userData.parts as unknown[]).every((x, i) => (b.userData.parts as unknown[])[i] === x))
      setGroups((old) => (Object.keys(found).length === Object.keys(old).length && Object.entries(found).every(([k, v]) => old[k] && same(old[k], v)) ? old : found))
    }
    scan()
    const id = window.setInterval(scan, 2000)
    return () => window.clearInterval(id)
  }, [scene])
  return (
    <>
      <AnimHub quality={quality} reducedMotion={reducedMotion} />
      {SOUND && <TownSoundHost groups={groups} />}
      {Object.entries(groups).map(([id, g]) => <Fragment key={id}>{createPortal(<VenueLife venueId={id} group={g} />, g)}</Fragment>)}
    </>
  )
}
