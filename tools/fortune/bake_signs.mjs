// Bakes the House of Fortune sign atlas (canvas-painted signs, kundali, papers) to KTX2, with the OFL fonts in the pixels.
//   node tools/fortune/bake_signs.mjs     (needs the dev server: npx vite --port 5298, and the shared fonts in public/assets/fonts)
// Output: public/assets/textures/fortune/signs-atlas.ktx2 (ETC1S, mipmaps; 2048 px = 5.6 MB GPU instead of a 22 MB RGBA canvas).
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, statSync, rmSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PNG = path.join(ROOT, 'assets-src', 'fortune', 'signs-atlas.png')
const OUT = path.join(ROOT, 'public', 'assets', 'textures', 'fortune', 'signs-atlas.ktx2')
const TOKTX = process.env.TOKTX ?? path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'KTX-Software', '4.4.2', 'bin', 'toktx.exe')
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
await page.goto(`${process.env.HOF_URL ?? 'http://localhost:5298/'}?venue=fortune&shot=2-front-elevation`)
await page.waitForFunction(() => typeof window.__hofBakeSigns === 'function', null, { timeout: 120000 })
const fonts = await page.evaluate(async () => { await window.__hofBakeSigns(); return [...document.fonts].filter((f) => f.family.includes('HOF') && f.status === 'loaded').map((f) => f.family) })
if (fonts.length < 3) throw new Error(`fonts not loaded (${fonts}): copy the shared OFL fonts into public/assets/fonts first`)
const url = await page.evaluate(() => window.__hofBakeSigns())
await browser.close()
mkdirSync(path.dirname(PNG), { recursive: true }); mkdirSync(path.dirname(OUT), { recursive: true })
writeFileSync(PNG, Buffer.from(url.split(',')[1], 'base64'))
if (existsSync(OUT)) rmSync(OUT)
execFileSync(TOKTX, ['--t2', '--genmipmap', '--assign_oetf', 'srgb', '--lower_left_maps_to_s0t0', '--encode', 'etc1s', '--clevel', '4', '--qlevel', '255', OUT, PNG])
console.log(`fonts ${fonts.join(', ')}; wrote ${OUT} (${Math.round(statSync(OUT).size / 1024)} KB)`)
