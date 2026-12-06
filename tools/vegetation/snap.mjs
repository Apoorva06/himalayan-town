// Quick screenshot of the vegetation playground with URL options (development aid).
//   node tools/vegetation/snap.mjs "round=1&view=lineup&item=deodar_young" out.png [--overdraw]
import { chromium } from '@playwright/test'
const [query, out] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const problems = []
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text().slice(0, 400)) })
page.on('pageerror', (e) => problems.push(e.message))
await page.goto(`http://localhost:5192/?vegetation=1&${query}`, { timeout: 240_000, waitUntil: 'domcontentloaded' })
try { await page.waitForFunction(() => window.__veg?.ready(), null, { timeout: 180_000 }) } catch { problems.push('not ready') }
await page.waitForTimeout(2500)
await page.screenshot({ path: out })
console.log(JSON.stringify({ stats: await page.evaluate(() => window.__veg && { ...window.__veg.stats(), textures: undefined }), problems }, null, 0))
await browser.close()
