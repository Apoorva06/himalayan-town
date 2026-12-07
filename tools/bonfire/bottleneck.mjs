// Where the bonfire's cost goes, in the integrated town: at a fixed camera by each fire, hide one part at a time and
// measure the frame time (5 s each). Parts: ground disc, flames+halo, smoke, sparks+embers, wood, stones, coals,
// blankets, clearing vegetation, everything.
//   node tools/bonfire/bottleneck.mjs <out.json> [quality=high]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'

const [out = 'docs/renders/bonfire/town/bottleneck.json', quality = 'high'] = process.argv.slice(2)
const base = process.env.BASE ?? 'http://localhost:5224'
const VIEWS = { main_eye: [-21.9, 1.6, -47.0, -24.0, 0.7, -51.75], spring_eye: [24.6, 1.6, -37.4, 27.5, 0.35, -40.7] }
const PARTS = {
  none: [], ground: ['bonfire-ground'], flames: ['bonfire-flames', 'bonfire-halo'], smoke: ['bonfire-smoke'], sparks: ['bonfire-sparks', 'bonfire-embers'],
  wood: ['bonfire-wood'], stones: ['bonfire-ring', 'bonfire-seat-stones'], coals: ['bonfire-coals'], blankets: ['bonfire-blanket-kullu', 'bonfire-blanket-gaddi'],
  vegetation: ['bonfire-vegetation'], all: ['bonfires', 'bonfire-vegetation'],
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
await page.addInitScript((q) => { try { localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: q }, version: 1 })) } catch { /* */ } }, quality)
await page.goto(`${base}/?town=new&layout=suggested&test=1&light=night&bonfire=1&cam=0,1.7,12,0,1.5,0`, { waitUntil: 'domcontentloaded', timeout: 240000 })
await page.waitForFunction(() => window.__town?.store?.getState().revealed && window.__town.store.getState().distantPending === 0 && window.__bonfire?.veg?.ready, null, { timeout: 420000 })
await page.waitForTimeout(6000)
await page.evaluate(() => {
  window.__frames = []; let last = performance.now()
  const tick = (t) => { window.__frames.push(t - last); last = t; if (window.__frames.length > 2000) window.__frames.shift(); requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
  // the halo plane has no name of its own: name it for this check
  window.__town.scene.traverse((o) => { if (o.material?.name === 'bonfire-halo') o.name = 'bonfire-halo' })
})
const results = {}
for (const [view, cam] of Object.entries(VIEWS)) {
  await page.evaluate((c) => { window.__town.setCam(c); window.__bonfire.focus(c[0], c[2]) }, cam)
  await page.waitForTimeout(2500)
  for (const [part, names] of Object.entries(PARTS)) {
    await page.evaluate((names) => { window.__town.scene.traverse((o) => { if (o.userData.__hid !== undefined) { o.visible = o.userData.__hid; delete o.userData.__hid } }); window.__town.scene.traverse((o) => { if (names.includes(o.name)) { o.userData.__hid = o.visible; o.visible = false } }) }, names)
    await page.waitForTimeout(1500)
    await page.evaluate(() => { window.__frames.length = 0 })
    await page.waitForTimeout(5000)
    const r = await page.evaluate(() => { const f = [...window.__frames].sort((a, b) => a - b); const p = (q) => f[Math.min(f.length - 1, Math.floor(q * f.length))] ?? 0; return { fps: +(1000 / (f.reduce((a, b) => a + b, 0) / Math.max(1, f.length))).toFixed(1), p50: +p(0.5).toFixed(1), p95: +p(0.95).toFixed(1), calls: window.__town.stats.calls, triangles: window.__town.stats.triangles } })
    results[`${view}:${part}`] = r
    console.log(view, 'hide', part, JSON.stringify(r))
  }
}
writeFileSync(out, JSON.stringify({ date: new Date().toISOString(), quality, results }, null, 1))
await browser.close()
