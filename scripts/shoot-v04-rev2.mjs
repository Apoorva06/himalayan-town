// Layout revision 2 review images (approved 5 Dec 2026), laptop GPU through ANGLE, dev server, ?layout=suggested:
//   node scripts/shoot-v04-rev2.mjs [baseUrl] [--only=tour]
// Writes docs/renders/v04/rev2/: the master plan, the review views (cameras computed from the layout data, so they follow
// the buildings), twilight and night panoramas, and a walking-tour frame sequence round the main loop.
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const OUT = 'docs/renders/v04/rev2'
mkdirSync(`${OUT}/tour`, { recursive: true })
const g = JSON.parse(readFileSync('src/world/config/townGround.proposal.json', 'utf8'))
const lb = JSON.parse(readFileSync('src/world/config/townBuildings.proposal.json', 'utf8')).buildings
const at = (id) => lb.find((b) => b.id === id)
const area = (n) => g.areas.find((a) => a.name === n).centre
const path = (n) => g.paths.find((p) => p.name === n).points
/** A camera `d` metres out from a building's front (eye height h), looking at the building (target height th), sidestep s. */
function front(id, d, h = 1.8, th = 2.4, s = 0) {
  const b = at(id), r = b.rotationY * Math.PI / 180
  const fx = Math.sin(r), fz = Math.cos(r)
  return [b.x + fx * d + fz * s, h, b.z + fz * d - fx * s, b.x, th, b.z]
}
const wt = g.wishingTree.slot, wg = g.whisperingGarden.centre, sp = area('Secret spring'), sk = area('Stargazing terrace'), fb = area('Forest bonfire')
const gh1 = at('gallery_house_1'), temple = at('temple'), gh2 = at('gallery_house_2')
const REVIEW = {
  '02_panorama': [44, 40, 70, 2, 0, -22],
  '03_arrival_portal': [-0.9, 1.7, 51, -0.5, 2.4, 30],
  '04_artisan_street': [1.5, 3.0, 41, -1, 2.2, 18],
  '05_square_and_stage': [-7, 3.2, 9, 10, 2.6, -6],
  '06_wishing_tree': [1.5, 1.9, 15.5, wt.x, 3.2, wt.z],
  '07_mountain_table_new_spot': front('mountain_table', 15, 2.0, 2.6, 2),
  '08_chitthi_ghar_art_poetry_plot': front('chitthi_ghar', 13, 1.9, 2.6, -1),
  '09_house_of_fortune_chai_cards': front('fortune_cabin', 13, 1.9, 2.4, 1),
  '10_whispering_garden': [wg[0] + 1, 2.2, wg[1] + 10, wg[0], 1.0, wg[1] - 3],
  '10b_whispering_garden_close': [wg[0] - 5, 1.7, wg[1] - 1, wg[0] + 2, 1.0, wg[1] - 4],
  '11_cafe_valley_view': [32.4, 4.2, -18.5, 52, 0.5, -4],
  '12_spring': [sp[0] - 8, 2.4, sp[1] + 0.5, sp[0], 0.4, sp[1] - 0.5],
  '13_bonfire_hamlet': [-29.5, 3.2, -24, -32, 1.5, -46],
  '14_stargazing_and_temple': [sk[0] - 9, 2.4, sk[1] + 4, temple.x, 4, temple.z],
  '16_stream_panorama': [70, 45, 30, 30, 0, -30],
  '17_cafe_balcony_and_bridge': [38.6, 2.4, -34, 33, 1.2, -21],
  '18_spring_pool': [28, 2.5, -36, 35, 0, -41],
  '18b_spring_ritual_side': [39.5, 1.7, -37.2, 33.5, 0, -39.5],
  '19_village_stretch': [42.3, 1.7, -3.8, 53, 0, -1],
  '20_cascade': [52, 2.5, 3, 58.5, -2, 10],
  '21_cafe_lane_from_square': [1.5, 1.7, -12.8, 23, 2.6, -17],
  '22_cafe_door_arrival': [23.3, 1.7, -10.5, 23.3, 2.3, -17.5],
  '15_top_trail_hamlet': [gh2.x - 6, 3.0, gh2.z + 16, gh2.x + 4, 2.5, gh2.z],
}

