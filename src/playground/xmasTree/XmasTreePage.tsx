/**
 * The square's two trees, preview (developer-only, lazy-loaded): /?tree=1 on the dev server.
 * The Christmas fir (centre of the square, decorative) and the separate wishing tree (wild cherry beside the main stage,
 * the whole wishing ritual; user decision 5 Dec 2026) in a simple square setting: snowy ground, paved square, the stage
 * block between them, 1.7 m figures round both. Dusk / twilight / night / closing-ceremony lighting, snow, ornament
 * density and twinkle toggles, 0-500 wishes, "Make a wish" (the ritual's tie-here step: ribbon, drift, bloom) and an
 * Approve / Replace / Reject review per element of each tree.
 * URL: &show=christmas|wishing|both &light=dusk|twilight|night|ceremony &wishes=0|50|200|500 &snow=0..1
 * &density=sparse|normal|rich &twinkle=0|1 &tier=high|low &view=<camera preset> &panel=0.
 * window.__xmas drives the capture tool (tools/xmasTree/capture.mjs).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { create } from 'zustand';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createTownMaterial, initLibraryTextures } from '../../materials';
import { initHouseLoaders } from '../../world/town/houseAssets';
import { cleanWish, makeWish, privacyTag, rng, visitorSpots, WISH_MAX } from '../../ritual/logic';
import { stats, StatsProbe } from '../../ritual/scene';
import { VEG_CATALOGUE } from '../../world/vegetation/library/catalogue';
import { VegetationField, type Placement } from '../../world/vegetation/library/field';
import { loadVegetation, type VegLibrary } from '../../world/vegetation/library/loader';
import { vegUniforms } from '../../world/vegetation/library/material';
import { treeBus } from '../../world/landmarks/treeEvents';
import { paintSign } from '../../world/landmarks/carvedSign';
import { RING, XMAS, type Density } from '../../world/landmarks/xmasTree/layout';
import { lightUniforms } from '../../world/landmarks/xmasTree/lights';
import { craftUniforms, XmasTree, type Element } from '../../world/landmarks/xmasTree/XmasTree';
import { WISH } from '../../world/landmarks/wishingTree/layout';
import { WishingTree, type WishElement } from '../../world/landmarks/wishingTree/WishingTree';
import reviewDefaults from '../../world/config/xmasTreeReview.json';

/** The orbit controls' surface this page uses. */
interface OrbitImpl { target: THREE.Vector3; update(): void }
type Light = 'dusk' | 'twilight' | 'night' | 'ceremony';
const LIGHT_LIST: Light[] = ['dusk', 'twilight', 'night', 'ceremony'];
interface Sky { label: string; sun: string; sunI: number; sunPos: [number, number, number]; sky: string; ground: string; hemi: number; bg: string; fog: string;
  fogD: number; stars: number; env: number; glow: number; warm: number; pane: number; exposure: number; rim: [string, number]; wishGlow: number }
