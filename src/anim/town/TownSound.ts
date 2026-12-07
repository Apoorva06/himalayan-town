// Venue sound for ?anim=town: the shared audio engine (src/audio, from the sound branch) driven by
// src/world/config/audio/venueSounds.json and the shared townBus. Everything is a candidate and every value
// provisional. Beds per venue zone; positional loops at anchors (fire, samovar, clock, lantern hiss) and the café
// murmur (a positional loop so it reaches the square's edge faintly, following occupancy); event-linked sounds (the
// bell strike with its swing, Mithu's calls and card sounds in his sequence, chimes on gusts); quiet zones protected.
// No random cards, dice, writing or pouring: those are event-only (visible actions).
import * as THREE from 'three'
import catalogueJson from '../../audio/catalogue.json'
import { AudioEngine } from '../../audio/engine'
import { AUDIO_EVENTS } from '../../audio/events'
import { parseAudioSettings, AUDIO_SETTINGS_KEY } from '../../audio/settings'
import type { BedRef, Catalogue, EmitterDef, PositionalSource, SoundscapeConfig, Zone } from '../../audio/types'
import { townBus, type TownEvent } from '../../events/bus'
import sounds from '../../world/config/audio/venueSounds.json'
import extras from '../../world/config/townProposalExtras.json'
import { crowdDensity, occupancyOf } from './occupancy'
import type { CrowdClip, CrowdDef } from '../../audio/crowd'

type P3 = [number, number, number]
interface VenueSounds {
  zone: string; musicAllowance: number
  beds?: { sound: string; gainDb: number; occupancy?: boolean; bus?: string; where?: string }[]
  loops?: { sound: string; at: P3; gainDb: number; maxDistance?: number; zone?: string }[]
  events?: Record<string, string | string[]>
  eventAt?: Record<string, P3>
  random?: { sound: string; minGap: number; maxGap: number; gainDb: number; spot?: number }[]
  crowd?: { spots: ({ at: P3 } | { rel: [number, number] })[]; gainDb?: number }
}
const CFG = sounds as unknown as {
  defaults: { crowd: { voices: string[]; refDistance: number; rolloff: number; gainDb: number }; loop: { refDistance: number; rolloff: number }; oneShot: { refDistance: number; rolloff: number }; doorLeakDb: number; doorLowpassHz: number; isolationIndoors: number }
  venues: Record<string, VenueSounds>
  eventOnly: { events: Record<string, string | null> }
  quietZones: { zones: string[]; keepLocal: Record<string, string[]> }
}
const OPEN_AIR = new Set(['temple'])
const db = (x: number) => 10 ** (x / 20)

export const townAudio = new AudioEngine(catalogueJson as unknown as Catalogue)

/** Quiet places from the town data (pockets), mapped to the config's quiet-zone ids. */
function quietZones(): Zone[] {
  const ids: Record<string, string> = { whispering_garden: 'whispering_garden', spring_nook: 'spring', stars_terrace: 'stargazing' }
  return (extras as unknown as { pockets: { id: string; x: number; z: number; r: number }[] }).pockets
    .filter((p) => ids[p.id] && CFG.quietZones.zones.includes(ids[p.id]))
    .map((p) => ({
      id: ids[p.id], shape: { type: 'circle' as const, x: p.x, z: p.z, r: p.r + 2 }, feather: 8, priority: 20, musicAllowance: 0, quiet: true, isolation: 0,
      beds: (CFG.quietZones.keepLocal[ids[p.id]] ?? []).map((s) => ({ sound: s, gain: db(-16) })),
    }))
}

export interface VenuePlace { group: THREE.Object3D; centre: { x: number; z: number }; size: { w: number; d: number } }

/** Every variant of the crowd's voice pools, with its length (from the catalogue). */
function crowdClips(pools: string[]): CrowdClip[] {
  return pools.flatMap((sound) => (townAudio.catalogue.get(sound)?.variants ?? []).map((v, variant) => ({ sound, variant, dur: (v as { dur?: number }).dur ?? 3 })))
}

/** The soundscape for the venues present, in world coordinates. */
export function buildSoundscape(places: Record<string, VenuePlace>): SoundscapeConfig {
  const zones: Zone[] = [...quietZones()], sources: PositionalSource[] = [], emitters: EmitterDef[] = [], crowds: CrowdDef[] = []
  const w = (g: THREE.Object3D, p: P3) => { const v = new THREE.Vector3(...p).applyMatrix4(g.matrixWorld); return { x: v.x, z: v.z } }
  for (const [vid, place] of Object.entries(places)) {
    const v = CFG.venues[vid]
    if (!v) continue
    place.group.updateMatrixWorld(true)
    const indoor = !OPEN_AIR.has(vid)
    const beds: BedRef[] = (v.beds ?? []).filter((b) => !b.occupancy && b.bus !== 'music').map((b) => ({ sound: b.sound, gain: db(b.gainDb) }))
    zones.push({
      id: v.zone, shape: { type: 'rect', x: place.centre.x, z: place.centre.z, w: place.size.w + 1, d: place.size.d + 1 }, feather: 4, priority: 5,
      musicAllowance: v.musicAllowance, beds, indoor,
      ...(indoor ? { leak: db(CFG.defaults.doorLeakDb), isolation: CFG.defaults.isolationIndoors, occlusionLowpassHz: CFG.defaults.doorLowpassHz } : {}),
      collections: [v.zone],
    })
    // the café crowd: voice fragments from the tables (src/audio/crowd.ts), as busy as the occupancy hook says
    let spots: { x: number; z: number }[] = []
    if (v.crowd) {
      spots = v.crowd.spots.map((sp) => 'at' in sp ? w(place.group, sp.at) : { x: place.centre.x + sp.rel[0] * place.size.w, z: place.centre.z + sp.rel[1] * place.size.d })
      const c = CFG.defaults.crowd
      crowds.push({ id: `${vid}:crowd`, zone: v.zone, spots, clips: crowdClips(c.voices), density: () => crowdDensity(occupancyOf(vid)),
        gainDb: c.gainDb + (v.crowd.gainDb ?? 0), refDistance: c.refDistance, rolloffFactor: c.rolloff })
    }
    for (const [i, l] of (v.loops ?? []).entries()) {
      sources.push({ id: `${vid}:loop${i}`, sound: l.sound, bus: 'ambient', pos: w(place.group, l.at), zone: l.zone ?? v.zone, loop: true, gain: db(l.gainDb),
        refDistance: CFG.defaults.loop.refDistance, rolloffFactor: CFG.defaults.loop.rolloff, maxDistance: l.maxDistance ?? 8 })
    }
    for (const [i, r] of (v.random ?? []).entries()) emitters.push({ id: `${vid}:rnd${i}`, sound: r.sound, bus: 'ambient', minGap: r.minGap, maxGap: r.maxGap, zone: v.zone, pos: r.spot !== undefined && spots[r.spot] ? spots[r.spot] : place.centre, gainDb: r.gainDb })
  }
  return {
    outdoor: { id: 'town', musicAllowance: 0.5, beds: [{ sound: 'amb.wind.deodar_soft', gain: db(-12) }, { sound: 'amb.night.snow_air', gain: db(-16) }], collections: ['town'] },
    zones, sources, emitters, crowds,
  }
}

