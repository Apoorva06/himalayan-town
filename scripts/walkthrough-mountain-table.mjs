// Scripted walkthrough of The Mountain Table: entry, indoor exploration, camera switching and exit, recorded as a video,
// with a check on every captured frame for the "screen goes dark / blocked by geometry" problem.
//
//     node scripts/walkthrough-mountain-table.mjs [outDir] [baseUrl]      (start `npx vite preview --port 4173` first)
//
// Uses the installed Chrome with the GPU (headless). Writes <outDir>/walkthrough.webm, a few still frames, and
// <outDir>/walkthrough.json (per-frame brightness and the share of the frame covered by one flat dark colour).
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, renameSync, readdirSync } from 'node:fs'

const out = process.argv[2] ?? 'docs/cafe/walkthrough'
const base = process.argv[3] ?? 'http://localhost:4173'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: out, size: { width: 1280, height: 720 } } })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${base}/?test=1&pose=mt-approach`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await page.locator('canvas').waitFor()
await page.waitForFunction(() => typeof window.__player === 'function', null, { timeout: 180000 }) // the app has mounted
await page.waitForTimeout(8000)

const frames = []
let flaggedShots = 0
let t0 = Date.now()
/** Brightness and "blocked" measure of the current frame: share of pixels that are dark and nearly the same colour. */
async function measure(label) {
  // measured on a real screenshot (the 3D canvas itself reads back blank once a frame has been shown)
  const png = (await page.screenshot({ type: 'jpeg', quality: 60, timeout: 120000 })).toString('base64')
  const r = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/jpeg;base64,${b64}`; await img.decode()
    const c = document.createElement('canvas'); c.width = 160; c.height = 90
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, 160, 90)
    const d = g.getImageData(0, 0, 160, 90).data
    let sum = 0, dark = 0
    const bins = new Map()
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
      sum += l; if (l < 40) dark++
      const key = `${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`
      bins.set(key, (bins.get(key) ?? 0) + 1)
    }
    const n = d.length / 4, top = Math.max(...bins.values())
    return { mean: sum / n, dark: dark / n, flat: top / n }
  }, png)
  // "blocked": most of the frame is dark, or one flat colour covers most of it (inside a wall, roof or floor)
  // (looking straight up at the dark plank ceiling on purpose is reported, but not counted as blocked)
  const blocked = (r.dark > 0.6 || r.flat > 0.55) && !label.includes('(deliberate)')
  // the clipping the user saw measured 93-97% dark (walkthrough-before): count that level separately
  const clipped = (r.dark > 0.85 || r.flat > 0.55) && !label.includes('(deliberate)')
  const f = { t: (Date.now() - t0) / 1000, label, ...r, blocked, clipped }
  // keep a picture of every flagged frame, so each one can be looked at
  if (blocked && flaggedShots < 40) { f.image = `flagged-${String(++flaggedShots).padStart(2, '0')}.jpg`; writeFileSync(`${out}/${f.image}`, Buffer.from(png, 'base64')) }
  frames.push(f)
  return blocked
}
async function hold(keys, ms, label) {
  for (const k of keys) await page.keyboard.down(k)
  const end = Date.now() + ms
  while (Date.now() < end) { await measure(label); await page.waitForTimeout(250) }
  for (const k of keys) await page.keyboard.up(k)
}
async function still(name) { await page.screenshot({ path: `${out}/${name}.png`, timeout: 120000 }) }

