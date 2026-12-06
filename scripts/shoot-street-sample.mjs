// Representative artisan-street section (landscape integration), terrain B, laptop GPU through ANGLE:
//   node scripts/shoot-street-sample.mjs [baseUrl] [--perf] [--walk] [--shots=a,b]
// Writes docs/renders/landscape/street/{before,after}/<view>[_light].png, side-by-side before|after, and walk/NN.png.
// Camera and target heights are metres above the ground under them (the same views with and without the sample).
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5212/'
const OUT = 'docs/renders/landscape/street'
for (const d of ['before', 'after', 'pair', 'walk']) mkdirSync(`${OUT}/${d}`, { recursive: true })
const VIEWS = {
  '1_eye_down_the_street': [-2.6, 1.65, 43.5, 2.5, 1.2, 18],
  '2_eye_up_the_street': [0.0, 1.65, 15.5, -1.5, 2.2, 41],
  '3_shopfronts_west': [2.8, 1.65, 31.0, -6.0, 1.6, 22.5],
  '4_shopfronts_east': [-1.0, 1.65, 23.0, 10.5, 1.8, 30.5],
  '5_elevated': [-1.5, 11.0, 54.0, 0.5, 0.0, 27.0],
}
const LIGHTS = { dusk: Object.keys(VIEWS), night: ['1_eye_down_the_street', '5_elevated'] }
const PICK = process.argv.find((a) => a.startsWith('--shots='))?.slice(8).split(',')
const want = (n) => !PICK || PICK.some((k) => n.startsWith(k))
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
async function open(after, light = 'dusk') {
  await page.goto(`${base}?town=new&test&light=${light}&layout=suggested&terrain=1&terrainVariant=B${after ? '&street=1' : '&off=realshops'}&cam=0,40,40,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__town?.ready && window.__terrain, null, { timeout: 90000 })
  await page.evaluate(() => window.__town.ready())
  if (after) await page.waitForFunction(() => window.__street?.status === 'loaded', null, { timeout: 180000 }) // the library's plants
  await page.waitForTimeout(2500)
}
async function place(v) {
  await page.evaluate((v) => { const gy = window.__terrain.groundY; const [x, y, z, tx, ty, tz] = v; window.__town.setCam([x, y + gy(x, z), z, tx, ty + gy(tx, tz), tz]) }, v)
}
const probe = () => page.evaluate(() => ({ fps: Math.round(window.__town.stats.fps), calls: window.__town.stats.calls, triangles: window.__town.stats.triangles }))
if (process.argv.includes('--perf')) {
  const out = {}
  for (const round of [1, 2]) for (const after of [false, true]) {
    await open(after)
    for (const [name, v] of Object.entries(VIEWS)) { await place(v); await page.waitForTimeout(3500); (out[name] ??= {})[`${after ? 'after' : 'before'}${round}`] = await probe() }
  }
  writeFileSync(`${OUT}/perf.json`, JSON.stringify(out, null, 1))
  console.log(JSON.stringify(out))
} else if (process.argv.includes('--walk')) {
  await open(true)
  const street = JSON.parse(readFileSync('src/world/config/townGround.proposal.json', 'utf8')).paths.find((p) => p.kind === 'street').points.filter((p) => p[1] <= 44 && p[1] >= 14)
  const seg = []; for (let i = 1; i < street.length; i++) seg.push([street[i - 1], street[i], Math.hypot(street[i][0] - street[i - 1][0], street[i][1] - street[i - 1][1])])
  const total = seg.reduce((s, x) => s + x[2], 0)
  const at = (d) => { for (const [a, b, l] of seg) { if (d <= l) return [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l]; d -= l } return street.at(-1) }
  let k = 0
  for (let d = 0; d <= total; d += 1.25) {
    const p = at(d), q = at(Math.min(total, d + 7))
    await place([p[0] + 0.6, 1.65, p[1], q[0], 1.45, q[1]])
    await page.waitForTimeout(700)
    await page.screenshot({ path: `${OUT}/walk/${String(k++).padStart(2, '0')}.png` })
  }
  console.log(`walk: ${k} frames over ${total.toFixed(1)} m`)
} else {
  for (const after of [false, true]) for (const [light, names] of Object.entries(LIGHTS)) {
    await open(after, light)
    for (const n of names) { if (!want(n)) continue; await place(VIEWS[n]); await page.waitForTimeout(2600); await page.screenshot({ path: `${OUT}/${after ? 'after' : 'before'}/${n}_${light}.png` }) }
  }
  const pair = await browser.newPage({ viewport: { width: 2 * 960 + 12, height: 540 + 44 } })
  for (const [light, names] of Object.entries(LIGHTS)) for (const n of names) {
    if (!want(n)) continue
    const img = (v) => `data:image/png;base64,${readFileSync(`${OUT}/${v}/${n}_${light}.png`).toString('base64')}`
    await pair.setContent(`<html><body style="margin:0;background:#15131f;font:18px Georgia,serif;color:#f3e9d8"><div style="display:flex;gap:12px">
      <figure style="margin:0"><img src="${img('before')}" width="960" height="540"><figcaption style="padding:8px 12px">Before (terrain B, greybox stalls, cone trees)</figcaption></figure>
      <figure style="margin:0"><img src="${img('after')}" width="960" height="540"><figcaption style="padding:8px 12px">After: representative street · ${n.replace(/_/g, ' ')} · ${light}</figcaption></figure></div></body></html>`)
    await pair.waitForTimeout(150)
    await pair.screenshot({ path: `${OUT}/pair/${n}_${light}.png` })
  }
}
console.log(errors.length ? `page errors: ${[...new Set(errors)].join(' | ')}` : 'no page errors')
await browser.close()