const SKIES: Record<Light, Sky> = {
  dusk: { label: 'Golden dusk', sun: '#ffb877', sunI: 1.6, sunPos: [-40, 11, -26], sky: '#e3c7cf', ground: '#4a4660', hemi: 1.05, bg: '#c9b2bd', fog: '#c7b3be',
    fogD: 0.011, stars: 0, env: 0.35, glow: 0.6, warm: 0.1, pane: 1.4, exposure: 1.0, rim: ['#ffb070', 0.95], wishGlow: 0.75 },
  twilight: { label: 'Blue twilight', sun: '#8ea4ff', sunI: 0.55, sunPos: [-30, 6, -24], sky: '#5b6fae', ground: '#1b1a2c', hemi: 0.75, bg: '#2e3a68', fog: '#39457a',
    fogD: 0.014, stars: 0.35, env: 0.18, glow: 0.9, warm: 0.24, pane: 2.2, exposure: 1.05, rim: ['#9aa8e0', 0.3], wishGlow: 1.05 },
  night: { label: 'Starry night', sun: '#a9bcff', sunI: 0.3, sunPos: [20, 40, -12], sky: '#22305a', ground: '#07080f', hemi: 0.42, bg: '#060a18', fog: '#0c1426',
    fogD: 0.016, stars: 1, env: 0.07, glow: 1.0, warm: 0.32, pane: 2.8, exposure: 1.12, rim: ['#a0b0e0', 0.15], wishGlow: 1.25 },
  ceremony: { label: 'Closing ceremony', sun: '#a9bcff', sunI: 0.26, sunPos: [20, 40, -12], sky: '#22305a', ground: '#07080f', hemi: 0.38, bg: '#060a18', fog: '#0c1426',
    fogD: 0.016, stars: 1, env: 0.06, glow: 1.0, warm: 0.34, pane: 2.8, exposure: 1.12, rim: ['#a0b0e0', 0.15], wishGlow: 1.35 },
};
const [WX, , WZ] = WISH.worldSlot.position as [number, number, number];
const VIEWS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  full: { pos: [4, 6.5, 33], target: [0, 7.6, 0] },
  eye: { pos: [4.5, 1.6, 16.5], target: [0, 6.2, 0] },
  ornaments: { pos: [1.0, 4.6, 8.2], target: [0.4, 3.8, 3.9] },
  firClose: { pos: [2.2, 1.7, 9.2], target: [0.4, 3.6, 0] },
  ornamentsHigh: { pos: [0.6, 9.6, 5.8], target: [0.2, 9.0, 2.6] },
  base: { pos: [4.0, 1.7, 8.6], target: [0.6, 0.5, 3.4] },
  sign: { pos: [0.3, 1.05, 7.0], target: [0, 0.8, 5.6] },
  top: { pos: [0.8, 15.2, 5.2], target: [0, 16.2, 0] },
  far: { pos: [10, 12, 160], target: [0, 8, 0] },
  wishFull: { pos: [WX - 6, 3.2, WZ + 15], target: [WX, 3.2, WZ] },
  wishEye: { pos: [WX - 2.5, 1.6, WZ + 7.5], target: [WX, 2.6, WZ] },
  wishBoard: { pos: [WX - 1.1, 1.15, WZ + 4.6], target: [WX - 1.5, 0.9, WZ + 2.4] },
  wishRibbons: { pos: [WX - 3.0, 1.7, WZ + 3.6], target: [WX - 1.2, 1.5, WZ + 1.2] },
  both: { pos: [3, 7, 36], target: [6.5, 5.5, 2] },
  bothEye: { pos: [-1, 1.65, 19.5], target: [6.5, 4, 2] },
};
const params = new URLSearchParams(window.location.search);
const pick = <T extends string>(key: string, options: readonly T[], fallback: T): T => {
  const v = params.get(key);
  return v && (options as readonly string[]).includes(v) ? (v as T) : fallback;
};
type Status = 'READY_FOR_REVIEW' | 'approved' | 'replace' | 'rejected';
type Show = 'christmas' | 'wishing' | 'both';
type Review = { christmas: Record<Element, Status>; wishing: Record<WishElement, Status> };
const REVIEW_KEY = 'square-trees-review';
const loadReview = (): Review => {
  let saved: Partial<Review> = {};
  try { saved = JSON.parse(window.localStorage.getItem(REVIEW_KEY) ?? '{}'); } catch { /* private window: defaults */ }
  return { christmas: { ...(reviewDefaults.christmas as Record<Element, Status>), ...saved.christmas },
    wishing: { ...(reviewDefaults.wishing as Record<WishElement, Status>), ...saved.wishing } };
};

interface State {
  light: Light; snow: number; density: Density; twinkle: boolean; wishes: number; tier: 'high' | 'low'; poolLight: boolean; figures: boolean;
  show: Show; hidden: Element[]; wishHidden: WishElement[]; review: Review; message: string;
}
const useXmas = create<State>()(() => ({
  light: pick('light', LIGHT_LIST, 'twilight'),
  snow: params.has('snow') ? Math.max(0, Math.min(1, Number(params.get('snow')))) : 0.55,
  density: pick<Density>('density', ['sparse', 'normal', 'rich'], 'normal'),
  twinkle: params.get('twinkle') !== '0',
  wishes: [0, 50, 200, 500].includes(Number(params.get('wishes'))) ? Number(params.get('wishes')) : 0,
  tier: pick('tier', ['high', 'low'] as const, 'high'),
  poolLight: params.get('pool') !== '0', figures: params.get('figures') !== '0',
  show: pick<Show>('show', ['christmas', 'wishing', 'both'], 'both'), hidden: [], wishHidden: [], review: loadReview(), message: '',
}));

