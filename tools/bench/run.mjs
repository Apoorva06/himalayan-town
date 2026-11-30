// Runs the house benchmark in real, visible Chrome on this computer's graphics chip.
//   node tools/bench/run.mjs smoke     one short run, to check the setup
//   node tools/bench/run.mjs bench     the full benchmark (about 13 minutes)
//   node tools/bench/run.mjs visual    screenshots for comparing the three levels
import { chromium } from '@playwright/test'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import { build, preview } from 'vite'

const task = process.argv[2] ?? 'smoke'
const configFile = 'tools/bench/vite.config.ts'
const OUT = 'docs/benchmarks'
const PORT = 4199
fs.mkdirSync(`${OUT}/images`, { recursive: true })

await build({ configFile, logLevel: 'warn' })
const server = await preview({ configFile, preview: { port: PORT, strictPort: true }, logLevel: 'warn' })

const BASE_ARGS = ['--ignore-gpu-blocklist', '--enable-precise-memory-info', '--window-position=0,0',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--disable-features=CalculateNativeWinOcclusion']
const UNCAPPED = ['--disable-gpu-vsync', '--disable-frame-rate-limit']

const launch = (uncapped) => chromium.launch({ channel: 'chrome', headless: false, args: [...BASE_ARGS, ...(uncapped ? UNCAPPED : [])] })

function powershell(command) {
  return execSync(`powershell -NoProfile -Command "${command}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
}

/** Memory of this benchmark's own Chrome processes (not the user's other Chrome windows). */
async function processMemory(browser) {
  const session = await browser.newBrowserCDPSession()
  const { processInfo } = await session.send('SystemInfo.getProcessInfo')
  const out = {}
  for (const type of ['renderer', 'GPU']) {
    const ids = processInfo.filter((p) => p.type === type).map((p) => p.id)
    if (!ids.length) continue
    try {
      out[`${type}PrivateBytes`] = Number(powershell(`(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Measure-Object PrivateMemorySize64 -Sum).Sum`))
    } catch { out[`${type}PrivateBytes`] = null }
    if (type === 'GPU') {
      // the counter Task Manager uses; an integrated GPU uses "shared" memory
      try {
        out.gpuSharedMemoryBytes = Number(powershell(`((Get-Counter '\\GPU Process Memory(pid_${ids[0]}_*)\\Shared Usage').CounterSamples | Measure-Object CookedValue -Sum).Sum`))
      } catch { out.gpuSharedMemoryBytes = null }
    }
  }
  return out
}

async function open(query, { uncapped = true, width = 1366, height = 768 } = {}) {
  const browser = await launch(uncapped)
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`http://localhost:${PORT}/?${query}`)
  await page.waitForFunction(() => window.__done === true, null, { timeout: 120_000, polling: 500 })
  return { browser, page, errors }
}

async function measure(label, query, options = {}) {
  const { browser, page, errors } = await open(query, options)
  const result = await page.evaluate(() => window.__bench)
  result.memory = { ...result.memory, ...(await processMemory(browser)) }
  await browser.close()
  if (!/Iris|Intel/i.test(result.gpu)) throw new Error(`not running on the laptop GPU: ${result.gpu}`)
  if (errors.length) throw new Error(`page errors in ${label}: ${errors.join('; ')}`)
  const { walk, overview } = result.phases
  console.log(`${label.padEnd(34)} walk ${walk.averageFps.toFixed(0).padStart(4)} fps p95 ${walk.p95FrameMs.toFixed(1)}ms calls ${walk.drawCallsMedian} tris ${(walk.trianglesMedian / 1000).toFixed(0)}k | overview ${overview.averageFps.toFixed(0).padStart(4)} fps p95 ${overview.p95FrameMs.toFixed(1)}ms calls ${overview.drawCallsMedian} tris ${(overview.trianglesMedian / 1000).toFixed(0)}k`)
  return { label, uncapped: options.uncapped ?? true, ...result }
}

function environment() {
  const read = (command) => { try { return powershell(command) } catch { return 'unavailable' } }
  return {
    date: new Date().toISOString(),
    power: read("$b = Get-CimInstance Win32_Battery; 'battery ' + $b.EstimatedChargeRemaining + '%, status ' + $b.BatteryStatus + ' (2 = mains)'"),
    plan: read('powercfg /getactivescheme'),
    gpuDriver: read('(Get-CimInstance Win32_VideoController).DriverVersion'),
    otherChromeProcesses: Number(read('(Get-Process chrome -ErrorAction SilentlyContinue | Measure-Object).Count')),
  }
}

try {
  if (task === 'smoke') {
    const r = await measure('smoke: town + 10 houses', 'n=10&mode=lod&town=1&warm=2&walk=3&overview=2')
    console.log(JSON.stringify({ gpu: r.gpu, canvas: r.canvas, memory: r.memory, levels: r.phases.walk.averageHousesPerLevel }))
  } else if (task === 'bench') {
    const plan = []
    const add = (label, query, options) => plan.push([label, query, options])
    add('empty scene', 'n=0&mode=lod')
    add('town today', 'n=0&mode=lod&town=1')
    for (const n of [10, 20, 40]) for (const mode of ['lod', 'inst', 'all0']) add(`houses ${n} ${mode}`, `n=${n}&mode=${mode}`)
    for (const n of [10, 20, 40]) for (const mode of ['lod', 'inst']) add(`town + ${n} ${mode}`, `n=${n}&mode=${mode}&town=1`)
    const capped = { uncapped: false }
    add('60Hz town today', 'n=0&mode=lod&town=1', capped)
    for (const n of [10, 20, 40]) add(`60Hz town + ${n} lod`, `n=${n}&mode=lod&town=1`, capped)
    add('60Hz town + 40 inst', 'n=40&mode=inst&town=1', capped)
    add('60Hz houses 40 inst', 'n=40&mode=inst', capped)
    const full = { width: 1920, height: 1080 }
    add('1080p town today', 'n=0&mode=lod&town=1', full)
    add('1080p town + 40 lod', 'n=40&mode=lod&town=1', full)
    add('1080p town + 40 inst', 'n=40&mode=inst&town=1', full)
    add('1080p houses 40 inst', 'n=40&mode=inst', full)
    add('repeat: town + 40 lod', 'n=40&mode=lod&town=1') // same as earlier: shows run-to-run and heat drift

    const report = { environment: environment(), runs: [] }
    for (const [label, query, options] of plan) {
      report.runs.push(await measure(label, query, options))
      fs.writeFileSync(`${OUT}/house-lod-results.json`, JSON.stringify(report, null, 1))
    }
    report.environmentAtEnd = environment()
    fs.writeFileSync(`${OUT}/house-lod-results.json`, JSON.stringify(report, null, 1))
    console.log('BENCHMARK COMPLETE', report.runs.length, 'runs')
  } else if (task === 'visual') {
    const shots = {}
    const shoot = async (key, query) => {
      const { browser, page, errors } = await open(query, { uncapped: false })
      shots[key] = (await page.screenshot()).toString('base64')
      await browser.close()
      if (errors.length) throw new Error(errors.join('; '))
    }
    // each pair: two neighbouring levels at the distance where the switch happens
    const pairs = [['switch1', 0, 1, 25, 640, 470], ['switch2', 1, 2, 55, 340, 240], ['closeup', 0, 1, 14, 980, 700],
      ['switch1-bright', 0, 1, 25, 640, 470, '&inspect=1'], ['switch2-bright', 1, 2, 55, 340, 240, '&inspect=1'], ['closeup-bright', 0, 1, 14, 980, 700, '&inspect=1']]
    const composer = await chromium.launch()
    const sheet = await composer.newPage({ viewport: { width: 1000, height: 600 } })
    const differences = {}
    for (const [name, a, b, distance, w, h, extra = ''] of pairs) {
      for (const level of [a, b]) await shoot(`${name}-${level}`, `n=1&view=compare&mode=force&level=${level}&distance=${distance}${extra}`)
      const scale = name.startsWith('switch2') ? 2 : 1
      const cell = (level) => `<figure style="margin:0"><figcaption style="padding:4px 8px;font:bold 16px sans-serif">LOD${level} at ${distance} m${scale > 1 ? ' (enlarged 2x)' : ''}</figcaption><div style="width:${w * scale}px;height:${h * scale}px;overflow:hidden;position:relative"><img src="data:image/png;base64,${shots[`${name}-${level}`]}" style="position:absolute;left:${-(683 - w / 2) * scale}px;top:${-(384 - h / 2) * scale}px;width:${1366 * scale}px"></div></figure>`
      await sheet.setViewportSize({ width: w * scale * 2 + 12, height: h * scale + 30 })
      await sheet.setContent(`<body style="margin:0;background:#fff;display:flex;gap:12px">${cell(a)}${cell(b)}</body>`)
      await sheet.evaluate(() => Promise.all([...document.images].map((i) => i.decode())))
      await sheet.screenshot({ path: `${OUT}/images/${name}.png` })
      differences[name] = await sheet.evaluate(async ([one, two, cw, ch]) => {
        const load = async (data) => { const i = new Image(); i.src = `data:image/png;base64,${data}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(683 - cw / 2, 384 - ch / 2, cw, ch).data }
        const [p, r] = [await load(one), await load(two)]
        let changed = 0
        for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - r[i]) + Math.abs(p[i + 1] - r[i + 1]) + Math.abs(p[i + 2] - r[i + 2]) > 60) changed++
        return changed / (p.length / 4)
      }, [shots[`${name}-${a}`], shots[`${name}-${b}`], w, h])
    }
    await composer.close()
    await shoot('tint', 'n=40&mode=lod&view=overview&tint=1')
    fs.writeFileSync(`${OUT}/images/levels-tinted-40.png`, Buffer.from(shots.tint, 'base64'))
    fs.writeFileSync(`${OUT}/images/switch-differences.json`, JSON.stringify(differences, null, 1))
    console.log('share of pixels that visibly change at each switch', JSON.stringify(differences))
  } else if (task === 'trees') {
    // 1. same view with the old and the instanced forest: how many pixels differ?
    const shot = async (query, size) => {
      const { browser, page, errors } = await open(query, { uncapped: false, ...size })
      const png = (await page.screenshot()).toString('base64')
      await browser.close()
      if (errors.length) throw new Error(errors.join('; '))
      return png
    }
    const views = [['tour view', 'n=0&town=1&view=overview&test=1', {}], ['eye level, lane', 'n=0&town=1&view=walk&at=4&test=1', {}],
      ['eye level, forest edge', 'n=0&town=1&view=walk&at=11&test=1', {}], ['tour view 1080p', 'n=0&town=1&view=overview&test=1', { width: 1920, height: 1080 }]]
    const composer = await chromium.launch()
    const sheet = await composer.newPage()
    const visual = {}
    for (const [name, query, size] of views) {
      const before = await shot(`${query}&trees=classic`, size)
      const after = await shot(query, size)
      visual[name] = await sheet.evaluate(async ([a, b]) => {
        const load = async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data }
        const [p, q] = [await load(a), await load(b)]
        let any = 0, visible = 0, max = 0
        for (let i = 0; i < p.length; i += 4) {
          const d = Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2])
          if (d > 0) any++
          if (d > 30) visible++
          max = Math.max(max, d)
        }
        const n = p.length / 4
        return { pixelsChangedAtAll: any / n, pixelsChangedVisibly: visible / n, largestChange: max }
      }, [before, after])
      if (name === 'tour view') {
        fs.writeFileSync(`${OUT}/images/trees-before.png`, Buffer.from(before, 'base64'))
        fs.writeFileSync(`${OUT}/images/trees-after.png`, Buffer.from(after, 'base64'))
      }
      console.log('visual', name, JSON.stringify(visual[name]))
    }
    await composer.close()

    // 2. speed: old and instanced trees alternate, twice, so drift and noise hit both equally
    const configs = [['town today', 'n=0&mode=lod&town=1', {}], ['town + 40 houses', 'n=40&mode=lod&town=1', {}],
      ['60Hz town today', 'n=0&mode=lod&town=1', { uncapped: false }], ['60Hz town + 40 houses', 'n=40&mode=lod&town=1', { uncapped: false }],
      ['1080p town today', 'n=0&mode=lod&town=1', { width: 1920, height: 1080 }], ['1080p town + 40 houses', 'n=40&mode=lod&town=1', { width: 1920, height: 1080 }]]
    const report = { environment: environment(), visual, runs: [] }
    for (const round of [1, 2]) {
      for (const [label, query, options] of configs) {
        for (const [variant, extra] of [['old trees', '&trees=classic'], ['instanced trees', '']]) {
          const run = await measure(`${label} | ${variant} | round ${round}`, query + extra, options)
          report.runs.push({ ...run, config: label, variant, round })
          fs.writeFileSync(`${OUT}/trees-results.json`, JSON.stringify(report, null, 1))
        }
      }
    }
    report.environmentAtEnd = environment()
    fs.writeFileSync(`${OUT}/trees-results.json`, JSON.stringify(report, null, 1))
    console.log('TREES COMPLETE', report.runs.length, 'runs')
  } else throw new Error(`unknown task ${task}`)
} finally {
  server.httpServer.close()
}
