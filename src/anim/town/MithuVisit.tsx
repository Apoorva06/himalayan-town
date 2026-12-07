// A visitor asks Mithu for a fortune (?anim=town): at the mithu_station prompt the HUD offers "Ask Mithu for your
// fortune (E / tap)"; that emits mithu.pick.start with a stable event id and the chosen slip. The visitor keeps control:
// Mithu finishes his sequence (and lays the slip on the table) even if they walk away. When the slip is laid down
// (card.place with this visit's id) the paper slip opens on screen. One complimentary slip a day; asking again shows a
// polite note and lets the visitor re-open their slip.
import { useEffect, useState, type CSSProperties } from 'react'
import { townBus, type TownEvent } from '../../events/bus'
import { promptActions } from '../../world/signage/prompts'
import { townScheduler } from '../town'
import { canAsk, chooseFortune, dayKey, fortuneById, loadVisit, saveVisit, visitEventId, visitorId, VISIT_TEXT, type MithuVisitRecord } from './mithuFortune'

/** Opens the slip if Mithu cannot be seen doing it (not bound / far away): a little longer than his sequence. */
const FALLBACK_MS = 11000
/** The station's prompt id as the town carries it (venue id : houseOfFortune.json prompt id). */
const STATION = 'fortune_cabin:mithu_station'

export function MithuVisit() {
  const [slip, setSlip] = useState<string | null>(null)
  const [note, setNote] = useState<'again' | 'busy' | null>(null)
  const [pending, setPending] = useState<string | null>(null)

  useEffect(() => {
    promptActions[STATION] = {
      en: VISIT_TEXT.askEn, hi: VISIT_TEXT.askHi,
      run: () => {
        const rec = loadVisit(), now = new Date()
        if (!canAsk(rec, now)) { setNote('again'); return }
        if (pending) { setNote('busy'); return }
        const eventId = visitEventId(visitorId(), now.getTime())
        const r: MithuVisitRecord = { day: dayKey(now), cardId: chooseFortune(now.getTime() / 997, rec?.cardId), eventId }
        saveVisit(r)
        setPending(eventId); setNote('busy'); setSlip(null)
        townBus.emit('mithu.pick.start', { eventId, origin: 'local', startAt: townScheduler.time, data: { cardId: r.cardId } })
      },
    }
    return () => { delete promptActions[STATION] }
  }, [pending])

  // the slip opens when Mithu lays it down (this visit's card.place), or after a while if he is not animated
  useEffect(() => {
    if (!pending) return
    const open = () => { const r = loadVisit(); setPending(null); setNote(null); if (r) setSlip(r.cardId) }
    const off = townBus.on('card.place', (e: TownEvent) => { if (e.eventId?.startsWith(`${pending}/`)) open() })
    const t = window.setTimeout(open, FALLBACK_MS)
    return () => { off(); window.clearTimeout(t) }
  }, [pending])

  useEffect(() => {
    if (!note || note === 'busy') return
    const t = window.setTimeout(() => setNote(null), 6000)
    return () => window.clearTimeout(t)
  }, [note])

  // test hook: the visit flow's state (the automated walk-to-Mithu check reads it)
  ;(window as unknown as { __mithuVisit?: unknown }).__mithuVisit = { slip, note, pending, record: loadVisit() }

  const f = slip ? fortuneById(slip) : null
  return (
    <>
      {note && !slip && (
        <div role="status" data-testid="mithu-note" style={noteStyle}>
          {note === 'busy' ? <>{VISIT_TEXT.busyEn}<div style={{ fontSize: 14, opacity: 0.85 }}>{VISIT_TEXT.busyHi}</div></> : (
            <>
              {VISIT_TEXT.againEn}<div style={{ fontSize: 14, opacity: 0.85 }}>{VISIT_TEXT.againHi}</div>
              <button style={reopen} onClick={() => { const r = loadVisit(); if (r) setSlip(r.cardId); setNote(null) }}>{VISIT_TEXT.reopenEn} · {VISIT_TEXT.reopenHi}</button>
            </>
          )}
        </div>
      )}
      {f && (
        <div style={backdrop} onClick={() => setSlip(null)}>
          <div role="dialog" aria-label="Mithu's fortune slip" data-testid="mithu-slip" style={paper} onClick={(e) => e.stopPropagation()}>
            <div style={fold} />
            <div style={head}>मिट्ठू की पर्ची · Mithu's slip</div>
            <div style={rule} />
            <p style={en}>{f.en}</p>
            <p style={hi} lang="hi">{f.hi}</p>
            <div style={rule} />
            <div style={foot}>Kismat Ka Pitara · किस्मत का पिटारा</div>
            <div style={stamp} aria-hidden>मि</div>
            <button aria-label="Close the slip" onClick={() => setSlip(null)} style={close}>×</button>
          </div>
        </div>
      )}
    </>
  )
}

