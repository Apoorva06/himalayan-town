// Venue life (?anim=town): the venue map resolves (venues, presets, anchors, selections), Mithu's fortune sequence,
// the bell, the cat, shared pivots, sounds config and event de-duplication (ANIM-22..ANIM-28 in TESTING_BOOK).
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import venues from '../../src/world/config/anim/venues.json'
import sounds from '../../src/world/config/audio/venueSounds.json'
import town from '../../src/world/config/townBuildings.json'
import hof from '../../src/world/config/houseOfFortune.json'
import { ANCHORS } from '../../src/world/config/temple'
import { PRESETS } from '../../src/anim/ambient'
import { EventBus } from '../../src/events/bus'
import { TOWN_EVENTS } from '../../src/events/names'
import { FORTUNE_DURATION, FORTUNE_EVENTS, fortuneEventsBetween, fortunePose, toPerchFrame, type FortuneState } from '../../src/anim/mithu/fortune'
import { restChannels } from '../../src/anim/mithu/pose'
import { bellSettled, bellSwing } from '../../src/anim/town/bell'
import { CAT_IDLE, catPose } from '../../src/anim/town/cat'
import { IdleScheduler } from '../../src/anim/idle'
import { lanternPivots, selectMeshes } from '../../src/anim/town/select'
import { chatterGainDb, occupancyFromCount, occupancyOf } from '../../src/anim/town/occupancy'

type Item = { id: string; kind: string; preset?: string; select?: { mesh?: string; material?: string }; at?: number[]; atXZ?: number[]; anchor?: string; object?: string; event?: string }
const ALL = (venues as unknown as { venues: Record<string, { title: string; groups?: string; items: Item[] }> }).venues
/** the six venues (one venue group each); shops, road lanterns and garden posts are matched by `groups` */
const V = Object.fromEntries(Object.entries(ALL).filter(([, v]) => !v.groups))
const KINDS = ['sway', 'flicker', 'twinkle', 'drift', 'roofSmoke', 'flame', 'bell', 'cat', 'mithu', 'cupSteam', 'swag']

describe('venue animation map (ANIM-22)', () => {
  const townVenues = new Set((town as unknown as { id: string; venue?: string }[] | { buildings: { venue?: string }[] }) instanceof Array
    ? (town as unknown as { venue?: string }[]).map((b) => b.venue)
    : (town as unknown as { buildings: { venue?: string }[] }).buildings.map((b) => b.venue))
  it('covers exactly the six finished venues, each a real venue of the town', () => {
    expect(Object.keys(V).sort()).toEqual(['chitthi_ghar', 'fortune_cabin', 'international_cafe', 'kashmiri_hall', 'mountain_table', 'temple'])
    for (const id of Object.keys(V)) expect(townVenues.has(id), id).toBe(true)
  })
  it('every item resolves: known kind, existing preset, a selection, a point or an anchor', () => {
    const temple = new Set(ANCHORS.map((a) => `anchor-${a.id}`))
    for (const [vid, v] of Object.entries(ALL)) {
      const ids = new Set<string>()
      for (const i of v.items) {
        expect(KINDS, `${vid}/${i.id}`).toContain(i.kind)
        expect(ids.has(i.id), `${vid}/${i.id} duplicate`).toBe(false); ids.add(i.id)
        if (i.preset) expect(PRESETS[i.preset], `${vid}/${i.id} preset`).toBeDefined()
        if (['sway', 'flicker', 'twinkle'].includes(i.kind)) expect(i.select?.mesh ?? i.select?.material, `${vid}/${i.id} select`).toBeTruthy()
        if (['drift', 'flame'].includes(i.kind)) expect(Boolean(i.at) || Boolean(i.anchor), `${vid}/${i.id} point`).toBe(true)
        if (i.at) for (const c of i.at) expect(Number.isFinite(c)).toBe(true)
        if (i.anchor) expect(temple.has(i.anchor), `${vid}/${i.id} anchor`).toBe(true)
        if (i.kind === 'bell') expect(TOWN_EVENTS[i.event!]).toBeDefined()
      }
    }
  })
  it('the House of Fortune has every station anchor the sequence needs', () => {
    const st = hof.anchors.mithu_station as unknown as Record<string, { x: number; z: number }>
    for (const k of ['perch', 'chest_card_slot', 'delivery', 'visitor', 'mithu']) expect(st[k], k).toBeDefined()
  })
})

