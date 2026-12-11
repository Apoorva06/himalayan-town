// Texture memory and missing files, measured in the running town (11 Dec 2026). Counts what the GPU is really given (the
// WebGL texture calls are wrapped), says where each texture came from (file or canvas), totals the bytes downloaded and
// lists every request that would fail on the live site (4xx/5xx, outside the base path, or HTML served instead of a file).
//     npm run build -- --base=/himalayan-town/ && npx vite preview --port 4190 --base=/himalayan-town/
//     node scripts/diag/tex-memory.mjs <out.json> [baseUrl] [--profile=phone|high] [--shots=dir]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const [out = 'tex-memory.json', base = 'http://localhost:4190/himalayan-town/'] = args.filter((a) => !a.startsWith('--'))
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d
const profile = opt('profile', 'phone'), shots = opt('shots', '')
if (shots) mkdirSync(shots, { recursive: true })

const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const context = await browser.newContext(profile === 'phone'
  ? { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
  : { viewport: { width: 1280, height: 720 } })
await context.addInitScript((quality) => {
  localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality, sound: true }, version: 1 }))
  // ---- where each picture came from: canvases remember who made them
  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...a) {
    if (type === '2d' && !this.__from) this.__from = new Error().stack.split('\n').slice(2, 6).map((s) => s.trim()).join(' | ')
    return getContext.call(this, type, ...a)
  }
  // ---- what the GPU holds
  const live = new Map()
  let ids = 0
  window.__gpuTex = () => [...live.values()].filter((t) => t.bytes > 0)
  const P = WebGL2RenderingContext.prototype
  const bound = new WeakMap()
  const slot = (gl, target) => {
    const unit = bound.get(gl)
    const key = target >= 0x8515 && target <= 0x851a ? 0x8513 : target // cube faces
    return unit?.[unit.active]?.[key]
  }
  const state = (gl) => { let s = bound.get(gl); if (!s) bound.set(gl, (s = { active: 0x84c0 })); return s }
  const wrap = (name, fn) => { const real = P[name]; P[name] = function (...a) { fn(this, a); return real.apply(this, a) } }
  wrap('activeTexture', (gl, [u]) => { state(gl).active = u })
  wrap('bindTexture', (gl, [target, tex]) => {
    const s = state(gl); (s[s.active] ??= {})
    if (tex && !live.has(tex)) live.set(tex, { id: ids++, bytes: 0, w: 0, h: 0, format: 0, levels: {}, from: '' })
    s[s.active][target] = tex ? live.get(tex) : undefined
  })
  wrap('deleteTexture', (gl, [tex]) => { live.delete(tex) })
  const BPP = { 0x8058: 4, 0x8c43: 4, 0x8051: 4, 0x8c41: 4, 0x881a: 8, 0x8814: 16, 0x8229: 1, 0x822b: 2, 0x822d: 2, 0x822f: 4, 0x8230: 8, 0x822e: 4, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x8c3a: 4, 0x8059: 4, 0x8d62: 2, 0x8056: 2, 0x8057: 2, 0x1908: 4, 0x1907: 4, 0x1909: 1, 0x190a: 2, 0x1906: 1 }
  const BLOCK8 = new Set([0x83f0, 0x83f1, 0x9274, 0x9275, 0x8c00, 0x8c01, 0x8d64]) // 4 bits a pixel
  const compressedBytes = (f, w, h) => Math.ceil(w / 4) * Math.ceil(h / 4) * (BLOCK8.has(f) ? 8 : 16)
  const describe = (t, src) => {
    if (!src || t.from) return
    if (src instanceof HTMLImageElement) t.from = src.src
    else if (src instanceof HTMLCanvasElement) t.from = `canvas: ${src.__from ?? '?'}`
    else if (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap) t.from = 'embedded picture (glTF)'
    else if (src instanceof ImageData) t.from = 'ImageData'
    else if (ArrayBuffer.isView(src)) t.from = 'data array'
  }
  wrap('texStorage2D', (gl, [target, levels, f, w, h]) => {
    const t = slot(gl, target); if (!t) return
    let bytes = 0
    for (let l = 0; l < levels; l++) {
      const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l)
      bytes += BPP[f] ? lw * lh * BPP[f] : compressedBytes(f, lw, lh)
    }
    Object.assign(t, { w, h, format: f, bytes: bytes * (target === 0x8513 ? 6 : 1) })
  })
  wrap('texStorage3D', (gl, [target, , f, w, h, d]) => { const t = slot(gl, target); if (t) Object.assign(t, { w, h, format: f, bytes: w * h * d * (BPP[f] ?? 1) }) })
  const level = (t, target, l, bytes, w, h, f) => { t.levels[`${target}:${l}`] = bytes; t.bytes = Object.values(t.levels).reduce((s, b) => s + b, 0); if (l === 0) Object.assign(t, { w, h, format: f }) }
  wrap('texImage2D', (gl, a) => {
    const t = slot(gl, a[0]); if (!t) return
    const src = a.length === 6 ? a[5] : a[8]
    const w = a.length === 6 ? src.width : a[3], h = a.length === 6 ? src.height : a[4]
    level(t, a[0], a[1], w * h * (BPP[a[2]] ?? 4), w, h, a[2])
    describe(t, src)
  })
  wrap('texSubImage2D', (gl, a) => { const t = slot(gl, a[0]); if (t) describe(t, a.length === 7 ? a[6] : a[8]) })
  wrap('compressedTexImage2D', (gl, a) => { const t = slot(gl, a[0]); if (t) { level(t, a[0], a[1], a[6].byteLength ?? compressedBytes(a[2], a[3], a[4]), a[3], a[4], a[2]); t.from ||= 'compressed (KTX2)' } })
  wrap('compressedTexSubImage2D', (gl, a) => { const t = slot(gl, a[0]); if (t) t.from ||= 'compressed (KTX2)' })
  const mip = P.generateMipmap
  P.generateMipmap = function (target) {
    const t = slot(this, target)
    // mutable textures only (storage already counted its levels)
    if (t && Object.keys(t.levels).length) { const base = Object.entries(t.levels).filter(([k]) => k.endsWith(':0')).reduce((s, [, b]) => s + b, 0); t.bytes = Math.round(base * 4 / 3) }
    return mip.call(this, target)
  }
}, profile === 'phone' ? 'low' : 'high')

