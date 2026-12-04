/**
 * Developer-only proof of concept for the town wishing ritual (/?ritual=1 on the dev server; absent from
 * production builds). One small walkable scene: the great fir in the square and the still spring ~30 m away
 * along a path. Walk to the spring, see your reflection, write a wish, carry the ribbon to the fir, tie it,
 * and watch its light flower drift up into the crown. URL: &tier=high|low &light=dusk|lantern|night &wishes=N
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {
  BLOOM_SECONDS, boardWishes, canRead, chooseTier, defaultFir, dist, distanceToPath, driftPosition, DRIFT_SECONDS, makeWish, moderate,
  nearestFreeRibbon, placeRibbons, placeWishes, privacyTag, resolveCollisions, ribbonFace, rng, visitorSpots, WISH_MAX, WORLD,
  type Circle, type Tier, type Vec3, type Viewer, type Wish, type WishSlot,
} from './logic';
import { createWishLayer, flowerPosition, MAX_WISHES, wishSeed, wishUniforms } from './wishes';
import { createRibbonMesh, drawRibbon, loadHandwriting } from './ribbon';
import { Board } from './Board';
import { firGeometry, firMaterial, FirStandIn } from './FirStandIn';
import { Avatar, LIGHTS, Lighting, stats, StatsProbe, type Lantern, type LightName } from './scene';

const params = new URLSearchParams(window.location.search);
const TREE = defaultFir();
const TREE_H = TREE.tiers[TREE.tiers.length - 1].y0 + TREE.tiers[TREE.tiers.length - 1].height;
wishUniforms.uTreeH.value = TREE_H;
const SPRING = new THREE.Vector3(...WORLD.spring);

function detectTier(): { tier: Tier; renderer: string } {
  let renderer = '';
  let maxTextureSize: number | undefined;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
      maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch { /* no WebGL info: fall back to defaults */ }
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    renderer,
    tier: chooseTier({ override: params.get('tier'), isMobile: /Android|iPhone|iPad/i.test(navigator.userAgent),
      deviceMemoryGB: nav.deviceMemory, cores: navigator.hardwareConcurrency, renderer, maxTextureSize }),
  };
}

type Phase = 'explore' | 'writing' | 'carrying' | 'tying' | 'tied';
type Zone = 'none' | 'spring' | 'fir' | 'tie';

/** Per-frame state, kept out of React (the render loop reads and writes it every frame). */
const rt = {
  pos: new THREE.Vector3(...WORLD.spawn), heading: Math.PI, moving: false,
  keys: new Set<string>(), joy: { x: 0, y: 0 }, target: null as THREE.Vector3 | null,
  cam: { yaw: 0.25, pitch: 0.36, dist: 7 }, lastInput: 0, reflect: 0,
  phase: 'explore' as Phase, phaseStart: 0, zone: 'none' as Zone,
  tie: null as null | { slot: WishSlot; stand: Vec3 },
  myRibbon: null as WishSlot | null, myFlower: null as WishSlot | null, myBirth: 1e9, myIndex: 0,
  cine: false, cineW: 0, needsRefresh: false, freezeAge: null as number | null, lookS: new THREE.Vector3(0, 2, 0),
  ceremony: false, births: [] as number[],
};
const birthRng = rng(42);
let clockNow = () => 0;
let reflectionTargets: () => THREE.WebGLRenderTarget[] = () => [];

// ---------------------------------------------------------------- scenery

function Ground() {
  const { geo, mat } = useMemo(() => {
    const g = new THREE.PlaneGeometry(110, 110, 170, 170);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, -12);
    const p = g.getAttribute('position'), r = rng(5), cols: number[] = [], c = new THREE.Color();
    const stone = new THREE.Color('#6a645a'), dirt = new THREE.Color('#5c4a36'), moss = new THREE.Color('#2e3a25'), snow = new THREE.Color('#c9d1d6');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), n = Math.sin(x * 0.31 + z * 0.17) * Math.sin(z * 0.23 - x * 0.11);
      const square = Math.hypot(x, z) < WORLD.squareRadius;
      if (square) c.copy(stone).offsetHSL(0, 0, (r() - 0.5) * 0.06);
      else {
        c.copy(moss).offsetHSL((r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.05);
        if (n > 0.55) c.lerp(snow, 0.55 * (n - 0.55) / 0.45 + 0.2); // patches of old snow
        const dp = distanceToPath(x, z);
        if (dp < 1.3) c.lerp(dirt, Math.min(1, (1.3 - dp) / 0.5));
      }
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    // the spring is a hole in the ground: the water (or the low-tier mirror) shows through it
    m.onBeforeCompile = (s) => {
      s.uniforms.uPool = { value: new THREE.Vector3(WORLD.spring[0], WORLD.spring[2], WORLD.poolRadius) };
      s.vertexShader = 'varying vec2 vWXZ;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
      s.fragmentShader = 'uniform vec3 uPool;\nvarying vec2 vWXZ;\n' + s.fragmentShader.replace('void main() {', 'void main() {\n if (distance(vWXZ, uPool.xy) < uPool.z) discard;');
    };
    return { geo: g, mat: m };
  }, []);
  return <mesh geometry={geo} material={mat} />;
}

function Rocks({ count, radius, seed, seat }: { count: number; radius: number; seed: number; seat?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current!, r = rng(seed), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      // seats sit to the sides of the pool, never on the path side
      const a = seat ? [0.3, 1.0, 2.2, 2.9][i % 4] + r() * 0.2 : (i / count) * Math.PI * 2 + r() * 0.3;
      const rad = radius + (r() - 0.5) * 0.25;
      o.position.set(WORLD.spring[0] + Math.cos(a) * rad, seat ? 0.12 : 0.02, WORLD.spring[2] - Math.sin(a) * rad);
      const s = seat ? 0.45 + r() * 0.15 : 0.16 + r() * 0.16;
      o.scale.set(s * (1 + r() * 0.5), s * (seat ? 0.55 : 0.6 + r() * 0.3), s);
      o.rotation.set(r() * 0.3, r() * 6, r() * 0.3);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set('#6b6a62').offsetHSL(0, 0, (r() - 0.5) * 0.12).lerp(new THREE.Color('#4f6a42'), r() * 0.35));
    }
    m.instanceMatrix.needsUpdate = true;
  }, [count, radius, seed, seat]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <dodecahedronGeometry args={[1, 2]} />
      <meshStandardMaterial roughness={0.95} />
    </instancedMesh>
  );
}

