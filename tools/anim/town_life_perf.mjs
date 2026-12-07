// Venue life cost in the new town (dev server :5202): with and without ?anim=town, high and low tiers, from a fixed
// overview, then a light-count walk past every venue. node tools/anim/town_life_perf.mjs [out.json]
import { chromium } from '@playwright/test'
import fs from 'node:fs'
const out = process.argv[2] ?? 'docs/animation/venue-life/perf.json'
const results = { date: new Date().toISOString(), cases: [], walk: [] }
const VENUES = ['mountain_table', 'international_cafe', 'kashmiri_hall', 'temple', 'chitthi_ghar', 'fortune_cabin']
for (const quality of ['high', 'low']) for (const anim of [false, true]) {
  const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] })
  try {
    const p = await b.newPage({ viewport: { width: 1600, height: 900 } })
    await p.addInitScript((q) => {
      localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: q }, version: 1 }))
      window.__frames = 0
      const loop = () => { window.__frames++; requestAnimationFrame(loop) }
      requestAnimationFrame(loop)
    }, quality)
    await p.goto(`http://localhost:5202/?town=new&layout=suggested&light=twilight${anim ? '&anim=town' : ''}&cam=0,40,60,0,0,0`)
    await p.waitForFunction(() => window.__town?.scene, null, { timeout: 120000 })
    await p.evaluate(() => window.__town.ready?.(180000)).catch(() => {})
    await p.waitForTimeout(15000)
    const lights = () => p.evaluate(() => { let n = 0; window.__town.scene.traverse((o) => { if (o.isLight) n++ }); return n })
    // overview of the square and its venues
    await p.evaluate(() => window.__town.setCam([0, 26, 46, 0, 0, -6]))
    await p.waitForTimeout(3000)
    const fps = []
    let last = await p.evaluate(() => window.__frames)
    for (let i = 0; i < 10; i++) { await p.waitForTimeout(1000); const f = await p.evaluate(() => window.__frames); fps.push(f - last); last = f }
    fps.sort((a, c) => a - c)
    const cpu = anim ? await p.evaluate(() => window.__townLifeStats?.animCpuMs ?? null) : null
    const r = { quality, anim, fps: fps[5], fpsMin: fps[0], animCpuMs: cpu, lights: await lights() }
    console.log(JSON.stringify(r)); results.cases.push(r)
    // light-count walk: past every venue, counting lights every half second
    const counts = new Set()
    for (const v of VENUES) {
      const ok = await p.evaluate((v) => { const g = window.__town.scene.getObjectByName(`venue-${v}`); if (!g) return false; const w = g.getWorldPosition(g.position.clone()); window.__town.setCam([w.x + 9, w.y + 4, w.z + 9, w.x, w.y + 1, w.z]); return true }, v)
      for (let i = 0; i < 4 && ok; i++) { await p.waitForTimeout(500); counts.add(await lights()) }
    }
    const w = { quality, anim, lightCounts: [...counts] }
    console.log(JSON.stringify(w)); results.walk.push(w)
  } catch (e) { console.log('failed', quality, anim, String(e).slice(0, 120)) }
  await b.close()
}
fs.writeFileSync(out, JSON.stringify(results, null, 2) + '\n')
