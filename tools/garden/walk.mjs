// Automated walk through the Whispering Garden (pass 2 navigation proof), modelled on scripts/diag/stabilise-walk.mjs.
//
//   node tools/garden/walk.mjs [outDir=docs/renders/whispering-garden/walk] [--angithi=0|1] [--video] [--frames]
//
// The visitor is driven by an autopilot through the real movement inputs (forward and turn axes into the shared
// stepMotion / slideMove / collision world), never teleported between stops. Route: in by the east entrance, the loop in
// front of every seat (each listener seat visited: walk to the spot 0.6 m in front of it), the storyteller's chair, the
// angithi seats (when on), out west, the whole perimeter walk round the back, and back in. Reported:
//  - stalls: >= 0.4 s with the autopilot pushing forward but the visitor moving < 25% of the requested distance;
//  - unreachable targets (not reached within 25 s);
//  - frame times p50 / p95, fps; distance walked; time.
// --frames saves a frame every 0.5 s (a continuous walkthrough strip); --video records a webm of the whole walk.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const out = args.find((a) => !a.startsWith('-')) ?? 'docs/renders/whispering-garden/walk'
const angithi = (args.find((a) => a.startsWith('--angithi='))?.split('=')[1] ?? '1') !== '0'
const video = args.includes('--video'), frames = args.includes('--frames')
const URL = process.env.GARDEN_URL ?? 'http://localhost:5208/'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist', '--window-position=0,0'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...(video ? { recordVideo: { dir: join(out, 'video'), size: { width: 1280, height: 720 } } } : {}) })
const page = await ctx.newPage()
page.setDefaultTimeout(240000)
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(`${URL}?venue=garden&clean=1&time=evening&angithi=${angithi ? 1 : 0}`)
await page.waitForFunction(() => window.__garden?.ready === true && window.__gardenNav)
await page.waitForTimeout(1500)

// targets: the route's waypoints with the seats, the chair and the angithi seats spliced in where they belong
const T = await page.evaluate(() => window.__gardenNav.targets())
const front = (a, d = 0.65) => [a.x + Math.sin(a.facing) * d, a.z + Math.cos(a.facing) * d]
const plan = []
const add = (p, label, tol = 0.35) => plan.push({ x: p[0], z: p[1], label, tol })
const [east, inner, eastLink, west, arc] = T.route
add(east[0], 'east entrance'); add(east[1], 'east path')
// the inner loop: visit every listener seat front in seat order (east to west), then the chair and the angithi
const seats = [...T.seats].sort((a, b) => Math.atan2(b.x - 0.3, b.z + 1.7) - Math.atan2(a.x - 0.3, a.z + 1.7))
// as a person does: step back into the open circle (1.4 m in front of the seat), then up to it (0.6 m)
for (const s of seats) { add(front(s, 1.4), `towards ${s.id}`, 0.5); add(front(s), `seat ${s.id}`, 0.45) }
add(front(T.chair, 0.75), 'storyteller chair', 0.45)
// the angithi's seats face the fire: walk up to them from the side away from it
for (const s of T.angithi) add(front(s, -0.6), `angithi ${s.id}`, 0.45)
for (const p of inner.slice(-5)) add(p, 'west loop')
for (const p of arc.slice().reverse().filter((_, i) => i % 4 === 0)) add(p, 'perimeter')
for (const p of eastLink.slice(1)) add(p, 'east link')
add(west[2], 'west entrance (corner)'); add(west[1], 'west path'); add(west[0], 'west entrance')

