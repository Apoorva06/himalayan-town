// V04 rev 2 venue checks (dev server, ?layout=suggested): the House of Fortune's far version swaps in beyond 28 m and out
// again close up, and Chitthi Ghar's four interior lights stay light-pool sources while its interior is culled (24 m);
// the rendered point-light count stays the same throughout. Writes close/far shots of both to docs/renders/v04/rev2/.
//   node scripts/check-v04-venue-swaps.mjs [baseUrl]
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const lb = JSON.parse(readFileSync('src/world/config/townBuildings.proposal.json', 'utf8')).buildings
const at = (id) => lb.find((b) => b.id === id)
const front = (id, d, h = 1.8) => { const b = at(id), r = b.rotationY * Math.PI / 180; return [b.x + Math.sin(r) * d, h, b.z + Math.cos(r) * d, b.x, 2.2, b.z] }
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1000, height: 560 } })
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
await p.goto(`${base}?town=new&test&light=dusk&layout=suggested&cam=0,30,60,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await p.waitForFunction(() => window.__town?.ready, null, { timeout: 90000 })
await p.evaluate(() => window.__town.ready())
const sample = () => p.evaluate(() => {
  const s = window.__town.scene, cam = window.__town.camera
  let lights = 0
  s.traverseVisible((o) => { if (o.isPointLight && o.layers.test(cam.layers)) lights++ })
  const fortune = s.getObjectByName('venue-fortune_cabin')
  const far = fortune?.getObjectByName('far')
  const cg = s.getObjectByName('venue-chitthi_ghar')
  const cgLights = []
  cg?.traverse((o) => { if (o.isPointLight) { let vis = true; for (let n = o; n; n = n.parent) if (!n.visible) vis = false; cgLights.push({ always: !!o.userData.alwaysSource, visible: vis }) } })
  return { lights, programs: window.__town.stats.programs, fortuneFar: far ? far.visible : null, chitthiLights: cgLights }
})
const rows = {}
for (const [name, cam] of Object.entries({ fortune_far_45m: front('fortune_cabin', 45, 4), fortune_close_12m: front('fortune_cabin', 12), fortune_far_again_40m: front('fortune_cabin', 40, 4),
  chitthi_far_35m: front('chitthi_ghar', 35, 4), chitthi_close_9m: front('chitthi_ghar', 9) })) {
  await p.evaluate((c) => window.__town.setCam(c), cam)
  await p.waitForTimeout(2500)
  rows[name] = await sample()
  await p.screenshot({ path: `docs/renders/v04/rev2/check_${name}.png` })
}
const lightCounts = new Set(Object.values(rows).map((r) => r.lights))
const ok = rows.fortune_far_45m.fortuneFar === true && rows.fortune_close_12m.fortuneFar === false && rows.fortune_far_again_40m.fortuneFar === true
  && rows.chitthi_far_35m.chitthiLights.length === 4 && rows.chitthi_far_35m.chitthiLights.every((l) => l.always) && lightCounts.size === 1 && !errors.length
console.log(JSON.stringify({ ok, lightCounts: [...lightCounts], rows, errors }, null, 1))
await b.close()
process.exit(ok ? 0 : 1)
