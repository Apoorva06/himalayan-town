// Calibrates the colour of a venue's lit-window cards (far-away low detail, T2) against the real interior.
//
//     node scripts/calibrate-window-cards.mjs [baseUrl]          (build and preview on 4173 first)
//
// For each spot, renders the same view twice: the full interior (?detail=full) and the cards (?detail=low). The pixels that
// differ are the windows. Reports the average colour of the real interior there (upper and lower half of the windows) and
// of the cards, so the card colours in src/world/config/venueDetail.ts can be set to match: then the cross-fade between
// them has nothing visible to jump.
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:4173'
const SPOTS = (process.env.SPOTS ?? 'vd-ic-door,vd-street,vd-square').split(',')
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const shot = async (spot, detail) => {
  await page.goto(`${base}/?test=1&shot=${spot}&detail=${detail}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.locator('canvas').waitFor()
  await page.waitForTimeout(Number(process.env.WARM ?? 7000))
  return (await page.screenshot({ type: 'png', timeout: 120000 })).toString('base64')
}
const total = { full: [[0, 0, 0, 0], [0, 0, 0, 0]], low: [[0, 0, 0, 0], [0, 0, 0, 0]] }
for (const spot of SPOTS) {
  const full = await shot(spot, 'full'), low = await shot(spot, 'low')
  const r = await page.evaluate(async ([a, b]) => {
    const load = async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height) }
    const A = await load(a), B = await load(b), w = A.width, h = A.height
    // window pixels: where the two renders differ clearly
    const rows = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, d = Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2])
      if (d > 24) rows.push([y, i])
    }
    if (!rows.length) return null
    const ys = rows.map((r) => r[0]).sort((p, q) => p - q), mid = ys[Math.floor(ys.length / 2)]
    const acc = (D) => { const o = [[0, 0, 0, 0], [0, 0, 0, 0]]; for (const [y, i] of rows) { const k = y < mid ? 0 : 1; o[k][0] += D.data[i]; o[k][1] += D.data[i + 1]; o[k][2] += D.data[i + 2]; o[k][3]++ } return o }
    return { pixels: rows.length, full: acc(A), low: acc(B) }
  }, [full, low])
  if (!r) { console.log(`${spot}: no difference found`); continue }
  const hex = (o) => '#' + o.slice(0, 3).map((v) => Math.round(v / o[3]).toString(16).padStart(2, '0')).join('')
  console.log(`${spot}: ${r.pixels} window pixels; interior top ${hex(r.full[0])} bottom ${hex(r.full[1])}; cards top ${hex(r.low[0])} bottom ${hex(r.low[1])}`)
  for (const k of ['full', 'low']) for (const h of [0, 1]) for (let c = 0; c < 4; c++) total[k][h][c] += r[k][h][c]
}
const hex = (o) => '#' + o.slice(0, 3).map((v) => Math.round(v / Math.max(1, o[3])).toString(16).padStart(2, '0')).join('')
console.log(`ALL: interior top ${hex(total.full[0])} bottom ${hex(total.full[1])}; cards top ${hex(total.low[0])} bottom ${hex(total.low[1])}`)
await browser.close()
