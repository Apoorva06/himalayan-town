// Scripted gallery screenshots for reviewing poses while authoring (dev server on :5202):
//   node tools/anim/gallery_shots.mjs <outPrefix> "<id>@<t>[@frame][@body],..."   (ANIM_SWIFTSHADER=1 for software GL)
import { chromium } from '@playwright/test'
const [prefix, spec] = process.argv.slice(2)
const SOFT = process.env.ANIM_SWIFTSHADER === '1'
const b = await chromium.launch({ channel: 'chrome', headless: SOFT, args: SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1100, height: 760 } })
const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto('http://localhost:5202/?anim=gallery')
await p.waitForFunction(() => window.__gallery, null, { timeout: 60000 })
await p.waitForTimeout(3000)
for (const item of spec.split(',')) {
  const [id, t, frame, body] = item.split('@')
  await p.evaluate(([id, frame, body]) => { const g = window.__gallery; if (body) g.body(body); g.select(id); if (frame) g.frame(frame) }, [id, frame, body])
  await p.waitForTimeout(1200)
  await p.evaluate((t) => window.__gallery.scrub(+t), t)
  await p.waitForTimeout(400)
  await p.locator('canvas').screenshot({ path: `${prefix}-${id}-${t}.png`, timeout: 20000 }).catch((e) => console.log('shot failed', id, String(e).slice(0, 80)))
  console.log(id, t, JSON.stringify(await p.evaluate(() => window.__gallery.info())))
}
console.log(errs.slice(0, 5).join('\n'))
await b.close()
