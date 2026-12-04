// The International café under the Material Playground's lighting presets (golden dusk, blue twilight, starry night), to check
// that the baked lamp and fire light stays consistent as the town's light changes. The café sits at the playground's origin,
// so cameras are in café-local coordinates (town position minus the café centre 25, -22).
// Usage: node scripts/shoot-cafe-lighting.mjs [outDir] [baseUrl] [look v4|v5]   (GPU=1 for the laptop's graphics card)
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const out = process.argv[2] ?? 'docs/cafe/v5/compare/lighting'
const base = process.argv[3] ?? 'http://localhost:4173'
const look = process.argv[4] ?? 'v5'
const lights = ['dusk', 'twilight', 'night']
const views = {
  exterior: { p: [13.5, 3.4, 14.5], t: [-0.5, 2.8, 1] },
  communal: { p: [1.6, 1.62, 3.0], t: [-3.4, 0.95, -0.6] },
  fireplace: { p: [0.5, 1.6, 2.6], t: [0.5, 0.85, -2.4] },
}
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: process.env.GPU ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${base}/?playground=1&subject=cafe&test=1&cafeLook=${look}`)
await page.waitForFunction(() => typeof window.__pgView === 'function' && typeof window.__pgSet === 'function', null, { timeout: 120000 })
await page.waitForFunction(() => window.__cafeLightMaps === undefined || window.__cafeLightMaps >= 3, null, { timeout: 120000 })
await page.addStyleTag({ content: '#leva__root, [class*="leva-c-"] { display: none !important }' })
await page.waitForTimeout(8000)
for (const light of lights) {
  await page.evaluate((l) => window.__pgSet({ light: l }), light)
  for (const [name, v] of Object.entries(views)) {
    await page.evaluate(([p, t]) => window.__pgView(p, t), [v.p, v.t])
    await page.waitForTimeout(2500)
    const file = `${out}/${look}-${light}-${name}.png`
    await page.screenshot({ path: file, timeout: 240000 })
    console.log('wrote', file)
  }
}
await browser.close()
if (errors.length) { console.log('page errors:', [...new Set(errors)]); process.exit(1) }
