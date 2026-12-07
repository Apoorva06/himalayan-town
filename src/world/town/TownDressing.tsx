/**
 * The town's dreamy dressing (V04): snow ground, organic roads and the square, road lanterns with soft halos (a small pool
 * of real lights follows the camera to the nearest ones), and chimney smoke. Each is one or a few draw calls.
 */
import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { sharedKtx2Loader } from '../../materials/ktx2';
import { selectiveLanternSpots } from '../landscape/lanternSpots';
import { STRUCTURES } from '../landscape/structures';
import * as THREE from 'three';
import ground from '../config/townGround.json';
import { createEmissiveMaterial, createTownMaterial } from '../../materials';
import { ribbon, type Path, type Spot } from './dressing';
import { useTown } from './store';
import { loadHouse, townMap } from './houseAssets';
import { buildingMatrix } from './HouseBatches';
import { TEST } from '../../app/testMode';
import type { LightDirector } from './lightDirector';
import type { HouseModel } from './layout';
import { useGround } from './ground';
import { groundY } from '../terrain/terrain';
import { streamHole } from './streamGround';

/** The current town's roads and square (tests, onRoad); the scene follows the ground shown (useGround). */
export const PATHS = ground.paths as Path[];
export const SQUARE = ground.square.outline as [number, number][];

/* ---------- ground, roads, square ---------- */

function groundMaterial(set: string, metres: number, tint: string, side: THREE.Side = THREE.FrontSide): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.95, side });
  for (const [slot, role] of [['map', 'color'], ['normalMap', 'normal']] as const) {
    townMap(set, role).then((t) => {
      const c = t.clone(); c.repeat.setScalar(1 / metres); c.needsUpdate = true;
      m[slot] = c; m.needsUpdate = true;
    }).catch(() => {});
  }
  m.normalScale.setScalar(0.6);
  return m;
}

