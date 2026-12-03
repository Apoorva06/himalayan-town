// Wishing ritual POC: review screenshots and measurements (FPS, draw calls, GPU memory estimate).
//   npx vite --port 5196   (in another terminal)   then   node tools/ritual/capture.mjs [--no-shots]
// Runs headless Chrome on the laptop GPU (ANGLE D3D11) with vsync off, so FPS is uncapped.
// The "low tier, throttled" row adds 4x CPU throttling (Chrome DevTools); the GPU cannot be throttled.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = resolve(ROOT, 'docs/renders/ritual')
const BASE = process.env.RITUAL_URL ?? 'http://localhost:5196/?ritual=1'
const shots = !process.argv.includes('--no-shots')
const measureRuns = !process.argv.includes('--shots-only')
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const problems = []
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`page: ${e.message}`))
const r = (fn, ...args) => page.evaluate(([f, a]) => window.__ritual[f](...a), [fn, args])
const wait = (ms) => page.waitForTimeout(ms)

async function open(query) {
  await page.goto(`${BASE}&${query}`, { timeout: 180_000 })
  await page.waitForFunction(() => window.__ritual && window.__ritual.stats().fps > 0, null, { timeout: 180_000 })
  await wait(1500)
}
async function shot(name) { if (shots) await page.screenshot({ path: resolve(OUT, `${name}.png`) }) }
async function measure(seconds = 5) {
  await wait(1500)
  const s = []
  for (let i = 0; i < seconds * 2; i++) { await wait(500); s.push(await r('stats')) }
  const fps = s.map((x) => x.fps)
  const last = s[s.length - 1]
  return { fps: Math.round(fps.reduce((a, b) => a + b) / fps.length), fpsMin: Math.round(Math.min(...fps)), frameMs: +(1000 / (fps.reduce((a, b) => a + b) / fps.length)).toFixed(2),
    calls: last.calls, triangles: last.triangles, lights: last.lights, gpuMB: +last.gpuMB.toFixed(1) }
}

const results = []
await open('view=tree&tier=high&light=night&wishes=50')
const renderer = await page.evaluate(() => window.__ritual.renderer)

// 1. performance: tiers x wish counts (night, wishing-tree view, wide camera)
for (const [tier, throttle] of measureRuns ? [['high', 1], ['low', 1], ['low', 4]] : []) {
  await open(`view=tree&tier=${tier}&light=night&wishes=0`)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  for (const n of [0, 50, 200, 500]) {
    await r('setCount', n)
    results.push({ view: 'tree', tier, cpuThrottle: throttle, wishes: n, ...(await measure()) })
  }
  await r('setCeremony', true)
  results.push({ view: 'tree+ceremony', tier, cpuThrottle: throttle, wishes: 500, ...(await measure()) })
  await r('setCeremony', false)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  await open(`view=reflection&tier=${tier}&light=night`)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  results.push({ view: 'reflection', tier, cpuThrottle: throttle, wishes: 0, ...(await measure()) })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
}
for (const x of results) console.log(`${x.view.padEnd(14)} ${x.tier.padEnd(4)} cpu×${x.cpuThrottle} wishes ${String(x.wishes).padStart(3)}  ${String(x.fps).padStart(4)} fps (min ${x.fpsMin})  ${x.calls} calls  ${(x.triangles / 1000).toFixed(0)}k tris  lights ${x.lights}  ~${x.gpuMB} MB`)

// 2. screenshots
if (shots) {
  for (const light of ['dusk', 'lantern', 'night']) {
    await open(`view=tree&tier=high&light=${light}&wishes=200`)
    await shot(`tree-200-${light}`)
  }
  await open('view=tree&tier=high&light=night&wishes=500')
  await shot('tree-500-night')
  await r('setCeremony', true); await wait(2500); await shot('ceremony-wave-2s'); await wait(5000); await shot('ceremony-together-7s')
  // the ritual: write, carry, tie, bloom
  await open('view=tree&tier=high&light=lantern&wishes=200')
  await page.locator('textarea').fill('May my mother walk in the hills again · माँ फिर पहाड़ों में चलें')
  await wait(800)
  await page.locator('canvas').nth(1).screenshot({ path: resolve(OUT, 'ribbon-preview.png') })
  await r('carry'); await r('setPreset', 1); await wait(800); await shot('ritual-1-carry')
  await r('tie'); await wait(2700); await shot('ritual-2-tied-bud')
  await wait(1500); await shot('ritual-3-blooming')
  await wait(2500); await shot('ritual-4-bloomed')
  for (const tier of ['high', 'low']) for (const light of ['dusk', 'night']) {
    await open(`view=reflection&tier=${tier}&light=${light}`)
    await shot(`reflection-${tier}-${light}`)
  }
}

const out = { date: new Date().toISOString(), url: BASE, renderer, viewport: '1600x900', results, problems }
if (measureRuns) writeFileSync(resolve(OUT, 'measurements.json'), JSON.stringify(out, null, 2))
console.log(`renderer: ${renderer}\nproblems: ${problems.length ? problems.join('\n') : 'none'}`)
await browser.close()
