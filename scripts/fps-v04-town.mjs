// Paired FPS check (V04): the original town and the new town (?town=new) at dusk, alternating, same browser and GPU.
//   node scripts/fps-v04-town.mjs [baseUrl]   (laptop GPU through ANGLE D3D11, headless, 1280x720)
import { chromium } from '@playwright/test'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const VIEWS = {
  'old town (tour start)': '?test',
  'new: arrival': '?town=new&test&light=dusk&cam=0.3,2,48.5,1.5,2.8,26',
  'new: square': '?town=new&test&light=dusk&cam=5,2.4,9,-3,3.8,-14',
  'new: overview': '?town=new&test&light=dusk&cam=28,58,72,0,0,-18',
}
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
const out = {}
for (let round = 0; round < 2; round++) {
  for (const [name, q] of Object.entries(VIEWS)) {
    await p.goto(base + q, { waitUntil: 'domcontentloaded', timeout: 120000 })
    if (q.includes('town=new')) { await p.waitForFunction(() => window.__town?.ready, null, { timeout: 60000 }); await p.evaluate(() => window.__town.ready()) }
    await p.waitForTimeout(4000)
    const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 5000) requestAnimationFrame(f); else r(n / ((performance.now() - t0) / 1000)) }; requestAnimationFrame(f) }))
    ;(out[name] ??= []).push(Math.round(fps * 10) / 10)
    console.log(name, round, fps.toFixed(1))
  }
}
console.log(JSON.stringify(out))
await b.close()
