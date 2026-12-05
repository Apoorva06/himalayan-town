// Christmas tree preview: bake the carved sign, review renders and measurements (FPS, draw calls, triangles, lights).
//   npx vite --port 5206   (in another terminal), then
//   node tools/xmasTree/capture.mjs [--sign] [--shots] [--measure] [--only name,name]
// Renders read the WebGL canvas (window.__xmas.capture()), not a compositor screenshot (which hung in headless runs).
import { chromium } from '@playwright/test'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT = resolve(ROOT, 'docs', 'renders', 'xmas-tree')
const BASE = process.env.TREE_URL ?? 'http://localhost:5206/?tree=1'
const argv = process.argv.slice(2)
const has = (f) => argv.includes(f)
const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1].split(',') : null
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const problems = []
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`page: ${e.message}`))
const x = (fn, ...a) => page.evaluate(([f, args]) => window.__xmas[f](...args), [fn, a])
const wait = (ms) => page.waitForTimeout(ms)

async function open(query = '') {
  lastQuery = query
  await page.goto(`${BASE}&panel=0${query ? `&${query}` : ''}`, { timeout: 180_000 })
  await page.waitForFunction(() => window.__xmas?.ready(), null, { timeout: 180_000 })
  await wait(2500)
}
/** Mean brightness (0-255) of a captured frame, and whether the WebGL context was lost. */
const frameCheck = (url) => page.evaluate(async (u) => {
  const img = new Image(); img.src = u; await img.decode()
  const c = document.createElement('canvas'); c.width = 64; c.height = 36
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, 64, 36)
  const d = g.getImageData(0, 0, 64, 36).data
  let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3
  const gl = document.querySelector('canvas')?.getContext('webgl2')
  return { mean: s / (d.length / 4), lost: !!gl?.isContextLost?.() }
}, url)
let lastQuery = ''
/** Save the canvas; a black or blank frame (context lost under load) is re-shot after a reload, up to 3 times. */
async function save(name) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const url = await x('capture')
    const { mean, lost } = url.length > 100 ? await frameCheck(url) : { mean: 0, lost: true }
    if (mean > 8 && !lost) {
      writeFileSync(resolve(OUT, `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'))
      console.log('saved', name, `mean ${mean.toFixed(0)}`, attempt > 1 ? `(attempt ${attempt})` : '')
      return
    }
    console.log('bad frame', name, `mean ${mean.toFixed(1)} lost ${lost}, retrying`)
    await open(lastQuery)
  }
  problems.push(`render ${name}: black or blank after 3 attempts`)
}

if (has('--check')) { // mean brightness of every render on disk (black or blank frames)
  await page.goto('about:blank')
  for (const f of readdirSync(OUT).filter((n) => n.endsWith('.jpg'))) {
    const { mean } = await frameCheck(`data:image/jpeg;base64,${readFileSync(resolve(OUT, f)).toString('base64')}`)
    console.log(mean < 8 ? 'BAD ' : 'ok  ', mean.toFixed(1).padStart(6), f)
  }
}

if (has('--sign')) {
  await open()
  for (const [dir, name, lines] of [['xmas-tree', 'christmas-sign', ['Christmas Tree']], ['wishing-tree', 'wishing-sign', ['Wishing Tree', 'मन्नत का पेड़']]]) {
    const url = await x('signJpeg', lines)
    const file = resolve(ROOT, 'public', 'assets', 'textures', dir, `${name}_color.jpg`)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'))
    console.log('baked sign ->', file)
  }
}

const SHOTS = [
  // the Christmas tree (centre of the square)
  ['xmas-full-dusk', 'show=christmas&light=dusk', 'full'],
  ['xmas-full-twilight', 'show=christmas&light=twilight', 'full'],
  ['xmas-full-night', 'show=christmas&light=night', 'full'],
  ['xmas-ceremony', 'show=christmas&light=ceremony', 'full', 7000],
  ['xmas-eye-level-square-edge', 'show=both&light=twilight', 'eye'],
  ['xmas-ornaments-close-twilight', 'show=christmas&light=twilight', 'ornaments'],
  ['xmas-ornaments-close-night', 'show=christmas&light=night', 'ornaments'],
  ['xmas-ornaments-upper-dusk', 'show=christmas&light=dusk', 'ornamentsHigh'],
  ['xmas-topper-night', 'show=christmas&light=night', 'top'],
  ['xmas-base-twilight', 'show=christmas&light=twilight', 'base'],
  ['xmas-sign-dusk', 'show=christmas&light=dusk', 'sign'],
  ['xmas-far-impostor-night', 'show=christmas&light=night', 'far'],
  // the wishing tree (wild cherry beside the stage)
  ['wish-full-dusk', 'show=wishing&light=dusk&wishes=50', 'wishFull'],
  ['wish-full-twilight', 'show=wishing&light=twilight&wishes=50', 'wishFull'],
  ['wish-full-night-200', 'show=wishing&light=night&wishes=200', 'wishFull'],
  ['wish-500-night', 'show=wishing&light=night&wishes=500', 'wishFull'],
  ['wish-ceremony-500', 'show=wishing&light=ceremony&wishes=500', 'wishFull', 7000],
  ['wish-ribbons-twilight', 'show=wishing&light=twilight&wishes=200', 'wishRibbons'],
  ['wish-board-dusk', 'show=wishing&light=dusk&wishes=50', 'wishBoard'],
  ['wish-eye-level-night', 'show=wishing&light=night&wishes=200', 'wishEye'],
  // both in the square
  ['both-dusk', 'show=both&light=dusk&wishes=50', 'both'],
  ['both-twilight', 'show=both&light=twilight&wishes=200', 'both'],
  ['both-night', 'show=both&light=night&wishes=200', 'both'],
  ['both-ceremony', 'show=both&light=ceremony&wishes=500', 'both', 7000],
  ['both-ceremony-200', 'show=both&light=ceremony&wishes=200', 'both', 7000],
  ['wish-ceremony-200', 'show=wishing&light=ceremony&wishes=200', 'wishFull', 7000],
  ['xmas-close-eye-twilight', 'show=christmas&light=twilight', 'firClose'],
  ['xmas-close-eye-night', 'show=christmas&light=night', 'firClose'],
  ['both-eye-level', 'show=both&light=twilight&wishes=200', 'bothEye'],
]
if (has('--shots')) {
  for (const [name, query, view, settle] of SHOTS) {
    if (only && !only.includes(name)) continue
    await open(`${query}&view=${view}`)
    if (settle) await wait(settle)
    await save(name)
  }
  // "Make a wish": the ribbon, then the bloom
  if (!only || only.includes('make-a-wish')) {
    await open('show=wishing&light=twilight&wishes=50&view=wishEye')
    await x('wish', 'May the mountains keep us warm')
    await wait(1600); await save('make-a-wish-drift')
    await wait(6500); await save('make-a-wish-bloom')
  }
}

if (has('--measure')) {
  const rows = []
  const tiers = argv.includes('--tier') ? [argv[argv.indexOf('--tier') + 1]] : ['high', 'low']
  const counts = argv.includes('--wishes') ? argv[argv.indexOf('--wishes') + 1].split(',').map(Number) : [0, 200, 500]
  for (const tier of tiers) {
    for (const wishes of counts) {
      for (const [light, view] of [['night', 'both'], ['ceremony', 'both'], ['night', 'bothEye'], ['night', 'far']]) {
        if (light === 'ceremony' && wishes === 0) continue
        await open(`show=both&tier=${tier}&wishes=${wishes}&light=${light}&view=${view}&backdrop=0&figures=0`)
        await wait(3000)
        const samples = []
        for (let i = 0; i < 5; i++) { await wait(1000); samples.push(await x('stats')) }
        const fps = samples.map((s) => s.fps).sort((a, b) => a - b)
        const s = samples[samples.length - 1]
        rows.push({ tier, wishes, light, view, lod: s.lod, wishLod: s.wishLod, fpsMedian: Math.round(fps[2]), fpsMin: Math.round(fps[0]), calls: s.calls,
          triangles: s.triangles, lights: s.lights, gpuMB: +s.gpuMB.toFixed(1), ornaments: s.ornaments?.ornaments })
        console.log(JSON.stringify(rows[rows.length - 1]))
      }
    }
  }
  writeFileSync(resolve(OUT, `measurements${argv.includes('--tier') ? '-' + tiers.join('') : ''}.json`), JSON.stringify({ date: new Date().toISOString(), rows, problems }, null, 1))
}
console.log(problems.length ? `problems:\n${problems.join('\n')}` : 'no console errors')
await browser.close()
