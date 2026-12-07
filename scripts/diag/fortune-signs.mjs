// Close-ups of the House of Fortune's signs from where visitors stand (7 Dec 2026), suggested layout, fixed camera.
//     node scripts/diag/fortune-signs.mjs <outDir> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const [out = 'fortune-signs', base = 'http://localhost:5220'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const H = JSON.parse(readFileSync('src/world/config/houseOfFortune.json', 'utf8')), [hx, hz] = H.site.centre, hr = (H.site.rotationYDeg * Math.PI) / 180
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&light=twilight&cam=0,30,50,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.toTown, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
await page.waitForTimeout(3000)
const W = async (x, z) => page.evaluate(([a, b]) => window.__town.toTown('fortune_cabin', a, b), [hx + x * Math.cos(hr) + z * Math.sin(hr), hz - x * Math.sin(hr) + z * Math.cos(hr)])
// [name, sign local x, y, z, camera local z] (the camera stands in front, on the veranda or the street)
const SIGNS = [['astrology-board', 2.3, 2.4, 2.3, 4.2], ['tarot-board', -2.3, 2.4, 2.3, 4.2], ['booking', 0, 2.36, 1.3, 3.4], ['free-card', H.anchors.free_tarot_station.x, 2.36, 3.55, 5.4], ['mithu', H.anchors.mithu_station?.x ?? -2.5, 2.36, 3.55, 5.4], ['main', 0, 3.3, 3.8, 9]]
for (const [name, x, y, z, cz] of SIGNS) {
  const s = await W(x, z), c = await W(x, cz)
  await page.evaluate((v) => window.__town.setCam(v), [c.x, 1.65, c.z, s.x, y, s.z])
  await page.waitForTimeout(2200)
  await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 80 })
}
console.log('done')
await browser.close()
