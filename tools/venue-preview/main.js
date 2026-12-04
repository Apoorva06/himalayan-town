// Generic preview for an exported venue (venue.glb + venue.json): walk it and judge the real browser look.
// URL: ?venue=kashmiri  &view=<name>  &quality=high|medium|low|lowest (fixed; default is automatic)  &lm=<lightmap brightness>
//      &clean=1  &camera=old (previous camera, for comparison)  &lattice=cut (previous lattice edges, for comparison)
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { blocked, floorHeight, step } from './nav.js'
import { cameraFree } from './camera.js'

const query = new URLSearchParams(location.search)
const venue = query.get('venue') ?? 'kashmiri'
// quality levels; 'auto' steps down while the frame rate stays low.
// Lower levels never drop edge smoothing or glow entirely (distant bulbs and lattice turn harsh without them):
// they swap 4x MSAA for cheaper SMAA and render the glow at half resolution.
const LEVELS = [
  { name: 'high', ratio: Math.min(devicePixelRatio, 1.5), msaa: 4, smaa: false, bloom: 1 },
  { name: 'medium', ratio: 1, msaa: 4, smaa: false, bloom: 1 },
  { name: 'low', ratio: 1, msaa: 0, smaa: true, bloom: 0.5 },
  { name: 'lowest', ratio: 0.75, msaa: 0, smaa: true, bloom: 0.5 },
]
const asked = query.get('quality')
let auto = !asked
let level = Math.max(0, LEVELS.findIndex((q) => q.name === asked))
if (query.has('clean')) document.body.classList.add('clean')
const info = document.getElementById('info')
const bar = document.getElementById('bar')

const meta = await (await fetch(`/${venue}/venue.json`)).json()
const nav = meta.nav
const toWorld = (x, y, z = 0) => new THREE.Vector3(x, z, -y)

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.toneMapping = THREE.AgXToneMapping
renderer.toneMappingExposure = 0.95
renderer.info.autoReset = false
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
const sky = document.createElement('canvas')
sky.width = 2
sky.height = 256
const g = sky.getContext('2d')
const grad = g.createLinearGradient(0, 0, 0, 256)
for (const [at, colour] of [[0, '#16254a'], [0.38, '#46598c'], [0.5, '#b98788'], [0.52, '#233050'], [1, '#101a30']]) grad.addColorStop(at, colour)
g.fillStyle = grad
g.fillRect(0, 0, 2, 256)
const skyTexture = new THREE.CanvasTexture(sky)
skyTexture.mapping = THREE.EquirectangularReflectionMapping
skyTexture.colorSpace = THREE.SRGBColorSpace
scene.background = skyTexture
scene.fog = new THREE.Fog('#2a3558', 30, 85)

const camera = new THREE.PerspectiveCamera(60, 1, 0.08, 150)

// ---- lighting. Blender used many small lamps; a browser cannot afford them, so nearby lamps are merged.
const hemi = new THREE.HemisphereLight('#7f9bd6', '#4a2c18', 0.75)
scene.add(hemi)
const moon = new THREE.DirectionalLight('#8fb0ff', 0.7)
moon.position.set(-9, 14, 6)
scene.add(moon)

function cluster(lamps, count) {
  // farthest-point seeding, then a few rounds of k-means, weighted by lamp power
  const points = lamps.map((l) => ({ p: new THREE.Vector3(...l.p), power: l.power, color: new THREE.Color(...l.color) }))
  const centres = [points[0].p.clone()]
  while (centres.length < Math.min(count, points.length)) {
    const gap = (q) => Math.min(...centres.map((c) => c.distanceToSquared(q.p)))
    centres.push(points.reduce((a, b) => (gap(b) > gap(a) ? b : a)).p.clone())
  }
  let groups = []
  for (let round = 0; round < 8; round++) {
    groups = centres.map(() => [])
    for (const q of points) {
      let best = 0
      centres.forEach((c, i) => { if (c.distanceToSquared(q.p) < centres[best].distanceToSquared(q.p)) best = i })
      groups[best].push(q)
    }
    groups.forEach((members, i) => {
      if (!members.length) return
      const total = members.reduce((s, q) => s + q.power, 0)
      centres[i].set(0, 0, 0)
      for (const q of members) centres[i].addScaledVector(q.p, q.power / total)
    })
  }
  return groups.filter((m) => m.length).map((members) => {
    const total = members.reduce((s, q) => s + q.power, 0)
    const at = new THREE.Vector3()
    const color = new THREE.Color(0, 0, 0)
    for (const q of members) {
      at.addScaledVector(q.p, q.power / total)
      color.r += (q.color.r * q.power) / total
      color.g += (q.color.g * q.power) / total
      color.b += (q.color.b * q.power) / total
    }
    return { at, color, total }
  })
}
// with a baked lightmap, live lamps only light the few unbaked parts (lanterns, bulbs, trees, leaves)
const LIGHT_SCALE = 0.028
const lamps = cluster(meta.lights, meta.lightmap ? 6 : 12).map(({ at, color, total }) => {
  const light = new THREE.PointLight(color, total * LIGHT_SCALE, 11, 1.7)
  light.position.copy(at)
  scene.add(light)
  return light
})