await page.evaluate(([x, z]) => window.__gardenNav.teleport(x, z, Math.PI), east[0])
const log = { stalls: [], unreachable: [], reached: [], frameMs: [], walked: 0 }
let shot = 0, lastShot = 0, t0 = Date.now()
// a walker finds their way round things as a person would: a shortest path on a 15 cm grid over the SHARED blocked() test
// (in the page), then the autopilot follows it; the path never changes what is walkable
async function pathTo(tgt) {
  return page.evaluate(([tx, tz]) => {
    const N = window.__gardenNav, p = N.pose(), step = 0.15, x0 = -15, z0 = -17, nx = 200, nz = 150
    const id = (i, j) => j * nx + i, cell = (x, z) => [Math.round((x - x0) / step), Math.round((z - z0) / step)]
    const free = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && !N.blocked(x0 + i * step, z0 + j * step)
    const [si, sj] = cell(p.x, p.z), [ti, tj] = cell(tx, tz)
    const prev = new Int32Array(nx * nz).fill(-1), q = [id(si, sj)]; prev[id(si, sj)] = id(si, sj)
    let found = -1
    for (let h = 0; h < q.length; h++) {
      const c = q[h], i = c % nx, j = (c / nx) | 0
      if (Math.abs(i - ti) <= 1 && Math.abs(j - tj) <= 1) { found = c; break }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ii = i + di, jj = j + dj, k = id(ii, jj)
        // no corner cutting: a diagonal step needs both of its sides free too
        if (free(ii, jj) && (di === 0 || dj === 0 || (free(i + di, j) && free(i, j + dj))) && prev[k] < 0) { prev[k] = c; q.push(k) }
      }
    }
    if (found < 0) return null
    const pts = []
    for (let c = found; c !== prev[c]; c = prev[c]) pts.push([x0 + (c % nx) * step, z0 + ((c / nx) | 0) * step])
    pts.reverse()
    return pts.filter((_, k) => k % 4 === 3 || k === pts.length - 1)
  }, [tgt.x, tgt.z])
}
const closed = []
for (const tgt of plan) {
  // a route point under the proposed angithi is closed while it is on (recorded, not counted as a failure)
  // (a seat's own spot may touch its stone or bench: walked up to within the tolerance, never skipped)
  if (!/^(seat|angithi) /.test(tgt.label) && await page.evaluate(([x, z]) => window.__gardenNav.blocked(x, z), [tgt.x, tgt.z])) { closed.push(tgt.label); continue }
  const route = (await pathTo(tgt)) ?? []
  for (const w of route.slice(0, -1)) await follow({ x: w[0], z: w[1], label: tgt.label, tol: 0.3, via: true })
  await follow(tgt)
}
async function follow(tgt) {
  const start = Date.now()
  let stallSince = null, prev = null
  for (;;) {
    const p = await page.evaluate(() => window.__gardenNav.pose())
    if (prev) log.walked += Math.hypot(p.x - prev.x, p.z - prev.z)
    prev = p
    const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz)
    if (d < tgt.tol) { if (!tgt.via) log.reached.push({ label: tgt.label, s: (Date.now() - start) / 1000 }); break }
    if (Date.now() - start > (tgt.via ? 8000 : 25000)) { if (!tgt.via) log.unreachable.push({ label: tgt.label, at: [p.x, p.z], left: d }); break }
    const want = Math.atan2(dx, dz), err = Math.atan2(Math.sin(want - p.heading), Math.cos(want - p.heading))
    const turn = Math.max(-1, Math.min(1, err * 2.2)), forward = Math.abs(err) > 1.2 ? 0.15 : Math.min(1, 0.35 + d)
    await page.evaluate(([f, t]) => window.__gardenNav.drive(f, t), [forward, turn])
    // a stall: pushing forward, hardly moving
    if (forward > 0.3 && p.wanted > 0.004 && p.moved < p.wanted * 0.25) {
      stallSince ??= Date.now()
      if (Date.now() - stallSince > 400) { log.stalls.push({ label: tgt.label, at: [+p.x.toFixed(2), +p.z.toFixed(2)] }); stallSince = null }
    } else stallSince = null
    if (frames && Date.now() - lastShot > 500) { lastShot = Date.now(); await page.screenshot({ path: join(out, `f${String(shot++).padStart(4, '0')}.jpg`), quality: 70 }) }
    await page.waitForTimeout(30)
  }
}
await page.evaluate(() => window.__gardenNav.stop())
const fps = await page.evaluate(() => window.__garden.fps)
const report = { date: new Date().toISOString(), angithi, targets: plan.length - closed.length, closedByAngithi: closed, reached: log.reached.length, unreachable: log.unreachable,
  stalls: log.stalls, walkedMetres: +log.walked.toFixed(1), seconds: +((Date.now() - t0) / 1000).toFixed(1), fps, frames: shot, errors: [...new Set(errors)].slice(0, 5) }
writeFileSync(join(out, `walk-angithi-${angithi ? 'on' : 'off'}.json`), JSON.stringify({ ...report, log: log.reached }, null, 1))
console.log(JSON.stringify(report, null, 1))
await ctx.close()
await browser.close()
