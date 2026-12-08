// The bonfires in the integrated town (8 Dec 2026): click-to-walk to every seat's approach, then on one seat at each
// fire: sit (E), the gestures (H warm hands, U rub, C chai, C again), stand by walking (W). Frames of each step.
//     node scripts/diag/bonfire-town.mjs <outDir> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const [out = 'bonfire-town', base = 'http://localhost:5220'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
const errors = []; page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGE ERROR', String(e).slice(0, 300)) })
page.on('framenavigated', (f) => { if (f === page.mainFrame()) console.log('navigated', f.url().slice(0, 120)) })
await page.goto(`${base}/?town=new&layout=suggested&anim=town&test=1&pose=entrance&light=twilight`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__nav && window.__bonfire && window.__walkTo, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
// the dev server may reload the page once while it prepares the fires' and the rig's modules: tolerate a reload here
await page.waitForFunction(() => { if (!window.__town?.walkHelp) return false; window.__town.ready?.(); return window.__town.walkHelp().baked >= 1 && window.__bonfire?.layouts?.().length && window.__walkTo }, null, { timeout: 1200000, polling: 1000 })
const place = (x, z, h) => page.evaluate(([x, z, h]) => { window.__nav.input.stop = true; const P = window.__nav.player; P.x = x; P.z = z; P.heading = h }, [x, z, h])
const r = { walks: [], seats: {} }
for (const fire of ['main', 'spring']) {
  const L = await page.evaluate((f) => window.__bonfire.layouts().find((l) => l.id === f), fire)
  // a point out along the approach bearing (not a fixed diagonal offset): the fixed [+7,+4] used before happened to
  // land on the steep bank near the spring fire on one side, making every one of its seats look unreachable when the
  // walk simply couldn't start from there (found 8 Dec 2026, re-checking the open issue from the first validation pass)
  const DEG = Math.PI / 180
  const from = [L.x + Math.sin(L.yaw * DEG) * 8, L.z + Math.cos(L.yaw * DEG) * 8]
  for (const s of L.seats) {
    await place(from[0], from[1], Math.atan2(L.x - from[0], L.z - from[1])); await page.waitForTimeout(300)
    const ok = await page.evaluate(([x, z]) => window.__walkTo(x, z), [s.approach.x, s.approach.z])
    let best = 99
    const t0 = Date.now()
    while (Date.now() - t0 < 40000) { // with continuous walking the visitor carries on past the point: the closest pass counts
      await page.waitForTimeout(150)
      const d = await page.evaluate(([x, z]) => Math.hypot(window.__nav.player.x - x, window.__nav.player.z - z), [s.approach.x, s.approach.z])
      best = Math.min(best, d)
      if (best < 0.6) break
    }
    r.walks.push({ fire, seat: s.id, routeFound: ok, reached: best < 0.6, closest: +best.toFixed(2) })
  }
  const seat = L.seats[Math.min(1, L.seats.length - 1)]
  await place(seat.approach.x, seat.approach.z, seat.heading + Math.PI); await page.waitForTimeout(800)
  const steps = []
  const snap = async (name, wait = 2400) => {
    await page.waitForTimeout(wait)
    const st = await page.evaluate(() => ({ ...window.__bonfire.seat(), clip: window.__bonfire.rig?.clip, cruising: window.__cruising() }))
    steps.push({ step: name, ...st })
    await page.screenshot({ path: join(out, `${fire}-${String(steps.length).padStart(2, '0')}-${name}.jpg`), type: 'jpeg', quality: 72 })
  }
  await snap('standing', 600)
  await page.keyboard.press('e'); await snap('sitting')
  await page.keyboard.press('h'); await snap('warm-hands')
  await page.keyboard.press('u'); await snap('rub')
  await page.keyboard.press('c'); await snap('chai')
  await page.keyboard.press('c'); await snap('idle-again')
  await page.keyboard.down('w'); await page.waitForTimeout(400); await page.keyboard.up('w'); await snap('stood-up', 2000)
  r.seats[fire] = steps
}
r.errors = errors.length ? errors.slice(0, 5) : 0
console.log(JSON.stringify(r, null, 1))
writeFileSync(join(out, 'bonfire-town.json'), JSON.stringify(r, null, 1))
await browser.close()
