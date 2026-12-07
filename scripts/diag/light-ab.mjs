// Does a room look different from outside because of where the camera is? (stabilisation, 6 Dec 2026)
//     node scripts/diag/light-ab.mjs <outDir> [baseUrl=http://127.0.0.1:5220] [light=twilight]
// For each walk-in venue: a fixed camera outside its door looking in. Shot A: the light pool chosen for that camera (as a
// visitor sees it). Shot B: the same camera, with the pool chosen as if the camera were inside the room (then frozen).
// The difference in the doorway area is lighting that depends on the camera's position. Shot C: from inside, for reference.
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [out = 'light-ab', base = 'http://127.0.0.1:5220', light = 'twilight'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?town=new&test=1&light=${light}&cam=0,2,46,0,2,30`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.director, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
await page.waitForTimeout(2000)
// door finder (same as stabilise-walk), without a visitor: uses the collision world directly
const rooms = await page.evaluate(() => (window.__town.rooms ?? []).map((r) => ({ venue: r.venue, ...r.box })))
const doors = JSON.parse(process.env.DOORS ?? '[]')
const mean = async (buf) => {
  // the middle third of the picture (the doorway and what is seen through it)
  const { data, info } = await sharp(buf).extract({ left: 427, top: 200, width: 426, height: 320 }).raw().toBuffer({ resolveWithObject: true })
  let r = 0, g = 0, b = 0; const n = info.width * info.height
  for (let i = 0; i < n; i++) { r += data[i * 3]; g += data[i * 3 + 1]; b += data[i * 3 + 2] }
  return [r / n, g / n, b / n].map((v) => +v.toFixed(1))
}
const report = {}
for (const d of doors) {
  const cx = d.centre[0], cz = d.centre[1], a = d.heading, k = d.reach - 1.5
  const outside = [cx + Math.sin(a) * (k + 4), 1.7, cz + Math.cos(a) * (k + 4)]
  const look = [cx, 1.3, cz]
  await page.evaluate(([o, l]) => { window.__freezeLights = false; window.__town.setCam([...o, ...l]) }, [outside, look])
  await page.waitForTimeout(2500)
  const A = await page.screenshot()
  await page.evaluate(([c]) => {
    const fake = { position: { x: c[0], y: 1.7, z: c[1] } }
    for (let i = 0; i < 14; i++) window.__town.director.update(fake, 1)
    window.__freezeLights = true
  }, [[cx, cz]])
  await page.waitForTimeout(800)
  const B = await page.screenshot()
  const inside = [cx + Math.sin(a) * 1.0, 1.7, cz + Math.cos(a) * 1.0], lookIn = [cx - Math.sin(a) * 4, 1.3, cz - Math.cos(a) * 4]
  await page.evaluate(([o, l]) => { window.__freezeLights = false; window.__town.setCam([...o, ...l]) }, [inside, lookIn])
  await page.waitForTimeout(2500)
  const C = await page.screenshot()
  const pool = await page.evaluate(() => window.__town.director.pool.map((p) => [+p.position.x.toFixed(1), +p.position.z.toFixed(1), +p.intensity.toFixed(2)]))
  for (const [n, b] of [['A-outside-live', A], ['B-outside-pool-as-inside', B], ['C-inside', C]]) await sharp(b).resize(640, 360).jpeg({ quality: 72 }).toFile(join(out, `${d.venue}-${n}.jpg`))
  report[d.venue] = { outsideMean: await mean(A), outsideWithInsidePool: await mean(B), poolInside: pool }
  console.log(d.venue, JSON.stringify(report[d.venue]))
}
writeFileSync(join(out, 'light-ab.json'), JSON.stringify({ rooms, report }, null, 1))
await browser.close()