describe("Mithu's fortune sequence (ANIM-23)", () => {
  const perch = { x: -1.73, y: 1.5, z: 3.2 }
  const st = { chest: toPerchFrame({ x: -2.85, y: 1.035, z: 3.09 }, perch, 0.5), delivery: toPerchFrame({ x: -2.45, y: 0.8, z: 3.33 }, perch, 0.5), visitor: toPerchFrame({ x: -2.55, y: 1.45, z: 4.15 }, perch, 0.5) }
  const out = { ...restChannels(), slip: 0 } as FortuneState
  it('flies to the chest, picks, delivers to the visitor side, and returns to the perch', () => {
    fortunePose(3.0, st, 0, out); expect(Math.hypot(out.x - st.chest.x, out.z - st.chest.z)).toBeLessThan(1e-6); expect(out.headPitch).toBeGreaterThan(0.3)
    fortunePose(3.4, st, 0, out); expect(out.slip).toBe(1)
    fortunePose(5.8, st, 0, out); expect(Math.hypot(out.x - st.delivery.x, out.z - st.delivery.z)).toBeLessThan(1e-6)
    fortunePose(6.5, st, 0, out); expect(out.slip).toBe(2)
    fortunePose(FORTUNE_DURATION - 0.01, st, 0, out); expect(Math.hypot(out.x, out.y, out.z)).toBeLessThan(1e-6)
    fortunePose(1.6, st, 0, out); expect(out.wingL).toBeGreaterThan(0.2) // flying: wings open
  })
  it('never jumps: the path is continuous', () => {
    let prev = { x: 0, y: 0, z: 0 }, maxStep = 0
    for (let s = 0; s <= FORTUNE_DURATION; s += 1 / 60) {
      fortunePose(s, st, 0, out)
      maxStep = Math.max(maxStep, Math.hypot(out.x - prev.x, out.y - prev.y, out.z - prev.z))
      prev = { x: out.x, y: out.y, z: out.z }
    }
    expect(maxStep).toBeLessThan(0.05) // under 3 m/s at 60 fps
  })
  it('fires each event once, in order, and a relayed copy is dropped (de-duplication)', () => {
    const fired: string[] = []
    let prev = -1
    for (let s = 0; s <= FORTUNE_DURATION + 0.2; s += 1 / 30) { for (const e of fortuneEventsBetween(prev, s)) fired.push(e.name); prev = s }
    expect(fired).toEqual(FORTUNE_EVENTS.map((e) => e.name))
    for (const n of fired) expect(TOWN_EVENTS[n], n).toBeDefined()
    const bus = new EventBus({ now: () => 0 })
    let n = 0
    bus.on('fortune.pick', () => n++)
    // the client's own sequence fires the sub-event with an id derived from the start event; the server's relay repeats it
    bus.emit('fortune.pick', { eventId: 'srv:7/fortune.pick/3.3', data: { cardId: 'fortune-3' } })
    bus.emit('fortune.pick', { eventId: 'srv:7/fortune.pick/3.3', origin: 'remote' })
    expect(n).toBe(1)
  })
  it('perch frame conversion is a rotation about the perch', () => {
    const p = toPerchFrame({ x: perch.x + 1, y: 2, z: perch.z }, perch, Math.PI / 2)
    expect(p.x).toBeCloseTo(0); expect(p.z).toBeCloseTo(1); expect(p.y).toBeCloseTo(0.5)
  })
})

describe('the temple bell and the cat (ANIM-24, ANIM-25)', () => {
  it('the bell swings from the strike, decays and settles; nothing before the strike', () => {
    expect(bellSwing(-1)).toBe(0); expect(bellSwing(0)).toBe(0)
    expect(Math.abs(bellSwing(0.26))).toBeGreaterThan(0.1)
    expect(Math.abs(bellSwing(8))).toBeLessThan(Math.abs(bellSwing(0.26)) / 10)
    expect(bellSettled(20)).toBe(true); expect(bellSettled(1)).toBe(false)
  })
  it('the cat breathes gently and stirs without repeating itself', () => {
    const s = new IdleScheduler(CAT_IDLE, 3)
    const st = { action: null as string | null, u: 0, variant: 0 }, pose = { breathe: 0, stretch: 0, headPitch: 0, earL: 0, earR: 0, tail: 0 }
    let minB = 1, maxB = 0, stretches = 0, was = false
    for (let t = 0; t < 600; t += 0.1) {
      catPose(t, s.update(t, st), pose)
      minB = Math.min(minB, pose.breathe); maxB = Math.max(maxB, pose.breathe)
      expect(Math.abs(pose.headPitch)).toBeLessThan(0.25); expect(Math.abs(pose.tail)).toBeLessThan(0.25)
      const st2 = st.action === 'stretch'; if (st2 && !was) stretches++; was = st2
    }
    expect(minB).toBeLessThan(0.05); expect(maxB).toBeGreaterThan(0.95)
    expect(stretches).toBeGreaterThan(0); expect(stretches).toBeLessThan(12) // infrequent
    for (let i = 1; i < s.history.length; i++) expect(s.history[i]).not.toBe(s.history[i - 1])
  })
})