const page = await context.newPage()
const bad = [], errors = [], sizes = new Map()
const root = new URL(base)
page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 900)))
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /fail|missing|error|404/i.test(m.text()))) errors.push(`${m.text()} @ ${m.location().url}:${m.location().columnNumber}`.slice(0, 900)) })
page.on('requestfailed', (r) => bad.push(`failed ${r.url()} ${r.failure()?.errorText}`))
page.on('response', async (r) => {
  const u = new URL(r.url())
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return
  const outside = u.origin === root.origin && !u.pathname.startsWith(root.pathname)
  const html = r.request().resourceType() !== 'document' && (r.headers()['content-type'] ?? '').includes('text/html')
  if (r.status() >= 400 || outside || html) bad.push(`${r.status()}${outside ? ' outside-base' : ''}${html ? ' html-instead-of-file' : ''} ${u.pathname}`)
  try { sizes.set(u.pathname, (await r.body()).length) } catch { /* aborted */ }
})

await page.goto(`${base}?town=new&layout=suggested&anim=town&test=1&light=twilight&cam=0,30,50,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.scene, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 }).catch(() => {})
await page.mouse.click(5, 300) // a user gesture, so the town's sound may start
await page.waitForTimeout(3000)

// the whole town, seen from the street and from inside every venue door, so that everything gets drawn
const views = [[0, 30, 50, 0, 0, 0], [28, 58, 72, 0, 0, -18], [0.3, 2, 48.5, 1.5, 2.8, 26], [10, 4.5, 14, -3, 2.5, -9], [-1.5, 2.4, 47, 5.5, 2.5, 35], [21.5, 2.4, 25, 29, 3, 8], [4, 2.4, -58, -7, 9, -83],
  [2, 3, 6, 14, 2.5, 10], [12, 3.5, -12, 25, 3, -22], [1.5, 2.6, 42, 8.6, 2.2, 37], [-31, 4.5, -10, -31, 3, -38], [31, 3.5, -50, 46.5, 5, -57], [1.2, 2, -13.5, 20, 1, -15], [30, 2.5, -28, 45, 1.5, -32], [-3, 2.5, 5, -3, 2, -10]]
for (const d of await page.evaluate(() => window.__town.doorsWorld?.() ?? [])) {
  const dx = d.inside.x - d.outside.x, dz = d.inside.z - d.outside.z, h = Math.atan2(dx, dz)
  for (const turn of [0, 2.1, -2.1]) views.push([d.inside.x, 1.9, d.inside.z, d.inside.x + Math.sin(h + turn) * 4, 1.4, d.inside.z + Math.cos(h + turn) * 4])
  views.push([d.outside.x - dx, 2, d.outside.z - dz, d.inside.x, 1.8, d.inside.z])
}
let n = 0
for (const v of views) {
  await page.evaluate((c) => window.__town.setCam(c), v)
  await page.waitForTimeout(900)
  if (shots && n < 15) await page.screenshot({ path: `${shots}/view-${String(n).padStart(2, '0')}.png` })
  n++
}
await page.waitForTimeout(4000)

const textures = await page.evaluate(() => window.__gpuTex().map(({ id, bytes, w, h, format, from }) => ({ id, bytes, w, h, format, from })))
textures.sort((a, b) => b.bytes - a.bytes)
const RAW = new Set([0x8058, 0x8c43, 0x8051, 0x8c41, 0x1908, 0x1907])
const MB = (b) => +(b / 1048576).toFixed(1)
const sum = (list) => MB(list.reduce((s, t) => s + t.bytes, 0))
const kind = (t) => t.from.startsWith('compressed') ? 'ktx2' : t.from.startsWith('canvas') ? 'canvas' : t.from.startsWith('http') ? 'jpg/png' : t.from.startsWith('embedded') ? 'embedded' : 'render target / data'
const by = {}
for (const t of textures) by[kind(t)] = +((by[kind(t)] ?? 0) + t.bytes / 1048576).toFixed(1)
const result = {
  base, profile, textureMB: sum(textures), byKindMB: by, uncompressed2kMB: sum(textures.filter((t) => RAW.has(t.format) && Math.max(t.w, t.h) >= 2048)),
  downloadMB: MB([...sizes.values()].reduce((s, b) => s + b, 0)), files: sizes.size, loaded: [...sizes.keys()], bad: [...new Set(bad)], errors: [...new Set(errors)].slice(0, 40),
  textures: textures.map((t) => ({ ...t, MB: MB(t.bytes) })),
}
writeFileSync(out, JSON.stringify(result, null, 1))
console.log(JSON.stringify({ ...result, textures: undefined, loaded: undefined }, null, 1))
for (const t of textures.slice(0, +opt('list', '0'))) console.log(MB(t.bytes), `${t.w}x${t.h}`, t.from.replace(root.href, '').slice(0, 260))
await browser.close()
