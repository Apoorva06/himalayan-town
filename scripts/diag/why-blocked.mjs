// What blocks the walker at given points (diagnostics): node scripts/diag/why-blocked.mjs "x,z;x,z;..." [baseUrl]
import { chromium } from '@playwright/test'
const [pts, base = 'http://localhost:5220'] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&pose=entrance`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.collision, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready?.())
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 }).catch(() => {})
await page.waitForTimeout(3000)
const r = await page.evaluate((pts) => {
  const w = window.__town.collision, R = 0.3, out = []
  for (const p of pts.split(';')) {
    const [x, z] = p.split(',').map(Number), why = []
    for (const b of w.boxes) {
      if (b.cameraOnly || (b.bottom ?? 0) >= 2.1) continue
      const c = Math.cos(-b.rot ?? 0), s = Math.sin(-b.rot ?? 0), dx = x - b.x, dz = z - b.z
      const lx = Math.abs(dx * Math.cos(b.rot) - dz * Math.sin(b.rot)), lz = Math.abs(dx * Math.sin(b.rot) + dz * Math.cos(b.rot))
      const lx2 = Math.abs(dx * Math.cos(b.rot) + dz * Math.sin(b.rot)), lz2 = Math.abs(-dx * Math.sin(b.rot) + dz * Math.cos(b.rot))
      if ((lx < b.hw + R && lz < b.hd + R) || (lx2 < b.hw + R && lz2 < b.hd + R)) why.push(`box ${b.id ?? ''} c(${b.x.toFixed(2)},${b.z.toFixed(2)}) ${(2*b.hw).toFixed(2)}x${(2*b.hd).toFixed(2)} rot ${b.rot.toFixed(2)} bottom ${b.bottom ?? 0}`)
    }
    for (const c of w.circles) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + R) ** 2) why.push(`circle ${c.id ?? ''} (${c.x.toFixed(2)},${c.z.toFixed(2)}) r ${c.r}`)
    w.extra.forEach((f, i) => { if (f(x, z, R)) why.push(`extra#${i} ${f.name}`) })
    out.push(`${x},${z}: ${why.join(' | ') || 'free'}`)
  }
  return out
}, pts)
console.log(r.join('\n'))
await browser.close()
