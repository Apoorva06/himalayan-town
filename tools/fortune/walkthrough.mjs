// Walkthrough of the House of Fortune through both doors, in both directions, frame by frame, with flicker checks.
//   node tools/fortune/walkthrough.mjs [dusk|evening]    (dev server on :5298)
// Writes docs/renders/fortune/walk-<time>/NNN.png (every step), walk-<time>/walkthrough.webm (Playwright video) and
// walk-<time>/report.json: per-frame mean brightness, the largest frame-to-frame jumps, and the venue's flicker watch
// (roof/ceiling toggles, close/far swaps, room-light jumps while lit, camera inside a wall).
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, readdirSync, renameSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const time = process.argv[2] ?? 'evening'
const OUT = path.join(ROOT, 'docs', 'renders', 'fortune', `walk-${time}`)
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: [...(process.env.SWIFT === '1' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), '--ignore-gpu-blocklist', '--window-position=0,0'] })
// VIDEO=1 also records a small webm (slow to finalise on a busy laptop); the numbered frames are the walkthrough either way
const VIDEO = process.env.VIDEO === '1'
const context = await browser.newContext({ viewport: process.env.SWIFT === '1' ? { width: 640, height: 360 } : { width: 1280, height: 720 }, ...(VIDEO ? { recordVideo: { dir: OUT, size: { width: 640, height: 360 } } } : {}) })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300))); page.on('crash', () => errors.push('page crash'))
await page.goto(`${process.env.HOF_URL ?? 'http://localhost:5298/'}?venue=fortune&time=${time}`)
await page.waitForFunction(() => window.__hof?.ready === true, null, { timeout: 600000 })
await page.waitForTimeout(1500)

// waypoints (venue local frame): street -> veranda -> tarot door -> visitor seat, back out; then the astrology room
const legs = [
  [[0, 6.5], [0, 3.0], [-2.3, 2.3], [-2.3, 1.1], [-2.3, -0.1], [-1.2, -0.1]],
  [[-1.2, -0.1], [-2.3, -0.1], [-2.3, 1.1], [-2.3, 2.3], [0, 2.6]],
  [[0, 2.6], [2.3, 2.3], [2.3, 1.1], [2.3, -0.3], [1.2, -0.3]],
  [[1.2, -0.3], [2.3, -0.3], [2.3, 1.1], [2.3, 2.3], [0, 3.2], [0, 6.5]],
]
const step = Number(process.env.STEP ?? 0.12)
const frames = []
let n = 0
for (const leg of legs) {
  for (let i = 0; i < leg.length - 1; i++) {
    const [ax, az] = leg[i], [bx, bz] = leg[i + 1]
    const len = Math.hypot(bx - ax, bz - az), heading = Math.atan2(bx - ax, bz - az), steps = Math.max(1, Math.round(len / step))
    for (let k = 1; k <= steps; k++) {
      const t = k / steps
      await page.evaluate(([x, z, h]) => window.__hofDrive(x, z, h), [ax + (bx - ax) * t, az + (bz - az) * t, heading])
      await page.waitForTimeout(process.env.SWIFT === '1' ? 700 : 90)
      const lum = await page.evaluate(() => {
        const src = document.querySelector('canvas'), c = document.createElement('canvas'); c.width = 64; c.height = 36
        const g = c.getContext('2d'); g.drawImage(src, 0, 0, 64, 36)
        const d = g.getImageData(0, 0, 64, 36).data; let s = 0
        for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
        return s / (d.length / 4)
      })
      frames.push({ n, x: +(ax + (bx - ax) * t).toFixed(2), z: +(az + (bz - az) * t).toFixed(2), lum: +lum.toFixed(2) })
      await page.screenshot({ path: path.join(OUT, `${String(n).padStart(3, '0')}.png`) })
      n++
    }
  }
}
const watch = await page.evaluate(() => window.__hofWatch)
// flicker: a one-frame spike (up then back down, or down then back up) in brightness bigger than 6 levels
const spikes = []
for (let i = 1; i < frames.length - 1; i++) {
  const a = frames[i].lum - frames[i - 1].lum, b = frames[i + 1].lum - frames[i].lum
  if (Math.abs(a) > 6 && Math.abs(b) > 6 && Math.sign(a) !== Math.sign(b)) spikes.push(frames[i])
}
const jumps = frames.slice(1).map((f, i) => ({ n: f.n, d: +(f.lum - frames[i].lum).toFixed(2) })).sort((p, q) => Math.abs(q.d) - Math.abs(p.d)).slice(0, 5)
const report = { time, frames: frames.length, watch, spikes, largestJumps: jumps, errors, blankFrames: frames.filter((f) => f.lum === 0).length, perFrame: frames }
writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1))
console.log(JSON.stringify({ time, frames: frames.length, watch, spikes: spikes.length, blank: report.blankFrames, errors, largestJumps: jumps }))
await context.close(); await browser.close()
const vids = readdirSync(OUT).filter((f) => f.endsWith('.webm') && f !== 'walkthrough.webm')
if (vids.length) renameSync(path.join(OUT, vids[0]), path.join(OUT, 'walkthrough.webm'))