describe('finding venue parts (ANIM-26)', () => {
  it('selects by name and place, and the parts of one lantern share one hook', () => {
    const venue = new THREE.Group()
    const lantern = new THREE.Group(); lantern.position.set(2, 2, 0); venue.add(lantern)
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, 0.2), new THREE.MeshStandardMaterial({ name: 'brass' })); frame.name = 'lamp:frame'
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.1), new THREE.MeshStandardMaterial({ name: 'glass' })); glass.name = 'lamp:glass'; glass.position.y = -0.05
    lantern.add(frame, glass)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, 0.2), new THREE.MeshStandardMaterial({ name: 'brass' })); floor.name = 'lamp:frame'; floor.position.set(5, 0.2, 0); venue.add(floor)
    venue.updateMatrixWorld(true)
    expect(selectMeshes(venue, { mesh: '^lamp:' }).length).toBe(3)
    expect(selectMeshes(venue, { mesh: '^lamp:', where: { y: [1, 3] } }).length).toBe(2)
    const piv = lanternPivots(selectMeshes(venue, { mesh: '^lamp:', where: { y: [1, 3] } }), 'parent')
    const w = [...piv].map(([m, p]) => new THREE.Vector3(...p).applyMatrix4(m.matrixWorld))
    expect(w[0].distanceTo(w[1])).toBeLessThan(1e-6) // same hook for frame and glass
    expect(w[0].y).toBeCloseTo(2.2) // the top of the lantern
  })
})

describe('venue sounds config (ANIM-27)', () => {
  const S = sounds as unknown as { venues: Record<string, { events?: Record<string, unknown> }>; eventOnly: { events: Record<string, unknown> }; quietZones: { zones: string[] } }
  it('links only shared event names, covers the six venues, protects the quiet zones', () => {
    expect(Object.keys(S.venues).sort()).toEqual(Object.keys(V).sort())
    for (const v of Object.values(S.venues)) for (const e of Object.keys(v.events ?? {})) expect(TOWN_EVENTS[e], e).toBeDefined()
    for (const e of Object.keys(S.eventOnly.events)) expect(TOWN_EVENTS[e], e).toBeDefined()
    expect(S.quietZones.zones).toEqual(expect.arrayContaining(['whispering_garden', 'spring', 'stargazing']))
  })
  it('occupancy defaults to lightly occupied; chatter is silent when empty', () => {
    expect(occupancyOf('mountain_table')).toBe('light')
    expect(chatterGainDb('empty')).toBeLessThan(-40); expect(chatterGainDb('busy')).toBe(0)
    expect(occupancyFromCount(0)).toBe('empty'); expect(occupancyFromCount(3)).toBe('light'); expect(occupancyFromCount(12)).toBe('busy')
  })
})

