// The House of Fortune visit, recorded from the app (stabilisation, 6 Dec 2026): from the street, every station (Mithu, the
// complimentary tarot card, booking and waiting), into the tarot room and the astrology room, looking round, and out.
//     node scripts/diag/fortune-visit.mjs <outDir> [baseUrl=http://localhost:5220] [--layout=suggested] [--video]
// A screenshot at each station (what the visitor sees), the camera metrics of stabilise-walk, and a video if asked.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const out = args.find((a) => !a.startsWith('-') && !a.startsWith('http')) ?? 'fortune-visit'
const base = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5220'
const layout = args.find((a) => a.startsWith('--layout='))?.split('=')[1] ?? 'current'
const video = args.includes('--video')
mkdirSync(out, { recursive: true })
const HOF = JSON.parse(readFileSync('src/world/config/houseOfFortune.json', 'utf8'))
const [cx, cz] = HOF.site.centre, r = (HOF.site.rotationYDeg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
const native = (x, z) => [cx + x * c + z * s, cz - x * s + z * c] // the venue's local frame -> where it was built
const P = Object.fromEntries(HOF.prompts.map((p) => [p.id, p.at]))

const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...(video ? { recordVideo: { dir: join(out, 'video'), size: { width: 1280, height: 720 } } } : {}) })
const page = await ctx.newPage()
const errors = []; page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(`${base}/?town=new&test=1&pose=entrance&light=twilight${layout === 'suggested' ? '&layout=suggested' : ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__nav && window.__town.toTown, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
await page.waitForTimeout(2000)
const W = async (x, z) => { const [nx, nz] = native(x, z); const p = await page.evaluate(([a, b]) => window.__town.toTown('fortune_cabin', a, b), [nx, nz]); return [p.x, p.z] }

await page.evaluate(() => {
  const N = window.__nav, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
  window.__F = {
    place(x, z, h) { N.player.x = x; N.player.z = z; N.player.heading = h },
    drive(points, timeout = 25000) {
      return new Promise((resolve) => {
        let i = 0; const t0 = performance.now(); let last = { x: N.player.x, z: N.player.z, t: t0 }, stuck = 0
        const tick = () => {
          const p = N.player, w = points[i]
          if (!w) { N.input.forward = 0; N.input.turn = 0; return resolve({ ok: true }) }
          const dx = w[0] - p.x, dz = w[1] - p.z
          if (Math.hypot(dx, dz) < 0.35) { i++; return requestAnimationFrame(tick) }
          const err = wrap(Math.atan2(dx, dz) - p.heading)
          N.input.turn = Math.max(-1, Math.min(1, err * 2.5)); N.input.forward = Math.abs(err) < 0.5 ? 1 : 0
          const now = performance.now()
          if (now - last.t > 1500) { if (Math.hypot(p.x - last.x, p.z - last.z) < 0.2) stuck++; last = { x: p.x, z: p.z, t: now } }
          if (now - t0 > timeout || stuck > 3) { N.input.forward = 0; N.input.turn = 0; return resolve({ ok: false, at: i, x: +p.x.toFixed(2), z: +p.z.toFixed(2) }) }
          requestAnimationFrame(tick)
        }
        tick()
      })
    },
    face(x, z) { return new Promise((res) => { const tick = () => { const p = N.player, e = wrap(Math.atan2(x - p.x, z - p.z) - p.heading); if (Math.abs(e) < 0.05) { N.input.turn = 0; return res() } N.input.turn = Math.max(-1, Math.min(1, e * 3)); requestAnimationFrame(tick) }; tick() }) },
    turn(dir, ms) { return new Promise((r) => { N.input.turn = dir; setTimeout(() => { N.input.turn = 0; r() }, ms) }) },
  }
  N.rec = []
})
const F = (fn, ...a) => page.evaluate(([f, a]) => window.__F[f](...a), [fn, a])
const steps = []
async function station(name, standLocal, faceLocal, via = []) {
  const [x, z] = await W(...standLocal), [fx, fz] = await W(...faceLocal)
  const pts = []; for (const v of via) pts.push(await W(...v))
  const d = await F('drive', [...pts, [x, z]])
  await F('face', fx, fz)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: join(out, `${String(steps.length).padStart(2, '0')}-${name}.jpg`), type: 'jpeg', quality: 72 })
  steps.push({ name, drive: d })
  console.log(name, JSON.stringify(d))
}
// start on the street, 9 m in front of the veranda, facing it
const [sx, sz] = await W(0, 9.5), [vx, vz] = await W(0, 3)
await F('place', sx, sz, Math.atan2(vx - sx, vz - sz))
await page.waitForTimeout(2500)
await page.screenshot({ path: join(out, '00-street-approach.jpg'), type: 'jpeg', quality: 72 })
steps.push({ name: 'street-approach' })
await station('mithu', [P.mithu_station[0], P.mithu_station[1] + 0.3], [P.mithu_station[0], 3.1])
await station('free-tarot-card', [P.free_tarot_station[0], P.free_tarot_station[1] + 0.3], [P.free_tarot_station[0], 3.1])
await station('booking-waiting', [0, 2.6], [0, 1.4])
await station('tarot-door', [P.tarot_room[0], 2.3], [P.tarot_room[0], 0], [[0, 2.7]])
await station('tarot-room', [-1.6, -0.2], [-1.6, -2.5])
await F('turn', 1, 2500); await F('turn', -1, 2500)
await station('tarot-room-exit-view', [-2.3, -0.4], [-2.3, 3])
await station('astrology-door', [P.astrology_room[0], 2.3], [P.astrology_room[0], 0], [[-2.3, 0.6], [-2.3, 2.3], [0, 2.7]])
await station('astrology-room', [1.6, -0.2], [1.6, -2.5])
await F('turn', 1, 2500); await F('turn', -1, 2500)
await station('astrology-exit-view', [2.3, -0.4], [2.3, 3])
await station('back-to-street', [0, 8], [0, 12], [[2.3, 0.6], [2.3, 2.3], [0, 2.9], [0, 5]])
const tr = await page.evaluate(() => { const r = window.__nav.rec; window.__nav.rec = null; return r })
// camera metrics (as stabilise-walk)
const dist = tr.map((f) => Math.hypot(f[5] - f[2], f[7] - f[3])), ft = tr.slice(1).map((f) => f[1]).sort((a, b) => a - b)
let zig = 0, jumps = 0
for (let i = 2; i < tr.length; i++) {
  const d1 = dist[i - 1] - dist[i - 2], d2 = dist[i] - dist[i - 1]
  if (Math.sign(d1) !== Math.sign(d2) && Math.abs(d1) > 0.02 && Math.abs(d2) > 0.02) zig++
  if (Math.max(Math.abs(d2), Math.abs(tr[i][6] - tr[i - 1][6])) > 0.15) jumps++
}
const q = (p) => ft[Math.floor(p * (ft.length - 1))]
const report = { layout, frames: tr.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), zigzags: zig, jumps, hiddenAvatarFrames: tr.reduce((n, f) => n + f[8], 0), steps, errors }
console.log(JSON.stringify({ ...report, steps: undefined }))
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1))
await ctx.close(); await browser.close()
