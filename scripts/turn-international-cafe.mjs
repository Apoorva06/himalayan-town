// The walking camera near the International café while the player turns on the spot (checks the camera stays out of the
// walls, and that nothing pops or flickers). Usage: node scripts/turn-international-cafe.mjs [outDir] [baseUrl] [pose,pose]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const out = process.argv[2] ?? 'docs/cafe/v4/camera'
const base = process.argv[3] ?? 'http://localhost:4173'
const poses = (process.argv[4] ?? 'ic-to-door,ic-inside,ic-back-wall,ic-front-wall,ic-doorstep').split(',')
const steps = Number(process.env.STEPS ?? 6)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
/** Turns by holding the left arrow until the player's heading has changed by `angle` radians (frame rate independent). */
async function turn(angle) {
  const start = await page.evaluate(() => window.__heading?.() ?? null)
  await page.keyboard.down('ArrowLeft')
  for (let i = 0; i < 200; i++) {
    await page.waitForTimeout(50)
    const h = await page.evaluate(() => window.__heading?.() ?? null)
    if (start === null || h === null || Math.abs(h - start) >= angle) break
  }
  await page.keyboard.up('ArrowLeft')
  await page.waitForTimeout(1500)
}
for (const pose of poses) {
  await page.goto(`${base}/?test=1&pose=${pose}`)
  await page.locator('canvas').waitFor()
  await page.waitForFunction(() => typeof window.__heading === 'function', null, { timeout: 60000 })
  await page.waitForTimeout(12000)
  for (let s = 0; s < steps; s++) {
    await page.screenshot({ path: `${out}/${pose}-${s}.png`, timeout: 180000 })
    console.log('wrote', `${out}/${pose}-${s}.png`)
    if (s < steps - 1) await turn((Math.PI * 2) / steps)
  }
}
await browser.close()
if (errors.length) { console.log('page errors:', [...new Set(errors)]); process.exit(1) }
