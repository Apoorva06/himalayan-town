// Temple cost in the town (V04 merge): its own surface shader vs the same textures in stock materials, paired runs.
//   node scripts/fps-v04-temple.mjs [baseUrl]
import { chromium } from '@playwright/test'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const VIEWS = { outside: '31,3.5,-50,46.5,5,-57', porch: '38,2.2,-57.5,48,2,-57' }
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
const out = {}
for (let round = 0; round < 3; round++) {
  for (const mode of ['surface', 'light']) {
    for (const [view, cam] of Object.entries(VIEWS)) {
      await p.goto(`${base}?town=new&test&light=dusk&temple=${mode}&cam=${cam}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
      await p.waitForFunction(() => window.__town?.ready, null, { timeout: 90000 })
      await p.evaluate(() => window.__town.ready())
      await p.waitForTimeout(3000)
      const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 5000) requestAnimationFrame(f); else r(n / ((performance.now() - t0) / 1000)) }; requestAnimationFrame(f) }))
      const s = await p.evaluate(() => ({ calls: window.__town.stats.calls, programs: window.__town.stats.programs }))
      ;(out[`${mode} ${view}`] ??= []).push(Math.round(fps * 10) / 10)
      out[`${mode} ${view} calls/programs`] = [s.calls, s.programs]
    }
  }
}
console.log(JSON.stringify(out))
await b.close()
