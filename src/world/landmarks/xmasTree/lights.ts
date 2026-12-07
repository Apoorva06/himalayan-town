/**
 * Every glow on the tree in ONE Points draw call and with no real light: the warm fairy-light bulbs (a small hot core
 * and a soft halo), the topper's star-burst glow and the ground lanterns' halos. A slow shader twinkle (3.5–8 s per
 * bulb, never disco) and the closing ceremony's rising wave run on shared uniforms.
 */
import * as THREE from 'three';
import type { Vec3 } from '../../../ritual/logic';
import type { FairyLight } from './layout';

export const lightUniforms = {
  uTime: { value: 0 },
  uTwinkle: { value: 1 }, // 0 = steady, 1 = gentle twinkle
  uIntensity: { value: 1 }, // per sky: softer at dusk, full at night
  uCeremony: { value: -1 }, // start time of the closing ceremony (same clock), -1 = off
  uTreeH: { value: 16 },
  uPx: { value: 800 }, // viewport height in pixels / (2 tan(fov/2)): world size -> point size
};

const VERT = /* glsl */ `
  uniform float uTime, uTwinkle, uIntensity, uCeremony, uTreeH, uPx;
  attribute float aPhase, aSpeed, aSize, aKind;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vKind, vBright, vPx;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    // bulbs hang among needles that sway in the wind while the bulbs do not: a needle crossing a bulb hid it for a frame,
    // so bulbs blinked even with the camera still (stabilisation, 7 Dec 2026). Each bulb is drawn 0.3 m nearer the camera
    // (same place on screen, a little in front for the depth test), so the twigs right round it no longer cover it.
    mv.xyz *= max(0.0, 1.0 - 0.3 / max(length(mv.xyz), 0.31));
    float tw = 0.5 + 0.5 * sin((uTime * aSpeed + aPhase) * 6.2832);
    tw = smoothstep(0.0, 1.0, tw);
    float twinkle = mix(1.0, 0.55 + 0.45 * tw, uTwinkle * step(aKind, 0.5));
    float cer = 0.0;
    if (uCeremony >= 0.0) {
      float t = uTime - uCeremony;
      float front = (t / 4.0) * (uTreeH + 2.0) - 1.0;
      cer = max(smoothstep(0.0, 1.0, (front - position.y) / 1.5), smoothstep(0.0, 1.0, (t - 4.0) / 2.0)) * step(0.0, t);
    }
    vBright = uIntensity * twinkle * (1.0 + 0.6 * cer);
    vColor = aColor;
    vKind = aKind;
    // capped: a bulb right in front of the camera stays a soft dot, not a screen-filling additive sprite (fill rate)
    // never under 2.5 px: a bulb smaller than a pixel lands on a pixel centre in one frame and between pixels in the next,
    // so far bulbs blinked as the view moved (stabilisation, 7 Dec 2026); the fragment spreads the core to match
    gl_PointSize = clamp(aSize * uPx / -mv.z, 2.5, aKind > 0.5 ? 160.0 : 48.0);
    vPx = gl_PointSize;
    gl_Position = projectionMatrix * mv;
  }
`;
const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vKind, vBright, vPx;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float d2 = dot(c, c);
    if (d2 > 1.0) discard;
    float core, halo;
    if (vKind < 0.5) {            // fairy bulb: tiny hot core, small warm halo
      // the hot core is sized in pixels (about 1.2 px across at least), so a small, far bulb keeps a steady brightness
      float k = mix(6.0, 60.0, smoothstep(3.0, 14.0, vPx));
      core = exp(-d2 * k) * mix(0.35, 1.0, smoothstep(3.0, 14.0, vPx));
      halo = exp(-d2 * 7.0) * 0.35;
    } else if (vKind < 1.5) {     // topper: soft disc and eight faint rays
      float a = atan(c.y, c.x);
      float rays = pow(abs(cos(a * 4.0)), 24.0) * exp(-d2 * 2.5) * 0.35;
      core = exp(-d2 * 18.0) * 0.7;
      halo = exp(-d2 * 4.0) * 0.45 + rays;
    } else {                      // lantern: only a low halo around the panes
      core = 0.0;
      halo = exp(-d2 * 5.0) * 0.32;
    }
    vec3 col = vColor * (halo + core * 2.2) + vec3(1.0, 0.95, 0.85) * core * 0.8;
    gl_FragColor = vec4(col * vBright, 1.0);
  }
`;

export interface GlowPoints { points: THREE.Points; dispose(): void }

/**
 * Build the glow layer. `bulbs` are the fairy lights; `topper` the star's centre; `lanterns` the ground lanterns'
 * pane centres. Sizes are world metres (the halo's diameter).
 */
export function createGlowPoints(bulbs: FairyLight[], topper: Vec3, lanterns: Vec3[], colour: string, warmWhite: string, bulbSize = 0.34): GlowPoints {
  const n = bulbs.length + 1 + lanterns.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const phase = new Float32Array(n), speed = new Float32Array(n), size = new Float32Array(n), kind = new Float32Array(n);
  const amber = new THREE.Color(colour), white = new THREE.Color(warmWhite), c = new THREE.Color();
  bulbs.forEach((b, i) => {
    pos.set(b.position, i * 3);
    c.copy(b.warm ? amber : white);
    col.set([c.r, c.g, c.b], i * 3);
    phase[i] = b.phase; speed[i] = b.speed; size[i] = bulbSize * b.size; kind[i] = 0;
  });
  let i = bulbs.length;
  pos.set(topper, i * 3); col.set([1, 0.78, 0.45], i * 3); size[i] = 2.6; kind[i] = 1; speed[i] = 0; i++;
  for (const l of lanterns) { pos.set([l[0], l[1] + 0.14, l[2]], i * 3); col.set([1, 0.62, 0.3], i * 3); size[i] = 1.1; kind[i] = 2; i++; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  g.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({ uniforms: lightUniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false; // it holds the tree's lights: never culled
  points.renderOrder = 4;
  points.name = 'xmas-glow';
  return { points, dispose() { g.dispose(); m.dispose(); } };
}
