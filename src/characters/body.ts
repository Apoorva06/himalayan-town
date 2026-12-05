// Dressing a body on the shared skeleton (no new models): the CC0 body's palette regions (skin, hair, top, trousers,
// eyes, shoes) are found once from its palette texture, then each LOOK repaints them as vertex colours (material swap),
// reshapes the body through bone offsets (build: man, woman, elder, fairy) and a few vertex moves (short hair, flatter
// chest), and marks cloth with a pattern id the cloth shader turns into woollen weave and woven borders.
// Pure three.js, no React. Geometry is cloned per look (1.9k triangles), never per instance.
import * as THREE from 'three'
import type { Build, Look, Region } from './looks'

export const REGION_IDS: Region[] = ['skin', 'hair', 'top', 'sleeve', 'bottom', 'shin', 'shoe', 'eye', 'shawl', 'lip']

/** Palette colour -> base region (the Quaternius palette: peach skin, yellow hair, orange top, blue jeans, dark eyes). */
export function classifyColour(r: number, g: number, b: number): Region {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b
  if (lum < 0.16) return 'eye'
  if (b > r && b > g * 0.9) return 'bottom'
  if (r > 0.6 && g > 0.55 && b < 0.45 && g > b + 0.2) return 'hair'
  if (r > 0.7 && g < 0.55 && b < 0.45) return 'top'
  if (r > 0.6 && g > 0.45 && b > 0.35) return 'skin'
  if (r > 0.45 && g < 0.4) return 'lip'
  return 'shoe'
}

/** Bone that weighs most on each vertex (names resolved without a mixamo prefix). */
function dominantBones(geo: THREE.BufferGeometry, bones: THREE.Bone[]): string[] {
  const si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight')
  const out: string[] = []
  for (let i = 0; i < si.count; i++) {
    let best = 0, bw = -1
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k) } }
    out.push(bones[best]?.name.replace(/^mixamorig:?/, '') ?? '')
  }
  return out
}

/** Reads palette pixels (ImageBitmap / HTMLImageElement) through a canvas, once per image. */
const pixelCache = new WeakMap<object, { data: Uint8ClampedArray; w: number; h: number }>()
function pixels(img: CanvasImageSource & { width: number; height: number }) {
  let p = pixelCache.get(img)
  if (!p) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    p = { data: ctx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }
    pixelCache.set(img, p)
  }
  return p
}

export interface BodyInfo {
  /** base region per vertex (from the palette) */
  base: Region[]
  bone: string[]
  /** bind-space position of a few bones and the body's frame */
  head: THREE.Vector3; neck: THREE.Vector3; hips: THREE.Vector3; up: THREE.Vector3; fwd: THREE.Vector3; skull: number
}

/** Region and bone per vertex of the body's skinned mesh (read once per source mesh). */
export function analyseBody(mesh: THREE.SkinnedMesh): BodyInfo {
  const geo = mesh.geometry
  const uv = geo.getAttribute('uv')
  const map = (mesh.material as THREE.MeshStandardMaterial).map
  const base: Region[] = []
  const img = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined
  const px = img ? pixels(img) : null
  for (let i = 0; i < geo.getAttribute('position').count; i++) {
    if (!px || !uv) { base.push('top'); continue }
    // glTF textures are not flipped (flipY false): v runs down the image
    const x = Math.min(px.w - 1, Math.max(0, Math.floor(uv.getX(i) * px.w)))
    const y = Math.min(px.h - 1, Math.max(0, Math.floor(uv.getY(i) * px.h)))
    const o = (y * px.w + x) * 4
    base.push(classifyColour(px.data[o] / 255, px.data[o + 1] / 255, px.data[o + 2] / 255))
  }
  const bone = dominantBones(geo, mesh.skeleton.bones)
  const bindPos = (name: string) => {
    const i = mesh.skeleton.bones.findIndex((b) => b.name.replace(/^mixamorig:?/, '') === name)
    return i < 0 ? new THREE.Vector3() : new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert())
  }
  const head = bindPos('Head'), hips = bindPos('Hips')
  const up = head.clone().sub(hips).normalize()
  // forward = from the head towards the eyes
  const p = new THREE.Vector3(), eyes = new THREE.Vector3()
  let n = 0, skull = 0, ns = 0
  const pos = geo.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix)
    if (base[i] === 'eye' && bone[i] === 'Head') { eyes.add(p); n++ }
    if (base[i] === 'skin' && bone[i] === 'Head') { skull += p.distanceTo(head); ns++ }
  }
  const fwd = n ? eyes.divideScalar(n).sub(head) : new THREE.Vector3(0, 0, 1)
  fwd.addScaledVector(up, -fwd.dot(up)).normalize()
  return { base, bone, head, neck: bindPos('Neck'), hips, up, fwd, skull: ns ? skull / ns : 0.1 }
}

