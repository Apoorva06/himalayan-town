// Stream playground captures and measurements (W08.1), in real Chrome on this computer's graphics chip.
// Needs the dev server: npx vite --port 5194
//   node tools/stream/capture.mjs shots     review screenshots -> docs/renders/stream/
//   node tools/stream/capture.mjs perf      FPS, draw calls, triangles, GPU memory per tier -> docs/renders/stream/perf.json
//   node tools/stream/capture.mjs compare   reference-vs-render sheet -> docs/renders/stream/comparison.png
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const task = process.argv[2] ?? 'shots'
const BASE = process.env.STREAM_URL ?? 'http://localhost:5194/'
const OUT = 'docs/renders/stream'
fs.mkdirSync(OUT, { recursive: true })
const ARGS = ['--ignore-gpu-blocklist', '--enable-precise-memory-info', '--window-position=0,0', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion']

async function open(browser, query, { viewport = { width: 1280, height: 760 }, dpr = 1, throttle = 0 } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  if (throttle) {
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  }
  await page.goto(`${BASE}?stream=1&ui=0&${query}`, { waitUntil: 'commit', timeout: 120_000 })
  await page.waitForFunction(() => window.__stream?.ready(), null, { timeout: 120_000 })
  return { page, ctx, errors }
}

async function settle(page, ms = 1500) { await page.waitForTimeout(ms) }

async function sample(page, seconds = 4) {
  await page.waitForTimeout(500)
  const t0 = Date.now(), rows = []
  while (Date.now() - t0 < seconds * 1000) { rows.push(await page.evaluate(() => window.__stream.stats())); await page.waitForTimeout(500) }
  const last = rows[rows.length - 1]
  const frame = last.frameMs.slice().sort((a, b) => a - b)
  const median = frame[Math.floor(frame.length / 2)]
  const p95 = frame[Math.floor(frame.length * 0.95)]
  const mem = await page.evaluate(() => window.__streamMem?.() ?? 0)
  const jsHeap = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null)
  const download = await page.evaluate(() => performance.getEntriesByType('resource').reduce((a, e) => a + (e.transferSize || e.encodedBodySize || 0), 0))
  return { fps: +(1000 / median).toFixed(1), p95ms: +p95.toFixed(1), calls: last.calls, triangles: last.triangles, gpuMB: +(mem / 1048576).toFixed(1),
    jsHeapMB: jsHeap && +(jsHeap / 1048576).toFixed(1), downloadMB: +(download / 1048576).toFixed(2), tier: last.tier, world: last.world, bakeMs: +last.bakeMs.toFixed(1), compileMs: +(last.compileMs ?? 0).toFixed(1) }
}

const SECTIONS = (process.env.SECTIONS ?? 'rocky,spring_pool,cafe,village,cascade,steps').split(',')

if (task === 'shots') {
  const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ARGS })
  const { page, errors } = await open(browser, 'tier=high&view=overview')
  const shoot = async (name, view, look, tier = 'high') => {
    await page.evaluate(([v, l, t]) => { window.__stream.set({ look: l, tier: t }); window.__stream.setView(v) }, [view, look, tier])
    await settle(page, 2200)
    await page.screenshot({ path: path.join(OUT, `${name}.png`) })
    console.log('saved', name)
  }
  for (const look of ['dusk', 'evening']) for (const v of SECTIONS) await shoot(`${v}_${look}`, v, look)
  await shoot('bridge_closeup_dusk', 'bridge', 'dusk')
  await shoot('bridge_closeup_evening', 'bridge', 'evening')
  await shoot('bridge_from_balcony_dusk', 'bridge_from_balcony', 'dusk')
  await shoot('bridge_from_balcony_evening', 'bridge_from_balcony', 'evening')
  await shoot('reflection_spot_high_dusk', 'reflection_spot', 'dusk', 'high')
  await shoot('reflection_spot_low_dusk', 'reflection_spot', 'dusk', 'low')
  await shoot('reflection_spot_high_evening', 'reflection_spot', 'evening', 'high')
  await shoot('reflection_spot_low_evening', 'reflection_spot', 'evening', 'low')
  await shoot('reflection_eye_high_dusk', 'reflection_eye', 'dusk', 'high')
  await shoot('reflection_eye_low_dusk', 'reflection_eye', 'dusk', 'low')
  await shoot('waterfall_from_square_dusk', 'square_waterfall', 'dusk')
  await shoot('waterfall_from_square_twilight', 'square_waterfall', 'twilight')
  await shoot('overview_dusk', 'overview', 'dusk')
  await shoot('night_bridge', 'bridge', 'night')
  await shoot('twilight_pool', 'spring_pool', 'twilight')
  console.log('errors', errors)
  await browser.close()
}