// ---- model
const hideable = []
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const gltf = await loader.loadAsync(`/${venue}/venue.glb`, (e) => {
  info.textContent = `Loading model… ${(e.loaded / 1e6).toFixed(1)} MB`
})
let lightMap = null
if (meta.lightmap) {
  lightMap = await new THREE.TextureLoader().loadAsync(`/${venue}/${meta.lightmap.file}`)
  lightMap.flipY = false // glTF texture convention
  lightMap.colorSpace = THREE.SRGBColorSpace // undoes the gamma used to store it (approximately)
  lightMap.channel = 1 // second UV set (TEXCOORD_1)
}
const lightMapIntensity = (meta.lightmap?.scale ?? 1) * Math.PI * Number(query.get('lm') ?? 1)
// Material mix: matte surfaces show colour x baked light (unlit, cheapest). Shiny ones (metal, glaze, polish)
// keep the full material: the baked light still gives their soft light and shadows, and a reflection
// snapshot of the room (below) gives the moving highlights. ?shiny=brass,walnut overrides the list for tests.
const shinyList = query.get('shiny')?.split(',') ?? meta.shiny
const isShiny = (m) => !!m && 'metalness' in m &&
  (shinyList ? shinyList.some((n) => m.name.replace(/^web_/, '') === n) : m.metalness >= 0.5 || m.roughness <= 0.3)
const shinyMaterials = new Set()
gltf.scene.traverse((o) => {
  if (!o.isMesh) return
  if (isShiny(o.material)) shinyMaterials.add(o.material)
  if (lightMap && o.geometry.attributes.uv1) {
    const m = o.material
    if (shinyMaterials.has(m)) {
      Object.assign(m, { lightMap, lightMapIntensity })
    } else {
      // baked: an unlit material shows colour x stored light, so there is no per-pixel lamp maths
      o.material = new THREE.MeshBasicMaterial({ color: m.color, map: m.map, alphaTest: m.alphaTest, lightMap, lightMapIntensity, name: m.name })
    }
  }
  o.material.side = THREE.DoubleSide
  if (o.material.alphaTest > 0 && query.get('lattice') !== 'cut') {
    if (/pinjrakari/.test(o.material.name)) {
      // window lattice: thin dark bars over bright glass. A hard cut-out makes far bars pop in and out as you move
      // (they get thinner than a pixel); blending the filtered coverage keeps them steady at every quality level.
      Object.assign(o.material, { transparent: true, alphaTest: 0.02, depthWrite: true })
    } else {
      o.material.alphaToCoverage = true // soft cut-out edges wherever 4x MSAA is on (twigs, strings, fretwork)
    }
  }
  if (o.material.emissiveIntensity > 1) o.material.emissiveIntensity *= 0.6
  if (o.material.map) o.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy()
  if (/^(ceil|roof)__/.test(o.name)) hideable.push(o)
})
scene.add(gltf.scene)
window.venueDebug = { THREE, scene, camera, views: meta.views } // for the headless checks (picking what is under a pixel)

