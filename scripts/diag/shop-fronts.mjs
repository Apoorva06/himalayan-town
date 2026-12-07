// The six shops from the street at eye level (7 Dec 2026), suggested layout: one picture per shop, 5.5 m in front of it.
//     node scripts/diag/shop-fronts.mjs <outDir> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
const [out = 'shop-fronts', base = 'http://localhost:5220'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&light=twilight&cam=0,30,50,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.scene, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
await page.waitForTimeout(3000)
const shops = await page.evaluate(() => window.__town.store.getState().buildings.filter((b) => b.kind === 'shop').map((b) => [b.id, b.x, b.z, b.rotationY]))
for (const [id, x, z, rot] of shops) {
  const r = (rot * Math.PI) / 180, fx = Math.sin(r), fz = Math.cos(r)
  await page.evaluate((c) => window.__town.setCam(c), [x + fx * 7.5, 1.65, z + fz * 7.5, x, 1.9, z])
  await page.waitForTimeout(2500)
  await page.screenshot({ path: join(out, `${id}.jpg`), type: 'jpeg', quality: 75 })
}
console.log('done', shops.length)
await browser.close()
