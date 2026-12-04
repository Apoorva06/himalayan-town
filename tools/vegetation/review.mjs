// Headless review of the vegetation playground: screenshots for every species and variant (dusk, lantern-lit evening,
// twilight, night; snow on and off), close-ups of bark and foliage, the round's scene in mist, and measurements
// (FPS, draw calls, triangles, overdraw, GPU memory) for the high profile, the low (mobile stand-in) profile and the low
// profile with the CPU slowed 4x. Needs the dev server: npx vite --port 5192
//
//   node tools/vegetation/review.mjs --round 1 [--no-shots] [--only deodar]
//
// Chrome headless on the real GPU (ANGLE D3D11) with the frame-rate cap off, like tools/materials/gallery_check.mjs.
// Writes docs/renders/trees/round<N>/*.png and docs/renders/trees/round<N>/review.json (git-ignored).
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
const ROUND = Number(arg('--round', '1'))
const ONLY = arg('--only', null)
const shots = !process.argv.includes('--no-shots')
const SCENE_ONLY = process.argv.includes('--scene-only') // only the round's scene shots and measurements
const QUICK = process.argv.includes('--quick') // dusk and lantern-lit evening only, snow on, close versions, scene, one measurement
const OUT = resolve(ROOT, `docs/renders/trees/round${ROUND}`)
const BASE = process.env.VEG_URL ?? 'http://localhost:5192/'
mkdirSync(OUT, { recursive: true })
const cat = JSON.parse(readFileSync(resolve(ROOT, 'src/world/config/vegetation/catalogue.json'), 'utf8'))
const species = SCENE_ONLY ? [] : Object.entries(cat.species).filter(([id, s]) => s.round === ROUND && (!ONLY || id === ONLY))

