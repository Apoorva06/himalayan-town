// Renders SVG files to PNG with Playwright's Chromium (for review pages).   node scripts/svg-to-png.mjs a.svg [b.svg ...]
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const browser = await chromium.launch()
for (const f of process.argv.slice(2)) {
  const svg = readFileSync(f, 'utf8'), w = +svg.match(/width="(\d+)"/)[1], h = +svg.match(/height="(\d+)"/)[1]
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  await page.goto(pathToFileURL(resolve(f)).href)
  await page.screenshot({ path: f.replace(/\.svg$/, '.png') })
  await page.close()
}
await browser.close()