/** Small firs: denser along the trail and around the spring (mysterious, quiet); one draw call. */
const SMALL_FIRS = (() => {
  const r = rng(77), out: [number, number, number][] = [];
  for (let k = 0; out.length < 34 && k < 4000; k++) {
    const x = -30 + r() * 60, z = 12 - r() * 52;
    const dp = distanceToPath(x, z), ds = Math.hypot(x - WORLD.spring[0], z - WORLD.spring[2]);
    if (Math.hypot(x, z) < 12.5 || dp < 2.6 || ds < 5 || Math.hypot(x - 10, z + 4) < 3) continue;
    if (dp > 9 && ds > 11 && r() < 0.7) continue; // fewer far away, more along the trail
    out.push([x, z, 0.32 + r() * 0.3]);
  }
  return out;
})();
const smallFirCircles: Circle[] = SMALL_FIRS.map(([x, z, s]) => ({ x, z, r: 0.5 + s * 1.2 }));

function SmallFirs() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => firGeometry(TREE, 3, true), []); // low-detail for the small background firs
  useEffect(() => {
    const o = new THREE.Object3D();
    SMALL_FIRS.forEach(([x, z, s], i) => { o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = i * 1.3; o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix); });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return <instancedMesh ref={ref} args={[geo, firMaterial, SMALL_FIRS.length]} />;
}

function Water({ tier }: { tier: Tier }) {
  const size = useThree((s) => s.size);
  const reflector = useMemo(() => {
    if (tier !== 'high') return null;
    const r = new Reflector(new THREE.CircleGeometry(WORLD.poolRadius, 64), {
      color: 0x7d8c8c, textureWidth: Math.round(size.width * 0.75), textureHeight: Math.round(size.height * 0.75), clipBias: 0.003,
    });
    r.rotation.x = -Math.PI / 2;
    r.position.set(WORLD.spring[0], -0.05, WORLD.spring[2]);
    return r;
  }, [tier, size.width, size.height]);
  useEffect(() => {
    if (!reflector) return;
    reflectionTargets = () => [reflector.getRenderTarget()];
    return () => { reflectionTargets = () => []; reflector.getRenderTarget().dispose(); reflector.dispose(); };
  }, [reflector]);
  const at: [number, number, number] = [WORLD.spring[0], 0, WORLD.spring[2]];
  if (reflector) {
    return (
      <>
        <primitive object={reflector} />
        <mesh rotation-x={-Math.PI / 2} position={[at[0], -0.045, at[2]]}>
          <circleGeometry args={[WORLD.poolRadius, 64]} />
          <meshBasicMaterial color="#0d2a26" transparent opacity={0.28} depthWrite={false} />
        </mesh>
      </>
    );
  }
  // Low tier (approved): a stylised reflection, the player's avatar mirrored under a translucent surface.
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[at[0], -0.05, at[2]]}>
        <circleGeometry args={[WORLD.poolRadius, 48]} />
        <meshStandardMaterial color="#1c3a3a" transparent opacity={0.62} roughness={0.08} metalness={0.3} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[at[0], -2.6, at[2]]}><circleGeometry args={[WORLD.poolRadius, 24]} /><meshBasicMaterial color="#0a1414" /></mesh>
    </>
  );
}

const PATH_ANGLE = Math.atan2(WORLD.path[0][2], WORLD.path[0][0]);
const VISITORS = visitorSpots(26).filter((p) => {
  const a = Math.atan2(p[2], p[0]);
  return Math.abs(Math.atan2(Math.sin(a - PATH_ANGLE), Math.cos(a - PATH_ANGLE))) > 1.0; // keep the path side free
}).slice(0, 14);
const visitorCircles: Circle[] = VISITORS.map((p) => ({ x: p[0], z: p[2], r: 0.55 }));

function Visitors() {
  const body = useRef<THREE.InstancedMesh>(null), head = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color(), shawls = ['#5c2a2a', '#2f4a3a', '#6b5a48', '#3b3f5c', '#8a3b2e', '#d8cfc0'];
    VISITORS.forEach((p, i) => {
      o.position.set(p[0], 0.82, p[2]); o.updateMatrix(); body.current!.setMatrixAt(i, o.matrix);
      body.current!.setColorAt(i, c.set(shawls[i % shawls.length]));
      o.position.y = 1.58; o.updateMatrix(); head.current!.setMatrixAt(i, o.matrix);
    });
  }, []);
  return (
    <>
      <instancedMesh ref={body} args={[undefined, undefined, VISITORS.length]}><capsuleGeometry args={[0.21, 0.95, 4, 10]} /><meshStandardMaterial roughness={0.95} /></instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, VISITORS.length]}><sphereGeometry args={[0.13, 12, 10]} /><meshStandardMaterial color="#a8775a" /></instancedMesh>
    </>
  );
}

const BOARD_AT: Vec3 = [9.6, 0, -3.6];
const BOARD_YAW = Math.atan2(WORLD.spawn[0] - BOARD_AT[0], WORLD.spawn[2] - BOARD_AT[2]) - 0.5;

const CIRCLES: Circle[] = [{ x: 0, z: 0, r: WORLD.firBlock }, { x: WORLD.spring[0], z: WORLD.spring[2], r: WORLD.poolRadius + 0.3 },
  { x: BOARD_AT[0], z: BOARD_AT[2], r: 0.8 }, ...visitorCircles, ...smallFirCircles];

