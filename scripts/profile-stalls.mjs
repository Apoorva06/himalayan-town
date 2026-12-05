// Where do the loading stalls come from? Times every frame and splits it into the work done inside it (4 Dec 2026).
//
//     node scripts/profile-stalls.mjs <outDir> [baseUrl] [route: cafe|square] [extra query, e.g. &warmup=0] [label]
//
// Runs the same visit twice in one browser profile: COLD (empty HTTP cache and empty GPU shader cache: a first-time visitor)
// and WARM (the page reloaded with both caches filled: a returning visitor). Use the production build (npm run build; preview).
//
// Inside each frame (requestAnimationFrame to requestAnimationFrame) it adds up the time the main thread spent in:
//   shader   compileShader / linkProgram / getProgramParameter / getShaderParameter (three.js compiles a material's shader
//            the first time an object with it is drawn; on Windows the driver work blocks on the status checks)
//   texture  texImage2D / texSubImage2D / compressedTexImage2D / texStorage2D / generateMipmap (GPU uploads, and decoding of
//            images that were not decoded beforehand)
//   buffer   bufferData / bufferSubData (geometry uploads)
//   draw     drawElements / drawArrays (+ instanced): submission, and any compile the driver deferred to the first draw
//   parse    JSON.parse (glTF headers, config)
//   other    the rest of the frame: React mounting, building scenes in JavaScript, model decoding, app logic, garbage collection
// Network comes from the browser's resource timing (bytes and when each file arrived). Long tasks outside frames are listed too.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const out = process.argv[2] ?? 'docs/perf/stalls'
const base = process.argv[3] ?? 'http://localhost:4173'
const route = process.argv[4] ?? 'cafe'
const extra = process.argv[5] ?? ''
const tag = process.argv[6] ?? route
mkdirSync(out, { recursive: true })

const INSTRUMENT = () => {
  const S = (window.__stall = { samples: [], frames: [], cur: { shader: 0, texture: 0, buffer: 0, draw: 0, parse: 0, calls: { shader: 0, texture: 0 } }, last: 0, long: [], marks: [] })
  const wrap = (proto, name, key) => {
    const f = proto[name]
    if (!f) return
    proto[name] = function (...a) {
      const t = performance.now()
      try { return f.apply(this, a) } finally { S.cur[key] += performance.now() - t; if (S.cur.calls[key] !== undefined) S.cur.calls[key]++ }
    }
  }
  for (const P of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype].filter(Boolean)) {
    for (const n of ['compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getShaderInfoLog']) wrap(P, n, 'shader')
    for (const n of ['texImage2D', 'texSubImage2D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'texStorage2D', 'generateMipmap', 'texImage3D']) wrap(P, n, 'texture')
    for (const n of ['bufferData', 'bufferSubData']) wrap(P, n, 'buffer')
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) wrap(P, n, 'draw')
  }
  const jp = JSON.parse
  JSON.parse = function (...a) { const t = performance.now(); try { return jp.apply(this, a) } finally { S.cur.parse += performance.now() - t } }
  const tick = (now) => {
    if (S.last) S.frames.push({ t: +now.toFixed(1), ms: +(now - S.last).toFixed(1), shader: +S.cur.shader.toFixed(1), texture: +S.cur.texture.toFixed(1), buffer: +S.cur.buffer.toFixed(1),
      draw: +S.cur.draw.toFixed(1), parse: +S.cur.parse.toFixed(1), programs: S.cur.calls.shader, uploads: S.cur.calls.texture, mark: S.marks.pop() ?? undefined })
    S.last = now
    S.cur = { shader: 0, texture: 0, buffer: 0, draw: 0, parse: 0, calls: { shader: 0, texture: 0 } }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  // renderer state over time: shader programs in use, lights in the scene (a change in the number of lights makes three.js
  // rebuild the shader of every lit material)
  setInterval(() => { const s = window.__perfOverlay?.(); if (s) S.samples.push({ t: +performance.now().toFixed(0), programs: s.programs, lights: s.lights, calls: s.calls, venues: s.venues.filter((v) => v.visible).map((v) => v.name).join(',') }) }, 250)
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) S.long.push({ t: +e.startTime.toFixed(0), ms: +e.duration.toFixed(0) }) }).observe({ type: 'longtask', buffered: true }) } catch { /* not supported */ }
}

