// Seating and walking checks on a bonfire preview (or the town with &bonfire=1):
//   node tools/bonfire/interact.mjs <fire main|spring> <outDir> [mode=preview|town] [shots=1]
// 1. Walks to EVERY seat's approach point with the shared assisted walking (click-to-walk route), from the approach path,
//    and records arrival, time and path length.
// 2. Sits (E), waits, each gesture (H, U, C), stands by moving (W): records the seat state machine and the rig's clip,
//    screenshots each step (the visitor's own camera).
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const [fire = 'main', out = `docs/renders/bonfire/${fire}/interactions`, mode = 'preview', shots = '1'] = process.argv.slice(2)
const base = process.env.BASE ?? 'http://localhost:5224'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const url = mode === 'town' ? `${base}/?town=new&layout=suggested&bonfire=1&test=1` : `${base}/?bonfire=${fire}&view=walk&test=1`
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 })
if (mode === 'town') {
  await page.waitForFunction(() => window.__town?.store?.getState().revealed, null, { timeout: 300000 })
  await page.click('text=Enter the town').catch(() => {})
}
await page.waitForFunction(() => window.__bonfire && window.__bonfire.veg?.ready && window.__walkGrid?.(), null, { timeout: 300000 })
await page.waitForTimeout(4000)
const layout = await page.evaluate((f) => window.__bonfire.layouts().find((l) => l.id === f), fire)
// placing the visitor also cancels any walk in progress (a tiny manual input for one moment, as a key press would)
const place = async (x, z, h) => {
  await page.evaluate(() => { window.__nav.input.forward = 0.02 }); await page.waitForTimeout(120)
  await page.evaluate(([x, z, h]) => { window.__nav.input.forward = 0; const n = window.__nav.player; n.x = x; n.z = z; n.heading = h }, [x, z, h])
}
// start on the approach path, 10 m out (main) / 4 m (spring), facing the fire
const start = await page.evaluate((f) => { const l = window.__bonfire.layouts().find((q) => q.id === f); const s = l.seats[0]; return { x: l.x, z: l.z } }, fire)
const yawStart = fire === 'main' ? -25 * Math.PI / 180 : -38 * Math.PI / 180
const r0 = fire === 'main' ? 9 : 3.8
const sx = start.x + Math.sin(yawStart) * r0, sz = start.z + Math.cos(yawStart) * r0
// wait until the walking map is baked round the fire
await page.waitForFunction(([x, z]) => { const g = window.__walkGrid(); if (!g) return false; return g.next >= g.nx * g.nz * 0.999 || window.__walkTo(x, z) }, [start.x + 3, start.z + 3], { timeout: 180000 }).catch(() => {})
const walks = []
for (const s of layout.seats) {
  await place(sx, sz, Math.atan2(start.x - sx, start.z - sz))
  await page.waitForTimeout(150)
  const ok = await page.evaluate(([x, z]) => window.__walkTo(x, z), [s.approach.x, s.approach.z])
  const t0 = Date.now()
  let arrived = false, d = 99, path = 0, last = null
  while (Date.now() - t0 < 30000) {
    await page.waitForTimeout(250)
    const p = await page.evaluate(() => window.__player())
    if (last) path += Math.hypot(p.x - last.x, p.z - last.z)
    last = p
    d = Math.hypot(p.x - s.approach.x, p.z - s.approach.z)
    if (d < 0.5) { arrived = true; break }
  }
  walks.push({ seat: s.id, routeFound: ok, arrived, endDistance: +d.toFixed(2), seconds: +((Date.now() - t0) / 1000).toFixed(1), pathMetres: +path.toFixed(1) })
  console.log(s.id, ok, arrived, d.toFixed(2))
}
// sit, gestures, stand: on the first seat of the fire's first bench / log
const seat = layout.seats[Math.min(1, layout.seats.length - 1)]
await place(seat.approach.x, seat.approach.z, seat.heading + Math.PI)
await page.waitForTimeout(600)
const steps = []
const snap = async (name) => {
  await page.waitForTimeout(name === 'sitting' ? 2200 : 2600)
  const st = await page.evaluate(() => ({ ...window.__bonfire.seat(), clip: window.__bonfire.rig.clip, rig: window.__bonfire.rig.state, hipsError: +window.__bonfire.rig.hipsError.toFixed(3), occupied: window.__bonfire.occupancy().filter((o) => o.who).map((o) => o.id) }))
  steps.push({ step: name, ...st })
  if (shots === '1') await page.screenshot({ path: `${out}/${String(steps.length).padStart(2, '0')}_${name}.png` })
  console.log(name, JSON.stringify(st))
}
await snap('standing')
await page.keyboard.press('e'); await snap('sitting')
await page.keyboard.press('h'); await snap('hands')
await page.keyboard.press('u'); await snap('rub')
await page.keyboard.press('c'); await snap('chai')
await page.keyboard.press('c'); await snap('idle_again')
await page.keyboard.down('w'); await page.waitForTimeout(400); await page.keyboard.up('w'); await snap('stood_up')
writeFileSync(`${out}/interactions.json`, JSON.stringify({ date: new Date().toISOString(), mode, fire, walks, steps, errors }, null, 1))
console.log('arrived', walks.filter((w) => w.arrived).length, '/', walks.length, 'errors', errors.slice(0, 5))
await browser.close()
