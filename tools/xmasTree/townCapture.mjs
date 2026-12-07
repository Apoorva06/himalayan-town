// The square's two trees in the real town (?town=new&layout=suggested): review views in the town's own lighting and a
// continuous eye-level walkthrough (artisan street -> square -> round the Christmas tree -> the wishing tree and its board
// -> the main stage), with frames, a video and frame-time numbers.
//   node tools/xmasTree/townCapture.mjs --views            (dusk, twilight, night: square edge, close-ups, street mouth)
//   node tools/xmasTree/townCapture.mjs --walk [--base http://localhost:5220] [--tag before|after]
// Renders are checked for black or blank frames (mean brightness, lost context) and re-shot.
import { chromium } from '@playwright/test'
import { mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const argv = process.argv.slice(2)
const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d)
const BASE = arg('--base', 'http://localhost:5206')
const TAG = arg('--tag', 'after')
const ONLY = argv.includes('--only') ? arg('--only').split(',') : null
const OFF = arg('--off', '') // e.g. squaretrees: the same town with the earlier placeholder tree (before)
const OUT = resolve(ROOT, 'docs', 'renders', 'xmas-tree', 'town')
mkdirSync(OUT, { recursive: true })

const FIR = [0, -1.5], WISH = [12.75, 5.5], STAGE = [10.25, -6.25]
const VIEWS = {
  'square-edge': [-6.5, 1.65, 10.5, 3.5, 4.5, -1],
  'fir-close': [2.2, 1.65, 7.6, 0.3, 4.2, -1.5],
  'fir-ornaments': [1.4, 2.4, 6.4, 0.6, 3.4, -0.4],
  'wish-close': [8.4, 1.65, 11.0, 12.75, 2.6, 5.5],
  'wish-board': [5.0, 1.6, 6.7, 8.5, 1.1, 7.0],
  'wish-ribbons': [9.6, 1.55, 7.6, 11.6, 1.5, 6.1],
  'street-mouth': [-0.4, 1.65, 19, 4, 5, -2],
}

const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
const problems = []

async function openTown(page, light, cam) {
  await page.goto(`${BASE}/?town=new&layout=suggested&light=${light}&cam=${cam.join(',')}${OFF ? `&off=${OFF}` : ''}`, { timeout: 240_000 })
  await page.waitForFunction(() => window.__town?.store?.getState().revealed, null, { timeout: 240_000 })
  if (!OFF) await page.waitForFunction(() => window.__squareTrees?.state.wishing, null, { timeout: 240_000 }).catch(() => {})
  await page.waitForTimeout(6000)
}
/** Mean brightness of a screenshot (decoded in the page), -1 if the WebGL context is lost. */
const frameMean = (page, png) => page.evaluate(async (b64) => {
  if (window.__town?.gl?.getContext().isContextLost()) return -1
  const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
  const c = document.createElement('canvas'); c.width = 64; c.height = 36
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, 64, 36)
  const d = g.getImageData(0, 0, 64, 36).data
  let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3
  return s / (d.length / 4)
}, png.toString('base64'))
async function shot(page, file) {
  // a frame straight from the page (the town's canvas and its overlay text, as the visitor sees it)
  for (let a = 1; a <= 3; a++) {
    const png = await page.screenshot({ timeout: 60_000 }).catch((e) => { problems.push(`${file}: ${e.message}`); return null })
    const mean = png ? await frameMean(page, png).catch(() => -1) : -1
    if (png && mean > 8) { writeFileSync(file, png); return mean }
    console.log('bad frame', file, mean, 'retrying'); await page.waitForTimeout(3000)
  }
  problems.push(`${file}: black or blank after 3 attempts`)
  return 0
}

if (argv.includes('--views')) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', (e) => problems.push(`page: ${e.message}`))
  for (const light of ['dusk', 'twilight', 'night']) {
    for (const [name, cam] of Object.entries(VIEWS)) {
      if (light !== 'twilight' && !['square-edge', 'fir-close', 'wish-close', 'street-mouth'].includes(name)) continue
      if (ONLY && !ONLY.includes(`${name}-${light}`)) continue
      await openTown(page, light, cam)
      const m = await shot(page, resolve(OUT, `${name}-${light}.png`))
      console.log('saved', `${name}-${light}`, `mean ${m.toFixed(0)}`)
    }
  }
  // the closing ceremony at night with the town's wishes
  if (!ONLY || ONLY.includes('ceremony-night')) {
  await openTown(page, 'night', VIEWS['square-edge'])
  await page.evaluate(() => window.__squareTrees.ceremony(true))
  await page.waitForTimeout(7000)
  console.log('saved ceremony', await shot(page, resolve(OUT, 'ceremony-night.png')))
  }
  await page.close()
}

