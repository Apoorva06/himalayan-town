// Where does the town's load time go? (7 Dec 2026) A fresh browser profile (empty HTTP cache), the review link, then:
// the reveal's phases (houses, looks, venues, shops, shader compile), when each venue mounted, the biggest downloads, and
// main-thread long tasks. All times in ms from navigation start.
//     node scripts/diag/load-time.mjs <out.json> [url=http://localhost:5220/?town=new&layout=suggested&anim=town]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const [out = 'load-time.json', url = 'http://localhost:5220/?town=new&layout=suggested&anim=town'] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.addInitScript(() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] }) })
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 })
await page.waitForFunction(() => window.__town?.store?.getState().revealed, null, { timeout: 300000, polling: 200 })
const revealedSeen = await page.evaluate(() => Math.round(performance.now()))
// the far venues prepared after the reveal (load time L2)
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 300000, polling: 200 }).catch(() => {})
const r = await page.evaluate(() => {
  const res = performance.getEntriesByType('resource').map((e) => ({ name: e.name.replace(location.origin, ''), start: Math.round(e.startTime), end: Math.round(e.responseEnd), kb: Math.round((e.transferSize || e.encodedBodySize) / 1024) }))
  const nav = performance.getEntriesByType('navigation')[0]
  return {
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd), revealed: Math.round(performance.now()),
    phases: window.__town.stats.town.loadPhases, venues: window.__town.venueMountedAt,
    requests: res.length, totalMB: +(res.reduce((s, e) => s + e.kb, 0) / 1024).toFixed(1), jsModules: res.filter((e) => /\.(t|j)sx?(\?|$)/.test(e.name)).length,
    biggest: res.sort((a, b) => b.kb - a.kb).slice(0, 12), slowest: [...res].sort((a, b) => b.end - a.end).slice(0, 8),
    longTasks: window.__long.filter((l) => l[1] > 200),
  }
})
r.revealedSeen = revealedSeen
// a returning visit: reload with the HTTP and shader caches now filled
const second = process.env.RETURNING ? await (async () => {
  await page.close() // only one tab at a time
  // a second tab in the same browser profile: HTTP cache and GPU shader cache filled by the first visit
  const p2 = await page.context().newPage()
  await p2.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 })
  await p2.waitForFunction(() => window.__town?.store?.getState().revealed, null, { timeout: 300000, polling: 200 })
  const t = await p2.evaluate(() => ({ revealed: Math.round(performance.now()), phases: { ...window.__town.stats.town.loadPhases } }))
  await p2.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 300000, polling: 200 }).catch(() => {})
  const d = await p2.evaluate(() => window.__town.stats.town.loadPhases.distantReady ?? null)
  await p2.close()
  return { ...t, distantReady: d }
})() : null
r.returning = second
console.log(JSON.stringify({ ...r, biggest: undefined, slowest: undefined }, null, 1))
writeFileSync(out, JSON.stringify(r, null, 1))
await browser.close()
