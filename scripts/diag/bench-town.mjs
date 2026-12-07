// Whole-town performance benchmark (7 Dec 2026): the integrated town (suggested layout, venue life on) on the laptop GPU,
// fixed camera poses along the visitor's route, at a picture quality, with or without a synthetic crowd.
//     node scripts/diag/bench-town.mjs <out.json> [baseUrl=http://localhost:5220] [--quality=high|low] [--crowd=60] [--extra=&off=...] [--poses=a,b]
// Per pose (3 s of frames after 2.5 s to settle): fps, p50/p95/p99 frame ms, spikes (> 2x median and > 33 ms), draw calls,
// triangles drawn, shader programs, geometries and textures alive, estimated GPU memory (geometry buffers + textures with
// mipmaps, MB), JS heap (MB), the crowd's mixer cost. The town has no shadow maps (no light casts shadows): shadow cost is 0.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const args = process.argv.slice(2)
const out = args.find((a) => !a.startsWith('-') && !a.startsWith('http')) ?? 'bench.json'
const base = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5220'
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d
const quality = opt('quality', 'high'), crowd = +opt('crowd', '0'), extra = opt('extra', ''), only = opt('poses', '')
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
await ctx.addInitScript((q) => localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: q, cameraMode: 'close' }, version: 1 })), quality)
const page = await ctx.newPage()
const t0 = Date.now()
await page.goto(`${base}/?town=new&layout=suggested${args.includes("--noanim") ? "" : "&anim=town"}&test=1&light=twilight&cam=-0.9,1.7,50,0,1.6,30${crowd ? `&crowd=${crowd}` : ''}${extra}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.doorsWorld, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 }).catch(() => {})
const loadS = (Date.now() - t0) / 1000
await page.waitForTimeout(3000)

const poses = [['arrival', -0.9, 1.7, 50, 0, 1.6, 30], ['street', -0.5, 1.7, 32, 0, 1.6, 14], ['square', 6, 1.7, 9, -2, 2.2, -4]]
const doors = await page.evaluate(() => window.__town.doorsWorld())
const seen = new Set()
for (const d of doors) {
  if (seen.has(d.room.split(':')[0])) continue; seen.add(d.room.split(':')[0])
  const h = Math.atan2(d.inside.x - d.outside.x, d.inside.z - d.outside.z)
  poses.push([`approach ${d.room}`, d.outside.x - Math.sin(h) * 7, 1.7, d.outside.z - Math.cos(h) * 7, d.inside.x, 1.6, d.inside.z])
  poses.push([`inside ${d.room}`, d.inside.x, 1.65, d.inside.z, d.inside.x + Math.sin(h) * 4, 1.3, d.inside.z + Math.cos(h) * 4])
}
poses.push(['cafe bridge', 30.2, 1.7, -28.6, 40, 1.4, -28.6])

const report = { meta: { base, quality, crowd, extra, loadS, date: new Date().toISOString() }, poses: {} }
for (const [name, ...cam] of poses) {
  if (only && !only.split(',').some((o) => name.includes(o))) continue
  await page.evaluate((c) => window.__town.setCam(c), cam)
  await page.waitForTimeout(2500)
  const r = await page.evaluate(() => new Promise((res) => {
    const ft = []; let last = performance.now()
    const t1 = last
    const tick = (t) => { ft.push(t - last); last = t; if (t - t1 < 3000) requestAnimationFrame(tick); else res(ft) }
    requestAnimationFrame(tick)
  }).then((ft) => {
    const s = [...ft].sort((a, b) => a - b), q = (p) => +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1)
    const med = q(0.5), gl = window.__town.gl, info = gl.info
    // GPU memory estimate: every geometry buffer and texture alive in the scene (textures with a third more for mipmaps)
    const geos = new Set(), texs = new Set()
    window.__town.scene.traverse((o) => {
      if (o.geometry) geos.add(o.geometry)
      for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) for (const k in m) { const v = m[k]; if (v && v.isTexture) texs.add(v) }
    })
    let gb = 0; for (const g of geos) { for (const a of Object.values(g.attributes)) gb += a.array?.byteLength ?? 0; if (g.index) gb += g.index.array.byteLength }
    let tb = 0
    const byImage = new Map()
    for (const t of texs) {
      // textures sharing one image (clones with other repeats) are one upload
      const key = t.source ?? t.image
      if (byImage.has(key)) continue
      let b = 0
      if (t.isCompressedTexture) { for (const m of t.mipmaps ?? []) b += m.data?.byteLength ?? 0 }
      else { const w = t.image?.width ?? 0, h = t.image?.height ?? 0; b = w * h * 4 * (t.generateMipmaps ? 1.33 : 1) }
      byImage.set(key, { name: t.name || t.image?.src?.split('/').pop() || t.constructor.name, size: `${t.image?.width ?? '?'}x${t.image?.height ?? '?'}`, mb: +(b / 1048576).toFixed(1), compressed: !!t.isCompressedTexture })
      tb += b
    }
    window.__benchTopTextures = [...byImage.values()].sort((a, b) => b.mb - a.mb).slice(0, 15)
    return {
      fps: +(1000 / (ft.reduce((a, b) => a + b, 0) / ft.length)).toFixed(1), p50: med, p95: q(0.95), p99: q(0.99),
      spikes: ft.filter((f) => f > Math.max(33.4, 2 * med)).length, calls: info.render.calls, triangles: info.render.triangles,
      programs: info.programs?.length ?? 0, geometries: info.memory.geometries, textures: info.memory.textures,
      gpuMB: { geometry: +(gb / 1048576).toFixed(1), textures: +(tb / 1048576).toFixed(1) },
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(0) : null,
      crowd: window.__crowdStats ? { ...window.__crowdStats } : null,
    }
  }))
  report.poses[name] = r
  console.log(name.padEnd(34), JSON.stringify(r))
}
report.topTextures = await page.evaluate(() => window.__benchTopTextures)
writeFileSync(out, JSON.stringify(report, null, 1))
await browser.close()
