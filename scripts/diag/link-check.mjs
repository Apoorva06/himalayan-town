// Smoke check of a review link (7 Dec 2026): loads it, enters the town, walks 3 s, reports load time and page errors.
//     node scripts/diag/link-check.mjs <url> [shot.jpg]
import { chromium } from '@playwright/test'
const [url, shot] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
const t0 = Date.now()
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForFunction(() => window.__town?.store?.getState().revealed, null, { timeout: 240000 })
const loadS = (Date.now() - t0) / 1000
await page.getByRole('button', { name: 'Enter the town' }).click()
await page.waitForTimeout(1500)
await page.keyboard.down('w'); await page.waitForTimeout(3000); await page.keyboard.up('w')
await page.waitForTimeout(800)
if (shot) await page.screenshot({ path: shot, type: 'jpeg', quality: 70 })
console.log(JSON.stringify({ url, loadSeconds: loadS, errors: errs }))
await browser.close()
