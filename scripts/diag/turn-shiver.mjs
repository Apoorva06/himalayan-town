// Camera "shiver" hunt (5 Dec 2026): stand at a spot, turn slowly on the spot, record the camera every frame.
//     node scripts/diag/turn-shiver.mjs <out.json> [baseUrl=http://localhost:4300]
// A shiver is the camera moving back and forth between frames while the visitor turns smoothly: counted as frames where the
// camera's distance from the head reverses direction by more than 2 cm (a zig-zag), and frames where the camera jumps > 15 cm.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'

const [out = 'turn-shiver.json', base = 'http://localhost:4300'] = process.argv.slice(2)
const SPOTS = ['ic-inside', 'ic-to-door', 'ic-back-wall', 'ic-front-wall', 'ic-balcony', 'ic-doorstep']
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const report = {}
for (const spot of SPOTS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto(`${base}/?test=1&perf=1&pose=${spot}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
  await page.waitForFunction(() => typeof window.__player === 'function' && typeof window.__perfOverlay === 'function', null, { timeout: 180000 })
  await page.waitForTimeout(6000)
  await page.evaluate(() => {
    window.__trace = []
    const loop = () => {
      const p = window.__player(), c = window.__perfOverlay()?.camera
      if (c) window.__trace.push({ t: performance.now(), x: p.x, z: p.z, h: p.heading, c: [...c] })
      if (window.__trace.length < 1500) requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
  })
  // a full slow turn each way (A then D), as a visitor looking round
  for (const key of ['a', 'd']) { await page.keyboard.down(key); await page.waitForTimeout(3200); await page.keyboard.up(key); await page.waitForTimeout(400) }
  const tr = await page.evaluate(() => window.__trace)
  const dist = tr.map((f) => Math.hypot(f.c[0] - f.x, f.c[2] - f.z))
  let zig = 0, jumps = 0, worst = 0
  const where = []
  for (let i = 2; i < tr.length; i++) {
    const d1 = dist[i - 1] - dist[i - 2], d2 = dist[i] - dist[i - 1]
    if (Math.sign(d1) !== Math.sign(d2) && Math.abs(d1) > 0.02 && Math.abs(d2) > 0.02) { zig++; if (where.length < 8) where.push({ i, h: +tr[i].h.toFixed(2), d: +dist[i].toFixed(2), d1: +d1.toFixed(3), d2: +d2.toFixed(3) }) }
    const step = Math.hypot(tr[i].c[0] - tr[i - 1].c[0], tr[i].c[1] - tr[i - 1].c[1], tr[i].c[2] - tr[i - 1].c[2])
    if (step > 0.15) jumps++
    worst = Math.max(worst, step)
  }
  report[spot] = { frames: tr.length, zigzagFrames: zig, jumpFrames: jumps, worstStep: +worst.toFixed(3), minDist: +Math.min(...dist).toFixed(2), maxDist: +Math.max(...dist).toFixed(2), examples: where, trace: tr.map((f, i) => [+f.h.toFixed(3), +dist[i].toFixed(3)]) }
  console.log(spot, JSON.stringify({ ...report[spot], trace: undefined }))
  await page.close()
}
writeFileSync(out, JSON.stringify(report))
await browser.close()
