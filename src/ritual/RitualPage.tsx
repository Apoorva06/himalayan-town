/**
 * Developer-only proof of concept for the town wishing ritual (/?ritual=1 on the dev server; absent from
 * production builds). Three views: the still spring's reflection, the wishing fir with ribbons and light
 * flowers, and the closing ceremony. URL options: &view=reflection|tree &tier=high|low &light=dusk|lantern|night &wishes=N
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { BLOOM_SECONDS, chooseTier, defaultFir, dist, makeWish, placeWishes, rng, visitorSpots, type Tier, type Vec3, type WishSlot } from './logic';
import { createWishLayer, MAX_WISHES, wishUniforms } from './wishes';
import { drawRibbon, createRibbonMesh, loadHandwriting } from './ribbon';
import { FirStandIn } from './FirStandIn';
import { Avatar, LIGHTS, Lighting, stats, StatsProbe, type LightName } from './scene';

type View = 'reflection' | 'tree';
const params = new URLSearchParams(window.location.search);
const TREE = defaultFir();
const TREE_H = TREE.tiers[TREE.tiers.length - 1].y0 + TREE.tiers[TREE.tiers.length - 1].height;
wishUniforms.uTreeH.value = TREE_H;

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

/** Per-frame ritual state, kept out of React. */
const ritual = {
  phase: 'idle' as 'idle' | 'carrying' | 'walking' | 'tying' | 'tied',
  phaseStart: 0,
  mySlot: null as WishSlot | null,
  myBirth: 1e9,
  ceremony: false,
  births: [] as number[],
};
const birthRng = rng(42);

// ---------------------------------------------------------------- reflection view

function Rocks({ count, radius, seed, seat }: { count: number; radius: number; seed: number; seat?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current!, r = rng(seed), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r() * 0.3;
      const rad = radius + (r() - 0.5) * (seat ? 0.3 : 0.25);
      o.position.set(Math.cos(a) * rad, seat ? 0.12 : 0.02, Math.sin(a) * rad);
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

function Water({ tier }: { tier: Tier }) {
  const size = useThree((s) => s.size);
  const reflector = useMemo(() => {
    if (tier !== 'high') return null;
    const r = new Reflector(new THREE.CircleGeometry(2.3, 64), {
      color: 0x7d8c8c, textureWidth: Math.round(size.width * 0.75), textureHeight: Math.round(size.height * 0.75), clipBias: 0.003,
    });
    r.rotation.x = -Math.PI / 2;
    r.position.y = -0.05;
    return r;
  }, [tier, size.width, size.height]);
  useEffect(() => {
    if (!reflector) return;
    reflectionTargets = () => [reflector.getRenderTarget()];
    return () => { reflectionTargets = () => []; reflector.getRenderTarget().dispose(); reflector.dispose(); };
  }, [reflector]);
  if (reflector) {
    return (
      <>
        <primitive object={reflector} />
        {/* the spring's depth: a faint green-dark tint over the mirror */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.045}>
          <circleGeometry args={[2.3, 64]} />
          <meshBasicMaterial color="#0d2a26" transparent opacity={0.28} depthWrite={false} />
        </mesh>
      </>
    );
  }
  // Low tier: no second render. A stylised reflection: the avatar mirrored under a translucent surface,
  // and the sky colour showing through where nothing is reflected.
  return (
    <>
      <group position={[0, -0.05, 2.75]} scale={[1, -1, 1]} rotation-y={Math.PI}><Avatar ghost /></group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.05}>
        <circleGeometry args={[2.3, 48]} />
        <meshStandardMaterial color="#1c3a3a" transparent opacity={0.62} roughness={0.08} metalness={0.3} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-2.6}><circleGeometry args={[2.3, 24]} /><meshBasicMaterial color="#0a1414" /></mesh>
    </>
  );
}
let reflectionTargets: () => THREE.WebGLRenderTarget[] = () => [];

