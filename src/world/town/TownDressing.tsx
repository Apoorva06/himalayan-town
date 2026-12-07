/**
 * The town's dreamy dressing (V04): snow ground, organic roads and the square, road lanterns with soft halos (a small pool
 * of real lights follows the camera to the nearest ones), and chimney smoke. Each is one or a few draw calls.
 */
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import ground from '../config/townGround.json';
import { createEmissiveMaterial, createTownMaterial } from '../../materials';
import { lanternSpots, ribbon, type Path, type Spot } from './dressing';
import { useTown } from './store';
import { loadHouse, townMap } from './houseAssets';
import { buildingMatrix } from './HouseBatches';
import { TEST } from '../../app/testMode';
import type { LightDirector } from './lightDirector';
import type { HouseModel } from './layout';
import { useGround } from './ground';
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

export function Lanterns({ director }: { director?: LightDirector }) {
  const buildings = useTown((s) => s.buildings);
  const g = useGround();
  const spots = useMemo<Spot[]>(() => lanternSpots(g.paths, buildings), [buildings, g]);
  const parts = useMemo(() => {
    const iron = createTownMaterial('iron-wrought');
    const flame = createEmissiveMaterial('lamp-flame');
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.06, 2.3, 6).translate(0, 1.15, 0), iron, spots.length);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 0.42).translate(0, 2.25, 0.18), iron, spots.length);
    const cap = new THREE.InstancedMesh(new THREE.ConeGeometry(0.17, 0.16, 4).translate(0, 2.2, 0.38), iron, spots.length);
    const lamp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.24, 0.17).translate(0, 1.99, 0.38), flame, spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const halo: number[] = [];
    spots.forEach((s, i) => {
      m.compose(p.set(s.x, 0, s.z), q.setFromAxisAngle(up, s.rot + Math.PI), one);
      for (const mesh of [post, arm, cap, lamp]) mesh.setMatrixAt(i, m);
      const h = new THREE.Vector3(0, 1.99, 0.38).applyMatrix4(m);
      halo.push(h.x, h.y, h.z);
    });
    const haloGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(halo, 3));
    const haloMat = new THREE.PointsMaterial({ map: glowTexture(), size: 1.6, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffc27a' });
    // each halo sits at the centre of its lamp box: drawn half a metre nearer the camera, so the lamp's own glass never
    // cuts it on and off as the depth test flips between them (stabilisation, 7 Dec 2026: road lanterns blinked)
    haloMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  mvPosition.xyz *= max(0.0, 1.0 - 0.5 / max(length(mvPosition.xyz), 0.51));
  gl_Position = projectionMatrix * mvPosition;`); };
    for (const mesh of [post, arm, cap, lamp]) mesh.computeBoundingSphere();
    return { meshes: [post, arm, cap, lamp], halo: new THREE.Points(haloGeo, haloMat), heads: halo };
  }, [spots]);
  useEffect(() => () => { for (const mesh of parts.meshes) { mesh.geometry.dispose(); mesh.dispose(); } parts.halo.geometry.dispose(); }, [parts]);

  // the lanterns' light is drawn by the town's light director (pool of real lights near the camera)
  useEffect(() => {
    const h = parts.heads, c = new THREE.Color('#ffb066');
    director?.setVirtual('lanterns', Array.from({ length: h.length / 3 }, (_, i) => ({ x: h[i * 3], y: h[i * 3 + 1] - 0.1, z: h[i * 3 + 2], color: c, intensity: 5, distance: 9, decay: 2 })));
  }, [parts, director]);
  return (
    <group name="lanterns">
      {parts.meshes.map((m, i) => <primitive key={i} object={m} />)}
      <primitive object={parts.halo} />
    </group>
  );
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