const rt = { tree: null as XmasTree | null, wish: null as WishingTree | null, lib: null as VegLibrary | null, field: null as VegetationField | null, ceremonyAt: null as number | null,
  clock: 0, ready: false, gl: null as THREE.WebGLRenderer | null, controls: null as OrbitImpl | null, camera: null as THREE.Camera | null };

function Stars({ amount }: { amount: number }) {
  const geometry = useMemo(() => {
    const r = rng(4242), pts: number[] = [];
    for (let i = 0; i < 2000; i++) {
      const th = r() * Math.PI * 2, y = 0.08 + r() * 0.92, rr = Math.sqrt(1 - y * y);
      pts.push(Math.cos(th) * rr * 400, y * 400, Math.sin(th) * rr * 400);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }, []);
  if (!amount) return null;
  return <points geometry={geometry}><pointsMaterial color="#ffffff" size={1.4} sizeAttenuation={false} transparent opacity={0.85 * amount} fog={false} /></points>;
}

function Lighting() {
  const s = useXmas();
  const l = SKIES[s.light];
  const { scene, gl } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => { env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  useEffect(() => {
    scene.environmentIntensity = l.env;
    scene.background = new THREE.Color(l.bg);
    scene.fog = new THREE.FogExp2(l.fog, l.fogD);
    gl.toneMappingExposure = l.exposure;
    vegUniforms.uSunDir.value.set(...l.sunPos).normalize();
    vegUniforms.uSunColor.value.set(l.rim[0]).multiplyScalar(l.rim[1]);
    vegUniforms.uLanternColor.value.set('#ffb066');
    lightUniforms.uIntensity.value = l.glow;
    craftUniforms.uWarm.value = l.warm;
    craftUniforms.uPaneGlow.value = l.pane;
    rt.tree?.applyFakeGlow(l.glow * 1.1);
  }, [l, scene, gl]);
  const src = XMAS.lightSource;
  return (
    <>
      <hemisphereLight args={[l.sky, l.ground, l.hemi]} />
      <directionalLight position={l.sunPos} intensity={l.sunI} color={l.sun} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={24} shadow-camera-bottom={-24} shadow-camera-far={200}
        shadow-bias={-0.0005} shadow-normalBias={0.04} />
      {/* the one optional pool light (data in xmasTree.json): always mounted so the light count never changes */}
      <pointLight position={src.position as [number, number, number]} color={src.color} intensity={s.poolLight ? src.intensity * l.glow : 0}
        distance={src.distance} decay={src.decay} />
      <Stars amount={l.stars} />
    </>
  );
}

/** Snowy ground, the paved square (C-final outline 18.5 x 19.5 m), a snow ring round the tree, the stage block, figures. */
/** The shared material library needs the renderer before any material is made: set it up before the scene renders. */
function Setup({ children }: { children: React.ReactNode }) {
  const gl = useThree((s) => s.gl);
  useMemo(() => { initLibraryTextures(gl); initHouseLoaders(gl); }, [gl]); // the town's ground maps come through the house loaders
  return <>{children}</>;
}

function Square() {
  const figures = useXmas((s) => s.figures);
  const paving = useMemo(() => createTownMaterial('slate-cleft', { override: { brightness: 1.4 } }), []);
  const timber = useMemo(() => createTownMaterial('deodar-aged'), []);
  const figure = useMemo(() => figureMesh(), []);
  const [sx, , sz] = XMAS.stage.position as [number, number, number];
  const [w, h, d] = XMAS.stage.size;
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[600, 600]} /><meshStandardMaterial color="#dfe5ee" roughness={0.92} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 1.5]} receiveShadow material={paving}><planeGeometry args={[18.5 + 10, 19.5 + 4]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} receiveShadow><ringGeometry args={[2.9, 5.4, 64]} /><meshStandardMaterial color="#e9eef5" roughness={0.9} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[WX, 0.02, WZ]} receiveShadow><circleGeometry args={[4.2, 48]} /><meshStandardMaterial color="#e9eef5" roughness={0.9} /></mesh>
      <mesh position={[sx, h / 2, sz]} castShadow receiveShadow material={timber}><boxGeometry args={[w, h, d]} /></mesh>
      <mesh position={[sx, h + 2.2, sz - d / 2 + 0.15]} castShadow material={timber}><boxGeometry args={[w, 4.4, 0.3]} /></mesh>
      {figures && <primitive object={figure} />}
    </>
  );
}