function Ground({ inner, outer, colour }: { inner: number; outer: number; colour: string }) {
  const geo = useMemo(() => {
    const g = new THREE.RingGeometry(inner, outer, 64, 8);
    const p = g.getAttribute('position'), r = rng(5), cols: number[] = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { c.set(colour).offsetHSL((r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.06); cols.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return g;
  }, [inner, outer, colour]);
  return <mesh geometry={geo} rotation-x={-Math.PI / 2}><meshStandardMaterial vertexColors roughness={1} /></mesh>;
}

const SMALL_FIR = { ...TREE, tiers: TREE.tiers.map((t) => ({ ...t })) };
function ReflectionView({ tier }: { tier: Tier }) {
  const trees = useMemo(() => {
    const r = rng(21), out: [number, number, number, number][] = [];
    for (let i = 0; i < 7; i++) { const a = -0.4 + i * 0.55 + r() * 0.2; const d = 7 + r() * 5; out.push([Math.cos(a) * d, 0, Math.sin(a) * d + 2, 0.45 + r() * 0.25]); }
    return out;
  }, []);
  return (
    <>
      <Ground inner={2.2} outer={40} colour="#2c3a26" />
      <Water tier={tier} />
      <Rocks count={18} radius={2.45} seed={3} />
      <Rocks count={4} radius={3.5} seed={8} seat />
      <group position={[0, 0, 2.75]} rotation-y={Math.PI}><Avatar /></group>
      {trees.map(([x, y, z, s], i) => <group key={i} position={[x, y, z]} scale={s}><FirStandIn shape={SMALL_FIR} /></group>)}
    </>
  );
}

// ---------------------------------------------------------------- wishing tree view

const PLAYER_ANGLE = 0.75, PLAYER_R = 6.6, TIE_R = 5.75;
const playerAt = (r: number): Vec3 => [Math.cos(PLAYER_ANGLE) * r, 0, Math.sin(PLAYER_ANGLE) * r];

function Visitors() {
  const spots = useMemo(() => visitorSpots(22).filter((p) => dist(p, playerAt(PLAYER_R)) > 1.4).slice(0, 16), []);
  const body = useRef<THREE.InstancedMesh>(null), head = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color(), shawls = ['#5c2a2a', '#2f4a3a', '#6b5a48', '#3b3f5c', '#8a3b2e', '#d8cfc0'];
    spots.forEach((p, i) => {
      o.position.set(p[0], 0.82, p[2]); o.updateMatrix(); body.current!.setMatrixAt(i, o.matrix);
      body.current!.setColorAt(i, c.set(shawls[i % shawls.length]));
      o.position.y = 1.58; o.updateMatrix(); head.current!.setMatrixAt(i, o.matrix);
    });
  }, [spots]);
  return (
    <>
      <instancedMesh ref={body} args={[undefined, undefined, spots.length]}><capsuleGeometry args={[0.21, 0.95, 4, 10]} /><meshStandardMaterial roughness={0.95} /></instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, spots.length]}><sphereGeometry args={[0.13, 12, 10]} /><meshStandardMaterial color="#a8775a" /></instancedMesh>
    </>
  );
}

interface TreeProps { count: number; added: number; ribbonCanvas: HTMLCanvasElement; ribbonVersion: number; onPhase: (p: string) => void }

