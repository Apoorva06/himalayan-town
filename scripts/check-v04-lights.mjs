// V04 light-count walk test: the number of point lights three.js renders (and so the number of compiled shader programs)
// must never change while the visitor moves through the town (venue interiors, culling, LOD, lantern pool).
//   node scripts/check-v04-lights.mjs [baseUrl]
import { chromium } from '@playwright/test'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
// a walk from the gate up the artisan street, past Chitthi Ghar, into the square, The Mountain Table, the café, the Kashmiri
// courtyard and hall, the bonfire, the stargazing terrace and into the temple
const WALK = [[0, 1.7, 48], [3, 1.7, 40], [5, 1.7, 37.5], [7, 1.7, 37], [2, 1.7, 30], [-6, 1.7, 25], [-11.5, 1.7, 25], [0, 1.7, 15], [-2, 1.7, 2], [8, 1.7, 9], [12, 1.7, 10],
  [14, 1.7, 10], [10, 1.7, -8], [20, 1.7, -20], [25, 1.7, -22], [-10, 1.7, -12], [-31, 1.7, -30], [-31, 1.7, -40], [-22, 1.7, -50], [26, 1.7, -56], [34, 1.7, -57], [40, 2.5, -57], [46, 2.5, -57], [0, 30, 60]]
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1000, height: 560 } })
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
await p.goto(`${base}?town=new&test&light=dusk&cam=0,1.7,48,0,1.7,40`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await p.waitForFunction(() => window.__town?.ready, null, { timeout: 60000 })
await p.evaluate(() => window.__town.ready())
const sample = () => p.evaluate(() => {
  let lights = 0
  const cam = window.__town.camera
  window.__town.scene.traverseVisible((o) => { if (o.isPointLight && o.layers.test(cam.layers)) lights++ })
  return { lights, programs: window.__town.stats.programs }
})
const rows = []
for (let i = 0; i < WALK.length; i++) {
  const [x, y, z] = WALK[i], [nx, , nz] = WALK[Math.min(i + 1, WALK.length - 1)]
  await p.evaluate((c) => window.__town.setCam(c), [x, y, z, nx === x && nz === z ? x : nx, 1.7, nx === x && nz === z ? z - 5 : nz])
  await p.waitForTimeout(1200)
  rows.push({ at: [x, z], ...(await sample()) })
}
const lights = new Set(rows.map((r) => r.lights)), programs = new Set(rows.map((r) => r.programs))
// lights must never change; a material a venue creates on first approach may add a program or two (each compiled with the same
// light count, a short one-off), recorded for the report
const ok = lights.size === 1 && Math.max(...programs) - Math.min(...programs) <= 2 && !errors.length
console.log(JSON.stringify({ ok, lightCounts: [...lights], programCounts: [...programs], errors, rows }))
await b.close()
process.exit(ok ? 0 : 1)
