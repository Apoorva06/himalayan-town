// The generative café crowd, heard from inside the Mountain Table for 60 s (dev server :5202, ?anim=town): logs every
// voice fragment the engine schedules (pool, variant, table, pitch) and checks there is no audible loop: no fragment
// twice within its no-repeat window, no run of fragments coming back in the same order, all tables in use.
// node tools/anim/town_crowd_check.mjs [baseUrl] [seconds] [outJson]
import { chromium } from '@playwright/test'
import fs from 'node:fs'
const base = process.argv[2] ?? 'http://localhost:5202', secs = +(process.argv[3] ?? 60), out = process.argv[4]
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const p = await b.newPage({ viewport: { width: 800, height: 500 } })
await p.goto(`${base}/?town=new&layout=suggested&anim=town&cam=0,40,60,0,0,0`)
await p.waitForFunction(() => window.__town?.scene && window.__townSound, null, { timeout: 180000 })
await p.waitForFunction(() => window.__town.scene.getObjectByName('venue-mountain_table'), null, { timeout: 180000 })
await p.mouse.click(400, 250)
await p.evaluate(() => window.__townSound.unlock())
await p.evaluate(() => {
  const sc = window.__town.scene, g = sc.getObjectByName('venue-mountain_table'), V = sc.position.constructor; g.updateMatrixWorld(true)
  const c = new V(14.6, 1.6, 10.6).applyMatrix4(g.matrixWorld), t = new V(12.5, 1.2, 9.5).applyMatrix4(g.matrixWorld)
  window.__town.setCam([c.x, c.y, c.z, t.x, t.y, t.z])
})
await p.waitForTimeout(5000)
const t0 = await p.evaluate(() => window.__townSound.crowd().length)
await p.waitForTimeout(secs * 1000)
const r = await p.evaluate((n0) => ({ log: window.__townSound.crowd().slice(n0), stats: window.__townSound.stats(), voices: window.__townSound.voices() }), t0)
await b.close()
const mt = r.log.filter((e) => e.crowd === 'mountain_table:crowd')
const keys = mt.map((e) => `${e.sound.replace('crowd.voices.', '')}#${e.variant}`)
let repeatsInWindow = 0
for (let i = 0; i < keys.length; i++) if (keys.slice(Math.max(0, i - 14), i).includes(keys[i])) repeatsInWindow++
const tri = keys.slice(2).map((_, i) => keys.slice(i, i + 3).join('>'))
const res = {
  seconds: secs, fragments: mt.length, distinct: new Set(keys).size, perMinute: +(mt.length / (secs / 60)).toFixed(1),
  tables: [...new Set(mt.map((e) => e.spot))].sort(), pitch: [Math.min(...mt.map((e) => e.rate)), Math.max(...mt.map((e) => e.rate))].map((x) => +x.toFixed(3)),
  repeatsWithin15: repeatsInWindow, repeatedRunsOf3: tri.length - new Set(tri).size,
  decodedMB: +r.stats.decodedMB.toFixed(1), streams: r.stats.streams, voicesNow: r.voices.length,
  sequence: mt.map((e, i) => `${(e.t - mt[0].t).toFixed(1)}s t${e.spot} ${keys[i]} x${e.rate.toFixed(3)}`),
}
if (out) fs.writeFileSync(out, JSON.stringify(res, null, 1))
console.log(JSON.stringify({ ...res, sequence: res.sequence.slice(0, 12) }, null, 1))
