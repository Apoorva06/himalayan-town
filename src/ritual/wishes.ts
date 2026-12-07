/**
 * Instanced wish visuals: cloth ribbons, light flowers and their soft glow. Each layer is ONE draw call
 * however many wishes there are, and no wish owns a light: the flowers are self-lit (emissive-style
 * shader) and the glow is an additive camera-facing sprite. The bloom and ceremony maths mirror logic.ts.
 */
import * as THREE from 'three';
import { BLOOM_SECONDS, BUD_SWELL, DRIFT_SECONDS, PETAL_STAGGER, type Vec3, type WishSlot } from './logic';

export const MAX_WISHES = 600;

/** Shared uniforms: one update per frame drives every wish. */
export const wishUniforms = {
  uTime: { value: 0 },
  uCeremony: { value: -1 }, // start time of the closing ceremony, -1 = not running
  uTreeH: { value: 14 },
  uBloom: { value: BLOOM_SECONDS },
  uGlow: { value: 1 }, // per-lighting strength (dusk is brighter, so glow is softer)
  uDrift: { value: DRIFT_SECONDS },
  uCrowd: { value: 1 }, // 1 = few wishes; lower softens and shrinks each halo when hundreds share one small tree
};

const GLSL_COMMON = /* glsl */ `
  uniform float uTime, uCeremony, uTreeH, uBloom, uGlow, uDrift, uCrowd;
  attribute float aBirth;
  attribute float aSeed;
  attribute vec3 aFrom; // ribbon position minus final flower position (world space)
  // Mirrors drift() in logic.ts: the flower rises from the ribbon to its place on the crown, with a soft sway
  vec3 driftOffset(float age) {
    float x = clamp(age / uDrift, 0.0, 1.0);
    float k = x * x * (3.0 - 2.0 * x);
    float sway = sin(x * 3.14159);
    return aFrom * (1.0 - k) + vec3(sin(x * 7.0 + aSeed * 6.0) * 0.25, 0.4, cos(x * 6.0 + aSeed * 5.0) * 0.25) * sway;
  }
  // Opening progress 0..1, after the bud has drifted up (uDrift) — mirrors bloom() in logic.ts
  float bloomQ(float t) { return clamp((t - uDrift) / uBloom, 0.0, 1.0); }
  // Mirrors bloom() in logic.ts: x = scale, y = open, z = glow, w = sparkle
  vec4 bloomState(float t) {
    if (t <= 0.0) return vec4(0.0);
    float q = bloomQ(t);
    float swell = smoothstep(0.0, 1.0, t / ${BUD_SWELL.toFixed(2)});
    float sq = smoothstep(0.0, 1.0, q);
    return vec4(swell * (1.0 + 0.25 * sq), 1.0 - pow(1.0 - q, 3.0), 0.5 * swell + 0.5 * sq, exp(-pow((q - 0.85) / 0.12, 2.0)));
  }
  // Mirrors ceremonyGlow() in logic.ts (rise = 4 s)
  float ceremony(float y) {
    if (uCeremony < 0.0) return 0.0;
    float t = uTime - uCeremony;
    if (t <= 0.0) return 0.0;
    float front = (t / 4.0) * (uTreeH + 2.0) - 1.0;
    float reached = smoothstep(0.0, 1.0, (front - y) / 1.5);
    float together = smoothstep(0.0, 1.0, (t - 4.0) / 2.0);
    return max(reached * (0.75 + 0.25 * sin(t * 2.2 - y * 0.6)), together);
  }
`;

// ---------------------------------------------------------------- flower geometry

/**
 * A five-petal cherry-style blossom in local space, facing +Z. Each petal is a flat notched shape;
 * the shader hinges it from upright (closed bud) to open, so the same mesh is bud and bloom.
 */
