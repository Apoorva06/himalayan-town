// Screenshots of the bonfire previews, with the measured cost of each view.
//   node tools/bonfire/shoot.mjs <fire main|spring> <outDir> [views=wide,approach,eye,close,wood,seats] [lights=dusk,night] [extra query]
// Installed Chrome with the laptop GPU (Direct3D 11), 1600x900. Writes <view>_<light>.png and shots.json (draw calls,
// triangles, frame-time p50/p95 over ~3 s standing still) plus page errors.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const [fire = 'main', out = `docs/renders/bonfire/${fire}`, viewsArg = 'wide,approach,eye,close,wood,seats', lightsArg = 'dusk,night', extra = ''] = process.argv.slice(2)
const base = process.env.BASE ?? 'http://localhost:5224'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await page.goto(`${base}/?bonfire=${fire}&clean=1&view=eye${extra ? '&' + extra : ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__bonfire && window.__bonfire.veg?.ready, null, { timeout: 240000 })
await page.waitForLoadState('networkidle', { timeout: 240000 }).catch(() => {})
await page.waitForTimeout(5000)
const results = {}
for (const light of lightsArg.split(',')) {
  await page.evaluate((l) => window.__bonfirePreview.setLight(l), light)
  for (const v of viewsArg.split(',')) {
    await page.evaluate((v) => window.__bonfirePreview.setView(v), v)
    await page.waitForTimeout(1500)
    await page.evaluate(() => window.__bonfirePreview.resetPerf())
    await page.waitForTimeout(3000)
    const r = await page.evaluate(() => ({ ...window.__bonfirePreview.stats, ...window.__bonfirePreview.perf() }))
    results[`${v}_${light}`] = r
    await page.screenshot({ path: `${out}/${v}_${light}.png` })
    console.log(v, light, JSON.stringify(r))
  }
}
writeFileSync(`${out}/shots.json`, JSON.stringify({ date: new Date().toISOString(), viewport: '1600x900', extra, results, errors }, null, 1))
if (errors.length) console.log('errors:', errors.slice(0, 12))
await browser.close()
