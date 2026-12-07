// Continuous walking check (7 Dec 2026, the user: "keep walking and not stop; if we give directions, take them").
//  1 a click-to-walk arrives and the visitor keeps walking; 2 turning keys steer without stopping; 3 releasing the keys
//  keeps walking; 4 S stops; 5 walking at a wall turns along it (never pushing at it); 6 a click on the avatar stops.
//     node scripts/diag/keep-walking.mjs <out.json> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const [out = 'keep-walking.json', base = 'http://localhost:5220'] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&pose=entrance&light=twilight`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__nav, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.walkHelp().baked >= 1, null, { timeout: 900000, polling: 500 })
await page.mouse.click(640, 700) // focus the page (bottom edge, on the ground near the avatar is avoided below)
await page.keyboard.press('s'); await page.waitForTimeout(500)
const pos = () => page.evaluate(() => ({ x: window.__nav.player.x, z: window.__nav.player.z, h: window.__nav.player.heading, cruising: window.__cruising() }))
const place = (x, z, h) => page.evaluate(([x, z, h]) => { const P = window.__nav.player; P.x = x; P.z = z; P.heading = h }, [x, z, h])
const moved = async (ms) => { const a = await pos(); await page.waitForTimeout(ms); const b = await pos(); return { m: +Math.hypot(b.x - a.x, b.z - a.z).toFixed(2), cruising: b.cruising, turned: +(b.h - a.h).toFixed(2) } }
const r = {}
// 1 click-to-walk, then keeps walking
await place(0, 46, Math.PI); await page.waitForTimeout(500)
r.routeFound = await page.evaluate(() => window.__walkTo(0, 38))
await page.waitForFunction(() => window.__town.walkHelp().route === 0, null, { timeout: 30000, polling: 100 }).catch(() => {})
r.afterArrival = await moved(3000)
// 2 turning keys steer without stopping
await page.keyboard.down('ArrowLeft'); r.whileTurning = await moved(600); await page.keyboard.up('ArrowLeft')
// 3 released: keeps walking
r.afterRelease = await moved(2000)
// 4 S stops
await page.keyboard.press('s'); await page.waitForTimeout(800); r.afterS = await moved(1500)
// 5 walking at a wall: the farmhouse's south wall (z about 22.7), facing north
await place(34.3, 19.5, 0); await page.waitForTimeout(300)
await page.keyboard.down('w'); await page.waitForTimeout(400); await page.keyboard.up('w')
const wall = []
for (let k = 0; k < 6; k++) wall.push((await moved(1000)).m)
r.atWall = { perSecond: wall, never: wall.every((m) => m > 0.5) }
// 6 a click on the avatar stops
const p = await page.evaluate(() => { const c = window.__town.camera, P = window.__nav.player, v = c.position.clone().set(P.x, 0.9, P.z).project(c); return [(v.x + 1) * 640, (1 - v.y) * 360] })
await page.mouse.click(p[0], p[1]); await page.waitForTimeout(800); r.afterAvatarClick = await moved(1500)
r.pass = r.routeFound && r.afterArrival.m > 3 && r.whileTurning.m > 0.6 && Math.abs(r.whileTurning.turned) > 0.3 && r.afterRelease.m > 2 && r.afterS.m < 0.2 && !r.afterS.cruising && r.atWall.never && r.afterAvatarClick.m < 0.2
console.log(JSON.stringify(r, null, 1))
writeFileSync(out, JSON.stringify(r, null, 1))
await browser.close()
