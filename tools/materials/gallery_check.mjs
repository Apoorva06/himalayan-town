// Headless check of the material gallery (ML1): loads it, fails on any console or page error or catalogue error, takes a
// screenshot of every station and every material under the three lights, and measures FPS, draw calls and texture GPU
// memory (town variant vs the playground's rich variant). Needs the dev server: npx vite --port 5183
//
//   node tools/materials/gallery_check.mjs                 # everything (≈110 screenshots into docs/renders/materials/)
//   node tools/materials/gallery_check.mjs --no-shots      # load + perf only
//
// Runs Chrome headless on the real GPU (ANGLE D3D11; Iris Xe on the Dell) with the frame-rate cap off, so the numbers
// compare variants; they are not a full-screen benchmark. Writes docs/renders/materials/gallery-check.json.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = resolve(ROOT, 'docs/renders/materials')
const URL = process.env.GALLERY_URL ?? 'http://localhost:5183/?playground=1&gallery=1'
const shots = !process.argv.includes('--no-shots')
const perfOn = !process.argv.includes('--no-perf')
const argValue = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null }
const onlyViews = argValue('--views')?.split(',') ?? null       // e.g. --views sozni-close,sozni-2m
const onlyLights = argValue('--lights')?.split(',') ?? null     // e.g. --lights dusk,night
const prefix = argValue('--prefix') ?? ''                        // e.g. --prefix before_
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const problems = []
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`page: ${e.message}`))
const t0 = Date.now()
await page.goto(URL, { timeout: 180_000, waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => window.__mlGallery?.ready(), null, { timeout: 180_000 })
const loadMs = Date.now() - t0
const gpu = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2')
  const ext = gl?.getExtension('WEBGL_debug_renderer_info')
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
})
const g = (fn, ...args) => page.evaluate(([f, a]) => window.__mlGallery[f](...a), [fn, args])
const settle = (ms = 300) => page.waitForTimeout(ms)
const views = await g('views')
const stats = () => g('stats')

async function measure(view, light, mode, variant, ms = 4000) {
  await g('setVariant', variant)
  await g('setMode', mode)
  await g('setLight', light)
  await g('setView', view)
  await g('waitReady')
  await settle(ms)
  // average of five one-second readings after the settle time
  const samples = []
  for (let i = 0; i < 5; i++) { await settle(1100); samples.push((await stats()).fps) }
  const s = await stats()
  return { view, light, mode, variant, fps: Math.round(samples.reduce((a, b) => a + b) / samples.length), fpsMin: Math.round(Math.min(...samples)), calls: s.calls, triangles: s.triangles, libraryMB: +(s.library.bytes / 1048576).toFixed(2),
    libraryTextures: s.library.count, richMB: +(s.playground.bytes / 1048576).toFixed(2), programs: s.programs }
}

// warm-up: visit every station once in both variants so shader compiles and uploads are not measured
const perf = []
if (perfOn) {
for (const variant of ['rich', 'town']) for (const view of ['interior', 'wall', 'table', 'window', 'overview', 'rugs', 'cushions']) await measure(view, 'dusk', 'single', variant, 300)
for (let round = 1; round <= 2; round++) {
  for (const view of ['interior', 'wall', 'table', 'window', 'overview', 'rugs', 'cushions', 'blanket']) perf.push({ round, ...(await measure(view, 'dusk', 'single', 'town', 2000)) })
  perf.push({ round, ...(await measure('interior', 'twilight', 'single', 'town', 2000)) })
  perf.push({ round, ...(await measure('table', 'dusk', 'side', 'town', 2000)) })
  for (const view of ['interior', 'wall', 'table']) perf.push({ round, ...(await measure(view, 'dusk', 'single', 'rich', 2000)) })
}
}
await g('setVariant', 'town')
const after = await stats()

let count = 0
if (shots) {
  for (const v of views) {
    if (onlyViews && !onlyViews.includes(v.id)) continue
    await g('setView', v.id)
    for (const light of onlyLights ?? ['day', 'dusk', 'twilight']) {
      await g('setMode', 'single')
      await g('setLight', light)
      await settle(v.id.includes(':') ? 150 : 250)
      await page.screenshot({ path: resolve(OUT, `${prefix}${v.id.replace(':', '_')}__${light}.png`) })
      count++
    }
    if (!onlyLights && ['window', 'overview', 'e:window-glow', 'e:window-glow-dim', 'cushions', 'rugs', 'blanket', 'shawl', 'embroidery', 'hearth', 'wall', 'interior'].includes(v.id)) { // the window glow also at night
      await g('setMode', 'single')
      await g('setLight', 'night')
      await settle(250)
      await page.screenshot({ path: resolve(OUT, `${v.id.replace(':', '_')}__night.png`) })
      count++
    }
    if (!onlyLights && !v.id.includes(':')) {
      await g('setMode', 'side')
      await settle(300)
      await page.screenshot({ path: resolve(OUT, `${v.id}__side-by-side.png`) })
      count++
    }
  }
  await g('setMode', 'single')
}

const result = { date: new Date().toISOString(), url: URL, gpu, loadMs, views: views.length, screenshots: count, problems, catalogueErrors: after.errors,
  textures: { count: after.library.count, bytes: after.library.bytes, loadMs: after.library.loadMs }, materials: after.materials, perf }
if (perfOn) writeFileSync(resolve(OUT, 'gallery-check.json'), JSON.stringify(result, null, 2))
console.log(JSON.stringify({ ...result, textures: { count: result.textures.count, MB: +(result.textures.bytes / 1048576).toFixed(2) } }, null, 2))
await browser.close()
process.exit(problems.length || after.errors.length ? 1 : 0)
