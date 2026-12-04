// A visitor's walkthrough of the International café, recorded as a video with the performance monitor shown (?perf=1).
//
//     node scripts/walkthrough-international-cafe.mjs [outDir] [baseUrl] [extra query, e.g. "&cafeLook=v4"]
//
// Scenarios (labelled in walkthrough.json): standing outside, approaching, crossing the entrance (straight and diagonal, in and
// out, repeated), walking inside, turning round, the fireplace, the piano, the balcony, the rear door, the stream path and
// bridge, and switching the camera views. Every sample records: frame brightness and flatness (a camera inside a wall shows a
// dark, flat frame), the camera position and how far it moved since the last sample (a jump), whether the visitor is stuck,
// and the live performance numbers (FPS, 1% low, frame time, draw calls, triangles, texture memory) from the overlay.
// Uses the installed Chrome with the laptop's GPU. The app caps movement per frame, so the route is steered by position.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, renameSync, readdirSync } from 'node:fs'

const out = process.argv[2] ?? 'docs/cafe/v6/walkthrough-before'
const base = process.argv[3] ?? 'http://localhost:4173'
const extra = process.argv[4] ?? ''
// PERF_ONLY=1: the same route with no screenshots and no video, so measuring does not cause stutters (frame times are clean)
const PERF_ONLY = !!process.env.PERF_ONLY
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const context = await browser.newContext(PERF_ONLY ? { viewport: { width: 1280, height: 720 } } : { viewport: { width: 1280, height: 720 }, recordVideo: { dir: out, size: { width: 1280, height: 720 } } })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${base}/?test=1&perf=1&pose=ic-approach${extra}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await page.locator('canvas').waitFor()
await page.waitForFunction(() => typeof window.__player === 'function' && typeof window.__perfOverlay === 'function', null, { timeout: 120000 })
await page.waitForTimeout(10000)

