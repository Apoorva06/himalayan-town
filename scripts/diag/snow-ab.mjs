// Falling snow A/B (7 Dec 2026): the same fixed cameras at dusk and at night (suggested layout), a still each and a 4 s clip.
//     node scripts/diag/snow-ab.mjs <outDir> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { mkdirSync, renameSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
const [out = 'snow-ab', base = 'http://localhost:5220'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const CAMS = { street: [-0.6, 1.6, 40, -0.3, 2.2, 26], lantern: [2.5, 1.7, 30, -1, 2.6, 22], square: [7, 1.7, 10, -2, 3, -4] }
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
for (const light of ['dusk', 'night']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: join(out, 'video-tmp'), size: { width: 960, height: 540 } } })
  const page = await ctx.newPage()
  await page.goto(`${base}/?town=new&layout=suggested&light=${light}&cam=${CAMS.street.join(',')}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
  await page.waitForFunction(() => window.__town?.store?.getState().revealed, null, { timeout: 600000, polling: 1000 })
  for (const [name, c] of Object.entries(CAMS)) {
    await page.evaluate((v) => window.__town.setCam(v), c)
    await page.waitForTimeout(4000) // also the clip
    await page.screenshot({ path: join(out, `${light}-${name}.jpg`), type: 'jpeg', quality: 82 })
  }
  await ctx.close()
  const v = readdirSync(join(out, 'video-tmp')).find((f) => f.endsWith('.webm'))
  if (v) renameSync(join(out, 'video-tmp', v), join(out, `${light}.webm`))
  console.log('done', light)
}
await browser.close()