if (task === 'perf') {
  const prev = fs.existsSync(path.join(OUT, 'perf.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'perf.json'), 'utf8')) : null
  const only = process.env.RUNS ? process.env.RUNS.split(',').map(Number) : null // e.g. RUNS=2,3,4 to redo some
  const out = { date: new Date().toISOString(), runs: only && prev ? prev.runs : [] }
  const RUN_LIST = [
    ['desktop high (forced)', 'tier=high', {}],
    ['desktop low (forced)', 'tier=low', {}],
    ['desktop auto', 'tier=auto', {}],
    ['simulated phone: low, 390x844 @2x, CPU 4x slower', 'tier=low&mobile=1', { viewport: { width: 390, height: 844 }, dpr: 2, throttle: 4 }],
    ['simulated phone: auto, 390x844 @2x, CPU 4x slower', 'tier=auto&mobile=1', { viewport: { width: 390, height: 844 }, dpr: 2, throttle: 4 }],
  ]
  for (const [index, [label, query, opts]] of RUN_LIST.entries()) {
    if (only && !only.includes(index)) continue
    out.runs = out.runs.filter((r) => r.label !== label)
    const browser = await chromium.launch({ channel: 'chrome', headless: false, args: [...ARGS, '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
    const { page, errors } = await open(browser, query, opts)
    for (const view of ['reflection_spot', 'cafe', 'bridge', 'village', 'overview']) {
      await page.evaluate((v) => window.__stream.setView(v), view)
      const r = await sample(page, 4)
      out.runs.push({ label, view, ...r, errors: errors.slice(0, 3) })
      console.log(label, view, r.fps, 'fps', r.calls, 'calls', r.triangles, 'tris', r.gpuMB, 'MB', r.tier?.tier)
    }
    await browser.close()
    fs.writeFileSync(path.join(OUT, 'perf.json'), JSON.stringify(out, null, 2))
  }
}

if (task === 'compare') {
  // one page: each section's reference photos beside its renders; screenshotted to a PNG sheet
  const refs = fs.readFileSync('docs/visual-references/stream/sources.csv', 'utf8').trim().split(/\r?\n/).slice(1)
    .map((l) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')))
  const bySection = {}
  for (const r of refs) (bySection[r[0]] ??= []).push(r)
  const pairs = [['1-waterfall', ['waterfall_from_square_dusk', 'waterfall_from_square_twilight']], ['2-rocky-upstream', ['rocky_dusk', 'rocky_evening']],
    ['3-spring-pool', ['spring_pool_dusk', 'reflection_spot_high_dusk']], ['4-cafe-side', ['cafe_dusk', 'bridge_from_balcony_evening']],
    ['5-village-stretch', ['village_dusk', 'village_evening']], ['6-bridge-steps', ['bridge_closeup_dusk', 'steps_evening']],
    ['7-cascade', ['cascade_dusk', 'cascade_evening']], ['8-ice-snow-edges', ['spring_pool_evening', 'village_evening']], ['9-night-lantern', ['night_bridge', 'steps_evening']]]
  const abs = (p) => 'file:///' + path.resolve(p).replace(/\\/g, '/')
  let html = '<html><body style="margin:0;background:#1b1c22;color:#ddd;font:13px system-ui"><h2 style="margin:10px 14px">Stream W08.1: references (left) vs renders (right)</h2>'
  for (const [sec, renders] of pairs) {
    html += `<div style="display:flex;gap:6px;align-items:flex-start;margin:6px 14px"><div style="width:120px">${sec}</div>`
    for (const r of (bySection[sec] ?? []).slice(0, 2)) html += `<img src="${abs('docs/visual-references/stream/' + r[1])}" style="height:150px">`
    for (const r of renders) html += `<img src="${abs(path.join(OUT, r + '.png'))}" style="height:150px;outline:2px solid #c9a46a">`
    html += '</div>'
  }
  html += '</body></html>'
  fs.writeFileSync(path.join(OUT, 'comparison.html'), html)
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
  await page.goto(abs(path.join(OUT, 'comparison.html')))
  await page.waitForTimeout(1500)
  await page.screenshot({ path: path.join(OUT, 'comparison.png'), fullPage: true })
  await browser.close()
  console.log('saved comparison.png')
}