/** Twelve 1.7 m figures on the ritual's visitor ring: one instanced, vertex-coloured mesh (one draw call). */
function figureMesh(): THREE.InstancedMesh {
  const parts: [THREE.BufferGeometry, string][] = [
    [new THREE.CapsuleGeometry(0.21, 0.9, 4, 10).translate(0, 0.78, 0), '#7a2630'],
    [new THREE.SphereGeometry(0.24, 10, 6).scale(1.2, 0.45, 1.05).translate(0, 1.27, 0), '#d8cfc0'],
    [new THREE.SphereGeometry(0.12, 12, 8).translate(0, 1.52, 0), '#b07a58'],
    [new THREE.CylinderGeometry(0.115, 0.125, 0.1, 12).translate(0, 1.65, 0), '#d9d2c4'],
    [new THREE.CylinderGeometry(0.127, 0.127, 0.03, 12).translate(0, 1.62, 0), '#2f5d3a'],
  ];
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  for (const [g, hex] of parts) {
    const o = pos.length / 3; c.set(hex);
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); }
    for (let i = 0; i < g.index!.count; i++) idx.push(g.index!.getX(i) + o);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const spots = [...visitorSpots(12, RING, 2.8), ...visitorSpots(6, WISH.visitorRing, 3.2).map(([x, y, z]) => [x + WX, y, z + WZ] as const)]
    .filter(([x, , z]) => Math.hypot(x - WX, z - WZ) > WISH.visitorRing - 0.2 || Math.hypot(x, z) < RING + 0.5)
    .filter(([x, , z]) => !(Math.abs(x - XMAS.stage.position[0]) < XMAS.stage.size[0] / 2 + 0.4 && Math.abs(z - XMAS.stage.position[2]) < XMAS.stage.size[2] / 2 + 0.4));
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), spots.length);
  const o = new THREE.Object3D(), tint = new THREE.Color();
  const shawls = ['#ffffff', '#c8d4ff', '#ffe0c0', '#d0ffd8', '#ffffff', '#ffd0dc'];
  spots.forEach((p, i) => {
    const near = Math.hypot(p[0] - WX, p[2] - WZ) < WISH.visitorRing + 0.3 ? [WX, WZ] : [0, 0];
    o.position.set(p[0], 0, p[2]); o.rotation.y = Math.atan2(near[0] - p[0], near[1] - p[2]); o.scale.setScalar(0.94 + (i % 4) * 0.035); o.updateMatrix();
    m.setMatrixAt(i, o.matrix); m.setColorAt(i, tint.set(shawls[i % shawls.length]));
  });
  m.castShadow = true;
  m.name = 'figures';
  return m;
}

