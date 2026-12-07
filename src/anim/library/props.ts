// Simple stand-in props for the gallery's hand sockets (real props come from the shared asset library later; the
// socket offsets stay). Sizes in metres; origin at the grip point. Shared geometries and materials, built once.
import * as THREE from 'three'

const M = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o })
const mats = {
  clay: M('#a4583a'), glass: M('#e9dcc4', { roughness: 0.2, transparent: true, opacity: 0.8 }), brass: M('#b08540', { metalness: 0.8, roughness: 0.35 }),
  paper: M('#efe6d2', { roughness: 0.9, side: THREE.DoubleSide }), wood: M('#6a4a30'), dark: M('#222222'), red: M('#8a2a22'),
  ribbon: M('#c23a3a', { side: THREE.DoubleSide }), flower: M('#f6f1e4'), orange: M('#e0862a'), stone: M('#8a857c', { roughness: 1 }),
  steel: M('#9aa0a6', { metalness: 0.8, roughness: 0.3 }), wax: M('#7a1d1d', { roughness: 0.4 }), gold: M('#c9a24a', { metalness: 0.6, roughness: 0.4 }),
}
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0]) => {
  const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = true; return o
}
const group = (...c: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...c); return g }

const MAKERS: Record<string, () => THREE.Object3D> = {
  cup: () => group(mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.08, 14, 1, true), mats.clay, [0, 0.03, 0]), mesh(new THREE.CircleGeometry(0.028, 14), mats.clay, [0, -0.01, 0], [-Math.PI / 2, 0, 0])), // kulhad
  glass: () => mesh(new THREE.CylinderGeometry(0.032, 0.027, 0.09, 14, 1, true), mats.glass, [0, 0.03, 0]), // cutting-chai glass
  kettle: () => group(mesh(new THREE.SphereGeometry(0.09, 14, 10).scale(1, 0.8, 1), mats.steel, [0, -0.12, 0.05]), mesh(new THREE.CylinderGeometry(0.01, 0.015, 0.12, 6), mats.steel, [0, -0.08, 0.17], [1.0, 0, 0]), mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 14, Math.PI), mats.dark, [0, -0.04, 0.05], [0, Math.PI / 2, 0])),
  card: () => mesh(new THREE.PlaneGeometry(0.06, 0.09), mats.paper, [0, 0, 0.03]),
  deck: () => mesh(new THREE.BoxGeometry(0.065, 0.02, 0.095), mats.paper, [0, 0, 0.03]),
  pen: () => mesh(new THREE.CylinderGeometry(0.004, 0.003, 0.14, 6), mats.dark, [0, -0.02, 0.02], [0.4, 0, 0]),
  letter: () => mesh(new THREE.PlaneGeometry(0.15, 0.2), mats.paper, [0, -0.05, 0.03]),
  envelope: () => mesh(new THREE.BoxGeometry(0.16, 0.09, 0.004), mats.paper, [0, -0.02, 0.03]),
  sealStamp: () => group(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 8), mats.wood, [0, 0, 0]), mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12), mats.brass, [0, -0.04, 0])),
  waxStick: () => mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.09, 8), mats.wax, [0, -0.02, 0.02]),
  flute: () => mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.5, 8), mats.wood, [0.18, 0, 0.02], [0, 0, Math.PI / 2]), // bansuri, held across
  mic: () => group(mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 10), mats.dark, [0, 0, 0]), mesh(new THREE.SphereGeometry(0.025, 12, 8), mats.steel, [0, 0.09, 0])),
  dholStick: () => mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.32, 6), mats.wood, [0, -0.12, 0.04], [0.5, 0, 0]),
  mallet: () => group(mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.18, 5), mats.wood, [0, -0.06, 0.03], [0.6, 0, 0]), mesh(new THREE.SphereGeometry(0.008, 6, 5), mats.wood, [0, -0.14, 0.08])), // santoor qalam
  ribbon: () => mesh(new THREE.PlaneGeometry(0.03, 0.4, 1, 6), mats.ribbon, [0, -0.2, 0.02]),
  flower: () => group(mesh(new THREE.SphereGeometry(0.02, 8, 6), mats.flower, [0, 0.01, 0.02]), mesh(new THREE.SphereGeometry(0.008, 6, 4), mats.orange, [0, 0.02, 0.03])), // harsingar: white with an orange heart
  flowers: () => group(...[0, 1, 2, 3, 4].map((i) => mesh(new THREE.SphereGeometry(0.018, 7, 5), i % 2 ? mats.orange : mats.flower, [Math.cos(i) * 0.03, 0.01, 0.02 + Math.sin(i) * 0.03]))),
  garland: () => mesh(new THREE.TorusGeometry(0.18, 0.018, 6, 24), mats.orange, [0, -0.18, 0.05]),
  token: () => mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.004, 12), mats.gold, [0, 0, 0.02], [Math.PI / 2, 0, 0]),
  dice: () => mesh(new THREE.BoxGeometry(0.018, 0.018, 0.018), mats.flower, [0, 0, 0.02]),
  piece: () => mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.03, 10), mats.wood, [0, 0, 0.02]),
  pestle: () => mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.18, 8), mats.stone, [0, -0.05, 0.02]),
  spoon: () => mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.16, 5), mats.steel, [0, -0.06, 0.03], [0.3, 0, 0]),
  book: () => mesh(new THREE.BoxGeometry(0.15, 0.02, 0.22), mats.red, [0, 0, 0.06]),
  diya: () => mesh(new THREE.SphereGeometry(0.035, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.clay, [0, 0.02, 0.03]),
  tray: () => mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.01, 20), mats.brass, [0, 0, 0.12]),
}

export const PROP_NAMES = Object.keys(MAKERS)
export function makeProp(name: string): THREE.Object3D {
  const o = (MAKERS[name] ?? MAKERS.card)()
  o.name = `prop_${name}`
  return o
}
