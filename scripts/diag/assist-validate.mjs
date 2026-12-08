// Assisted walking, town-wide validation (7 Dec 2026), suggested layout, assisted walking on by default:
//  1. click-to-walk from the arrival to every venue door (outside, then inside) and to every prompt station;
//  2. road help: hold W only on four roads (artisan street, square -> café, the scenic lane, the little side lane);
//  3. the walkable-map bake with the CPU slowed 4x (a phone proxy).
//     node scripts/diag/assist-validate.mjs <outDir> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const [out = 'assist-validate', base = 'http://localhost:5220'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const ground = JSON.parse(readFileSync('src/world/config/townGround.proposal.json', 'utf8'))
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const report = { routes: [], roads: {}, bake: {} }

// the dev server may reload the page once while it prepares the fires' and the rig's modules (bonfire-town.mjs's note,
// 8 Dec 2026): tolerate that reload here too, since this script now loads the same bundle.
async function waitReload(page, fn, opts) {
  try { return await page.waitForFunction(fn, null, opts) } catch (e) {
    if (!String(e).includes('Execution context was destroyed')) throw e
    await page.waitForLoadState('domcontentloaded')
    return page.waitForFunction(fn, null, opts)
  }
}
async function open(throttle = 1) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  if (throttle > 1) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }) }
  const t0 = Date.now()
  await page.goto(`${base}/?town=new&layout=suggested&test=1&pose=entrance&light=twilight`, { waitUntil: 'domcontentloaded', timeout: 300000 })
  await waitReload(page, () => window.__town?.ready && window.__nav && window.__town.doorsWorld, { timeout: 600000 })
  await page.evaluate(() => window.__town.ready())
  const revealed = (Date.now() - t0) / 1000
  const nearMap = await waitReload(page, () => window.__town.walkHelp().baked >= 0.25, { timeout: 600000, polling: 500 }).then(() => (Date.now() - t0) / 1000)
  // the far venues arrive after the reveal and the map is baked again over them: wait for both
  await waitReload(page, () => window.__town.store.getState().distantPending === 0, { timeout: 600000, polling: 500 })
  await page.waitForTimeout(1500)
  await waitReload(page, () => window.__town.walkHelp().baked >= 1, { timeout: 600000, polling: 500 })
  page.__nearMap = nearMap
  return { page, revealed, nearMap, bakedAt: (Date.now() - t0) / 1000 }
}

// 3. the bake on a slowed CPU first (a fresh page; SKIP4X=1 skips it)
if (!process.env.SKIP4X) {
  const { page, revealed, nearMap, bakedAt } = await open(4)
  report.bake.cpu4x = { revealedS: revealed, nearestQuarterOfMapS: nearMap, mapReadyS: bakedAt, bakeCpuMs: Math.round((await page.evaluate(() => window.__town.walkHelp())).bakeMs) }
  console.log('bake 4x', JSON.stringify(report.bake.cpu4x))
  await page.context().close()
}
const { page, revealed, nearMap, bakedAt } = await open(1)
report.bake.cpu1x = { revealedS: revealed, nearestQuarterOfMapS: nearMap, mapReadyS: bakedAt, bakeCpuMs: Math.round((await page.evaluate(() => window.__town.walkHelp())).bakeMs) }
console.log('bake 1x', JSON.stringify(report.bake.cpu1x))

const place = (x, z, h) => page.evaluate(([x, z, h]) => { const N = window.__nav; N.player.x = x; N.player.z = z; N.player.heading = h }, [x, z, h])
async function walkTo(name, x, z, timeout = 90000) {
  const ok = await page.evaluate(([x, z]) => window.__walkTo(x, z), [x, z])
  const t0 = Date.now()
  if (ok) await page.waitForFunction(([x, z]) => { const p = window.__nav.player; return Math.hypot(p.x - x, p.z - z) < 0.9 && window.__town.walkHelp().route === 0 }, [x, z], { timeout, polling: 250 }).catch(() => {})
  const p = await page.evaluate(() => ({ ...window.__nav.player }))
  const r = { name, routeFound: ok, arrived: Math.hypot(p.x - x, p.z - z) < 0.9, miss: +Math.hypot(p.x - x, p.z - z).toFixed(2), seconds: (Date.now() - t0) / 1000, pathMs: +(await page.evaluate(() => window.__town.walkHelp().lastPathMs)).toFixed(1) }
  report.routes.push(r); console.log('walk', JSON.stringify(r))
  return r
}
// 1. doors and stations, each venue from the arrival
const doors = await page.evaluate(() => window.__town.doorsWorld())
const prompts = await page.evaluate(() => window.__promptsNow?.() ?? [])
for (const d of doors.filter((q) => !process.env.ONLY || process.env.ONLY.split(',').some((o) => `${q.room}/${q.door}`.includes(o)))) {
  await place(0, 46, Math.PI)
  await walkTo(`${d.room}/${d.door}: outside`, d.outside.x, d.outside.z)
  await walkTo(`${d.room}/${d.door}: inside`, d.inside.x, d.inside.z, 30000)
  await page.screenshot({ path: join(out, `door-${d.room}-${d.door}.jpg`), type: 'jpeg', quality: 60 })
}
for (const p of process.env.ONLY ? [] : prompts) { await place(0, 46, Math.PI); await walkTo(`station ${p.id}`, p.x, p.z) }
// 2. road help: hold W only, from a point 3 m into each road, facing along it, for 9 s
const roads = ['Artisan street', 'Café lane (square to the International café)', 'Scenic lane', 'Little side lane']
for (const name of process.env.ONLY ? [] : roads) {
  const path = ground.paths.find((p) => p.name === name)
  if (!path) { report.roads[name] = 'not found'; continue }
  const pts = path.points, [ax, az] = pts[1], [bx, bz] = pts[Math.min(5, pts.length - 1)]
  const off = (x, z) => { let b = 1e9; for (let i = 1; i < pts.length; i++) { const [px, pz] = pts[i - 1], [qx, qz] = pts[i], dx = qx - px, dz = qz - pz, l = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - px) * dx + (z - pz) * dz) / l)); b = Math.min(b, Math.hypot(x - px - dx * t, z - pz - dz * t)) } return b }
  await place(ax, az, Math.atan2(bx - ax, bz - az))
  await page.evaluate(() => { window.__nav.rec = [] })
  await page.waitForTimeout(800)
  await page.keyboard.down('w'); await page.waitForTimeout(9000); await page.keyboard.up('w')
  const tr = await page.evaluate(() => { const r = window.__nav.rec; window.__nav.rec = null; return r })
  const offs = tr.map((f) => off(f[2], f[3]))
  report.roads[name] = { width: path.width, onRoadPct: +(100 * offs.filter((d) => d < path.width / 2).length / offs.length).toFixed(1), maxOff: +Math.max(...offs).toFixed(2), metres: +Math.hypot(tr.at(-1)[2] - tr[0][2], tr.at(-1)[3] - tr[0][3]).toFixed(1) }
  console.log('road', name, JSON.stringify(report.roads[name]))
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1))
await browser.close()
