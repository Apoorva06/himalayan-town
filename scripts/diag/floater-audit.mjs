// Floating-prop audit (7 Dec 2026): inside a venue group, every mesh (or merged part) whose underside does not rest on
// what is below it: a ray straight down from under its centre; a gap over 3 cm is reported.
//     node scripts/diag/floater-audit.mjs [venueGroupName=international-cafe] [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
const [group = 'international-cafe', base = 'http://localhost:5220'] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&detail=full&cam=25,1.6,-20,25,1.2,-24`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.scene, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 }).catch(() => {})
await page.waitForTimeout(3000)
console.log(JSON.stringify(await page.evaluate(async (name) => {
  const T = await import('/node_modules/.vite/deps/three.js')
  const root = window.__town.scene.getObjectByName(name); if (!root) return 'no group ' + name
  root.updateMatrixWorld(true)
  const meshes = []; root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) meshes.push(o) })
  const rc = new T.Raycaster(), out = []
  for (const m of meshes) {
    const b = new T.Box3().setFromObject(m); if (b.isEmpty()) continue
    const size = b.getSize(new T.Vector3()); if (size.x > 1.5 || size.z > 1.5 || b.min.y < 0.05) continue // only small props off the floor
    const c = b.getCenter(new T.Vector3())
    rc.set(new T.Vector3(c.x, b.min.y + 0.005, c.z), new T.Vector3(0, -1, 0)); rc.far = 3
    const hit = rc.intersectObjects(meshes.filter((q) => q !== m), false)[0]
    const gap = hit ? hit.distance - 0.005 : 9
    if (gap > 0.03) { let path = []; for (let n = m; n && n !== root && path.length < 3; n = n.parent) path.push(n.name || n.type); out.push([path.join('<'), +b.min.y.toFixed(2), +gap.toFixed(2), hit?.object?.name ?? 'nothing']) }
  }
  return out.slice(0, 30)
}, group), null, 0))
await browser.close()
