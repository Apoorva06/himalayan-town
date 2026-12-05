// Crochet textures from a CC0 photo ("A red crocheted rose bouquet arranged in a circle on a fluffy white surface" by
// Tilak Bahadur Karki, WordPress photo directory; see docs/visual-references/crochet/sources.csv): a seamless 256 px stitch tile (greyscale colour, so the instance colour tints it, and a normal map
// derived from it) and a 256 px rose card (the brooch cut out from its white background, greyscale, alpha).
//   node tools/shops/make_crochet_textures.mjs   (needs the dev server on 5204: it serves the study photo to the page)
// Output: public/assets/textures/crochet/{stitch_color,stitch_normal,rose_card}.png and hero_rose_albedo.ktx2 (from the
// CC BY 4.0 Sketchfab rose's texture, albedo normalised to a light neutral so the pastel instance tints read true)
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = path.join(ROOT, 'public', 'assets', 'textures', 'crochet')
const PHOTO = '/docs/visual-references/crochet/07-a-red-crocheted-rose-bouquet-arranged-in.jpg'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
await page.goto(process.env.SHOPS_URL ?? 'http://localhost:5204/')
const res = await page.evaluate(async (src) => {
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src })
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
  // 1. stitch tile: a 300 px crop of dense stitches, greyscale, contrast-normalised, made seamless by a mirrored cross-fade
  const N = 256, crop = cv(N, N), g = crop.getContext('2d')
  g.drawImage(img, 270, 1200, 330, 330, 0, 0, N, N)
  const d = g.getImageData(0, 0, N, N).data, lum = new Float32Array(N * N)
  for (let i = 0; i < N * N; i++) lum[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]
  const sorted = [...lum].sort((a, b) => a - b), lo = sorted[Math.floor(N * N * 0.03)], hi = sorted[Math.floor(N * N * 0.97)]
  const norm = lum.map((v) => Math.min(1, Math.max(0, (v - lo) / (hi - lo))))
  const at = (x, y) => norm[((y + N) % N) * N + ((x + N) % N)]
  const seam = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // the half-offset copy is seamless at the tile edges; its own seams (the centre cross) are covered by the original
    const w = Math.max(0, 1 - Math.abs(x - N / 2) / 36, 1 - Math.abs(y - N / 2) / 36)
    seam[y * N + x] = at(x + N / 2, y + N / 2) * (1 - w) + at(x, y) * w
  }
  const colour = cv(N, N), cg = colour.getContext('2d'), cd = cg.createImageData(N, N)
  for (let i = 0; i < N * N; i++) { const v = 150 + seam[i] * 105; cd.data.set([v, v, v, 255], i * 4) }
  cg.putImageData(cd, 0, 0)
  const normal = cv(N, N), ng = normal.getContext('2d'), nd = ng.createImageData(N, N)
  const h = (x, y) => seam[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * 2.5, dy = (h(x, y + 1) - h(x, y - 1)) * 2.5, l = Math.hypot(dx, dy, 1)
    nd.data.set([(-dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], (y * N + x) * 4)
  }
  ng.putImageData(nd, 0, 0)
  // 2. rose card: the top rose cut out from the white fur (alpha from saturation, inside an ellipse that drops its
  // neighbours)
  const card = cv(N, N), kg = card.getContext('2d')
  kg.drawImage(img, 870, 110, 520, 440, 0, 0, N, N)
  const kd = kg.getImageData(0, 0, N, N)
  // albedo normalised: mean luminance 0.75 inside the rose, only the stitch shading kept (so pastel tints read true)
  let sum = 0, cnt = 0, sq = 0
  for (let i = 0; i < N * N; i++) { const r = kd.data[i * 4], gg = kd.data[i * 4 + 1], b = kd.data[i * 4 + 2], mx = Math.max(r, gg, b); if (mx && (mx - Math.min(r, gg, b)) / mx > 0.35) { const l = 0.3 * r + 0.59 * gg + 0.11 * b; sum += l; sq += l * l; cnt++ } }
  const mean = sum / Math.max(1, cnt), sd = Math.sqrt(Math.max(1, sq / Math.max(1, cnt) - mean * mean))
  for (let i = 0; i < N * N; i++) {
    const r = kd.data[i * 4], gg = kd.data[i * 4 + 1], b = kd.data[i * 4 + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b)
    const sat = mx ? (mx - mn) / mx : 0, l = 0.3 * r + 0.59 * gg + 0.11 * b
    const px = (i % N) / N - 0.5, py = Math.floor(i / N) / N - 0.47, inside = (px / 0.5) ** 2 + (py / 0.52) ** 2 < 1
    const a = inside && sat > 0.35 ? 255 : 0
    const v = Math.max(0, Math.min(255, 255 * (0.75 + ((l - mean) / sd) * 0.09)))
    kd.data.set([v, v, v, a], i * 4)
  }
  kg.putImageData(kd, 0, 0)
  // 3. the hero rose's texture ("rose" by yingxuee, CC BY 4.0): 1024 px, albedo normalised like the card
  const hero = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = '/assets-src/crochet/rose/extracted/textures/material_baseColor.jpeg' })
  const H = 1024, hc = cv(H, H), hg = hc.getContext('2d')
  hg.drawImage(hero, 0, 0, H, H)
  const hd = hg.getImageData(0, 0, H, H)
  let s1 = 0, s2 = 0, n = 0
  for (let i = 0; i < H * H; i++) { const l = 0.3 * hd.data[i * 4] + 0.59 * hd.data[i * 4 + 1] + 0.11 * hd.data[i * 4 + 2]; if (l > 8) { s1 += l; s2 += l * l; n++ } }
  const hm = s1 / n, hs = Math.sqrt(Math.max(1, s2 / n - hm * hm))
  for (let i = 0; i < H * H; i++) {
    const l = 0.3 * hd.data[i * 4] + 0.59 * hd.data[i * 4 + 1] + 0.11 * hd.data[i * 4 + 2]
    const v = Math.max(0, Math.min(255, 255 * (0.74 + ((l - hm) / hs) * 0.2)))
    hd.data.set([v, v, v, 255], i * 4)
  }
  hg.putImageData(hd, 0, 0)
  return { colour: colour.toDataURL('image/png'), normal: normal.toDataURL('image/png'), card: card.toDataURL('image/png'), hero: hc.toDataURL('image/png') }
}, PHOTO)
await browser.close()
mkdirSync(OUT, { recursive: true })
for (const [k, f] of [['colour', 'stitch_color.png'], ['normal', 'stitch_normal.png'], ['card', 'rose_card.png']]) writeFileSync(path.join(OUT, f), Buffer.from(res[k].split(',')[1], 'base64'))
// the hero texture: PNG kept in assets-src (not committed), KTX2 (ETC1S, mipmaps) shipped
const heroPng = path.join(ROOT, 'assets-src', 'crochet', 'rose', 'hero_rose_albedo.png')
writeFileSync(heroPng, Buffer.from(res.hero.split(',')[1], 'base64'))
const TOKTX = process.env.TOKTX ?? path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'KTX-Software', '4.4.2', 'bin', 'toktx.exe')
const ktx = path.join(OUT, 'hero_rose_albedo.ktx2')
if (existsSync(ktx)) rmSync(ktx)
execFileSync(TOKTX, ['--t2', '--genmipmap', '--assign_oetf', 'srgb', '--encode', 'etc1s', '--clevel', '4', '--qlevel', '200', ktx, heroPng])
console.log('wrote', OUT)