// ---- shared meshes (lanterns, bulbs, trees): one copy on the GPU, drawn at every placement
// ownTrees: the venue's temporary backdrop trees. ?ownTrees=0 leaves them out, as the town will (it places its shared
// vegetation instead). They hold no lights, so the light count is the same either way.
const ownTrees = query.get('ownTrees') !== '0'
const backdropTrees = new Set(meta.ownTrees?.instances ?? [])
const matrix = new THREE.Matrix4()
for (const [key, placements] of Object.entries(meta.instances ?? {})) {
  const node = gltf.scene.getObjectByName(`inst__${key}`)
  if (!node) continue
  if (!ownTrees && backdropTrees.has(key)) { node.removeFromParent(); continue }
  const parts = []
  node.traverse((o) => { if (o.isMesh) parts.push(o) })
  gltf.scene.updateMatrixWorld(true)
  for (const part of parts) {
    // compression stores a scale/offset on the node (dequantisation); keep it under each placement
    const local = part.matrixWorld.clone()
    const many = new THREE.InstancedMesh(part.geometry, part.material, placements.length)
    placements.forEach((m, i) => many.setMatrixAt(i, matrix.fromArray(m).multiply(local)))
    many.computeBoundingSphere()
    scene.add(many)
  }
  node.removeFromParent()
}

// ---- shared library textures (wood, plaster, stone, snow), loaded by path from public/assets/textures/<set>/.
// Each is tinted so its average colour matches the venue palette colour: the palette stays, the grain is added.
// ?tex=0 turns them off for comparison.
if (meta.textures && query.get('tex') !== '0') {
  const loaded = {}
  const loadSet = (set) => (loaded[set] ??= new THREE.TextureLoader().loadAsync(`/assets/textures/${set}/${set}_color_1k.jpg`).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = renderer.capabilities.getMaxAnisotropy()
    const c = document.createElement('canvas')
    c.width = c.height = 16
    c.getContext('2d').drawImage(t.image, 0, 0, 16, 16)
    const px = c.getContext('2d').getImageData(0, 0, 16, 16).data
    const avg = [0, 0, 0]
    for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) avg[k] += px[i + k] / 255 / 256
    t.userData.average = new THREE.Color().setRGB(...avg, THREE.SRGBColorSpace) // linear average
    return t
  }))
  const jobs = []
  scene.traverse((o) => {
    if (!o.isMesh) return
    const base = o.material.name.replace(/^web_/, '').replace(/\.\d+$/, '')
    const entry = meta.textures[base]
    if (!entry || o.material.userData.textured) return
    const m = o.material
    m.userData.textured = true
    jobs.push(loadSet(entry.set).then((t) => {
      const a = t.userData.average
      m.color.setRGB(Math.min(4, m.color.r / a.r), Math.min(4, m.color.g / a.g), Math.min(4, m.color.b / a.b))
      m.map = t
      m.needsUpdate = true
    }))
  })
  await Promise.all(jobs)
}

// ---- reflections for shiny materials: one snapshot of the room from its centre, taken once at load (before the
// walker and snow exist), blurred per roughness by PMREM. Costs nothing per frame.
scene.traverse((o) => { if (o.isMesh && isShiny(o.material)) shinyMaterials.add(o.material) })
const envAt = meta.reflection ?? [0, 1.5, -(nav.doorY + 4.5)] // three.js coordinates; default: inside the main room
{
  const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType })
  const cubeCamera = new THREE.CubeCamera(0.1, 120, cube)
  cubeCamera.position.set(...envAt)
  cubeCamera.update(renderer, scene)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envMap = pmrem.fromCubemap(cube.texture).texture
  pmrem.dispose()
  cube.dispose()
  for (const m of shinyMaterials) {
    m.envMap = envMap
    m.envMapIntensity = Number(query.get('env') ?? 1)
    m.needsUpdate = true
  }
}

// ---- falling snow, only outdoors
const flakes = 900
const snow = new Float32Array(flakes * 3)
const place = (i, y) => {
  let x, d
  do { x = Math.random() * 24 - 12; d = Math.random() * 30 - 12 } while (Math.abs(x) < 6.5 && d > 5.4 && d < 15.4)
  snow.set([x, y, -d], i * 3)
}
for (let i = 0; i < flakes; i++) place(i, Math.random() * 9)
const snowGeometry = new THREE.BufferGeometry()
snowGeometry.setAttribute('position', new THREE.BufferAttribute(snow, 3))
const dot = document.createElement('canvas')
dot.width = dot.height = 32
const d2 = dot.getContext('2d')
const soft = d2.createRadialGradient(16, 16, 0, 16, 16, 16)
soft.addColorStop(0, '#ffffffff')
soft.addColorStop(1, '#ffffff00')
d2.fillStyle = soft
d2.fillRect(0, 0, 32, 32)
scene.add(new THREE.Points(snowGeometry, new THREE.PointsMaterial({ size: 0.055, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false })))

