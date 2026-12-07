// Lattice shimmer check: how much far window lattices flicker while the camera creeps sideways.
//   node tools/venue-preview/check_shimmer.mjs <url> [screenshot folder]
// Looks across the courtyard at the arcade windows (about 11 m away), moves the camera 2 mm per frame (less than a
// pixel), and measures the change between consecutive frames. Smooth edges change a little every frame; aliased
// bars pop on and off. Falling snow is hidden so it does not add noise. Compares ?lattice=cut (previous) with the
// current edges at the highest and lowest quality levels.
import { chromium } from '@playwright/test'
import sharp from 'sharp'

const [url = 'http://localhost:5199/', shots] = process.argv.slice(2)
const CAM = [-4.0, -1.0, 1.6, 7.2, -0.5, 1.5, 50]
const FRAMES = 30
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
const results = []
for (const level of ['high', 'lowest']) {
  for (const lattice of ['cut', 'smooth']) {
    const q = `quality=${level}&clean=1&cam=${CAM.join(',')}${lattice === 'cut' ? '&lattice=cut' : ''}`
    await page.goto(`${url}${url.includes('?') ? '&' : '?'}${q}`)
    await page.waitForFunction(() => window.venueStats, null, { timeout: 120000 })
    await page.evaluate(() => window.venueDebug.scene.traverse((o) => { if (o.isPoints) o.visible = false }))
    await page.waitForTimeout(1500)
    let prev = null
    const diffs = []
    const pops = []
    for (let i = 0; i < FRAMES; i++) {
      await page.evaluate((i) => {
        const v = window.venueDebug.views.custom
        v.base ??= [...v.p]
        v.p[0] = v.base[0] + 0.002 * i // three.js x = Blender x: a sideways creep
      }, i)
      await page.waitForTimeout(120)
      const png = await page.screenshot()
      if (shots && i === 0) await sharp(png).toFile(`${shots}/shimmer_${level}_${lattice}.png`)
      const { data } = await sharp(png).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true })
      if (prev) {
        let sum = 0
        let big = 0
        for (let k = 0; k < data.length; k++) {
          const d = Math.abs(data[k] - prev[k])
          sum += d
          if (d > 40) big++
        }
        diffs.push(sum / data.length)
        pops.push((big / data.length) * 100)
      }
      prev = data
    }
    const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
    results.push({ level, lattice, flicker: mean(diffs), pops: mean(pops) })
    console.log(`${level.padEnd(6)} ${lattice.padEnd(6)}  mean change ${mean(diffs).toFixed(2)} grey levels   popping pixels ${mean(pops).toFixed(3)} %`)
  }
}
for (const level of ['high', 'lowest']) {
  const [a, b] = results.filter((r) => r.level === level)
  console.log(`${level}: popping pixels ${a.pops.toFixed(3)} % -> ${b.pops.toFixed(3)} % (${(100 * (1 - b.pops / a.pops)).toFixed(0)} % fewer)`)
}
await browser.close()
