import { chromium } from '@playwright/test'
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`http://localhost:5220/?town=new&layout=suggested&test=1&light=twilight&off=snow,smoke&cam=6,1.7,6,0,3,-1.5`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForTimeout(3000)
const pts = JSON.parse(process.argv[2])
console.log(JSON.stringify(await page.evaluate(async (pts) => {
  const T = await import('/node_modules/.vite/deps/three.js')
  const rc = new T.Raycaster(); rc.params.Points.threshold = 0.3
  const out = []
  for (const [px, py] of pts) {
    rc.setFromCamera(new T.Vector2(px / 640 - 1, 1 - py / 360), window.__town.camera)
    const h = rc.intersectObject(window.__town.scene, true).filter((i) => { for (let n = i.object; n; n = n.parent) if (!n.visible) return false; return true }).slice(0, 3)
    out.push([px, py, h.map((i) => { const m = Array.isArray(i.object.material) ? i.object.material[0] : i.object.material; let path = []; for (let n = i.object; n && path.length < 4; n = n.parent) path.push(n.name || n.type); return `${path.join('<')} [${m?.name || m?.type}] d=${i.distance.toFixed(1)}` })])
  }
  return out
}, pts), null, 1))
await browser.close()
