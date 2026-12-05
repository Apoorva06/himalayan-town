// Scripted character-gallery screenshots (dev server on :5216):
//   node tools/characters/shots.mjs <outPrefix> "<itemId>@<t>[@frame][@look],..."
// t = seconds on the item's clock (routines: the runner clock); a frame sequence is "id@t1+t2+t3@frame".
import { chromium } from '@playwright/test'
const [prefix, spec] = process.argv.slice(2)
const PORT = process.env.PORT ?? '5216'
const b = await chromium.launch({ channel: 'chrome', headless: process.env.HEADED !== '1', args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] })
const p = await b.newPage({ viewport: Object.fromEntries((process.env.VIEW ?? '1100x760').split('x').map((v, i) => [i ? 'height' : 'width', +v])) })
const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)) })
await p.goto(`http://localhost:${PORT}/?anim=characters`)
await p.waitForFunction(() => window.__chars, null, { timeout: 90000 })
await p.waitForTimeout(2500)
for (const item of spec.split(',')) {
  const [id, ts, frame, look] = item.split('@')
  await p.evaluate(([id, frame, look]) => { const g = window.__chars; g.select(id, look); if (frame) g.frame(frame) }, [id, frame, look])
  await p.waitForTimeout(2500)
  for (const t of ts.split('+')) {
    // run up to t at speed (events fire), then pause for the shot
    await p.evaluate((t) => { const g = window.__chars; g.pause(false); g.seek(Math.max(0, +t - 0.6)) }, t)
    await p.waitForTimeout(650)
    await p.evaluate(() => window.__chars.pause(true))
    await p.waitForTimeout(200)
    const name = `${prefix}-${id.replace(/[:@]/g, '_')}-${t}.png`
    await p.locator('canvas').screenshot({ path: name, timeout: 20000 }).catch((e) => console.log('shot failed', id, String(e).slice(0, 80)))
    console.log(name, JSON.stringify(await p.evaluate(() => window.__chars.info())))
  }
}
console.log(errs.slice(0, 8).join('\n'))
await b.close()