// ---------------------------------------------------------------- walkthrough
function route() {
  // waypoints at eye height (x, z) and a look target; the camera moves at walking speed (1.4 m/s) between them
  const around = Array.from({ length: 13 }, (_, i) => { const a = Math.PI / 2 + (i / 12) * Math.PI * 2; return [FIR[0] + Math.cos(a) * 7.6, FIR[1] + Math.sin(a) * 7.6] })
  const pts = [[-0.5, 34], [-0.4, 20], [-0.3, 12], ...around, [6.5, 9.4], [8.6, 9.8], [9.6, 8.2], [7.8, 4.6], [6.9, 3.2], [6.6, 2.6]]
  const look = (i) => {
    const p = pts[i]
    if (i <= 2) return [FIR[0], 5, FIR[1]]
    if (i < 3 + around.length) return [FIR[0], 4.2, FIR[1]]
    if (i < pts.length - 3) return [WISH[0], 2.4, WISH[1]]
    return [STAGE[0], 1.8, STAGE[1]]
  }
  const out = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(d / 1.4 * 10))
    const la = look(i), lb = look(i + 1)
    for (let k = 0; k < n; k++) {
      const t = k / n
      out.push([ax + (bx - ax) * t, 1.65, az + (bz - az) * t, la[0] + (lb[0] - la[0]) * t, la[1] + (lb[1] - la[1]) * t, la[2] + (lb[2] - la[2]) * t])
    }
  }
  return out // 10 steps per second of walking
}

if (argv.includes('--walk')) {
  const walkDir = resolve(OUT, `walk-${TAG}`)
  mkdirSync(walkDir, { recursive: true })
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: walkDir, size: { width: 1280, height: 720 } } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => problems.push(`page: ${e.message}`))
  const steps = route()
  await openTown(page, 'twilight', steps[0])
  // frame times measured inside the page (requestAnimationFrame), plus the renderer's draw calls
  await page.evaluate(() => {
    window.__walk = { dt: [], calls: [], tris: [], last: performance.now() }
    const tick = () => { const now = performance.now(); window.__walk.dt.push(now - window.__walk.last); window.__walk.last = now
      const s = window.__town.stats; window.__walk.calls.push(s.calls); window.__walk.tris.push(s.triangles); window.__walk.raf = requestAnimationFrame(tick) }
    window.__walk.raf = requestAnimationFrame(tick)
  })
  let f = 0
  for (let i = 0; i < steps.length; i++) {
    await page.evaluate((c) => window.__town.setCam(c), steps[i])
    await page.waitForTimeout(100)
    if (i % 10 === 0) { await shot(page, resolve(walkDir, `frame-${String(f).padStart(3, '0')}.png`)); f++ }
  }
  const m = await page.evaluate(() => { cancelAnimationFrame(window.__walk.raf); const w = window.__walk; return { dt: w.dt.slice(5), calls: w.calls, tris: w.tris } })
  const sorted = [...m.dt].sort((a, b) => a - b), q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]
  const stats = { tag: TAG, base: BASE, frames: m.dt.length, fpsMean: +(1000 / (m.dt.reduce((a, b) => a + b, 0) / m.dt.length)).toFixed(1),
    frameMs: { p50: +q(0.5).toFixed(1), p90: +q(0.9).toFixed(1), p95: +q(0.95).toFixed(1), p99: +q(0.99).toFixed(1), max: +sorted[sorted.length - 1].toFixed(1) },
    drawCalls: { mean: Math.round(m.calls.reduce((a, b) => a + b, 0) / m.calls.length), max: Math.max(...m.calls) },
    triangles: { mean: Math.round(m.tris.reduce((a, b) => a + b, 0) / m.tris.length), max: Math.max(...m.tris) },
    steps: steps.length, stills: f, date: new Date().toISOString() }
  writeFileSync(resolve(walkDir, 'stats.json'), JSON.stringify(stats, null, 1))
  console.log(JSON.stringify(stats))
  await page.close(); await ctx.close()
  const vid = readdirSync(walkDir).find((n) => n.endsWith('.webm') && n !== 'walkthrough.webm')
  if (vid) renameSync(resolve(walkDir, vid), resolve(walkDir, 'walkthrough.webm'))
}
console.log(problems.length ? `problems:\n${problems.join('\n')}` : 'no problems')
await browser.close()