function flowerGeometry(): THREE.BufferGeometry {
  const petal = new THREE.Shape();
  // Petal along +Y: narrow claw, rounded sides, the cherry's notch at the tip.
  petal.moveTo(0, 0);
  petal.bezierCurveTo(0.28, 0.18, 0.46, 0.62, 0.3, 0.92);
  petal.quadraticCurveTo(0.17, 1.02, 0, 0.88);
  petal.quadraticCurveTo(-0.17, 1.02, -0.3, 0.92);
  petal.bezierCurveTo(-0.46, 0.62, -0.28, 0.18, 0, 0);
  const one = new THREE.ShapeGeometry(petal, 5);
  const pos: number[] = [], angle: number[] = [], petalIdx: number[] = [], idx: number[] = [];
  const base = one.getAttribute('position');
  const ind = one.getIndex()!;
  for (let k = 0; k < 5; k++) {
    const offset = pos.length / 3;
    for (let i = 0; i < base.count; i++) { pos.push(base.getX(i), base.getY(i), 0); angle.push((k / 5) * Math.PI * 2 + 0.1 * Math.sin(k * 7)); petalIdx.push(k); }
    for (let i = 0; i < ind.count; i++) idx.push(ind.getX(i) + offset);
  }
  // Centre: a small amber disc (petal angle -1 = not hinged)
  const c = pos.length / 3;
  pos.push(0, 0, 0.02); angle.push(-1); petalIdx.push(-1);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; pos.push(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.02); angle.push(-1); petalIdx.push(-1); }
  for (let i = 0; i < 10; i++) idx.push(c, c + 1 + i, c + 1 + ((i + 1) % 10));
  one.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAngle', new THREE.Float32BufferAttribute(angle, 1));
  g.setAttribute('aPetal', new THREE.Float32BufferAttribute(petalIdx, 1));
  g.setIndex(idx);
  return g;
}

const FLOWER_VERT = /* glsl */ `
  ${GLSL_COMMON}
  attribute float aAngle;
  attribute float aPetal;
  varying float vAlong, vAcross, vGlow, vCentre, vOpen;
  void main() {
    vec4 b = bloomState(uTime - aBirth);
    // petals unfurl one by one (mirrors petalOpen() in logic.ts)
    float q = bloomQ(uTime - aBirth);
    float po = aPetal < 0.0 ? b.y : 1.0 - pow(1.0 - clamp((q - aPetal * ${PETAL_STAGGER.toFixed(2)}) / ${(1 - 4 * PETAL_STAGGER).toFixed(2)}, 0.0, 1.0), 3.0);
    float wy = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y;
    float cer = ceremony(wy);
    vec3 p;
    if (aAngle < 0.0) {
      p = position * mix(0.6, 1.0, b.y);
      vCentre = 1.0;
    } else {
      // closed: petals stand up along the flower axis (+Z), overlapping into a bud; open: they fall outward
      float tilt = mix(1.45, 0.28, po) + 0.06 * sin(aSeed * 31.0 + aAngle * 3.0);
      vec3 radial = vec3(cos(aAngle), sin(aAngle), 0.0);
      vec3 side = vec3(-sin(aAngle), cos(aAngle), 0.0);
      float w = position.x * mix(0.62, 1.0, po);
      float l = position.y;
      p = l * (cos(tilt) * radial + sin(tilt) * vec3(0.0, 0.0, 1.0)) + w * side;
      p.z += w * w * 0.5 * po; // a soft cup across each petal
      vCentre = 0.0;
    }
    vAlong = position.y; vAcross = position.x; vOpen = po;
    vGlow = (b.z * uGlow + cer * 0.9) * mix(0.6, 1.0, uCrowd);
    float s = b.x * (1.0 + 0.12 * cer);
    vec4 world = modelMatrix * instanceMatrix * vec4(p * s, 1.0);
    world.xyz += driftOffset(uTime - aBirth);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FLOWER_FRAG = /* glsl */ `
  varying float vAlong, vAcross, vGlow, vCentre, vOpen;
  void main() {
    vec3 amber = vec3(1.0, 0.62, 0.28);
    vec3 pink = vec3(1.0, 0.72, 0.78);
    vec3 bud = vec3(0.95, 0.42, 0.26);
    vec3 petal = mix(amber, pink, smoothstep(0.15, 0.85, vAlong));
    petal = mix(petal, vec3(1.0, 0.93, 0.88), smoothstep(0.2, 0.4, abs(vAcross)) * 0.35); // paler edges
    vec3 col = mix(bud, petal, vOpen);
    col = mix(col, vec3(1.0, 0.8, 0.4), vCentre);
    float lum = 0.4 + 0.6 * vGlow; // stays below 1 so the pink-amber colour never clips to white
    gl_FragColor = vec4(col * lum, 1.0);
  }