/** Points every `step` metres along a polyline, with a look-ahead target. */
function walk(points, step, eye = 1.7, ahead = 10) {
  const seg = []
  for (let i = 1; i < points.length; i++) seg.push([points[i - 1], points[i], Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])])
  const total = seg.reduce((s, x) => s + x[2], 0)
  const pos = (d) => { for (const [a, b, l] of seg) { if (d <= l) return [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l]; d -= l } return points.at(-1) }
  const out = []
  for (let d = 0; d <= total; d += step) { const p = pos(d), q = pos(Math.min(total, d + ahead)); out.push({ d: Math.round(d), cam: [p[0], eye, p[1], q[0], eye + 0.4, q[1]] }) }
  return out
}
const rev = (a) => [...a].reverse()
const nearestIndex = (pts, p) => pts.reduce((best, q, i) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(pts[best][0] - p[0], pts[best][1] - p[1]) ? i : best), 0)
const upper = path('Upper path (Kashmiri hall, Whispering Garden, spring)')
// the main loop: gate, artisan street, square, the café lane to the café's door and back, the lane to the Whispering
// Garden, the upper path east to the spring, the stone steps up to the stars, the hidden scenic trail west, the bonfire, the west path and the poets' walk back to the square
const lane = path('Café lane (square to the International café)')
const loop = [...path('Artisan street'), [0, 0], ...lane, ...rev(lane), ...path('Lane to the Whispering Garden'), wg, ...upper.slice(nearestIndex(upper, wg)),
  ...path('Stone steps to the stars (hidden)').slice(2), sk, ...rev(path('Hidden scenic trail')), fb, ...rev(path('West path (bookshop, Kashmiri hall, bonfire)')),
  ...rev(path("Poets' walk (square to the literary café)")), [0, 0]]

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
async function open(light = 'dusk') {
  await page.goto(`${base}?town=new&test&light=${light}&layout=suggested&cam=0,40,40,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 90000 })
  await page.evaluate(() => window.__town.ready())
}
async function shot(cam, file, wait = 2200) {
  await page.evaluate((c) => window.__town.setCam(c), cam)
  await page.waitForTimeout(wait)
  await page.screenshot({ path: `${OUT}/${file}.png` })
}
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7)
await open()
const PICK = process.argv.find((a) => a.startsWith('--shots='))?.slice(8).split(',')
if (!ONLY || ONLY === 'review') for (const [name, cam] of Object.entries(REVIEW)) if (!PICK || PICK.some((k) => name.startsWith(k))) await shot(cam, name)
if (!ONLY || ONLY === 'tour') {
  const frames = walk(loop, 14)
  for (let i = 0; i < frames.length; i++) await shot(frames[i].cam, `tour/${String(i).padStart(2, '0')}_${frames[i].d}m`, 1500)
  console.log('tour frames', frames.length, 'loop metres', frames.at(-1).d)
}
if (!ONLY || ONLY === 'lights') {
  for (const light of ['twilight', 'night']) {
    await open(light)
    await shot(REVIEW['02_panorama'], `02_panorama__${light}`)
    await shot(REVIEW['05_square_and_stage'], `05_square_and_stage__${light}`)
    await shot(REVIEW['10_whispering_garden'], `10_whispering_garden__${light}`)
  }
}
if (!ONLY || ONLY === 'plan') {
  const svg = readFileSync('docs/layout/proposal/master_layout.svg', 'utf8')
  const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/)
  await page.setViewportSize({ width: Number(w), height: Number(h) })
  await page.setContent(`<html><body style="margin:0">${svg}</body></html>`)
  await page.screenshot({ path: `${OUT}/01_master_plan.png` })
}
console.log(JSON.stringify({ errors }))
await browser.close()