const ARM = /Arm$|ForeArm$/, FORE = /ForeArm$/, HAND = /Hand/, THIGH = /UpLeg$/, SHIN = /Leg$/, FOOT = /Foot|Toe/, TRUNK = /Spine|Hips|Shoulder|Neck/

/** The region a vertex is painted as for a look (sleeves cover the arms, long garments cover the legs). */
export function regionFor(base: Region, bone: string, look: Pick<Look, 'sleeves' | 'garment'>, heightAlongUp: number, kneeH: number, floorH = kneeH - 1): Region {
  if (base === 'eye' || base === 'lip') return base
  if (base === 'hair') return 'hair'
  if (base === 'skin' || base === 'top') {
    if (HAND.test(bone)) return 'skin'
    if (ARM.test(bone)) return look.sleeves === 'long' || (look.sleeves === 'elbow' && !FORE.test(bone)) || base === 'top' ? 'sleeve' : 'skin'
    if (TRUNK.test(bone) && base === 'top') return 'top'
    return base === 'top' ? 'top' : 'skin'
  }
  if (base === 'bottom') {
    // a long garment (pheran, pattu dress, robe) covers the thighs and the knee; the trouser shows below it
    if (look.garment !== 'trousers' && (THIGH.test(bone) || TRUNK.test(bone) || (SHIN.test(bone) && heightAlongUp > kneeH - (kneeH - floorH) * (look.garment === 'long' ? 0.45 : 0.05)))) return 'top'
    return SHIN.test(bone) || FOOT.test(bone) ? 'shin' : 'bottom'
  }
  return base
}

/** Pattern ids read by the cloth shader: 0 skin / hair / eyes, 1 plain wool, 2 patterned (pattu border, tilla). */
const PATTERN: Partial<Record<Region, number>> = { top: 1, sleeve: 1, bottom: 1, shin: 1, shoe: 0.5, shawl: 2, scarf: 1 }

/** Bone offsets per build: positions are scaled (bind-pose proportions), no animation track touches them. */
const BUILDS: Record<Build, { shoulders: number; hips: number; neck: number; arms: number }> = {
  man: { shoulders: 1.14, hips: 0.94, neck: 1.05, arms: 1.04 },
  woman: { shoulders: 1, hips: 1, neck: 1, arms: 1 },
  elder: { shoulders: 0.96, hips: 1.04, neck: 0.92, arms: 0.98 },
  fairy: { shoulders: 0.94, hips: 0.92, neck: 1.08, arms: 1.02 },
}

export function applyBuild(root: THREE.Object3D, build: Build) {
  const b = BUILDS[build]
  root.traverse((o) => {
    const n = o.name.replace(/^mixamorig:?/, '')
    if ((o as THREE.Bone).isBone) {
      if (o.userData.rest === undefined) o.userData.rest = o.position.clone()
      const rest = o.userData.rest as THREE.Vector3
      const k = /Shoulder$/.test(n) ? b.shoulders : /UpLeg$/.test(n) ? b.hips : n === 'Neck' ? b.neck : /ForeArm$|Hand$/.test(n) ? b.arms : 1
      o.position.copy(rest).multiplyScalar(k)
    }
  })
}

/**
 * Repaint and reshape a cloned body mesh for a look. Returns new geometry (shared by every instance of the look).
 * Regions are decided per triangle (the body's triangles do not share vertices, so colours stay crisp); vertex
 * colours carry the region colours, `aCloth` the pattern id, `aBind` the bind-space position (patterns follow the
 * body). Normals are smoothed across coincident vertices: the faceted low-poly look softens into cloth and skin.
 */
