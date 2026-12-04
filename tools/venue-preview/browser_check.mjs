// Opens the preview in ONE browser, saves screenshots, then walks from the entrance to the takht with the keyboard.
//   node tools/venue-preview/browser_check.mjs <url> <screenshot folder>
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const url = process.argv[2] ?? 'http://localhost:5199/'
const out = process.argv[3] ?? 'docs/renders/venue-browser'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

const ready = () => page.waitForFunction(() => window.venueStats, null, { timeout: 120000 })
const started = Date.now()
await page.goto(url)
await ready()
console.log(`load to first stats: ${((Date.now() - started) / 1000).toFixed(1)} s (local server)`)
console.log('GPU:', await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2')
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
}))

for (const quality of ['high', 'low']) {
  for (const view of ['hero', 'doorway', 'hall_entry', 'hall_seated', 'chinar']) {
    await page.goto(`${url}?view=${view}&quality=${quality}`)
    await ready()
    await page.waitForTimeout(5000)
    const s = await page.evaluate(() => window.venueStats)
    console.log(`${quality.padEnd(4)} ${view.padEnd(12)} fps ${String(s.fps).padStart(3)}  draws ${s.drawCalls}  tris ${s.triangles}`)
    if (quality === 'high') await page.screenshot({ path: `${out}/${view}.png` })
  }
}

// ---- keyboard walk: entrance -> forecourt -> doorway -> aisle, in one continuous run
await page.goto(`${url}?quality=low`)
await ready()
const where = () => page.evaluate(() => ({ ...window.venueStats.pos, z: window.venueStats.floor }))
async function walkUntil(key, done, label) {
  await page.keyboard.down(key)
  let p = await where()
  for (let i = 0; i < 150 && !done(p); i++) {
    await page.waitForTimeout(150)
    p = await where()
  }
  await page.keyboard.up(key)
  console.log(`${done(p) ? 'PASS' : 'FAIL'} ${label}: x ${p.x.toFixed(2)}, y ${p.y.toFixed(2)}, floor ${p.z.toFixed(2)}`)
  if (!done(p)) process.exitCode = 1
}
await walkUntil('KeyW', (p) => p.y > 3.0, 'walk through the entrance arch and forecourt')
await page.screenshot({ path: `${out}/walk_1_forecourt.png` })
await walkUntil('KeyW', (p) => p.y > 5.7, 'walk through the doorway')
await page.screenshot({ path: `${out}/walk_2_doorway.png` })
await walkUntil('KeyW', (p) => p.y > 9.6, 'walk up the hall aisle')
await page.screenshot({ path: `${out}/walk_3_hall.png` })
await walkUntil('KeyS', (p) => p.y < 3.0, 'walk back out to the forecourt')

console.log(errors.length ? `PAGE ERRORS: ${errors.join(' | ')}` : 'no page errors')
if (errors.length) process.exitCode = 1
await browser.close()
