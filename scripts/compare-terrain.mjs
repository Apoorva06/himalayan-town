// W01 terrain variants A | B, side by side (same camera positions, light, buildings and stand-ins), laptop GPU via ANGLE:
//   node scripts/compare-terrain.mjs [baseUrl] [--shots=1,3] [--perf]
// Camera and target heights are metres above the ground under them in each variant (so the eye is at standing height
// on both hillsides); 'abs' targets are absolute (far valley), 'cafe' cameras stand on the café's balcony deck.
// Writes docs/renders/terrain/compare/<view>[_twilight].png (A left, B right) and the single frames in compare/A, compare/B.
// --perf: paired FPS and draw calls, A and B alternating, two rounds, at the views.
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5212/'
const OUT = 'docs/renders/terrain/compare'
for (const d of ['', '/A', '/B']) mkdirSync(OUT + d, { recursive: true })
const VIEWS = {
  '1_entrance_uphill': { cam: [-0.9, 1.7, 56, -0.6, 4.0, 22] },
  '2_street_to_the_tree': { cam: [-1.6, 1.7, 37, 0, 5.0, -1.5] },
  '3_square_down_to_valley': { cam: [0.5, 1.75, 9.5, -2, -16, 150], abs: true },
  '4_international_cafe_balcony': { cam: [32.6, 1.8, -18.5, 140, -26, -14], abs: true, cafe: true },
  '5_approach_to_the_bonfire': { cam: [-30.6, 1.7, -35.0, -23, 1.2, -52.5] },
  '6_stargazing_back_at_the_town': { cam: [24.3, 1.75, -56.6, 0, 2.5, 4] },
}
const TWILIGHT = ['1_entrance_uphill', '3_square_down_to_valley', '6_stargazing_back_at_the_town']
const PICK = process.argv.find((a) => a.startsWith('--shots='))?.slice(8).split(',')
const want = (n) => !PICK || PICK.some((k) => n.startsWith(k))

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
async function open(v, light = 'dusk') {
  await page.goto(`${base}?town=new&test&light=${light}&layout=suggested&terrain=1&terrainVariant=${v}&cam=0,40,40,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__town?.ready && window.__terrain, null, { timeout: 90000 })
  await page.evaluate(() => window.__town.ready())
}
async function place(view) {
  await page.evaluate((view) => {
    const gy = window.__terrain.groundY
    const [x, y, z, tx, ty, tz] = view.cam
    const cy = view.cafe ? y + gy(25, -22) : y + gy(x, z)
    window.__town.setCam([x, cy, z, tx, view.abs ? ty : ty + gy(tx, tz), tz])
  }, view)
}
if (process.argv.includes('--perf')) {
  const out = {}
  for (const round of [1, 2]) for (const v of ['A', 'B']) {
    await open(v)
    for (const [name, view] of Object.entries(VIEWS)) {
      await place(view)
      await page.waitForTimeout(3500)
      const r = await page.evaluate(() => ({ fps: Math.round(window.__town.stats.fps), calls: window.__town.stats.calls, triangles: window.__town.stats.triangles }))
      ;(out[name] ??= {})[`${v}${round}`] = r
    }
  }
  writeFileSync(`${OUT}/perf.json`, JSON.stringify(out, null, 1))
  console.log(JSON.stringify(out))
} else {
  for (const v of ['A', 'B']) {
    await open(v)
    for (const [name, view] of Object.entries(VIEWS)) {
      if (!want(name)) continue
      await place(view)
      await page.waitForTimeout(2500)
      await page.screenshot({ path: `${OUT}/${v}/${name}.png` })
    }
    await page.evaluate(() => window.__town.store.getState().setLight('twilight'))
    for (const name of TWILIGHT) {
      if (!want(name)) continue
      await place(VIEWS[name])
      await page.waitForTimeout(3000)
      await page.screenshot({ path: `${OUT}/${v}/${name}_twilight.png` })
    }
  }
  // side by side: A | B with labels
  const names = Object.keys(VIEWS).filter(want).flatMap((n) => (TWILIGHT.includes(n) ? [n, `${n}_twilight`] : [n]))
  const pair = await browser.newPage({ viewport: { width: 2 * 960 + 12, height: 540 + 44 } })
  for (const n of names) {
    const img = (v) => `data:image/png;base64,${readFileSync(`${OUT}/${v}/${n}.png`).toString('base64')}`
    await pair.setContent(`<html><body style="margin:0;background:#15131f;font:18px Georgia,serif;color:#f3e9d8">
      <div style="display:flex;gap:12px"><figure style="margin:0"><img src="${img('A')}" width="960" height="540"><figcaption style="padding:8px 12px">A: moderate</figcaption></figure>
      <figure style="margin:0"><img src="${img('B')}" width="960" height="540"><figcaption style="padding:8px 12px">B: moderately steeper (trial) · ${n.replace(/_/g, ' ')}</figcaption></figure></div></body></html>`)
    await pair.waitForTimeout(150)
    await pair.screenshot({ path: `${OUT}/${n}.png` })
  }
}
console.log(errors.length ? `page errors: ${[...new Set(errors)].join(' | ')}` : 'no page errors')
await browser.close()
