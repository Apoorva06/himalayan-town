// Avatar animation benchmark (dev server on :5202): 10 / 30 / 60 characters, high and low tiers, real Chrome on the
// GPU (ANIM_SWIFTSHADER=1 for software GL). 4 s warm-up, then 8 x 1 s samples of window.__benchStats.
//   node tools/anim/bench.mjs [out.json]
import { chromium } from '@playwright/test'
import fs from 'node:fs'
const out = process.argv[2] ?? 'docs/animation/bench.json'
const SOFT = process.env.ANIM_SWIFTSHADER === '1'
const args = SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-renderer-backgrounding', '--disable-background-timer-throttling']
const results = []
for (const tier of ['high', 'low']) for (const n of [10, 30, 60]) {
  const b = await chromium.launch({ channel: 'chrome', headless: SOFT, args })
  try {
    const p = await b.newPage({ viewport: { width: 1600, height: 900 } })
    await p.goto(`http://localhost:5202/?anim=gallery&bench=${n}&tier=${tier}`)
    await p.waitForFunction((n) => window.__benchStats && window.__benchStats.loaded === n && window.__benchStats.fps > 0, n, { timeout: 120000 })
    await p.waitForTimeout(4000)
    const s = []
    for (let i = 0; i < 8; i++) { await p.waitForTimeout(1000); s.push(await p.evaluate(() => ({ ...window.__benchStats }))) }
    const med = (k) => { const v = s.map((x) => x[k]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)] }
    const r = { tier, avatars: n, fps: med('fps'), fpsMin: Math.min(...s.map((x) => x.fps)), drawCalls: med('drawCalls'), animCpuMs: med('animCpuMs'), mixerMsPerAvatar: med('mixerMsPerAvatar'), frozen: med('frozen') }
    console.log(JSON.stringify(r)); results.push(r)
  } catch (e) { console.log(JSON.stringify({ tier, avatars: n, error: String(e).slice(0, 120) })); results.push({ tier, avatars: n, error: true }) }
  await b.close()
}
fs.writeFileSync(out, JSON.stringify({ date: new Date().toISOString(), soft: SOFT, results }, null, 2) + '\n')
