// The bonfires in the INTEGRATED town: screenshots at both spots and the measured cost with the bonfire layer on and off.
//   node tools/bonfire/town.mjs <outDir> [quality=high|medium|low] [base=http://localhost:5224]
// For each of on/off: loads ?town=new&layout=suggested&test=1[&bonfire=1]&q, waits for the reveal, then for each view sets
// the fixed camera (window.__town.setCam), waits, records fps, p50/p95 frame time (rAF deltas over 5 s), draw calls,
// triangles, shader programs, GPU memory counts (textures, geometries) and the JS heap; screenshots each view.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const [out = 'docs/renders/bonfire/town', quality = 'high', base = process.env.BASE ?? 'http://localhost:5224'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
// cameras: [x, y, z, tx, ty, tz] in town metres (suggested layout)
const VIEWS = {
  main_approach: [-27.4, 1.65, -40.0, -24.0, 1.0, -51.75],
  main_eye: [-21.9, 1.6, -47.0, -24.0, 0.7, -51.75],
  main_wide: [-30.0, 9.0, -33.0, -24.0, 0.5, -51.75],
  spring_eye: [24.6, 1.6, -37.4, 27.5, 0.35, -40.7],
  spring_wide: [21.0, 6.5, -33.5, 29.5, 0.0, -40.5],
  square: [0, 1.7, 12, 0, 1.5, 0],
}
const results = {}
for (const on of [true, false]) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript((q) => { try { localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: q }, version: 1 })) } catch { /* */ } }, quality)
  await page.goto(`${base}/?town=new&layout=suggested&test=1&light=night&cam=0,1.7,12,0,1.5,0${on ? '&bonfire=1' : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  await page.waitForFunction(() => window.__town?.store?.getState().revealed && window.__town.store.getState().distantPending === 0, null, { timeout: 420000 })
  if (on) await page.waitForFunction(() => window.__bonfire?.veg?.ready, null, { timeout: 240000 })
  await page.waitForTimeout(6000)
  await page.evaluate(() => {
    window.__frames = []; let last = performance.now()
    const tick = (t) => { window.__frames.push(t - last); last = t; if (window.__frames.length > 2000) window.__frames.shift(); requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  })
  for (const [name, cam] of Object.entries(VIEWS)) {
    // the light pool follows the visitor: stand them where the camera looks (as a visitor there would)
    await page.evaluate((c) => { window.__town.setCam(c); window.__bonfire?.focus?.(c[0], c[2]) }, cam)
    await page.waitForTimeout(2500)
    await page.evaluate(() => { window.__frames.length = 0 })
    await page.waitForTimeout(5000)
    const r = await page.evaluate(() => {
      const f = [...window.__frames].sort((a, b) => a - b), p = (q) => f[Math.min(f.length - 1, Math.floor(q * f.length))] ?? 0
      const s = window.__town.stats, gl = window.__town.gl
      return { fps: +(1000 / (f.reduce((a, b) => a + b, 0) / Math.max(1, f.length))).toFixed(1), p50: +p(0.5).toFixed(1), p95: +p(0.95).toFixed(1), calls: s.calls, triangles: s.triangles, programs: s.programs,
        textures: gl.info.memory.textures, geometries: gl.info.memory.geometries, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(0) : null,
        pointLights: (() => { let n = 0; window.__town.scene.traverse((o) => { if (o.isPointLight && o.layers.mask !== 0) n++ }); return n })(),
        shadowMap: gl.shadowMap.enabled }
    })
    results[`${name}_${on ? 'on' : 'off'}`] = r
    await page.screenshot({ path: `${out}/${name}_${on ? 'on' : 'off'}.png` })
    console.log(name, on ? 'on' : 'off', JSON.stringify(r))
  }
  results[`errors_${on ? 'on' : 'off'}`] = errors.slice(0, 10)
  await browser.close()
}
writeFileSync(`${out}/town_${quality}.json`, JSON.stringify({ date: new Date().toISOString(), quality, viewport: '1600x900', results }, null, 1))
