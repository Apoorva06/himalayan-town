// V04 light-count walk test: the number of point lights three.js renders (and so the number of compiled shader programs)
// must never change while the visitor moves through the town (venue interiors, culling, LOD, lantern pool).
//   node scripts/check-v04-lights.mjs [baseUrl] [--suggested]
// --suggested walks layout revision 2 (?layout=suggested) along its own ground, then switches to the current town and back.
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const SUGGESTED = process.argv.includes('--suggested')
// a walk from the gate up the artisan street, past Chitthi Ghar, into the square, The Mountain Table, the café, the Kashmiri
// courtyard and hall, the bonfire, the stargazing terrace and into the temple
const WALK = [[0, 1.7, 48], [3, 1.7, 40], [5, 1.7, 37.5], [7, 1.7, 37], [2, 1.7, 30], [-6, 1.7, 25], [-11.5, 1.7, 25], [0, 1.7, 15], [-2, 1.7, 2], [8, 1.7, 9], [12, 1.7, 10],
  [14, 1.7, 10], [10, 1.7, -8], [20, 1.7, -20], [25, 1.7, -22], [-10, 1.7, -12], [-31, 1.7, -30], [-31, 1.7, -40], [-22, 1.7, -50], [26, 1.7, -56], [34, 1.7, -57], [40, 2.5, -57], [46, 2.5, -57], [0, 30, 60]]
if (SUGGESTED) {
  // revision 2: gate, street, square, Chitthi Ghar, the wishing tree, The Mountain Table, the café, the Whispering Garden, the
  // Kashmiri hall (in), the bonfire hamlet, the spring, the stars, the temple and the top-trail hamlet
  const g = JSON.parse(readFileSync('src/world/config/townGround.proposal.json', 'utf8'))
  const lb = JSON.parse(readFileSync('src/world/config/townBuildings.proposal.json', 'utf8')).buildings
  const at = (id) => lb.find((b) => b.id === id), area = (n) => g.areas.find((a) => a.name === n).centre
  const street = g.paths.find((p) => p.name === 'Artisan street').points
  const door = (id, d) => { const b = at(id), r = b.rotationY * Math.PI / 180; return [b.x + Math.sin(r) * d, b.z + Math.cos(r) * d] }
  const pts = [...street.filter((_, i) => i % 8 === 0), [0, 6], door('chitthi_ghar', 7), [g.wishingTree.slot.x - 4, g.wishingTree.slot.z + 3], door('mountain_table', 7), door('mountain_table', 2),
    door('international_cafe', 9), door('international_cafe', 5), g.whisperingGarden.centre, door('kashmiri_hall', 8), [at('kashmiri_hall').x, at('kashmiri_hall').z],
    area('Forest bonfire'), [at('gallery_house_1').x + 2, at('gallery_house_1').z + 9], area('Secret spring'), area('Stargazing terrace'), door('temple', 15), door('temple', 6),
    [at('gallery_house_2').x, at('gallery_house_2').z + 10]]
  WALK.length = 0
  for (const [x, z] of pts) WALK.push([x, 1.7, z])
  WALK.push([0, 30, 60])
}
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1000, height: 560 } })
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
await p.goto(`${base}?town=new&test&light=dusk${SUGGESTED ? '&layout=suggested' : ''}&cam=0,1.7,48,0,1.7,40`, { waitUntil: 'domcontentloaded', timeout: 120000 })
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
if (SUGGESTED) {
  // switching the arrangement (and its ground) at run time keeps the light count
  for (const v of ['current', 'suggested']) {
    await p.evaluate((v) => window.__town.store.getState().setVariant(v), v)
    await p.waitForTimeout(2500)
    rows.push({ at: `switch:${v}`, ...(await sample()) })
  }
}
const lights = new Set(rows.map((r) => r.lights)), programs = new Set(rows.map((r) => r.programs))
// lights must never change; a material a venue creates on first approach may add a program or two (each compiled with the same
// light count, a short one-off), recorded for the report
const ok = lights.size === 1 && Math.max(...programs) - Math.min(...programs) <= 2 && !errors.length
console.log(JSON.stringify({ ok, lightCounts: [...lights], programCounts: [...programs], errors, rows }))
await b.close()
process.exit(ok ? 0 : 1)
