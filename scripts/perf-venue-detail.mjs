// Before/after measurement for far-away low detail (T2, 4 Dec 2026), on the real graphics card (installed Chrome, GPU on).
//
//     node scripts/perf-venue-detail.mjs [outDir] [baseUrl]        (npm run build; npx vite preview --port 4173 first)
//
// 1. The same fixed camera spots (src/app/testMode.ts vd-*) in three states:
//      before = full interior + lantern glass transmission (?detail=full&transmission=1), the state before T2;
//      glass  = full interior, no transmission (?detail=full): the lantern fix alone;
//      after  = both (the default now).
//    For each: frame times (median, 95th percentile, fps), draw calls, triangles, live textures and geometries, shader
//    programs, JavaScript heap; and a screenshot at <outDir>/<state>/<spot>.png for the side-by-side comparison.
// 2. A continuous walk from the International café's doorstep to The Mountain Table's porch and back (before and after),
//    recorded as video, with every frame's time and draw calls and the moments the detail level changes.
// Animations are frozen by ?test=1, so every frame of a fixed spot draws the same thing. Vsync caps Chrome at 60 fps.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, readdirSync, renameSync } from 'node:fs'

const out = process.argv[2] ?? 'docs/perf/venue-detail'
const base = process.argv[3] ?? 'http://localhost:4173'
const SPOTS = (process.env.SPOTS ?? 'vd-ic-window,vd-ic-door,vd-street,vd-square,vd-band,mt-entrance').split(',')
const STATES = { before: '&detail=full&transmission=1', glass: '&detail=full', after: '' }
const WARM = Number(process.env.WARM ?? 8000), SAMPLE = Number(process.env.SAMPLE ?? 5000)
const ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info']
mkdirSync(out, { recursive: true })

const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]
const summary = (p) => ({
  fps: +(1000 / (p.frameMs.reduce((s, x) => s + x, 0) / p.frameMs.length)).toFixed(1),
  frameMedian: +med(p.frameMs).toFixed(1), frameP95: +pct(p.frameMs, 0.95).toFixed(1), frameMax: +Math.max(...p.frameMs).toFixed(1),
  calls: med(p.calls), triangles: med(p.triangles), textures: p.textures, geometries: p.geometries, programs: p.programs,
})

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ARGS })
const results = { date: new Date().toISOString(), spots: {}, walk: {}, errors: [] }

// 1. fixed spots
for (const [state, q] of Object.entries(STATES)) {
  mkdirSync(`${out}/${state}`, { recursive: true })
  for (const spot of SPOTS) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
    page.on('pageerror', (e) => results.errors.push(`${state} ${spot}: ${e.message}`))
    await page.goto(`${base}/?test=1&perf=1&shot=${spot}${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await page.locator('canvas').waitFor()
    await page.waitForFunction(() => typeof window.__perf === 'function', null, { timeout: 180000 })
    await page.waitForTimeout(WARM)
    await page.evaluate(() => window.__perfReset?.())
    await page.waitForTimeout(SAMPLE)
    const p = await page.evaluate(() => ({ ...window.__perf(), heap: performance.memory?.usedJSHeapSize ?? 0, detail: window.__venueDetail?.mountainTable }))
    await page.screenshot({ path: `${out}/${state}/${spot}.png`, timeout: 120000 })
    results.gpu = p.gpu
    results.spots[spot] = { ...results.spots[spot], [state]: { ...summary(p), heapMB: +(p.heap / 1048576).toFixed(1), detail: p.detail } }
    console.log(`${state.padEnd(6)} ${spot.padEnd(13)} ${JSON.stringify(results.spots[spot][state])}`)
    await page.close()
  }
}

// 2. the walk between the two cafés (steered by position: window.__player, test mode)
const ROUTE = [{ x: 23.3, z: -12 }, { x: 19.5, z: -3 }, { x: 9, z: 2.5 }, { x: 5.2, z: 6.5 }, { x: 5.2, z: 9.6 }]
for (const state of ['before', 'after']) {
  const dir = `${out}/walk-${state}`
  mkdirSync(dir, { recursive: true })
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } })
  const page = await context.newPage()
  page.on('pageerror', (e) => results.errors.push(`walk ${state}: ${e.message}`))
  await page.goto(`${base}/?test=1&perf=1&pose=ic-doorstep${STATES[state]}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.locator('canvas').waitFor()
  await page.waitForFunction(() => typeof window.__player === 'function', null, { timeout: 180000 })
  await page.waitForTimeout(WARM)
  const where = () => page.evaluate(() => window.__player())
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
  const burst = async (keys, ms) => { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(ms); for (const k of keys) await page.keyboard.up(k) }
  let RIGHT = 'd'
  { const h0 = (await where()).heading; await burst(['d'], 200); RIGHT = (await where()).heading < h0 ? 'd' : 'a' }
  const changes = []
  let lastFull = null
  const watch = async () => {
    const s = await page.evaluate(() => ({ d: window.__venueDetail?.mountainTable, p: window.__player() }))
    if (s.d && s.d.full !== lastFull) { changes.push({ t: Date.now(), full: s.d.full, at: s.p }); lastFull = s.d.full }
  }
  async function goto(target) {
    let last = null, still = 0
    for (let i = 0; i < 300; i++) {
      const p = await where(), dx = target.x - p.x, dz = target.z - p.z, dist = Math.hypot(dx, dz)
      if (dist < 0.4) return true
      const d = wrap(Math.atan2(dx, dz) - p.heading)
      const turn = d < 0 ? RIGHT : RIGHT === 'd' ? 'a' : 'd'
      await burst(Math.abs(d) > 0.5 ? [turn] : Math.abs(d) > 0.1 ? ['w', turn] : ['w'], Math.abs(d) > 0.5 ? Math.min(400, (Math.abs(d) / 2.2) * 800) : Math.min(600, (dist / 4.5) * 800))
      await watch()
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.02) { if (++still > 8) return false } else still = 0
      last = p
    }
    return false
  }
  await page.evaluate(() => window.__perfReset?.())
  const t0 = Date.now(), reached = []
  for (const w of ROUTE) reached.push(await goto(w))
  for (const w of [...ROUTE].reverse().slice(1)) reached.push(await goto(w))
  const p = await page.evaluate(() => window.__perf())
  results.walk[state] = { ...summary(p), seconds: (Date.now() - t0) / 1000, reached, changes: changes.map((c) => ({ s: (c.t - t0) / 1000, full: c.full, x: +c.at.x.toFixed(1), z: +c.at.z.toFixed(1) })) }
  writeFileSync(`${dir}/frames.json`, JSON.stringify({ frameMs: p.frameMs, calls: p.calls, triangles: p.triangles }))
  console.log(`walk ${state}: ${JSON.stringify(results.walk[state])}`)
  await context.close()
  const video = readdirSync(dir).find((f) => f.endsWith('.webm') && f !== 'walk.webm')
  if (video) renameSync(`${dir}/${video}`, `${dir}/walk.webm`)
}

await browser.close()
writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 1))
console.log(`GPU: ${results.gpu}`)
if (results.errors.length) console.log('page errors:', results.errors)
