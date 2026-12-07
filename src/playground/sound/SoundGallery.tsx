/**
 * Sound Preview Gallery (developer-only): /?sound=1 on the dev server. Lazy-loaded and dropped from production.
 * - Library: every sound by category, play/stop, loop test, volume, licence and source, Approved / Replace / Reject + note.
 * - Venue mixes: a collection's beds and one-shots together (the café runs a fast chai cycle).
 * - Walk the zones: drag the listener through the EXAMPLE zones and hear crossfades and music allowances.
 * Marks are saved to localStorage and to src/audio/review.json through the dev server (/__sound-review).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import catalogueJson from '../../audio/catalogue.json'
import { chaiCycles } from '../../audio/chai'
import { AudioEngine, type Voice } from '../../audio/engine'
import { AUDIO_EVENTS } from '../../audio/events'
import { rng, uniform } from '../../audio/random'
import { loadAudioSettings, saveAudioSettings, type AudioSettings } from '../../audio/settings'
import exampleJson from '../../audio/soundscape.example.json'
import type { BusName, Catalogue, SoundDef, SoundscapeConfig } from '../../audio/types'
import { WalkMap } from './WalkMap'

const catalogue = catalogueJson as unknown as Catalogue
const example = exampleJson as unknown as SoundscapeConfig
const engine = new AudioEngine(catalogue, new URLSearchParams(location.search).has('lowmem') ? { lowMemory: true } : {})
;(window as unknown as { __sound: AudioEngine }).__sound = engine

type Status = 'approved' | 'replace' | 'reject'
interface Mark { status?: Status; note?: string; updated?: string }
type Marks = Record<string, Mark>
const LS_KEY = 'himalayan-town.sound-review.v1'

const C = { bg: '#14110f', panel: '#1f1a17', line: '#3a302a', text: '#efe6da', dim: '#a8998a', accent: '#e0a458', ok: '#7fb685', warn: '#e0a458', bad: '#d0705f' }
const btn: CSSProperties = { background: '#2b231e', color: C.text, border: `1px solid ${C.line}`, borderRadius: 6, padding: '3px 9px', cursor: 'pointer', font: 'inherit' }
const STATUS_COL: Record<Status, string> = { approved: C.ok, replace: C.warn, reject: C.bad }

const fmtKB = (b: number) => `${(b / 1024).toFixed(0)} KB`
const sizeOf = (s: SoundDef, f: 'webm' | 'mp3' = 'webm') => s.variants.reduce((a, v) => a + v.bytes[f], 0)

function useMarks() {
  const [marks, setMarks] = useState<Marks>(() => {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}') } catch { return {} }
  })
  const [saved, setSaved] = useState('')
  useEffect(() => { // merge the committed file (other machines / earlier sessions) under local marks
    fetch('/__sound-review').then((r) => r.json()).then((d) => setMarks((m) => ({ ...(d.sounds ?? {}), ...m }))).catch(() => {})
  }, [])
  const update = (id: string, patch: Mark) => setMarks((m) => {
    const next = { ...m, [id]: { ...m[id], ...patch, updated: new Date().toISOString() } }
    try { localStorage.setItem(LS_KEY, JSON.stringify(next)) } catch { /* ignore */ }
    fetch('/__sound-review', { method: 'POST', body: JSON.stringify({ _doc: 'Approved / Replace / Reject marks from the sound gallery (?sound=1).', sounds: next }, null, 2) })
      .then((r) => setSaved(r.ok ? `saved ${new Date().toLocaleTimeString()}` : 'save failed')).catch(() => setSaved('save failed (dev server?)'))
    return next
  })
  return { marks, update, saved }
}

