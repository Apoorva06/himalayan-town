// Same-camera screenshots for a texture change (11 Dec 2026): High quality (QUALITY=low for Low), twilight, no falling snow. Street views with
// the signs, then every venue door from outside and from inside, then any extra cameras given as JSON.
//     node scripts/diag/tex-ab.mjs <outDir> <baseUrl> [extra.json]      extra.json: [["name", x,y,z, tx,ty,tz], ...]
// With two folders of shots, tools/textures/ab_diff.py writes the side-by-side pictures and the difference per view.
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const [out, base, extra] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } })
await ctx.addInitScript((q) => localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: q, qualityAuto: false, cameraMode: 'close' }, version: 1 })), process.env.QUALITY ?? 'high')
const page = await ctx.newPage()
const errors = []; page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(`${base}?town=new&layout=suggested&test=1&light=twilight&off=snow&cam=0,30,50,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.doorsWorld, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 }).catch(() => {})
await page.waitForTimeout(8000)
await page.addStyleTag({ content: 'body > div#root > div > div:not(:first-child) { visibility: hidden !important; }' })

let poses = [['arrival', 0.3, 2, 48.5, 1.5, 2.8, 26], ['square', 10, 4.5, 14, -3, 2.5, -9], ['chitthi-street', 1.5, 2.6, 42, 8.6, 2.2, 37], ['street-shops', -1.5, 2.4, 47, 5.5, 2.5, 35]]
for (const d of await page.evaluate(() => window.__town.doorsWorld())) {
  const name = `${d.room}-${d.door}`.replace(/[^\w-]/g, '-')
  const h = Math.atan2(d.inside.x - d.outside.x, d.inside.z - d.outside.z), s = Math.sin(h), c = Math.cos(h)
  const gy = await page.evaluate((p) => window.__groundHeight?.(p.x, p.z) ?? 0, d.inside)
  poses.push([`out-${name}`, d.outside.x - s * 3, gy + 2.1, d.outside.z - c * 3, d.inside.x, gy + 2.2, d.inside.z])
  for (const [tag, turn] of [['a', 0], ['b', 1.6], ['c', -1.6], ['d', 3.14]])
    poses.push([`in-${name}-${tag}`, d.inside.x + s * 0.4, gy + 1.75, d.inside.z + c * 0.4, d.inside.x + Math.sin(h + turn) * 4, gy + 1.1, d.inside.z + Math.cos(h + turn) * 4])
}
if (extra) poses = [...poses, ...JSON.parse(readFileSync(extra, 'utf8'))]
const only = process.env.ONLY
for (const [name, ...cam] of poses) {
  if (only && !new RegExp(only).test(name)) continue
  await page.evaluate((c) => window.__town.setCam(c), cam)
  await page.waitForTimeout(1800)
  await page.screenshot({ path: join(out, `${name}.png`) })
}
console.log('shots', poses.length, 'errors', errors.slice(0, 3))
await browser.close()
