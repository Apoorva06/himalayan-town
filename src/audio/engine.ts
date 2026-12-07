// The town's one audio manager (TECHNICAL_SPEC §6.1). A plain class, not React: the town calls update() once per
// frame (or less) with the listener position, so no per-frame state lives in React.
//
// Graph: voices → [lowpass] → [panner] → gain → bus (ambient | music | voice | interaction) → duck → master → out.
// The browser only allows sound after a user gesture, so nothing is created until unlock() runs inside a click.
import { crowdPool, crowdTimeline, type CrowdDef, type CrowdEvent } from './crowd'
import { chaiCycles, type Bout } from './chai'
import { AUDIO_EVENTS } from './events'
import { distanceOutside, mix, sourceFactor } from './mixer'
import {
  chooseFormat, duckStep, EventDeduper, footstepParams, FOOTSTEP_SOUND, INAUDIBLE, MAX_VOICES, MOBILE_MAX_VOICES, selectVoices,
  shouldPlay, type AudioFormat, type EventOrigin, type GroundMaterial,
} from './policy'
import { emitterTimeline, NoRepeatPool, rng, uniform } from './random'
import { DEFAULT_AUDIO_SETTINGS, type AudioSettings } from './settings'
import type { BusName, Catalogue, EmitterDef, PositionalSource, SoundDef, SoundscapeConfig, Vec2, Zone } from './types'

const BUSES: BusName[] = ['ambient', 'music', 'voice', 'interaction']
const EAR_HEIGHT = 1.6
const FADE_TC = 0.5 // setTargetAtTime constant: ~95% after 1.5 s (bed crossfades)
const LOOKAHEAD = 0.25
const LOAD_RADIUS = 30 // m: load a zone's collections when within this distance of it
/** Loops at least this long are streamed through an <audio> element (MediaElementSource) instead of being decoded:
 *  a 30 s stereo bed is about 11 MB of float PCM once decoded, but only a small buffer when streamed. Short
 *  one-shots stay decoded (instant, sample-accurate). The loop region, gains, panning and filters are the same. */
export const STREAM_MIN_S = 12

export interface PlayOptions {
  bus?: BusName
  pos?: Vec2
  gainDb?: number
  rate?: number
  variant?: number
  loop?: boolean
  when?: number
  /** Extra zone factor and occlusion low-pass from the mixer. */
  zoneGain?: number
  lowpass?: number
  refDistance?: number
  rolloffFactor?: number
}

export interface Voice {
  id: string
  sound: string
  loop: boolean
  started: number
  src: AudioNode
  gain: GainNode
  panner?: PannerNode
  filter?: BiquadFilterNode
  stop: (fadeS?: number) => void
}

type CaptionListener = (text: string, sound: string) => void

export class AudioEngine {
  readonly catalogue: Map<string, SoundDef>
  ctx: AudioContext | null = null
  format: AudioFormat = 'webm'
  private musicTestTone = false
  private baseUrl: string
  private maxVoices: number
  private master!: GainNode
  private buses = {} as Record<BusName, GainNode>
  private ducks = {} as Record<BusName, GainNode>
  private settings: AudioSettings = DEFAULT_AUDIO_SETTINGS
  private buffers = new Map<string, Promise<AudioBuffer[] | null>>()
  private decoded = new Map<string, AudioBuffer[]>()
  private pools = new Map<string, NoRepeatPool>()
  private voices = new Set<Voice>()
  private beds = new Map<string, Voice>()
  private sourceVoices = new Map<string, Voice>()
  private cfg: SoundscapeConfig | null = null
  private emitters: { def: EmitterDef; gen: Generator<{ t: number; variant: number; gainDb: number; rate: number }>; next: { t: number; variant: number; gainDb: number; rate: number } }[] = []
  /** The last 200 crowd fragments scheduled (debug / automated checks: proves there is no audible loop). */
  readonly crowdLog: { t: number; crowd: string; sound: string; variant: number; spot: number; rate: number }[] = []
  private crowdPools = new Map<string, NoRepeatPool>()
  private crowds: { def: CrowdDef; gen: Generator<CrowdEvent>; next: CrowdEvent }[] = []
  private chai: { id: string; zone: string; pos: Vec2; gen: Generator<Bout>; queue: { t: number; sound: string; variant: number; gainDb: number; rate: number }[] }[] = []
  private dedupe = new EventDeduper()
  private duckDb = 0
  private duckActive = false
  private lastUpdate = 0
  private captionListeners = new Set<CaptionListener>()
  private rand = rng(Date.now() >>> 0)
  private seed = Date.now() >>> 0
  private listener: Vec2 = { x: 0, z: 0 }
  private onVisibility = () => this.handleVisibility()
  lastMix: ReturnType<typeof mix> | null = null

