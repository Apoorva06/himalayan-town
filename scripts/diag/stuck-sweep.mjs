// Zero stuck spots: the town-wide sweep (7 Dec 2026). After the walkable map (0.2 m cells, the walker's own collision
// test) is baked over the whole town (suggested layout, every venue, the shops, the garden, the square's trees, the
// temple steps, the café balcony), every walkable cell is checked for a way out to the town's main area (the arrival):
// cells that have none form "pockets". Reported: the number of pockets, their size and place (largest first).
//     node scripts/diag/stuck-sweep.mjs <out.json> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const [out = 'stuck-sweep.json', base = 'http://localhost:5220'] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&pose=entrance`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__pockets, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 }).catch(() => {})
await page.waitForTimeout(2000)
await page.waitForFunction(() => window.__town.walkHelp().baked >= 1 && window.__pockets(), null, { timeout: 900000, polling: 1000 })
const r = await page.evaluate(() => {
  const p = window.__pockets()
  // name each pocket by the nearest named place, for the report
  const places = window.__town.placesNow?.() ?? []
  return { ...p, list: p.list.map((q) => ({ ...q, m2: +(q.cells * 0.04).toFixed(2) })) }
})
// a coarse map of the areas (0 blocked, 1 main, 2 pocket) for the report image
const map = await page.evaluate(() => {
  const g = window.__walkGrid(), a = window.__walkAreas?.()
  if (!a) return null
  let s = ''
  for (let k = 0; k < g.nx * g.nz; k++) { const l = a.areas.label[k]; s += l < 0 ? '0' : l === a.areas.main ? '1' : '2' }
  return { nx: g.nx, nz: g.nz, x0: g.x0, z0: g.z0, cell: g.cell, s }
})
if (map) writeFileSync(out.replace(/\.json$/, '') + '-map.json', JSON.stringify(map))
// live recovery: put the visitor in every pocket that was found (and sealed) and expect them walked out to the town's
// main area within 10 s (checked every 0.5 s, eased out over 0.35 s; generous for 1-2 fps under load), and the sealed cells to be solid to the walker
const recovery = []
for (const q of r.found ?? []) {
  const res = await page.evaluate(async ([x, z]) => {
    const P = window.__nav.player, solid = window.__sealedAt(x, z)
    P.x = x; P.z = z
    const t0 = performance.now()
    while (performance.now() - t0 < 10000) {
      await new Promise((ok) => setTimeout(ok, 100))
      const w = window.__walkAreas(), g = w.grid, i = Math.floor((P.x - g.x0) / g.cell), j = Math.floor((P.z - g.z0) / g.cell)
      if (w.areas.label[j * g.nx + i] === w.areas.main || (!window.__inPocket(P.x, P.z) && !window.__nav.blocked(P.x, P.z))) return { solid, out: true, s: +((performance.now() - t0) / 1000).toFixed(2), to: [+P.x.toFixed(2), +P.z.toFixed(2)] }
    }
    const w = window.__walkAreas(), g = w.grid, i = Math.floor((P.x - g.x0) / g.cell), j = Math.floor((P.z - g.z0) / g.cell)
    const near = []
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) near.push(w.areas.label[(j + dj) * g.nx + i + di] === w.areas.main ? 'M' : w.areas.label[(j + dj) * g.nx + i + di] < 0 ? '.' : 'p')
    return { solid, out: false, end: [+P.x.toFixed(2), +P.z.toFixed(2)], blocked: window.__nav.blocked(P.x, P.z), near: near.join('') }
  }, q.at)
  recovery.push({ at: q.at, cells: q.cells, ...res })
}
r.recovery = recovery
console.log('recovery', recovery.filter((x) => x.out).length, '/', recovery.length, 'walked out; sealed solid', recovery.filter((x) => x.solid).length)
console.log(JSON.stringify({ main: r.main, foundAndSealed: r.sealed, sealedCells: r.sealedCells, pockets: r.pockets, cells: r.cells, top: r.list.slice(0, 15) }, null, 1))
writeFileSync(out, JSON.stringify(r, null, 1))
await browser.close()