const LANTERNS: Lantern[] = [
  [-6.5, 2.3, 7.5, true], [8.5, 2.3, 6, false], [-9, 2.3, -3, false], [6.2, 2.3, -9.4, false], // square (the board has its own glow-only lantern)
  [3.2, 2.1, -17, false], [5.0, 2.1, -23, false], // the trail: dim, no real light
  [9.6, 2.0, -27.2, true], // the spring
];

// ---------------------------------------------------------------- the walkable ritual

interface WorldProps {
  tier: Tier; count: number; added: number; wish: Wish | null; viewAs: Viewer; boardLines: string[];
  ribbonVersion: number; ribbonCanvas: HTMLCanvasElement; glow: number;
  onPhase: (p: Phase) => void; onZone: (z: Zone) => void;
  labelRef: React.RefObject<HTMLDivElement | null>; tieLabelRef: React.RefObject<HTMLDivElement | null>;
}

const glowTexture = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,220,160,1)'); grd.addColorStop(0.35, 'rgba(255,170,90,0.45)'); grd.addColorStop(1, 'rgba(255,150,80,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

function RitualWorld(p: WorldProps) {
  const { camera, gl, clock } = useThree();
  const layer = useMemo(() => createWishLayer(), []);
  useEffect(() => () => layer.dispose(), [layer]);
  const total = Math.min(p.count + p.added, MAX_WISHES - 2);
  const flowers = useMemo(() => placeWishes(total + 1, TREE), [total]); // +1: the visitor's own flower
  const ribbons = useMemo(() => placeRibbons(total, TREE), [total]);
  const { mesh: myRibbon, texture } = useMemo(() => createRibbonMesh(p.ribbonCanvas), [p.ribbonCanvas]);
  useEffect(() => { texture.needsUpdate = true; }, [texture, p.ribbonVersion]);
  const hand = useRef<THREE.Object3D | null>(null);
  const avatar = useRef<THREE.Group>(null), ghost = useRef<THREE.Group>(null);
  const marker = useRef<THREE.Group>(null), markerGlow = useRef<THREE.Sprite>(null);

  const refresh = () => {
    const now = clock.elapsedTime, b = rt.births;
    if (b.length > p.count && p.added === 0) b.length = 0;
    for (let i = b.length; i < total; i++) b.push(i < p.count ? now - DRIFT_SECONDS - BLOOM_SECONDS - birthRng() * 60 : now);
    b.length = total;
    const fl = flowers.slots.slice(0, total), rb = ribbons.slots.slice(0, total), births = [...b];
    let own = -1;
    if (rt.myRibbon && rt.myFlower && rt.phase === 'tied') { own = fl.length; rt.myIndex = own; fl.push(rt.myFlower); rb.push(rt.myRibbon); births.push(rt.myBirth); }
    layer.set(fl, rb, births, own);
  };
  useEffect(refresh);

  // input: keys, mouse drag to orbit, wheel to zoom, click (or tap) the ground to walk there
  useEffect(() => {
    const el = gl.domElement;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.tagName === 'INPUT';
    const down = (e: KeyboardEvent) => { if (!typing(e)) { rt.keys.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault(); } };
    const up = (e: KeyboardEvent) => rt.keys.delete(e.key.toLowerCase());
    let drag: { x: number; y: number; moved: number; id: number } | null = null;
    const pd = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }; el.setPointerCapture(e.pointerId); };
    const pm = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      rt.cam.yaw -= dx * 0.006; rt.cam.pitch = Math.min(1.25, Math.max(0.05, rt.cam.pitch + dy * 0.005));
      rt.lastInput = clockNow();
    };
    const pu = (e: PointerEvent) => {
      if (drag && drag.moved < 6) {
        const rect = el.getBoundingClientRect();
        const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
        const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, camera);
        const hit = new THREE.Vector3();
        if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) { rt.target = hit; rt.lastInput = clockNow(); }
      }
      drag = null;
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); rt.cam.dist = Math.min(22, Math.max(2.5, rt.cam.dist * (1 + Math.sign(e.deltaY) * 0.1))); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    el.addEventListener('pointerdown', pd); el.addEventListener('pointermove', pm); el.addEventListener('pointerup', pu);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up);
      el.removeEventListener('pointerdown', pd); el.removeEventListener('pointermove', pm); el.removeEventListener('pointerup', pu);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl, camera]);

  const tmp = new THREE.Vector3(), from = new THREE.Vector3(), focus = new THREE.Vector3(), camPos = new THREE.Vector3(), look = new THREE.Vector3();
  const circles = CIRCLES;

  useFrame((state, dtRaw) => {
    const t = state.clock.elapsedTime, dt = Math.min(dtRaw, 0.05);
    wishUniforms.uCeremony.value = rt.ceremony ? (wishUniforms.uCeremony.value < 0 ? t : wishUniforms.uCeremony.value) : -1;
    const a = avatar.current;
    if (!a || !hand.current) return;

    // --- walking (camera-relative keys, joystick, or click target)
    let ix = 0, iz = 0;
    const k = rt.keys;
    if (rt.phase !== 'writing' && rt.phase !== 'tying') {
      if (k.has('w') || k.has('arrowup')) iz += 1;
      if (k.has('s') || k.has('arrowdown')) iz -= 1;
      if (k.has('a') || k.has('arrowleft')) ix -= 1;
      if (k.has('d') || k.has('arrowright')) ix += 1;
      ix += rt.joy.x; iz += rt.joy.y;
    }
    const fx = -Math.sin(rt.cam.yaw), fz = -Math.cos(rt.cam.yaw), rx = Math.cos(rt.cam.yaw), rz = -Math.sin(rt.cam.yaw);
    let mx = fx * iz + rx * ix, mz = fz * iz + rz * ix;
    if (mx || mz) { rt.target = null; rt.lastInput = t; } else if (rt.target && rt.phase !== 'writing' && rt.phase !== 'tying') {
      mx = rt.target.x - rt.pos.x; mz = rt.target.z - rt.pos.z;
      if (Math.hypot(mx, mz) < 0.15) { rt.target = null; mx = mz = 0; }
    }
    const len = Math.hypot(mx, mz);
    rt.moving = len > 0.01;
    if (rt.moving) {
      const speed = k.has('shift') ? 6 : 3.4;
      const step = Math.min(len, 1) * speed * dt;
      const next = resolveCollisions([rt.pos.x + (mx / len) * step, 0, rt.pos.z + (mz / len) * step], circles);
      if (Math.hypot(next[0] - rt.pos.x, next[2] - rt.pos.z) < step * 0.05 && rt.target) rt.target = null; // blocked
      rt.pos.set(next[0], 0, next[2]);
      const want = Math.atan2(mx, mz);
      rt.heading += Math.atan2(Math.sin(want - rt.heading), Math.cos(want - rt.heading)) * Math.min(1, dt * 10);
    }
    a.position.set(rt.pos.x, rt.moving ? Math.abs(Math.sin(t * 9)) * 0.04 : 0, rt.pos.z);
    a.rotation.y = rt.heading;
    if (ghost.current) { ghost.current.position.set(rt.pos.x, -0.1 - a.position.y, rt.pos.z); ghost.current.rotation.y = rt.heading; }

    // --- zones
    const me: Vec3 = [rt.pos.x, 0, rt.pos.z];
    let zone: Zone = 'none';
    if (dist(me, WORLD.reflectionSpot) < 2.6 || Math.hypot(me[0] - WORLD.spring[0], me[2] - WORLD.spring[2]) < WORLD.poolRadius + 1.6) zone = 'spring';
    if (Math.hypot(me[0], me[2]) < 9.5) zone = 'fir';
    if (rt.phase === 'carrying' && zone === 'fir') {
      if (!rt.tie || dist(me, rt.tie.stand) > 7) {
        const slot = nearestFreeRibbon(me, ribbons.slots.slice(0, total), TREE);
        const a2 = Math.atan2(slot.position[2], slot.position[0]);
        rt.tie = { slot, stand: [Math.cos(a2) * 6.1, 0, Math.sin(a2) * 6.1] };
      }
      if (dist(me, rt.tie.stand) < 1.1) zone = 'tie';
    }
    if (zone !== rt.zone) { rt.zone = zone; p.onZone(zone); }

    // --- the tie-here marker
    const showMarker = rt.phase === 'carrying' && (zone === 'fir' || zone === 'tie') && rt.tie;
    if (marker.current && markerGlow.current) {
      marker.current.visible = !!showMarker; markerGlow.current.visible = !!showMarker;
      if (showMarker && rt.tie) {
        marker.current.position.set(rt.tie.stand[0], 0.02, rt.tie.stand[2]);
        markerGlow.current.position.set(...rt.tie.slot.position);
        const pulse = 0.55 + 0.25 * Math.sin(t * 3);
        markerGlow.current.scale.setScalar(pulse);
      }
    }

    // --- the ribbon: in hand, flying to the bough, tied
    if (rt.phase === 'carrying' || rt.phase === 'writing') {
      hand.current.getWorldPosition(tmp);
      myRibbon.position.copy(tmp); myRibbon.rotation.set(0, rt.heading + Math.PI / 2, 0.15); myRibbon.visible = rt.phase === 'carrying';
    } else if (rt.phase === 'tying' && rt.myRibbon) {
      const kk = Math.min(1, (t - rt.phaseStart) / 0.9);
      hand.current.getWorldPosition(from);
      myRibbon.position.lerpVectors(from, tmp.set(...rt.myRibbon.position), kk * kk * (3 - 2 * kk));
      myRibbon.position.y += Math.sin(kk * Math.PI) * 0.25;
      myRibbon.rotation.set(0, Math.atan2(rt.myRibbon.normal[0], rt.myRibbon.normal[2]), 0);
      if (kk >= 1) { rt.phase = 'tied'; rt.myBirth = t; rt.phaseStart = t; rt.cine = true; rt.lastInput = t; p.onPhase('tied'); refresh(); }
    } else if (rt.phase === 'tied' && rt.myRibbon) {
      myRibbon.position.set(...rt.myRibbon.position);
      myRibbon.rotation.set(0, Math.atan2(rt.myRibbon.normal[0], rt.myRibbon.normal[2]), Math.sin(t * 1.3) * 0.04);
      myRibbon.visible = true;
    } else myRibbon.visible = false;

    // --- camera: third-person follow; at the spring it settles across the water to show your reflection;
    // after tying it follows your flower up into the crown for a few seconds
    focus.set(rt.pos.x, 1.45, rt.pos.z);
    if (rt.needsRefresh) { rt.needsRefresh = false; rt.myBirth = t; rt.lastInput = t; refresh(); }
    if (rt.freezeAge !== null && rt.phase === 'tied') { rt.myBirth = t - rt.freezeAge; rt.lastInput = rt.myBirth; refresh(); } // capture only: hold the bloom at one age
    const still = !rt.moving && t - rt.lastInput > 0.8;
    rt.reflect += ((zone === 'spring' && still && rt.phase !== 'tying' ? 1 : 0) - rt.reflect) * Math.min(1, dt * 2);
    let yaw = rt.cam.yaw, pitch = rt.cam.pitch, distance = rt.cam.dist;
    if (rt.reflect > 0.001) {
      // orbit (not cut) round to the far side of the water, low: you and your reflection in one frame
      const w = rt.reflect * rt.reflect * (3 - 2 * rt.reflect);
      const dx = rt.pos.x - SPRING.x, dz = rt.pos.z - SPRING.z, dl = Math.hypot(dx, dz) || 1;
      const yawR = Math.atan2(-dx / dl, -dz / dl);
      yaw += Math.atan2(Math.sin(yawR - yaw), Math.cos(yawR - yaw)) * w;
      pitch += (0.1 - pitch) * w;
      distance += (dl + WORLD.poolRadius + 2.4 - distance) * w;
      focus.lerp(from.set(rt.pos.x - (dx / dl) * 0.3, 0.45, rt.pos.z - (dz / dl) * 0.3), w);
    }
    const cp = Math.cos(pitch);
    camPos.set(focus.x + Math.sin(yaw) * cp * distance, focus.y + Math.sin(pitch) * distance, focus.z + Math.cos(yaw) * cp * distance);
    look.copy(focus);
    // after tying (or "Replay bloom"): ease in close to the bud, follow it up, hold while it opens, ease back out
    if (rt.cine && rt.lastInput > rt.myBirth + 0.3) rt.cine = false; // any input hands the camera back
    rt.cineW += ((rt.cine && rt.phase === 'tied' ? 1 : 0) - rt.cineW) * Math.min(1, dt * 2.2);
    if (rt.cineW > 0.001 && rt.myFlower && rt.myRibbon) {
      const c = t - rt.myBirth, open = DRIFT_SECONDS + BLOOM_SECONDS;
      const to = flowerPosition(rt.myFlower, rt.myIndex), seed = wishSeed(rt.myIndex);
      const at = driftPosition([rt.myRibbon.position[0], rt.myRibbon.position[1] + 0.05, rt.myRibbon.position[2]], to, c, seed);
      const n = rt.myFlower.normal;
      const close = 1.5 - 0.62 * Math.min(1, Math.max(0, (c - DRIFT_SECONDS + 0.6) / 1.4)); // 1.5 m while drifting, 0.88 m while opening
      tmp.set(at[0] + n[0] * close, at[1] + n[1] * close + 0.12, at[2] + n[2] * close);
      from.set(at[0], at[1], at[2]);
      const u = Math.min(1, Math.max(0, (c - open - 0.8) / 2.6)), uu = u * u * (3 - 2 * u); // then back out to the whole fir
      const h = Math.hypot(n[0], n[2]) || 1;
      tmp.lerp(look.set((n[0] / h) * 24, 6.5, (n[2] / h) * 24), uu);
      from.lerp(look.set(0, 6.2, 0), uu);
      const w = rt.cineW * rt.cineW * (3 - 2 * rt.cineW);
      camPos.lerp(tmp, w);
      look.copy(focus).lerp(from, w);
    }
    // never inside the fir (not during the close-up, which stays in front of the flower)
    const ch = rt.cineW > 0.5 ? Infinity : Math.hypot(camPos.x, camPos.z);
    const tierR = TREE.tiers.reduce((m, tr) => Math.max(m, camPos.y >= tr.y0 - 0.5 && camPos.y <= tr.y0 + tr.height ? tr.radius * (1 - Math.max(0, camPos.y - tr.y0) / tr.height) : 0), 0);
    if (ch < tierR + 0.6 && ch > 1e-3) camPos.multiplyScalar(1).set(camPos.x * (tierR + 0.6) / ch, camPos.y, camPos.z * (tierR + 0.6) / ch);
    camPos.y = Math.max(0.4, camPos.y);
    camera.position.lerp(camPos, Math.min(1, dt * 8));
    rt.lookS.lerp(look, Math.min(1, dt * 10));
    camera.lookAt(rt.lookS);

    // --- labels: your ribbon's text (when close) and the tie-here sign
    const lab = p.labelRef.current;
    if (lab) {
      let at: THREE.Vector3 | null = null;
      if (rt.phase === 'tied' && rt.myRibbon && dist(me, rt.myRibbon.position) < 3) at = tmp.set(...rt.myRibbon.position).setY(rt.myRibbon.position[1] + 0.15);
      else if (rt.phase === 'carrying') { hand.current.getWorldPosition(tmp); tmp.y += 0.35; at = tmp; }
      placeLabel(lab, at, camera, gl.domElement);
    }
    const tl = p.tieLabelRef.current;
    if (tl) placeLabel(tl, showMarker && rt.tie ? tmp.set(rt.tie.slot.position[0], rt.tie.slot.position[1] + 0.5, rt.tie.slot.position[2]) : null, camera, gl.domElement);
  });

  // automation hooks (capture script) that need this scene's data
  useEffect(() => {
    const w = window as unknown as { __ritualWorld?: Record<string, unknown> };
    w.__ritualWorld = {
      replay: () => { // "Replay bloom (close-up)": re-run the drift and bloom of your wish; makes a demo wish if needed
        if (!rt.myRibbon || !rt.myFlower) {
          rt.pos.set(WORLD.path[0][0] + 0.5, 0, WORLD.path[0][2] + 1.5);
          const me: Vec3 = [rt.pos.x, 0, rt.pos.z];
          rt.myRibbon = nearestFreeRibbon(me, ribbons.slots.slice(0, total), TREE);
          rt.myFlower = flowers.slots[total];
          rt.phase = 'tied'; p.onPhase('tied');
        }
        rt.cine = true; rt.cineW = 0; rt.needsRefresh = true;
      },
      freeze: (age: number | null) => { rt.freezeAge = age; },
      debug: () => ({ age: clockNow() - rt.myBirth, cineW: rt.cineW, reflect: rt.reflect, cam: camera.position.toArray(), pos: rt.pos.toArray(), moving: rt.moving, last: rt.lastInput, zone: rt.zone }),
      teleport: (where: 'spawn' | 'spring' | 'fir' | 'tie' | 'board') => {
        if (where === 'board') { // stand in front of the town board, looking at it
          const yaw = BOARD_YAW;
          rt.pos.set(BOARD_AT[0] + Math.sin(yaw) * 2.4 + Math.cos(yaw) * 1.3, 0, BOARD_AT[2] + Math.cos(yaw) * 2.4 - Math.sin(yaw) * 1.3); rt.target = null;
          rt.heading = yaw + Math.PI; rt.cam = { yaw: yaw - 0.35, pitch: 0.1, dist: 2.6 }; rt.lastInput = -10;
          return;
        }
        const to: Vec3 = where === 'spring' ? WORLD.reflectionSpot : where === 'spawn' ? WORLD.spawn
          : where === 'tie' && rt.tie ? rt.tie.stand : [WORLD.path[0][0] + 0.5, 0, WORLD.path[0][2] + 1.5];
        rt.pos.set(...to); rt.target = null;
        rt.heading = where === 'spring' ? Math.PI : Math.atan2(-to[0], -to[2]);
        rt.cam.yaw = rt.heading + Math.PI; rt.lastInput = -10;
      },
    };
  }, [camera, ribbons, flowers, total, p]);

  return (
    <>
      <Ground />
      <mesh rotation-x={-Math.PI / 2} position-y={0.012}><ringGeometry args={[5.95, 6.05, 96]} /><meshBasicMaterial color="#c99a5a" transparent opacity={0.3} /></mesh>
      <FirStandIn shape={TREE} />
      <SmallFirs />
      <Water tier={p.tier} />
      <Rocks count={18} radius={WORLD.poolRadius + 0.15} seed={3} />
      <Rocks count={4} radius={WORLD.poolRadius + 1.3} seed={8} seat />
      <Visitors />
      <Board at={BOARD_AT} facing={BOARD_YAW} lines={p.boardLines} pinned={p.wish && canRead(p.wish, 'other') ? 1 : 0} glow={p.glow} />
      <primitive object={layer.group} />
      <primitive object={myRibbon} />
      <group ref={avatar}><Avatar handRef={hand} /></group>
      {p.tier === 'low' && <group ref={ghost} scale={[1, -1, 1]}><Avatar ghost /></group>}
      <group ref={marker} visible={false}>
        <mesh rotation-x={-Math.PI / 2}><ringGeometry args={[0.45, 0.6, 48]} /><meshBasicMaterial color="#ffc070" transparent opacity={0.8} /></mesh>
      </group>
      <sprite ref={markerGlow} visible={false}><spriteMaterial map={glowTexture} blending={THREE.AdditiveBlending} depthWrite={false} transparent /></sprite>
    </>
  );
}

