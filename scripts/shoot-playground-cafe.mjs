// Opens the Material Playground on the International café (dev server: `npx vite --port 5174`), changes values through the same
// store the panel uses, and saves before/after screenshots. Usage: node scripts/shoot-playground-cafe.mjs
import { chromium } from '@playwright/test'
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await page.goto('http://localhost:5174/?playground=1&subject=cafe')
await page.locator('canvas').waitFor()
await page.waitForTimeout(12000)
await page.screenshot({ path: 'docs/cafe/screenshots/playground/cafe-default.png' })
const before = await page.evaluate(() => window.__playground.getState().cafeExtras.glassGlow)
await page.evaluate(() => { const s = window.__playground.getState(); s.setCafeExtra('glassGlow', 3.6); s.setCafeExtra('waterColor', '#2a9d8f'); s.setCafeExtra('floorTint', '#7a4a2a'); s.set('cafeHideRoof', true) })
await page.waitForTimeout(3000)
await page.screenshot({ path: 'docs/cafe/screenshots/playground/cafe-edited.png' })
const after = await page.evaluate(() => window.__playground.getState().cafeExtras)
console.log('glassGlow', before, '->', after.glassGlow, 'waterColor', after.waterColor, 'subject', await page.evaluate(() => window.__playground.getState().subject))
const panel = await page.getByText('International café').count()
console.log('panel labels found:', panel)
await browser.close()
console.log('errors:', [...new Set(errors)])