const profileDir = mkdtempSync(join(tmpdir(), 'stall-profile-'))
const ctx = await chromium.launchPersistentContext(profileDir, { channel: 'chrome', headless: true, viewport: { width: 1280, height: 720 },
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
await ctx.addInitScript(INSTRUMENT)
const page = ctx.pages()[0] ?? (await ctx.newPage())

const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const mark = (m) => page.evaluate((x) => window.__stall.marks.push(x), m)
async function turnTo(h) {
  for (let i = 0; i < 60; i++) {
    const p = await page.evaluate(() => window.__player()), d = wrapA(h - p.heading)
    if (Math.abs(d) < 0.12) return
    const k = d > 0 ? 'a' : 'd'
    await page.keyboard.down(k); await page.waitForTimeout(Math.max(40, Math.min(400, Math.abs(d) * 350))); await page.keyboard.up(k)
  }
}
async function walkTo(x, z) {
  for (let i = 0; i < 120; i++) {
    const p = await page.evaluate(() => window.__player()), dx = x - p.x, dz = z - p.z
    if (Math.hypot(dx, dz) < 0.35) return
    const d = wrapA(Math.atan2(dx, dz) - p.heading)
    if (Math.abs(d) > 0.35) { await turnTo(Math.atan2(dx, dz)); continue }
    await page.keyboard.down('w'); await page.waitForTimeout(Math.min(600, Math.hypot(dx, dz) * 180)); await page.keyboard.up('w')
  }
}

async function visit(label) {
  const t0 = Date.now()
  const pose = route === 'square' ? 'spawn' : 'ic-approach'
  await page.goto(`${base}/?test=1&perf=1${route === 'square' ? '' : `&pose=${pose}`}${extra}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
  await page.waitForFunction(() => typeof window.__player === 'function', null, { timeout: 180000 })
  const ready = (Date.now() - t0) / 1000
  await page.waitForTimeout(8000); await mark('loaded + 8 s')
  // the first look round, then into the café, then the views across the square (The Mountain Table) from inside
  const h0 = (await page.evaluate(() => window.__player())).heading
  for (let k = 1; k <= 8; k++) await turnTo(h0 + (k * Math.PI) / 4)
  await mark('turned round outside')
  await walkTo(23.3, -15.6); await walkTo(23.3, -19.4); await mark('inside the café')
  await turnTo(Math.PI / 2); await turnTo(Math.PI); await turnTo(-Math.PI / 2); await turnTo(0); await mark('turned round inside (Mountain Table in view)')
  await walkTo(23.3, -15.0); await turnTo(0.6); await mark('out, facing the square')
  await page.waitForTimeout(2000)
  const res = await page.evaluate(() => ({
    frames: window.__stall.frames, long: window.__stall.long, samples: window.__stall.samples,
    net: performance.getEntriesByType('resource').map((r) => ({ name: r.name.replace(location.origin, ''), start: +r.startTime.toFixed(0), end: +r.responseEnd.toFixed(0), bytes: r.transferSize, size: r.encodedBodySize })),
    nav: performance.getEntriesByType('navigation').map((n) => ({ dom: +n.domContentLoadedEventEnd.toFixed(0), load: +n.loadEventEnd.toFixed(0) }))[0],
  }))
  return { label, appReadySeconds: ready, ...res }
}

function summarise(v) {
  const f = v.frames.filter((x) => x.ms < 30000)
  const bins = [[0, 17], [17, 34], [34, 50], [50, 100], [100, 250], [250, 1000], [1000, 1e9]]
  const hist = Object.fromEntries(bins.map(([a, b]) => [`${a}-${b === 1e9 ? '' : b} ms`, f.filter((x) => x.ms >= a && x.ms < b).length]))
  const stalls = f.filter((x) => x.ms >= 50)
  const sum = (arr, k) => +arr.reduce((s, x) => s + x[k], 0).toFixed(0)
  const parts = ['shader', 'texture', 'buffer', 'draw', 'parse']
  const inStalls = Object.fromEntries(parts.map((k) => [k, sum(stalls, k)]))
  const stallMs = sum(stalls, 'ms')
  inStalls.other = stallMs - parts.reduce((s, k) => s + inStalls[k], 0)
  const sorted = [...f].sort((a, b) => b.ms - a.ms)
  const pct = (p) => [...f].map((x) => x.ms).sort((a, b) => a - b)[Math.floor(f.length * p)]
  const net = v.net.filter((r) => /\.(glb|gltf|ktx2|jpg|jpeg|png|webp|bin|json|js|wasm|woff2?|ttf)(\?|$)/.test(r.name))
  return {
    label: v.label, appReadySeconds: v.appReadySeconds, frames: f.length,
    longestFrameMs: sorted[0]?.ms, p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), histogram: hist,
    stallFrames: stalls.length, stallTotalMs: stallMs, stallBreakdownMs: inStalls,
    programsCompiled: f.reduce((s, x) => s + x.programs, 0) / 6 | 0,
    worst10: sorted.slice(0, 10).map((x) => ({ t: x.t, ms: x.ms, shader: x.shader, texture: x.texture, buffer: x.buffer, draw: x.draw, parse: x.parse, other: +(x.ms - x.shader - x.texture - x.buffer - x.draw - x.parse).toFixed(1) })),
    network: { files: net.length, transferredMB: +(net.reduce((s, r) => s + (r.bytes || 0), 0) / 1e6).toFixed(2), fromCache: net.filter((r) => r.bytes === 0 && r.size > 0).length, lastArrivalS: +(Math.max(...net.map((r) => r.end)) / 1000).toFixed(1) },
    longTasksOutsideFrames: v.long.length,
    marks: f.filter((x) => x.mark).map((x) => ({ t: x.t, mark: x.mark })),
    // programs and lights just before and after each of the five worst frames
    worstContext: sorted.slice(0, 5).map((x) => { const before = [...v.samples].reverse().find((s) => s.t < x.t - x.ms), after = v.samples.find((s) => s.t > x.t); return { t: x.t, ms: x.ms, before, after } }),
  }
}

const cold = await visit('cold (first visit: empty HTTP and shader caches)')
const warm = await visit('warm (reload: caches filled)')
const warmup = await page.evaluate(() => window.__shaderWarmup ?? null).catch(() => null)
await ctx.close()
rmSync(profileDir, { recursive: true, force: true })
const result = { route, extra, warmup, base, date: new Date().toISOString(), cold: summarise(cold), warm: summarise(warm) }
writeFileSync(`${out}/stalls-${tag}.json`, JSON.stringify({ ...result, raw: { coldSamples: cold.samples, warmSamples: warm.samples, cold: cold.frames, warm: warm.frames, coldNet: cold.net, warmNet: warm.net } }, null, 1))
console.log(JSON.stringify(result, null, 1))