function placeLabel(el: HTMLDivElement, at: THREE.Vector3 | null, camera: THREE.Camera, canvas: HTMLCanvasElement) {
  if (!at) { el.style.display = 'none'; return; }
  const v = at.clone().project(camera);
  if (v.z > 1) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.style.left = `${((v.x + 1) / 2) * canvas.clientWidth}px`;
  el.style.top = `${((1 - v.y) / 2) * canvas.clientHeight}px`;
}

function ClockSync() {
  const clock = useThree((s) => s.clock);
  useEffect(() => { clockNow = () => clock.elapsedTime; }, [clock]);
  return null;
}

// ---------------------------------------------------------------- page

export default function RitualPage() {
  const detected = useMemo(() => detectTier(), []);
  const [tier, setTier] = useState<Tier>(detected.tier);
  const [light, setLight] = useState<LightName>((params.get('light') as LightName) in LIGHTS ? (params.get('light') as LightName) : 'lantern');
  const [count, setCount] = useState(Number(params.get('wishes') ?? 50));
  const [added, setAdded] = useState(0);
  const [phase, setPhase] = useState<Phase>('explore');
  const [zone, setZone] = useState<Zone>('none');
  const [draft, setDraft] = useState('');
  const [share, setShare] = useState(false);
  const [wish, setWish] = useState<Wish | null>(null);
  const [viewAs, setViewAs] = useState<Viewer>('self');
  const [ceremony, setCeremony] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [showStats, setShowStats] = useState(true);
  const [ribbonVersion, setRibbonVersion] = useState(0);
  const [touch] = useState(() => window.matchMedia?.('(pointer: coarse)').matches ?? false);
  const ribbonCanvas = useMemo(() => document.createElement('canvas'), []);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const statsRef = useRef<HTMLPreElement>(null);
  const labelRef = useRef<HTMLDivElement>(null), tieLabelRef = useRef<HTMLDivElement>(null);

  useEffect(() => { document.title = 'Wishing ritual POC'; }, []);
  // the ribbon as the current viewer sees it: your own text, or a blank folded ribbon to others
  const shownText = phase === 'writing' ? makeWish(draft).text : wish?.text ?? '';
  const face = phase === 'writing' || !wish ? 'text' : ribbonFace(wish, viewAs);
  useEffect(() => {
    let alive = true;
    loadHandwriting().then(() => {
      if (!alive) return;
      drawRibbon(ribbonCanvas, shownText, face);
      const pc = previewRef.current;
      if (pc) { pc.width = ribbonCanvas.width; pc.height = ribbonCanvas.height; pc.getContext('2d')!.drawImage(ribbonCanvas, 0, 0); }
      setRibbonVersion((v) => v + 1);
    });
    return () => { alive = false; };
  }, [shownText, face, ribbonCanvas, phase]);
  useEffect(() => { rt.ceremony = ceremony; }, [ceremony]);
  useEffect(() => {
    const id = setInterval(() => {
      if (!statsRef.current) return;
      statsRef.current.textContent = `${stats.fps.toFixed(0)} fps  ${stats.frameMs.toFixed(1)} ms\n${stats.calls} draw calls  ${(stats.triangles / 1000).toFixed(1)}k tris\n` +
        `lights ${stats.lights}  GPU ~${stats.gpuMB.toFixed(1)} MB (est.)\ntier ${tier}  wishes ${Math.min(count + added, MAX_WISHES - 2) + (phase === 'tied' ? 1 : 0)}`;
    }, 500);
    return () => clearInterval(id);
  }, [tier, count, added, phase]);

  const go = (ph: Phase) => { rt.phase = ph; rt.phaseStart = clockNow(); setPhase(ph); };
  const startWriting = () => { setDraft(''); setShare(false); go('writing'); };
  const finishWriting = () => { const w = makeWish(draft, share); if (!w.text) return; setWish(w); rt.myRibbon = null; rt.myFlower = null; rt.tie = null; go('carrying'); };
  const tieIt = () => {
    if (!rt.tie) return;
    rt.myRibbon = rt.tie.slot;
    const total = Math.min(count + added, MAX_WISHES - 2);
    rt.myFlower = placeWishes(total + 1, TREE).slots[total];
    rt.pos.set(...rt.tie.stand); rt.heading = Math.atan2(-rt.tie.stand[0], -rt.tie.stand[2]); rt.target = null;
    go('tying');
  };
  const action = phase === 'carrying' && zone === 'tie' ? { label: 'Tie it here (E)', run: tieIt }
    : phase === 'explore' && zone === 'spring' ? { label: '✎ Write a wish (E)', run: startWriting } : null;
  const actionRef = useRef(action);
  useEffect(() => { actionRef.current = action; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key.toLowerCase() === 'e' && tag !== 'TEXTAREA' && tag !== 'INPUT') actionRef.current?.run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const boardLines = useMemo(() => boardWishes(wish ? [wish] : []), [wish]);
  const hint = phase === 'writing' ? 'Write your wish on the ribbon'
    : phase === 'carrying' ? (zone === 'tie' ? 'Press E (or tap “Tie it here”) to tie your ribbon on the bough'
      : zone === 'fir' ? 'Walk to the glowing “tie here” spot under the fir' : 'Carry your wish back along the path to the great fir')
      : phase === 'tying' ? 'Tying your ribbon…'
        : phase === 'tied' ? 'Your light flower drifts up into the fir ✿ Walk close to your ribbon to read it · try “View as another visitor” in the dev panel'
          : zone === 'spring' ? 'This is your reflection in the still spring · press E (or tap) to write a wish'
            : 'Walk to the spring at the end of the path · WASD / arrow keys or click the ground · drag to look around, wheel to zoom';

  // automation hooks for tools/ritual/capture.mjs
  useEffect(() => {
    const w = window as unknown as Record<string, unknown> & { __ritualWorld?: { teleport: (s: string) => void } };
    w.__ritual = {
      stats: () => ({ ...stats }), setCount: (n: number) => { setAdded(0); setCount(n); }, setLight, setCeremony,
      makeWish: () => setAdded((a) => a + 1), teleport: (s: string) => w.__ritualWorld?.teleport(s),
      setCam: (yaw: number, pitch: number, d: number) => { rt.cam = { yaw, pitch, dist: d }; rt.lastInput = clockNow(); },
      phase: () => rt.phase, zone: () => rt.zone, pos: () => [rt.pos.x, rt.pos.z],
      renderer: detected.renderer, setViewAs, setPanelOpen,
    };
  }, [detected.renderer]);

  const button = (label: string, on: boolean, act: () => void, disabled = false) => (
    <button key={label} onClick={act} disabled={disabled} style={{ ...btn, ...(on ? btnOn : {}), ...(disabled ? { opacity: 0.4 } : {}) }}>{label}</button>
  );
  const labelText = !wish ? '' : canRead(wish, viewAs) ? wish.text : 'A folded ribbon: its wish is private';

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0b0f18', fontFamily: 'system-ui, sans-serif', userSelect: 'none' }}>
      <Canvas key={tier} dpr={tier === 'high' ? [1, 2] : 0.75} gl={{ antialias: tier === 'high', powerPreference: 'high-performance' }}
        camera={{ fov: 50, near: 0.1, far: 400, position: [5, 4, -4] }} style={{ touchAction: 'none' }}>
        <Lighting name={light} lanterns={LANTERNS} />
        <StatsProbe targets={() => reflectionTargets()} />
        <ClockSync />
        <RitualWorld tier={tier} count={count} added={added} wish={wish} viewAs={viewAs} boardLines={boardLines} glow={LIGHTS[light].glow}
          ribbonVersion={ribbonVersion} ribbonCanvas={ribbonCanvas} onPhase={setPhase} onZone={setZone} labelRef={labelRef} tieLabelRef={tieLabelRef} />
      </Canvas>

      {/* in-world labels, positioned every frame by the render loop */}
      <div ref={labelRef} style={{ ...floating, display: 'none' }}>
        {wish && <div style={{ fontFamily: 'Kalam, cursive', fontSize: 17 }}>{labelText}</div>}
        {wish && viewAs === 'self' && <div style={tag}>{privacyTag(wish)}</div>}
        {wish && viewAs === 'other' && <div style={tag}>Seen as another visitor</div>}
      </div>
      <div ref={tieLabelRef} style={{ ...floating, display: 'none', background: 'rgba(201,139,62,0.85)', color: '#1b1208' }}>tie here</div>

      {/* hints and the one action you can take right now */}
      <div style={hintBar}>
        <div>{hint}</div>
        {action && <button onClick={action.run} style={{ ...btn, ...btnOn, fontSize: 15, padding: '6px 14px', marginTop: 6 }}>{action.label}</button>}
      </div>

      {phase === 'writing' && (
        <div style={card}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>Write your wish on the ribbon</div>
          <textarea autoFocus value={draft} maxLength={WISH_MAX} rows={2} placeholder="Write your wish… / अपनी मन्नत लिखें…" onChange={(e) => setDraft(e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'Kalam, cursive', fontSize: 18, background: '#f3ecdd', color: '#5a1f1b', border: 0, borderRadius: 4, padding: 8 }} />
          <canvas ref={previewRef} style={{ width: '100%', height: 'auto', display: 'block', margin: '8px 0', borderRadius: 2 }} />
          <label style={{ fontSize: 13, display: 'block' }}>
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> Share anonymously
          </label>
          <div style={{ fontSize: 12, opacity: 0.85, margin: '4px 0 8px' }}>
            {share ? 'Your wish will be shown without your name after a moderator checks it.' : 'Private: only you can read it. To everyone else your ribbon is folded and blank.'}
          </div>
          {button('Done: carry it to the fir', true, finishWriting, !makeWish(draft).text)} {button('Cancel', false, () => go('explore'))}
          <div style={{ fontSize: 11, opacity: 0.6, marginTop: 6 }}>Simulated locally: nothing leaves this browser.</div>
        </div>
      )}

      {touch && <Joystick />}

      <div style={panel}>
        <button onClick={() => setPanelOpen((o) => !o)} style={{ ...btn, width: '100%', textAlign: 'left', fontWeight: 600 }}>Dev panel {panelOpen ? '▾' : '▸'}</button>
        {panelOpen && (
          <div style={{ marginTop: 6 }}>
            <Row label="Light">{(Object.keys(LIGHTS) as LightName[]).map((l) => button(LIGHTS[l].label, light === l, () => setLight(l)))}</Row>
            <Row label="Tier">{(['high', 'low'] as Tier[]).map((t) => button(t === 'high' ? 'High (planar)' : 'Low (stylised)', tier === t, () => setTier(t)))}</Row>
            <Row label="Wishes">{[0, 50, 200, 500].map((n) => button(String(n), count === n && added === 0, () => { setAdded(0); setCount(n); }))}
              {button('+ Another visitor wishes', false, () => setAdded((a) => a + 1))}</Row>
            <Row label="Ceremony">{button(ceremony ? 'End closing ceremony' : 'Closing ceremony', ceremony, () => setCeremony((c) => !c))}</Row>
            <Row label="View as">{button('Me', viewAs === 'self', () => setViewAs('self'))}{button('Another visitor', viewAs === 'other', () => setViewAs('other'))}</Row>
            <Row label="Moderator">{button('Approve as moderator', wish?.moderation === 'approved', () => wish && setWish(moderate(wish, true)), wish?.moderation !== 'pending')}
              <span style={{ fontSize: 11, opacity: 0.7 }}>{wish ? (wish.share ? wish.moderation : 'private wish') : 'no wish yet'}</span></Row>
            <Row label="Go to">{button('Spring', false, () => (window as unknown as { __ritual: { teleport: (s: string) => void } }).__ritual.teleport('spring'))}
              {button('Fir', false, () => (window as unknown as { __ritual: { teleport: (s: string) => void } }).__ritual.teleport('fir'))}
              {button('Start', false, () => (window as unknown as { __ritual: { teleport: (s: string) => void } }).__ritual.teleport('spawn'))}</Row>
            <Row label="Bloom">{button('Replay bloom (close-up)', false, () => {
              if (!wish) setWish(makeWish('A demo wish · एक छोटी सी मन्नत'));
              (window as unknown as { __ritualWorld?: { replay: () => void } }).__ritualWorld?.replay();
            })}</Row>
            <Row label="Stats">{button(showStats ? 'Hide' : 'Show', showStats, () => setShowStats((s) => !s))}</Row>
            <div style={{ fontSize: 11, opacity: 0.65, marginTop: 4 }}>Shift: run · drag: look · wheel: zoom · click ground: walk there</div>
          </div>
        )}
      </div>
      {showStats && <pre ref={statsRef} style={statsBox} />}
    </div>
  );
}

