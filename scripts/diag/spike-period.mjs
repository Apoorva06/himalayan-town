// Frame-time spikes: standing still and walking at the arrival, with the shader-program count per frame (6 Dec 2026).
//     node scripts/diag/spike-period.mjs [baseUrl=http://127.0.0.1:5220] [extraQuery]
import { chromium } from '@playwright/test'
const base = process.argv[2] ?? 'http://127.0.0.1:5220', extra = process.argv[3] ?? ''
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?town=new&test=1&pose=entrance&light=twilight${extra}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__nav, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
await page.waitForTimeout(4000)
for (const walk of [0, 1]) {
  const r = await page.evaluate((walk) => new Promise((res) => {
    const N = window.__nav; N.player.x = 0; N.player.z = 46; N.player.heading = Math.PI; N.input.forward = walk
    const f = []; let last = performance.now(), n = 0
    const obs = new PerformanceObserver((l) => l.getEntries().forEach((e) => f.push(['long', +e.startTime.toFixed(0), +e.duration.toFixed(0)])))
    try { obs.observe({ entryTypes: ['longtask'] }) } catch {}
    const tick = (t) => { f.push([n++, +(t - last).toFixed(1), window.__town.stats.programs, window.__town.stats.calls]); last = t; if (n < 360) requestAnimationFrame(tick); else { N.input.forward = 0; obs.disconnect(); res(f) } }
    requestAnimationFrame(tick)
  }), walk)
  const frames = r.filter((x) => x[0] !== 'long'), ft = frames.map((x) => x[1]).sort((a, b) => a - b)
  const med = ft[ft.length >> 1]
  const sp = frames.filter((x) => x[1] > Math.max(33.4, 2 * med))
  console.log(walk ? 'WALK' : 'STILL', 'median', med, 'p95', ft[Math.floor(ft.length * 0.95)], 'spikes', sp.length, 'at', sp.map((x) => `${x[0]}:${x[1]}ms/p${x[2]}`).join(' '))
  console.log(' longtasks', r.filter((x) => x[0] === 'long').map((x) => x[2]).join(','))
}
await browser.close()
