import { chromium } from '@playwright/test'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.goto((process.env.BASE ?? 'http://localhost:4173') + '/?test=1&perf=1&pose=ic-inside' + (process.argv[2] ?? ''), { timeout: 180000 })
await page.waitForFunction(() => typeof window.__programKeys === 'function' && window.__shaderWarmup?.passes >= 1, null, { timeout: 240000 })
await page.waitForTimeout(20000)
const before = await page.evaluate(() => window.__programKeys())
const warmedOnly = before.length
// turn round slowly
for (let i = 0; i < 10; i++) { await page.keyboard.down('a'); await page.waitForTimeout(350); await page.keyboard.up('a'); await page.waitForTimeout(1500) }
const after = await page.evaluate(() => window.__programKeys())
const fresh = after.filter((k) => !before.includes(k))
const split = (k) => k.split(',')
console.log('before', before.length, 'after', after.length, 'new', fresh.length)
for (const k of fresh.slice(0, 12)) {
  const a = split(k)
  let best = null, bd = 1e9
  for (const o of before) { const b = split(o); if (b.length !== a.length) continue; const d = a.filter((x, i) => x !== b[i]).length; if (d < bd) { bd = d; best = b } }
  console.log('NEW key: first fields', a.slice(0, 3).join(','), '| fields differing from nearest warmed key:', best ? a.map((x, i) => x !== best[i] ? `#${i}: ${best[i]} -> ${x}` : null).filter(Boolean).join('  ') : 'no same-length key')
}
await browser.close()
