// W01 terrain review images, laptop GPU through ANGLE, dev server:
//   node scripts/shoot-terrain.mjs [baseUrl] [--flat] [--shots=a,b] [--perf]
// Writes docs/renders/terrain/{before,after}/. Camera and target heights are metres above the ground under them (the
// terrain's own heights when ?terrain=1), so the same views frame both the flat town (before) and the hillside (after).
// --perf: FPS and draw calls at the standard poses on the high and low tiers (printed as JSON).
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5212/'
const FLAT = process.argv.includes('--flat')
const OUT = `docs/renders/terrain/${FLAT ? 'before' : 'after'}`
mkdirSync(OUT, { recursive: true })
const g = JSON.parse(readFileSync('src/world/config/townGround.proposal.json', 'utf8'))
const lb = JSON.parse(readFileSync('src/world/config/townBuildings.proposal.json', 'utf8')).buildings
const at = (id) => lb.find((b) => b.id === id)
const area = (n) => g.areas.find((a) => a.name === n).centre
const sp = area('Secret spring'), sk = area('Stargazing terrace'), fb = area('Forest bonfire'), farm = at('farmhouse')
// [x, y, z, tx, ty, tz, absoluteTarget?, absoluteCamera?] (absolute heights: above the gate datum, plus the café's floor)
const VIEWS = {
  '01_panorama': [44, 40, 74, 2, 0, -22],
  '02_arrival_up_the_street': [-0.9, 1.7, 53, -0.5, 2.6, 28],
  '03_square_down_to_valley': [0.5, 1.75, 9.5, -2, -16, 150, true],
  '04_cafe_balcony_valley': [32.6, 4.3, -18.5, 140, -26, -14, true, true],
  '05_bonfire_clearing': [fb[0] + 9, 1.8, fb[1] + 11, fb[0], 0.6, fb[1]],
  '06_spring_and_stargazing': [sp[0] - 9, 2.0, sp[1] + 6, sk[0] + 2, 0.5, sk[1]],
  '07_farm_terraces': [farm.x + 2, 6, farm.z - 16, farm.x + 18, -2.0, farm.z + 12],
  '08_street_from_square': [1.5, 1.7, 14, -2, 1.6, 44],
}
const PANO_LIGHTS = ['dusk', 'twilight', 'night']

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
async function open(light = 'dusk', extra = '') {
  await page.goto(`${base}?town=new&test&light=${light}&layout=suggested${FLAT ? '' : '&terrain=1'}${extra}&cam=0,40,40,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 90000 })
  await page.evaluate(() => window.__town.ready())
}
async function place(v) {
  await page.evaluate((v) => {
    const gy = window.__terrain?.groundY ?? (() => 0)
    const [x, y, z, tx, ty, tz, abs, absCam] = v
    const cafe = window.__terrain ? 0 : -2.5 // the flat town has the café floor at 0
    window.__town.setCam([x, absCam ? y + cafe : y + gy(x, z), z, tx, abs ? ty : ty + gy(tx, tz), tz])
  }, v)
}
async function shot(v, file, wait = 2500) {
  await place(v)
  await page.waitForTimeout(wait)
  await page.screenshot({ path: `${OUT}/${file}.png` })
}
const PICK = process.argv.find((a) => a.startsWith('--shots='))?.slice(8).split(',')
const want = (n) => !PICK || PICK.some((k) => n.startsWith(k))
if (process.argv.includes('--perf')) {
  const poses = { arrival: VIEWS['02_arrival_up_the_street'], square: VIEWS['03_square_down_to_valley'], street: VIEWS['08_street_from_square'], cafe_balcony: VIEWS['04_cafe_balcony_valley'], overview: VIEWS['01_panorama'] }
  const out = {}
  for (const tier of ['high', 'low']) {
    await page.addInitScript((q) => { try { const k = Object.keys(localStorage).find((x) => x.includes('settings')) ?? 'himalayan-town-settings'; const v = JSON.parse(localStorage.getItem(k) ?? '{}'); localStorage.setItem(k, JSON.stringify({ ...(v.state ? v : { state: v }), state: { ...(v.state ?? v), quality: q } })) } catch { /* default tier */ } }, tier)
    await open('dusk', '&perf')
    for (const [name, v] of Object.entries(poses)) {
      await place(v)
      await page.waitForTimeout(3500)
      out[`${tier}:${name}`] = await page.evaluate(() => ({ fps: Math.round(window.__town.stats.fps), calls: window.__town.stats.calls, triangles: window.__town.stats.triangles }))
    }
  }
  console.log(JSON.stringify(out, null, 1))
} else {
  await open('dusk')
  for (const [name, v] of Object.entries(VIEWS)) if (want(name)) await shot(v, name)
  for (const light of PANO_LIGHTS.slice(1)) {
    if (!want('01_panorama')) break
    await page.evaluate((l) => window.__town.store.getState().setLight(l), light)
    await shot(VIEWS['01_panorama'], `01_panorama_${light}`, 3500)
  }
}
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors')
await browser.close()
