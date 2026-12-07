// Review screenshots of the shops preview (?venue=shops) into docs/renders/shops/, with the preview's stats per shot.
//   node tools/shops/shoot.mjs [shot[@time][#state][~low] ...]     (needs the dev server: npx vite --port 5204)
// Without arguments: the standard review set (street at dusk and lantern evening, every shop open and opening_soon,
// window and sign close-ups, the far version).
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = path.join(ROOT, 'docs', 'renders', 'shops')
const URL = process.env.SHOPS_URL ?? 'http://localhost:5204/'
const IDS = ['pashmina', 'kashmiri-crafts', 'kahwa', 'woollens', 'everlasting-garden', 'popup']
const walk = [...Array(9).keys()].flatMap((k) => [`walkf-${k}@evening`]).concat([...Array(9).keys()].map((k) => `walkb-${k}@evening`))
const standard = [
  'street@dusk', 'street@night', 'street#open@dusk', 'street#open@evening', 'aerial@dusk',
  ...IDS.flatMap((id) => [`approach-${id}#open@evening`, `front-${id}#open@dusk`, `front-${id}#open@evening`, `window-${id}#open@evening`, `counter-${id}#open@evening`, `front-${id}#opening_soon@evening`, `sign-${id}@evening`]),
  'loft-everlasting-garden@evening', 'table-everlasting-garden@evening', 'window-kahwa#opening_soon@evening', 'side-pashmina@evening', 'far-kahwa@evening', 'front-woollens#link_out@evening', 'street@dusk~low',
]
const shots = process.argv[2] === 'walk' ? walk : process.argv[2] === 'r9' ? [...IDS.flatMap((id) => [`front-${id}@dusk`, `front-${id}@evening`, `window-${id}@evening`])] : process.argv.length > 2 ? process.argv.slice(2) : standard
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push(String(e)))
const log = []
for (const spec of shots) {
  const m = spec.match(/^([^@#~+]+)(?:#([a-z_]+))?(?:@([a-z]+))?(~low)?(\+[a-z=&]+)?$/)
  const [, shot, state, time = 'evening', low, extra] = m
  const q = new URLSearchParams({ venue: 'shops', shot, time, ...(state ? { state } : {}), ...(low ? { q: 'low' } : {}), ...(shot.startsWith('stone') ? { stonetest: '1' } : {}) })
  if (extra) for (const kv of extra.slice(1).split('&')) { const [k, v = '1'] = kv.split('='); q.set(k, v) }
  await page.goto(`${URL}?${q}`)
  await page.waitForFunction(() => window.__shops?.ready, null, { timeout: 120000 })
  await page.waitForTimeout(1500)
  const stats = await page.evaluate(() => JSON.parse(JSON.stringify(window.__shops)))
  if (shot.startsWith('stone')) stats.wallRGB = await page.evaluate(() => window.__stoneMeasure())
  const name = spec.replace(/[@#~+=&]/g, '_')
  await page.screenshot({ path: path.join(OUT, `${name}.png`) })
  log.push({ shot: spec, ...stats })
  console.log(`${name}: ${stats.wallRGB ? 'wall RGB ' + stats.wallRGB + ', ' : ''}${stats.fps} fps, ${stats.calls} calls, ${(stats.triangles / 1000).toFixed(1)}k tris, ${stats.pointLights} point lights, atlas ${stats.atlas}`)
}
const budget = await page.evaluate(() => window.__shopsBudget())
writeFileSync(path.join(OUT, 'stats.json'), JSON.stringify({ shots: log, budget, errors }, null, 1))
console.log('budget', JSON.stringify(budget))
if (errors.length) console.log('console errors:', errors.slice(0, 8))
await browser.close()