/** A simple on-screen joystick for touch screens (writes into the per-frame state). */
function Joystick() {
  const knob = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!(e.buttons & 1) && e.pointerType !== 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = -(e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    rt.joy.x = x; rt.joy.y = y;
    if (knob.current) knob.current.style.transform = `translate(${x * 36}px, ${-y * 36}px)`;
  };
  const end = () => { rt.joy.x = 0; rt.joy.y = 0; if (knob.current) knob.current.style.transform = ''; };
  return (
    <div onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      style={{ position: 'absolute', left: 24, bottom: 24, width: 110, height: 110, borderRadius: '50%', background: 'rgba(255,255,255,0.12)', border: '1px solid #ffffff44', touchAction: 'none', display: 'grid', placeItems: 'center' }}>
      <div ref={knob} style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgba(244,234,216,0.7)' }} />
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4, margin: '3px 0' }}><span style={{ width: 64, fontSize: 12, opacity: 0.7 }}>{label}</span>{children}</div>;
}
const panel: React.CSSProperties = { position: 'absolute', top: 12, left: 12, width: 330, maxWidth: 'calc(100vw - 24px)', color: '#f4ead8', background: 'rgba(14,16,24,0.72)', padding: 8, borderRadius: 8, fontSize: 13, boxSizing: 'border-box' };
const btn: React.CSSProperties = { background: '#ffffff14', color: '#f4ead8', border: '1px solid #ffffff2a', borderRadius: 4, padding: '3px 7px', fontSize: 12, cursor: 'pointer' };
const btnOn: React.CSSProperties = { background: '#c98b3e', border: '1px solid #e3b071', color: '#1b1208' };
const statsBox: React.CSSProperties = { position: 'absolute', top: 12, right: 12, margin: 0, color: '#f4ead8', background: 'rgba(14,16,24,0.72)', padding: '8px 10px', borderRadius: 6, fontSize: 12, pointerEvents: 'none' };
const hintBar: React.CSSProperties = { position: 'absolute', left: '50%', bottom: 22, transform: 'translateX(-50%)', maxWidth: 'calc(100vw - 32px)', textAlign: 'center', color: '#f4ead8', background: 'rgba(14,16,24,0.68)', padding: '8px 16px', borderRadius: 10, fontSize: 15 };
const card: React.CSSProperties = { position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: 440, maxWidth: 'calc(100vw - 32px)', color: '#f4ead8', background: 'rgba(20,18,26,0.9)', padding: 16, borderRadius: 10, boxSizing: 'border-box', userSelect: 'text' };
const floating: React.CSSProperties = { position: 'absolute', transform: 'translate(-50%, -100%)', pointerEvents: 'none', color: '#3a1a14', background: 'rgba(243,236,221,0.92)', padding: '4px 10px', borderRadius: 6, maxWidth: 280, textAlign: 'center', fontSize: 13 };
const tag: React.CSSProperties = { fontSize: 11, marginTop: 2, color: '#6b2a1f', opacity: 0.85 };
