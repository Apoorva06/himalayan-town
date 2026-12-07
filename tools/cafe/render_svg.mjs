// Render an SVG to a JPEG of the given size with the project's Playwright Chromium.
// Usage: node tools/cafe/render_svg.mjs in.svg out.jpg width height
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'

const [input, output, w, h] = process.argv.slice(2)
const width = Number(w), height = Number(h)
const svg = readFileSync(input, 'utf8').replace('<svg ', `<svg style="width:${width}px;height:${height}px;display:block" `)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width, height } })
await page.setContent(`<html><body style="margin:0">${svg}</body></html>`)
await page.screenshot({ path: output, type: 'jpeg', quality: 86 })
await browser.close()
