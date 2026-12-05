// Bakes the shops' atlas (signs, easels, labels, papier-mâché patterns, the five public-domain prints) to KTX2, with the
// OFL fonts in the pixels: the page waits for document.fonts.ready before painting.
//   node tools/shops/bake_signs.mjs   (needs the dev server: npx vite --port 5204; the fonts in public/assets/fonts; the
//                                      art sources in assets-src/shops/art, see sources.json there)
// Output: public/assets/textures/shops/signs-atlas-<key>.ktx2 (ETC1S, mipmaps). <key> hashes every sign text, so a changed
// name in shops.json makes the runtime fall back to the canvas until this is re-run. Older bakes are removed.
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, statSync, rmSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DIR = path.join(ROOT, 'public', 'assets', 'textures', 'shops')
const TOKTX = process.env.TOKTX ?? path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'KTX-Software', '4.4.2', 'bin', 'toktx.exe')
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
await page.goto(`${process.env.SHOPS_URL ?? 'http://localhost:5204/'}?venue=shops&shot=street`)
await page.waitForFunction(() => typeof window.__shopsBake === 'function', null, { timeout: 120000 })
const res = await page.evaluate(() => window.__shopsBake())
await browser.close()
if (res.fonts.some((f) => !f)) throw new Error(`fonts not loaded (${res.fonts}): copy the shared OFL fonts into public/assets/fonts first`)
if (res.art < 5) console.warn(`only ${res.art}/5 prints found in assets-src/shops/art (the rest are painted mounts)`)
const PNG = path.join(ROOT, 'assets-src', 'shops', `signs-atlas-${res.key}.png`)
const OUT = path.join(DIR, `signs-atlas-${res.key}.ktx2`)
mkdirSync(path.dirname(PNG), { recursive: true }); mkdirSync(DIR, { recursive: true })
for (const f of readdirSync(DIR)) if (/^signs-atlas-.*\.ktx2$/.test(f)) rmSync(path.join(DIR, f))
writeFileSync(PNG, Buffer.from(res.png.split(',')[1], 'base64'))
execFileSync(TOKTX, ['--t2', '--genmipmap', '--assign_oetf', 'srgb', '--lower_left_maps_to_s0t0', '--encode', 'etc1s', '--clevel', '4', '--qlevel', '255', OUT, PNG])
console.log(`key ${res.key}; fonts ok; art ${res.art}/5; wrote ${path.relative(ROOT, OUT)} (${Math.round(statSync(OUT).size / 1024)} KB)`)
