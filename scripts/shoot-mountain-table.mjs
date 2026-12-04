// Review screenshots of The Mountain Table from fixed cameras (src/app/testMode.ts SHOTS).
// Usage: node scripts/shoot-mountain-table.mjs [outDir] [baseUrl]   (start `npx vite preview --port 4173` first)
import { chromium } from '@playwright/test'
import { mkdirSync, statSync } from 'node:fs'

const out = process.argv[2] ?? 'docs/cafe/screenshots'
const base = process.argv[3] ?? 'http://localhost:4173'
// fixed cameras (shot=) and the real walking camera (pose=), outside and inside
const shots = (process.env.SHOTS ?? 'mt-entrance,mt-evening,mt-front,mt-porch,mt-corner,mt-communal,mt-traveller,mt-fireplace,mt-interior,mt-interior-2,mt-top').split(',')
const walks = (process.env.WALKS ?? 'mt-doorstep,mt-inside').split(',').filter(Boolean)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
for (const s of shots) {
  const [view, flag] = s.split('+') // e.g. mt-interior+crowd adds &crowd=1 (22 seated adults and six standing visitors)
  const file = `${out}/${s.replace('+', '-')}.png`
  // the software renderer sometimes loses the 3D context under load and leaves an empty page: retry such frames
  for (let attempt = 1; attempt <= 3; attempt++) {
    await page.goto(`${base}/?test=1&shot=${view}${flag ? `&${flag}=1` : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await page.locator('canvas').waitFor()
    await page.waitForTimeout(9000)
    await page.screenshot({ path: file, timeout: 180000 })
    if (statSync(file).size > 20000) break
    console.log('blank frame, retrying', s)
  }
  console.log('wrote', file, statSync(file).size > 20000 ? '' : '(STILL BLANK)')
}
for (const w of walks) {
  await page.goto(`${base}/?test=1&pose=${w}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.locator('canvas').waitFor()
  await page.waitForTimeout(9000)
  await page.screenshot({ path: `${out}/walk-${w}.png`, timeout: 180000 })
  console.log('wrote', `${out}/walk-${w}.png`)
}
await browser.close()
if (errors.length) { console.log('page errors:', errors); process.exit(1) }
