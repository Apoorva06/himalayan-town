// A/B: draw calls, triangles and frame time with The Mountain Table in view, with its transmissive glass on, then off
// (switched at runtime through the F8 overlay's test helper; nothing saved).   node scripts/diag/transmission-ab.mjs [baseUrl]
import { chromium } from '@playwright/test'
const base = process.argv[2] ?? 'http://localhost:4173'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.goto(`${base}/?test=1&perf=1&pose=ic-to-door`, { timeout: 180000 })
await page.waitForFunction(() => typeof window.__transmission === 'function' && window.__perfOverlay?.()?.calls, null, { timeout: 240000 })
await page.waitForTimeout(25000)
const list = await page.evaluate(() => window.__transmission())
const measure = async () => {
  await page.evaluate(() => window.__perfReset?.())
  const xs = []
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(1000); xs.push(await page.evaluate(() => window.__perfOverlay())) }
  const m = (k) => +(xs.reduce((s, x) => s + x[k], 0) / xs.length).toFixed(1)
  return { calls: m('calls'), triangles: m('triangles'), fps: m('fps'), frameMs: m('frameMs'), programs: xs.at(-1).programs }
}
const on = await measure()
await page.evaluate(() => window.__transmission(0)); await page.waitForTimeout(4000)
const off = await measure()
await page.evaluate(() => window.__transmission(1)); await page.waitForTimeout(4000)
const on2 = await measure()
console.log(JSON.stringify({ transmissive: list, on, off, onAgain: on2 }, null, 1))
await browser.close()