/** townBus → sounds: a venue's linked sounds (at the event's position, or the venue's eventAt anchor), the event-only
 *  actions (only ever emitted by visible actions' clip markers), then the engine's own named events. */
export function bridgeEvents(places: () => Record<string, VenuePlace>): () => void {
  return townBus.on('*', (e: TownEvent) => {
    if (!townAudio.unlocked) return
    const ps = places()
    let handled = false
    let best: { vid: string; d: number } | null = null
    for (const [vid, v] of Object.entries(CFG.venues)) {
      if (!v.events?.[e.name] || !ps[vid]) continue
      const c = ps[vid].centre, d = e.pos ? Math.hypot(e.pos.x - c.x, e.pos.z - c.z) : 0
      if (!best || d < best.d) best = { vid, d }
    }
    if (best) {
      const v = CFG.venues[best.vid], place = ps[best.vid]
      const at = v.eventAt?.[e.name]
      const pos = e.pos ?? (at ? new THREE.Vector3(...at).applyMatrix4(place.group.matrixWorld) : place.centre)
      const list = ([] as string[]).concat(v.events![e.name])
      list.forEach((s, i) => townAudio.play(s, { bus: 'interaction', pos: { x: pos.x, z: pos.z }, refDistance: CFG.defaults.oneShot.refDistance, rolloffFactor: CFG.defaults.oneShot.rolloff, when: undefined, gainDb: i ? -4 : 0 }))
      handled = true
    } else if (CFG.eventOnly.events[e.name] && e.pos) {
      townAudio.play(CFG.eventOnly.events[e.name]!, { bus: 'interaction', pos: { x: e.pos.x, z: e.pos.z }, refDistance: CFG.defaults.oneShot.refDistance, rolloffFactor: CFG.defaults.oneShot.rolloff })
      handled = true
    }
    if (!handled && AUDIO_EVENTS[e.name]) townAudio.emit(e.name, { pos: e.pos ? { x: e.pos.x, z: e.pos.z } : undefined, origin: e.origin })
  })
}

/** Unlock on the first click, tap or key (browsers allow sound only after a gesture). Returns the cleanup. */
export function unlockOnGesture(onUnlocked: () => void): () => void {
  const go = () => { void townAudio.unlock().then(onUnlocked) }
  window.addEventListener('pointerdown', go)
  window.addEventListener('keydown', go)
  return () => { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go) }
}

export function applyStoredAudioSettings() {
  try { townAudio.applySettings(parseAudioSettings(localStorage.getItem(AUDIO_SETTINGS_KEY))) } catch { /* defaults */ }
}

/** Load every sound the venues and their events use, so the first bell strike or parakeet call is not skipped. */
export function preloadVenueSounds() {
  const ids = new Set<string>()
  for (const v of Object.values(CFG.venues)) {
    for (const b of v.beds ?? []) ids.add(b.sound)
    for (const l of v.loops ?? []) ids.add(l.sound)
    for (const r of v.random ?? []) ids.add(r.sound)
    if (v.crowd) for (const s of CFG.defaults.crowd.voices) ids.add(s)
    for (const e of Object.values(v.events ?? {})) for (const s of ([] as string[]).concat(e)) ids.add(s)
  }
  for (const s of Object.values(CFG.eventOnly.events)) if (s) ids.add(s)
  for (const z of Object.values(CFG.quietZones.keepLocal)) for (const s of z) ids.add(s)
  ids.add('amb.wind.deodar_soft'); ids.add('amb.night.snow_air')
  // short one-shots only: long loops stream on demand (no decode), when they become audible
  for (const id of ids) if (townAudio.catalogue.get(id)?.kind !== 'slot' && !townAudio.isStreamed(id)) void townAudio.load(id)
  return ids.size
}

/** Debug: the sounds playing now (for the panel and automated checks). */
export function activeVoices(): string[] {
  const v = (townAudio as unknown as { voices: Set<{ sound: string }> }).voices
  return v ? [...v].map((x) => x.sound) : []
}

/** Debug: the mixer's last result (zone shares, bed gains, audible gain per source) for automated checks. */
export function mixInfo() { return (townAudio as unknown as { lastMix: unknown }).lastMix }
