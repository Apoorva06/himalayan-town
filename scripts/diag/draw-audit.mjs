// Where do the draw calls go? (7 Dec 2026) From a fixed camera (default: the square, suggested layout), every mesh that
// is drawn this frame (visible, on the camera's layer, in the view frustum), grouped by the top-level part of the town it
// belongs to, and the instancing gaps: the same geometry and material drawn as many separate meshes.
//     node scripts/diag/draw-audit.mjs <out.json> [baseUrl=http://localhost:5220] [cam=6,1.7,9,-2,2.2,-4]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const [out = 'draw-audit.json', base = 'http://localhost:5220', cam = '6,1.7,9,-2,2.2,-4'] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&anim=town&test=1&light=twilight&cam=${cam}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.scene, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 }).catch(() => {})
await page.waitForTimeout(3000)
const r = await page.evaluate(() => {
  const { scene, camera } = window.__town
  // frustum from the camera's matrices (no THREE import here: rebuild the six planes by hand)
  camera.updateMatrixWorld(); const m = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements
  const planes = [[m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]], [m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]], [m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]], [m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]], [m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]], [m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]]].map((p) => { const l = Math.hypot(p[0], p[1], p[2]); return p.map((v) => v / l) })
  const visible = (o) => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return (o.layers.mask & camera.layers.mask) !== 0 }
  const inView = (o) => {
    if (o.frustumCulled === false) return true
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere()
    const c = g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld), s = o.matrixWorld.getMaxScaleOnAxis(), rad = g.boundingSphere.radius * s
    return planes.every((p) => p[0] * c.x + p[1] * c.y + p[2] * c.z + p[3] > -rad)
  }
  const part = (o) => { let top = o, n = o; while (n.parent && n.parent !== scene) { n = n.parent; if (n.name === 'town' || n.parent === scene) break; top = n } let v = o; while (v) { if (v.name?.startsWith('venue-')) return v.name; v = v.parent } return top.name || top.type }
  const byPart = {}, dup = {}
  scene.traverse((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !visible(o) || !o.geometry || !inView(o)) return
    const mats = Array.isArray(o.material) ? o.material.length : 1
    const k = part(o); byPart[k] = (byPart[k] ?? 0) + mats
    if (!o.isInstancedMesh && !o.isSkinnedMesh) { const key = `${o.geometry.uuid}|${(Array.isArray(o.material) ? o.material[0] : o.material).uuid}`; (dup[key] ??= { name: o.name || o.parent?.name || o.type, part: k, n: 0 }).n++ }
  })
  const gaps = Object.values(dup).filter((d) => d.n >= 4).sort((a, b) => b.n - a.n).slice(0, 20)
  return { calls: window.__town.gl.info.render.calls, byPart: Object.entries(byPart).sort((a, b) => b[1] - a[1]), instancingGaps: gaps }
})
console.log(JSON.stringify(r, null, 1))
writeFileSync(out, JSON.stringify(r, null, 1))
await browser.close()
