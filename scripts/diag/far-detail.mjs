// Far-away detail check (7 Dec 2026): the café's and the Mountain Table's detail state and the frame's triangles with the
// camera near and far, in the suggested layout (where the Mountain Table stands away from where it was built).
//     node scripts/diag/far-detail.mjs [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
const base = process.argv[2] ?? 'http://localhost:5220'
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&light=twilight&cam=0,30,50,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__venueDetail, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
const out = {}
for (const [venue, id] of [['international_cafe', 'internationalCafe'], ['mountain_table', 'mountainTable']]) {
  const b = await page.evaluate((v) => { const q = window.__town.store.getState().buildings.find((x) => x.venue === v); return [q.x, q.z] }, venue)
  for (const d of [12, 40]) {
    await page.evaluate(([x, z, d]) => window.__town.setCam([x - d * 0.6, 3, z + d * 0.8, x, 1.5, z]), [b[0], b[1], d])
    await page.waitForTimeout(3000)
    out[`${id}@${d}m`] = await page.evaluate((id) => ({ ...window.__venueDetail[id], triangles: window.__town.stats.triangles, calls: window.__town.stats.calls }), id)
  }
}
console.log(JSON.stringify(out, null, 1))
await browser.close()