describe('venue sound bridge (ANIM-29)', async () => {
  const { buildSoundscape } = await import('../../src/anim/town/TownSound')
  it('builds zones, the generative crowd and loops for the venues present, and protected quiet zones', () => {
    const g = new THREE.Group(); g.updateMatrixWorld(true)
    const sc = buildSoundscape({ mountain_table: { group: g, centre: { x: 10, z: 5 }, size: { w: 10, d: 8 } }, temple: { group: g, centre: { x: -20, z: 0 }, size: { w: 12, d: 12 } } })
    const ids = sc.zones.map((z) => z.id)
    expect(ids).toEqual(expect.arrayContaining(['mountain_table', 'temple', 'whispering_garden', 'spring', 'stargazing']))
    for (const z of sc.zones.filter((x) => ['whispering_garden', 'spring', 'stargazing'].includes(x.id))) { expect(z.quiet).toBe(true); expect(z.isolation).toBe(0); expect(z.musicAllowance).toBe(0) }
    expect(sc.zones.find((z) => z.id === 'mountain_table')!.indoor).toBe(true)
    expect(sc.zones.find((z) => z.id === 'temple')!.indoor).toBe(false)
    // no looped murmur recording any more: a crowd of short fragments from four tables, over a quiet room tone
    expect(sc.sources.some((s) => /murmur/.test(s.sound))).toBe(false)
    const crowd = sc.crowds!.find((c) => c.id === 'mountain_table:crowd')!
    expect(crowd.spots.length).toBe(4)
    expect(crowd.clips.length).toBeGreaterThanOrEqual(20)
    expect(sc.zones.find((z) => z.id === 'mountain_table')!.beds.some((b) => b.sound === 'amb.room.tone')).toBe(true)
    // nothing random for actions that need a visible character; cards only now and then, at the card booth
    const random = (sc.emitters ?? []).map((e) => e.sound)
    for (const s of random) expect(s).not.toMatch(/dice|pieces|pen|stamp|pour|adrak/)
    const cards = sc.emitters!.find((e) => e.sound === 'games.cards.shuffle')!
    expect(cards.minGap).toBeGreaterThanOrEqual(120)
    expect(cards.pos).toEqual(crowd.spots[2])
  })
})

describe('generative crowd (ANIM-30)', async () => {
  const { crowdTimeline } = await import('../../src/audio/crowd')
  const clips = Array.from({ length: 25 }, (_, i) => ({ sound: `crowd.voices.p${i % 5}`, variant: Math.floor(i / 5), dur: 2 + (i % 4) }))
  const spots = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 0, z: 3 }, { x: 3, z: 3 }]
  const take = (density: number, seconds: number) => {
    const out = [], gen = crowdTimeline({ spots, clips, density: () => density, seed: 7 })
    for (let e = gen.next().value!; e.t < seconds; e = gen.next().value!) if (e.clip) out.push(e)
    return out
  }
  it('never repeats a fragment within the last 60 % of the pool, and varies pitch, gain and position', () => {
    const ev = take(1, 600)
    const keys = ev.map((e) => `${e.clip!.sound}/${e.clip!.variant}`)
    for (let i = 0; i < keys.length; i++) expect(keys.slice(Math.max(0, i - 14), i)).not.toContain(keys[i])
    for (const e of ev) { expect(e.rate).toBeGreaterThanOrEqual(0.97); expect(e.rate).toBeLessThanOrEqual(1.03) }
    expect(new Set(ev.map((e) => e.spot)).size).toBe(4)
    expect(new Set(ev.map((e) => Math.round(e.pos.x * 10))).size).toBeGreaterThan(20)
    // the sequence never comes back the same: over 10 minutes, under 5 % of the runs of 4 fragments recur in order
    const quads = keys.slice(3).map((_, i) => keys.slice(i, i + 4).join())
    expect(1 - new Set(quads).size / quads.length).toBeLessThan(0.05)
  })
  it('follows occupancy: busy rooms talk more than light ones, empty rooms are silent', () => {
    const busy = take(1, 300).length, light = take(0.55, 300).length
    expect(busy).toBeGreaterThan(light * 1.4)
    expect(take(0, 300).length).toBe(0)
    // busy: two to four fragments overlap most of the time
    const ev = take(1, 300)
    const overlap = ev.filter((e) => ev.some((o) => o !== e && o.t < e.t && o.t + o.clip!.dur > e.t)).length / ev.length
    expect(overlap).toBeGreaterThan(0.5)
  })
})

