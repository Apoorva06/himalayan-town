// Measures the town in a real browser at fixed cameras around the International café (?test=1&perf=1&shot=...).
// Usage: node scripts/measure-cafe-perf.mjs [baseUrl] [look v4|v5] [gpu|swiftshader]
// "gpu" asks Chromium to use the laptop's own graphics card (Direct3D 11 through ANGLE); the GPU name it reports is printed,
// so a software renderer is never mistaken for the real thing. Frame times are only meaningful on a real GPU.
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:4173'
const look = process.argv[3] ?? 'v5'
const mode = process.argv[4] ?? 'gpu'
const shots = ['icv-entrance', 'icv-communal', 'icv-fireplace', 'icv-piano', 'icv-balcony', 'icv-terrace', 'icv-exterior']
const args = mode === 'gpu' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const browser = await chromium.launch({ headless: mode !== 'gpu', args })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const rows = []
for (const shot of shots) {
  await page.goto(`${base}/?test=1&perf=1&shot=${shot}&cafeLook=${look}`)
  await page.waitForFunction(() => typeof window.__perf === 'function', null, { timeout: 120000 })
  await page.waitForTimeout(mode === 'gpu' ? 6000 : 20000) // textures and shaders load and compile first
  await page.evaluate(() => window.__perfReset())
  await page.waitForTimeout(mode === 'gpu' ? 5000 : 15000)
  const d = await page.evaluate(() => window.__perf())
  const ms = d.frameMs
  rows.push({ shot, gpu: d.gpu, frames: ms.length, fps: +(1000 / (ms.reduce((a, b) => a + b, 0) / ms.length)).toFixed(1), p95ms: +pct(ms, 0.95).toFixed(1),
    calls: Math.round(d.calls.reduce((a, b) => a + b, 0) / d.calls.length), triangles: Math.round(d.triangles.reduce((a, b) => a + b, 0) / d.triangles.length),
    textures: d.textures, programs: d.programs, size: d.size.join('x') })
  console.log(JSON.stringify(rows.at(-1)))
}
await browser.close()