// Steering by position (test mode exposes window.__player), so the route is the same however fast the machine draws:
// the app caps each frame's movement, and a slow machine would otherwise walk less far in the same time.
const ORIGIN = { x: 9.9, z: 6.9 } // the café's inside corner in town coordinates (mountainTable.ts toWorld)
const local = (X, Z) => ({ x: ORIGIN.x + X, z: ORIGIN.z + Z })
const where = () => page.evaluate(() => window.__player())
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
let RIGHT = 'd' // which key lowers the heading: found below
async function burst(keys, ms) {
  for (const k of keys) await page.keyboard.down(k)
  await page.waitForTimeout(ms)
  for (const k of keys) await page.keyboard.up(k)
}
async function face(heading, label) {
  for (let i = 0; i < 60; i++) {
    const d = wrap(heading - (await where()).heading)
    if (Math.abs(d) < 0.12) return
    await burst([d < 0 ? RIGHT : RIGHT === 'd' ? 'a' : 'd'], Math.max(40, Math.min(600, (Math.abs(d) / 2.2) * 1000 * 0.8)))
    await measure(label)
  }
}
async function goto(target, label) {
  let last = null, still = 0
  for (let i = 0; i < 200; i++) {
    const p = await where(), dx = target.x - p.x, dz = target.z - p.z, dist = Math.hypot(dx, dz)
    if (dist < 0.3) return true
    const want = Math.atan2(dx, dz), d = wrap(want - p.heading)
    if (Math.abs(d) > 0.35 && dist > 0.5) await face(want, label)
    else await burst(Math.abs(d) > 0.1 ? ['w', d < 0 ? RIGHT : RIGHT === 'd' ? 'a' : 'd'] : ['w'], Math.max(60, Math.min(900, (dist / 4.5) * 1000 * 0.8)))
    await measure(label)
    if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.02) { if (++still > 6) { console.log(`  stuck on the way to ${label}`); return false } } else still = 0
    last = p
  }
  return false
}

t0 = Date.now()
{ const h0 = (await where()).heading; await burst(['d'], 300); const h1 = (await where()).heading; RIGHT = h1 < h0 ? 'd' : 'a'; await face(h0, 'settle') }
await hold([], 1500, 'outside, facing the porch'); await still('01-outside')
await goto(local(0.8, 3.1), 'walk in through the door'); await goto(local(2.0, 3.1), 'walk in through the door'); await still('02-inside-close')
await goto(local(4.4, 3.0), 'walk down the room past the communal table'); await face(Math.PI / 2, 'face the fire'); await still('03-fireside-close')
await face(Math.PI * 0.75, 'look round the room'); await face(Math.PI / 4, 'look round the room'); await face(Math.PI / 2, 'face the fire')
await page.keyboard.press('v'); await hold([], 1500, 'first person'); await still('04-first-person')
for (let i = 0; i < 6; i++) { await burst(['r'], 150); await measure('first person, looking up at the ceiling (deliberate)') }
await still('05-first-person-look-up')
await page.keyboard.press('v'); await hold([], 1500, 'overhead (levels the view)'); await still('06-overhead')
await page.keyboard.press('v'); await hold([], 1200, 'back to the close view')
await goto(local(2.0, 3.1), 'walk back towards the door'); await goto(local(0.4, 3.1), 'walk out of the door'); await still('07-leaving')
await goto(local(-3.0, 3.1), 'outside again, off the porch')
await goto(local(-1.6, -1.6), 'along the front of the café'); await goto(local(4.0, -1.6), 'past the north side wall'); await still('08-outside-side')
await goto(local(8.6, -1.6), 'round the back corner'); await face(Math.PI, 'turn by the back corner')

await context.close() // finishes the video
await browser.close()
const video = readdirSync(out).find((f) => f.endsWith('.webm') && f !== 'walkthrough.webm')
if (video) renameSync(`${out}/${video}`, `${out}/walkthrough.webm`)
const bad = frames.filter((f) => f.blocked)
writeFileSync(`${out}/walkthrough.json`, JSON.stringify({ frames, blocked: bad.length, errors }, null, 1))
console.log(`frames ${frames.length}, flagged (over 60% dark) ${bad.length}, clipped (over 85% dark, as in the bug) ${frames.filter((f) => f.clipped).length}`)
for (const f of bad) console.log(`  blocked at ${f.t.toFixed(1)} s (${f.label}): dark ${(f.dark * 100).toFixed(0)}%, flat ${(f.flat * 100).toFixed(0)}%`)
if (errors.length) console.log('page errors:', errors)
