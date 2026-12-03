// V04.5 fallback check: the new town still renders when a house model and a venue's files are missing (simulated 404s).
//   node scripts/check-v04-fallbacks.mjs [baseUrl]
import { chromium } from '@playwright/test'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
await p.route('**/models/houses/tower_a_lod0.glb', (r) => r.fulfill({ status: 404, body: 'missing' }))
await p.route('**/assets-src/venues/kashmiri/**', (r) => r.fulfill({ status: 404, body: 'missing' }))
await p.goto(`${base}?town=new&test&light=dusk&cam=4,2.4,-58,-7,9,-83`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await p.waitForFunction(() => window.__town?.ready, null, { timeout: 60000 })
const info = await p.evaluate(() => window.__town.ready())
await p.waitForTimeout(2000)
const failed = await p.evaluate(() => window.__town.stats.houses.failed)
const greyboxes = await p.evaluate(() => { const out = []; window.__town.scene.traverse((o) => { if (o.name.startsWith('greybox-')) out.push(o.name) }); return out })
await p.screenshot({ path: 'docs/renders/v04/fallback_tower_404__dusk.png' })
const ok = failed.includes('tower_a') && greyboxes.includes('greybox-koti_banal_tower') && greyboxes.includes('greybox-kashmiri_hall') && info.venues.kashmiri_hall === 'greybox' && !errors.length
console.log(JSON.stringify({ ok, failed, greyboxes, venues: info.venues, errors }, null, 1))
await b.close()
process.exit(ok ? 0 : 1)