// ---- walker
const walker = new THREE.Group()
walker.userData.walker = true // the checks ignore it when looking for what blocks the view
const coat = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.85, 4, 12), new THREE.MeshStandardMaterial({ color: '#2f4a73', roughness: 0.9 }))
coat.position.y = 0.68
const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshStandardMaterial({ color: '#c98d68', roughness: 0.8 }))
head.position.y = 1.5
walker.add(coat, head)
scene.add(walker)
let pos = { ...nav.spawn }
let yaw = 0 // 0 looks from the entrance towards the takht
let pitch = -0.12
let viewing = null
let camDist = 3.0

const keys = new Set()
addEventListener('keydown', (e) => { keys.add(e.code); if (/^(KeyW|KeyA|KeyS|KeyD|Arrow)/.test(e.code)) { viewing = null; e.preventDefault() } })
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => keys.clear())
const touches = new Map()
const canvas = renderer.domElement
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId)
  const walk = e.pointerType === 'touch' && e.clientX < innerWidth / 2
  touches.set(e.pointerId, { walk, x: e.clientX, y: e.clientY, dx: 0, dy: 0 })
  viewing = null
})
canvas.addEventListener('pointermove', (e) => {
  const t = touches.get(e.pointerId)
  if (!t) return
  if (t.walk) {
    t.dx = THREE.MathUtils.clamp((e.clientX - t.x) / 60, -1, 1)
    t.dy = THREE.MathUtils.clamp((e.clientY - t.y) / 60, -1, 1)
    return
  }
  yaw -= (e.clientX - t.x) * 0.005
  pitch = THREE.MathUtils.clamp(pitch - (e.clientY - t.y) * 0.004, -0.9, 0.6)
  t.x = e.clientX
  t.y = e.clientY
})
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => touches.delete(e.pointerId))

const button = (label, action) => {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = () => { action(); b.blur() }
  bar.appendChild(b)
}
button('Walk', () => { viewing = null })
button('Restart at entrance', () => { viewing = null; pos = { ...nav.spawn }; yaw = 0; pitch = -0.12 })
for (const name of Object.keys(meta.views)) button(`View: ${name.replace('_', ' ')}`, () => { viewing = name; resize() })

// ---- fixed walkthrough for benchmarks: window.venueTour = { path: [[x, y], ...], speed } walks the path at a
// constant speed in real time (so every quality level covers the same route), turning smoothly to face the way it
// goes, and leaves frame-time statistics in window.venueTourResult. Positions are set directly; any point inside
// an obstacle is counted (a free collision check of the route).
let tour = null
function runTour(raw) {
  if (!tour.started) Object.assign(tour, { started: true, s: 0, t: 0, times: [], blockedPoints: 0, legs: tour.path.slice(1).map((p, i) => Math.hypot(p[0] - tour.path[i][0], p[1] - tour.path[i][1])) })
  tour.t += raw
  if (tour.t > 1) tour.times.push(raw) // the first second warms up (shader compiles)
  tour.s += (tour.speed ?? 1.8) * raw
  let s = tour.s, i = 0
  while (i < tour.legs.length && s > tour.legs[i]) s -= tour.legs[i++]
  if (i >= tour.legs.length) {
    const ms = tour.times.map((t) => t * 1000).sort((a, b) => a - b)
    const pct = (q) => ms[Math.min(ms.length - 1, Math.floor(q * ms.length))]
    window.venueTourResult = {
      level: LEVELS[level].name, seconds: +tour.t.toFixed(1), frames: ms.length,
      fps: +(ms.length / (ms.reduce((a, b) => a + b, 0) / 1000)).toFixed(1),
      p50: +pct(0.5).toFixed(1), p95: +pct(0.95).toFixed(1), p99: +pct(0.99).toFixed(1),
      low1: +(1000 / pct(0.99)).toFixed(1), worst: +ms[ms.length - 1].toFixed(1),
      over33: ms.filter((m) => m > 33.4).length, blockedPoints: tour.blockedPoints,
    }
    tour = null
    return
  }
  const [ax, ay] = tour.path[i], [bx, by] = tour.path[i + 1]
  const f = s / tour.legs[i]
  pos = { x: ax + (bx - ax) * f, y: ay + (by - ay) * f }
  if (blocked(nav, pos.x, pos.y, 0.3)) tour.blockedPoints++
  const heading = Math.atan2(-(bx - ax), by - ay)
  const turn = Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw))
  yaw += turn * Math.min(1, Math.min(raw, 0.05) * 3)
  walker.rotation.y = Math.atan2(bx - ax, -(by - ay))
}
Object.defineProperty(window, 'venueTour', { set(v) { viewing = null; pitch = -0.12; yaw = 0; tour = { ...v } }, get() { return tour } })
window.venueDebug.place = (x, y, yawRad, pitchRad = -0.12) => { viewing = null; pos = { x, y }; yaw = yawRad; pitch = pitchRad; camDist = 3.0 }

