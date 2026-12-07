// Flicker hunt (7 Dec 2026), direct from the app with a fixed camera (no avatar), suggested layout, twilight.
//     node scripts/diag/flicker-scan.mjs <outDir> [baseUrl=http://localhost:5220] [extraQuery]
// At each spot, two sequences of 10 frames:
//   still: the camera does not move (120 ms apart);
//   creep: the camera moves 2 cm forward between frames (a very slow walk).
// Flicker = pixels whose change between consecutive frames flips sign at least 3 times in the sequence with each change
// over 18 levels (a surface blinking A-B-A-B), as opposed to something moving through once (a flake, steam, a step of the
// camera). Reported as a share of the picture (per mille), with a heat map (red = flicker pixels) per sequence.
// Falling snow and chimney smoke are switched off (&off=snow,smoke) so they cannot count; flames and steam still move.
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [out = 'flicker-scan', base = 'http://localhost:5220', extra = ''] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
// QUALITY=low|medium|high picks the picture quality setting (default: the app's default)
if (process.env.QUALITY) await ctx.addInitScript((q) => localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: q, cameraMode: 'close' }, version: 1 })), process.env.QUALITY)
const page = await ctx.newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&light=twilight&off=snow,smoke&cam=0,30,50,0,0,0${extra}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.toTown, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
await page.waitForTimeout(3000)
const T = (id, x, z) => page.evaluate(([id, x, z]) => window.__town.toTown(id, x, z), [id, x, z])
// the House of Fortune's frame is local; its native world comes from its site (houseOfFortune.json) - here via toTown of
// native points computed in the page from the venue's own toWorld is not exposed, so use its site centre and rotation
const hof = (await import('node:fs')).readFileSync('src/world/config/houseOfFortune.json', 'utf8')
const H = JSON.parse(hof), [hx, hz] = H.site.centre, hr = (H.site.rotationYDeg * Math.PI) / 180
const hofW = async (x, z) => T('fortune_cabin', hx + x * Math.cos(hr) + z * Math.sin(hr), hz - x * Math.sin(hr) + z * Math.cos(hr))
const shop = await page.evaluate(() => { const b = window.__town.store.getState().buildings.find((q) => q.id === 'craft_shop_2'); return [b.x, b.z, b.rotationY] })
const sr = (shop[2] * Math.PI) / 180
const ic = await T('international_cafe', 25, -22)
const a = await hofW(-1.6, 0.5), b = await hofW(-1.6, -3)
const ONLY = process.env.ONLY?.split(',')
const SPOTS = {
  street: [0, 1.7, 40, 0, 1.6, 28],
  square: [6, 1.7, 9, -2, 2.2, -4],
  'shop-front': [shop[0] + Math.sin(sr) * 4.5, 1.65, shop[1] + Math.cos(sr) * 4.5, shop[0], 1.6, shop[1]],
  'fortune-tarot-room': [a.x, 1.6, a.z, b.x, 1.2, b.z],
  'cafe-inside': [ic.x - 2.5, 1.65, ic.z + 3.5, ic.x + 2, 1.3, ic.z - 2],
}
const report = {}
for (const [name, cam] of Object.entries(SPOTS).filter(([n]) => !ONLY || ONLY.includes(n))) {
  for (const mode of ['still', 'creep']) {
    const dir = [cam[3] - cam[0], cam[5] - cam[2]], len = Math.hypot(...dir), ux = dir[0] / len, uz = dir[1] / len
    await page.evaluate((c) => window.__town.setCam(c), cam)
    await page.waitForTimeout(2500)
    const frames = []
    for (let i = 0; i < 10; i++) {
      if (mode === 'creep') await page.evaluate(([c, k]) => window.__town.setCam([c[0] + k[0], c[1], c[2] + k[1], c[3] + k[0], c[4], c[5] + k[1]]), [cam, [ux * 0.02 * i, uz * 0.02 * i]])
      await page.waitForTimeout(mode === 'creep' ? 60 : 120)
      frames.push(await sharp(await page.screenshot()).resize(640, 360).raw().toBuffer())
    }
    const n = 640 * 360, flips = new Uint8Array(n)
    for (let p = 0; p < n; p++) {
      let last = 0, f = 0
      for (let k = 1; k < frames.length; k++) {
        const o = p * 3, d = (frames[k][o] + frames[k][o + 1] + frames[k][o + 2]) - (frames[k - 1][o] + frames[k - 1][o + 1] + frames[k - 1][o + 2])
        if (Math.abs(d) > 54) { const sgn = Math.sign(d); if (last && sgn !== last) f++; last = sgn }
      }
      flips[p] = f
    }
    const bad = flips.reduce((s, f) => s + (f >= 3 ? 1 : 0), 0)
    // whole-picture brightness pulsing (lights flickering), which the per-pixel test is too coarse to see: the range of the
    // mean brightness over the sequence, and the share of pixels changing by more than 3 levels between frames
    const means = frames.map((f) => { let t = 0; for (let i = 0; i < f.length; i++) t += f[i]; return t / f.length })
    let soft = 0
    for (let k = 1; k < frames.length; k++) for (let i = 0; i < n; i++) { const o = i * 3; if (Math.abs(frames[k][o] + frames[k][o + 1] + frames[k][o + 2] - frames[k - 1][o] - frames[k - 1][o + 1] - frames[k - 1][o + 2]) > 9) soft++ }
    const pulse = { meanRange: +(Math.max(...means) - Math.min(...means)).toFixed(2), softChangePct: +((soft / (n * (frames.length - 1))) * 100).toFixed(1) }
    const img = Buffer.from(frames[0])
    for (let p = 0; p < n; p++) if (flips[p] >= 3) { img[p * 3] = 255; img[p * 3 + 1] = 0; img[p * 3 + 2] = 0 }
    await sharp(img, { raw: { width: 640, height: 360, channels: 3 } }).jpeg({ quality: 70 }).toFile(join(out, `${name}-${mode}.jpg`))
    report[`${name}/${mode}`] = { flickerPermille: +((bad / n) * 1000).toFixed(2), ...pulse }
    console.log(name, mode, JSON.stringify(report[`${name}/${mode}`]))
  }
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1))
await browser.close()
