// Why does one material compile many shader programs? (11 Dec 2026, shader-dedup pass) After the reveal and the far
// venues, lists the programs per material name and, for the most duplicated names, which cache-key fields differ.
//     node scripts/diag/program-census.mjs <out.json> [url] [--wait=hiddenWarm]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const [out = 'program-census.json', url = 'http://localhost:4180/?town=new&layout=suggested&anim=town'] = args
const waitWarm = process.argv.includes('--wait=hiddenWarm')
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
await ctx.addInitScript(() => { if (!localStorage.getItem('himalayan-town-settings')) localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: 'high', qualityAuto: false }, version: 1 })) })
const page = await ctx.newPage()
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 })
await page.waitForFunction(() => window.__town?.store?.getState().revealed, null, { timeout: 300000, polling: 200 })
const atReveal = await page.evaluate(() => (window.__programs ?? (() => []))().length)
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 300000, polling: 200 }).catch(() => {})
if (waitWarm) await page.waitForFunction(() => window.__town.stats.town.loadPhases.hiddenWarm, null, { timeout: 300000, polling: 500 }).catch(() => {})
await page.waitForTimeout(3000)
const progs = await page.evaluate(() => window.__programs())
const phases = await page.evaluate(() => window.__town.stats.town.loadPhases)
const byName = {}
for (const p of progs) (byName[p.name || '(unnamed)'] ??= []).push(p)
const top = Object.entries(byName).sort((a, b) => b[1].length - a[1].length)
console.log('programs at reveal', atReveal, 'after distant', progs.length, 'names', top.length)
console.log('phases', JSON.stringify(phases))
for (const [n, ps] of top.slice(0, 15)) console.log(String(ps.length).padStart(4), n)
// for the top names: which comma-separated key fields vary among their programs
const diffs = {}
for (const [n, ps] of top.slice(0, 10)) {
  const keys = ps.map((p) => p.key.split(','))
  const len = Math.max(...keys.map((k) => k.length))
  const varying = []
  for (let i = 0; i < len; i++) {
    const vals = new Set(keys.map((k) => k[i]))
    if (vals.size > 1) varying.push(`#${i}{${[...vals].map((v) => (v ?? '').slice(0, 40)).join('|')}}`)
  }
  diffs[n] = varying
  console.log(`\n${n}: ${ps.length} programs; varying fields:`, varying.slice(0, 12).join('  '))
}
writeFileSync(out, JSON.stringify({ atReveal, total: progs.length, phases, counts: Object.fromEntries(top.map(([n, ps]) => [n, ps.length])), diffs, programs: progs }, null, 1))
await browser.close()
