// "Walk the zones" demo: a 2D top-down map of the EXAMPLE soundscape. Drag the listener dot; the engine mixes beds,
// positional sources, emitters and the chai cycle exactly as the town will. Per-frame work runs in a rAF loop on a
// canvas, outside React; React only shows a 4 Hz readout.
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { AudioEngine } from '../../audio/engine'
import { mix, toDb } from '../../audio/mixer'
import type { SoundscapeConfig, Vec2 } from '../../audio/types'

const W = 760, H = 520
const VIEW = { x0: -85, z0: -45, x1: 65, z1: 60 } // metres shown
const sx = (x: number) => ((x - VIEW.x0) / (VIEW.x1 - VIEW.x0)) * W
const sz = (z: number) => ((z - VIEW.z0) / (VIEW.z1 - VIEW.z0)) * H
const wx = (px: number) => VIEW.x0 + (px / W) * (VIEW.x1 - VIEW.x0)
const wz = (py: number) => VIEW.z0 + (py / H) * (VIEW.z1 - VIEW.z0)
const ppm = W / (VIEW.x1 - VIEW.x0)

export function WalkMap({ engine, config }: { engine: AudioEngine; config: SoundscapeConfig }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pos = useRef<Vec2>({ x: 0, z: 0 })
  const [readout, setReadout] = useState('')
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!running) return
    engine.setMusicTestTone(true)
    engine.setSoundscape(config)
    let raf = 0, last = performance.now(), lastText = 0
    const ref = mix({ x: 0, z: 0 }, config).audible['stage-music']
    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      engine.update(pos.current, 0, dt)
      const g = canvas.current?.getContext('2d')
      if (g) {
        const m = engine.lastMix ?? mix(pos.current, config)
        g.fillStyle = '#16130f'
        g.fillRect(0, 0, W, H)
        for (const z of config.zones) {
          const share = m.shares[z.id] ?? 0
          g.fillStyle = z.quiet ? `rgba(110,160,200,${0.12 + share * 0.4})` : z.indoor ? `rgba(220,150,80,${0.12 + share * 0.4})` : `rgba(150,180,110,${0.1 + share * 0.4})`
          g.strokeStyle = z.id === m.current ? '#f2d39b' : '#5a4a3c'
          g.beginPath()
          if (z.shape.type === 'circle') g.arc(sx(z.shape.x), sz(z.shape.z), z.shape.r * ppm, 0, Math.PI * 2)
          else g.rect(sx(z.shape.x - z.shape.w / 2), sz(z.shape.z - z.shape.d / 2), z.shape.w * ppm, z.shape.d * ppm)
          g.fill()
          g.stroke()
          g.fillStyle = '#efe6da'
          g.font = '12px system-ui'
          g.fillText(`${z.id}  ♪${z.musicAllowance}`, sx(z.shape.x) - 24, sz(z.shape.z) + 4)
        }
        for (const s of config.sources) {
          g.fillStyle = s.bus === 'music' ? '#e07a9a' : '#9ac7e0'
          g.beginPath(); g.arc(sx(s.pos.x), sz(s.pos.z), 4, 0, Math.PI * 2); g.fill()
        }
        for (const c of config.chai ?? []) { g.fillStyle = '#e0a458'; g.fillRect(sx(c.pos.x) - 4, sz(c.pos.z) - 4, 8, 8) }
        g.fillStyle = '#fff'
        g.beginPath(); g.arc(sx(pos.current.x), sz(pos.current.z), 7, 0, Math.PI * 2); g.fill()
        if (now - lastText > 250) {
          lastText = now
          const top = Object.entries(m.bedGains).filter(([, v]) => v > 0.01).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${toDb(v).toFixed(0)}dB`).join(', ')
          const st = engine.stats()
          setReadout(`zone: ${m.current ?? 'lanes (outdoor)'} · music allowance ${m.musicGain.toFixed(2)} · stage music ${toDb(m.audible['stage-music'] / ref).toFixed(1)} dB vs square · ${st.voices} voices, ${st.decodedMB.toFixed(1)} MB\nbeds: ${top}`)
        }
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); engine.setSoundscape(null); engine.setMusicTestTone(false) }
  }, [running, engine, config])

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.buttons !== 1 && e.type !== 'pointerdown') return
    const r = e.currentTarget.getBoundingClientRect()
    pos.current = { x: wx(((e.clientX - r.left) / r.width) * W), z: wz(((e.clientY - r.top) / r.height) * H) }
  }

  return (
    <div>
      <p style={{ color: '#a8998a', margin: '0 0 8px' }}>
        Example zones only (positions are made up; the real ones come after placement and terrain). Drag the white dot.
        The music bus has no songs yet: a soft <b>test tone</b> stands in for the main stage (pink dot) and the community stage, so you can hear the allowances
        (square 1.0, lanes 0.5, café 0.2, bonfire 0.15, Fortune/hall 0.1, spring and stars 0). Orange square: chai counter (real 60–300 s gaps).
      </p>
      <button style={{ background: '#e0a458', border: 0, borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }}
        onClick={async () => { await engine.unlock(); setRunning((r) => !r) }}>{running ? '■ Stop walking demo' : '▶ Start walking demo'}</button>
      <pre style={{ whiteSpace: 'pre-wrap', color: '#efe6da', minHeight: 40 }}>{readout}</pre>
      <canvas ref={canvas} width={W} height={H} style={{ width: '100%', maxWidth: W, touchAction: 'none', borderRadius: 8, cursor: 'crosshair' }}
        onPointerDown={move} onPointerMove={move} />
    </div>
  )
}