function TreeView({ count, added, ribbonCanvas, ribbonVersion, onPhase }: TreeProps) {
  const layer = useMemo(() => createWishLayer(), []);
  useEffect(() => () => layer.dispose(), [layer]);
  const clock = useThree((s) => s.clock);
  const total = Math.min(count + added, MAX_WISHES - 1);
  const placed = useMemo(() => placeWishes(total, TREE), [total]);

  const { mesh: myRibbon, texture } = useMemo(() => createRibbonMesh(ribbonCanvas), [ribbonCanvas]);
  useEffect(() => { texture.needsUpdate = true; }, [texture, ribbonVersion]);
  const hand = useRef<THREE.Object3D | null>(null);
  const avatar = useRef<THREE.Group>(null);

  const refresh = () => {
    // presets start already bloomed (tied earlier in the evening); "make a wish" adds one blooming now
    const now = clock.elapsedTime, b = ritual.births;
    if (b.length > count && added === 0) b.length = 0;
    for (let i = b.length; i < total; i++) b.push(i < count ? now - BLOOM_SECONDS - 0.5 - birthRng() * 60 : now);
    b.length = total;
    const slots = [...placed.slots];
    const births = [...b];
    let own = -1;
    if (ritual.mySlot && (ritual.phase === 'tied' || ritual.phase === 'tying')) { own = slots.length; slots.push(ritual.mySlot); births.push(ritual.myBirth); }
    layer.set(slots, births, own);
  };
  useEffect(refresh); // after every React change (count, added)

  const from = new THREE.Vector3(), to = new THREE.Vector3(), tmp = new THREE.Vector3();
  useFrame((state) => {
    const t = state.clock.elapsedTime, a = avatar.current;
    if (!a || !hand.current) return;
    wishUniforms.uCeremony.value = ritual.ceremony ? (wishUniforms.uCeremony.value < 0 ? t : wishUniforms.uCeremony.value) : -1;
    const since = t - ritual.phaseStart;
    if (ritual.phase === 'walking') {
      const k = Math.min(1, since / 1.4);
      a.position.set(...playerAt(PLAYER_R + (TIE_R - PLAYER_R) * k * k * (3 - 2 * k)));
      if (k >= 1) {
        // the free bough within reach, nearest the visitor
        const candidates = placeWishes(60, TREE, { minY: 1.0, maxY: 2.3, seed: 99 }).slots;
        const free = candidates.filter((c) => placed.slots.every((s) => dist(s.position, c.position) >= placed.spacing));
        const pool = free.length ? free : candidates;
        ritual.mySlot = pool.reduce((best, c) => (dist(c.position, playerAt(TIE_R)) < dist(best.position, playerAt(TIE_R)) ? c : best));
        ritual.phase = 'tying'; ritual.phaseStart = t; ritual.myBirth = t + 1.0;
        onPhase('tying'); refresh();
      }
    }
    if (ritual.phase === 'carrying' || ritual.phase === 'walking') {
      hand.current.getWorldPosition(tmp);
      myRibbon.position.copy(tmp); myRibbon.rotation.set(0, -PLAYER_ANGLE - Math.PI / 2, 0); myRibbon.visible = true;
    } else if (ritual.phase === 'tying' && ritual.mySlot) {
      const k = Math.min(1, since / 1.0);
      hand.current.getWorldPosition(from); to.set(...ritual.mySlot.position);
      myRibbon.position.lerpVectors(from, to, k * k * (3 - 2 * k)); myRibbon.position.y += Math.sin(k * Math.PI) * 0.25;
      myRibbon.rotation.y = Math.atan2(ritual.mySlot.normal[0], ritual.mySlot.normal[2]);
      if (k >= 1) { ritual.phase = 'tied'; onPhase('tied'); }
    } else if (ritual.phase === 'tied' && ritual.mySlot) {
      myRibbon.position.set(...ritual.mySlot.position);
      myRibbon.rotation.z = Math.sin(t * 1.3) * 0.04;
    } else myRibbon.visible = false;
  });

  return (
    <>
      <Ground inner={0} outer={45} colour="#5d5850" />
      {/* the reserved visitor ring around the tree (6 m): space for many people to tie wishes at once */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.01}><ringGeometry args={[5.95, 6.05, 96]} /><meshBasicMaterial color="#c99a5a" transparent opacity={0.35} /></mesh>
      <FirStandIn shape={TREE} />
      <primitive object={layer.group} />
      <primitive object={myRibbon} />
      <group ref={avatar} position={playerAt(PLAYER_R)} rotation-y={-PLAYER_ANGLE - Math.PI / 2}><Avatar handRef={hand} /></group>
      <Visitors />
    </>
  );
}

// ---------------------------------------------------------------- page

function CameraRig({ view, preset }: { view: View; preset: number }) {
  const { camera } = useThree();
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  useEffect(() => {
    const presets: Record<View, [Vec3, Vec3][]> = {
      reflection: [[[0.2, 1.25, -4.3], [0, 0.15, 1.4]], [[0.45, 2.35, 4.4], [0, -0.4, 0.4]]],
      tree: [[[15, 4.5, 15], [0, 5.5, 0]], [[7.6, 2.3, 3.4], [3.7, 1.7, 3.3]], [[24, 3, 4], [0, 7, 0]]],
    };
    const [pos, target] = presets[view][preset % presets[view].length];
    camera.position.set(...pos);
    if (controls) { controls.target.set(...target); controls.update(); } else camera.lookAt(...target);
  }, [camera, controls, view, preset]);
  return null;
}

