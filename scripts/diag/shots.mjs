// Fixed-camera screenshots of the V04 town (6 Dec 2026).
//     node scripts/diag/shots.mjs <outDir> <baseUrl> <extraQuery> name=x,y,z,tx,ty,tz [name=...]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
const [out, base, extra, ...views] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
const errors = []; page.on('pageerror', (e) => errors.push(String(e)))
const first = views[0].split('=')[1]
await page.goto(`${base}/?town=new&test=1&light=twilight&cam=${first}${extra}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
for (const v of views) {
  const [name, cam] = v.split('=')
  await page.evaluate((c) => window.__town.setCam(c.split(',').map(Number)), cam)
  await page.waitForTimeout(2500)
  await page.screenshot({ path: join(out, `${name}.jpg`), quality: 70, type: 'jpeg' })
  console.log('shot', name)
}
console.log('errors', errors.length, errors.slice(0, 3).join(' | '))
await browser.close()
