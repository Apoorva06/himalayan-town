// Bakes the Whispering Garden sign lettering (both Hindi variants) to KTX2 (needs `npx vite --port 5208`).
//
//   node tools/garden/bake_sign.mjs
//
// The lettering is drawn by drawSign() (src/world/places/whisperingGarden/textures.ts) in Chrome, whose text shaping
// (HarfBuzz) joins the Devanagari conjuncts and nukta correctly, with Tiro Devanagari Hindi (OFL-1.1, the shared font used by
// Chitthi Ghar; read from public/assets/fonts or, until that branch merges, from the chitthi-ghar branch). PNG masters go to
// assets-src/whispering-garden/ (git-ignored); KTX2 (UASTC, mipmaps, upright) to public/assets/textures/whispering-garden/.
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const URL = process.env.GARDEN_URL ?? 'http://localhost:5208/'
const FONT = 'public/assets/fonts/tiro-devanagari-hindi/TiroDevanagariHindi-Regular.ttf'
const font = existsSync(path.join(ROOT, FONT)) ? readFileSync(path.join(ROOT, FONT))
  : execFileSync('git', ['show', `chitthi-ghar:${FONT}`], { cwd: ROOT, maxBuffer: 1 << 26 })
const SRC = path.join(ROOT, 'assets-src', 'whispering-garden'), OUT = path.join(ROOT, 'public', 'assets', 'textures', 'whispering-garden')
mkdirSync(SRC, { recursive: true }); mkdirSync(OUT, { recursive: true })
const TOKTX = process.env.TOKTX ?? path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'KTX-Software', '4.4.2', 'bin', 'toktx.exe')

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage()
page.setDefaultTimeout(240000)
await page.goto(`${URL}?venue=none`)
for (const variant of ['phusphusata', 'kisson']) {
  const dataUrl = await page.evaluate(async ({ b64, variant }) => {
    const face = new FontFace('Tiro Devanagari Hindi', Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer)
    await face.load(); document.fonts.add(face); await document.fonts.ready
    const mod = await import('/src/world/places/whisperingGarden/textures.ts')
    const c = document.createElement('canvas'); mod.drawSign(c, variant, "'Tiro Devanagari Hindi'")
    return c.toDataURL('image/png')
  }, { b64: font.toString('base64'), variant })
  const png = path.join(SRC, `sign-${variant}.png`), ktx = path.join(OUT, `sign-${variant}.ktx2`)
  writeFileSync(png, Buffer.from(dataUrl.split(',')[1], 'base64'))
  rmSync(ktx, { force: true })
  execFileSync(TOKTX, ['--t2', '--genmipmap', '--assign_oetf', 'srgb', '--lower_left_maps_to_s0t0', '--encode', 'uastc', '--uastc_quality', '2', '--zcmp', '18', ktx, png])
  console.log(variant, statSync(png).size, '->', statSync(ktx).size, 'bytes')
}
await browser.close()