export default function RitualPage() {
  const detected = useMemo(() => detectTier(), []);
  const [tier, setTier] = useState<Tier>(detected.tier);
  const [view, setView] = useState<View>((params.get('view') as View) === 'reflection' ? 'reflection' : 'tree');
  const [light, setLight] = useState<LightName>((params.get('light') as LightName) in LIGHTS ? (params.get('light') as LightName) : 'lantern');
  const [count, setCount] = useState(Number(params.get('wishes') ?? 50));
  const [added, setAdded] = useState(0);
  const [preset, setPreset] = useState(0);
  const [text, setText] = useState('');
  const [share, setShare] = useState(false);
  const [phase, setPhase] = useState('idle');
  const [ceremony, setCeremony] = useState(false);
  const [ribbonVersion, setRibbonVersion] = useState(0);
  const ribbonCanvas = useMemo(() => document.createElement('canvas'), []);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const statsRef = useRef<HTMLPreElement>(null);

  useEffect(() => { document.title = 'Wishing ritual POC'; }, []);
  useEffect(() => {
    let alive = true;
    loadHandwriting().then(() => {
      if (!alive) return;
      drawRibbon(ribbonCanvas, makeWish(text).text);
      const p = previewRef.current;
      if (p) { p.width = ribbonCanvas.width; p.height = ribbonCanvas.height; p.getContext('2d')!.drawImage(ribbonCanvas, 0, 0); }
      setRibbonVersion((v) => v + 1);
    });
    return () => { alive = false; };
  }, [text, ribbonCanvas]);
  useEffect(() => { ritual.ceremony = ceremony; }, [ceremony]);
  useEffect(() => {
    const id = setInterval(() => {
      if (!statsRef.current) return;
      statsRef.current.textContent = `${stats.fps.toFixed(0)} fps  ${stats.frameMs.toFixed(1)} ms\n${stats.calls} draw calls  ${(stats.triangles / 1000).toFixed(1)}k tris\n` +
        `lights ${stats.lights}  GPU ~${stats.gpuMB.toFixed(1)} MB (est.)\ntier ${tier}  wishes ${view === 'tree' ? Math.min(count + added, MAX_WISHES - 1) : 0}`;
    }, 500);
    return () => clearInterval(id);
  }, [tier, count, added, view]);

  // automation hooks for tools/ritual/capture.mjs
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__ritual = {
      stats: () => ({ ...stats }), setCount: (n: number) => { setAdded(0); setCount(n); }, setLight, setView, setPreset,
      setCeremony, makeWish: () => setAdded((a) => a + 1), setText,
      carry: () => { ritual.phase = 'carrying'; setPhase('carrying'); },
      tie: () => { ritual.phase = 'walking'; ritual.phaseStart = clockNow(); setPhase('walking'); },
      renderer: detected.renderer,
    };
  }, [detected.renderer]);

  const lanternPositions: [number, number, number][] = view === 'tree'
    ? [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * 1.047 + 0.3) * 10.5, 2.3, Math.sin(i * 1.047 + 0.3) * 10.5])
    : [[-2.8, 2.2, 3.6], [3.2, 2.2, -1.5]];

  const button = (label: string, on: boolean, act: () => void, disabled = false) => (
    <button key={label} onClick={act} disabled={disabled} style={{ ...btn, ...(on ? btnOn : {}) }}>{label}</button>
  );

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0b0f18', fontFamily: 'system-ui, sans-serif' }}>
      <Canvas key={tier} dpr={tier === 'high' ? [1, 2] : 0.75} gl={{ antialias: tier === 'high', powerPreference: 'high-performance' }}
        camera={{ fov: 45, near: 0.1, far: 400 }}>
        <Lighting name={light} lanterns={lanternPositions} />
        <OrbitControls makeDefault enableDamping maxPolarAngle={Math.PI * 0.495} />
        <CameraRig view={view} preset={preset} />
        <StatsProbe targets={() => reflectionTargets()} />
        {view === 'reflection'
          ? <ReflectionView tier={tier} />
          : <TreeView count={count} added={added} ribbonCanvas={ribbonCanvas} ribbonVersion={ribbonVersion} onPhase={setPhase} />}
        <ClockSync />
      </Canvas>

      <div style={panel}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Wishing ritual · proof of concept</div>
        <Row label="View">{[['tree', 'Wishing tree'], ['reflection', 'Spring reflection']].map(([v, l]) => button(l, view === v, () => { setView(v as View); setPreset(0); }))}</Row>
        <Row label="Light">{(Object.keys(LIGHTS) as LightName[]).map((l) => button(LIGHTS[l].label, light === l, () => setLight(l)))}</Row>
        <Row label="Tier">{(['high', 'low'] as Tier[]).map((t) => button(t === 'high' ? 'High (planar reflection)' : 'Low (stylised)', tier === t, () => setTier(t)))}</Row>
        <Row label="Camera">{button('Next view', false, () => setPreset((p) => p + 1))}</Row>
        {view === 'tree' && (
          <>
            <Row label="Wishes">{[0, 50, 200, 500].map((n) => button(String(n), count === n && added === 0, () => { setAdded(0); setCount(n); }))}
              {button('+ Make a wish', false, () => setAdded((a) => a + 1))}</Row>
            <Row label="Ceremony">{button(ceremony ? 'End closing ceremony' : 'Closing ceremony: all wishes glow', ceremony, () => setCeremony((c) => !c))}</Row>
            <div style={{ marginTop: 8, borderTop: '1px solid #ffffff22', paddingTop: 8 }}>
              <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 4 }}>Your wish · <b>private</b>: only you can see it, nothing is sent anywhere</div>
              <textarea value={text} maxLength={80} rows={2} placeholder="Write your wish… / अपनी मन्नत लिखें…" onChange={(e) => setText(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'Kalam, cursive', fontSize: 16, background: '#f3ecdd', color: '#5a1f1b', border: 0, borderRadius: 4, padding: 6 }} />
              <canvas ref={previewRef} style={{ width: '100%', height: 'auto', display: 'block', margin: '6px 0', borderRadius: 2 }} />
              <label style={{ fontSize: 12, opacity: 0.85, display: 'block', marginBottom: 6 }}>
                <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> Share anonymously (opt-in; would go to moderation first, not active in this POC)
              </label>
              <Row label="Ritual">
                {button('1 · Carry ribbon', phase === 'carrying', () => { ritual.phase = 'carrying'; setPhase('carrying'); }, !makeWish(text).text || phase !== 'idle')}
                {button('2 · Tie it on the fir', phase === 'walking' || phase === 'tying', () => { ritual.phase = 'walking'; ritual.phaseStart = clockNow(); setPhase('walking'); setPreset(1); }, phase !== 'carrying')}
                {button('Start again', false, () => { ritual.phase = 'idle'; ritual.mySlot = null; setPhase('idle'); setText(''); }, phase !== 'tied')}
              </Row>
            </div>
          </>
        )}
        {view === 'reflection' && <div style={{ fontSize: 12, opacity: 0.8, maxWidth: 300 }}>
          Your avatar at the still spring. High tier: a real planar reflection (one extra render of the scene). Low tier: a stylised mirrored stand-in, no extra render. No webcam, ever.</div>}
      </div>
      <pre ref={statsRef} style={statsBox} />
    </div>
  );
}