function Tree() {
  const { gl, scene, camera, size } = useThree();
  const s = useXmas();
  const [lib, setLib] = useState<VegLibrary | null>(null);
  useEffect(() => { rt.gl = gl; rt.camera = camera; }, [gl, camera]);
  useEffect(() => {
    let alive = true;
    const backdrop = Object.keys(VEG_CATALOGUE.species).filter((k) => ['silverfir', 'deodar'].includes(k));
    loadVegetation(gl, ['xmasfir', 'wishcherry', ...backdrop]).then((l) => { if (alive) { rt.lib = l; setLib(l); } else l.dispose(); });
    return () => { alive = false; };
  }, [gl]);
  useEffect(() => {
    if (!lib) return;
    const tree = new XmasTree(lib, { density: useXmas.getState().density, tier: s.tier });
    rt.tree = tree;
    scene.add(tree.group);
    const wish = new WishingTree(lib);
    wish.group.position.set(WX, 0, WZ);
    wish.group.rotation.y = WISH.worldSlot.facing;
    rt.wish = wish;
    scene.add(wish.group);
    // a misty ring of firs and deodars behind the square (the vegetation library, billboards when far)
    const r = rng(17), placements: Placement[] = [];
    const ids = ['silverfir_mature', 'silverfir_tall', 'deodar_mature_a', 'deodar_mature_b', 'silverfir_mature'];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + r() * 0.15, d = 34 + r() * 22;
      if (Math.abs(Math.sin(a)) > 0.8 && Math.sin(a) > 0) continue; // keep the view from the front open
      placements.push({ item: ids[i % ids.length], x: Math.cos(a) * d, z: Math.sin(a) * d - 6, rot: r() * 6.3, scale: 0.85 + r() * 0.3 });
    }
    // &backdrop=0 measures the trees alone
    const field = new VegetationField(lib, params.get('backdrop') === '0' ? [] : placements, { shadows: false, onFar: (id) => lib.ensureBaked(gl, id) });
    rt.field = field;
    scene.add(field.root);
    tree.applyFakeGlow(SKIES[useXmas.getState().light].glow * 1.1);
    wish.setWishes(useXmas.getState().wishes);
    rt.ready = true;
    return () => {
      scene.remove(tree.group, wish.group, field.root); tree.dispose(); wish.dispose(); field.dispose();
      rt.tree = null; rt.wish = null; rt.field = null; rt.ready = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib, scene, gl, s.tier]);
  useEffect(() => { vegUniforms.uSnow.value = s.snow; }, [s.snow]);
  useEffect(() => { rt.tree?.setDensity(s.density); }, [s.density]);
  useEffect(() => { lightUniforms.uTwinkle.value = s.twinkle ? 1 : 0; }, [s.twinkle]);
  useEffect(() => { rt.tree?.setHidden(s.hidden); }, [s.hidden]);
  useEffect(() => { rt.wish?.setHidden(s.wishHidden); }, [s.wishHidden]);
  useEffect(() => { rt.wish?.setWishes(s.wishes); }, [s.wishes]);
  useEffect(() => {
    if (rt.tree) rt.tree.group.visible = s.show !== 'wishing';
    if (rt.wish) rt.wish.group.visible = s.show !== 'christmas';
  }, [s.show, lib]);
  useEffect(() => {
    if (s.light === 'ceremony') { rt.ceremonyAt = rt.clock + 0.3; treeBus.emit('closing.glow', { at: rt.ceremonyAt, active: true }); }
    else if (rt.ceremonyAt !== null) { rt.ceremonyAt = null; treeBus.emit('closing.glow', { at: rt.clock, active: false }); }
  }, [s.light]);
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    lightUniforms.uPx.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(persp.fov) / 2));
  }, [size, gl, camera]);
  useFrame((state) => {
    rt.clock = state.clock.elapsedTime;
    rt.tree?.update(state.camera, gl, rt.clock, rt.ceremonyAt);
    rt.wish?.update(state.camera, gl, rt.clock, rt.ceremonyAt);
    rt.field?.update(state.camera.position);
  });
  return null;
}

/** The visitor's wish, the ritual's way, on the wishing tree: the visitor stands at wishing_tree.arrival with a ribbon;
 * the tie-here step ties it at the nearest free reachable bough, then the light-flower drifts up and blooms
 * (events wish.tie and wish.bloom on the tree bus). Quick travel can do the same with treeBus.emit('ritual.tieHere'). */
function makeMyWish(text: string) {
  const wish = rt.wish;
  if (!wish) return;
  const w = makeWish(cleanWish(text) || 'A warm winter for everyone', false);
  const arrival = wish.anchors().find((a) => a.id === 'wishing_tree.arrival')!;
  const { flower } = wish.tieHere(arrival.position, w.text);
  useXmas.setState({ message: `Tied: "${w.text}" · ${privacyTag(w)}` });
  const [fx, fy, fz] = flower;
  const dx = fx - WX, dz = fz - WZ, len = Math.hypot(dx, dz) || 1;
  setView({ pos: [fx + (dx / len) * 3.4, fy + 0.5, fz + (dz / len) * 3.4], target: [fx, fy, fz] });
}

function setView(v: { pos: [number, number, number]; target: [number, number, number] } | string) {
  const view = typeof v === 'string' ? VIEWS[v] : v;
  if (!view || !rt.camera) return;
  rt.camera.position.set(...view.pos);
  rt.controls?.target.set(...view.target);
  rt.controls?.update();
}

function Controls() {
  const ref = useRef<OrbitImpl | null>(null);
  useEffect(() => { rt.controls = ref.current; const v = params.get('view'); if (v) setView(v); }, []);
  return <OrbitControls ref={ref as never} makeDefault target={VIEWS.full.target} minDistance={0.3} maxDistance={400} maxPolarAngle={Math.PI * 0.495} />;
}

