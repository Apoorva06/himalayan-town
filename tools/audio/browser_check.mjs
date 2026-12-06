// Headless browser check of the sound library (AUD-05, AUD-08, SND-L1, SND-M2, SND-M3).
//   node tools/audio/browser_check.mjs [http://127.0.0.1:5200]   (dev server must be running)
// For Chromium and (if installed: `npx playwright install webkit`) Playwright WebKit:
// - no audio requests and a suspended/absent AudioContext before the click; no console errors
// - canPlayType and the chosen format
// - every file of every sound decodes in BOTH formats (decodeAudioData), duration within 60 ms of the catalogue
// - decode time per collection and decoded memory after loading town + cafe + fortune
import { chromium, webkit } from '@playwright/test'

const base = process.argv[2] ?? 'http://127.0.0.1:5200'
const query = process.argv[3] ?? ''
const out = {}
for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) {
  let browser
  try { browser = await type.launch({ args: name === 'chromium' ? ['--autoplay-policy=user-gesture-required'] : [] }) } catch (e) {
    out[name] = { skipped: String(e).split('\n')[0] }
    continue
  }
  const page = await browser.newPage()
  const errors = []
  const audioRequests = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('request', (r) => { if (r.url().includes('/assets/audio/')) audioRequests.push(r.url()) })
  await page.goto(`${base}/?sound=1${query}`, { waitUntil: 'networkidle' })
  const ok = await page.waitForFunction(() => !!window.__sound, null, { timeout: 60000 }).then(() => true, () => false)
  if (!ok) { out[name] = { error: 'gallery did not load', consoleErrors: errors }; await browser.close(); continue }
  const before = { audioRequests: audioRequests.length, state: await page.evaluate(() => window.__sound.stats().state) }
  await page.getByRole('button', { name: 'Turn sound on' }).click()
  await page.waitForFunction(() => window.__sound.stats().state === 'running', null, { timeout: 10000 }).catch(() => {})
  const res = await page.evaluate(async () => {
    const e = window.__sound
    const a = document.createElement('audio')
    const can = { webm: a.canPlayType('audio/webm; codecs="opus"'), mp3: a.canPlayType('audio/mpeg') }
    const ctx = e.ctx
    const fails = []
    let checked = 0
    for (const s of e.catalogue.values()) for (const v of s.variants) for (const fmt of ['webm', 'mp3']) {
      try {
        const buf = await ctx.decodeAudioData(await (await fetch(e.url(v.file, fmt))).arrayBuffer())
        checked++
        if (Math.abs(buf.duration - v.dur) > 0.06) fails.push(`${v.file}.${fmt}: duration ${buf.duration.toFixed(3)} vs ${v.dur}`)
      } catch (err) { fails.push(`${v.file}.${fmt}: ${err}`) }
    }
    const timing = {}
    for (const c of ['town', 'cafe', 'fortune']) {
      const t0 = performance.now()
      await e.loadCollections([c])
      timing[c] = Math.round(performance.now() - t0)
    }
    return { can, format: e.format, state: e.stats().state, checked, fails, timing, decodedMB: +e.stats().decodedMB.toFixed(1) }
  })
  out[name] = { before, ...res, consoleErrors: errors }
  await browser.close()
}
console.log(JSON.stringify(out, null, 1))
