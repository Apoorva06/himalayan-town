// Signage and map check (fix 10, 7 Dec 2026): the junction fingerposts seen from the road, the town map, and the
// House of Fortune prompts, in the suggested layout.
//     node scripts/diag/signage-check.mjs <outDir> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const [out = 'signage', base = 'http://localhost:5220'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
const errors = []; page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(`${base}/?town=new&layout=suggested&test=1&pose=entrance&light=twilight`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__nav && window.__town.toTown, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
await page.waitForTimeout(2000)
const posts = await page.evaluate(() => { const g = window.__town.scene.getObjectByName('fingerposts'); return g ? g.children.map((c) => [+c.position.x.toFixed(2), +c.position.z.toFixed(2), c.children.length - 2]) : [] })
console.log('posts', JSON.stringify(posts))
const report = { posts, shots: [] }
// stand 5 m from each post facing it
for (const [i, [x, z]] of posts.entries()) {
  await page.evaluate(([x, z]) => { const N = window.__nav; const a = Math.atan2(-x, -z) ; N.player.x = x + 5 * Math.sin(a + Math.PI); N.player.z = z + 5 * Math.cos(a + Math.PI); N.player.heading = Math.atan2(x - N.player.x, z - N.player.z) }, [x, z])
  await page.waitForTimeout(2500)
  await page.screenshot({ path: join(out, `post-${i}.jpg`), type: 'jpeg', quality: 72 })
}
// the map
await page.keyboard.press('m'); await page.waitForTimeout(800)
await page.screenshot({ path: join(out, 'map.jpg'), type: 'jpeg', quality: 72 })
await page.keyboard.press('Escape')
// the House of Fortune: stand at each prompt point and read the prompt line
const prompts = await page.evaluate(() => window.__town && null)
const hof = await page.evaluate(async () => { const out = []; for (const id of ['mithu_station', 'free_tarot_station', 'booking_point', 'tarot_room', 'astrology_room']) out.push(id); return out })
for (const id of hof) {
  const at = await page.evaluate((id) => window.__promptsNow?.().find((p) => p.id.endsWith(id)), id)
  if (!at) { report.shots.push({ id, error: 'no prompt' }); continue }
  await page.evaluate(([x, z]) => { const N = window.__nav; N.player.x = x; N.player.z = z }, [at.x, at.z])
  await page.waitForTimeout(1200)
  const text = await page.evaluate(() => document.querySelector('[role=status]')?.textContent ?? '')
  report.shots.push({ id, text })
  await page.screenshot({ path: join(out, `prompt-${id}.jpg`), type: 'jpeg', quality: 72 })
}
console.log(JSON.stringify(report.shots))
report.errors = errors
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1))
await browser.close()
