// Wishing ritual POC: review screenshots and measurements (FPS, draw calls, GPU memory estimate).
//   npx vite --port 5196   (in another terminal)   then   node tools/ritual/capture.mjs [--no-shots | --shots-only]
// Headless Chrome on the laptop GPU (ANGLE D3D11), vsync off so FPS is uncapped. The "low, CPU x4" rows add
// Chrome DevTools CPU throttling; the GPU cannot be throttled. It also walks the ritual with real key presses.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = resolve(ROOT, 'docs/renders/ritual')
const BASE = process.env.RITUAL_URL ?? 'http://localhost:5196/?ritual=1'
const shots = !process.argv.includes('--no-shots')
const measureRuns = !process.argv.includes('--shots-only')
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const problems = [], checks = []
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`page: ${e.message}`))
const r = (fn, ...args) => page.evaluate(([f, a]) => window.__ritual[f](...a), [fn, args])
const wait = (ms) => page.waitForTimeout(ms)
const check = (name, ok, detail = '') => { checks.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`) }

async function open(query) {
  await page.goto(`${BASE}&${query}`, { timeout: 180_000 })
  await page.waitForFunction(() => window.__ritual && window.__ritual.stats().fps > 0, null, { timeout: 180_000 })
  await wait(1200)
}
async function shot(name) { if (shots) await page.screenshot({ path: resolve(OUT, `${name}.png`) }) }
const closeUp = async () => { const [x, z] = await r('pos'); await r('setCam', Math.atan2(-x, -z) + Math.PI + 0.6, 0.12, 2.4); await wait(900) }
const squareView = async () => { await r('teleport', 'fir'); await r('setCam', -0.9, 0.22, 15) }
async function measure(seconds = 5) {
  await wait(1500)
  const s = []
  for (let i = 0; i < seconds * 2; i++) { await wait(500); s.push(await r('stats')) }
  const fps = s.map((x) => x.fps), last = s[s.length - 1], avg = fps.reduce((a, b) => a + b) / fps.length
  return { fps: Math.round(avg), fpsMin: Math.round(Math.min(...fps)), calls: last.calls, triangles: last.triangles, lights: last.lights, gpuMB: +last.gpuMB.toFixed(1) }
}

const results = []
await open('tier=high&light=night&wishes=0')
const renderer = await page.evaluate(() => window.__ritual.renderer)

if (measureRuns) {
  for (const [tier, throttle] of [['high', 1], ['low', 1], ['low', 4]]) {
    await open(`tier=${tier}&light=night&wishes=0`)
    const cdp = await page.context().newCDPSession(page)
    await squareView()
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
    for (const n of [0, 50, 200, 500]) { await r('setCount', n); results.push({ view: 'square', tier, cpuThrottle: throttle, wishes: n, ...(await measure()) }) }
    await r('setCeremony', true)
    results.push({ view: 'square+ceremony', tier, cpuThrottle: throttle, wishes: 500, ...(await measure()) })
    await r('setCeremony', false)
    await r('teleport', 'spring')
    results.push({ view: 'spring (reflection)', tier, cpuThrottle: throttle, wishes: 500, ...(await measure()) })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  }
  for (const x of results) console.log(`${x.view.padEnd(20)} ${x.tier.padEnd(4)} cpu×${x.cpuThrottle} wishes ${String(x.wishes).padStart(3)}  ${String(x.fps).padStart(4)} fps (min ${x.fpsMin})  ${x.calls} calls  ${(x.triangles / 1000).toFixed(0)}k tris  lights ${x.lights}  ~${x.gpuMB} MB`)
}

// --- the hands-on journey, with real input
await open('tier=high&light=lantern&wishes=120')
await shot('walk-0-start')
const p0 = await r('pos')
await page.mouse.click(800, 450) // focus the canvas (a click also sets a walk target; cleared by the keys)
await page.keyboard.down('w'); await wait(2000); await page.keyboard.up('w')
const p1 = await r('pos')
check('W walks forward', Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 1.5, `moved ${Math.hypot(p1[0] - p0[0], p1[1] - p0[1]).toFixed(1)} m`)
await page.mouse.move(800, 300); await page.mouse.down(); await page.mouse.move(950, 320, { steps: 8 }); await page.mouse.up()
await page.mouse.wheel(0, 300)
await wait(600); await shot('walk-1-on-path')
await page.mouse.click(800, 820); await wait(1500)
const p2 = await r('pos')
check('click on the ground walks there', Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) > 0.5)
await r('teleport', 'spring'); await wait(4000)
check('spring zone detected', (await r('zone')) === 'spring')
await shot('spring-1-reflection-high')
await page.keyboard.press('e'); await wait(500)
check('E opens the wish card', (await r('phase')) === 'writing')
await page.locator('textarea').fill('May my mother walk in the hills again · माँ फिर पहाड़ों में चलें')
await wait(700); await shot('spring-2-write-private')
await page.getByLabel('Share anonymously').check(); await wait(300); await shot('spring-3-write-share-ticked')
await page.getByLabel('Share anonymously').uncheck()
await page.getByRole('button', { name: /Done/ }).click(); await wait(400)
check('wish carried', (await r('phase')) === 'carrying')
await r('setCam', 2.6, 0.25, 4); await wait(900); await shot('carry-1-in-hand')
await r('teleport', 'fir'); await wait(1500)
check('fir zone + tie marker', ['fir', 'tie'].includes(await r('zone')))
await r('setCam', -0.9, 0.3, 9); await wait(800); await shot('carry-2-tie-here')
await r('teleport', 'tie'); await wait(800)
check('tie zone', (await r('zone')) === 'tie')
await page.keyboard.press('e')
// the bloom, filmed by the close-up camera (ages are seconds after the ribbon is tied; drift 3.2 s, opening 4.5 s)
// screenshots stall the headless renderer for seconds, so each frame holds the bloom at an exact age
const atAge = async (x) => { await page.evaluate((v) => window.__ritualWorld.freeze(v), x); await wait(1800) }
for (const [age, name] of [[1.6, 'bloom-0-bud-drifting-up'], [3.3, 'bloom-1-bud'], [4.6, 'bloom-2-opening'], [5.6, 'bloom-3-half-open'], [7.9, 'bloom-4-full'], [11.8, 'bloom-5-whole-fir']]) {
  await atAge(age); await shot(name)
}
await page.evaluate(() => window.__ritualWorld.freeze(null))
check('wish tied', (await r('phase')) === 'tied')
await closeUp()
await shot('privacy-1-private-self')
await page.getByRole('button', { name: 'Another visitor', exact: true }).click(); await wait(800)
await shot('privacy-2-private-as-other')

// shared + moderated
await open('tier=high&light=lantern&wishes=120')
await r('teleport', 'spring'); await wait(1500); await page.keyboard.press('e')
await page.locator('textarea').fill('Snow for the orchards this year · बाग़ों में बर्फ़ आए')
await page.getByLabel('Share anonymously').check()
await page.getByRole('button', { name: /Done/ }).click()
await r('teleport', 'fir'); await wait(1000); await r('teleport', 'tie'); await wait(500); await page.keyboard.press('e'); await wait(6000)
await closeUp()
await shot('privacy-3-shared-pending-self')
await page.getByRole('button', { name: 'Another visitor', exact: true }).click(); await wait(800)
await shot('privacy-4-shared-pending-as-other')
await page.getByRole('button', { name: 'Approve as moderator' }).click(); await wait(800)
await shot('privacy-5-shared-approved-as-other')
await r('setPanelOpen', false); await r('teleport', 'board'); await wait(2500); await shot('privacy-6-town-board')
await r('setLight', 'night'); await wait(3200); await shot('board-night-slip-changing')
await r('setLight', 'dusk'); await r('teleport', 'board'); await wait(1500); await shot('board-dusk')
// replay the bloom from the dev panel
await r('setPanelOpen', true); await wait(300)
await page.getByRole('button', { name: 'Replay bloom (close-up)' }).click()
await atAge(5.0); await shot('bloom-replay-opening'); await page.evaluate(() => window.__ritualWorld.freeze(null))

// tiers, lights, ceremony
for (const [tier, light] of [['low', 'lantern'], ['high', 'night'], ['low', 'night'], ['high', 'dusk']]) {
  await open(`tier=${tier}&light=${light}&wishes=120`); await r('teleport', 'spring'); await wait(4000); await shot(`spring-reflection-${tier}-${light}`)
}
for (const light of ['dusk', 'lantern', 'night']) { await open(`tier=high&light=${light}&wishes=200`); await squareView(); await wait(1500); await shot(`square-200-${light}`) }
await open('tier=high&light=night&wishes=500'); await squareView(); await wait(1500); await shot('square-500-night')
await r('setCeremony', true); await wait(2500); await shot('ceremony-wave-2s'); await wait(5000); await shot('ceremony-together-7s')

const out = { date: new Date().toISOString(), url: BASE, renderer, viewport: '1600x900', results, checks, problems }
writeFileSync(resolve(OUT, measureRuns ? 'measurements.json' : 'journey.json'), JSON.stringify(out, null, 2))
console.log(`renderer: ${renderer}\nchecks: ${checks.filter((c) => c.ok).length}/${checks.length}\nproblems: ${problems.length ? problems.slice(0, 5).join('\n') : 'none'}`)
await browser.close()
