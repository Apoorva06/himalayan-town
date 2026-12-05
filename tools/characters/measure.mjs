// FPS, CPU and light count with the venue NPCs on and off: node tools/characters/measure.mjs [tier]
// Fixed camera inside the Kashmiri hall (6 NPCs in view) and over the square. Dev server on :5216.
import { chromium } from '@playwright/test'
const tier = process.argv[2] ?? 'high'
const views = { hall: '-18.5,2.2,-30,-18.5,1.0,-40', square: '0,14,30,0,0,0' }
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] })
for (const npcs of ['0', '1']) for (const [name, cam] of Object.entries(views)) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  await p.goto(`http://localhost:5216/?town=new&layout=suggested&npcs=${npcs}&tier=${tier}&light=dusk&cam=${cam}`)
  await p.waitForFunction(() => window.__town?.stats?.fps > 0, null, { timeout: 240000 })
  await p.waitForTimeout(15000)
  const samples = []
  for (let i = 0; i < 8; i++) { await p.waitForTimeout(1000); samples.push(await p.evaluate(() => window.__town.stats.fps)) }
  const r = await p.evaluate(() => {
    let lights = 0, people = 0; window.__town.scene.traverse((o) => { if (o.isLight) lights++; if (o.isSkinnedMesh && o.visible) people++ })
    return { lights, people, tris: window.__town.stats.triangles, calls: window.__town.stats.calls, npc: window.__npcs?.stats() }
  })
  samples.sort((a, b) => a - b)
  console.log(JSON.stringify({ tier, npcs, view: name, fpsMedian: +samples[4].toFixed(1), ...r, npcCpuMsAvg: r.npc ? +r.npc.cpuMsAvg.toFixed(3) : 0 }))
  await p.close()
}
await b.close()
