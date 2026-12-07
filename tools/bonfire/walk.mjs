// A continuous walk at a bonfire, recorded as video plus frames: in along the approach path with the visitor's own camera,
// to a seat with click-to-walk, sit, hands to the fire, chai, stand up and walk away.
//   node tools/bonfire/walk.mjs <fire main|spring> <outDir> [light=night]
import { chromium } from '@playwright/test'
import { mkdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const [fire = 'main', out = `docs/renders/bonfire/${fire}/walk`, light = 'night'] = process.argv.slice(2)
const base = process.env.BASE ?? 'http://localhost:5224'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
// frames are screenshots (Playwright's own video recorder stalls the canvas on this laptop); ffmpeg joins them
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
const page = await ctx.newPage()
await page.goto(`${base}/?bonfire=${fire}&view=walk&clean=1&test=1&light=${light}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__bonfire?.veg?.ready && window.__walkGrid?.() && window.__bonfire.rig?.unit > 0, null, { timeout: 240000 })
await page.waitForFunction(() => { const g = window.__walkGrid(); return g && g.next >= g.nx * g.nz * 0.999 }, null, { timeout: 240000 }).catch(() => console.log('walk map not fully baked'))
await page.waitForTimeout(3000)
const l = await page.evaluate(() => window.__bonfire.layouts()[0])
const yaw = (fire === 'main' ? -25 : -38) * Math.PI / 180, r0 = fire === 'main' ? 16 : 7
await page.evaluate(([x, z, h]) => { const n = window.__nav.player; n.x = x; n.z = z; n.heading = h }, [l.x + Math.sin(yaw) * r0, l.z + Math.cos(yaw) * r0, yaw + Math.PI])
await page.waitForTimeout(1500)
let n = 0, capturing = true
mkdirSync(`${out}/frames`, { recursive: true })
const grab = async () => { while (capturing) { await page.screenshot({ path: `${out}/frames/f_${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 82 }); await page.waitForTimeout(450) } }
const loop = grab()
const keyFrames = []
const frame = async () => { await page.screenshot({ path: `${out}/frame_${String(keyFrames.length).padStart(2, '0')}.png` }); keyFrames.push(n) }
const seat = l.seats[fire === 'main' ? 4 : 1]
const routed = await page.evaluate(([x, z]) => window.__walkTo(x, z), [seat.approach.x, seat.approach.z])
console.log('route', routed, JSON.stringify(await page.evaluate(() => window.__player())))
const t0 = Date.now()
while (Date.now() - t0 < 25000) {
  await page.waitForTimeout(1200); await frame()
  const p = await page.evaluate(() => window.__player())
  if (Math.hypot(p.x - seat.approach.x, p.z - seat.approach.z) < 0.5) break
}
await page.waitForTimeout(800)
await page.keyboard.press('e'); await page.waitForTimeout(2500); await frame()
await page.keyboard.press('h'); await page.waitForTimeout(3000); await frame()
await page.keyboard.press('c'); await page.waitForTimeout(4500); await frame()
await page.keyboard.press('u'); await page.waitForTimeout(2500); await frame()
await page.keyboard.down('s'); await page.waitForTimeout(2500); await frame(); await page.keyboard.up('s')
await page.keyboard.down('a'); await page.waitForTimeout(900); await page.keyboard.up('a')
await page.keyboard.down('w'); await page.waitForTimeout(3000); await frame(); await page.keyboard.up('w')
capturing = false; await loop
await page.close()
await ctx.close()
// about 2.5 captures per second on this laptop: played at 5 fps it is a 2x time-lapse of the walk
const ff = execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim()
execFileSync(ff, ['-y', '-loglevel', 'error', '-framerate', '4', '-i', `${out}/frames/f_%04d.jpg`, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '38', '-row-mt', '1', '-vf', 'scale=960:-2', `${out}/walk_${fire}_${light}.webm`])
rmSync(`${out}/frames`, { recursive: true })
console.log('frames', n, 'key frames', keyFrames.length, 'video', `walk_${fire}_${light}.webm`)
await browser.close()
