// Town-wide vegetation (8 Dec 2026), terrain B, laptop GPU through ANGLE:
//   node scripts/shoot-vegetation.mjs [baseUrl] [--walk] [--shots=a,b]
// Writes docs/renders/landscape/vegetation/{after,before,pair}/<view>_<light>.png (before = &veg=0: the old cone forest) and
// walk/NNN.png (arrival → street → square → each venue → the trails). Cameras: metres above the ground under them; venue approaches are computed from the layout.
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5212/'
const OUT = 'docs/renders/landscape/vegetation'
for (const d of ['after', 'before', 'pair', 'walk']) mkdirSync(`${OUT}/${d}`, { recursive: true })
const lb = JSON.parse(readFileSync('src/world/config/townBuildings.proposal.json', 'utf8')).buildings
const at = (id) => lb.find((b) => b.id === id)
/** d metres out from a building's front, eye height, looking at its front door height. */
function front(id, d = 11, side = 1.5) {
  const b = at(id), r = b.rotationY * Math.PI / 180, fx = Math.sin(r), fz = Math.cos(r)
  return [b.x + fx * (b.footprint.d / 2 + d) + fz * side, 1.65, b.z + fz * (b.footprint.d / 2 + d) - fx * side, b.x + fx * b.footprint.d / 2, 2.0, b.z + fz * b.footprint.d / 2]
}
const ROADS = {
  'road_1_artisan_street': [-2.6, 1.65, 43.5, 2.5, 1.2, 18],
  'road_2_square': [-9.0, 1.7, 9.0, 6.0, 1.6, -6.0],
  'road_3_lane_whispering_garden': [1.0, 1.65, -13.5, -4.8, 1.4, -27.6],
  'road_4_cafe_lane': [3.0, 1.65, -11.0, 18.5, 1.6, -21.0],
  'road_5_trail_bonfire': [-27.0, 1.65, -36.5, -24.0, 1.0, -51.5],
  'road_6_hidden_trail': [-16.0, 1.65, -58.6, 4.0, 1.6, -59.2],
  'road_7_temple_steps': [29.0, 2.4, -54.8, 35.0, 0.6, -59.6],
  'road_8_log_bridge': [36.6, 1.8, -40.6, 39.3, 0.4, -46.0],
}
const VENUES = {
  'venue_chitthi_ghar': front('chitthi_ghar'), 'venue_house_of_fortune': front('fortune_cabin'), 'venue_mountain_table': front('mountain_table', 12),
  'venue_international_cafe': front('international_cafe', 10), 'venue_bookshop': front('bookshop', 9), 'venue_kashmiri_hall': front('kashmiri_hall', 12),
  'venue_whispering_garden': [-1.0, 1.7, -24.5, -1.6, 1.0, -36.0], 'venue_temple': front('temple', 6, 0),
}
const OVERVIEW = { 'overview_aerial': [46, 40, 74, 2, 0, -22], 'overview_aerial_west': [-60, 45, 30, 0, 0, -30], 'overview_aerial_north': [10, 50, -110, 0, 0, 0] }
const ALL = { ...ROADS, ...VENUES, ...OVERVIEW }
const PICK = process.argv.find((a) => a.startsWith('--shots='))?.slice(8).split(',')
const want = (n) => !PICK || PICK.some((k) => n.startsWith(k))
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
// --low: the low quality tier (settings store), for the ground shader's cost on the low tier (NG_LOW)
const LOW = process.argv.includes('--low')
if (LOW) await page.addInitScript(() => { try { const k = 'himalayan-town-settings'; const v = JSON.parse(localStorage.getItem(k) ?? '{}'); localStorage.setItem(k, JSON.stringify({ ...v, state: { ...(v.state ?? {}), quality: 'low' } })) } catch { /* default tier */ } })
page.on('pageerror', (e) => errors.push(String(e)))
async function open(q, light = 'dusk') {
  await page.goto(`${base}?town=new&test&light=${light}&layout=suggested&terrain=1&terrainVariant=B&street=1${q}&cam=0,40,40,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 180000 })
  await page.waitForFunction(() => window.__town?.ready && window.__terrain, null, { timeout: 180000 })
  await page.evaluate(() => window.__town.ready())
  await page.waitForFunction(() => window.__street?.status === 'loaded', null, { timeout: 240000 }).catch(() => {})
  await page.waitForTimeout(2500)
}
async function place(v) {
  await page.evaluate((v) => { const gy = window.__terrain.groundY; const [x, y, z, tx, ty, tz] = v; window.__town.setCam([x, y + gy(x, z), z, tx, ty + gy(tx, tz), tz]) }, v)
}
const probe = () => page.evaluate(() => ({ fps: Math.round(window.__town.stats.fps), calls: window.__town.stats.calls, triangles: window.__town.stats.triangles }))
if (process.argv.includes('--perf')) {
  const out = {}, views = ['road_1_artisan_street', 'road_2_square', 'venue_international_cafe', 'overview_elevated']
  for (const round of [1, 2]) for (const [tag, q] of [['before', '&ground=old'], ['after', '']]) {
    await open(q)
    for (const n of views) { await place(ALL[n]); await page.waitForTimeout(3500); (out[n] ??= {})[`${tag}${round}`] = await probe() }
  }
  writeFileSync(`${OUT}/perf${LOW ? '-low' : ''}.json`, JSON.stringify(out, null, 1))
  console.log(JSON.stringify(out))
} else if (process.argv.includes('--walk')) {
  // a continuous walk: arrival → square → every venue's front, routed over the town's own walking map (the same rules)
  await open('')
  // each venue's front a few metres out (a walkable spot on its approach; inside a venue's own colliders A* finds nothing)
  const stops = [[-0.9, 54], [-1.0, 32], [0, 6], ...['chitthi_ghar', 'fortune_cabin', 'bookshop', 'kashmiri_hall'].map((id) => { const f = front(id, 3.2, 0); return [f[0], f[2]] }), [-26.0, -45.0], [-10.0, -58.8], [20.0, -58.5], ...['temple', 'international_cafe', 'mountain_table'].map((id) => { const f = front(id, 3.2, 0); return [f[0], f[2]] })]
  const route = await page.evaluate(async (stops) => {
    const nav = await import('/src/nav/navGrid.ts'), astar = await import('/src/nav/astar.ts'), col = await import('/src/physics/collision.ts')
    const g = nav.createNavGrid({ minX: -62, maxX: 62, minZ: -95, maxZ: 60 }, 0.4)
    while (!nav.bakeSome(g, col.blocked, 1e9)) { /* bake */ }
    const pts = [], fails = []
    for (let i = 1; i < stops.length; i++) {
      const a = nav.nearestWalkable(g, stops[i - 1][0], stops[i - 1][1], 4), b = nav.nearestWalkable(g, stops[i][0], stops[i][1], 4)
      const from = a ? nav.centreOf(g, a[0], a[1]) : stops[i - 1], to = b ? nav.centreOf(g, b[0], b[1]) : stops[i]
      const p = astar.findPath(g, from, to)
      if (p) pts.push(...p); else { fails.push(i); pts.push(stops[i]) }
    }
    return { pts, fails }
  }, stops)
  console.log(`legs that fell back: ${JSON.stringify(route.fails)}`)
  route.pts.splice(0, 0)
  let k = 0, last = null
  // densify: A* gives turning points; walk between them every 0.8 m
  const R = []
  route.pts.forEach((p, i) => {
    if (i === 0) { R.push(p); return }
    const q = route.pts[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 0.8))
    for (let k = 1; k <= n; k++) R.push([q[0] + (p[0] - q[0]) * k / n, q[1] + (p[1] - q[1]) * k / n])
  })
  for (let i = 0; i < R.length; i++) {
    const p = R[i]
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.6) continue
    const q = R[Math.min(R.length - 1, i + 8)]
    await place([p[0], 1.7, p[1], q[0], 1.5, q[1]])
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${OUT}/walk/${String(k++).padStart(3, '0')}.png` })
    last = p
  }
  console.log(`walk: ${k} frames, route ${R.length} points`)
} else {
  for (const light of ['dusk', 'night']) {
    await open('', light)
    for (const [n, v] of Object.entries(ALL)) { if (!want(n)) continue; await place(v); await page.waitForTimeout(2400); await page.screenshot({ path: `${OUT}/after/${n}_${light}.png` }) }
  }
  await open('&veg=0', 'dusk')
  for (const [n, v] of Object.entries({ ...ROADS, ...OVERVIEW })) { if (!want(n)) continue; await place(v); await page.waitForTimeout(2400); await page.screenshot({ path: `${OUT}/before/${n}_dusk.png` }) }
  const pair = await browser.newPage({ viewport: { width: 2 * 960 + 12, height: 540 + 44 } })
  for (const n of Object.keys({ ...ROADS, ...OVERVIEW })) {
    if (!want(n)) continue
    const img = (v) => `data:image/png;base64,${readFileSync(`${OUT}/${v}/${n}_dusk.png`).toString('base64')}`
    await pair.setContent(`<html><body style="margin:0;background:#15131f;font:18px Georgia,serif;color:#f3e9d8"><div style="display:flex;gap:12px">
      <figure style="margin:0"><img src="${img('before')}" width="960" height="540"><figcaption style="padding:8px 12px">Before (old cone trees)</figcaption></figure>
      <figure style="margin:0"><img src="${img('after')}" width="960" height="540"><figcaption style="padding:8px 12px">After: town-wide library vegetation · ${n.replace(/_/g, ' ')}</figcaption></figure></div></body></html>`)
    await pair.waitForTimeout(150)
    await pair.screenshot({ path: `${OUT}/pair/${n}_dusk.png` })
  }
}
console.log(errors.length ? `page errors: ${[...new Set(errors)].join(' | ')}` : 'no page errors')
await browser.close()
