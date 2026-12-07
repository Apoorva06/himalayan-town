// Texture and alpha audit (7 Dec 2026): materials whose textures have no mipmaps (shimmer when far / at an angle), low
// anisotropy, and alpha-tested materials (edge shimmer without alpha-to-coverage). Suggested layout, whole town.
//     node scripts/diag/texture-audit.mjs <out.json> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const [out = 'texture-audit.json', base = 'http://localhost:5220'] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage()
await page.goto(`${base}/?town=new&layout=suggested&test=1&light=twilight&cam=0,30,50,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.ready && window.__town.scene, null, { timeout: 180000 })
await page.evaluate(() => window.__town.ready())
await page.waitForTimeout(4000)
const r = await page.evaluate(() => {
  const seen = new Set(), noMip = {}, alpha = {}, lowAniso = {}
  window.__town.scene.traverse((o) => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []
    let v = o; let owner = ''; while (v) { if (v.name?.startsWith('venue-')) { owner = v.name; break } v = v.parent }
    for (const m of mats) {
      if (seen.has(m)) continue; seen.add(m)
      const key = `${owner || 'town'} / ${m.name || m.type}`
      if (m.alphaTest > 0) alpha[key] = { alphaTest: m.alphaTest, a2c: !!m.alphaToCoverage }
      for (const slot of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) {
        const t = m[slot]; if (!t || !t.image) continue
        const compressed = !!t.isCompressedTexture, mips = compressed ? (t.mipmaps?.length ?? 0) : (t.generateMipmaps ? 99 : (t.mipmaps?.length ?? 0))
        const mipFilter = t.minFilter === 1008 || t.minFilter === 1005 || t.minFilter === 1007 || t.minFilter === 1004
        if (mips <= 1 || !mipFilter) noMip[`${key} .${slot}`] = { compressed, mips, minFilter: t.minFilter, size: t.image.width ?? t.image[0]?.width }
        if ((t.anisotropy ?? 1) < 4 && slot === 'map') lowAniso[`${key} .${slot}`] = t.anisotropy
      }
    }
  })
  return { materials: seen.size, noMip, alpha, lowAniso }
})
console.log('materials', r.materials, 'no-mip textures', Object.keys(r.noMip).length, 'alpha-tested', Object.keys(r.alpha).length, 'low aniso maps', Object.keys(r.lowAniso).length)
writeFileSync(out, JSON.stringify(r, null, 1))
await browser.close()
