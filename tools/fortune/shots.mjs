// Review screenshots and the performance audit of the House of Fortune preview (needs `npm run dev -- --port 5298`).
//
//   node tools/fortune/shots.mjs                 # the 8 brief §15 screenshots -> docs/renders/fortune/
//   node tools/fortune/shots.mjs perf            # draw calls, triangles, textures, FPS: high/low x outdoor/indoor
//   node tools/fortune/shots.mjs <shot> [...]    # chosen shots only (names in src/dev/FortunePreview.tsx SHOTS)
//
// Uses the installed Chrome, headed, on the laptop GPU (as tools/bench/run.mjs), so the numbers are real.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = path.join(ROOT, 'docs', 'renders', 'fortune')
const URL = process.env.HOF_URL ?? 'http://localhost:5298/'
const SHOTS = ['1-street-approach', '2-front-elevation', '3-mithu', '4-free-tarot', '5-tarot-room', '6-astrology-room', '7-golden-dusk', '8-lantern-evening', 'c1-sign-10m', 'c2-mithu-perch', 'c3-pillar-door', 'c4-tarot-table', 'c5-astro-desk', 'c6-free-card']
const args = process.argv.slice(2)
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: false, args: [...(process.env.SWIFT === '1' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), '--ignore-gpu-blocklist', '--window-position=0,0', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
page.setDefaultTimeout(process.env.SWIFT === '1' ? 300000 : 30000)
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

async function open(query) {
  await page.goto(`${URL}?venue=fortune${query}`)
  await page.waitForFunction(() => window.__hof?.ready === true, null, { timeout: 600000 })
  await page.waitForTimeout(2500)
}

if (args[0] === 'perf') {
  const rows = []
  for (const q of ['high', 'low']) {
    for (const [where, shot] of [['outdoor', '1-street-approach'], ['indoor', '5-tarot-room'], ['indoor (astrology)', '6-astrology-room'], ['far version (35 m)', 'far-35m']]) {
      await open(`&q=${q}&shot=${shot}&time=evening`)
      await page.waitForTimeout(5000)
      const s = await page.evaluate(() => ({ ...window.__hof, gpu: (() => { const g = document.querySelector('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown' })() }))
      rows.push({ quality: q, where, shot, fps: s.fps, drawCalls: s.calls, triangles: s.triangles, geometries: s.geometries, textures: s.textures, programs: s.programs, gpu: s.gpu })
      console.log(JSON.stringify(rows.at(-1)))
    }
  }
  writeFileSync(path.join(OUT, 'perf.json'), JSON.stringify({ date: new Date().toISOString(), viewport: '1600x900', rows, errors }, null, 1))
} else {
  for (const shot of args.length ? args : SHOTS) {
    // TIME=evening re-shoots chosen views in the lantern-lit evening, saved with an -evening suffix
    const time = process.env.TIME ?? (shot.startsWith('8') || shot.startsWith('c1') || shot.startsWith('c3') ? 'evening' : 'dusk')
    await open(`&shot=${shot}&time=${time}`)
    await page.screenshot({ path: path.join(OUT, `${shot}${process.env.TIME ? `-${time}` : ''}.png`) })
    console.log('wrote', shot)
  }
}
if (errors.length) console.log('page errors:', errors.slice(0, 10))
await browser.close()
