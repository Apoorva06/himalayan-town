// Where does the picture change while nothing moves? (flicker hunt, 4 Dec 2026)
//     node scripts/diag/flicker-diff.mjs <outDir> [baseUrl=http://localhost:4173] [steps=6] [stepMs=350] [pose=ic-balcony] [heading=-1.5708]
// Faces `heading`, then repeatedly walks forward for `stepMs` and stands still. At each stop it takes 6 screenshots 120 ms
// apart and writes: the first shot, and a heat map of the pixels that changed between shots (red = changed in most pairs).
// Snow, fire and the flame-lit glow change on purpose; z-fighting and shadow flicker show as speckled patches on solid things.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const [out = 'flicker', base = 'http://localhost:4173', steps = '6', stepMs = '350', pose = 'ic-balcony', heading = String(-Math.PI / 2)] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`${base}/?test=1&pose=${pose}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await page.waitForFunction(() => typeof window.__player === 'function', null, { timeout: 120000 })
await page.waitForTimeout(8000)
const where = () => page.evaluate(() => window.__player())
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
let LEFT = 'a', RIGHT = 'd'
{ const h0 = (await where()).heading; await page.keyboard.down('a'); await page.waitForTimeout(200); await page.keyboard.up('a'); if ((await where()).heading < h0) { LEFT = 'd'; RIGHT = 'a' } }
for (let i = 0; i < 40; i++) {
  const d = wrap(+heading - (await where()).heading)
  if (Math.abs(d) < 0.03) break
  const k = d > 0 ? LEFT : RIGHT
  await page.keyboard.down(k); await page.waitForTimeout(Math.max(15, Math.min(300, Math.abs(d) * 300))); await page.keyboard.up(k)
}
const report = []
for (let s = 0; s <= +steps; s++) {
  if (s > 0) { await page.keyboard.down('w'); await page.waitForTimeout(+stepMs); await page.keyboard.up('w') }
  await page.waitForTimeout(1500)
  const shots = []
  for (let i = 0; i < 6; i++) { shots.push((await page.screenshot({ type: 'png' })).toString('base64')); await page.waitForTimeout(120) }
  const p = await where()
  const r = await page.evaluate(async (shots) => {
    const load = async (b) => { const im = new Image(); im.src = `data:image/png;base64,${b}`; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height) }
    const ims = []; for (const b of shots) ims.push(await load(b))
    const { width: w, height: h } = ims[0], n = w * h, count = new Uint8Array(n)
    for (let k = 1; k < ims.length; k++) {
      const a = ims[k - 1].data, b = ims[k].data
      for (let i = 0; i < n; i++) { const d = Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - b[i * 4 + 2]); if (d > 30) count[i]++ }
    }
    // heat map over a darkened copy of the first shot
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const out = g.createImageData(w, h)
    let changed = 0
    for (let i = 0; i < n; i++) {
      const s = ims[0].data, v = count[i]
      if (v) changed++
      out.data[i * 4] = v ? 120 + 27 * v : s[i * 4] * 0.35; out.data[i * 4 + 1] = v ? 40 : s[i * 4 + 1] * 0.35; out.data[i * 4 + 2] = v ? 0 : s[i * 4 + 2] * 0.35; out.data[i * 4 + 3] = 255
    }
    g.putImageData(out, 0, 0)
    return { changed: changed / n, heat: c.toDataURL('image/png').split(',')[1] }
  }, shots)
  writeFileSync(`${out}/stop${s}-shot.png`, Buffer.from(shots[0], 'base64'))
  writeFileSync(`${out}/stop${s}-heat.png`, Buffer.from(r.heat, 'base64'))
  report.push({ stop: s, x: +p.x.toFixed(2), z: +p.z.toFixed(2), heading: +p.heading.toFixed(3), changedShare: +r.changed.toFixed(4) })
  console.log(JSON.stringify(report.at(-1)))
}
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1))
await browser.close()
