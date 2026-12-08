// Town-wide stabilisation walkthrough (6 Dec 2026): direct in-app captures of the V04 town (?town=new), never a filmed screen.
//     node scripts/diag/stabilise-walk.mjs <outDir> [baseUrl=http://127.0.0.1:5220] [--quality=high|low] [--light=twilight] [--only=a,b] [--video]
// For each environment the visitor is driven by an autopilot through the real inputs (keyboard axes, turn rate, collisions).
// Recorded per frame: frame time, visitor pose and camera. Reported per route:
//  - frame times: p50 / p95 / p99, spikes (> 2x the median and > 33 ms), FPS;
//  - camera: zigzags (head-to-camera distance reversing by > 2 cm on consecutive frames), jumps (> 15 cm in one frame at
//    walking speed), vertical range, hidden-avatar frames;
//  - still-frame flicker: at stops, 5 screenshots 150 ms apart with nothing moving; changed-pixel fraction (snow and fire
//    excluded only by being small) and a heat map.
// Venue doors are found in the page from the town's rooms and collision world, so the script follows the live layout.
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const out = args.find((a) => !a.startsWith('-') && !a.startsWith('http')) ?? 'stabilise-walk'
const base = args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5220'
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d)
const quality = opt('quality', 'high'), light = opt('light', 'twilight'), only = opt('only', '')
const video = args.includes('--video')
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync=false'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...(video ? { recordVideo: { dir: join(out, 'video'), size: { width: 960, height: 540 } } } : {}) })
await ctx.addInitScript((q) => {
  localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: q, cameraMode: 'close' }, version: 1 }))
}, quality)
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
// the dev server may reload the page once while it prepares the fires' and the rig's modules (bonfire-town.mjs's note,
// 8 Dec 2026): tolerate that reload here too.
async function reloadSafe(fn) {
  try { return await fn() } catch (e) {
    if (!String(e).includes('Execution context was destroyed')) throw e
    await page.waitForLoadState('domcontentloaded')
    return fn()
  }
}
await page.goto(`${base}/?town=new&layout=suggested&anim=town&test=1&pose=entrance&light=${light}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await reloadSafe(() => page.waitForFunction(() => window.__town?.ready && window.__nav && window.__town.doorsWorld, null, { timeout: 600000 }))
await reloadSafe(() => page.evaluate(() => window.__town.ready()))
await reloadSafe(() => page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 })).catch(() => {})
await page.waitForTimeout(3000)
// assisted walking (default on) treats an unbaked area as walled in and stops forward input there (helpAxes'
// "boxed in" safety): wait for the walkable map to finish baking near the spawn before driving any route,
// or every route here reports a false "stuck" within the first second.
await reloadSafe(() => page.waitForFunction(() => window.__town.walkHelp?.().baked >= 1, null, { timeout: 300000, polling: 500 })).catch(() => {})

// ---------- in-page helpers ----------
await page.evaluate(() => {
  const N = window.__nav
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
  window.__S = {
    place(x, z, h) { N.player.x = x; N.player.z = z; N.player.heading = h },
    // drive through waypoints with the real inputs (turn axis, forward axis); resolves when done or stuck
    drive(points, { run = false, timeout = 30000 } = {}) {
      return new Promise((resolve) => {
        let i = 0, t0 = performance.now(), last = { x: N.player.x, z: N.player.z, t: t0 }, stuck = 0
        const tick = () => {
          const p = N.player, w = points[i]
          if (!w) { N.input.forward = 0; N.input.turn = 0; N.input.run = false; return resolve({ ok: true, stuck }) }
          const dx = w[0] - p.x, dz = w[1] - p.z, d = Math.hypot(dx, dz)
          if (d < 0.5) { i++; return requestAnimationFrame(tick) }
          const err = wrap(Math.atan2(dx, dz) - p.heading)
          N.input.turn = Math.max(-1, Math.min(1, err * 2.5))
          N.input.forward = Math.abs(err) < 0.6 ? 1 : 0
          N.input.run = run
          const now = performance.now()
          if (now - last.t > 1500) { if (Math.hypot(p.x - last.x, p.z - last.z) < 0.3) stuck++; last = { x: p.x, z: p.z, t: now } }
          if (now - t0 > timeout || stuck > 3) { N.input.forward = 0; N.input.turn = 0; N.input.run = false; return resolve({ ok: false, at: i, x: p.x, z: p.z, stuck }) }
          requestAnimationFrame(tick)
        }
        tick()
      })
    },
    turn(dir, ms) { return new Promise((r) => { N.input.turn = dir; setTimeout(() => { N.input.turn = 0; r() }, ms) }) },
    // a doorway of a room: the widest walkable run of directions from the room's centre out past its walls
    doors() {
      const out = []
      for (const r of window.__town.rooms ?? []) {
        const { x, z, hw, hd } = r.box, reach = Math.hypot(hw, hd) + 4
        const clear = []
        for (let a = 0; a < 360; a += 2) {
          const rad = (a * Math.PI) / 180, sx = Math.sin(rad), sz = Math.cos(rad)
          let ok = true
          for (let d = 0.6; d < reach; d += 0.1) if (N.blocked(x + sx * d, z + sz * d)) { ok = false; break }
          clear.push(ok)
        }
        let best = null
        for (let i = 0; i < 180; i++) {
          if (!clear[i] || clear[(i + 179) % 180]) continue
          let n = 0; while (n < 180 && clear[(i + n) % 180]) n++
          if (!best || n > best.n) best = { i, n }
        }
        if (!best) { out.push({ venue: r.venue, centre: [x, z], door: null }); continue }
        const a = (((best.i + best.n / 2) * 2) * Math.PI) / 180
        out.push({ venue: r.venue, centre: [x, z], heading: a, outside: [x + Math.sin(a) * (reach + 2), z + Math.cos(a) * (reach + 2)], reach })
      }
      return out
    },
    rec(on) { if (on) N.rec = []; else { const r = N.rec; N.rec = null; return r } },
  }
})

const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a))
function analyse(tr) {
  const ft = tr.map((f) => f[1]).slice(1).sort((a, b) => a - b)
  const q = (p) => ft[Math.min(ft.length - 1, Math.floor(p * ft.length))]
  const med = q(0.5)
  const spikes = tr.slice(1).filter((f) => f[1] > Math.max(33.4, 2 * med)).length
  const dur = (tr.at(-1)[0] - tr[0][0]) / 1000
  const dist = tr.map((f) => Math.hypot(f[5] - f[2], f[7] - f[3]))
  let zig = 0, jumps = 0, worst = 0, yMin = 99, yMax = -99, hidden = 0
  const ex = [], jx = []
  for (let i = 2; i < tr.length; i++) {
    const d1 = dist[i - 1] - dist[i - 2], d2 = dist[i] - dist[i - 1]
    if (Math.sign(d1) !== Math.sign(d2) && Math.abs(d1) > 0.02 && Math.abs(d2) > 0.02) { zig++; if (ex.length < 5) ex.push({ i, x: +tr[i][2].toFixed(2), z: +tr[i][3].toFixed(2), h: +tr[i][4].toFixed(2), d: +dist[i].toFixed(2), d1: +d1.toFixed(3), d2: +d2.toFixed(3) }) }
    // a jump: the camera moving much more than the visitor did this frame
    const step = Math.max(Math.abs(d2), Math.abs(tr[i][6] - tr[i - 1][6]))
    if (step > 0.15) { jumps++; if (jx.length < 6) jx.push({ i, x: +tr[i][2].toFixed(2), z: +tr[i][3].toFixed(2), h: +tr[i][4].toFixed(2), from: +dist[i - 1].toFixed(2), to: +dist[i].toFixed(2), y: +tr[i][6].toFixed(2) }) }
    worst = Math.max(worst, step)
  }
  for (const f of tr) { yMin = Math.min(yMin, f[6]); yMax = Math.max(yMax, f[6]); hidden += f[8] }
  return {
    frames: tr.length, seconds: +dur.toFixed(1), fps: +(tr.length / dur).toFixed(1),
    p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), p99: +q(0.99).toFixed(1), max: +ft.at(-1).toFixed(1), spikes,
    cam: { zigzags: zig, jumps, worstExtraStep: +worst.toFixed(2), dist: [+Math.min(...dist).toFixed(2), +Math.max(...dist).toFixed(2)], y: [+yMin.toFixed(2), +yMax.toFixed(2)], hiddenAvatarFrames: hidden, examples: ex, jumpExamples: jx },
  }
}

async function stillFlicker(name) {
  await page.waitForTimeout(3000) // after a teleport: let the light pool and the camera settle
  const shots = []
  for (let i = 0; i < 5; i++) { shots.push(await page.screenshot()); await page.waitForTimeout(150) }
  const raws = await Promise.all(shots.map((s) => sharp(s).resize(320, 180).raw().toBuffer()))
  const n = 320 * 180, heat = new Uint8Array(n)
  let changed = 0
  for (let k = 1; k < raws.length; k++) for (let p = 0; p < n; p++) {
    const a = raws[k - 1], b = raws[k], o = p * 3
    if (Math.abs(a[o] - b[o]) + Math.abs(a[o + 1] - b[o + 1]) + Math.abs(a[o + 2] - b[o + 2]) > 24) { heat[p]++; changed++ }
  }
  const img = Buffer.from(raws[0])
  for (let p = 0; p < n; p++) if (heat[p] >= 2) { img[p * 3] = 255; img[p * 3 + 1] = 0; img[p * 3 + 2] = 0 }
  await sharp(shots[0]).resize(640, 360).jpeg({ quality: 70 }).toFile(join(out, `${name}.jpg`))
  await sharp(img, { raw: { width: 320, height: 180, channels: 3 } }).png().toFile(join(out, `${name}-flicker.png`))
  return +((changed / (n * (raws.length - 1))) * 100).toFixed(2) // % of pixels changing between still frames
}

async function route(name, fn) {
  if (only && !only.split(',').includes(name)) return
  await page.evaluate(() => window.__S.rec(true))
  const extra = await fn()
  const tr = await page.evaluate(() => window.__S.rec(false))
  report[name] = { ...analyse(tr), ...extra }
  console.log(name, JSON.stringify({ ...report[name], cam: { ...report[name].cam, examples: undefined } }))
}

const report = { meta: { base, quality, light, date: new Date().toISOString() } }
// (doors come from the shared camera rooms below)

const S = (fn, ...a) => page.evaluate(([f, a]) => window.__S[f](...a), [fn, a])

// outdoor routes (suggested layout, the review link's)
await route('arrival-to-square', async () => { await S('place', -0.9, 50, Math.PI); return { drive: await S('drive', [[-0.6, 40], [-0.4, 28], [-0.3, 16], [0, 6]]) } })
await route('market-street-run', async () => { await S('place', -0.8, 46, Math.PI); return { drive: await S('drive', [[-0.6, 36], [-0.4, 24], [-0.3, 14]], { run: true }) } })
await route('square-look-round', async () => { await S('place', 3, 3, 0); await S('turn', 1, 3000); await S('turn', -1, 3000); return { flicker: await stillFlicker('square') } })
await route('cafe-lane-and-bridge', async () => { await S('place', 1.2, -13.5, Math.PI / 2); return { drive: await S('drive', [[12, -15], [23.3, -15.3], [27, -27.2], [30.5, -28.6], [36, -28.6], [40, -28.6]], { timeout: 60000 }) } })
const steps = await page.evaluate(async () => ({ foot: await window.__town.toTown('temple', 0, 14.5), top: await window.__town.toTown('temple', 0, 7.5) }))
await route('temple-steps', async () => { await S('place', steps.foot.x, steps.foot.z, Math.atan2(steps.top.x - steps.foot.x, steps.top.z - steps.foot.z)); return { drive: await S('drive', [[steps.top.x, steps.top.z]], { timeout: 15000 }) } })

// venues: every door the shared camera knows (outside -> inside), look round inside, come back out
const doors = await page.evaluate(() => window.__town.doorsWorld())
report.meta.doors = doors
for (const d of doors) {
  const name = `venue-${d.room}-${d.door}`.replace(':', '-')
  const heading = Math.atan2(d.inside.x - d.outside.x, d.inside.z - d.outside.z)
  await route(name, async () => {
    const back = [d.outside.x - Math.sin(heading) * 4, d.outside.z - Math.cos(heading) * 4]
    await S('place', back[0], back[1], heading)
    const outFlicker = await stillFlicker(`${name}-0-outside`)
    const din = await S('drive', [[d.outside.x, d.outside.z], [d.inside.x, d.inside.z], [d.inside.x + Math.sin(heading) * 1.2, d.inside.z + Math.cos(heading) * 1.2]], { timeout: 25000 })
    const inFlicker = await stillFlicker(`${name}-1-inside`)
    await S('turn', 1, 2800); await S('turn', -1, 2800)
    const out = await S('drive', [[d.inside.x, d.inside.z], [d.outside.x, d.outside.z], back], { timeout: 25000 })
    return { in: din, out, flickerOutside: outFlicker, flickerInside: inFlicker }
  })
}
report.meta.errors = errors
writeFileSync(join(out, `report-${quality}.json`), JSON.stringify(report, null, 1))
await ctx.close()
await browser.close()