const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const problems = []
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`page: ${e.message}`))
const t0 = Date.now()
await page.goto(`${BASE}?vegetation=1&panel=0&round=${ROUND}`, { timeout: 240_000, waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => window.__veg?.ready(), null, { timeout: 240_000 })
const firstLoadMs = Date.now() - t0
const gpu = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2')
  const ext = gl?.getExtension('WEBGL_debug_renderer_info')
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
})
const veg = (fn, ...args) => page.evaluate(([f, a]) => window.__veg[f](...a), [fn, args])
const wait = (ms) => page.waitForTimeout(ms)
const applied = {} // every state change so far, re-applied after a page reload
async function recoverIfLost() {
  if (!(await page.evaluate(() => window.__veg?.lost?.() ?? true))) return
  problems.push('WebGL context lost: page reloaded') // GPU device reset on the shared laptop
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.__veg?.ready(), null, { timeout: 240_000 })
  await veg('set', applied)
  await wait(500)
  await page.waitForFunction(() => window.__veg.ready() && window.__veg.stats().vegTriangles > 0, null, { timeout: 240_000 })
}
async function set(patch, ms = 400) {
  console.log(new Date().toISOString().slice(11, 19), 'set', JSON.stringify(patch))
  Object.assign(applied, patch)
  await recoverIfLost()
  await veg('set', patch)
  await wait(500) // let React start the reload before asking whether the scene is ready
  await page.waitForFunction(() => window.__veg.ready() && window.__veg.stats().vegTriangles > 0, null, { timeout: 240_000 })
  await wait(ms)
}
async function shot(name) {
  console.log(new Date().toISOString().slice(11, 19), 'shot', name)
  if (!shots) return
  for (let attempt = 0; attempt < 3; attempt++) {
    try { // read the WebGL canvas directly: compositor screenshots hang on this shared machine (4 Dec 2026)
      await recoverIfLost()
      const url = await veg('capture')
      if (url.length < 60_000) throw new Error('blank frame') // a lost context reads back as a plain frame
      writeFileSync(resolve(OUT, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'))
      return
    } catch { await wait(3000) }
  }
  problems.push(`screenshot failed: ${name}`)
}
async function measure(label, seconds = 5) {
  await wait(5000) // shader compiles and billboard bakes settle first
  const samples = []
  for (let i = 0; i < seconds; i++) { await wait(1000); samples.push((await veg('stats')).fps) }
  const s = await veg('stats')
  const od = await veg('overdraw')
  return { label, fps: Math.round(samples.reduce((a, b) => a + b) / samples.length), fpsMin: Math.round(Math.min(...samples)), calls: s.calls,
    triangles: s.triangles, vegTriangles: Math.round(s.vegTriangles), lods: s.lods,
    gpuMB: { geometry: +(s.gpu.geometry / 1048576).toFixed(2), atlas: +(s.gpu.textures / 1048576).toFixed(2), billboards: +(s.gpu.billboards / 1048576).toFixed(2), bark: +(s.textures.bytes / 1048576).toFixed(2) },
    overdraw: od && { meanCovered: +od.meanCovered.toFixed(2), meanScreen: +od.meanScreen.toFixed(2), max: od.max, covered: +od.covered.toFixed(2) },
    bakeMs: Math.round(s.bakeMs), loadMs: Math.round(s.loadMs) }
}

const LIGHTS = QUICK ? ['dusk', 'lantern'] : ['dusk', 'lantern', 'twilight', 'night']
const perf = []
const files = []
const view = (p, t) => veg('view', p, t)
for (const [sid, sp] of species) {
  const first = sp.items[0].id
  await set({ view: 'lineup', item: first, eye: false, lod: QUICK ? '0' : 'auto', overdraw: false }, 1500) // quick review: close versions
  for (const light of LIGHTS) for (const snow of QUICK ? [0.55] : [0.55, 0]) {
    await set({ light, snow }, 700)
    const name = `${sid}__lineup__${light}__snow${snow ? 'on' : 'off'}`
    await shot(name); files.push(name)
  }
  await set({ light: 'dusk', snow: 0.55 })
  if (!QUICK) perf.push(await measure(`${sid} lineup (all variants, dusk, snow)`, 3))
  for (const it of sp.items) {
    await set({ view: 'single', item: it.id, light: 'dusk', snow: 0.55 }, 1200)
    await shot(`${it.id}__dusk`); files.push(`${it.id}__dusk`)
    for (const lod of QUICK ? ['0'] : ['0', '1', '2']) {
      if (lod === '2' && !sp.impostor) continue
      await set({ lod }, 600)
      await shot(`${it.id}__lod${lod}`); files.push(`${it.id}__lod${lod}`)
    }
    await set({ lod: 'auto' })
  }
  // close-ups on the first mature variant: bark at eye level, then foliage
  const hero = sp.items.find((i) => /mature|clump|arching|mound|tussock|stone|pinecones/.test(i.id)) ?? sp.items[0]
  await set({ view: 'single', item: hero.id, light: 'dusk', snow: 0.55, figure: false }, 1200)
  const h = hero.height, r = hero.radius
  if (sp.archetype === 'ground') { await view([0.6, 0.7, 1.2], [0, 0.1, 0]); await wait(600); await shot(`${hero.id}__closeup`); files.push(`${hero.id}__closeup`) } else {
    await view([1.6, 1.5, 1.6], [0, 1.2, 0]); await wait(700); await shot(`${hero.id}__closeup_bark`); files.push(`${hero.id}__closeup_bark`)
    const fy = sp.archetype === 'conifer' ? h * 0.35 : h * 0.7
    await view([r * 0.75 + 1.5, fy + 0.6, r * 0.55 + 1.5], [r * 0.55, fy, r * 0.3]); await wait(700)
    await shot(`${hero.id}__closeup_foliage`); files.push(`${hero.id}__closeup_foliage`)
    await set({ light: 'night' }, 700); await shot(`${hero.id}__closeup_foliage_night`); files.push(`${hero.id}__closeup_foliage_night`)
  }
  await set({ figure: true })
}

// the round's scene in mist, every light, eye level, overdraw heat, alpha-to-coverage, low profile, CPU-throttled
const scene = ROUND === 1 ? 'grove' : ROUND === 2 ? 'stream' : 'floor'
if (!ONLY) {
  await set({ view: scene, light: 'dusk', snow: 0.55, fog: ROUND === 1 ? 0.018 : 0.01, lod: 'auto', eye: false, profile: 'high', shadows: true }, 8000) // first-use billboard bakes settle
  for (const light of LIGHTS) { await set({ light }, 900); await shot(`${scene}__mist__${light}`); files.push(`${scene}__mist__${light}`) }
  if (QUICK) {
    await set({ light: 'dusk', eye: true }, 1500); await shot(`${scene}__eyelevel__dusk`); files.push(`${scene}__eyelevel__dusk`)
    await set({ light: 'lantern' }, 900); await shot(`${scene}__eyelevel__lantern`); files.push(`${scene}__eyelevel__lantern`)
    await set({ eye: false, light: 'dusk' }, 1200)
    perf.push(await measure(`${scene} high profile (shadows within 25 m)`))
    await set({ profile: 'low', shadows: false }, 2500); await shot(`${scene}__low_profile_blob_shadows`); files.push(`${scene}__low_profile_blob_shadows`)
    perf.push(await measure(`${scene} low profile (blob shadows)`))
    await set({ profile: 'high', shadows: true })
  } else {
    await set({ light: 'dusk', snow: 0 }, 900); await shot(`${scene}__mist__dusk__snowoff`); files.push(`${scene}__mist__dusk__snowoff`)
    await set({ snow: 0.55, eye: true }, 1200); await shot(`${scene}__eyelevel__dusk`); files.push(`${scene}__eyelevel__dusk`)
    await set({ light: 'lantern' }, 900); await shot(`${scene}__eyelevel__lantern`); files.push(`${scene}__eyelevel__lantern`)
    await set({ eye: false, light: 'dusk' }, 1200)
    perf.push(await measure(`${scene} high profile (shadows, alpha test)`))
    await set({ wind: true }); perf.push(await measure(`${scene} high + wind`, 3)); await set({ wind: false })
    await set({ shadows: false }); perf.push(await measure(`${scene} high, shadows off`, 3)); await set({ shadows: true })
    await set({ a2c: true }, 900); await shot(`${scene}__alpha_to_coverage`); files.push(`${scene}__alpha_to_coverage`)
    perf.push(await measure(`${scene} high + alpha-to-coverage`, 3)); await set({ a2c: false }, 900); await shot(`${scene}__alpha_test`); files.push(`${scene}__alpha_test`)
    await set({ overdraw: true }, 900); await shot(`${scene}__overdraw_heat`); files.push(`${scene}__overdraw_heat`); await set({ overdraw: false })
    await set({ profile: 'low', shadows: false }, 2500); await shot(`${scene}__low_profile`); files.push(`${scene}__low_profile`)
    perf.push(await measure(`${scene} low profile (mobile stand-in)`))
  }
  if (!QUICK) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    perf.push(await measure(`${scene} low profile + CPU 4x slower`))
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    await set({ profile: 'high', shadows: true })
  }
}

const result = { date: new Date().toISOString(), round: ROUND, gpu, firstLoadMs, viewport: '1600x900', perf, files, problems }
if (SCENE_ONLY) { // keep the species part of the earlier full run, replace the scene part
  const old = JSON.parse(readFileSync(resolve(OUT, 'review.json'), 'utf8'))
  result.perf = [...old.perf.filter((p) => !p.label.startsWith(scene)), ...perf]
  result.files = [...new Set([...old.files, ...files])]
}
writeFileSync(resolve(OUT, ONLY ? `review-${ONLY}.json` : QUICK ? 'review-quick.json' : 'review.json'), JSON.stringify(result, null, 1))
console.log(JSON.stringify({ ...result, files: files.length }, null, 1))
await browser.close()
process.exit(problems.length ? 1 : 0)
