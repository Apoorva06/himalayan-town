// A sound demo of a bonfire preview: 45 s recorded straight from the town's audio engine (what a visitor hears), with the
// listener walking in from 20 m (main) / 9 m (spring) to the seats, so the fade with distance is audible.
//   node tools/bonfire/sound.mjs <fire main|spring> <out.webm> [seconds=45]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'

const [fire = 'main', out = `docs/renders/bonfire/${fire}/sound_demo.webm`, secs = '45'] = process.argv.slice(2)
const base = process.env.BASE ?? 'http://localhost:5224'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
await page.goto(`${base}/?bonfire=${fire}&clean=1&view=approach`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__bonfire && window.__bonfireAudio, null, { timeout: 240000 })
await page.waitForTimeout(3000)
await page.mouse.click(480, 270) // the gesture that starts sound (browser rule)
await page.evaluate(() => window.__bonfireAudio.unlock())
await page.waitForTimeout(2500) // one-shots decoded
const seconds = Number(secs)
const b64 = await page.evaluate(async ([fire, seconds]) => {
  const eng = window.__bonfireAudio.engine, ctx = eng.ctx
  const dest = ctx.createMediaStreamDestination()
  eng.master.connect(dest)
  const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128000 })
  const chunks = []
  rec.ondataavailable = (e) => chunks.push(e.data)
  // the camera walks in along the approach (the listener follows the camera in the previews)
  const l = window.__bonfire.layouts()[0]
  const cam = window.__bonfirePreview.camera
  const far = fire === 'main' ? 20 : 9, near = fire === 'main' ? 3.2 : 1.8
  const yaw = fire === 'main' ? -25 * Math.PI / 180 : -38 * Math.PI / 180
  window.__bonfirePreview.setView('walk') // free the camera from the fixed views
  await new Promise((r) => setTimeout(r, 500))
  rec.start(1000)
  const t0 = performance.now()
  await new Promise((resolve) => {
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / (seconds * 1000 * 0.6))
      const r = far + (near - far) * k * k * (3 - 2 * k)
      window.__bonfirePreview.place(l.x + Math.sin(yaw) * r, l.z + Math.cos(yaw) * r, yaw + Math.PI)
      if (performance.now() - t0 < seconds * 1000) requestAnimationFrame(step); else resolve()
    }
    step()
  })
  rec.stop()
  await new Promise((r) => { rec.onstop = r })
  const blob = new Blob(chunks, { type: 'audio/webm' })
  const buf = new Uint8Array(await blob.arrayBuffer())
  let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768))
  return btoa(s)
}, [fire, seconds])
writeFileSync(out, Buffer.from(b64, 'base64'))
const stats = await page.evaluate(() => window.__bonfireAudio.stats)
writeFileSync(out.replace(/\.webm$/, '.json'), JSON.stringify({ date: new Date().toISOString(), fire, seconds, played: stats.played, beds: stats.beds }, null, 1))
console.log('saved', out, JSON.stringify(stats.played))
await browser.close()