describe('porch pine swags (ANIM-31)', async () => {
  const { swagGeometry, ropePoints, swagAngle, cellRect } = await import('../../src/anim/town/swag')
  const atlas = { grid: 4, cells: ['deodar', 'fir', 'pine', 'cherry'] }
  const mt = (venues as unknown as { venues: Record<string, { items: { id: string; kind: string; paths?: never[] }[] }> }).venues.mountain_table.items.find((i) => i.id === 'porch-swags')!
  it('hangs along the beam and both railings with needle cards from the shared atlas, and bulbs on the front', () => {
    expect(mt.kind).toBe('swag')
    expect(mt.paths!.length).toBe(4)
    const g = swagGeometry({ from: [0, 2.6, 0], to: [0, 2.6, 2.58], sag: 0.22, width: 0.22, out: [-1, 0, 0], bulbs: 0.15 }, atlas)
    expect(g.cards).toBeGreaterThan(150)
    expect(g.needles.getAttribute('_veg').itemSize).toBe(4)
    const uv = g.needles.getAttribute('uv')
    const [u0, , u1] = cellRect(atlas, 'deodar'), [f0, , f1] = cellRect(atlas, 'pine')
    for (let i = 0; i < uv.count; i++) expect(uv.getX(i) >= Math.min(u0, u1) - 1e-6 && uv.getX(i) <= Math.max(f0, f1) + 1e-6).toBe(true)
    expect(g.bulbs!.getAttribute('position').count).toBeGreaterThan(0)
    // the rope sags by exactly `sag` in the middle and meets both ends
    const r = ropePoints(new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, 2, 2), 0.2, 0.05)
    expect(r[0].y).toBeCloseTo(2); expect(r[r.length - 1].y).toBeCloseTo(2); expect(r[Math.floor(r.length / 2)].y).toBeCloseTo(1.8, 2)
  })
  it('swings gently (a few degrees at most), more in the gusts', () => {
    let calm = 0, gusty = 0
    for (let t = 0; t < 60; t += 0.1) { calm = Math.max(calm, Math.abs(swagAngle(t, 0.3, 0, 0, 2.5))); gusty = Math.max(gusty, Math.abs(swagAngle(t, 0.5, 1, 0, 2.5))) }
    expect(gusty).toBeGreaterThan(calm)
    expect(gusty * 180 / Math.PI).toBeLessThan(10)
    expect(calm * 180 / Math.PI).toBeGreaterThan(0.5)
  })
})

describe('every flame in town (ANIM-32)', async () => {
  const { clusterPhases } = await import('../../src/anim/town/binders')
  it('shops, road lanterns and garden posts are covered; every flame item flickers visibly', () => {
    expect(Object.keys(ALL)).toEqual(expect.arrayContaining(['shops', 'street', 'garden_posts']))
    for (const [vid, v] of Object.entries(ALL)) for (const i of v.items) {
      const f = (i as { flicker?: { depth: number } }).flicker
      if (i.kind === 'flicker' || (i.kind === 'sway' && f)) expect(f!.depth, `${vid}/${i.id}`).toBeGreaterThanOrEqual(0.2)
    }
  })
  it('gives each separate lamp in a merged mesh its own phase', () => {
    const a = new THREE.BoxGeometry(0.1, 0.1, 0.1), b = new THREE.BoxGeometry(0.1, 0.1, 0.1).translate(1, 0, 0)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a.attributes.position.array, ...b.attributes.position.array], 3))
    const ph = clusterPhases(g), n = a.attributes.position.count
    expect(new Set(Array.from(ph.array).slice(0, n)).size).toBe(1)
    expect(new Set(Array.from(ph.array).slice(n)).size).toBe(1)
    expect(ph.array[0]).not.toBe(ph.array[n])
  })
})

describe("Mithu's fortune for a visitor (ANIM-33)", async () => {
  const { canAsk, chooseFortune, dayKey, FORTUNES, visitEventId, VISIT_TEXT } = await import('../../src/anim/town/mithuFortune')
  it('has 30 draft fortunes in English and Hindi, gentle and non-predictive', () => {
    expect(FORTUNES.length).toBe(30)
    for (const f of FORTUNES) {
      expect(f.en.length).toBeGreaterThan(10); expect(f.hi).toMatch(/[ऀ-ॿ]/)
      expect((f as { draft?: boolean }).draft).toBe(true)
      expect(f.en).not.toMatch(/\b(health|illness|money|rich|wealth|death|die|lottery)\b|will (?:win|get|marry)/i)
    }
    expect(VISIT_TEXT.askEn).toBe('Ask Mithu for your fortune')
  })
  it('one complimentary slip a day; a new day may ask again; never the same slip twice in a row', () => {
    const d = new Date(2026, 11, 19, 20, 0)
    expect(canAsk(null, d)).toBe(true)
    const rec = { day: dayKey(d), cardId: 'h05', eventId: visitEventId('v1', d.getTime()) }
    expect(canAsk(rec, new Date(2026, 11, 19, 23, 59))).toBe(false)
    expect(canAsk(rec, new Date(2026, 11, 20, 0, 1))).toBe(true)
    for (let s = 0; s < 60; s++) expect(chooseFortune(s, 'h05')).not.toBe('h05')
    expect(visitEventId('v1', 1000)).toBe(visitEventId('v1', 1000))
  })
})