/** Lets buttons outside the Canvas read the R3F clock (the ritual's animations run on it). */
let clockNow = () => 0;
function ClockSync() {
  const clock = useThree((s) => s.clock);
  useEffect(() => { clockNow = () => clock.elapsedTime; }, [clock]);
  return null;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4, margin: '3px 0' }}><span style={{ width: 64, fontSize: 12, opacity: 0.7 }}>{label}</span>{children}</div>;
}
const panel: React.CSSProperties = { position: 'absolute', top: 12, left: 12, width: 380, maxWidth: 'calc(100vw - 24px)', color: '#f4ead8', background: 'rgba(14,16,24,0.72)', padding: 12, borderRadius: 8, fontSize: 13, backdropFilter: 'blur(4px)' };
const btn: React.CSSProperties = { background: '#ffffff14', color: '#f4ead8', border: '1px solid #ffffff2a', borderRadius: 4, padding: '3px 7px', fontSize: 12, cursor: 'pointer' };
const btnOn: React.CSSProperties = { background: '#c98b3e', border: '1px solid #e3b071', color: '#1b1208' };
const statsBox: React.CSSProperties = { position: 'absolute', top: 12, right: 12, margin: 0, color: '#f4ead8', background: 'rgba(14,16,24,0.72)', padding: '8px 10px', borderRadius: 6, fontSize: 12 };
