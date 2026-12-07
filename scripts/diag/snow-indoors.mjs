// Snow indoors (7 Dec 2026): how many falling flakes are drawn inside a building footprint (below 6 m), over 3 s of
// falling, in the suggested layout. Expect 0.
//     node scripts/diag/snow-indoors.mjs [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
const base = process.argv[2] ?? 'http://localhost:5220'
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&light=twilight&cam=0,30,50,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.store?.getState().revealed && window.__town.scene, null, { timeout: 240000 })
const res = []
for (let k = 0; k < 6; k++) {
  await page.waitForTimeout(500)
  res.push(await page.evaluate(() => {
    let pts = null; window.__town.scene.traverse((o) => { if (o.isPoints && o.geometry.attributes.position.count === 3000) pts = o })
    if (!pts) return -1
    const a = pts.geometry.attributes.position, bs = window.__town.store.getState().buildings
    let inside = 0, hidden = 0
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i)
      if (y === -100) { hidden++; continue }
      if (y < 0 || y > 6) continue
      for (const b of bs) { const r = (b.rotationY * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), dx = x - b.x, dz = z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < b.footprint.w / 2 && Math.abs(lz) < b.footprint.d / 2) { inside++; break } }
    }
    return [inside, hidden]
  }))
}
console.log(JSON.stringify({ "[drawn inside, kept from falling indoors]": res }))
await browser.close()