`;

// ---------------------------------------------------------------- glow + sparkle sprite

const HALO_VERT = /* glsl */ `
  ${GLSL_COMMON}
  varying vec2 vUv;
  varying float vGlow, vSparkle;
  void main() {
    float age = uTime - aBirth;
    vec4 b = bloomState(age);
    vec4 centre = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float cer = ceremony(centre.y);
    float twinkle = 0.18 * pow(0.5 + 0.5 * sin(uTime * 2.3 + aSeed * 40.0), 12.0) * step(uDrift + uBloom, age);
    vGlow = (b.z * uGlow + cer) * uCrowd;
    vSparkle = (b.w + twinkle + cer * 0.25) * mix(0.5, 1.0, uCrowd);
    vUv = position.xy;
    vec4 mv = viewMatrix * (modelMatrix * centre + vec4(driftOffset(age), 0.0));
    // a soft halo a little larger than the blossom up close; it grows with distance so the light still reads from the
    // square (about the same size on screen beyond 5 m), never filling the frame near the tree
    float near = clamp(-mv.z / 5.0, 1.0, 4.0);
    float size = (0.12 * b.x + 0.14 * smoothstep(0.0, 1.0, bloomQ(age)) + 0.08 * cer + 0.1 * b.w) * mix(0.5, 1.0, uCrowd) * near; // the light swells as it opens
    mv.xy += position.xy * size;
    gl_Position = projectionMatrix * mv;
  }
