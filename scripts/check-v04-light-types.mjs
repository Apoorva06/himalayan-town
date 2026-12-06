// V04 light census (dev server): every light object in the town scene by type, and how many three.js actually renders
// (visible all the way up and on the camera's layers). The light director keeps a fixed pool of 5 real point lights; the
// venues' own point lights stay in the scene as data (layers off). Spots: the square, inside The Mountain Table, inside the
// House of Fortune.
//   node scripts/check-v04-light-types.mjs [baseUrl] [--suggested]
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const SUG = process.argv.includes('--suggested')
const lb = JSON.parse(readFileSync(`src/world/config/${SUG ? 'townBuildings.proposal.json' : 'townBuildings.json'}`, 'utf8')).buildings
const at = (id) => lb.find((b) => b.id === id)
const inside = (id, back = 1.2) => { const b = at(id); const r = b.rotationY * Math.PI / 180; return [b.x + Math.sin(r) * back, 1.6, b.z + Math.cos(r) * back, b.x - Math.sin(r) * 3, 1.5, b.z - Math.cos(r) * 3] }
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1000, height: 560 } })
await p.goto(`${base}?town=new&test&light=dusk${SUG ? '&layout=suggested' : ''}&cam=0,30,60,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await p.waitForFunction(() => window.__town?.ready, null, { timeout: 90000 })
await p.evaluate(() => window.__town.ready())
const census = () => p.evaluate(() => {
  const cam = window.__town.camera, out = {}, owners = {}
  window.__town.scene.traverse((o) => {
    if (!o.isLight) return
    const t = o.type
    out[t] ??= { inScene: 0, rendered: 0, pool: 0 }
    out[t].inScene++
    if (o.userData.pool) out[t].pool++
    let vis = true
    for (let n = o; n; n = n.parent) if (!n.visible) vis = false
    if (vis && o.layers.test(cam.layers)) out[t].rendered++
    if (o.isPointLight && !o.userData.pool) {
      let owner = 'town'
      for (let n = o.parent; n; n = n.parent) if (n.name?.startsWith('venue-')) { owner = n.name.slice(6); break }
      if (owner === 'town') for (let n = o.parent; n; n = n.parent) if (n.name && n.name !== 'town') { owner = n.name; break }
      owners[owner] = (owners[owner] ?? 0) + 1
    }
  })
  const info = window.__town.gl.info
  return { byType: out, sourceOwners: owners, programs: info.programs?.length ?? 0 }
})
const res = {}
for (const [name, cam] of Object.entries({ square: [-7, 3.2, 9, 10, 2.6, -6], mountain_table_inside: inside('mountain_table'), house_of_fortune_inside: inside('fortune_cabin') })) {
  await p.evaluate((c) => window.__town.setCam(c), cam)
  await p.waitForTimeout(2500)
  res[name] = await census()
}
console.log(JSON.stringify(res, null, 1))
await b.close()
