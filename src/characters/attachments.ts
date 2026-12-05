// Small attachments that dress a body: caps, headscarves, a muffler, a hair bun, and the fairy's wings and glow.
// All procedural (own work), a few hundred triangles each, shared geometry; materials cached per colour. Attached to
// the skeleton's sockets (character frame: x = own left, y = up, z = forward; metres). No lights: the fairy's light
// is emissive / additive only.
import * as THREE from 'three'
import type { AttachmentId, Look } from './looks'

const matCache = new Map<string, THREE.Material>()
const wool = (color: string, map?: THREE.Texture) => {
  const k = `${color}|${map?.uuid ?? ''}`
  let m = matCache.get(k)
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, map: map ?? null }); matCache.set(k, m) }
  return m
}

/** The Kullu topi's woven front band: rows of small diamonds and stripes (canvas texture, made once per colour). */
const bandCache = new Map<string, THREE.Texture>()
function kulluBand(base: string): THREE.Texture {
  let t = bandCache.get(base)
  if (t) return t
  const c = document.createElement('canvas'); c.width = 256; c.height = 32
  const g = c.getContext('2d')!
  g.fillStyle = base; g.fillRect(0, 0, 256, 32)
  const cols = ['#e8c547', '#c8323a', '#f2ece0', '#2e5a9a', '#e07a2a']
  g.fillStyle = '#e8c547'; g.fillRect(0, 3, 256, 2); g.fillRect(0, 27, 256, 2)
  for (let i = 0; i < 16; i++) {
    const x = i * 16 + 8, y = 16
    g.fillStyle = cols[i % cols.length]
    g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 6, y); g.lineTo(x, y + 8); g.lineTo(x - 6, y); g.closePath(); g.fill()
    g.fillStyle = '#f2ece0'; g.fillRect(x - 1, y - 1, 2, 2)
  }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  bandCache.set(base, t)
  return t
}

/** Soft radial glow / mote sprite (white, alpha falloff). */
let glowTex: THREE.Texture | null = null
function glowTexture() {
  if (glowTex) return glowTex
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64)
  glowTex = new THREE.CanvasTexture(c)
  return glowTex
}

/** A translucent wing: a teardrop membrane with fine veins, brighter at the edge (canvas, made once). */
let wingTex: THREE.Texture | null = null
function wingTexture() {
  if (wingTex) return wingTex
  const c = document.createElement('canvas'); c.width = 128; c.height = 256
  const g = c.getContext('2d')!
  const path = new Path2D(); path.moveTo(64, 250); path.bezierCurveTo(4, 180, 0, 40, 64, 6); path.bezierCurveTo(128, 40, 124, 180, 64, 250)
  const grd = g.createLinearGradient(0, 250, 0, 0)
  grd.addColorStop(0, 'rgba(230,240,255,0.55)'); grd.addColorStop(0.6, 'rgba(210,225,255,0.22)'); grd.addColorStop(1, 'rgba(255,240,215,0.35)')
  g.fillStyle = grd; g.fill(path)
  g.save(); g.clip(path)
  g.strokeStyle = 'rgba(255,250,235,0.55)'; g.lineWidth = 1.2
  for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(64, 250); g.quadraticCurveTo(64 + i * 14, 140, 64 + i * 20, 0); g.stroke() }
  g.restore()
  g.strokeStyle = 'rgba(255,252,240,0.8)'; g.lineWidth = 2.5; g.stroke(path)
  wingTex = new THREE.CanvasTexture(c); wingTex.colorSpace = THREE.SRGBColorSpace
  return wingTex
}

export interface Attached { object: THREE.Object3D; socket: 'head' | 'back' | 'hips'; animate?: (dt: number, t: number) => void }

const G = {
  topiBody: new THREE.CylinderGeometry(0.1, 0.094, 0.075, 20, 1, true),
  topiTop: new THREE.CircleGeometry(0.1, 20),
  // the woven band runs round the front half of the cap
  topiBand: new THREE.CylinderGeometry(0.0965, 0.0965, 0.042, 20, 1, true, -Math.PI * 0.55, Math.PI * 1.1),
  // headscarf: a shell over the crown and back of the head, open at the face
  dhatu: new THREE.SphereGeometry(0.118, 18, 10, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, 0, Math.PI * 0.62),
  knot: new THREE.SphereGeometry(0.032, 8, 6),
  tail: new THREE.PlaneGeometry(0.07, 0.16, 1, 3),
  skullcap: new THREE.SphereGeometry(0.104, 18, 6, 0, Math.PI * 2, 0, Math.PI * 0.42),
  beanie: new THREE.SphereGeometry(0.112, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  beanieRim: new THREE.TorusGeometry(0.104, 0.016, 6, 22),
  muffler: new THREE.TorusGeometry(0.085, 0.032, 8, 20),
  mufflerEnd: new THREE.BoxGeometry(0.075, 0.24, 0.02),
  bun: new THREE.SphereGeometry(0.05, 10, 8),
  wing: new THREE.PlaneGeometry(0.34, 0.68),
  wingLow: new THREE.PlaneGeometry(0.24, 0.44),
}
for (const g of [G.wing, G.wingLow]) g.translate(0, g === G.wing ? 0.3 : 0.2, 0) // pivot at the wing root

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0]) => {
  const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = true; return o
}

