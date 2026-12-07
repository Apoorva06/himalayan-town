// Review screenshots of The Letter House from the fixed cameras in src/world/config/chitthiGhar.ts (SHOTS).
// Usage: start `npx vite --config tools/chitthi-preview/vite.config.ts`, then
//        node tools/chitthi-preview/shoot.mjs [outDir] [baseUrl] [shot,shot,...]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const out = process.argv[2] ?? 'docs/chitti_ghar/renders'
const base = process.argv[3] ?? 'http://localhost:5198'
const extra = process.argv[5] ? `&${process.argv[5]}` : ''  // e.g. light=twilight
const suffix = process.argv[6] ?? ''
const shots = (process.argv[4] ?? '1-exterior-path,2-board-postbox,3-window-writer,4-interior-entrance,5-writer-desk,6-visitor-seat,7-writing-corner,8-letters-closeup,overview').split(',')
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
const stats = {}
for (const s of shots) {
  await page.goto(`${base}/?shot=${s}&test=1${extra}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.locator('canvas').waitFor({ timeout: 180000 })
  await page.waitForTimeout(12000)
  await page.screenshot({ path: `${out}/${s}${suffix}.png`, timeout: 180000 })
  stats[s + suffix] = await page.evaluate(() => window.__stats)
  console.log('wrote', `${out}/${s}${suffix}.png`, JSON.stringify(stats[s + suffix]))
}
writeFileSync(`${out}/stats${suffix}.json`, JSON.stringify(stats, null, 2))
await browser.close()
if (errors.length) { console.log('page errors:', [...new Set(errors)].slice(0, 10)); process.exit(1) }
