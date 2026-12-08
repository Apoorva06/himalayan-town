// Device-capability auto-tiering: validate against a normal run, a 4x CPU-throttled run (the phone proxy already used
// elsewhere in this sprint), and a simulated weak/software GPU string.
//     node scripts/diag/auto-tier.mjs [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
const [base = 'http://localhost:5220'] = process.argv.slice(2)

// a fresh browser per run (not one shared instance): three heavy page loads back to back in one browser proved much
// less reliable on this machine than isolated runs, even with each context closed in between
async function run(label, { throttle = 1, fakeRenderer = null } = {}) {
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  if (fakeRenderer) {
    await page.addInitScript((renderer) => {
      const MARK = 0x9246 // any id unlikely to collide with a real WebGL parameter name
      const fakeExt = { UNMASKED_RENDERER_WEBGL: MARK, UNMASKED_VENDOR_WEBGL: 0x9245 }
      const patch = (proto) => {
        const origExt = proto.getExtension, origParam = proto.getParameter
        proto.getExtension = function (name) { return name === 'WEBGL_debug_renderer_info' ? fakeExt : origExt.call(this, name) }
        proto.getParameter = function (p) { return p === MARK ? renderer : origParam.call(this, p) }
      }
      patch(WebGLRenderingContext.prototype)
      if (window.WebGL2RenderingContext) patch(WebGL2RenderingContext.prototype)
    }, fakeRenderer)
  }
  if (throttle > 1) {
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  }
  await page.goto(`${base}/?town=new&layout=suggested&test=1&autotier=1`, { waitUntil: 'domcontentloaded', timeout: 180000 })
  const d = await page.waitForFunction(() => window.__autoTier, null, { timeout: 60000 }).then((h) => h.jsonValue()).catch(() => null)
  console.log(label.padEnd(28), JSON.stringify(d))
  await browser.close()
  return d
}

const normal = await run('normal (no throttle)')
const throttled = await run('4x CPU throttle (phone proxy)', { throttle: 4 })
const weakGpu = await run('simulated weak GPU string', { fakeRenderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 16.0.0)))' })

const order = { low: 0, medium: 1, high: 2 }
console.log('\n--- checks ---')
console.log('throttled <= normal:', order[throttled?.tier] <= order[normal?.tier] ? 'pass' : 'FAIL', `(${throttled?.tier} <= ${normal?.tier})`)
console.log('weak GPU string -> low:', weakGpu?.tier === 'low' ? 'pass' : 'FAIL', `(got ${weakGpu?.tier})`)
