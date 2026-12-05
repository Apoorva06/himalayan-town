// A dressed, animated person: the CC0 body cloned per LOOK (repainted geometry + one cloth material), then per
// instance (own skeleton and mixer, shared geometry, material and compiled clips), with attachments on its sockets.
import * as THREE from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { Character } from '../anim/library/character'
import { HAND_KEYED } from '../anim/library/clips'
import { findBone } from '../anim/library/skeleton'
import { makeAttachment, type Attached } from './attachments'
import { analyseBody, applyBuild, dressGeometry, type BodyInfo } from './body'
import { CHARACTER_CLIPS } from './clips'
import type { Look } from './looks'

export const BODY_URL = `${import.meta.env.BASE_URL}assets/characters/cc0-body-a.glb`
const CLIPS = [...HAND_KEYED, ...CHARACTER_CLIPS]

/**
 * The cloth material: vertex colours per region, plus a woollen weave and woven bands drawn in the shader from the
 * bind-pose position (so the pattern follows the body). One shader program for every look (same cache key).
 */
export function clothMaterial(look: Look, metre: number, up: THREE.Vector3): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: false })
  if (look.glow) { m.emissive = new THREE.Color(look.glow); m.emissiveIntensity = 0.14 }
  const uniforms = { uUp: { value: up.clone() }, uMetre: { value: metre }, uA1: { value: new THREE.Color(look.accent[0]) }, uA2: { value: new THREE.Color(look.accent[1]) } }
  m.userData.uniforms = uniforms
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCloth;\nattribute vec3 aBind;\nattribute float aHem;\nvarying float vCloth;\nvarying float vHem;\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = aCloth;\nvHem = aHem;\nvBind = aBind;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uMetre;\nuniform vec3 uUp;\nuniform vec3 uA1;\nuniform vec3 uA2;\nvarying float vCloth;\nvarying float vHem;\nvarying vec3 vBind;\nfloat hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vCloth > 0.25) {
          vec3 q = vBind * uMetre;
          // woollen twill: fine diagonal ribs and a slow uneven tone (hand-spun wool is never flat)
          float rib = sin((q.x + q.y + q.z) * 520.0) * 0.5 + 0.5;
          float slub = hh(floor(q.xy * 60.0)) * 0.5 + hh(floor(q.zy * 23.0)) * 0.5;
          diffuseColor.rgb *= 0.9 + 0.07 * rib + 0.08 * (slub - 0.5);
          if (vCloth > 1.25) {
            // pattu / tilla: a woven border just above the hem only (the field stays plain): a stripe, a row of small
            // diamonds in two colours, a stripe
            float h = vHem * uMetre;
            vec3 side = q - uUp * dot(q, uUp);
            float around = side.x + side.y + side.z;
            float d = abs(fract(around / 0.028) - 0.5) * 2.0 + abs((h - 0.055) / 0.03);
            float diamonds = step(0.03, h) * step(h, 0.08) * step(d, 0.9);
            float stripes = step(0.012, h) * step(h, 0.022) + step(0.088, h) * step(h, 0.096);
            float k = vCloth > 1.75 ? 0.9 : 0.75;
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(uA1, uA2, step(0.5, fract(around / 0.056))), diamonds * k);
            diffuseColor.rgb = mix(diffuseColor.rgb, uA1, stripes * k);
          }
        }`)
  }
  m.customProgramCacheKey = () => 'town-cloth-v3'
  return m
}

interface Proto { scene: THREE.Object3D; first: Character | null; info: BodyInfo }
const protos = new Map<string, Proto>()
const infos = new WeakMap<THREE.BufferGeometry, BodyInfo>()

function prototypeFor(body: THREE.Object3D, look: Look): Proto {
  let p = protos.get(look.id)
  if (p) return p
  const scene = clone(body)
  applyBuild(scene, look.build)
  scene.updateMatrixWorld(true)
  let info: BodyInfo | null = null
  scene.traverse((o) => {
    const sm = o as THREE.SkinnedMesh
    if (!sm.isSkinnedMesh) return
    const src = sm.geometry
    info = infos.get(src) ?? analyseBody(sm)
    infos.set(src, info)
    sm.geometry = dressGeometry(sm, info, look)
    sm.material = clothMaterial(look, 1, info!.up)
  })
  p = { scene, first: null, info: info! }
  protos.set(look.id, p)
  return p
}

export interface Person {
  character: Character
  look: Look
  attached: Attached[]
  /** per-frame extras after the mixer (stoop, attachment motion) */
  after: (dt: number, t: number) => void
}

const stoopQ = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0)

/** One dressed person (own skeleton + mixer). `body` is the loaded body GLB scene. */
export function makePerson(body: THREE.Object3D, look: Look, name: string): Person {
  const proto = prototypeFor(body, look)
  const model = clone(proto.scene)
  const character = new Character(model, { name, library: libraryClips, handKeyed: CLIPS, height: look.height, share: proto.first ?? undefined })
  if (!proto.first) proto.first = character
  // the shader measures patterns in metres: bind units -> metres is the character's unit scale
  model.traverse((o) => { const sm = o as THREE.SkinnedMesh; if (sm.isSkinnedMesh) (sm.material as THREE.MeshStandardMaterial).userData.uniforms.uMetre.value = sm.geometry.userData.metre ?? character.unit })
  const attached = look.attach.map((id) => makeAttachment(id, look))
  for (const a of attached) character.socket(a.socket)?.add(a.object)
  const spine = look.stoop ? [findBone(model, 'Spine1'), findBone(model, 'Spine2'), findBone(model, 'Neck')] : []
  const animated = attached.filter((a) => a.animate)
  const stoopState = spine.map(() => ({ base: new THREE.Quaternion(), applied: new THREE.Quaternion(NaN, 0, 0, 0) }))
  return {
    character, look, attached,
    after: (dt, t) => {
      if (look.stoop) {
        // a constant gentle stoop over the upper spine. A bone the clips do not key keeps its last value, so the
        // stoop is applied to the base the mixer left (or to the previous base when the mixer did not write it)
        stoopQ.setFromAxisAngle(X, ((look.stoop / 3) * Math.PI) / 180)
        spine.forEach((b, i) => {
          if (!b) return
          const s = stoopState[i]
          if (!b.quaternion.equals(s.applied)) s.base.copy(b.quaternion)
          b.quaternion.copy(s.base).multiply(stoopQ)
          s.applied.copy(b.quaternion)
        })
      }
      for (const a of animated) a.animate!(dt, t)
    },
  }
}

/** The library's CC0 clips (set once by the loader; clips are shared by every person). */
let libraryClips: THREE.AnimationClip[] = []
export function setLibraryClips(c: THREE.AnimationClip[]) { if (!libraryClips.length) libraryClips = c }

/** Hips height above the feet in the sitting idle (for placing seated people on seat anchors). Measured once per look. */
const seatHips = new Map<string, number>()
export function seatedHipsHeight(p: Person): number {
  let h = seatHips.get(p.look.id)
  if (h !== undefined) return h
  const ch = p.character, a = ch.mixer.clipAction(ch.clip('sit.idle')!)
  const m = ch.model, saved = m.position.clone()
  m.position.set(0, 0, 0)
  a.reset().play(); ch.mixer.update(0); m.updateMatrixWorld(true)
  const v = new THREE.Vector3(); findBone(m, 'Hips')?.getWorldPosition(v)
  a.stop(); m.position.copy(saved)
  h = v.y
  seatHips.set(p.look.id, h)
  return h
}
