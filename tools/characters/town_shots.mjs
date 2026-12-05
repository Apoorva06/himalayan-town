// NPCs in the town: node tools/characters/town_shots.mjs <outPrefix> [tier] -> list of placements + a shot per NPC
//   (fixed camera 3.2 m from each NPC at eye height), plus FPS / scheduler numbers. Dev server on :5216.
import { chromium } from '@playwright/test'
const [prefix, tier = 'high', only = ''] = process.argv.slice(2)
const PORT = process.env.PORT ?? '5216'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] })
const p = await b.newPage({ viewport: { width: 1100, height: 700 } })
const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)) })
await p.goto(`http://localhost:${PORT}/?town=new&layout=suggested&npcs=1&tier=${tier}&light=dusk&cam=0,20,60,0,0,0`)
await p.waitForFunction(() => window.__npcs && window.__npcs.count() > 0, null, { timeout: 180000 })
await p.waitForTimeout(8000)
const list = await p.evaluate(() => window.__npcs.list())
console.log(JSON.stringify(list.map((l) => [l.id, +l.x.toFixed(2), +l.y.toFixed(2), +l.z.toFixed(2), Math.round(l.yawDeg)])))
for (const n of list) {
  if (only && !only.split(',').includes(n.id)) continue
  const r = (n.yawDeg * Math.PI) / 180, d = +(process.env.DIST ?? 2.6)
  const cx = n.x + Math.sin(r) * d + Math.cos(r) * 0.9, cz = n.z + Math.cos(r) * d - Math.sin(r) * 0.9
  const fy = n.pose === 'chair' ? n.y + 0.5 : n.y + 1.1
  const cam = process.env[`CAM_${n.id}`]?.split(',').map(Number) ?? [cx, fy + 0.35, cz, n.x, fy, n.z]
  await p.evaluate((c) => window.__town.setCam(c), cam)
  await p.waitForTimeout(2500)
  await p.screenshot({ path: `${prefix}-${n.id}.png` })
}
console.log('stats', JSON.stringify(await p.evaluate(() => ({ npc: window.__npcs.stats(), fps: window.__town.stats?.fps }))))
console.log(errs.slice(0, 6).join('\n'))
await b.close()
