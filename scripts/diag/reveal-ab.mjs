// Same-camera screenshots of the town's reveal (load-time work, 12 Dec 2026): the opening overview, fixed (no auto-turn),
// two frames after the town shows and again 3 s later, High quality, dusk. Run against two builds and compare: nothing may
// be missing at the reveal or appear afterwards (only falling snow and flames differ between shots).
//     node scripts/diag/reveal-ab.mjs <outDir> <baseUrl e.g. http://localhost:4213/himalayan-town>
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
const [out, base] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
await ctx.addInitScript(() => localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: 'high', qualityAuto: false, cameraMode: 'close' }, version: 1 })))
const page = await ctx.newPage()
const errors = []; page.on('pageerror', (e) => errors.push(String(e.stack ?? e).split(String.fromCharCode(10)).slice(0, 6).join(' | ')))
for (const [name, cam] of [['overview', '45,32,70,0,0,-5'], ['square', '6,1.7,9,-2,2.2,-4']]) {
  await page.goto(`${base}/?town=new&layout=suggested&anim=town&test=1&light=dusk&cam=${cam}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
  await page.waitForFunction(() => window.__town?.store?.getState().revealed, null, { timeout: 300000, polling: 20 })
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.screenshot({ path: join(out, `${name}-reveal.png`) })
  const missing = await page.evaluate(() => ({ distantPending: window.__town.store.getState().distantPending, revealedAt: window.__town.stats.town.loadPhases.compiled }))
  await page.waitForTimeout(3000)
  await page.screenshot({ path: join(out, `${name}-plus3s.png`) })
  console.log(name, JSON.stringify(missing))
}
console.log('page errors:', errors.length ? [...new Set(errors)] : 'none')
await browser.close()
