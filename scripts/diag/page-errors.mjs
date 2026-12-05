import { chromium } from '@playwright/test'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11'] })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)) })
await page.goto((process.argv[2] ?? 'http://localhost:5173') + '/?test=1&perf=1&pose=ic-approach', { waitUntil: 'domcontentloaded', timeout: 120000 })
await page.waitForTimeout(40000)
console.log('has __lights', await page.evaluate(() => typeof window.__lights), 'has __player', await page.evaluate(() => typeof window.__player))
await browser.close()
