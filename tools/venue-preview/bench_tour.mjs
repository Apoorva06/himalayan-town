// Benchmark: the same walkthrough at each quality level.
//   node tools/venue-preview/bench_tour.mjs <url> [levels, default lowest,medium,high]
// The walker follows one fixed route at a fixed real-time speed (window.venueTour in main.js), so every level covers
// exactly the same views for the same time. Reports average fps, median / 95th / 99th percentile frame times,
// the "1 % low" fps (from the 99th percentile frame) and the number of frames slower than 30 fps.
// Also counts route points inside an obstacle (must be 0). Note what else the machine is doing: it skews results.
import { chromium } from '@playwright/test'

const [url = 'http://localhost:5199/', levelArg = 'lowest,medium,high'] = process.argv.slice(2)
// Blender ground plane (x, y): entrance -> samovar -> sign board -> kahwa tables -> chinar -> doorway -> hall -> back
export const ROUTE = [
  [0, -7.2], [0, -4.5], [-3.6, -4.2], [3.9, -4.1], [3.4, -0.2], [0, 1.0], [-1.0, 2.3], [-3.0, 2.6],
  [-2.2, 4.0], [0, 4.6], [0, 11.0], [0, 7.0],
]
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
console.log('level    secs frames   avg fps  median ms  p95 ms  p99 ms  1% low fps  worst ms  frames>33ms  route blocked')
for (const level of levelArg.split(',')) {
  await page.goto(`${url}${url.includes('?') ? '&' : '?'}quality=${level}`)
  await page.waitForFunction(() => window.venueStats, null, { timeout: 120000 })
  await page.waitForTimeout(2000)
  await page.evaluate((path) => { window.venueTourResult = null; window.venueTour = { path, speed: 1.8 } }, ROUTE)
  await page.waitForFunction(() => window.venueTourResult, null, { timeout: 180000, polling: 500 })
  const r = await page.evaluate(() => window.venueTourResult)
  console.log(`${r.level.padEnd(7)} ${String(r.seconds).padStart(5)} ${String(r.frames).padStart(6)}  ${String(r.fps).padStart(8)}  ${String(r.p50).padStart(9)}  ${String(r.p95).padStart(6)}  ${String(r.p99).padStart(6)}  ${String(r.low1).padStart(10)}  ${String(r.worst).padStart(8)}  ${String(r.over33).padStart(11)}  ${String(r.blockedPoints).padStart(13)}`)
}
await browser.close()
