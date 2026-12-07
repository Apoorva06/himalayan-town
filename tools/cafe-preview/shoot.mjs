// Screenshots of the six fixed eye-level views of the café prototype, with the measured cost of each view.
//     node tools/cafe-preview/shoot.mjs <outDir> [baseUrl=http://localhost:5230] [views=all] [extra query, e.g. fill=0.4&lamps=1.5]
// Uses the installed Chrome with the laptop's GPU (Direct3D 11), 1600×900. Writes <view>.png and results.json (draw calls,
// triangles, textures, programs, frame-time p50/p95/p99 and worst over about 6 s standing still) and any page errors.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const [out = 'docs/cafe/v8/round1', base = 'http://localhost:5230', only = '', extra = ''] = process.argv.slice(2)
const views = only ? only.split(',') : ['entrance', 'lounge', 'social', 'window', 'piano', 'counter']
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`) })
await page.goto(`${base}/?view=${views[0]}&clean=1${extra ? '&' + extra : ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => Array.isArray(window.__salonMaterials) && window.__salonMaterials.length > 0, null, { timeout: 240000 })
await page.waitForLoadState('networkidle', { timeout: 240000 }) // every texture and model file has arrived
await page.waitForTimeout(6000) // and been decoded and uploaded
const results = {}
for (const v of views) {
  await page.evaluate((v) => window.__setView(v), v)
  await page.waitForTimeout(6500)
  results[v] = await page.evaluate(() => window.__salonStats)
  await page.screenshot({ path: `${out}/${v}.png` })
  console.log(v, JSON.stringify(results[v]))
}
const materials = await page.evaluate(() => window.__salonMaterials)
writeFileSync(`${out}/results.json`, JSON.stringify({ date: new Date().toISOString(), viewport: '1600x900', results, materials, errors }, null, 1))
if (errors.length) console.log('errors:', errors.slice(0, 10))
await browser.close()