function exportMarks(marks: Marks) {
  const blob = new Blob([JSON.stringify({ sounds: marks }, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'sound-review.json'
  a.click()
}

// ---------------------------------------------------------------------------------------------------------------
function SoundRow({ s, mark, onMark }: { s: SoundDef; mark: Mark; onMark: (p: Mark) => void }) {
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState(s.loop)
  const [vol, setVol] = useState(0.8)
  const voice = useRef<Voice | null>(null)
  const timer = useRef<number>(0)
  const stop = () => { voice.current?.stop(0.2); voice.current = null; clearTimeout(timer.current); setPlaying(false) }
  const play = async () => {
    await engine.unlock()
    await engine.load(s.id)
    const go = () => {
      const v = engine.play(s.id, { bus: 'interaction', loop: s.loop && loop, gainDb: 20 * Math.log10(Math.max(vol, 0.001)) })
      voice.current = v
      if (!v) return setPlaying(false)
      if (!(s.loop && loop)) {
        v.src.addEventListener('ended', () => {
          if (loop) timer.current = window.setTimeout(go, 400) // loop test for one-shots / pools: next variant
          else setPlaying(false)
        })
      }
    }
    setPlaying(true)
    go()
  }
  useEffect(() => { if (voice.current) voice.current.gain.gain.value = vol }, [vol])
  useEffect(() => () => stop(), [])
  const st = mark.status
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 2fr) 150px minmax(200px, 2fr) minmax(260px, 2fr)', gap: 10, padding: '7px 0', borderBottom: `1px solid ${C.line}`, alignItems: 'center' }}>
      <div>
        <div style={{ fontWeight: 600 }}>{s.title}</div>
        <div style={{ color: C.dim, fontSize: 12 }}>
          <code>{s.id}</code> · {s.kind}{s.variants.length > 1 ? ` ×${s.variants.length}` : ''} · {s.variants[0]?.dur.toFixed(1) ?? '–'} s · {s.channels === 2 ? 'stereo' : 'mono'} · {fmtKB(sizeOf(s))}
          {s.caption ? <> · <i>{s.caption}</i></> : null}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {s.kind === 'slot' ? <span style={{ color: C.dim }}>empty slot</span> : <>
          <button style={btn} onClick={playing ? stop : play} aria-label={playing ? 'Stop' : 'Play'}>{playing ? '■' : '▶'}</button>
          <label style={{ fontSize: 12 }}><input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} /> loop</label>
          <input type="range" min={0} max={1} step={0.01} value={vol} onChange={(e) => setVol(+e.target.value)} style={{ width: 60 }} aria-label="volume" />
        </>}
      </div>
      <div style={{ fontSize: 12, color: C.dim }}>
        <span style={{ color: s.source.licence === 'CC-BY-4.0' ? C.warn : C.text }}>{s.source.licence}</span>
        {s.source.author ? <> · {s.source.author}</> : null}
        {s.source.url.startsWith('http') ? <> · <a href={s.source.url} target="_blank" rel="noreferrer" style={{ color: C.accent }}>source</a></> : null}
        <div>{s.variants[0] ? `${s.loop ? 'integrated' : 'peak momentary'} ${s.variants[0].lufs} LUFS · TP ${s.variants[0].truePeak} dB` : ''}</div>
      </div>
      <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
        {(['approved', 'replace', 'reject'] as Status[]).map((k) => (
          <button key={k} style={{ ...btn, background: st === k ? STATUS_COL[k] : btn.background, color: st === k ? '#111' : C.text }} onClick={() => onMark({ status: k })}>
            {k === 'approved' ? 'Approve' : k === 'replace' ? 'Replace' : 'Reject'}
          </button>
        ))}
        <input placeholder="note" defaultValue={mark.note ?? ''} onBlur={(e) => e.target.value !== (mark.note ?? '') && onMark({ note: e.target.value })}
          style={{ ...btn, flex: 1, minWidth: 80, cursor: 'text' }} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
/** Plays a collection: its loops at once, and its one-shots/pools at random gaps (cups 4–15 s style). */
class VenueMix {
  private voices: Voice[] = []
  private timers: number[] = []
  async start(collection: string, fastChai: boolean) {
    await engine.unlock()
    const ids = engine.soundsIn([collection])
    await Promise.all(ids.map((id) => engine.load(id)))
    const r = rng(Date.now() >>> 0)
    for (const id of ids) {
      const s = engine.catalogue.get(id)!
      if (s.loop) { const v = engine.play(id, { bus: 'ambient', gainDb: s.category === 'ambient' ? -3 : -6 }); if (v) this.voices.push(v); continue }
      if (id.startsWith('cafe.adrak') || id.startsWith('ui.') || id.startsWith('magic.') || id.startsWith('steps.')) continue
      const tick = () => {
        engine.play(id, { bus: 'ambient', gainDb: uniform(r, -10, -5), rate: uniform(r, 0.97, 1.03) })
        this.timers.push(window.setTimeout(tick, uniform(r, 6000, 25000)))
      }
      this.timers.push(window.setTimeout(tick, uniform(r, 500, 9000)))
    }
    if (collection === 'cafe') { // chai cycle with short gaps so it can be heard in a demo
      const now = engine.ctx!.currentTime
      const gen = chaiCycles(Date.now() >>> 0, now, fastChai ? { gapMean: 15, gapMin: 8, gapMax: 25, kettleDelayMin: 4, kettleDelayMax: 8 } : {})
      const runBout = () => {
        const b = gen.next().value!
        for (const e of [...b.strikes, ...(b.scrape ? [b.scrape] : []), ...b.tail]) {
          if (e.type === 'bubbling') continue
          engine.play(e.sound, { bus: 'ambient', when: Math.max(engine.ctx!.currentTime, e.t), gainDb: e.gainDb - 4, rate: e.rate, variant: e.variant })
        }
        this.timers.push(window.setTimeout(runBout, (b.tail[3].t - engine.ctx!.currentTime) * 1000 + 100))
      }
      runBout()
    }
  }
  stop() { for (const v of this.voices) v.stop(1); for (const t of this.timers) clearTimeout(t); this.voices = []; this.timers = [] }
}

// ---------------------------------------------------------------------------------------------------------------
export default function SoundGallery() {
  const { marks, update, saved } = useMarks()
  const [tab, setTab] = useState<'library' | 'mixes' | 'walk' | 'events'>('library')
  const [settings, setSettings] = useState<AudioSettings>(() => loadAudioSettings())
  const [filter, setFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'unmarked' | Status>('all')
  const [captions, setCaptions] = useState<string[]>([])
  const [stats, setStats] = useState(engine.stats())
  const mixRef = useRef(new VenueMix())
  const [mixing, setMixing] = useState<string | null>(null)
  const [fastChai, setFastChai] = useState(true)

  useEffect(() => { engine.applySettings(settings); saveAudioSettings(settings) }, [settings])
  useEffect(() => engine.onCaption((t) => setCaptions((c) => [t, ...c].slice(0, 4))), [])
  useEffect(() => { const i = setInterval(() => setStats(engine.stats()), 500); return () => clearInterval(i) }, [])
  useEffect(() => { document.title = 'Sound gallery · Himalayan town' }, [])

  const groups = useMemo(() => {
    const g = new Map<string, SoundDef[]>()
    for (const s of catalogue.sounds) {
      const m = marks[s.id]?.status
      if (filter && !`${s.id} ${s.title}`.toLowerCase().includes(filter.toLowerCase())) continue
      if (statusFilter === 'unmarked' ? m : statusFilter !== 'all' && m !== statusFilter) continue
      if (!g.has(s.category)) g.set(s.category, [])
      g.get(s.category)!.push(s)
    }
    return g
  }, [marks, filter, statusFilter])

  const totals = useMemo(() => {
    const real = catalogue.sounds.filter((s) => s.kind !== 'slot')
    const counts = { approved: 0, replace: 0, reject: 0 }
    for (const s of real) { const m = marks[s.id]?.status; if (m) counts[m]++ }
    return { n: real.length, files: real.reduce((a, s) => a + s.variants.length, 0), webm: real.reduce((a, s) => a + sizeOf(s), 0), mp3: real.reduce((a, s) => a + sizeOf(s, 'mp3'), 0), ...counts }
  }, [marks])

  const setBus = (b: BusName, v: number) => setSettings((s) => ({ ...s, buses: { ...s.buses, [b]: v } }))

  return (
    <div style={{ background: C.bg, color: C.text, minHeight: '100vh', font: '14px/1.4 system-ui, sans-serif', padding: '14px 18px' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: 20, margin: 0 }}>Town sound library</h1>
        <span style={{ color: C.dim }}>{totals.n} sounds · {totals.files} files · {fmtKB(totals.webm)} Opus / {fmtKB(totals.mp3)} MP3 · reviewed: <span style={{ color: C.ok }}>{totals.approved} approved</span>, <span style={{ color: C.warn }}>{totals.replace} replace</span>, <span style={{ color: C.bad }}>{totals.reject} reject</span></span>
        <span style={{ color: C.dim, fontSize: 12 }}>{saved}</span>
      </div>

      <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', margin: '10px 0', padding: 10, background: C.panel, borderRadius: 8 }}>
        <button style={{ ...btn, background: engine.unlocked ? '#2f3b2c' : C.accent, color: engine.unlocked ? C.text : '#111' }} onClick={() => engine.unlock().then(() => setStats(engine.stats()))}>
          {engine.unlocked ? 'Sound on' : 'Turn sound on'}
        </button>
        {(['master', 'ambient', 'music', 'voice', 'interaction'] as const).map((b) => (
          <label key={b} style={{ fontSize: 12 }}>{b}{' '}
            <input type="range" min={0} max={1} step={0.01} value={b === 'master' ? settings.master : settings.buses[b]}
              onChange={(e) => b === 'master' ? setSettings((s) => ({ ...s, master: +e.target.value })) : setBus(b, +e.target.value)} style={{ width: 80, verticalAlign: 'middle' }} />
          </label>
        ))}
        <label><input type="checkbox" checked={settings.muted} onChange={(e) => setSettings((s) => ({ ...s, muted: e.target.checked }))} /> Mute all</label>
        <label><input type="checkbox" checked={settings.captions} onChange={(e) => setSettings((s) => ({ ...s, captions: e.target.checked }))} /> Captions</label>
        <button style={btn} onClick={() => engine.stopAll(0.3)}>Stop everything</button>
        <span style={{ color: C.dim, fontSize: 12 }}>{stats.state} · {stats.format} · {stats.voices} voices · {stats.loaded} loaded · {stats.decodedMB.toFixed(1)} MB decoded</span>
      </div>
      {settings.captions && captions.length > 0 && <div style={{ color: C.accent, marginBottom: 8 }}>{captions.join('  ')}</div>}

      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        {(['library', 'mixes', 'walk', 'events'] as const).map((t) => (
          <button key={t} style={{ ...btn, background: tab === t ? C.accent : btn.background, color: tab === t ? '#111' : C.text }} onClick={() => setTab(t)}>
            {t === 'library' ? 'Library' : t === 'mixes' ? 'Venue mixes' : t === 'walk' ? 'Walk the zones' : 'Event hooks'}
          </button>
        ))}
        <button style={btn} onClick={() => exportMarks(marks)}>Export review</button>
      </div>

      {tab === 'library' && <>
        <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
          <input placeholder="filter by id or title" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ ...btn, cursor: 'text', width: 240 }} />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} style={btn}>
            <option value="all">all</option><option value="unmarked">not reviewed</option><option value="approved">approved</option><option value="replace">replace</option><option value="reject">reject</option>
          </select>
        </div>
        {[...groups].map(([cat, list]) => (
          <section key={cat} style={{ marginBottom: 14 }}>
            <h2 style={{ fontSize: 15, color: C.accent, margin: '12px 0 2px', textTransform: 'capitalize' }}>{cat} <span style={{ color: C.dim, fontWeight: 400 }}>({list.length})</span></h2>
            {list.map((s) => <SoundRow key={s.id} s={s} mark={marks[s.id] ?? {}} onMark={(p) => update(s.id, p)} />)}
          </section>
        ))}
      </>}

      {tab === 'mixes' && <div>
        <p style={{ color: C.dim }}>Plays a venue collection together: loops at once, one-shots at random gaps. The café also runs the chai cycle (adrak bouts, kettle, pour, cup). Nothing here is placed in the town yet.</p>
        <label><input type="checkbox" checked={fastChai} onChange={(e) => setFastChai(e.target.checked)} /> fast chai cycle for the demo (gaps 8–25 s instead of 60–300 s)</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10, marginTop: 10 }}>
          {Object.entries(catalogue.collections).map(([id, desc]) => {
            const ids = engine.soundsIn([id])
            const bytes = ids.reduce((a, i) => a + sizeOf(engine.catalogue.get(i)!), 0)
            return (
              <div key={id} style={{ background: C.panel, padding: 10, borderRadius: 8 }}>
                <div style={{ fontWeight: 600 }}>{id}</div>
                <div style={{ color: C.dim, fontSize: 12, minHeight: 34 }}>{desc}</div>
                <div style={{ color: C.dim, fontSize: 12 }}>{ids.length} sounds · {fmtKB(bytes)} Opus</div>
                <button style={{ ...btn, marginTop: 6 }} onClick={() => {
                  mixRef.current.stop()
                  if (mixing === id) return setMixing(null)
                  setMixing(id)
                  void mixRef.current.start(id, fastChai)
                }}>{mixing === id ? '■ Stop mix' : '▶ Play mix'}</button>
              </div>
            )
          })}
        </div>
      </div>}

      {tab === 'walk' && <WalkMap engine={engine} config={example} />}

      {tab === 'events' && <div>
        <p style={{ color: C.dim }}>Named hooks for future animations: <code>engine.emit('wish.bloom', {'{'} pos, eventId, origin {'}'})</code>. Remote events are de-duplicated by eventId; local-only events never play for other players.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {Object.entries(AUDIO_EVENTS).map(([name, ev]) => (
            <button key={name} style={btn} title={ev.sounds.join(', ')} onClick={async () => {
              await engine.unlock()
              await Promise.all(ev.sounds.map((s) => engine.load(s)))
              engine.emit(name, { eventId: `${name}-${Date.now()}` })
            }}>{name}{ev.localOnly ? ' (local)' : ''}</button>
          ))}
        </div>
        <FootstepDemo />
      </div>}
    </div>
  )
}

function FootstepDemo() {
  const [on, setOn] = useState<string | null>(null)
  const t = useRef(0)
  useEffect(() => {
    if (!on) return
    const [mat, pace] = on.split(':')
    const speed = pace === 'run' ? 3.5 : 1.4
    const step = () => { engine.onFootstep(mat as 'snow', speed); t.current = window.setTimeout(step, (pace === 'run' ? 330 : 540) + Math.random() * 40) }
    void engine.unlock().then(() => engine.loadCollections(['town', 'spring', 'cafe'])).then(step)
    return () => clearTimeout(t.current)
  }, [on])
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>Footsteps: <code>engine.onFootstep(material, speed)</code></div>
      {['snow', 'stone', 'wood', 'bridge'].flatMap((m) => ['walk', 'run'].map((p) => `${m}:${p}`)).map((k) => (
        <button key={k} style={{ ...btn, marginRight: 4, background: on === k ? C.accent : btn.background, color: on === k ? '#111' : C.text }} onClick={() => setOn(on === k ? null : k)}>{k}</button>
      ))}
    </div>
  )
}