export function TownGround() {
  const g = useGround();
  const { field, roads, square, bays } = useMemo(() => {
    let field: THREE.BufferGeometry;
    if (g.stream) {
      // the snow with the stream's trench cut out (the shape's y is -z; its uvs are metres, like the plane's below)
      const shape = new THREE.Shape([new THREE.Vector2(-300, -300), new THREE.Vector2(300, -300), new THREE.Vector2(300, 300), new THREE.Vector2(-300, 300)]);
      shape.holes.push(new THREE.Path(streamHole().map(([x, z]) => new THREE.Vector2(x, -z))));
      field = new THREE.ShapeGeometry(shape);
    } else {
      field = new THREE.PlaneGeometry(600, 600);
      field.attributes.uv.array.forEach((_, i, a) => { (a as Float32Array)[i] *= 600; });
    }
    const roadsByKind: Record<string, THREE.BufferGeometry[]> = { paved: [], trodden: [] };
    for (const p of g.paths) {
      const r = ribbon(p.points, p.width, p.kind === 'street' ? 0.03 : 0.025);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(r.positions, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(r.uvs, 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(r.positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setIndex(r.index);
      roadsByKind[p.kind === 'street' || p.kind === 'main' ? 'paved' : 'trodden'].push(g);
    }
    const shape = new THREE.Shape(g.square.outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const square = new THREE.ShapeGeometry(shape, 24);
    square.rotateX(-Math.PI / 2);
    // paved bays of the square (the wishing tree's ribbon ring), a hair lower so the square wins where they overlap
    const bays = (g.square.bays ?? []).map((b) => new THREE.CircleGeometry(b.r, 48).rotateX(-Math.PI / 2).translate(b.centre[0], 0.033, b.centre[1]));
    return { field, roads: roadsByKind, square, bays };
  }, [g]);
  useEffect(() => () => { for (const geo of [field, ...roads.paved, ...roads.trodden, square, ...bays]) geo.dispose(); }, [field, roads, square, bays]);
  const mats = useMemo(() => {
    // packed snow over stone setts on the street and main paths, trodden snow on the lanes, flagstones in the square
    return {
      field: groundMaterial('snow', 3, '#f1f2f8'),
      trodden: groundMaterial('snow', 1.6, '#d6ccc8'),
      paved: groundMaterial('rock-surface', 2.2, '#c9beb5'),
      square: groundMaterial('stone-grey', 3.6, '#a29d99'),
    };
  }, []);
  return (
    <>
      <mesh geometry={field} material={mats.field} rotation-x={-Math.PI / 2} name="snow-field" />
      {roads.paved.map((g, i) => <mesh key={`p${i}`} geometry={g} material={mats.paved} />)}
      {roads.trodden.map((g, i) => <mesh key={`t${i}`} geometry={g} material={mats.trodden} />)}
      <mesh geometry={square} material={mats.square} position-y={0.035} name="square" />
      {bays.map((geo, i) => <mesh key={`b${i}`} geometry={geo} material={mats.square} name="square-bay" />)}
    </>
  );
}

/* ---------- lanterns ---------- */

export const glowTexture = (() => {
  let t: THREE.Texture | null = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,220,160,1)'); grd.addColorStop(0.25, 'rgba(255,170,90,0.45)'); grd.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    t = new THREE.CanvasTexture(c);
    return t;
  };
})();

/**
 * The town's lantern posts (roads and ground roll-out, 7 Dec 2026): a carved deodar post with a bracket, and a kerosene
 * lantern from the shared prop library (glass without transmission, a warm emissive flame and a soft halo). Placed
 * selectively, at junctions, doors, steps and bridge ends (landscape/lanternSpots.ts); their light is data for the town's
 * light director (no real lights here). The old iron post with a glowing box head stays only if the lantern model fails.
 */
export function Lanterns({ director }: { director?: LightDirector }) {
  const buildings = useTown((s) => s.buildings);
  const g = useGround();
  const gl = useThree((s) => s.gl);
  const spots = useMemo<Spot[]>(() => selectiveLanternSpots(g.paths, buildings, lanternStepSpots()), [buildings, g]);
  const [model, setModel] = useState<{ geometry: THREE.BufferGeometry; material: THREE.Material }[] | null>(null);
  useEffect(() => {
    let live = true;
    loadLanternModel(gl).then((m) => { if (live) setModel(m); }).catch((e) => console.warn('lantern model failed; plain heads', e));
    return () => { live = false; };
  }, [gl]);
  const parts = useMemo(() => {
    const wood = createTownMaterial('wood-weathered-exterior');
    const flame = createEmissiveMaterial('lamp-flame');
    const n = spots.length;
    // the post: a squared deodar post with a chamfered cap and a carved collar, and the bracket arm with its brace
    const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 2.35, 0.13).translate(0, 1.175, 0), wood, n);
    const collar = new THREE.InstancedMesh(new THREE.BoxGeometry(0.19, 0.12, 0.19).translate(0, 1.7, 0), wood, n);
    const capG = new THREE.ConeGeometry(0.14, 0.14, 4).rotateY(Math.PI / 4).translate(0, 2.42, 0);
    const cap = new THREE.InstancedMesh(capG, wood, n);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.08, 0.55).translate(0, 2.25, 0.27), wood, n);
    const brace = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 0.38).rotateX(-Math.PI / 4).translate(0, 2.08, 0.13), wood, n);
    const flameM = new THREE.InstancedMesh(new THREE.ConeGeometry(0.025, 0.07, 6).translate(0, 1.93, 0.48), flame, n);
    const lantern = model ? model.map((p) => new THREE.InstancedMesh(p.geometry, p.material, n))
      : [new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.22, 0.15).translate(0, 1.95, 0.48), flame, n)];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const halo: number[] = [];
    const all = [post, collar, cap, arm, brace, flameM, ...lantern];
    spots.forEach((s, i) => {
      m.compose(p.set(s.x, groundY(s.x, s.z), s.z), q.setFromAxisAngle(up, s.rot), one); // W01 ground; the arm reaches over the road
      for (const mesh of all) mesh.setMatrixAt(i, m);
      const h = new THREE.Vector3(0, 1.95, 0.48).applyMatrix4(m);
      halo.push(h.x, h.y, h.z);
    });
    const haloGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(halo, 3));
    const haloMat = new THREE.PointsMaterial({ map: glowTexture(), size: 1.1, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffbf73' });
    // each halo drawn half a metre nearer the camera, so the lamp's own glass never cuts it on and off as the depth test
    // flips between them (stabilisation, 7 Dec 2026: road lanterns blinked)
    haloMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  mvPosition.xyz *= max(0.0, 1.0 - 0.5 / max(length(mvPosition.xyz), 0.51));
  gl_Position = projectionMatrix * mvPosition;`); };
    for (const mesh of all) mesh.computeBoundingSphere();
    return { meshes: all, halo: new THREE.Points(haloGeo, haloMat), heads: halo };
  }, [spots, model]);
  useEffect(() => () => { for (const mesh of parts.meshes) mesh.dispose(); parts.halo.geometry.dispose(); }, [parts]);

  // the lanterns' light is drawn by the town's light director (pool of real lights near the camera)
  useEffect(() => {
    const h = parts.heads, c = new THREE.Color('#ffb066');
    director?.setVirtual('lanterns', Array.from({ length: h.length / 3 }, (_, i) => ({ x: h[i * 3], y: h[i * 3 + 1] - 0.1, z: h[i * 3 + 2], color: c, intensity: 4.5, distance: 9, decay: 2 })));
  }, [parts, director]);
  return (
    <group name="lanterns">
      {parts.meshes.map((m, i) => <primitive key={i} object={m} />)}
      <primitive object={parts.halo} />
    </group>
  );
}

/** Steps and bridge ends, where a lantern helps the foot (landscape structures). */
function lanternStepSpots(): [number, number][] {
  return [...STRUCTURES.logBridges, ...STRUCTURES.stairs].flatMap((s) => [s.from as [number, number], s.to as [number, number]]);
}

let lanternOnce: Promise<{ geometry: THREE.BufferGeometry; material: THREE.Material }[]> | null = null;
/** The library's kerosene lantern, baked into instanceable parts (0.42 m tall, hanging under the bracket's end). */
function loadLanternModel(gl: THREE.WebGLRenderer) {
  lanternOnce ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(sharedKtx2Loader(gl))
    .loadAsync(`${import.meta.env.BASE_URL}assets/models/props/lantern-kerosene.glb`).then((gltf) => {
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
      const k = 0.42 / Math.max(1e-3, size.y);
      const place = new THREE.Matrix4().makeTranslation(0, 2.2 - 0.42, 0.48).multiply(new THREE.Matrix4().makeScale(k, k, k))
        .multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2));
      const out: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const geo = mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(place, mesh.matrixWorld));
        const mat = (mesh.material as THREE.MeshPhysicalMaterial).clone();
        if ('transmission' in mat) { mat.transmission = 0; mat.thickness = 0; } // no transmission in the town (it re-renders the scene)
        if (/glass/i.test(mat.name) || mat.transparent) { mat.transparent = true; mat.opacity = Math.min(mat.opacity, 0.45); mat.depthWrite = false;
          (mat as THREE.MeshStandardMaterial).emissive?.set('#ffb35c'); (mat as THREE.MeshStandardMaterial).emissiveIntensity = 0.6; }
        out.push({ geometry: geo, material: mat });
      });
      return out;
    });
  return lanternOnce;
}

/* ---------- chimney smoke ---------- */

const SMOKE_VERT = /* glsl */ `
attribute float aSeed;
uniform float uTime;
varying float vFade;
void main() {
  float life = fract(uTime * 0.07 + aSeed);
  vec3 p = position;
  p.y += life * 7.0;
  p.x += sin(life * 5.0 + aSeed * 30.0) * 0.5 + life * life * 2.2; // drifts east with the evening air
  p.z += cos(life * 4.0 + aSeed * 17.0) * 0.4;
  vFade = smoothstep(0.0, 0.12, life) * (1.0 - life);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (1.2 + life * 4.0) * 260.0 / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const SMOKE_FRAG = /* glsl */ `
uniform vec3 uColour;
varying float vFade;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vFade * 0.28;
  gl_FragColor = vec4(uColour, a);
}`;

const SMOKERS: HouseModel[] = ['cottage_a', 'farmhouse_a', 'farmhouse_garden', 'farmhouse_harvest', 'house_2f_a'];
const PER_CHIMNEY = 22;

export function ChimneySmoke({ colour }: { colour: string }) {
  const buildings = useTown((s) => s.buildings);
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG, transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uColour: { value: new THREE.Color() } },
  }), []);
  useEffect(() => { (material.uniforms.uColour.value as THREE.Color).set(colour); }, [colour, material]);
  const geometry = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => {
    let live = true;
    const houses = buildings.filter((b) => b.kind === 'house' && SMOKERS.includes(b.model as HouseModel));
    Promise.all(houses.map((h) => loadHouse(h.model as HouseModel))).then((assets) => {
      if (!live) return;
      const pos: number[] = [], seed: number[] = [];
      houses.forEach((h, i) => {
        const a = assets[i]?.anchors.SMOKE_01;
        if (!a) return;
        const w = a.clone().applyMatrix4(buildingMatrix(h, new THREE.Matrix4()));
        for (let k = 0; k < PER_CHIMNEY; k++) { pos.push(w.x, w.y, w.z); seed.push((k + i * 0.37) / PER_CHIMNEY); }
      });
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
      geometry.computeBoundingSphere();
      if (geometry.boundingSphere) geometry.boundingSphere.radius += 10;
    });
    return () => { live = false; };
  }, [buildings, geometry]);
  useFrame((_, dt) => { if (!TEST) material.uniforms.uTime.value += dt; });
  return <points geometry={geometry} material={material} frustumCulled={false} name="chimney-smoke" />;
}

/* ---------- strings of bulbs across the street (one draw call for all) ---------- */

export function BulbStrings({ spans, n = 18, sag = 0.7 }: { spans: [[number, number, number], [number, number, number]][]; n?: number; sag?: number }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), spans.length * n);
    const mat = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color();
    spans.forEach(([from, to], s) => {
      a.set(...from); b.set(...to);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const p = a.clone().lerp(b, t);
        p.y -= Math.sin(Math.PI * t) * sag;
        m.setMatrixAt(s * n + i, mat.makeTranslation(p.x, p.y, p.z));
        m.setColorAt(s * n + i, c.set(i % 3 ? '#ffd27a' : '#ff9f4a').multiplyScalar(1.15));
      }
    });
    m.computeBoundingSphere();
    return m;
  }, [spans, n, sag]);
  useEffect(() => () => { mesh.geometry.dispose(); mesh.dispose(); }, [mesh]);
  return <primitive object={mesh} />;
}
