// Whole-town shimmer and flicker scan (7 Dec 2026), suggested layout, twilight, fixed camera (no avatar).
//     node scripts/diag/shimmer-scan.mjs <outDir> [baseUrl=http://localhost:5220] [extraQuery e.g. &aa=smaa]
// Spots: every venue interior (from the shared camera's doors), the six shop fronts, the temple, the square, the middle of
// every lane, the café bridge and the stream. At each spot two sequences of 9 frames:
//   still: nothing moves (blinking = flicker: z-fighting, light swaps, LOD);
//   creep: the camera moves 1 cm forward per frame (a very slow walk).
// Measure: per pixel, the second difference in time |I(t-1) + I(t+1) - 2 I(t)| (sum of RGB). Smooth motion changes a pixel
// almost linearly between such small steps, so its second difference is near 0, even for a pattern sliding past; aliasing
// shimmer and flicker make it jump. Reported: share of pixels above 36 levels, in per mille, averaged over the sequence,
// with a heat map. Snow, chimney smoke are off (&off=snow,smoke); flames, steam and water still move and count a little.
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const [out = 'shimmer-scan', base = 'http://localhost:5220', extra = ''] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const ONLY = process.env.ONLY?.split(',')
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&light=twilight${process.env.SNOW ? '' : '&off=snow,smoke'}&cam=0,30,50,0,0,0${extra}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.doorsWorld, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 }).catch(() => {})
await page.waitForTimeout(3000)

// ---- the spots: [name, camera x, y, z, look x, y, z]
const spots = []
const doors = await page.evaluate(() => window.__town.doorsWorld())
const seen = new Set()
for (const d of doors) {
  const h = Math.atan2(d.inside.x - d.outside.x, d.inside.z - d.outside.z)
  const key = d.room
  if (seen.has(key)) continue; seen.add(key)
  spots.push([`interior ${d.room}`, d.inside.x, 1.6, d.inside.z, d.inside.x + Math.sin(h) * 4, 1.2, d.inside.z + Math.cos(h) * 4])
}
const shops = await page.evaluate(() => window.__town.store.getState().buildings.filter((b) => b.kind === 'shop').map((b) => [b.id, b.x, b.z, b.rotationY]))
for (const [id, x, z, rot] of shops) { const r = (rot * Math.PI) / 180; spots.push([`shop ${id}`, x + Math.sin(r) * 4.5, 1.65, z + Math.cos(r) * 4.5, x, 1.7, z]) }
const temple = await page.evaluate(async () => ({ a: await window.__town.toTown('temple', 0, 8.5), b: await window.__town.toTown('temple', 0, 2) }))
spots.push(['temple', temple.a.x, 2.5, temple.a.z, temple.b.x, 2.2, temple.b.z])
spots.push(['square', 6, 1.7, 9, -2, 2.2, -4])
// the square's trees (fairy lights, ornaments, wish glows) and the long street view with its far lanterns
spots.push(['fir', 6, 1.7, 6, 0, 3, -1.5], ['fir close', 2.5, 1.7, 3, 0, 2.6, -1.5], ['wishing tree', 11.25, 1.7, -1.54, 12.6, 2.6, 4.5], ['street far lanterns', -0.9, 1.7, 52, -0.3, 1.6, 14])
const ground = JSON.parse(readFileSync('src/world/config/townGround.proposal.json', 'utf8'))
for (const p of ground.paths.filter((q) => !q.hidden && ['street', 'main', 'secondary', 'trail'].includes(q.kind) && q.points.length > 6)) {
  const i = Math.floor(p.points.length / 2), [ax, az] = p.points[i - 2], [bx, bz] = p.points[i + 2]
  spots.push([`lane ${p.name}`, ax, 1.65, az, bx + (bx - ax) * 3, 1.4, bz + (bz - az) * 3])
}
const S = JSON.parse(readFileSync('src/world/config/streamTown.json', 'utf8'))
spots.push(['cafe bridge', S.bridge.x0 - 3, 1.65, S.bridge.z, S.bridge.x1 + 3, 1.2, S.bridge.z])
spots.push(['stream', S.bridge.x0 - 2, 1.8, S.bridge.z - 4, S.bridge.x0 - 6, 0.2, S.bridge.z - 12])

// the two bonfires (8 Dec 2026): their flames should breathe, not blink
const F = JSON.parse(readFileSync('src/world/config/bonfires.json', 'utf8'))
for (const f of F.fires) { const [x, z] = f.anchor.suggested; spots.push([`bonfire ${f.id}`, x + 4.5, 1.6, z + 3, x, 0.7, z]) }

const N = 9, W = 640, H = 360
async function sequence(cam, creep) {
  // the terrain (8 Dec 2026): heights are above the ground at the camera and at the look point
  const [g0, g1] = await page.evaluate((c) => [window.__groundHeight?.(c[0], c[2]) ?? 0, window.__groundHeight?.(c[3], c[5]) ?? 0], cam)
  cam = [cam[0], cam[1] + g0, cam[2], cam[3], cam[4] + g1, cam[5]]
  const len = Math.hypot(cam[3] - cam[0], cam[5] - cam[2]) || 1, ux = (cam[3] - cam[0]) / len, uz = (cam[5] - cam[2]) / len
  await page.evaluate((c) => window.__town.setCam(c), cam)
  await page.waitForTimeout(2200)
  const frames = []
  for (let i = 0; i < N; i++) {
    if (creep) await page.evaluate(([c, k]) => window.__town.setCam([c[0] + k[0], c[1], c[2] + k[1], c[3] + k[0], c[4], c[5] + k[1]]), [cam, [ux * 0.01 * i, uz * 0.01 * i]])
    await page.waitForTimeout(creep ? 70 : 120)
    frames.push(await sharp(await page.screenshot()).resize(W, H).raw().toBuffer())
  }
  const n = W * H, heat = new Uint8Array(n)
  let bad = 0
  for (let t = 1; t < N - 1; t++) for (let p = 0; p < n; p++) {
    const o = p * 3, a = frames[t - 1], b = frames[t], c = frames[t + 1]
    const d2 = Math.abs(a[o] + c[o] - 2 * b[o]) + Math.abs(a[o + 1] + c[o + 1] - 2 * b[o + 1]) + Math.abs(a[o + 2] + c[o + 2] - 2 * b[o + 2])
    if (d2 > 36) { bad++; heat[p]++ }
  }
  return { permille: +((bad / (n * (N - 2))) * 1000).toFixed(2), frames, heat }
}
const report = {}
for (const [name, ...cam] of spots) {
  if (ONLY && !ONLY.some((o) => name.includes(o))) continue
  const r = {}
  for (const mode of ['still', 'creep']) {
    const s = await sequence(cam, mode === 'creep')
    r[mode] = s.permille
    {
      const img = Buffer.from(s.frames[0])
      for (let p = 0; p < W * H; p++) if (s.heat[p] >= 2) { img[p * 3] = 255; img[p * 3 + 1] = 0; img[p * 3 + 2] = 0 }
      const safe = name.replace(/[^a-z0-9]+/gi, '_')
      await sharp(img, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 70 }).toFile(join(out, `${safe}-${mode}.jpg`))
    }
  }
  report[name] = r
  console.log(name.padEnd(60), 'still', String(r.still).padStart(6), '‰  creep', String(r.creep).padStart(6), '‰')
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1))
await browser.close()