/** Builds one attachment for a look. Offsets were tuned on the CC0 body in the character gallery. */
export function makeAttachment(id: AttachmentId, look: Look): Attached {
  const cap = look.cap?.body ?? '#8a8070'
  switch (id) {
    case 'kullu_topi': {
      const g = new THREE.Group()
      const body = wool(cap)
      g.add(mesh(G.topiBody, body), mesh(G.topiTop, body, [0, 0.0375, 0], [-Math.PI / 2, 0, 0]))
      g.add(mesh(G.topiBand, wool('#ffffff', kulluBand(look.cap?.band ?? '#2f6b3a')), [0, -0.012, 0]))
      g.position.set(0, 0.085, -0.008); g.rotation.x = -0.12
      return { object: g, socket: 'head' }
    }
    case 'dhatu': {
      const g = new THREE.Group()
      const m = wool(cap); (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide
      g.add(mesh(G.knot, m, [0, -0.1, -0.11]))
      g.add(mesh(G.tail, m, [0.02, -0.17, -0.12], [0.15, 0, 0.12]), mesh(G.tail, m, [-0.025, -0.18, -0.115], [0.12, 0, -0.18]))
      return { object: g, socket: 'head' }
    }
    // the skullcap is painted onto the hair (body.ts); the beanie adds a folded rim and a small bobble
    case 'skullcap': return { object: new THREE.Group(), socket: 'head' }
    case 'beanie': {
      const g = new THREE.Group(); const m = wool(cap)
      g.add(mesh(G.beanieRim, m, [0, 0.0, -0.005], [Math.PI / 2 + 0.1, 0, 0]), mesh(G.knot, m, [0, 0.1, -0.02]))
      return { object: g, socket: 'head' }
    }
    case 'muffler': {
      const g = new THREE.Group(); const m = wool(look.accent[0])
      g.add(mesh(G.muffler, m, [0, 0, 0], [Math.PI / 2 - 0.15, 0, 0]), mesh(G.mufflerEnd, m, [0.035, -0.12, 0.085], [-0.1, 0, 0.05]))
      g.position.set(0, 0.2, 0.0)
      return { object: g, socket: 'back' }
    }
    case 'bun': return { object: mesh(G.bun, wool(cap), [0, -0.01, -0.1]), socket: 'head' }
    case 'wings': {
      const m = new THREE.MeshBasicMaterial({ map: wingTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, color: look.glow ?? '#ffffff', blending: THREE.NormalBlending, toneMapped: false })
      const g = new THREE.Group()
      const wings: THREE.Mesh[] = []
      for (const side of [1, -1]) {
        const up = new THREE.Mesh(G.wing, m); up.position.set(0.03 * side, 0.02, -0.02); up.rotation.set(0, 0, -0.9 * side)
        const lo = new THREE.Mesh(G.wingLow, m); lo.position.set(0.025 * side, -0.04, -0.02); lo.rotation.set(0, 0, -2.2 * side)
        up.userData = { side, base: up.rotation.z, open: 0.55 }; lo.userData = { side, base: lo.rotation.z, open: 0.45 }
        wings.push(up, lo); g.add(up, lo)
      }
      g.position.set(0, 0.04, -0.1)
      return {
        object: g, socket: 'back',
        // slow, soft flutter: the wings fold back a little and spread, never insect-fast
        animate: (_dt, t) => {
          for (const w of wings) {
            const u = w.userData as { side: number; open: number }
            w.rotation.y = u.side * (u.open + 0.35 * Math.sin(t * 3.1 + (u.open > 0.5 ? 0 : 0.6)))
          }
        },
      }
    }
    case 'aura': {
      // a faint halo and a few slow motes circling: additive sprites, no lights
      const g = new THREE.Group()
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: look.glow ?? '#ffffff', transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
      halo.scale.set(1.3, 1.9, 1); halo.position.set(0, -0.35, 0)
      g.add(halo)
      const N = 18, pos = new Float32Array(N * 3), seeds = Array.from({ length: N }, (_, i) => [Math.sin(i * 12.9898) * 0.5 + 0.5, Math.sin(i * 78.233) * 0.5 + 0.5])
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      const motes = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTexture(), color: '#fff4d8', size: 0.05, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
      motes.frustumCulled = false
      g.add(motes)
      return {
        object: g, socket: 'hips',
        animate: (_dt, t) => {
          for (let i = 0; i < N; i++) {
            const [a, b] = seeds[i]
            const ang = a * 6.283 + t * (0.25 + b * 0.3), r = 0.28 + 0.22 * b
            pos[i * 3] = Math.cos(ang) * r; pos[i * 3 + 2] = Math.sin(ang) * r
            pos[i * 3 + 1] = -0.7 + ((a * 1.7 + t * (0.08 + 0.1 * b)) % 1) * 1.6
          }
          geo.attributes.position.needsUpdate = true
          halo.material.opacity = 0.26 + 0.06 * Math.sin(t * 0.9)
        },
      }
    }
  }
}
