// V04 review screenshots and FPS of the new town (?town=new), on the laptop's own GPU (headless Chromium, ANGLE D3D11).
//   node scripts/shoot-v04-town.mjs [baseUrl] [--fps] [--only=name]
// Writes docs/renders/v04/<view>__<light>.png and prints JSON stats (ready info, draw calls, triangles, FPS).
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const FPS = process.argv.includes('--fps')
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7)
const OUT = 'docs/renders/v04'
mkdirSync(OUT, { recursive: true })

// camera position and target (x, y, z): views asked for in the V04 review
export const VIEWS = {
  arrival: [0.3, 2.0, 48.5, 1.5, 2.8, 26],
  square: [10, 4.5, 14, -3, 2.5, -9],
  artisan_street_chitthi: [-1.5, 2.4, 47, 5.5, 2.5, 35],
  farmhouses: [21.5, 2.4, 25, 29, 3, 8],
  tower_from_trail: [4, 2.4, -58, -7, 9, -83],
  venue_mountain_table: [2, 3.0, 6, 14, 2.5, 10],
  venue_international_cafe: [12, 3.5, -12, 25, 3, -22],
  venue_chitthi_ghar: [1.5, 2.6, 42, 8.6, 2.2, 37],
  venue_kashmiri_hall: [-31, 4.5, -10, -31, 3, -38],
  venue_temple: [31, 3.5, -50, 46.5, 5, -57],
  overview: [28, 58, 72, 0, 0, -18],
}
const LIGHTS = ['dusk', 'twilight', 'night']

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

const results = {}
async function open(url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 60000 })
  const info = await page.evaluate(() => window.__town.ready())
  await page.waitForTimeout(1500)
  return info
}
async function stats(ms = 4000) {
  await page.evaluate(() => { const s = window.__town.stats; s.frames = 0; s.since = performance.now() })
  const samples = []
  const t0 = Date.now()
  while (Date.now() - t0 < ms) { await page.waitForTimeout(1000); samples.push(await page.evaluate(() => window.__town.stats.fps)) }
  const s = await page.evaluate(() => ({ calls: window.__town.stats.calls, triangles: window.__town.stats.triangles, levels: window.__town.stats.houses.levels }))
  return { ...s, fps: samples.slice(1).sort((a, b) => a - b)[Math.floor((samples.length - 1) / 2)] }
}

for (const light of LIGHTS) {
  const first = Object.values(VIEWS)[0]
  const info = await open(`${base}?town=new&test&light=${light}&cam=${first.join(',')}`)
  results.ready ??= info
  for (const [name, c] of Object.entries(VIEWS)) {
    if (only && !name.includes(only)) continue
    await page.evaluate((c) => window.__town.setCam(c), c)
    await page.waitForTimeout(2500) // the LODs, detail culling and light pool settle on the new view
    await page.screenshot({ path: `${OUT}/${name}__${light}.png` })
    if (FPS && light === 'dusk') results[name] = await stats()
    console.log(name, light, 'ok')
  }
}
if (!only || only === 'edit') {
  await open(`${base}?town=new&edit=1&light=dusk`)
  await page.selectOption('[aria-label="building"]', 'gallery_house_1')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${OUT}/edit_mode__dusk.png` })
}
results.errors = errors
writeFileSync(`${OUT}/stats.json`, JSON.stringify(results, null, 1))
console.log(JSON.stringify(results, null, 1).slice(0, 4000))
await browser.close()