  /** Phones: stereo files are downmixed to mono after decoding (half the memory) and fewer voices are used. */
  readonly lowMemory: boolean
  private webmFailures = 0

  constructor(catalogue: Catalogue, opts: { baseUrl?: string; maxVoices?: number; lowMemory?: boolean } = {}) {
    this.catalogue = new Map(catalogue.sounds.map((s) => [s.id, s]))
    this.baseUrl = opts.baseUrl ?? import.meta.env.BASE_URL
    this.lowMemory = opts.lowMemory ?? (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches)
    this.maxVoices = opts.maxVoices ?? (this.lowMemory ? MOBILE_MAX_VOICES : MAX_VOICES)
    if (typeof document !== 'undefined') this.format = chooseFormat((m) => document.createElement('audio').canPlayType(m))
  }

  get unlocked() { return this.ctx?.state === 'running' }

  /** Playground only: a soft test tone stands in for empty music slots so allowances can be heard. */
  setMusicTestTone(on: boolean) { this.musicTestTone = on }

  /** Call from a click/tap handler ("Enter the town" / "Sound on"). Safe to call repeatedly. */
  async unlock(): Promise<void> {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' })
      this.ctx = ctx
      this.master = ctx.createGain()
      this.master.connect(ctx.destination)
      for (const b of BUSES) {
        this.buses[b] = ctx.createGain()
        this.ducks[b] = ctx.createGain()
        this.buses[b].connect(this.ducks[b]).connect(this.master)
      }
      this.applySettings(this.settings)
      document.addEventListener('visibilitychange', this.onVisibility)
    }
    if (this.ctx.state !== 'running') await this.ctx.resume()
  }

  // ---- settings and buses ----------------------------------------------------------------------------------
  applySettings(s: AudioSettings) {
    this.settings = s
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.master, now, 0.05)
    for (const b of BUSES) this.buses[b].gain.setTargetAtTime(s.buses[b], now, 0.05)
  }

  /** Voice activity / live performance: music and ambient dip −6 dB (AUD-04). */
  setDucking(active: boolean) { this.duckActive = active }

  onCaption(fn: CaptionListener) {
    this.captionListeners.add(fn)
    return () => { this.captionListeners.delete(fn) }
  }

  // ---- loading (on demand, per zone/venue) -------------------------------------------------------------------
  url(file: string, fmt: AudioFormat = this.format) { return `${this.baseUrl}assets/${file}.${fmt}` }

  /** Long loops stream instead of decoding (see STREAM_MIN_S). */
  isStreamed(id: string): boolean {
    const def = this.catalogue.get(id)
    return !!def && def.loop && def.variants.length > 0 && def.variants[0].dur >= STREAM_MIN_S
  }

  load(id: string): Promise<AudioBuffer[] | null> {
    const def = this.catalogue.get(id)
    if (!def || def.variants.length === 0 || !this.ctx) return Promise.resolve(null)
    if (this.isStreamed(id)) return Promise.resolve([]) // nothing to decode: played through an <audio> element
    let p = this.buffers.get(id)
    if (!p) {
      const ctx = this.ctx
      const decodeOne = async (file: string): Promise<AudioBuffer> => {
        let buf: AudioBuffer
        try {
          buf = await ctx.decodeAudioData(await (await fetch(this.url(file))).arrayBuffer())
        } catch (e) {
          if (this.format === 'mp3') throw e
          // canPlayType said yes but decoding failed: use MP3 for this file; after two such files (older Safari)
          // switch the whole library to MP3
          buf = await ctx.decodeAudioData(await (await fetch(this.url(file, 'mp3'))).arrayBuffer())
          if (++this.webmFailures >= 2) this.format = 'mp3'
        }
        return this.lowMemory && buf.numberOfChannels > 1 ? this.downmix(buf) : buf
      }
      p = Promise.all(def.variants.map((v) => decodeOne(v.file)))
        .then((bufs) => { this.decoded.set(id, bufs); return bufs })
        .catch(() => { this.buffers.delete(id); return null })
      this.buffers.set(id, p)
    }
    return p
  }

  /** Stereo → mono for phones: halves decoded memory (Web Audio keeps float32 PCM). */
  private downmix(buf: AudioBuffer): AudioBuffer {
    const out = new AudioBuffer({ length: buf.length, numberOfChannels: 1, sampleRate: buf.sampleRate })
    const m = out.getChannelData(0)
    const n = buf.numberOfChannels
    for (let c = 0; c < n; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) m[i] += d[i] / n }
    return out
  }

  soundsIn(collections: string[]): string[] {
    const set = new Set(collections)
    return [...this.catalogue.values()].filter((s) => s.kind !== 'slot' && s.collections.some((c) => set.has(c))).map((s) => s.id)
  }

  /** Load every sound of these collections (e.g. when approaching a venue). */
  loadCollections(collections: string[]) { return Promise.all(this.soundsIn(collections).map((id) => this.load(id))) }

  /** Free decoded audio not needed by these collections or by anything playing (mobile memory). */
  unloadExcept(collections: string[]) {
    const keep = new Set(this.soundsIn(collections))
    for (const v of this.voices) keep.add(v.sound)
    for (const id of [...this.buffers.keys()]) if (!keep.has(id)) { this.buffers.delete(id); this.decoded.delete(id) }
  }

  // ---- playing ---------------------------------------------------------------------------------------------
  private pick(id: string, n: number) {
    if (!this.pools.has(id)) this.pools.set(id, new NoRepeatPool(n, (this.seed ^ id.length * 7919) >>> 0))
    return this.pools.get(id)!.next()
  }

  play(id: string, o: PlayOptions = {}): Voice | null {
    const ctx = this.ctx
    const def = this.catalogue.get(id)
    const bufs = this.decoded.get(id)
    if (!ctx || !def) return null
    if (this.isStreamed(id)) return this.playStreamed(id, o)
    if (!bufs) { void this.load(id); return null } // not loaded yet: load for next time, skip this one-shot
    if (this.voices.size >= this.maxVoices && !this.steal()) return null
    const vi = o.variant ?? (bufs.length > 1 ? this.pick(id, bufs.length) : 0)
    const buf = bufs[vi % bufs.length]
    const meta = def.variants[vi % def.variants.length]
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = o.rate ?? 1
    const loop = o.loop ?? def.loop
    const gain = ctx.createGain()
    gain.gain.value = 10 ** ((o.gainDb ?? 0) / 20) * (o.zoneGain ?? 1)
    let node: AudioNode = src
    let filter: BiquadFilterNode | undefined
    if (o.lowpass !== undefined) {
      filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = o.lowpass
      node = node.connect(filter)
    }
    let panner: PannerNode | undefined
    if (o.pos) {
      panner = new PannerNode(ctx, {
        panningModel: 'equalpower', distanceModel: 'inverse', refDistance: o.refDistance ?? 2,
        rolloffFactor: o.rolloffFactor ?? 1, maxDistance: 10000,
        positionX: o.pos.x, positionY: EAR_HEIGHT, positionZ: o.pos.z,
      })
      node = node.connect(panner)
    }
    node.connect(gain).connect(this.buses[o.bus ?? 'ambient'])
    const when = o.when ?? ctx.currentTime
    if (loop && meta.loopStart !== undefined && meta.loopEnd !== undefined) {
      src.loop = true
      src.loopStart = meta.loopStart
      src.loopEnd = meta.loopEnd
      src.start(when, meta.loopStart + this.rand() * (meta.loopEnd - meta.loopStart)) // random phase
    } else {
      src.loop = loop
      src.start(when)
    }
    const voice: Voice = {
      id: `${id}#${Math.floor(this.rand() * 1e9)}`, sound: id, loop, started: when, src, gain, panner, filter,
      stop: (fadeS = 0.3) => {
        const t = ctx.currentTime
        gain.gain.cancelScheduledValues(t)
        gain.gain.setValueAtTime(gain.gain.value, t)
        gain.gain.linearRampToValueAtTime(0, t + fadeS)
        try { src.stop(t + fadeS + 0.05) } catch { /* already stopped */ }
      },
    }
    src.onended = () => { this.voices.delete(voice); src.disconnect(); gain.disconnect() }
    this.voices.add(voice)
    if (def.caption && this.settings.captions && (o.zoneGain ?? 1) > 0.05) for (const fn of this.captionListeners) fn(def.caption, id)
    return voice
  }

  private streams = new Set<{ el: HTMLAudioElement; start: number; end: number }>()

  /** A long loop through an <audio> element: same chain (filter, panner, gain, bus), same loop region and random phase. */
  private playStreamed(id: string, o: PlayOptions): Voice | null {
    const ctx = this.ctx!
    const def = this.catalogue.get(id)!
    if (this.voices.size >= this.maxVoices && !this.steal()) return null
    const vi = o.variant ?? (def.variants.length > 1 ? this.pick(id, def.variants.length) : 0)
    const meta = def.variants[vi % def.variants.length]
    const el = new Audio()
    el.crossOrigin = 'anonymous'
    el.preload = 'auto'
    el.src = this.url(meta.file)
    let triedMp3 = this.format === 'mp3'
    el.onerror = () => { if (!triedMp3) { triedMp3 = true; el.src = this.url(meta.file, 'mp3'); void el.play().catch(() => {}) } }
    el.playbackRate = o.rate ?? 1
    const start = meta.loopStart ?? 0, end = meta.loopEnd ?? meta.dur
    const loopRec = { el, start, end }
    el.addEventListener('loadedmetadata', () => { el.currentTime = start + this.rand() * (end - start) }, { once: true }) // random phase
    const src = ctx.createMediaElementSource(el)
    const gain = ctx.createGain()
    gain.gain.value = 10 ** ((o.gainDb ?? 0) / 20) * (o.zoneGain ?? 1)
    let node: AudioNode = src
    let filter: BiquadFilterNode | undefined
    if (o.lowpass !== undefined) {
      filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = o.lowpass
      node = node.connect(filter)
    }
    let panner: PannerNode | undefined
    if (o.pos) {
      panner = new PannerNode(ctx, {
        panningModel: 'equalpower', distanceModel: 'inverse', refDistance: o.refDistance ?? 2,
        rolloffFactor: o.rolloffFactor ?? 1, maxDistance: 10000,
        positionX: o.pos.x, positionY: EAR_HEIGHT, positionZ: o.pos.z,
      })
      node = node.connect(panner)
    }
    node.connect(gain).connect(this.buses[o.bus ?? 'ambient'])
    if (!document.hidden) void el.play().catch(() => {})
    this.streams.add(loopRec)
    const voice: Voice = {
      id: `${id}#${Math.floor(this.rand() * 1e9)}`, sound: id, loop: true, started: ctx.currentTime, src, gain, panner, filter,
      stop: (fadeS = 0.3) => {
        const t = ctx.currentTime
        gain.gain.cancelScheduledValues(t)
        gain.gain.setValueAtTime(gain.gain.value, t)
        gain.gain.linearRampToValueAtTime(0, t + fadeS)
        window.setTimeout(() => {
          el.pause(); el.removeAttribute('src'); el.load()
          src.disconnect(); gain.disconnect()
          this.streams.delete(loopRec); this.voices.delete(voice)
        }, (fadeS + 0.05) * 1000)
      },
    }
    this.voices.add(voice)
    return voice
  }

  /** Keep streamed loops inside their loop region: the 0.25 s wrap padding past loopEnd is the audio that follows the
   *  seam, so jumping back by one loop length while inside it is seamless. */
  private wrapStreams() {
    for (const s of this.streams) if (s.el.currentTime >= s.end) s.el.currentTime -= s.end - s.start
  }

  /** Steal the oldest one-shot when the voice limit is reached; loops are kept. */
  private steal(): boolean {
    let oldest: Voice | null = null
    for (const v of this.voices) if (!v.loop && (!oldest || v.started < oldest.started)) oldest = v
    if (!oldest) return false
    oldest.stop(0.05)
    this.voices.delete(oldest)
    return true
  }

  /** A music-bus test tone for empty music slots (playground only; no file is shipped). */
  private testTone(pos: Vec2): Voice | null {
    const ctx = this.ctx!
    const gain = ctx.createGain()
    gain.gain.value = 0
    const lp = ctx.createBiquadFilter()
    lp.frequency.value = 900
    const panner = new PannerNode(ctx, { distanceModel: 'inverse', refDistance: 8, positionX: pos.x, positionY: EAR_HEIGHT, positionZ: pos.z })
    const merger = ctx.createGain()
    merger.gain.value = 0.05
    const oscs = [220, 277.18, 329.63, 440].map((f) => {
      const o = new OscillatorNode(ctx, { type: 'triangle', frequency: f })
      o.connect(merger)
      o.start()
      return o
    })
    merger.connect(lp).connect(panner).connect(gain).connect(this.buses.music)
    const src = oscs[0]
    const v: Voice = {
      id: 'test-tone', sound: 'test-tone', loop: true, started: ctx.currentTime, src, gain, panner,
      stop: (f = 0.3) => { gain.gain.setTargetAtTime(0, ctx.currentTime, f / 3); for (const o of oscs) o.stop(ctx.currentTime + f + 0.1) },
    }
    return v
  }

  // ---- named events and footsteps --------------------------------------------------------------------------
  /** Play a named event once. Remote events are de-duplicated by eventId; local-only events never play for others. */
  emit(name: string, o: { pos?: Vec2; eventId?: string; origin?: EventOrigin } = {}) {
    const ev = AUDIO_EVENTS[name]
    if (!ev || !this.ctx) return false
    if (!shouldPlay(ev.localOnly, o.origin ?? 'local')) return false
    if (o.eventId && !this.dedupe.accept(o.eventId, this.ctx.currentTime)) return false
    const z = ev.positional && o.pos ? this.zoneFactorAt(o.pos) : { gain: 1, lowpass: undefined }
    for (const s of ev.sounds) {
      this.play(s, { bus: ev.bus, pos: ev.positional ? o.pos : undefined, gainDb: ev.gainDb, zoneGain: z.gain, lowpass: z.lowpass })
    }
    return true
  }

  /** Hook for the walk cycle: one call per foot plant. */
  onFootstep(material: GroundMaterial, speed: number) {
    const p = footstepParams(speed, this.rand())
    this.play(FOOTSTEP_SOUND[material], { bus: 'ambient', gainDb: p.gainDb, rate: p.rate })
  }

  // ---- soundscape (zones, beds, sources, emitters, chai) ---------------------------------------------------
  setSoundscape(cfg: SoundscapeConfig | null) {
    for (const v of [...this.beds.values(), ...this.sourceVoices.values()]) v.stop(0.5)
    this.beds.clear()
    this.sourceVoices.clear()
    this.cfg = cfg
    this.resetTimelines()
  }

  private resetTimelines() {
    const now = this.ctx?.currentTime ?? 0
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0
    this.emitters = (this.cfg?.emitters ?? []).map((def, i) => {
      const n = this.catalogue.get(def.sound)?.variants.length ?? 1
      const gen = emitterTimeline({ sound: def.sound, minGap: def.minGap, maxGap: def.maxGap }, n, this.seed + i * 101, now)
      return { def, gen, next: gen.next().value! }
    })
    this.crowds = (this.cfg?.crowds ?? []).filter((c) => c.clips.length > 0 && c.spots.length > 0).map((def, i) => {
      const key = `${def.id}:${def.clips.length}`
      if (!this.crowdPools.has(key)) this.crowdPools.set(key, crowdPool(def.clips.length, def.seed ?? 7919 * (i + 1)))
      const gen = crowdTimeline({ ...def, seed: def.seed ?? this.seed + 7919 * (i + 1) }, now, this.crowdPools.get(key))
      return { def, gen, next: gen.next().value! }
    })
    this.chai = (this.cfg?.chai ?? []).map((c, i) => ({ ...c, gen: chaiCycles(c.seed ?? this.seed + 977 * i, now), queue: [] }))
  }

  private ownerAt(pos: Vec2): Zone | undefined {
    let best: Zone | undefined
    for (const z of this.cfg?.zones ?? []) if (distanceOutside(z.shape, pos) <= 0 && (!best || z.priority > best.priority)) best = z
    return best
  }

  private zoneFactorAt(pos: Vec2, zone?: string) {
    const m = this.lastMix
    if (!this.cfg || !m) return { gain: 1, lowpass: undefined as number | undefined }
    const owner = zone ?? this.ownerAt(pos)?.id
    const f = sourceFactor({ id: '', sound: '', bus: 'ambient', pos, zone: owner }, this.cfg.zones, m.shares, m.outside, this.cfg.outdoor.musicAllowance)
    return { gain: f.gain, lowpass: f.lowpass < 20000 ? f.lowpass : undefined }
  }

  private handleVisibility() {
    if (!this.ctx) return
    if (document.hidden) { void this.ctx.suspend(); for (const s of this.streams) s.el.pause() } // timelines freeze with the audio clock: no burst on return
    else { void this.ctx.resume().then(() => this.resetTimelines()); for (const s of this.streams) void s.el.play().catch(() => {}) }
  }

  /** Per-frame (throttled to 10 Hz) update with the listener position and heading (radians, 0 = facing −z). */
  update(listener: Vec2, heading = 0, dt = 1 / 60) {
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running' || !this.cfg) return
    this.listener = listener
    this.wrapStreams()
    const now = ctx.currentTime
    const l = ctx.listener
    if (l.positionX) {
      l.positionX.setTargetAtTime(listener.x, now, 0.03)
      l.positionY.setTargetAtTime(EAR_HEIGHT, now, 0.03)
      l.positionZ.setTargetAtTime(listener.z, now, 0.03)
      l.forwardX.setTargetAtTime(Math.sin(heading), now, 0.03)
      l.forwardZ.setTargetAtTime(-Math.cos(heading), now, 0.03)
    } else {
      l.setPosition(listener.x, EAR_HEIGHT, listener.z)
      l.setOrientation(Math.sin(heading), 0, -Math.cos(heading), 0, 1, 0)
    }
    // ducking envelope (fast path every call)
    const prevDuck = this.duckDb
    this.duckDb = duckStep(this.duckDb, this.duckActive, dt)
    if (prevDuck !== this.duckDb) for (const b of ['music', 'ambient'] as const) this.ducks[b].gain.setTargetAtTime(10 ** (this.duckDb / 20), now, 0.02)
    this.scheduleEvents(now)
    if (now - this.lastUpdate < 0.1) return
    this.lastUpdate = now
    const m = mix(listener, this.cfg)
    this.lastMix = m
    this.loadNearby(listener)
    this.applyBeds(m.bedGains, now)
    this.applySources(m, now)
  }

  private loadNearby(p: Vec2) {
    const cols = new Set(this.cfg!.outdoor.collections ?? [])
    for (const z of this.cfg!.zones) if (distanceOutside(z.shape, p) < LOAD_RADIUS) for (const c of z.collections ?? []) cols.add(c)
    for (const id of this.soundsIn([...cols])) if (!this.buffers.has(id)) void this.load(id)
  }

  private applyBeds(gains: Record<string, number>, now: number) {
    for (const [id, g] of Object.entries(gains)) {
      let v = this.beds.get(id)
      if (!v && g > INAUDIBLE) {
        v = this.play(id, { bus: 'ambient', loop: true, zoneGain: 0 }) ?? undefined
        if (v) this.beds.set(id, v)
      }
      if (v) v.gain.gain.setTargetAtTime(g, now, FADE_TC)
    }
    for (const [id, v] of this.beds) if (!(id in gains)) { v.stop(1.5); this.beds.delete(id) }
  }

  private applySources(m: ReturnType<typeof mix>, now: number) {
    const keep = new Set(selectVoices(m.audible, Math.max(4, this.maxVoices - 12)))
    for (const s of this.cfg!.sources) {
      let v = this.sourceVoices.get(s.id)
      const want = keep.has(s.id)
      if (!want) {
        if (v) { v.stop(1.0); this.sourceVoices.delete(s.id) }
        continue
      }
      if (!v) {
        v = this.startSource(s) ?? undefined
        if (!v) continue
        this.sourceVoices.set(s.id, v)
      }
      v.gain.gain.setTargetAtTime(m.sourceGains[s.id], now, FADE_TC)
      v.filter?.frequency.setTargetAtTime(m.sourceLowpass[s.id], now, FADE_TC)
    }
  }

  private startSource(s: PositionalSource): Voice | null {
    const def = this.catalogue.get(s.sound)
    if (def?.kind === 'slot') return this.musicTestTone ? this.testTone(s.pos) : null
    return this.play(s.sound, {
      bus: s.bus, pos: s.pos, loop: s.loop ?? true, zoneGain: 0, lowpass: 22050,
      refDistance: s.refDistance, rolloffFactor: s.rolloffFactor,
    })
  }

  private scheduleEvents(now: number) {
    const m = this.lastMix
    if (!m) return
    const horizon = now + LOOKAHEAD
    for (const e of this.emitters) {
      while (e.next.t < horizon) {
        const ev = e.next
        e.next = e.gen.next().value!
        if (ev.t < now - 0.5) continue // missed (e.g. tab was hidden): drop, never burst
        const share = e.def.zone ? m.shares[e.def.zone] ?? 0 : m.outside
        if (share < 0.2 && !(e.def.zone && share > 0)) continue
        let pos: Vec2
        if (e.def.pos === 'around' || !e.def.pos) {
          const a = this.rand() * Math.PI * 2
          const d = uniform(this.rand, 15, 45)
          pos = { x: this.listener.x + Math.cos(a) * d, z: this.listener.z + Math.sin(a) * d }
        } else pos = e.def.pos
        const z = e.def.pos === 'around' ? { gain: 1, lowpass: undefined } : this.zoneFactorAt(pos, e.def.zone)
        if (z.gain * share < INAUDIBLE) continue
        this.play(e.def.sound, { bus: e.def.bus, pos, when: Math.max(now, ev.t), gainDb: (e.def.gainDb ?? 0) + ev.gainDb, rate: ev.rate, variant: ev.variant, zoneGain: z.gain, lowpass: z.lowpass })
      }
    }
    for (const c of this.crowds) {
      // listener inside the room or near its door: the fragments come from their tables (the zone factor muffles them
      // outside, as it did the old murmur loop)
      const share = m.shares[c.def.zone] ?? 0
      while (c.next.t < horizon) {
        const ev = c.next
        c.next = c.gen.next().value!
        if (!ev.clip || ev.t < now - 0.5) continue
        const z = this.zoneFactorAt(ev.pos, c.def.zone)
        if (z.gain < INAUDIBLE && share <= 0) continue
        if (this.crowdLog.push({ t: ev.t, crowd: c.def.id, sound: ev.clip.sound, variant: ev.clip.variant, spot: ev.spot, rate: ev.rate }) > 200) this.crowdLog.shift()
        this.play(ev.clip.sound, { bus: 'ambient', pos: ev.pos, when: Math.max(now, ev.t), gainDb: (c.def.gainDb ?? 0) + ev.gainDb, rate: ev.rate, variant: ev.clip.variant,
          zoneGain: z.gain, lowpass: z.lowpass, refDistance: c.def.refDistance ?? 3, rolloffFactor: c.def.rolloffFactor ?? 1 })
      }
    }
    for (const c of this.chai) {
      if (c.queue.length === 0) {
        const b = c.gen.next().value!
        c.queue = [...b.strikes, ...(b.scrape ? [b.scrape] : []), ...b.tail].map((e) => ({ t: e.t, sound: e.sound, variant: e.variant, gainDb: e.gainDb, rate: e.rate }))
      }
      while (c.queue.length && c.queue[0].t < horizon) {
        const e = c.queue.shift()!
        if (e.t < now - 0.5) continue
        const z = this.zoneFactorAt(c.pos, c.zone)
        if (z.gain < INAUDIBLE) continue // e.g. at the hidden spring: inaudible by design
        this.play(e.sound, { bus: 'ambient', pos: c.pos, when: Math.max(now, e.t), gainDb: e.gainDb, rate: e.rate, variant: e.variant, zoneGain: z.gain, lowpass: z.lowpass, refDistance: 2, rolloffFactor: 1.5 })
      }
    }
  }

  stats() {
    let bytes = 0
    for (const bufs of this.decoded.values()) for (const b of bufs) bytes += b.length * b.numberOfChannels * 4
    return { voices: this.voices.size, streams: this.streams.size, decodedMB: bytes / 1048576, loaded: this.decoded.size, format: this.format, state: this.ctx?.state ?? 'locked' }
  }

  stopAll(fadeS = 0.3) {
    for (const v of this.voices) v.stop(fadeS)
    this.beds.clear()
    this.sourceVoices.clear()
  }

  dispose() {
    this.stopAll(0.05)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility)
    void this.ctx?.close()
    this.ctx = null
  }
}