const btn = (on: boolean): React.CSSProperties => ({ padding: '3px 8px', margin: '2px 3px 2px 0', borderRadius: 4, border: '1px solid #8a7a66', cursor: 'pointer',
  background: on ? '#d9a54a' : '#2a2520', color: on ? '#1a140c' : '#efe6d6', font: '12px sans-serif' });
const STATUS_COLOUR: Record<Status, string> = { READY_FOR_REVIEW: '#bbb', approved: '#8fd18f', replace: '#e8c070', rejected: '#e88080' };

function Panel() {
  const s = useXmas();
  const [text, setText] = useState('');
  const set = (p: Partial<State>) => useXmas.setState(p);
  const review = (tree: keyof Review, el: string, st: Status) => {
    const next = { ...s.review, [tree]: { ...s.review[tree], [el]: st } } as Review;
    try { window.localStorage.setItem(REVIEW_KEY, JSON.stringify(next)); } catch { /* not saved in a private window */ }
    set({ review: next, message: `${tree} ${el}: ${st} (saved in this browser; "Export review" copies the JSON)` });
  };
  if (params.get('panel') === '0') return null;
  const row = (label: string, children: React.ReactNode) => (
    <div style={{ marginBottom: 6 }}><div style={{ opacity: 0.7, fontSize: 11 }}>{label}</div>{children}</div>);
  return (
    <div data-testid="xmas-panel" style={{ position: 'fixed', right: 10, top: 10, width: 330, maxHeight: '94vh', overflowY: 'auto', padding: 10, background: '#16120ecc',
      color: '#efe6d6', font: '12px sans-serif', borderRadius: 8 }}>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>The square's trees (preview)</div>
      {row('Show', (['christmas', 'wishing', 'both'] as Show[]).map((v) => <button key={v} style={btn(s.show === v)} onClick={() => {
        set({ show: v }); setView(v === 'christmas' ? 'full' : v === 'wishing' ? 'wishFull' : 'both');
      }}>{v === 'christmas' ? 'Christmas tree' : v === 'wishing' ? 'Wishing tree' : 'Both in the square'}</button>))}
      {row('Light', LIGHT_LIST.map((l) => <button key={l} style={btn(s.light === l)} onClick={() => set({ light: l })}>{SKIES[l].label}</button>))}
      {row(`Snow ${s.snow.toFixed(2)}`, <input type="range" min={0} max={1} step={0.05} value={s.snow} style={{ width: '100%' }} onChange={(e) => set({ snow: Number(e.target.value) })} />)}
      {row('Ornaments', (['sparse', 'normal', 'rich'] as Density[]).map((d) => <button key={d} style={btn(s.density === d)} onClick={() => set({ density: d })}>{d} ({XMAS.ornaments.density[d]})</button>))}
      {row('Lights', <>
        <button style={btn(s.twinkle)} onClick={() => set({ twinkle: !s.twinkle })}>Twinkle {s.twinkle ? 'on' : 'off'}</button>
        <button style={btn(s.poolLight)} onClick={() => set({ poolLight: !s.poolLight })}>Pool light {s.poolLight ? 'on' : 'off'}</button>
        <button style={btn(s.tier === 'low')} onClick={() => set({ tier: s.tier === 'high' ? 'low' : 'high' })}>Tier: {s.tier}</button>
      </>)}
      {row('Wishes on the wishing tree', [0, 50, 200, 500].map((n) => <button key={n} style={btn(s.wishes === n)} onClick={() => set({ wishes: n })}>{n}</button>))}
      {row('Make a wish', <form onSubmit={(e) => { e.preventDefault(); makeMyWish(text); setText(''); }}>
        <input value={text} maxLength={WISH_MAX} placeholder="Write your wish (private)" onChange={(e) => setText(e.target.value)}
          style={{ width: 200, padding: 3, background: '#2a2520', color: '#efe6d6', border: '1px solid #8a7a66', borderRadius: 4, fontFamily: 'inherit' }} />
        <button type="submit" style={btn(false)}>Tie it</button>
      </form>)}
      {row('Ceremony', <button style={btn(s.light === 'ceremony')} onClick={() => set({ light: s.light === 'ceremony' ? 'night' : 'ceremony' })}>
        {s.light === 'ceremony' ? 'End closing ceremony' : 'Closing ceremony'}</button>)}
      {row('Camera', Object.keys(VIEWS).map((v) => <button key={v} style={btn(false)} onClick={() => setView(v)}>{v}</button>))}
      {([['christmas', XMAS.elements, 'hidden'], ['wishing', WISH.elements, 'wishHidden']] as const).map(([tree, els, key]) => (
        <div key={tree}>{row(`Review: ${tree === 'christmas' ? 'Christmas tree' : 'Wishing tree'}`, (els as readonly string[]).map((el) => {
          const hidden = s[key] as string[], status = (s.review[tree] as Record<string, Status>)[el];
          return (
            <div key={el} style={{ display: 'flex', alignItems: 'center', gap: 2, margin: '2px 0' }}>
              <label style={{ width: 82 }}><input type="checkbox" checked={!hidden.includes(el)}
                onChange={() => set({ [key]: hidden.includes(el) ? hidden.filter((h) => h !== el) : [...hidden, el] } as Partial<State>)} /> {el}</label>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: STATUS_COLOUR[status], display: 'inline-block', marginRight: 4 }} title={status} />
              {(['approved', 'replace', 'rejected'] as Status[]).map((st) => (
                <button key={st} style={{ ...btn(status === st), padding: '1px 5px' }} onClick={() => review(tree, el, st)}>
                  {st === 'approved' ? 'Approve' : st === 'replace' ? 'Replace' : 'Reject'}</button>))}
            </div>);
        }))}</div>))}
      <button style={btn(false)} onClick={() => {
        const json = JSON.stringify({ ...s.review, savedOn: new Date().toISOString().slice(0, 10) }, null, 2);
        void navigator.clipboard?.writeText(json).catch(() => undefined);
        set({ message: `Review JSON (copied):\n${json}` });
      }}>Export review</button>
      <pre style={{ whiteSpace: 'pre-wrap', margin: '6px 0 0', color: '#e8d6b0' }}>{s.message}</pre>
    </div>
  );
}