// ---- rendering
let composer, bloom
const frames = []
function setup() {
  composer?.dispose()
  const size = new THREE.Vector2(innerWidth, innerHeight)
  const q = LEVELS[level]
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.msaa })
  composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))
  bloom = new UnrealBloomPass(size, Number(query.get('bloom') ?? 0.12), 0.3, 1.15) // 4 Dec 2026: was 0.16 / 1.1, slightly too much glow
  if (q.bloom < 1) { // cheaper glow: blur a smaller image (it is soft anyway)
    const full = bloom.setSize.bind(bloom)
    bloom.setSize = (w, h) => full(Math.round(w * q.bloom), Math.round(h * q.bloom))
  }
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  if (q.smaa) composer.addPass(new SMAAPass())
}
function resize() {
  renderer.setPixelRatio(LEVELS[level].ratio)
  renderer.setSize(innerWidth, innerHeight)
  composer.setPixelRatio(renderer.getPixelRatio())
  composer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  const lens = viewing ? meta.views[viewing].lens : null
  // match the Blender still (36 mm sensor, horizontal fit) so the two can be compared
  camera.fov = lens ? THREE.MathUtils.radToDeg(2 * Math.atan(18 / lens / camera.aspect)) : camera.aspect < 1 ? 75 : 58
  camera.updateProjectionMatrix()
}
function setLevel(next) { level = next; frames.length = 0; setup(); resize() }
button(`Quality: ${auto ? 'auto' : LEVELS[level].name}`, () => {
  // auto -> fixed high -> fixed low -> auto
  if (auto) { auto = false; setLevel(0) } else if (level === 0) setLevel(2); else { auto = true; setLevel(0) }
  bar.querySelector('button:last-of-type').textContent = `Quality: ${auto ? 'auto' : LEVELS[level].name}`
})
setup()
if (query.get('cam')) { // ?cam=x,y,z,tx,ty,tz[,lens] in Blender coordinates (z up): any close-up for checks
  const [x, y, z, tx, ty, tz, lens = 35] = query.get('cam').split(',').map(Number)
  meta.views.custom = { p: toWorld(x, y, z).toArray(), target: toWorld(tx, ty, tz).toArray(), lens }
  viewing = 'custom'
}
if (query.get('view') && meta.views[query.get('view')]) viewing = query.get('view')
resize()
addEventListener('resize', resize)

