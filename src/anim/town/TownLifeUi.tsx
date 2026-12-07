// The debug list for ?anim=town: every venue's animations with a toggle and a status (bound / waiting / missing),
// test events (ring the bell, ask Mithu, light the diya), live numbers, and Approve / Replace / Reject per venue
// (saved with the gallery's marks: src/anim/review.json, keys venue.<id>).
import { useEffect, useState, type CSSProperties } from 'react'
import { makeEventId, townBus } from '../../events/bus'
import { approvePending, startClosingCeremony } from '../../world/town/ritualTown'
import { loadReview, saveReview, type ReviewFile, type Verdict } from '../playground/review'
import { townScheduler } from '../town'
import { useTownLife, VENUES } from './TownLife'
import { MithuVisit } from './MithuVisit'

let n = 0
const send = (name: string, extra: Record<string, unknown> = {}) => townBus.emit(name, { eventId: makeEventId('townlife', ++n), origin: 'local', startAt: townScheduler.time, ...extra })

/** The panel, and the visitor's fortune from Mithu (prompt action, slip). */
export default function TownLifeUi() {
  return <><TownLifePanel /><MithuVisit /></>
}

function TownLifePanel() {
  const { off, status, toggle, setVenue } = useTownLife()
  const [open, setOpen] = useState(true)
  const [review, setReview] = useState<ReviewFile>({ animations: {} })
  const [, tick] = useState(0)
  const [stats, setStats] = useState({ fps: 0, lights: 0 })
  useEffect(() => { loadReview().then(setReview) }, [])
  useEffect(() => {
    let frames = 0, last = performance.now(), raf = 0
    const loop = () => { frames++; raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    const id = window.setInterval(() => {
      const now = performance.now()
      let lights = 0
      ;(window as unknown as { __town?: { scene?: { traverse: (f: (o: { isLight?: boolean }) => void) => void } } }).__town?.scene?.traverse((o) => { if (o.isLight) lights++ })
      const s = { fps: Math.round((frames * 1000) / (now - last)), lights }
      frames = 0; last = now
      setStats(s); tick((x) => x + 1)
      ;(window as unknown as { __townLifeStats: unknown }).__townLifeStats = { ...s, animCpuMs: +townScheduler.stats.cpuMsAvg.toFixed(3), tasks: townScheduler.stats.tasks, frozen: townScheduler.stats.frozen, status: useTownLife.getState().status }
    }, 1000)
    return () => { cancelAnimationFrame(raf); window.clearInterval(id) }
  }, [])
  const mark = (id: string, v: Verdict, note?: string) => {
    const e = review.animations[id]
    const next = { animations: { ...review.animations, [id]: { status: v, note: note ?? e?.note ?? '', at: new Date().toISOString() } } }
    setReview(next); saveReview(next)
  }
  const box: CSSProperties = { position: 'fixed', top: 60, left: 8, width: 340, maxHeight: 'calc(100% - 140px)', overflowY: 'auto', background: 'rgba(14,18,30,0.88)', color: '#eef', font: '12px system-ui, sans-serif', padding: 8, borderRadius: 8, zIndex: 20 }
  const btn: CSSProperties = { font: 'inherit', fontSize: 11, padding: '1px 6px', margin: 2, borderRadius: 4, border: '1px solid #789', background: '#22303f', color: '#eef', cursor: 'pointer' }
  if (!open) return <button style={{ ...btn, position: 'fixed', top: 60, left: 8, zIndex: 20 }} onClick={() => setOpen(true)}>Venue life</button>
  const dot = (s?: string) => ({ display: 'inline-block', width: 7, height: 7, borderRadius: 4, marginRight: 5, background: s === 'bound' ? '#4caf6a' : s === 'missing' ? '#c0503c' : s === 'off' ? '#556' : '#d0a030' })
  return (
    <div style={box} data-testid="town-life">
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>Venue life (?anim=town)</b><button style={btn} onClick={() => setOpen(false)}>hide</button></div>
      <div style={{ opacity: 0.85, margin: '3px 0' }}>{stats.fps} fps · anim CPU {townScheduler.stats.cpuMsAvg.toFixed(3)} ms · {townScheduler.stats.tasks} tasks · lights {stats.lights} (never changes)</div>
      <SoundControl btn={btn} />
      <div>
        <button style={btn} onClick={() => send('temple.bell')}>ring the temple bell</button>
        <button style={btn} onClick={() => send('mithu.pick.start')}>ask Mithu for a card</button>
        <button style={btn} onClick={() => startClosingCeremony(true)} data-testid="closing-ceremony">closing ceremony: all wishes glow</button>
        <button style={btn} onClick={() => startClosingCeremony(false)}>end ceremony</button>
        <button style={btn} onClick={() => approvePending()}>approve shared wishes (moderation, dev)</button>
      </div>
      {Object.entries(VENUES).map(([vid, v]) => {
        const rid = `venue.${vid}`, r = review.animations[rid]
        return (
          <div key={vid} style={{ borderTop: '1px solid #2a3a4c', marginTop: 6, paddingTop: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <b style={{ flex: 1 }}>{v.title}</b>
              <button style={btn} onClick={() => setVenue(vid, true)}>all on</button>
              <button style={btn} onClick={() => setVenue(vid, false)}>all off</button>
            </div>
            {v.items.map((i) => {
              const key = `${vid}/${i.id}`, st = status[key]
              return (
                <label key={i.id} style={{ display: 'flex', gap: 4, alignItems: 'flex-start', margin: '2px 0' }} title={st?.note ?? ''}>
                  <input type="checkbox" checked={!off[key]} onChange={() => toggle(key)} />
                  <span style={dot(off[key] ? 'off' : st?.s)} />
                  <span style={{ opacity: off[key] ? 0.5 : 1 }}>{i.label}{st?.s === 'missing' ? ` (missing: ${st.note})` : ''}</span>
                </label>
              )
            })}
            <div>
              {(['approved', 'replace', 'rejected'] as Verdict[]).map((x) => (
                <button key={x} style={{ ...btn, background: r?.status === x ? (x === 'approved' ? '#2f6b3f' : x === 'replace' ? '#7a6020' : '#7a2a2a') : btn.background }} onClick={() => mark(rid, x)}>{x === 'approved' ? 'Approve' : x === 'replace' ? 'Replace' : 'Reject'}</button>
              ))}
              <input placeholder="note" defaultValue={r?.note ?? ''} onBlur={(e) => mark(rid, r?.status ?? 'pending', e.target.value)} style={{ width: 120, fontSize: 11, background: '#1a2533', color: '#eef', border: '1px solid #556' }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** "Sound on": the browser allows sound only after a click or key; this is the explicit switch (any click also works). */
function SoundControl({ btn }: { btn: CSSProperties }) {
  const [, tick] = useState(0)
  useEffect(() => { const id = window.setInterval(() => tick((x) => x + 1), 1000); return () => window.clearInterval(id) }, [])
  const ts = (window as unknown as { __townSound?: { stats: () => { voices: number; state: string; loaded: number }; unlock: () => Promise<unknown> } }).__townSound
  if (!ts) return <div style={{ opacity: 0.7 }}>Sound: off (?mute=1)</div>
  const st = ts.stats()
  const on = st.state === 'running'
  return (
    <div style={{ margin: '3px 0' }}>
      <button style={{ ...btn, background: on ? '#2f6b3f' : '#f28c28', color: on ? '#eef' : '#3b1406', fontWeight: 600 }} onClick={() => { void ts.unlock() }}>{on ? 'Sound on' : 'Turn sound on'}</button>
      <span style={{ opacity: 0.8 }}> {on ? `${st.voices} voices · ${st.loaded} sounds loaded · all sounds are candidates` : 'click anywhere or press a key to hear the town'}</span>
    </div>
  )
}