function Overlay() {
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = rt.tree, s = useXmas.getState();
      if (!ref.current) return;
      ref.current.textContent = `${SKIES[s.light].label} · LOD ${t?.lod ?? '-'} · ${stats.fps.toFixed(0)} fps · ${stats.calls} draw calls · ${(stats.triangles / 1000).toFixed(0)}k tris`
        + ` · lights ${stats.lights} · wishes ${s.wishes} · show ${s.show} · ornaments ${t?.counts.ornaments ?? 0} · GPU ~${stats.gpuMB.toFixed(1)} MB`;
    }, 500);
    return () => window.clearInterval(id);
  }, []);
  return <pre ref={ref} data-testid="xmas-stats" style={{ position: 'fixed', left: 10, bottom: 10, margin: 0, padding: '5px 9px', background: '#000a', color: '#e8e2d4',
    font: '12px monospace', borderRadius: 6, pointerEvents: 'none' }} />;
}

declare global { interface Window { __xmas?: unknown } }
window.__xmas = {
  state: () => useXmas.getState(),
  set: (p: Partial<State>) => useXmas.setState(p),
  view: (v: string) => setView(v),
  stats: () => ({ ...stats, lod: rt.tree?.lod, wishLod: rt.wish?.lod, ready: rt.ready, ornaments: rt.tree?.counts }),
  ready: () => rt.ready,
  wish: (text: string) => makeMyWish(text),
  clock: () => rt.clock,
  /** The carved sign, painted with Kalam, as a JPEG data URL (the capture tool bakes it to the shipped texture). */
  signJpeg: async (lines: string[]) => (await paintSign(lines)).toDataURL('image/jpeg', 0.9),
  anchors: () => rt.wish?.anchors(),
  tieHere: (visitor: [number, number, number], text = '') => treeBus.emit('ritual.tieHere', { visitor, text }),
  capture: () => { const gl = rt.gl; if (!gl) return ''; return gl.domElement.toDataURL('image/jpeg', 0.92); },
};

export default function XmasTreePage() {
  useEffect(() => { document.title = 'Wishing Tree preview · Himalayan Town (dev)'; }, []);
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#0b0f1c' }}>
      <Canvas shadows camera={{ position: VIEWS.full.pos, fov: 45, near: 0.1, far: 1500 }} gl={{ antialias: true, preserveDrawingBuffer: true }} dpr={[1, 1.5]}>
        <Setup>
          <Lighting />
          <Square />
          <Tree />
          <Controls />
          <StatsProbe />
        </Setup>
      </Canvas>
      <Panel />
      <Overlay />
    </div>
  );
}
