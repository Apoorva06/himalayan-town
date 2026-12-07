// Temple steps (fix 9, 7 Dec 2026): walk from the west up the four steps onto the platform, turn, come back down.
// Records the ground height the visitor stands at and the camera height every frame (suggested layout).
//     node scripts/diag/temple-steps.mjs <outDir> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const [out = 'temple-steps', base = 'http://localhost:5220'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&pose=entrance&light=twilight`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__nav && window.__town.toTown, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
// the steps' foot and the platform, from the temple's own frame (steps face local +z, PLATFORM.maxZ = 11, 4 treads of 0.36 m)
const foot = await page.evaluate(() => window.__town.toTown('temple', 0, 14.5)), top = await page.evaluate(() => window.__town.toTown('temple', 0, 7.5))
await page.evaluate(([f, t]) => { const N = window.__nav; N.player.x = f.x; N.player.z = f.z; N.player.heading = Math.atan2(t.x - f.x, t.z - f.z); N.rec = [] }, [foot, top])
await page.waitForTimeout(1500)
await page.keyboard.down('w'); await page.waitForTimeout(3000); await page.keyboard.up('w')
await page.waitForTimeout(800)
await page.screenshot({ path: join(out, 'on-platform.jpg'), type: 'jpeg', quality: 72 })
await page.keyboard.down('d'); await page.waitForTimeout(1430); await page.keyboard.up('d')
await page.keyboard.down('w'); await page.waitForTimeout(3000); await page.keyboard.up('w')
const tr = await page.evaluate(() => { const r = window.__nav.rec; window.__nav.rec = null; return r })
const gy = tr.map((f) => f[9]), cy = tr.map((f) => f[6] + f[9])
let maxStep = 0, maxCam = 0
for (let i = 1; i < tr.length; i++) { maxStep = Math.max(maxStep, Math.abs(gy[i] - gy[i - 1])); maxCam = Math.max(maxCam, Math.abs(cy[i] - cy[i - 1])) }
const r = { frames: tr.length, groundMax: +Math.max(...gy).toFixed(2), groundEnd: +gy.at(-1).toFixed(2), maxGroundStepPerFrame: +maxStep.toFixed(3), maxCameraYStepPerFrame: +maxCam.toFixed(3) }
console.log(JSON.stringify(r))
writeFileSync(join(out, 'report.json'), JSON.stringify(r, null, 1))
await browser.close()
