// Same-camera screenshots for the shader-dedup A/B (11 Dec 2026), High quality, twilight. Two shots per pose 400 ms apart
// (the pair shows animation running: lantern flicker, sway, steam, snow). Also writes the program list after warm-up.
//     node scripts/diag/shader-ab.mjs <outDir> [url=http://localhost:4180]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const [out, base = 'http://localhost:4180'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
await ctx.addInitScript(() => localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: 'high', qualityAuto: false, cameraMode: 'close' }, version: 1 })))
const page = await ctx.newPage()
const errors = []; page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(`${base}/?town=new&layout=suggested&anim=town&test=1&light=twilight&cam=-0.9,1.7,50,0,1.6,30`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.doorsWorld, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 }).catch(() => {})
await page.waitForFunction(() => window.__town.stats.town.loadPhases.hiddenWarm, null, { timeout: 600000, polling: 1000 }).catch(() => {})
const poses = [['arrival', -0.9, 1.7, 50, 0, 1.6, 30], ['square', 6, 1.7, 9, -2, 2.2, -4], ['street-lantern', 2.5, 1.7, 30, -1, 2.6, 22]]
const doors = await page.evaluate(() => window.__town.doorsWorld())
const seen = new Set()
for (const d of doors) {
  const room = d.room.split(':')[0]
  if (seen.has(room)) continue
  seen.add(room)
  const h = Math.atan2(d.inside.x - d.outside.x, d.inside.z - d.outside.z)
  const g = await page.evaluate((p) => window.__groundHeight(p.x, p.z), d.inside)
  poses.push([`inside-${room}`, d.inside.x, g + 1.65, d.inside.z, d.inside.x + Math.sin(h) * 4, g + 1.3, d.inside.z + Math.cos(h) * 4])
  if (room === 'mountainTable') { // the porch lanterns (sway + flame flicker), close, from outside the door
    const go = await page.evaluate((p) => window.__groundHeight(p.x, p.z), d.outside)
    poses.push(['porch-lanterns', d.outside.x - Math.sin(h) * 2.5, go + 1.7, d.outside.z - Math.cos(h) * 2.5, d.outside.x + Math.sin(h) * 1.5, go + 2.4, d.outside.z + Math.cos(h) * 1.5])
  }
}
for (const [name, ...cam] of poses) {
  await page.evaluate((c) => window.__town.setCam(c), cam)
  await page.waitForTimeout(3000)
  await page.screenshot({ path: join(out, `${name}-a.png`) })
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(out, `${name}-b.png`) })
  console.log('shot', name)
}
const progs = await page.evaluate(() => window.__programs())
writeFileSync(join(out, 'programs.json'), JSON.stringify({ poses, programs: progs }, null, 1))
console.log('programs', progs.length, 'errors', errors.length, errors.slice(0, 3).join(' | '))
await browser.close()
