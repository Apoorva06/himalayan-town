// Quick travel in the integrated town (?town=new&layout=suggested): travel to every destination, check each arrival is a
// free walkable spot that is not a stuck spot, that the Map (M) and Go to (G) panels never overlap and Esc closes both;
// screenshots of the panel and three arrivals into docs/renders/travel/.
//   node tools/travel/check_travel.mjs   (needs the dev server: npx vite --port 5236 --host)
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = path.join(ROOT, 'docs', 'renders', 'travel')
const URL = process.env.TRAVEL_URL ?? 'http://localhost:5236/'
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(`${URL}?town=new&layout=suggested&anim=town&pose=entrance`, { waitUntil: 'domcontentloaded', timeout: 240000 })
await page.waitForFunction(() => window.__travel && document.querySelector('[data-testid="travel-open"]'), null, { timeout: 180000 })
await page.waitForTimeout(4000)
const results = []
const SHOTS = new Set(['temple', 'house_of_fortune', 'whispering_garden'])
const ids = await page.evaluate(() => window.__travel.DESTINATIONS.map((d) => d.id))
for (const id of ids) {
  const r = await page.evaluate(async (id) => {
    const t = window.__travel
    const a = await t.travelTo(id)
    if (!a) return { id, ok: false, why: 'no arrival' }
    const p = t.player, free = !t.arrivalBlocked(p.x, p.z)
    // not a stuck spot: a visitor can step away in at least 3 of 8 directions (0.6 m)
    let dirs = 0
    for (let k = 0; k < 8; k++) { const ang = (k * Math.PI) / 4; if (!t.blocked(p.x + Math.sin(ang) * 0.6, p.z + Math.cos(ang) * 0.6)) dirs++ }
    const atArrival = Math.hypot(p.x - a.x, p.z - a.z) < 0.01
    return { id, ok: free && dirs >= 3 && atArrival, free, dirs, x: +p.x.toFixed(2), z: +p.z.toFixed(2), heading: +p.heading.toFixed(2) }
  }, id)
  results.push(r)
  if (SHOTS.has(id)) { await page.waitForTimeout(2500); await page.screenshot({ path: path.join(OUT, `arrival-${id}.png`) }) }
  console.log(JSON.stringify(r))
}
// panels: G opens Go to; M opens the map and closes Go to; G again closes the map; Esc closes both
const state = () => page.evaluate(() => ({ travel: !!document.querySelector('[data-testid="travel-panel"]'), map: !document.querySelector('[aria-label="Open the town map"]') }))
await page.keyboard.press('g'); const s1 = await state()
await page.screenshot({ path: path.join(OUT, 'panel-go-to.png') })
await page.keyboard.press('m'); const s2 = await state()
await page.keyboard.press('g'); const s3 = await state()
await page.keyboard.press('Escape'); const s4 = await state()
await page.keyboard.press('m'); await page.keyboard.press('Escape'); const s5 = await state()
const panels = { gOpensTravel: s1.travel && !s1.map, mSwitchesToMap: s2.map && !s2.travel, gSwitchesBack: s3.travel && !s3.map, escClosesBoth: !s4.travel && !s4.map, escClosesMap: !s5.map }
console.log('panels', JSON.stringify(panels))
writeFileSync(path.join(OUT, 'check.json'), JSON.stringify({ results, panels, errors }, null, 1))
console.log(`arrivals ok ${results.filter((r) => r.ok).length}/${results.length}; errors ${errors.length}`)
await browser.close()
