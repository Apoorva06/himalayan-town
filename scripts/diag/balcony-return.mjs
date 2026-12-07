// Frame-by-frame trace of walking back in from the café balcony (the "shiver" reported on 4 Dec 2026).
//     node scripts/diag/balcony-return.mjs <outDir> [baseUrl=http://localhost:4173] [z=-19.4] [extra query]
// Starts on the balcony, faces the door (west), holds W for 3 s. Every animation frame records the visitor's position and
// heading, the camera position and how far each moved since the previous frame. Also records a video.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, readdirSync, renameSync } from 'node:fs'

const [out = 'balcony-return', base = 'http://localhost:4173', zArg = '-19.4', extra = ''] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: out, size: { width: 1280, height: 720 } } })
const page = await context.newPage()
await page.goto(`${base}/?test=1&perf=1&pose=ic-balcony${extra}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await page.waitForFunction(() => typeof window.__player === 'function' && typeof window.__perfOverlay === 'function', null, { timeout: 120000 })
await page.waitForTimeout(8000)
const where = () => page.evaluate(() => window.__player())
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// which key turns which way
let LEFT = 'a', RIGHT = 'd'
{ const h0 = (await where()).heading; await page.keyboard.down('a'); await page.waitForTimeout(200); await page.keyboard.up('a'); if ((await where()).heading < h0) { LEFT = 'd'; RIGHT = 'a' } }
// put the visitor on the chosen line, a little out on the deck, then face west
const z0 = +zArg
for (let i = 0; i < 40; i++) {
  const p = await where(), want = -Math.PI / 2, d = wrap(want - p.heading)
  if (Math.abs(d) < 0.04) break
  await page.keyboard.down(d > 0 ? LEFT : RIGHT); await page.waitForTimeout(Math.max(20, Math.min(300, Math.abs(d) * 300))); await page.keyboard.up(d > 0 ? LEFT : RIGHT)
}
await page.waitForTimeout(1500)
await page.evaluate(() => {
  window.__trace = []
  const t0 = performance.now()
  const loop = () => {
    const p = window.__player(), c = window.__perfOverlay()?.camera
    window.__trace.push({ t: performance.now() - t0, x: p.x, z: p.z, h: p.heading, cam: c && [...c] })
    if (window.__trace.length < 2000) requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
})
await page.waitForTimeout(500)
await page.keyboard.down('w'); await page.waitForTimeout(3000); await page.keyboard.up('w')
await page.waitForTimeout(1500)
const trace = await page.evaluate(() => window.__trace)
let prev = null
const rows = trace.map((f) => {
  const r = { t: +f.t.toFixed(1), x: +f.x.toFixed(3), z: +f.z.toFixed(3), h: +f.h.toFixed(3), cam: f.cam?.map((v) => +v.toFixed(3)) }
  if (prev) {
    r.step = +Math.hypot(f.x - prev.x, f.z - prev.z).toFixed(3)
    r.camStep = f.cam && prev.cam ? +Math.hypot(f.cam[0] - prev.cam[0], f.cam[1] - prev.cam[1], f.cam[2] - prev.cam[2]).toFixed(3) : null
    r.dist = f.cam ? +Math.hypot(f.cam[0] - f.x, f.cam[2] - f.z).toFixed(3) : null
  }
  prev = f
  return r
})
writeFileSync(`${out}/trace.json`, JSON.stringify({ z0, rows }, null, 0))
await context.close(); await browser.close()
const vid = readdirSync(out).find((f) => f.endsWith('.webm') && f !== 'balcony-return.webm')
if (vid) renameSync(`${out}/${vid}`, `${out}/balcony-return.webm`)
console.log(`frames ${rows.length}`)
