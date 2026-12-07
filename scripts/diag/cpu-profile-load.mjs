// CPU profile of a cold town load (first N seconds): which JavaScript the main thread runs, by function (self time).
//     npx vite build --minify false --outDir dist-prof && npx vite preview --outDir dist-prof --port 4174
//     node scripts/diag/cpu-profile-load.mjs <out.json> [baseUrl=http://localhost:4174] [seconds=30] [extra query]
// Groups self time into: shader/GPU calls (WebGL natives), three.js renderer, model loading and decoding (GLTF, meshopt,
// KTX2), the app's own scene building (build*.ts), React (mounting), text (troika), garbage collection, idle, other.
import { chromium } from '@playwright/test'
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [out = 'cpu-load.json', base = 'http://localhost:4174', seconds = '30', extra = ''] = process.argv.slice(2)
const dir = mkdtempSync(join(tmpdir(), 'cpu-prof-'))
const ctx = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: true, viewport: { width: 1280, height: 720 }, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = ctx.pages()[0] ?? (await ctx.newPage())
const cdp = await ctx.newCDPSession(page)
await cdp.send('Profiler.enable')
await cdp.send('Profiler.setSamplingInterval', { interval: 500 })
await cdp.send('Profiler.start')
await page.goto(`${base}/?test=1&perf=1&pose=ic-approach${extra}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.waitForTimeout(+seconds * 1000)
const { profile } = await cdp.send('Profiler.stop')
await ctx.close(); rmSync(dir, { recursive: true, force: true })

const byId = new Map(profile.nodes.map((n) => [n.id, n]))
const self = new Map()
for (let i = 0; i < profile.samples.length; i++) self.set(profile.samples[i], (self.get(profile.samples[i]) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000)
const RULES = [
  ['idle', (f) => f === '(idle)' || f === '(program)'],
  ['garbage collection', (f) => f === '(garbage collector)'],
  ['WebGL calls (shader compile, uploads, draws)', (f, u) => !u && /^(compileShader|linkProgram|getProgramParameter|getShaderParameter|texImage2D|texSubImage2D|compressedTexImage2D|texStorage2D|bufferData|drawElements|drawArrays|drawElementsInstanced|getProgramInfoLog|getShaderInfoLog|uniform|bindTexture|generateMipmap)/.test(f)],
  ['model loading and decoding (GLTF, meshopt, KTX2, images)', (f, u) => /GLTF|gltf|meshopt|Meshopt|KTX2|ktx|decodeGltf|BasisU|transcod|ImageBitmap|parseGLTF|loadBuffer/i.test(f + ' ' + u)],
  ['text (troika)', (f, u) => /troika|typr|sdf|Text/i.test(f + ' ' + u)],
  ['React (mounting components)', (f, u) => /performUnitOfWork|beginWork|completeWork|commitRoot|reconcile|renderWithHooks|commitMutationEffects|workLoop|scheduler|flushPassive|react-reconciler|react-dom/i.test(f + ' ' + u)],
  ['app scene building (build*, procedural geometry, canvas textures)', (f) => /^build|Texture$|texture[A-Z]?|createMaterials|addLightMapUv|merge|Geometry$|extrude|lathe|kathKuni|seeded|Forest|tree|placements|instanc/i.test(f)],
  ['three.js renderer (projecting, sorting, state)', (f, u) => /render|project|WebGLRenderer|WebGLPrograms|getProgram|setProgram|refreshUniforms|updateMatrixWorld|traverse|Frustum|intersects|computeBounding|sortOpaque|WebGLState|WebGLTextures|uploadTexture|setTexture|Matrix4|Vector3|Box3|Sphere/i.test(f)],
]
const groups = {}, top = []
for (const [id, ms] of self) {
  const n = byId.get(id), f = n.callFrame.functionName || '(anonymous)', u = n.callFrame.url || ''
  const g = (RULES.find(([, t]) => t(f, u)) ?? ['other JavaScript'])[0]
  groups[g] = (groups[g] ?? 0) + ms
  top.push({ f, u: u.replace(/^.*\//, ''), line: n.callFrame.lineNumber, ms })
}
const merged = {}
for (const t of top) { const k = `${t.f} (${t.u}:${t.line})`; merged[k] = (merged[k] ?? 0) + t.ms }
const result = { seconds: +seconds, groupsMs: Object.fromEntries(Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v)])),
  topFunctions: Object.entries(merged).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [k, Math.round(v)]) }
writeFileSync(out, JSON.stringify(result, null, 1))
console.log(JSON.stringify(result, null, 1))