const samples = []
let t0 = Date.now(), lastCam = null, flagged = 0, scenario = 'start'
const where = () => page.evaluate(() => window.__player())
async function measure(label) {
  const png = PERF_ONLY ? null : (await page.screenshot({ type: 'jpeg', quality: 60, timeout: 120000 })).toString('base64')
  const r = PERF_ONLY ? { mean: 0, dark: 0, flat: 0 } : await page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/jpeg;base64,${b64}`; await img.decode()
    const c = document.createElement('canvas'); c.width = 160; c.height = 90
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, 160, 90)
    // the left 3/4 only: the performance panel sits bottom right
    const d = g.getImageData(0, 0, 120, 90).data
    let sum = 0, dark = 0
    const bins = new Map()
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
      sum += l; if (l < 40) dark++
      const key = `${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`
      bins.set(key, (bins.get(key) ?? 0) + 1)
    }
    const n = d.length / 4
    return { mean: sum / n, dark: dark / n, flat: Math.max(...bins.values()) / n }
  }, png)
  const p = await where()
  const s = await page.evaluate(() => window.__perfOverlay())
  const cam = s?.camera ?? null
  const jump = cam && lastCam ? Math.hypot(cam[0] - lastCam[0], cam[1] - lastCam[1], cam[2] - lastCam[2]) : 0
  lastCam = cam
  const blocked = r.dark > 0.6 || r.flat > 0.55
  const f = { t: +((Date.now() - t0) / 1000).toFixed(2), scenario, label, x: +p.x.toFixed(2), z: +p.z.toFixed(2), heading: +p.heading.toFixed(2),
    cam: cam && cam.map((v) => +v.toFixed(2)), jump: +jump.toFixed(2), ...r, blocked,
    fps: s && +s.fps.toFixed(1), low1: s && +s.low1Fps.toFixed(1), frameMs: s && +s.frameMs.toFixed(1), calls: s?.calls, triangles: s?.triangles, textureMB: s && +s.textureMB.toFixed(0) }
  if (blocked && flagged < 30) { f.image = `flagged-${String(++flagged).padStart(2, '0')}.jpg`; writeFileSync(`${out}/${f.image}`, Buffer.from(png, 'base64')) }
  samples.push(f)
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
let LEFT = 'a', RIGHT = 'd'
async function burst(keys, ms) { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(ms); for (const k of keys) await page.keyboard.up(k) }
async function face(heading, label) {
  for (let i = 0; i < 60; i++) {
    const d = wrap(heading - (await where()).heading)
    if (Math.abs(d) < 0.12) return
    await burst([d > 0 ? LEFT : RIGHT], Math.max(40, Math.min(500, (Math.abs(d) / 2.2) * 1000 * 0.8)))
    await measure(label)
  }
}
/** Walks to a point; returns false (and logs) if the visitor gets stuck: that is a finding, the route continues. */
async function goto(x, z, label) {
  let last = null, stuck = 0
  for (let i = 0; i < 160; i++) {
    const p = await where(), dx = x - p.x, dz = z - p.z, dist = Math.hypot(dx, dz)
    if (dist < 0.3) return true
    const want = Math.atan2(dx, dz), d = wrap(want - p.heading)
    if (Math.abs(d) > 0.35 && dist > 0.5) await face(want, label)
    else await burst(Math.abs(d) > 0.1 ? ['w', d > 0 ? LEFT : RIGHT] : ['w'], Math.max(60, Math.min(700, (dist / 4.5) * 1000 * 0.8)))
    await measure(label)
    if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.02) { if (++stuck > 6) { samples.push({ t: (Date.now() - t0) / 1000, scenario, label, stuckAt: [p.x, p.z], target: [x, z] }); console.log(`  STUCK at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) going to ${label}`); return false } } else stuck = 0
    last = p
  }
  return false
}
async function hold(ms, label) { const end = Date.now() + ms; while (Date.now() < end) { await measure(label); await page.waitForTimeout(250) } }
async function turnRound(label) { const h = (await where()).heading; for (let k = 1; k <= 8; k++) await face(h + (k * Math.PI) / 4, label) }
const shot = async (name) => {
  if (PERF_ONLY) { breakdowns[name] = await page.evaluate(() => window.__perfBreakdown?.()); return }
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 120000 })
}
const breakdowns = {}

t0 = Date.now()
{ const h0 = (await where()).heading; await burst(['a'], 250); const h1 = (await where()).heading; if (h1 < h0) { LEFT = 'd'; RIGHT = 'a' }; await face(h0, 'settle') }
scenario = 'standing outside'; await hold(3000, 'outside, facing the café'); await shot('01-outside')
scenario = 'approaching'; await goto(23.3, -15.6, 'walk up to the door'); await shot('02-at-the-door')
scenario = 'crossing the entrance'; await goto(23.3, -19.2, 'walk in through the front door'); await shot('03-just-inside')
scenario = 'walking inside'; await goto(25.5, -21.3, 'to the fireside')
scenario = 'rotating'; await turnRound('turn round on the spot')
scenario = 'fireplace'; await face(Math.PI, 'face the bukhari'); await hold(1500, 'at the bukhari'); await shot('04-fireplace')
scenario = 'piano'; await goto(27.9, -19.5, 'to the piano'); await face(0, 'face the piano'); await hold(1500, 'at the piano'); await shot('05-piano')
scenario = 'balcony'; await goto(29.8, -19.8, 'to the balcony door'); await goto(32.3, -19.8, 'out onto the balcony'); await face(Math.PI / 2, 'look over the stream'); await shot('06-balcony')
await goto(29.5, -19.8, 'back in from the balcony')
scenario = 'camera views'; await goto(25.0, -20.0, 'room centre'); for (const v of ['first', 'overhead', 'close']) { await page.keyboard.press('v'); await hold(1500, `view: ${v}`); await shot(`07-view-${v}`) }
scenario = 'leaving'; await goto(23.3, -19.0, 'to the front door from inside'); await face(0, 'face out'); await goto(23.3, -15.0, 'walk out of the front door'); await shot('08-just-outside')
scenario = 'diagonal entry'; await goto(20.6, -15.2, 'off to the side'); await goto(24.0, -19.6, 'diagonally in through the door')
// a diagonal exit crosses the doorway at an angle: from inside east of the door to outside west of it. (Until 4 Dec 2026 the
// target was (26.0, -15.2), a straight line that met the wall 0.7 m east of the opening: it only got out by sliding along a
// chair that the circulation pass has since moved out of the doorway.)
scenario = 'diagonal exit'; await goto(21.6, -15.2, 'diagonally out through the door')
scenario = 'repeated entry'; for (let i = 0; i < 2; i++) { await goto(23.3, -16.0, 'line up'); await goto(23.3, -19.4, `in (${i + 1})`); await goto(23.3, -15.8, `out (${i + 1})`) }
scenario = 'rear door'; await goto(23.3, -19.4, 'in again'); await goto(27.25, -24.8, 'to the rear door'); await goto(27.25, -27.6, 'out of the rear door'); await shot('09-rear')
scenario = 'stream path'; await goto(31.5, -28.6, 'along the path to the bridge'); await goto(38.4, -28.6, 'across the bridge'); await goto(39.5, -31.0, 'to the spring path'); await shot('10-stream')

await context.close()
await browser.close()
const video = readdirSync(out).find((f) => f.endsWith('.webm') && f !== 'walkthrough.webm')
if (video) renameSync(`${out}/${video}`, `${out}/walkthrough.webm`)
const perScenario = {}
for (const s of samples.filter((s) => s.fps)) (perScenario[s.scenario] ??= []).push(s)
const summary = Object.fromEntries(Object.entries(perScenario).map(([k, v]) => [k, {
  samples: v.length, fps: +(v.reduce((a, s) => a + s.fps, 0) / v.length).toFixed(1), worstLow1: Math.min(...v.map((s) => s.low1)),
  frameMs: +(v.reduce((a, s) => a + s.frameMs, 0) / v.length).toFixed(1), calls: Math.max(...v.map((s) => s.calls ?? 0)),
  triangles: Math.max(...v.map((s) => s.triangles ?? 0)), textureMB: Math.max(...v.map((s) => s.textureMB ?? 0)),
  maxJump: Math.max(...v.map((s) => s.jump)), blocked: v.filter((s) => s.blocked).length,
}]))
const stuck = samples.filter((s) => s.stuckAt)
writeFileSync(`${out}/${PERF_ONLY ? 'perf' : 'walkthrough'}.json`, JSON.stringify({ summary, stuck, breakdowns, samples, errors }, null, 1))
console.log(JSON.stringify(summary, null, 1))
console.log(`samples ${samples.length}, blocked frames ${samples.filter((s) => s.blocked).length}, stuck ${stuck.length}, camera jumps > 1.5 m ${samples.filter((s) => s.jump > 1.5).length}`)
if (errors.length) console.log('page errors:', errors)
