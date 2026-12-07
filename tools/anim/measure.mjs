// Measures the animation playground in real, visible Chrome on this computer's graphics chip (dev server must run):
//   npx vite --port 5202   then   node tools/anim/measure.mjs [out.json]
// For each case: 4 s warm-up, then 10 s of samples of the playground's own stats (fps, draw calls, anim CPU ms, light
// count). Also checks: no console errors, the light count never changes, the tab-hidden pause, event de-duplication,
// and the review endpoint. The laptop is shared with other work, so treat fps as indicative.
import { chromium } from '@playwright/test'
import fs from 'node:fs'

const BASE = 'http://localhost:5202/?anim=1'
const out = process.argv[2] ?? 'docs/animation/measure.json'
// ANIM_SWIFTSHADER=1: software rendering, headless (when the GPU is busy with other work): fps is then meaningless,
// but animation CPU ms, light count, pause and de-duplication checks still hold
const SOFT = process.env.ANIM_SWIFTSHADER === '1'
const launch = () => chromium.launch({
  channel: 'chrome', headless: SOFT,
  args: [...(SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), '--ignore-gpu-blocklist', '--window-position=0,0', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
})
// a fresh browser per case: on a shared, busy GPU one lost WebGL context makes Chrome block the page for the session
let browser, page
const errors = []
async function fresh() {
  if (browser) await browser.close()
  browser = await launch()
  page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
}
const stats = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__animStats ?? null)))
const wait = (ms) => page.waitForTimeout(ms)

async function sample(query, label) {
  await fresh()
  await page.goto(`${BASE}${query}`)
  await page.waitForFunction(() => window.__animStats && window.__animStats.fps > 0, null, { timeout: 60000 })
  await wait(4000)
  const s = []
  for (let i = 0; i < 10; i++) { await wait(1000); s.push(await stats()) }
  const med = (k) => { const v = s.map((x) => x[k]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)] }
  const lights = [...new Set(s.map((x) => x.lights))]
  const r = { label, query, fps: med('fps'), fpsMin: Math.min(...s.map((x) => x.fps)), drawCalls: med('drawCalls'), triangles: med('triangles'), animCpuMs: med('animCpuMs'), tasks: s[0].tasks, lights }
  console.log(JSON.stringify(r))
  fs.appendFileSync(out + '.log', JSON.stringify(r) + '\n')
  return r
}

const results = { date: new Date().toISOString(), cases: [], checks: {} }
for (const [q, l] of [['&tier=high&off=1', 'all off (high)'], ['&tier=high', 'all on (high)'], ['&tier=high&avatar=1', 'all on + avatar (high)'],
  ['&tier=low', 'all on (low)'], ['&tier=low&off=1', 'all off (low)']]) {
  // one retry: a busy shared GPU sometimes loses the WebGL context while a page starts
  try { results.cases.push(await sample(q, l)) } catch { await page.waitForTimeout(5000).catch(() => {}); results.cases.push(await sample(q, l + ' (retry)')) }
}
await page.screenshot({ path: 'docs/animation/playground-low.png', timeout: 20000 }).catch(() => console.log('screenshot skipped (busy GPU)'))

// a screenshot at high, after a bird lift and a pick-card, for the review
await fresh()
await page.goto(`${BASE}&tier=high&avatar=1`)
await page.waitForFunction(() => window.__animStats && window.__animStats.fps > 0, null, { timeout: 60000 })
await wait(2500)
await page.getByRole('button', { name: 'birds.lift' }).click()
await page.getByRole('button', { name: 'mithu.pick.start' }).click()
await wait(2600)
await page.screenshot({ path: 'docs/animation/playground-high.png', timeout: 20000 }).catch(() => console.log('screenshot skipped (busy GPU)'))

// light count unchanged while toggling every animation off and on
const before = (await stats()).lights
for (const cb of await page.locator('input[type=checkbox]').all()) await cb.click()
await wait(1500)
const mid = (await stats()).lights
for (const cb of await page.locator('input[type=checkbox]').all()) await cb.click()
await wait(1500)
results.checks.lightCount = { before, allToggledOff: mid, after: (await stats()).lights }

// tab-hidden pause: the town clock stops while hidden and resumes after
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
await wait(800)
const h0 = (await stats()).time
await wait(2000)
const h1 = (await stats()).time
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
await wait(1500)
results.checks.hiddenPause = { timeWhileHidden: [h0, h1], stopped: h0 === h1, resumed: (await stats()).time > h1 }

// multiplayer de-duplication: the same event id twice plays once
const d0 = (await stats()).bus.duplicates
await page.getByRole('button', { name: 'same id twice' }).click()
await wait(700)
results.checks.dedupe = { duplicatesDropped: (await stats()).bus.duplicates - d0 }

// review endpoint round trip (restores the file afterwards)
const orig = await page.evaluate(() => fetch('/__anim-review').then((r) => r.text()))
const ok = await page.evaluate(async () => {
  await fetch('/__anim-review', { method: 'POST', body: JSON.stringify({ animations: { test: { status: 'approved', note: 'probe', at: 'now' } } }) })
  return (await (await fetch('/__anim-review')).json()).animations.test?.note === 'probe'
})
await page.evaluate((o) => fetch('/__anim-review', { method: 'POST', body: o }), orig)
results.checks.reviewEndpoint = ok
results.checks.avatar = await page.evaluate(async () => {
  const s = document.body.innerText.match(/walk clip ([\d.]+) m\/s · run clip ([\d.]+) m\/s · mixer ([\d.]+) ms · (\d+) tris/)
  return s ? { walkClip: +s[1], runClip: +s[2], mixerMs: +s[3], tris: +s[4] } : null
})
results.errors = errors.slice(0, 20)
console.log(JSON.stringify(results.checks), 'errors:', errors.length)
fs.writeFileSync(out, JSON.stringify(results, null, 2) + '\n')
await browser.close()
