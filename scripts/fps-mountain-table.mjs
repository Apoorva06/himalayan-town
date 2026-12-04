// Frame-rate check for The Mountain Table on the real graphics card (installed Chrome, headless, GPU on).
// Usage: node scripts/fps-mountain-table.mjs [baseUrl]   (start `npx vite preview --port 4173` first)
// Reports the GPU in use, then average fps and 95th-percentile frame time over 6 s at fixed views.
// Animations are frozen by ?test=1, so every frame draws the same scene. Vsync caps desktop Chrome at 60 fps.
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:4173'
const views = (process.env.VIEWS ?? 'mt-entrance,mt-evening,mt-interior,mt-communal,mt-fireplace,pose:mt-inside,pose:mt-approach,tour').split(',')
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
// count draw calls and triangles per frame (wraps WebGL2's draw functions before the app starts; the app is unchanged)
await page.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype, stats = { calls: 0, tris: 0 }
  window.__draw = stats
  const tri = (mode, count, n = 1) => { if (mode === 4) stats.tris += (count / 3) * n }
  for (const [name, f] of [['drawArrays', (a) => tri(a[0], a[2])], ['drawElements', (a) => tri(a[0], a[1])],
    ['drawArraysInstanced', (a) => tri(a[0], a[2], a[3])], ['drawElementsInstanced', (a) => tri(a[0], a[1], a[4])]]) {
    const orig = P[name]
    P[name] = function (...a) { stats.calls++; f(a); return orig.apply(this, a) }
  }
})
for (const v of views) {
  await page.goto(v === 'tour' ? `${base}/?test=1` : v.startsWith('pose:') ? `${base}/?test=1&pose=${v.slice(5)}` : `${base}/?test=1&shot=${v}`)
  await page.locator('canvas').waitFor()
  await page.waitForTimeout(Number(process.env.WARM ?? 6000)) // models, textures and shaders settle
  const r = await page.evaluate(async () => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown'
    const times = [], calls = [], tris = []
    let last = performance.now()
    const d = window.__draw
    await new Promise((done) => {
      const end = last + 6000
      const tick = (now) => { times.push(now - last); last = now; calls.push(d.calls); tris.push(d.tris); d.calls = 0; d.tris = 0; if (now < end) requestAnimationFrame(tick); else done() }
      requestAnimationFrame(tick)
    })
    times.shift(); calls.shift(); tris.shift()
    const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
    const sorted = [...times].sort((a, b) => a - b)
    return { gpu, fps: 1000 / (times.reduce((a, b) => a + b, 0) / times.length), p95: sorted[Math.floor(sorted.length * 0.95)], calls: med(calls), tris: med(tris) }
  })
  console.log(`${v.padEnd(18)} ${r.fps.toFixed(1).padStart(5)} fps  p95 ${r.p95.toFixed(1).padStart(5)} ms  draw calls ${String(r.calls).padStart(4)}  triangles ${Math.round(r.tris).toLocaleString('en-GB').padStart(9)}   ${r.gpu}`)
}
await browser.close()
