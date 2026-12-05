// Records which point lights the renderer counts over a short visit (a change rebuilds every lit shader in the town).
//     node scripts/diag/light-count.mjs [baseUrl]
import { chromium } from '@playwright/test'
const base = process.argv[2] ?? 'http://localhost:5173'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.goto(`${base}/?test=1&perf=1&pose=ic-approach`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => typeof window.__lights === 'function', null, { timeout: 240000 })
let last = ''
const t0 = Date.now()
const log = async (what) => {
  const ls = await page.evaluate(() => window.__lights())
  const key = ls.filter((l) => l.counted).map((l) => l.path).sort().join(' | ')
  if (key !== last) { console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${what}: ${ls.filter((l) => l.counted).length} counted of ${ls.length}`); for (const l of ls) console.log(`    ${l.counted ? 'ON ' : 'off'} ${l.type} ${l.path} ${l.at}`); last = key }
}
for (let i = 0; i < 20; i++) { await log('loading'); await page.waitForTimeout(1000) }
for (let i = 0; i < 12; i++) { await page.keyboard.down('a'); await page.waitForTimeout(300); await page.keyboard.up('a'); await log('turning') }
await page.keyboard.down('w'); for (let i = 0; i < 10; i++) { await page.waitForTimeout(400); await log('walking') } await page.keyboard.up('w')
await browser.close()
