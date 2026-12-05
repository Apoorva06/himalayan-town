// Suggested arrangement review images (5 Dec 2026), laptop GPU through ANGLE, dev server:
//   node scripts/shoot-v04-arrangement.mjs [baseUrl]
// Writes docs/renders/v04/arrangement/: before/after pairs at dusk, the brief's ten review views, the arrival's
// view-reveal frames, a walking-tour frame sequence along the main loop, and the master plan as PNG.
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const OUT = 'docs/renders/v04/arrangement'
mkdirSync(`${OUT}/tour`, { recursive: true })
const ground = JSON.parse(readFileSync('src/world/config/townGround.json', 'utf8'))
const extras = JSON.parse(readFileSync('src/world/config/townProposalExtras.json', 'utf8'))

const BEFORE_AFTER = {
  arrival: [0.3, 1.7, 50, 1.0, 2.6, 28],
  square: [1, 3.5, 12, 3, 2.5, -6],
  bazaar_street: [2.5, 3.0, 41, -1.5, 2.2, 20],
  farm_hamlet: [23.5, 3.5, 26, 38, 2, 9],
  overview: [28, 58, 72, 0, 0, -18],
}
const REVIEW = {
  '02_panorama': [44, 40, 70, 2, 0, -22],
  '03_arrival_portal': [0.3, 1.7, 51, 0.8, 2.4, 30],
  '04_artisan_street': [2.5, 3.0, 41, -1.5, 2.2, 20],
  '05_square_and_stage': [-3.5, 3.2, 9, 9, 2.6, -4],
  '06_cafe_valley_view': [32.4, 4.2, -18.5, 52, 0.5, -4],
  '07_bonfire_approach': [-17.2, 1.7, -43.5, -22, 1.2, -53],
  '08_spring_approach': [27.4, 1.7, -29.5, 31, 0.6, -38],
  '09_stargazing_terrace': [29, 1.7, -53, 31, 14, -80],
  '10_house_of_fortune': [1, 1.8, 31, -11.8, 2.2, 25],
  '11_chitthi_ghar': [-1.5, 1.8, 44, 8.5, 2.2, 37],
  '12_temple_from_stars': [27, 1.8, -55, 50.5, 4, -57],
}

/** Points every `step` metres along a polyline, with a look-ahead target. */
function walk(points, step, eye = 1.7, ahead = 10) {
  const seg = []
  for (let i = 1; i < points.length; i++) seg.push([points[i - 1], points[i], Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])])
  const total = seg.reduce((s, x) => s + x[2], 0)
  const at = (d) => { for (const [a, b, l] of seg) { if (d <= l) return [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l]; d -= l } return points.at(-1) }
  const out = []
  for (let d = 0; d <= total; d += step) { const p = at(d), q = at(Math.min(total, d + ahead)); out.push({ d: Math.round(d), cam: [p[0], eye, p[1], q[0], eye + 0.4, q[1]] }) }
  return out
}
const path = (name) => ground.paths.find((p) => p.name === name).points
const trail = (id) => extras.trails.find((t) => t.id === id).points
const rev = (a) => [...a].reverse()
const street = path('Artisan street')
// main loop: gate, artisan street, square, the café lane, round the café to the spring, up to the stars, the lower trail,
// the bonfire clearing, the garden path back to the square
const loop = [...street, [-1, 0], ...path('To the International cafe'), ...trail('cafe_round_to_spring').slice(1), ...path('Cafe to spring').slice(1),
  ...trail('spring_nook').slice(1), ...path('Spring up to the stars').slice(1), [29, -56], ...rev(path('Lower trail')), [-20.4, -47], ...rev(path('Garden path (Harsingar, bonfire)')), [-1, 0]]

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
async function open(layout, light = 'dusk') {
  await page.goto(`${base}?town=new&test&light=${light}&layout=${layout}&cam=0,40,40,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 90000 })
  await page.evaluate(() => window.__town.ready())
}
async function shot(cam, file, wait = 2200) {
  await page.evaluate((c) => window.__town.setCam(c), cam)
  await page.waitForTimeout(wait)
  await page.screenshot({ path: `${OUT}/${file}.png` })
}

const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7)
if (ONLY === 'reveal') {
  await open('suggested')
  for (const f of walk([...street, [-1, 0], [-4, -4]], 1).filter((f) => [0, 15, 30, 42, 50].includes(f.d))) await shot(f.cam, `reveal_${String(f.d).padStart(2, '0')}m`)
  await browser.close(); process.exit(0)
}
for (const layout of ['current', 'suggested']) {
  await open(layout)
  for (const [name, cam] of Object.entries(BEFORE_AFTER)) await shot(cam, `${name}__${layout === 'current' ? 'before' : 'after'}`)
  console.log(layout, 'before/after done')
}
await open('suggested')
for (const [name, cam] of Object.entries(REVIEW)) await shot(cam, name)
for (const f of walk([...street, [-1, 0], [-4, -4]], 1).filter((f) => [0, 15, 30, 42, 50].includes(f.d))) await shot(f.cam, `reveal_${String(f.d).padStart(2, '0')}m`)
const frames = walk(loop, 14)
for (let i = 0; i < frames.length; i++) await shot(frames[i].cam, `tour/${String(i).padStart(2, '0')}_${frames[i].d}m`, 1500)
console.log('tour frames', frames.length, 'loop metres', frames.at(-1).d)
for (const light of ['twilight', 'night']) {
  await open('suggested', light)
  await shot(REVIEW['02_panorama'], `02_panorama__${light}`)
  await shot(REVIEW['05_square_and_stage'], `05_square_and_stage__${light}`)
}
// the master plan
const svg = readFileSync('docs/layout/proposal/master_layout.svg', 'utf8')
const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/)
await page.setViewportSize({ width: Number(w), height: Number(h) })
await page.setContent(`<html><body style="margin:0">${svg}</body></html>`)
await page.screenshot({ path: `${OUT}/01_master_layout.png` })
console.log(JSON.stringify({ errors }))
await browser.close()
