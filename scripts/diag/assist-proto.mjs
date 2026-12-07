// Assisted-walking prototype check (6 Dec 2026): the artisan street with and without road help (holding forward only),
// then click-to-walk from the street to every House of Fortune station, with real mouse clicks on the canvas.
//     node scripts/diag/assist-proto.mjs <outDir> [baseUrl=http://localhost:5220] [--video]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const args = process.argv.slice(2)
const out = args.find((a) => !a.startsWith('-') && !a.startsWith('http')) ?? 'assist-proto'
const base = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5220'
mkdirSync(out, { recursive: true })
const HOF = JSON.parse(readFileSync('src/world/config/houseOfFortune.json', 'utf8'))
const [cx, cz] = HOF.site.centre, r = (HOF.site.rotationYDeg * Math.PI) / 180
const native = (x, z) => [cx + x * Math.cos(r) + z * Math.sin(r), cz - x * Math.sin(r) + z * Math.cos(r)]
const ground = JSON.parse(readFileSync('src/world/config/townGround.proposal.json', 'utf8'))
const street = ground.paths.find((p) => p.kind === 'street').points
const offRoad = (x, z) => { let b = 1e9; for (let i = 1; i < street.length; i++) { const [ax, az] = street[i - 1], [bx, bz] = street[i], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)); b = Math.min(b, Math.hypot(x - ax - dx * t, z - az - dz * t)) } return b }

const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const report = {}
for (const mode of ['off', 'on']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...(args.includes('--video') && mode === 'on' ? { recordVideo: { dir: join(out, 'video'), size: { width: 1280, height: 720 } } } : {}) })
  const page = await ctx.newPage()
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(`${base}/?town=new&layout=suggested&test=1&pose=entrance&light=twilight${mode === 'on' ? '&assist=1' : ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
  await page.waitForFunction(() => window.__town?.ready && window.__nav && window.__town.toTown, null, { timeout: 180000 })
  await page.evaluate(() => window.__town.ready())
  if (mode === 'on') {
    const t0 = Date.now()
    await page.waitForFunction(() => window.__town.walkHelp().baked >= 1, null, { timeout: 180000, polling: 500 })
    report.bake = { ...(await page.evaluate(() => window.__town.walkHelp())), wallSeconds: (Date.now() - t0) / 1000 }
    console.log('bake', JSON.stringify(report.bake))
  }
  // 1. the artisan street: start at its top, facing down it, hold W only for 9 s (no steering)
  const [sx, sz] = street[2], [nx2, nz2] = street[6]
  await page.evaluate(([x, z, h]) => { const N = window.__nav; N.player.x = x; N.player.z = z; N.player.heading = h; N.rec = [] }, [sx, sz, Math.atan2(nx2 - sx, nz2 - sz)])
  await page.waitForTimeout(1500)
  await page.keyboard.down('w'); await page.waitForTimeout(9000); await page.keyboard.up('w')
  const tr = await page.evaluate(() => { const r = window.__nav.rec; window.__nav.rec = null; return r })
  const offs = tr.map((f) => offRoad(f[2], f[3]))
  report[`street-${mode}`] = { frames: tr.length, onRoadPct: +(100 * offs.filter((d) => d < 2).length / offs.length).toFixed(1), maxOff: +Math.max(...offs).toFixed(2), metres: +Math.hypot(tr.at(-1)[2] - tr[0][2], tr.at(-1)[3] - tr[0][3]).toFixed(1), errors: errors.length }
  console.log(`street-${mode}`, JSON.stringify(report[`street-${mode}`]))
  await page.screenshot({ path: join(out, `street-${mode}.jpg`), type: 'jpeg', quality: 70 })
  if (mode === 'off') { await ctx.close(); continue }
  // 2. click-to-walk from the street to the House of Fortune's stations
  const W = async (x, z) => { const [a, b] = native(x, z); const p = await page.evaluate(([a, b]) => window.__town.toTown('fortune_cabin', a, b), [a, b]); return [p.x, p.z] }
  const P = Object.fromEntries(HOF.prompts.map((p) => [p.id, p.at]))
  const [px, pz] = await W(0, 10), [vx, vz] = await W(0, 3)
  await page.evaluate(([x, z, h]) => { const N = window.__nav; N.player.x = x; N.player.z = z; N.player.heading = h }, [px, pz, Math.atan2(vx - px, vz - pz)])
  await page.waitForTimeout(2500)
  const clicks = []
  for (const [name, local] of [['mithu', [P.mithu_station[0], P.mithu_station[1] + 0.3]], ['free-tarot', [P.free_tarot_station[0], P.free_tarot_station[1] + 0.3]], ['booking', [0, 2.6]], ['tarot-room', [-1.6, -0.3]], ['astrology-room', [1.6, -0.3]], ['back-to-street', [0, 9]]]) {
    const [tx, tz] = await W(...local)
    // click where the target is on screen (if it is behind something or off screen, use the API as a tap would)
    const scr = await page.evaluate(([x, z]) => { const c = window.__town.camera, v = new (c.position.constructor)(x, 0, z).project(c); return v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 ? [(v.x + 1) * 640, (1 - v.y) * 360] : null }, [tx, tz])
    let how = 'click'
    if (scr) await page.mouse.click(scr[0], scr[1]); else { how = 'api'; await page.evaluate(([x, z]) => window.__walkTo?.(x, z), [tx, tz]) }
    const t0 = Date.now()
    await page.waitForFunction(([x, z]) => { const p = window.__nav.player; return Math.hypot(p.x - x, p.z - z) < 0.8 && window.__town.walkHelp().route === 0 }, [tx, tz], { timeout: 30000, polling: 200 }).catch(() => {})
    const p = await page.evaluate(() => ({ ...window.__nav.player }))
    const st = await page.evaluate(() => window.__town.walkHelp())
    const c = { name, how, screen: scr?.map(Math.round), arrived: Math.hypot(p.x - tx, p.z - tz) < 0.8, miss: +Math.hypot(p.x - tx, p.z - tz).toFixed(2), seconds: (Date.now() - t0) / 1000, pathMs: +st.lastPathMs.toFixed(1) }
    clicks.push(c); console.log('click', JSON.stringify(c))
    await page.waitForTimeout(800)
    await page.screenshot({ path: join(out, `click-${clicks.length}-${name}.jpg`), type: 'jpeg', quality: 70 })
  }
  // 3. manual override: start a long route, press a key after 1 s: the route must stop at once
  const [fx, fz] = await W(0, 25)
  await page.evaluate(([x, z]) => window.__walkTo?.(x, z), [fx, fz])
  await page.waitForTimeout(1000)
  await page.keyboard.down('a'); await page.waitForTimeout(150); await page.keyboard.up('a')
  report.override = await page.evaluate(() => ({ routeLeft: window.__town.walkHelp().route }))
  console.log('override', JSON.stringify(report.override))
  report.clicks = clicks; report.errors = errors
  await ctx.close()
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1))
await browser.close()
