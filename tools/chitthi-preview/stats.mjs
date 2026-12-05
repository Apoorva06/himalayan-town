// Draw calls and triangles from fixed cameras, and what they come from.
//   full = whole preview; house = Chitthi Ghar only (noenv); surroundings = placeholder ground, tree, mountains (nohouse).
// Waits until the numbers stop changing (models, fonts and textures load late in the headless browser).
// Usage (preview server running): node tools/chitthi-preview/stats.mjs out.json [shot,shot,...]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const out = process.argv[2] ?? 'docs/chitti_ghar/renders/stats.json'
const shots = (process.argv[3] ?? 'from-garden,1-exterior-path,4-interior-entrance,cutaway').split(',')
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 1600, height: 900 } })
const res = {}
for (const s of shots) for (const [mode, q] of [['full', ''], ['house', '&noenv=1'], ['surroundings', '&nohouse=1']]) {
  await p.goto(`http://localhost:5198/?shot=${s}&test=1${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await p.locator('canvas').waitFor({ timeout: 180000 })
  let last = '', same = 0
  for (let i = 0; i < 40 && same < 3; i++) { await p.waitForTimeout(2500); const now = JSON.stringify(await p.evaluate(() => window.__stats)); same = now === last ? same + 1 : 0; last = now }
  const stats = await p.evaluate(() => window.__stats)
  // what the triangles come from: visible meshes, by top-level part (instanced meshes count every copy)
  const parts = await p.evaluate(() => {
    const out = {}
    window.__scene.traverseVisible((o) => {
      if (!(o.isMesh || o.isSprite || o.isPoints)) return
      let top = o; while (top.parent && top.parent.type !== 'Scene') top = top.parent
      let key = top.name || top.type
      for (let a = o; a; a = a.parent) if (a.name === 'models' || a.name === 'light-and-shade' || a.name === 'models-inside' || a.name === 'models-outside') { key += '/' + a.name; break }
      if (o.parent && /^(wall|roof|ceil|porch|static|writer)/.test(o.parent.name)) key += '/' + o.parent.name
      const g = o.geometry, n = g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0
      const inst = o.isInstancedMesh ? o.count : 1
      out[key] = out[key] ?? { calls: 0, triangles: 0 }; out[key].calls += 1; out[key].triangles += Math.round(n * inst)
    })
    return out
  })
  res[`${s}:${mode}`] = { ...stats, parts }
  console.log(s, mode, JSON.stringify(stats))
}
writeFileSync(out, JSON.stringify(res, null, 2))
await b.close()
