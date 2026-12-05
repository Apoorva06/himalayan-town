// Lists every mesh in view from one walking pose, to identify unnamed groups (owner, triangles, materials, shadows).
//     node scripts/identify-meshes.mjs <pose> <heading> <out.json> [baseUrl]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const [pose = 'ic-inside', heading, out = 'meshes.json', base = 'http://localhost:5173'] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.goto(`${base}/?test=1&perf=1&pose=${pose}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => typeof window.__perfMeshes === 'function' && typeof window.__player === 'function', null, { timeout: 180000 })
await page.waitForTimeout(12000)
if (heading !== undefined && heading !== '-') {
  // turn with the keys until facing the wanted heading
  for (let i = 0; i < 40; i++) {
    const h = (await page.evaluate(() => window.__player())).heading, d = Math.atan2(Math.sin(+heading - h), Math.cos(+heading - h))
    if (Math.abs(d) < 0.1) break
    await page.keyboard.down(d > 0 ? 'a' : 'd'); await page.waitForTimeout(Math.min(400, Math.abs(d) * 300)); await page.keyboard.up(d > 0 ? 'a' : 'd')
  }
  await page.waitForTimeout(3000)
}
const meshes = await page.evaluate(() => window.__perfMeshes())
const stats = await page.evaluate(() => window.__perfOverlay())
await page.screenshot({ path: out.replace(/\.json$/, '.jpg'), type: 'jpeg', quality: 70 })
writeFileSync(out, JSON.stringify({ player: await page.evaluate(() => window.__player()), stats, meshes }, null, 1))
console.log(`${meshes.length} meshes in view; calls ${stats.calls}, triangles ${stats.triangles}`)
await browser.close()