// a small, slightly crooked paper slip: warm parchment, fibres and foxing from layered gradients, deckled edges from a
// jagged clip-path, ink in the House of Fortune's maroon and a red seal; it unfolds when it opens
const deckle = (() => {
  const pts: string[] = []
  const n = 22
  for (let i = 0; i <= n; i++) pts.push(`${(i / n) * 100}% ${i % 2 ? 0.9 : 0}%`)
  for (let i = 0; i <= n; i++) pts.push(`${i % 2 ? 99.2 : 100}% ${(i / n) * 100}%`)
  for (let i = n; i >= 0; i--) pts.push(`${(i / n) * 100}% ${i % 2 ? 99.1 : 100}%`)
  for (let i = n; i >= 0; i--) pts.push(`${i % 2 ? 0.8 : 0}% ${(i / n) * 100}%`)
  return `polygon(${pts.join(',')})`
})()
const INK = '#5a1a14'
const backdrop: CSSProperties = { position: 'fixed', inset: 0, background: 'rgba(10,8,14,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 40 }
const paper: CSSProperties = {
  position: 'relative', width: 'min(330px, calc(100vw - 32px))', padding: '26px 26px 22px', color: INK, clipPath: deckle,
  background: [
    'radial-gradient(ellipse at 18% 12%, rgba(150,100,40,0.18), transparent 38%)',
    'radial-gradient(ellipse at 85% 90%, rgba(130,80,30,0.22), transparent 42%)',
    'radial-gradient(circle at 70% 25%, rgba(160,110,50,0.10) 0 2px, transparent 3px)',
    'repeating-linear-gradient(8deg, rgba(120,90,50,0.035) 0 1px, transparent 1px 4px)',
    'linear-gradient(170deg, #f6ead0, #ecdcb8 60%, #e4d0a6)',
  ].join(','),
  boxShadow: '0 10px 30px rgba(0,0,0,0.45)', transform: 'rotate(-1.6deg)', animation: 'mithuSlipOpen 0.6s ease-out',
  fontFamily: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif', textAlign: 'center',
}
const fold: CSSProperties = { position: 'absolute', left: 0, right: 0, top: '50%', height: 1, background: 'linear-gradient(90deg, transparent, rgba(90,60,30,0.18), transparent)' }
const head: CSSProperties = { fontSize: 13, letterSpacing: 1.5, textTransform: 'uppercase', opacity: 0.8 }
const rule: CSSProperties = { height: 1, margin: '10px 30px', background: `linear-gradient(90deg, transparent, ${INK}88, transparent)` }
const en: CSSProperties = { fontSize: 19, fontStyle: 'italic', lineHeight: 1.4, margin: '6px 0 10px' }
const hi: CSSProperties = { fontSize: 17, lineHeight: 1.55, margin: 0, fontFamily: '"Noto Serif Devanagari", "Nirmala UI", "Mangal", serif' }
const foot: CSSProperties = { fontSize: 12, opacity: 0.7 }
const stamp: CSSProperties = { position: 'absolute', right: 18, bottom: 14, width: 34, height: 34, borderRadius: '50%', background: 'radial-gradient(circle at 40% 35%, #b63a2c, #7c1c14)', color: '#f3d9b0', fontSize: 15, lineHeight: '34px', transform: 'rotate(12deg)', boxShadow: 'inset 0 0 0 2px rgba(255,220,180,0.25)' }
const close: CSSProperties = { position: 'absolute', top: 6, right: 12, border: 'none', background: 'transparent', color: INK, fontSize: 24, cursor: 'pointer', fontFamily: 'Georgia, serif' }
const noteStyle: CSSProperties = { position: 'fixed', left: '50%', bottom: 215, transform: 'translateX(-50%)', padding: '8px 16px', borderRadius: 10, background: '#2a1a12ee', border: '1px solid #ffd27a88', color: '#ffe9c8', font: '16px Georgia, serif', textAlign: 'center', zIndex: 30, maxWidth: 'calc(100vw - 32px)' }
const reopen: CSSProperties = { marginTop: 6, padding: '4px 12px', borderRadius: 8, border: '1px solid #ffd27a', background: '#4a2616', color: '#ffe9b8', font: '14px Georgia, serif', cursor: 'pointer' }

// the unfold: injected once (no stylesheet file for one keyframe)
if (typeof document !== 'undefined' && !document.getElementById('mithu-slip-kf')) {
  const s = document.createElement('style')
  s.id = 'mithu-slip-kf'
  s.textContent = '@keyframes mithuSlipOpen { from { transform: rotate(-6deg) scale(0.55, 0.15); opacity: 0 } 60% { transform: rotate(-2deg) scale(1.02, 1.03); opacity: 1 } to { transform: rotate(-1.6deg) scale(1) } }'
  document.head.appendChild(s)
}
