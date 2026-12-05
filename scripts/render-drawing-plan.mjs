// Renders docs/layout/proposal/drawing_vs_plan.html (from tools/layout/drawing_plan.py) to drawing_vs_plan.png.
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
const html = readFileSync('docs/layout/proposal/drawing_vs_plan.html', 'utf8')
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1800, height: 950 }, deviceScaleFactor: 1.5 })
await p.setContent(html)
await p.screenshot({ path: 'docs/layout/proposal/drawing_vs_plan.png', fullPage: true })
await b.close()