export function dressGeometry(mesh: THREE.SkinnedMesh, info: BodyInfo, look: Look): THREE.BufferGeometry {
  const geo = mesh.geometry.clone()
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const n = pos.count
  const index = geo.getIndex()
  const tri = (k: number) => (index ? index.getX(k) : k)
  const triCount = index ? index.count / 3 : n / 3
  const P: THREE.Vector3[] = []
  for (let i = 0; i < n; i++) P.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix))
  const H = (v: THREE.Vector3) => v.dot(info.up)
  let kneeH = Infinity, eyeH = 0, ne = 0, floorH = Infinity
  for (let i = 0; i < n; i++) {
    floorH = Math.min(floorH, H(P[i]))
    if (THIGH.test(info.bone[i])) kneeH = Math.min(kneeH, H(P[i]))
    if (info.base[i] === 'eye' && info.bone[i] === 'Head') { eyeH += H(P[i]); ne++ }
  }
  eyeH = ne ? eyeH / ne : H(info.head)
  // the head: centre of the head's skin, and its horizontal radius (the skull a cap or short hair sits on)
  const hc = new THREE.Vector3(); let nh = 0
  for (let i = 0; i < n; i++) if (info.bone[i] === 'Head' && info.base[i] === 'skin') { hc.add(P[i]); nh++ }
  hc.divideScalar(Math.max(1, nh))
  const horiz = (v: THREE.Vector3) => { const d = v.clone().sub(hc); return d.addScaledVector(info.up, -d.dot(info.up)) }
  const rs: number[] = []
  for (let i = 0; i < n; i++) if (info.bone[i] === 'Head' && info.base[i] === 'skin' && Math.abs(H(P[i]) - eyeH) < info.skull * 0.5) rs.push(horiz(P[i]).length())
  rs.sort((a, b) => a - b)
  const skullR = rs.length ? rs[Math.floor(rs.length * 0.7)] : info.skull
  const neckH = H(info.neck), hipsB = H(info.hips), headH = H(info.head)
  const shawlTop = neckH + 0.2 * (headH - neckH), shawlBottom = look.shawl === 'long' ? hipsB - 0.1 * (neckH - hipsB) : hipsB + 0.45 * (neckH - hipsB)
  const covered = look.hair === 'short' || look.attach.includes('dhatu')
  const col = new Float32Array(n * 3), cloth = new Float32Array(n), bind = new Float32Array(n * 3), hem = new Float32Array(n)
  const colours = new Map<Region, THREE.Color>(Object.entries(look.colours).map(([k, v]) => [k as Region, new THREE.Color(v as string)]))
  const fallback = colours.get('top') ?? new THREE.Color('#888')
  if (look.cap) colours.set('scarf', new THREE.Color(look.cap.body))
  // where the sleeve starts: a little inside the shoulder joint, measured sideways from the spine
  const side = new THREE.Vector3().crossVectors(info.up, info.fwd).normalize()
  const armL = bindOf(mesh, 'LeftArm'), lateral = (v: THREE.Vector3) => Math.abs(v.clone().sub(info.hips).dot(side))
  const armStart = lateral(armL) * 0.9
  const regions: Region[] = [], heights: number[] = []
  const lowest = new Map<Region, number>()
  for (let t = 0; t < triCount; t++) {
    const a = tri(t * 3), b = tri(t * 3 + 1), c = tri(t * 3 + 2)
    const cen = P[a].clone().add(P[b]).add(P[c]).divideScalar(3)
    const h = H(cen)
    let r = regionFor(info.base[a], info.bone[a], look, h, kneeH, floorH)
    // the sleeve seam follows the shoulder, not the skinning boundary (no zig-zag)
    if ((r === 'top' || r === 'sleeve') && /Spine2|Shoulder|Arm$/.test(info.bone[a]) && !FORE.test(info.bone[a])) r = lateral(cen) > armStart ? 'sleeve' : 'top'
    if (look.shawl && (r === 'top' || r === 'sleeve') && h < shawlTop && h > shawlBottom && !FORE.test(info.bone[a])) r = 'shawl'
    const front = cen.clone().sub(hc).dot(info.fwd)
    // a man's short hair: the fringe and what hung by the face become skin (the cap covers the crown)
    if (r === 'hair' && look.hair === 'short' && (front > 0 || (h < eyeH + skullR * 0.3 && front > -skullR * 0.6))) r = 'skin'
    // a dhatu / skullcap / beanie is painted onto the (tucked) hair: no shell to clip through the head
    if (r === 'hair' && look.attach.includes('dhatu') && !(front > skullR * 0.3 && h > eyeH)) r = 'scarf'
    // a dhatu covers the ears too
    if (r === 'skin' && look.attach.includes('dhatu') && info.bone[a] === 'Head' && horiz(cen).length() > skullR * 0.9 && front < skullR * 0.2 && h > eyeH - skullR * 0.9) r = 'scarf'
    if (r === 'hair' && (look.attach.includes('skullcap') || look.attach.includes('beanie')) && h > eyeH + skullR * (look.attach.includes('beanie') ? 0.25 : 0.55)) r = 'scarf'
    regions.push(r); heights.push(h)
    if (!/Arm|Hand/.test(info.bone[a])) lowest.set(r, Math.min(lowest.get(r) ?? Infinity, h))
  }
  for (let t = 0; t < triCount; t++) {
    const a = tri(t * 3), b = tri(t * 3 + 1), c = tri(t * 3 + 2)
    const r = regions[t], h = heights[t]
    const k = r === 'shawl' ? 2 : r === 'top' && look.border ? 1.5 : PATTERN[r] ?? 0
    const cc = colours.get(r) ?? fallback
    for (const i of [a, b, c]) { col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; cloth[i] = k; hem[i] = /Arm|Hand/.test(info.bone[i]) ? 99 : H(P[i]) - (lowest.get(r) ?? 0) }
    // vertex moves for this triangle's region
    for (const i of [a, b, c]) {
      const p = P[i]
      if (info.base[i] === 'hair' && covered) {
        // pull the hair in to the skull (a close crop under a cap, or tucked under a dhatu); the front stays for a woman
        const front = p.clone().sub(hc).dot(info.fwd)
        if (look.hair === 'long' && front > skullR * 0.2) continue
        const d = horiz(p), len = d.length(), lim = skullR * (h > eyeH ? 1.1 : 0.95)
        if (len > lim) p.addScaledVector(d.normalize(), lim - len)
        // the bob's lower edge folds up to the nape
        const nape = eyeH - skullR * 0.35
        if (H(p) < nape) p.addScaledVector(info.up, (nape - H(p)) * 0.85)
      }
      // the body's pointed low-poly ears: brought in flat against the head
      if (info.bone[i] === 'Head' && info.base[i] === 'skin') {
        const d = horiz(p), len = d.length(), f = p.clone().sub(hc).dot(info.fwd)
        if (len > skullR * 1.0 && f < skullR * 0.3) p.addScaledVector(d.normalize(), (skullR * 1.0 - len) * 0.8)
      }
      if (look.build === 'man' && /Spine2|Spine1/.test(info.bone[i])) {
        const f = p.clone().sub(info.hips).dot(info.fwd)
        if (f > skullR * 0.2) p.addScaledVector(info.fwd, -(f - skullR * 0.2) * 0.75)
      }
    }
  }
  const inv = mesh.bindMatrix.clone().invert()
  for (let i = 0; i < n; i++) {
    bind[i * 3] = P[i].x; bind[i * 3 + 1] = P[i].y; bind[i * 3 + 2] = P[i].z
    const q = P[i].clone().applyMatrix4(inv)
    pos.setXYZ(i, q.x, q.y, q.z)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('aCloth', new THREE.BufferAttribute(cloth, 1))
  geo.setAttribute('aBind', new THREE.BufferAttribute(bind, 3))
  geo.setAttribute('aHem', new THREE.BufferAttribute(hem, 1))
  smoothNormals(geo)
  // metres per bind-space unit (patterns are drawn in metres)
  let lo = Infinity, hi = -Infinity
  for (const p of P) { const h = H(p); lo = Math.min(lo, h); hi = Math.max(hi, h) }
  geo.userData.metre = look.height / Math.max(1e-6, hi - lo)
  return geo
}

function bindOf(mesh: THREE.SkinnedMesh, name: string) {
  const i = mesh.skeleton.bones.findIndex((b) => b.name.replace(/^mixamorig:?/, '') === name)
  return i < 0 ? new THREE.Vector3() : new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert())
}

/** Face normals averaged over vertices at the same place (the body's triangles do not share vertices). */
function smoothNormals(geo: THREE.BufferGeometry) {
  geo.computeVertexNormals()
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal') as THREE.BufferAttribute
  const acc = new Map<string, THREE.Vector3>(), key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) { const k = key(i); const a = acc.get(k) ?? new THREE.Vector3(); a.add(v.fromBufferAttribute(nor, i)); acc.set(k, a) }
  for (let i = 0; i < pos.count; i++) { const a = acc.get(key(i))!; v.copy(a).normalize(); nor.setXYZ(i, v.x, v.y, v.z) }
  nor.needsUpdate = true
}
