// Review screenshots of the International café from fixed cameras (src/app/testMode.ts SHOTS) and the walking camera (POSES).
// Usage: node scripts/shoot-international-cafe.mjs [outDir] [baseUrl] [shot,shot,...]   (start `npx vite preview --port 4173` first)
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const out = process.argv[2] ?? 'docs/cafe/screenshots/international-cafe'
const base = process.argv[3] ?? 'http://localhost:4173'
const all = ['ic-front', 'ic-entrance', 'ic-three-quarter', 'ic-gallery', 'ic-east', 'ic-corner', 'ic-balcony', 'ic-bay', 'ic-top', 'ic-counter', 'ic-glass', 'ic-bridge', 'ic-stream', 'ic-mountains']
const shots = process.argv[4] ? process.argv[4].split(',') : all
const walks = process.argv[4] ? [] : ['ic-doorstep', 'ic-inside', 'ic-balcony', 'ic-bridge']
mkdirSync(out, { recursive: true })
// GPU=1: the laptop's own graphics card (Direct3D 11 through ANGLE), much faster than the software renderer
const browser = await chromium.launch({ args: process.env.GPU ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
/** Waits until the 3D scene has really drawn (pixel spread above 15), up to 60 s: the first load after a build is slow. */
async function settle(page) {
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(3000)
    const png = (await page.screenshot({ timeout: 240000 })).toString('base64')
    const spread = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0)
      const d = ctx.getImageData(0, 0, c.width, c.height).data
      let sum = 0, sq = 0, n = 0
      for (let k = 0; k < d.length; k += 16) { const v = (d[k] + d[k + 1] + d[k + 2]) / 3; sum += v; sq += v * v; n++ }
      return Math.sqrt(sq / n - (sum / n) ** 2)
    }, png)
    if (spread > 15) {
      // the café's baked light maps (v5) load after the first frame: wait for all three
      await page.waitForFunction(() => window.__cafeLightMaps === undefined || window.__cafeLightMaps >= 3, null, { timeout: 120000 })
      await page.waitForTimeout(4000); return
    }
  }
  throw new Error('the scene never rendered')
}
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
for (const s of shots) {
  await page.goto(`${base}/?test=1&shot=${s}${process.env.FIGURES ? '&figures=1' : ''}${process.env.LOOK ? '&cafeLook=' + process.env.LOOK : ''}`)
  await page.locator('canvas').waitFor()
  await settle(page)
  await page.screenshot({ path: `${out}/${s}.png`, timeout: 240000 })
  console.log('wrote', `${out}/${s}.png`)
}
for (const w of walks) {
  await page.goto(`${base}/?test=1&pose=${w}`)
  await page.locator('canvas').waitFor()
  await settle(page)
  await page.screenshot({ path: `${out}/walk-${w}.png` })
  console.log('wrote', `${out}/walk-${w}.png`)
}
await browser.close()
if (errors.length) { console.log('page errors:', [...new Set(errors)]); process.exit(1) }