`;

const HALO_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying float vGlow, vSparkle;
  void main() {
    vec2 q = vUv * 2.0;
    float r2 = dot(q, q);
    float halo = min(exp(-r2 * 7.0) * 0.55 * vGlow, 0.6); // capped: many halos add up without merging into one blob
    float star = (exp(-abs(q.x) * 45.0) * exp(-abs(q.y) * 5.0) + exp(-abs(q.y) * 45.0) * exp(-abs(q.x) * 5.0)) * vSparkle;
    vec3 col = vec3(1.0, 0.62, 0.42) * halo + vec3(1.0, 0.86, 0.78) * star * 0.6;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------- rising sparkles (one Points draw for all wishes)

const SPARKS = 6;
const SPARK_VERT = /* glsl */ `
  ${GLSL_COMMON}
  attribute float aK;
  varying float vA;
  void main() {
    float age = uTime - aBirth;
    float q = bloomQ(age);
    float life = (q - 0.5 - aK * 0.06) / 0.5;
    if (life <= 0.0 || life >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; return; }
    vec3 rise = vec3(sin(aK * 2.1 + aSeed * 9.0) * 0.14 * life, 0.08 + life * 0.7, cos(aK * 1.7 + aSeed * 7.0) * 0.14 * life);
    vec4 mv = viewMatrix * (modelMatrix * vec4(position + driftOffset(age) + rise, 1.0));
    vA = sin(life * 3.14159);
    gl_PointSize = min(22.0, 26.0 * vA / max(0.3, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;
const SPARK_FRAG = /* glsl */ `
  varying float vA;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float d = exp(-dot(c, c) * 4.0);
    gl_FragColor = vec4(vec3(1.0, 0.86, 0.65) * d * vA, 1.0);
  }
`;

/** The flower's final world position for slot `i` (beside its slot, out from the needles) — shared by the layer and the camera. */
export function flowerPosition(slot: WishSlot, i: number): Vec3 {
  const yaw = Math.atan2(slot.normal[0], slot.normal[2]), side = i % 2 ? 0.09 : -0.09;
  return [
    slot.position[0] + slot.normal[0] * 0.05 + Math.cos(yaw) * side,
    slot.position[1] + slot.normal[1] * 0.05 + 0.03,
    slot.position[2] + slot.normal[2] * 0.05 - Math.sin(yaw) * side,
  ];
}
/** The per-wish seed used by the drift sway (mirrors the aSeed attribute). */
export const wishSeed = (i: number) => (i * 0.618034) % 1;

// ---------------------------------------------------------------- ribbon geometry

/**
 * A real knot and two hanging tails of thin, light cloth (local: hangs along -Y from the bough, faces +Z; refined 7 Dec
 * 2026): the cloth wraps once round the bough, a small two-loop knot sits on the front, and two narrow tails of unequal
 * length fall from it with soft folds, a slight twist and a frayed taper. The sway is in the material's shader.
 */
function ribbonGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // the wrap round the bough (a flattened ring) and the knot: two small loops and a pinched middle
  parts.push(new THREE.TorusGeometry(0.026, 0.008, 5, 14).rotateY(Math.PI / 2).scale(1, 1, 0.8));
  parts.push(new THREE.TorusGeometry(0.017, 0.006, 5, 12).scale(1, 0.75, 0.5).rotateZ(0.55).translate(0.016, -0.008, 0.028));
  parts.push(new THREE.TorusGeometry(0.016, 0.006, 5, 12).scale(1, 0.75, 0.5).rotateZ(-0.6).translate(-0.015, -0.009, 0.028));
  parts.push(new THREE.SphereGeometry(0.011, 8, 6).scale(1, 1.2, 0.8).translate(0, -0.01, 0.03));
  const tail = (len: number, x: number, twist: number, phase: number) => {
    const g = new THREE.PlaneGeometry(0.022, len, 2, 14);
    g.translate(0, -len / 2, 0);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), across = p.getX(i), k = -y / len; // 0 at the knot, 1 at the end
      const w = 1 - 0.35 * k * k; // a frayed, slightly narrowing end
      const fold = Math.sin(k * 8 + phase) * 0.016 * (0.3 + k) + Math.sin(across * 140 + k * 6) * 0.003; // soft folds and a ripple across
      const tw = twist * k;
      const xx = across * w * Math.cos(tw) + x + k * x * 0.8;
      p.setXYZ(i, xx + Math.sin(k * 5 + phase) * 0.012 * k, y * (1 - 0.06 * k), 0.026 + across * w * Math.sin(tw) + fold + k * k * 0.04);
    }
    g.computeVertexNormals();
    return g;
  };
  parts.push(tail(0.28, 0.006, 1.6, 0.3), tail(0.22, -0.007, -2.1, 1.7));
  // merge by hand (no extra addon import needed); every part as plain indexed triangles
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const g of parts) {
    const o = pos.length / 3;
    const gp = g.getAttribute('position'), gn = g.getAttribute('normal');
    for (let i = 0; i < gp.count; i++) { pos.push(gp.getX(i), gp.getY(i), gp.getZ(i)); nor.push(gn.getX(i), gn.getY(i), gn.getZ(i)); }
    const gi = g.getIndex()!;
    for (let i = 0; i < gi.count; i++) idx.push(gi.getX(i) + o);
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/**
 * Handspun cloth colours (refined 7 Dec 2026, user: less yellow, a bit pinkish but not fully pink): warm blush and
 * ivory-rose, a few deeper rose and one old mannat red, each ribbon a little different.
 */
export const RIBBON_COLOURS = ['#f2dfd2', '#ecd0c3', '#f5e7dc', '#e8c3b6', '#f0d9cc', '#e2b8ab', '#f3e0d6', '#e9cbbd'];

function ribbonMaterial(): THREE.MeshStandardMaterial {
  // thin cloth: matte, both sides, a little light comes through (a faint warm self-glow, not a light)
  // thin, slightly translucent cloth: a little see-through and a faint warm glow where the light passes (no light added)
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, emissive: '#4a2a22', emissiveIntensity: 0.3, transparent: true, opacity: 0.88 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = wishUniforms.uTime;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float seed = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7;
       float k = clamp(-transformed.y / 0.34, 0.0, 1.0); // 0 at the knot, 1 at the tail's end: only the cloth below sways
       float breeze = sin(uTime * 1.1 + seed) * 0.6 + sin(uTime * 2.7 + seed * 1.9) * 0.25;
       transformed.x += breeze * 0.05 * k * k;
       transformed.z += sin(uTime * 1.7 + seed + k * 4.0) * 0.018 * k;`,
    );
  };
  return m;
}

// ---------------------------------------------------------------- the wish layer

export interface WishLayer {
  group: THREE.Group;
  /** Show `slots[i]` as a wish tied at `birth[i]` (seconds on the wishUniforms clock). */
  set(flowers: WishSlot[], ribbons: WishSlot[], birth: number[], ownIndex?: number): void;
  dispose(): void;
}

const up = new THREE.Vector3(0, 1, 0), z = new THREE.Vector3(0, 0, 1);

export function createWishLayer(): WishLayer {
  const flowerGeo = flowerGeometry();
  const birthAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_WISHES), 1);
  const seedAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_WISHES).map((_, i) => ((i * 0.618034) % 1)), 1);
  const fromAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_WISHES * 3), 3);
  flowerGeo.setAttribute('aBirth', birthAttr);
  flowerGeo.setAttribute('aSeed', seedAttr);
  flowerGeo.setAttribute('aFrom', fromAttr);
  const flowers = new THREE.InstancedMesh(flowerGeo, new THREE.ShaderMaterial({
    uniforms: wishUniforms, vertexShader: FLOWER_VERT, fragmentShader: FLOWER_FRAG, side: THREE.DoubleSide,
  }), MAX_WISHES);

  const haloGeo = new THREE.PlaneGeometry(1, 1);
  haloGeo.setAttribute('aBirth', birthAttr);
  haloGeo.setAttribute('aSeed', seedAttr);
  haloGeo.setAttribute('aFrom', fromAttr);
  const halos = new THREE.InstancedMesh(haloGeo, new THREE.ShaderMaterial({
    uniforms: wishUniforms, vertexShader: HALO_VERT, fragmentShader: HALO_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), MAX_WISHES);
  halos.renderOrder = 2;

  const ribbons = new THREE.InstancedMesh(ribbonGeometry(), ribbonMaterial(), MAX_WISHES);

  const sparkGeo = new THREE.BufferGeometry();
  const sp = new Float32Array(MAX_WISHES * SPARKS * 3), sb = new Float32Array(MAX_WISHES * SPARKS), sf = new Float32Array(MAX_WISHES * SPARKS * 3);
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sparkGeo.setAttribute('aBirth', new THREE.BufferAttribute(sb, 1));
  sparkGeo.setAttribute('aFrom', new THREE.BufferAttribute(sf, 3));
  sparkGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(MAX_WISHES * SPARKS).map((_, j) => wishSeed(Math.floor(j / SPARKS))), 1));
  sparkGeo.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(MAX_WISHES * SPARKS).map((_, j) => j % SPARKS), 1));
  const sparks = new THREE.Points(sparkGeo, new THREE.ShaderMaterial({
    uniforms: wishUniforms, vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  sparks.frustumCulled = false; sparks.renderOrder = 3;
  for (const m of [flowers, halos, ribbons]) { m.count = 0; m.frustumCulled = false; }

  const group = new THREE.Group();
  group.add(ribbons, flowers, halos, sparks);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), v = new THREE.Vector3(), n = new THREE.Vector3();
  // flower scale: petals about 4 cm, a blossom 6-10 cm across when open (refined 7 Dec 2026: small and soft up close)
  const s0 = new THREE.Vector3(0, 0, 0), s1 = new THREE.Vector3(1, 1, 1), s2 = new THREE.Vector3(0.045, 0.045, 0.045);
  const colour = new THREE.Color();

  return {
    group,
    set(flowerSlots, ribbonSlots, birth, ownIndex = -1) {
      const count = Math.min(flowerSlots.length, ribbonSlots.length, MAX_WISHES);
      for (let i = 0; i < count; i++) {
        const rs = ribbonSlots[i];
        qy.setFromAxisAngle(up, Math.atan2(rs.normal[0], rs.normal[2]));
        // ribbon hangs straight down from its reachable bough, turned to face outward
        m4.compose(v.set(...rs.position), qy, i === ownIndex ? s0 : s1); // the visitor's own ribbon is drawn with its text
        const s = flowerSlots[i];
        n.set(...s.normal);
        ribbons.setMatrixAt(i, m4);
        ribbons.setColorAt(i, colour.set(RIBBON_COLOURS[i % RIBBON_COLOURS.length]));
        // flower sits beside the knot, slightly out and to the side, facing outward
        q.setFromUnitVectors(z, n);
        v.set(...flowerPosition(s, i));
        m4.compose(v, q, s2);
        for (let k = 0; k < SPARKS; k++) {
          const j = i * SPARKS + k;
          sp.set([v.x, v.y, v.z], j * 3); sb[j] = birth[i];
          sf.set([rs.position[0] - v.x, rs.position[1] + 0.05 - v.y, rs.position[2] - v.z], j * 3);
        }
        flowers.setMatrixAt(i, m4);
        fromAttr.setXYZ(i, rs.position[0] - v.x, rs.position[1] + 0.05 - v.y, rs.position[2] - v.z);
        halos.setMatrixAt(i, m4);
        birthAttr.setX(i, birth[i]);
      }
      for (const m of [flowers, halos, ribbons]) { m.count = count; m.instanceMatrix.needsUpdate = true; }
      if (ribbons.instanceColor) ribbons.instanceColor.needsUpdate = true;
      birthAttr.needsUpdate = true;
      fromAttr.needsUpdate = true;
      for (const a of ['position', 'aBirth', 'aFrom']) sparkGeo.getAttribute(a).needsUpdate = true;
      sparkGeo.setDrawRange(0, count * SPARKS);
    },
    dispose() {
      for (const m of [flowers, halos, ribbons]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
      sparkGeo.dispose(); (sparks.material as THREE.Material).dispose();
    },
  };
}