const clock = new THREE.Timer()
let indoors = 0
let shown = 0
let lastChange = 0
renderer.setAnimationLoop(() => {
  clock.update()
  const raw = clock.getDelta()
  const dt = Math.min(raw, 0.05)
  let forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
  let right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
  for (const t of touches.values()) if (t.walk) { forward -= t.dy; right += t.dx }
  const length = Math.hypot(forward, right)
  if (tour) runTour(raw)
  else if (length > 0.05) {
    const speed = (keys.has('ShiftLeft') ? 4 : 2.2) * dt * Math.min(length, 1) / length
    const dx = (-Math.sin(yaw) * forward + Math.cos(yaw) * right) * speed
    const dy = (Math.cos(yaw) * forward + Math.sin(yaw) * right) * speed
    pos = step(nav, pos, dx, dy, 0.3)
    walker.rotation.y = Math.atan2(dx, -dy)
  }
  const z = floorHeight(nav, pos.x, pos.y)
  walker.position.copy(toWorld(pos.x, pos.y, z))

  // indoors, lower the cool outdoor fill so the hall reads warm
  indoors = THREE.MathUtils.smoothstep(viewing ? -meta.views[viewing].p[2] : pos.y, nav.doorY - 0.8, nav.doorY + 0.8)
  hemi.intensity = THREE.MathUtils.lerp(0.6, 0.2, indoors)
  moon.intensity = THREE.MathUtils.lerp(0.7, 0.05, indoors) // no shadows yet, so fade the moon indoors

  walker.visible = !viewing
  for (const o of hideable) o.visible = true
  if (viewing) {
    const v = meta.views[viewing]
    camera.position.set(...v.p)
    camera.lookAt(...v.target)
  } else {
    // third-person camera: 3 m behind the head, stopped in front of the first obstacle between them
    // (walls, pillars, the sign board, the lintel: every nav obstacle has a height, see camera.js)
    const look = toWorld(pos.x, pos.y, z + 1.4)
    const inside = pos.y > nav.doorY
    const want = 3.0
    if (query.get('camera') === 'old') {
      let back = want
      const behind = (d) => ({ x: pos.x + Math.sin(yaw) * d, y: pos.y - Math.cos(yaw) * d })
      const clear = (p) => {
        if (inside) return Math.abs(p.x) < 5.8 && p.y > 6.0 && p.y < 14.5
        if (pos.y > -5.4) return Math.abs(p.x) < 6.8 && p.y < 5.0 && p.y > -5.3
        return true
      }
      while (back > 0.25 && !clear(behind(back * Math.cos(pitch)))) back -= 0.15
      const c = behind(back * Math.cos(pitch))
      camera.position.copy(toWorld(c.x, c.y, THREE.MathUtils.clamp(z + 1.65 - Math.sin(pitch) * back, 0.4, inside ? 3.6 : 6)))
      camDist = back
    } else {
      const head = { x: pos.x, y: pos.y, z: z + 1.4 }
      const far = {
        x: pos.x + Math.sin(yaw) * want * Math.cos(pitch), y: pos.y - Math.cos(yaw) * want * Math.cos(pitch),
        z: THREE.MathUtils.clamp(z + 1.65 - Math.sin(pitch) * want, 0.4, inside ? 3.6 : 6),
      }
      const length = Math.hypot(far.x - head.x, far.y - head.y, far.z - head.z)
      const free = Math.max(0.3, cameraFree(nav, head, far) * length - 0.05)
      // pull in at once (never show a wall from inside), ease back out (no jumps when an obstacle passes)
      camDist = free < camDist ? free : camDist + (free - camDist) * Math.min(1, dt * 3)
      const k = Math.min(camDist, free) / length
      camera.position.copy(toWorld(head.x + (far.x - head.x) * k, head.y + (far.y - head.y) * k, head.z + (far.z - head.z) * k))
    }
    camera.lookAt(look)
    walker.visible = camDist > 0.7
  }

  for (let i = 0; i < flakes; i++) {
    snow[i * 3 + 1] -= dt * (0.35 + (i % 7) * 0.04)
    snow[i * 3] += Math.sin(clock.getElapsed() + i) * dt * 0.05
    if (snow[i * 3 + 1] < 0) place(i, 9)
  }
  snowGeometry.attributes.position.needsUpdate = true

  renderer.info.reset()
  composer.render()

  frames.push(raw)
  if (frames.length > 120) frames.shift()
  if (clock.getElapsed() - shown > 0.5) {
    shown = clock.getElapsed()
    const fps = frames.length / frames.reduce((s, f) => s + f, 0)
    const stats = {
      fps: Math.round(fps), drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      lights: lamps.length, quality: `${auto ? 'auto: ' : ''}${LEVELS[level].name}`, size: `${canvas.width}x${canvas.height}`,
    }
    if (auto && frames.length >= 60 && fps < 42 && level < LEVELS.length - 1 && clock.getElapsed() - lastChange > 3) {
      lastChange = clock.getElapsed()
      setLevel(level + 1)
    }
    window.venueStats = { ...stats, pos, floor: z, shiny: [...shinyMaterials].map((m) => m.name.replace(/^web_/, '')) }
    info.textContent = `PRELIMINARY: layout and lighting check, not final art\n${stats.fps} fps · ${stats.drawCalls} draw calls · ${(stats.triangles / 1000).toFixed(0)}k triangles drawn\n${lightMap ? 'baked light' : 'live light'} + ${shinyMaterials.size} shiny materials + ${stats.lights} lamps · ${stats.quality} · ${stats.size} · ${(meta.bytes / 1e6).toFixed(1)} MB\n${indoors > 0.5 ? 'Inside the mehfil hall' : 'Kahwa forecourt'}`
  }
})
