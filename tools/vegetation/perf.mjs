// Paired performance benchmark of a vegetation playground scene. The configurations alternate (A B C D E, A B C D E, ...)
// so background load on the laptop affects them alike; the result per configuration is the median of its passes.
// Needs the dev server: npx vite --port 5192
//
//   node tools/vegetation/perf.mjs [--view grove] [--round 1] [--passes 3]
//
// Writes docs/renders/trees/perf-<view>.json.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
const VIEW = arg('--view', 'grove'), ROUND = arg('--round', '1'), PASSES = Number(arg('--passes', '3'))
const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
await page.goto(`http://localhost:5192/?vegetation=1&panel=0&round=${ROUND}&view=${VIEW}&light=dusk&fog=0.014`, { timeout: 240_000 })
await page.waitForFunction(() => window.__veg?.ready() && window.__veg.stats().vegTriangles > 0, null, { timeout: 240_000 })
const veg = (fn, ...a) => page.evaluate(([f, x]) => window.__veg[f](...x), [fn, a])
const wait = (ms) => page.waitForTimeout(ms)
const CONFIGS = {
  'high: shadows, alpha test': { profile: 'high', shadows: true, a2c: false, wind: false },
  'high, shadows off': { profile: 'high', shadows: false, a2c: false, wind: false },
  'high + alpha-to-coverage': { profile: 'high', shadows: true, a2c: true, wind: false },
  'high + wind': { profile: 'high', shadows: true, a2c: false, wind: true },
  'low (mobile stand-in)': { profile: 'low', shadows: false, a2c: false, wind: false },
}
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }
async function sample(seconds = 5) {
  await wait(4000) // recompiles, re-bakes and texture uploads settle
  const fps = []
  for (let i = 0; i < seconds; i++) { await wait(1000); fps.push((await veg('stats')).fps) }
  const s = await veg('stats')
  return { fps: median(fps), calls: s.calls, triangles: s.triangles }
}
const runs = Object.fromEntries(Object.keys(CONFIGS).map((k) => [k, []]))
for (let pass = 0; pass < PASSES; pass++) for (const [name, cfg] of Object.entries(CONFIGS)) {
  await veg('set', cfg)
  runs[name].push(await sample())
}
await veg('set', CONFIGS['low (mobile stand-in)'])
const cdp = await page.context().newCDPSession(page)
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
const throttled = []
for (let pass = 0; pass < PASSES; pass++) throttled.push(await sample())
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
const result = { date: new Date().toISOString(), view: VIEW, viewport: '1600x900', passes: PASSES,
  configs: Object.fromEntries(Object.entries(runs).map(([k, v]) => [k, { fpsMedian: median(v.map((x) => x.fps)), fpsAll: v.map((x) => Math.round(x.fps)), calls: v[0].calls, triangles: v[0].triangles }])),
  lowCpu4x: { fpsMedian: median(throttled.map((x) => x.fps)), fpsAll: throttled.map((x) => Math.round(x.fps)) } }
mkdirSync(resolve(ROOT, 'docs/renders/trees'), { recursive: true })
writeFileSync(resolve(ROOT, `docs/renders/trees/perf-${VIEW}.json`), JSON.stringify(result, null, 1))
console.log(JSON.stringify(result, null, 1))
await browser.close()
