// What does the main thread do in a frame while nothing happens? CPU profile, 4 s standing at the arrival (6 Dec 2026).
//     node scripts/diag/cpu-still.mjs [baseUrl] [extraQuery]
import { chromium } from '@playwright/test'
const base = process.argv[2] ?? 'http://127.0.0.1:5220', extra = process.argv[3] ?? ''
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?town=new&test=1&pose=entrance&light=twilight${extra}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__nav, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
await page.waitForTimeout(4000)
console.log('GPU', await page.evaluate(() => { const gl = window.__town.gl.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?' }))
const cdp = await page.context().newCDPSession(page)
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start')
await page.waitForTimeout(4000)
const { profile } = await cdp.send('Profiler.stop')
const self = new Map(), byId = new Map(profile.nodes.map((n) => [n.id, n]))
const dt = profile.timeDeltas; let total = 0
profile.samples.forEach((id, i) => { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-2).join('/')}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) ?? 0) + dt[i]); total += dt[i] })
console.log('total ms', (total / 1000).toFixed(0))
;[...self].sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log((v / 1000).toFixed(0).padStart(6), k))
await browser.close()
