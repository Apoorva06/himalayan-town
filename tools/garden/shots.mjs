// Review screenshots and the performance audit of the Whispering Garden preview (needs `npx vite --port 5208`).
//
//   node tools/garden/shots.mjs                    # overview, entrance, seated, chair at dusk and lantern-evening -> docs/renders/whispering-garden/
//   node tools/garden/shots.mjs perf               # fps, draw calls, triangles, point lights: high/low, close/far -> perf.json
//   node tools/garden/shots.mjs one <shot> <time>  # one shot
//
// Installed Chrome, headed, on the laptop GPU (as tools/fortune/shots.mjs), so the numbers are real.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = path.join(ROOT, 'docs', 'renders', 'whispering-garden')
const URL = process.env.GARDEN_URL ?? 'http://localhost:5208/'
const args = process.argv.slice(2)
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist', '--window-position=0,0', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
page.setDefaultTimeout(240000)
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

async function open(query) {
  await page.goto(`${URL}?venue=garden&clean=1${query}`)
  await page.waitForFunction(() => window.__garden?.ready === true, null, { timeout: 300000 })
  await page.waitForTimeout(2500)
}

if (args[0] === 'perf') {
  const rows = []
  for (const q of ['high', 'low']) {
    for (const shot of ['overview', 'entrance', 'corner', 'seated', 'far']) {
      await open(`&q=${q}&shot=${shot}&time=evening`)
      await page.waitForTimeout(5000)
      const s = await page.evaluate(() => ({ ...window.__garden, gpu: (() => { const g = document.querySelector('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown' })() }))
      rows.push({ quality: q, shot, fps: s.fps, drawCalls: s.calls, triangles: s.triangles, points: s.points, textures: s.textures, programs: s.programs, pointLights: s.pointLights, gpu: s.gpu })
      console.log(rows.at(-1))
    }
  }
  writeFileSync(path.join(OUT, 'perf.json'), JSON.stringify({ date: new Date().toISOString(), note: 'preview scene incl. surroundings and 6 figures; vsync off', rows }, null, 1))
} else {
  // corner-noangithi: the same view with the proposed angithi switched off (&angithi=0)
  const list = args[0] === 'one' ? [[args[1], args[2] ?? 'evening']] : ['entrance', 'corner', 'corner-noangithi', 'seated', 'overview', 'perimeter', 'harsingar', 'floor', 'cones-1m'].flatMap((s) => [[s, 'dusk'], [s, 'evening']])
  for (const [shot, time] of list) {
    const off = shot.endsWith('-noangithi'), dbg = shot.endsWith('-debug')
    await open(`&shot=${shot.replace('-noangithi', '').replace('-debug', '')}&time=${time}${off ? '&angithi=0' : ''}${dbg ? '&debug=colliders' : ''}`)
    await page.screenshot({ path: path.join(OUT, `${shot}__${time}.png`) })
    console.log('shot', shot, time)
  }
}
if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 10))
await browser.close()
