/**
 * StreamWorld: builds the whole shared stream from src/world/config/stream.json as plain three.js objects (no React state
 * per frame). The town and the playground both use it: add `root` to the scene, call update() every frame.
 *
 * Draw calls are kept low: one per water section, one each for bed, banks, terrain, walls, paths, roots, ice, bridge timber,
 * snow caps; instanced meshes for boulders (2 shapes), pebbles, step slabs, footprints, grass and mist.
 */
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createTownMaterial, initLibraryTextures, setGlowForLight } from '../../materials';
import { STREAM_CONFIG, type StreamConfig } from '../config/stream';
import { blocked, buildSamples, groundAt, isNear, makeGround, sampleAtU, sectionRuns, walkHeight, type Ground, type Sample } from './spline';
import { bankBoulders, bridgeFoundations, cascadeRocks, flowBoulders, footprints, pebbles, placedRocks, stepSlabs, type Rock } from './layout';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { corridorGeometry, iceGeometry, pathGeometry, rockGeometry, rockMatrices, terrainGeometry, wallGeometry, waterGeometry } from './geometry';
import {
  bridgeGeometry, cafeStandIn, footprintMatrices, footprintTexture, glintPositions, grassTexture, lanternGeometry, mistMatrices, mistTexture,
  mountainGeometry, rootsGeometry, signGeometry, signTexture, skyMaterial, tuftGeometry, tuftMatrices, vegetationStandIns, waterfallMaterial,
} from './props';
import { addSurface, constantWater, setSurface, type SurfaceSettings } from './surface';
import { finishMirrorMaterial, makeWaterMaterial, makeWaterNormals, MAX_GLINTS, WATER_SHADER, waterUniforms } from './water';
import { LOOKS, type LookId } from './looks';

/** A scanned rock from the library file: smooth normals and box-projected UVs (metres) for the library stone texture. */
function prepareScan(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = src.clone();
  geo.computeVertexNormals();
  const p = geo.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 0.9 + p.getZ(i) * 0.6; uv[i * 2 + 1] = p.getY(i) * 0.9 + p.getZ(i) * 0.4; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

let glowTex: THREE.CanvasTexture | null = null;
/** Soft radial glow (own work, drawn at run time). */
function glowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.55)'); g.addColorStop(0.5, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}
import type { Tier } from './quality';

const VENUE = 'stream';
const SHARED_KEYS = ['uTime', 'uNormals', 'uShallow', 'uDeep', 'uSky', 'uFoamColor', 'uSunDir', 'uSunColor', 'uAmbient', 'uGlintPos', 'uGlintColor', 'fogColor', 'fogNear', 'fogFar', 'fogDensity'];

interface WaterChunk {
  character: string; i0: number; i1: number; planeY: number; still: number;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  mirrorId?: string; mirrorTiers?: Tier[]; mirrorRes?: Partial<Record<Tier, number>>; mirrorMax?: number;
  reflector?: Reflector; centre: THREE.Vector3;
}

let mirrorBusy = false;

export interface StreamOptions { cafeStandIn?: boolean; assetRoot?: string; terrain?: { x0: number; x1: number; z0: number; z1: number };
  /** a placed version of the stream data (the V04 town's route: config/streamTown.json); default stream.json */
  config?: StreamConfig }

export class StreamWorld {
  readonly root = new THREE.Group();
  readonly cfg: StreamConfig;
  readonly samples: Sample[];
  readonly ground: Ground;
  readonly chunks: WaterChunk[] = [];
  readonly shared: Record<string, THREE.IUniform>;
  /** Fake lantern light (town rule: no real point lights for the stream): additive glow sprites and pools of light on the ground. */
  private glows: { mat: THREE.SpriteMaterial | THREE.MeshBasicMaterial; base: number }[] = [];
  private envTargets: THREE.WebGLCubeRenderTarget[] = [];
  private ice: THREE.Mesh;
  private iceAmount = 1;
  private snowCaps: THREE.Mesh;
  private mist: THREE.InstancedMesh;
  private mistMat: THREE.MeshBasicMaterial;
  private waterfall: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private waterfallMist: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private sky: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private glowMats: THREE.MeshStandardMaterial[] = [];
  private noReflect: THREE.Object3D[] = [];
  private spray: THREE.Sprite[] = [];
  private thinnable: THREE.InstancedMesh[] = [];
  /** Left out of the far (non-pool) mirrors only: rocks, the distant mountain and waterfall (they barely show in a narrow reach). */
  private farOnly: THREE.Object3D[] = [];
  private tier: Tier = 'low';
  private poolMirrorOnLow = false;
  private look: LookId = 'dusk';
  readonly boulderCount: number;
  readonly pebbleCount: number;
  ready: Promise<void>;

  private renderer: THREE.WebGLRenderer;

  constructor(renderer: THREE.WebGLRenderer, opts: StreamOptions = {}) {
    this.renderer = renderer;
    const cfg = (this.cfg = opts.config ?? STREAM_CONFIG);
    this.samples = buildSamples(cfg);
    this.ground = makeGround(cfg, this.samples);
    const assetRoot = opts.assetRoot ?? '/assets/';
    initLibraryTextures(renderer);
    this.root.name = 'stream';

    // ---------------- materials (shared library where it exists, stream surface layer on top)
    const lib = (id: string, local: string, kind: 'stone' | 'timber' | 'ground' | 'bank', side?: THREE.Side) =>
      addSurface(createTownMaterial(id, { venue: VENUE, local, side }) as THREE.MeshStandardMaterial, kind);
    const bedMat = lib('stone-rock', 'riverbed', 'stone');
    const rockMat = lib('stone-rock', 'boulder', 'stone');
    const slabMat = lib('stone-rock', 'step-slab', 'stone');
    const pathMat = lib('stone-rock', 'path-gravel', 'ground');
    const wallMat = lib('stone-wall', 'retaining-wall', 'stone', THREE.DoubleSide);
    const timberMat = lib('wood-weathered-exterior', 'bridge-timber', 'timber');
    const rootMat = lib('wood-weathered-exterior', 'roots', 'stone');
    const groundTex = (name: string, srgb: boolean) => {
      const t = new THREE.TextureLoader().load(`${assetRoot}textures/ground-forest/ground-forest_${name}_1k.jpg`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / 2.5, 1 / 2.5);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 4;
      return t;
    };
    const earth = new THREE.MeshStandardMaterial({ map: groundTex('color', true), normalMap: groundTex('normal', false), color: '#8f8a80', roughness: 0.95 });
    const bankMat = addSurface(earth, 'bank');
    const terrainMat = addSurface(earth.clone(), 'ground');

    // ---------------- water
    const normals = makeWaterNormals();
    this.shared = waterUniforms(normals);
    const runs = this.splitRuns();
    for (const r of runs) {
      const mid = this.samples[Math.round((r.i0 + r.i1) / 2)];
      const levels = this.samples.slice(r.i0, r.i1 + 1).map((s) => s.level);
      const planeY = r.mirror ? levels.reduce((a, b) => a + b, 0) / levels.length : 0;
      const still = r.character === 'spring_pool' ? 1 : r.mirror ? 0.6 : r.character === 'cafe' ? 0.35 : 0;
      const geo = waterGeometry(this.ground, r.i0, r.i1, [], planeY);
      const uniforms: Record<string, THREE.IUniform> = { ...this.shared, uEnv: { value: null }, uEnvMix: { value: 0 }, uStill: { value: still }, uMirror: { value: 0 },
        tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() }, color: { value: new THREE.Color(1, 1, 1) } };
      const mesh = new THREE.Mesh(geo, makeWaterMaterial(uniforms));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = planeY;
      mesh.name = `water_${r.character}_${r.i0}`;
      mesh.renderOrder = 2;
      this.root.add(mesh);
      this.chunks.push({ character: r.character, i0: r.i0, i1: r.i1, planeY, still, mesh, mirrorId: r.mirror?.id, mirrorTiers: r.mirror?.tiers, mirrorRes: r.mirror?.resolution, mirrorMax: r.mirror?.maxDistance,
        centre: new THREE.Vector3(mid.x, mid.level, mid.z) });
    }

    // ---------------- rocks
    const boulders: Rock[] = [...flowBoulders(this.ground), ...bankBoulders(this.ground), ...placedRocks(this.ground), ...bridgeFoundations(this.ground), ...cascadeRocks(this.ground)];
    // rebuild the flowing water now that the boulders are known, so the water bends around them
    for (const c of this.chunks) if (c.character === 'rocky' || c.character === 'cascade') {
      c.mesh.geometry.dispose();
      c.mesh.geometry = waterGeometry(this.ground, c.i0, c.i1, boulders, c.planeY);
    }
    this.boulderCount = boulders.length;
    // CC0 scanned rocks (Poly Haven, simplified into the shared library file): one instanced mesh per shape, each rock a
    // random shape of its kind (rounded moss-set rocks or angular boulders), half-buried, with the library stone material
    const rocksReady = new GLTFLoader().loadAsync(`${assetRoot}models/props/rocks-river.glb`).then((gltf) => {
      const shapes: THREE.BufferGeometry[] = [];
      gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) shapes.push(prepareScan((o as THREE.Mesh).geometry)); });
      const rounded = shapes.slice(0, 6), angular = shapes.slice(6);
      const groups = new Map<THREE.BufferGeometry, Rock[]>();
      boulders.forEach((b, i) => {
        const h = Math.abs(Math.sin(i * 12.9898 + b.x * 78.233) * 43758.5453) % 1;
        const pool = b.variant === 0 ? rounded : angular;
        const geo = pool[Math.floor(h * pool.length)];
        if (!groups.has(geo)) groups.set(geo, []);
        // the scans sit on their base (y = 0): sink each one about a third into the ground or the bed
        groups.get(geo)!.push({ ...b, y: b.y - 0.12 * b.r * b.h, h: b.h * 1.15 });
      });
      let k = 0;
      // no shadow casting for the many stream rocks: the shadow pass would draw them all again for little visible gain
      for (const [geo, list] of groups) { const m = this.instanced(geo, rockMat, list, `rocks_scan_${k++}`, false); this.root.add(m); this.farOnly.push(m); }
    }).catch((e) => {
      // fall back to the procedural shapes if the file is missing (never silently: log it)
      console.error('stream: rocks-river.glb failed, using procedural rocks', e);
      for (const variant of [0, 1] as const) this.root.add(this.instanced(rockGeometry(variant, 2), rockMat, boulders.filter((b) => b.variant === variant), `boulders_${variant}`, true));
    });
    const pb = pebbles(this.ground);
    this.pebbleCount = pb.length;
    const pebbleMesh = this.instanced(rockGeometry(0, 1, 9), bedMat, pb, 'pebbles', false);
    this.root.add(pebbleMesh);
    this.noReflect.push(pebbleMesh);

    // ---------------- bed, banks, terrain, walls, paths
    const bed = new THREE.Mesh(corridorGeometry(this.ground, 'bed'), bedMat); bed.name = 'riverbed'; bed.receiveShadow = true;
    const banks = new THREE.Mesh(corridorGeometry(this.ground, 'bank'), bankMat); banks.name = 'banks'; banks.receiveShadow = true;
    const box = opts.terrain ?? { x0: -40, x1: 110, z0: -110, z1: 50 };
    const terrain = new THREE.Mesh(terrainGeometry(this.ground, box, 1.25), terrainMat); terrain.name = 'terrain'; terrain.receiveShadow = true;
    const walls = new THREE.Mesh(wallGeometry(this.ground), wallMat); walls.name = 'retaining_walls';
    const paths = new THREE.Mesh(constantWater(pathGeometry(this.ground), -100), pathMat); paths.name = 'paths';
    this.root.add(bed, banks, terrain, walls, paths);

    // ---------------- bridge, sign, steps, footprints, lanterns
    const bridge = bridgeGeometry(this.ground);
    const bridgeMesh = new THREE.Mesh(bridge.timber, timberMat); bridgeMesh.name = 'BRIDGE_EXPLORERS'; bridgeMesh.castShadow = true;
    this.snowCaps = new THREE.Mesh(bridge.snowCaps, new THREE.MeshStandardMaterial({ color: '#e4ebf5', roughness: 0.9 }));
    this.snowCaps.name = 'bridge_snow';
    this.root.add(bridgeMesh, this.snowCaps);

    const sg = signGeometry(cfg);
    const signMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 });
    const signEdge = timberMat;
    const board = new THREE.Mesh(sg.board, [signEdge, signEdge, signEdge, signEdge, signMat, signEdge]);
    const signGroup = new THREE.Group();
    signGroup.name = cfg.sign.id;
    signGroup.position.set(cfg.sign.x, cfg.sign.y, cfg.sign.z);
    signGroup.rotation.set(0, cfg.sign.yaw, cfg.sign.tilt);
    const post = new THREE.Mesh(constantWater(sg.post, -100), timberMat);
    signGroup.add(board, post);
    this.root.add(signGroup);
    constantWater(sg.board, -100);
    this.ready = Promise.all([rocksReady, signTexture(cfg, `${assetRoot}${cfg.sign.font}`).then((t) => { signMat.map = t; signMat.needsUpdate = true; })]).then(() => undefined);

    // the ritual's kneeling stone at the still pool
    const L = cfg.ritual_space.ledge;
    const ledgeGeo = rockGeometry(1, 2, 33);
    ledgeGeo.setAttribute('aWater', new THREE.InstancedBufferAttribute(new Float32Array([0]), 1));
    const ledge = new THREE.InstancedMesh(ledgeGeo, slabMat, 1);
    ledge.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(L.x, L.y - 0.1, L.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, L.yaw, 0.02)),
      new THREE.Vector3(L.w / 2, 0.2, L.d / 2)));
    ledge.name = 'RITUAL_LEDGE';
    ledge.castShadow = ledge.receiveShadow = true;
    this.root.add(ledge);

    const steps = stepSlabs(this.ground);
    const slabGeo = rockGeometry(1, 1, 21);
    const slabMesh = new THREE.InstancedMesh(slabGeo, slabMat, steps.length);
    const water = new Float32Array(steps.length).fill(-100);
    steps.forEach((s, i) => slabMesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y - 0.06, s.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(s.tilt, s.rot, s.tilt)), new THREE.Vector3(s.w / 2, 0.16, s.d / 2))));
    slabGeo.setAttribute('aWater', new THREE.InstancedBufferAttribute(water, 1));
    slabMesh.name = cfg.steps.id;
    slabMesh.castShadow = slabMesh.receiveShadow = true;
    this.root.add(slabMesh);
    const prints = footprints(this.ground, steps);
    const printMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: footprintTexture(), transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, fog: true }), prints.length);
    footprintMatrices(prints).forEach((m, i) => printMesh.setMatrixAt(i, m));
    printMesh.name = 'footprints';
    this.root.add(printMesh);
    this.noReflect.push(printMesh);

    const lg = lanternGeometry();
    const glassMat = new THREE.MeshStandardMaterial({ color: '#3a2a14', emissive: '#ffb45c', emissiveIntensity: 2.2, roughness: 0.4 });
    this.glowMats.push(glassMat);
    const capMat = createTownMaterial('iron-wrought') as THREE.MeshStandardMaterial;
    for (const l of cfg.lanterns) {
      const y = groundAt(this.ground, l.x, l.z);
      const g = new THREE.Group();
      g.name = l.id;
      g.position.set(l.x, y, l.z);
      g.rotation.y = Math.atan2(l.x - 38, l.z + 39);
      g.add(new THREE.Mesh(lg.post, timberMat), new THREE.Mesh(lg.glass, glassMat), new THREE.Mesh(lg.cap, capMat));
      this.addFakeLight(g, new THREE.Vector3(0.28, 0.9, 0), y, 1);
      this.root.add(g);
    }

    // ---------------- ice, grass, roots, mist
    this.ice = new THREE.Mesh(iceGeometry(this.ground, 1), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.12, metalness: 0,
      side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.3 }));
    this.ice.name = 'ice_edges';
    this.ice.renderOrder = 3;
    this.root.add(this.ice);
    const tufts = tuftMatrices(this.ground);
    const tuftMesh = new THREE.InstancedMesh(tuftGeometry(), new THREE.MeshStandardMaterial({ map: grassTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, color: '#c9b58c' }), tufts.length);
    tufts.forEach((m, i) => tuftMesh.setMatrixAt(i, m));
    tuftMesh.name = 'dry_grass';
    this.root.add(tuftMesh);
    this.noReflect.push(tuftMesh);
    const roots = rootsGeometry(this.ground);
    if (roots) { const m = new THREE.Mesh(roots, rootMat); m.name = 'roots'; this.root.add(m); }
    const mm = mistMatrices(this.ground);
    this.mistMat = new THREE.MeshBasicMaterial({ map: mistTexture(), transparent: true, depthWrite: false, opacity: 0.3, color: '#f3dccf', fog: true, side: THREE.DoubleSide });
    this.mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mistMat, mm.length);
    mm.forEach((m, i) => this.mist.setMatrixAt(i, m));
    this.mist.name = 'mist';
    this.mist.renderOrder = 4;
    this.root.add(this.mist);
    this.noReflect.push(this.mist);

    // ---------------- far: mountain, waterfall card, its mist, sky
    const mountain = new THREE.Mesh(mountainGeometry(cfg), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    mountain.name = 'mountain_backdrop';
    this.farOnly.push(mountain);
    this.root.add(mountain);
    const wf = cfg.waterfall;
    this.waterfall = new THREE.Mesh(new THREE.PlaneGeometry(wf.width, wf.top - wf.foot, 1, 8), waterfallMaterial());
    this.waterfall.position.set(wf.x, (wf.top + wf.foot) / 2, wf.z - 0.6);
    this.waterfall.rotation.y = wf.yaw;
    this.waterfall.name = wf.id;
    const cleft = new THREE.Mesh(new THREE.PlaneGeometry(wf.width * 3.2, (wf.top - wf.foot) * 1.15), waterfallMaterial(true));
    cleft.position.set(wf.x, (wf.top + wf.foot) / 2 + 0.5, wf.z - 0.9);
    cleft.rotation.y = wf.yaw;
    cleft.renderOrder = 1;
    this.root.add(cleft);
    this.waterfall.renderOrder = 2;
    this.waterfallMist = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ map: mistTexture(), transparent: true, depthWrite: false, opacity: 0.55, fog: true }));
    this.waterfallMist.position.set(wf.x, wf.foot + 1.6, wf.z + 0.8);
    this.root.add(this.waterfall, this.waterfallMist);
    // spray at the foot of the cascade: a few soft sprites over the plunge pool, breathing slowly
    const pool = sampleAtU(this.samples, cfg.cascadeSteps.plungePool);
    for (let k = 0; k < 4; k++) {
      const m = new THREE.SpriteMaterial({ map: mistTexture(), color: '#eef2f6', transparent: true, depthWrite: false, opacity: 0.35, fog: true });
      const sp = new THREE.Sprite(m);
      sp.position.set(pool.x + (k - 1.5) * 0.35, pool.level + 0.35 + k * 0.12, pool.z - pool.tz * (0.6 - k * 0.15));
      sp.scale.set(2.2 + k * 0.4, 1.3 + k * 0.2, 1);
      sp.renderOrder = 5;
      this.spray.push(sp);
      this.root.add(sp);
    }
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 12), skyMaterial());
    this.sky.name = 'sky';
    this.root.add(this.sky);

    // ---------------- vegetation slots and the cafe stand-in
    this.root.add(vegetationStandIns(this.ground, cfg.vegetation_slots));
    if (opts.cafeStandIn) {
      const cafe = cafeStandIn(cfg);
      cafe.traverse((o) => { if ((o as THREE.Mesh).material && ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity > 1) this.glowMats.push((o as THREE.Mesh).material as THREE.MeshStandardMaterial); });
      this.root.add(cafe);
      // the cafe's own balcony lanterns are the cafe's business; the stand-in only shows a glow
      for (const [x, z] of [[33.45, -21.0], [33.45, -19.0], [33.45, -15.0]]) {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        this.addFakeLight(g, new THREE.Vector3(0, 1.1, 0), 0, 0.6);
        this.root.add(g);
      }
    }

    const glints = glintPositions(cfg, this.ground);
    for (let i = 0; i < MAX_GLINTS; i++) if (glints[i]) this.shared.uGlintPos.value[i].copy(glints[i]);
    this.setLook('dusk');
  }

  /**
   * A lantern's light without a real light: a soft additive halo around the flame and a warm pool on the ground below
   * (drawn on top of the snow). Never culled or toggled, so no shader recompiles; the water glints come from the shader.
   */
  private addFakeLight(group: THREE.Group, flame: THREE.Vector3, groundY: number, strength: number): void {
    const halo = new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffb760', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: true });
    const sprite = new THREE.Sprite(halo);
    sprite.position.copy(flame);
    sprite.scale.setScalar(1.1 * strength + 0.3);
    sprite.renderOrder = 5;
    const pool = new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#ff9f45', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: true,
      polygonOffset: true, polygonOffsetFactor: -4 });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(7 * strength, 7 * strength), pool);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(flame.x, groundY - group.position.y + 0.06, flame.z);
    decal.renderOrder = 1;
    group.add(sprite, decal);
    this.glows.push({ mat: halo, base: 0.8 * strength }, { mat: pool, base: 0.55 * strength });
    this.noReflect.push(decal);
  }

  /** Character runs, cut where a mirror starts or ends; each mirror becomes exactly one chunk (one reflection pass). */
  private splitRuns() {
    type Run = { character: string; i0: number; i1: number; mirror?: StreamConfig['mirrors'][number] };
    const pieces: Run[] = [];
    for (const r of sectionRuns(this.samples)) {
      if (!isNear(r.character)) continue;
      const cuts = new Set<number>([r.i0, r.i1]);
      for (const m of this.cfg.mirrors) for (const u of [m.from, m.to]) {
        const i = this.samples.findIndex((s) => s.u >= u);
        if (i > r.i0 && i < r.i1) cuts.add(i);
      }
      const sorted = [...cuts].sort((x, y) => x - y);
      for (let k = 0; k < sorted.length - 1; k++) {
        const i0 = sorted[k], i1 = sorted[k + 1];
        const midU = this.samples[Math.round((i0 + i1) / 2)].u;
        pieces.push({ character: r.character, i0, i1, mirror: this.cfg.mirrors.find((m) => midU >= m.from && midU <= m.to) });
      }
    }
    const out: Run[] = [];
    for (const p of pieces) {
      const last = out[out.length - 1];
      if (last && p.mirror && last.mirror === p.mirror && last.i1 === p.i0) last.i1 = p.i1;
      else out.push({ ...p });
    }
    return out;
  }

  private instanced(geo: THREE.BufferGeometry, mat: THREE.Material, input: Rock[], name: string, shadows: boolean): THREE.InstancedMesh {
    // biggest first, so a lower tier can draw only the first part of the list (fewer small stones on phones)
    const list = [...input].sort((a, b) => b.r - a.r);
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    rockMatrices(list).forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.count = list.length;
    mesh.userData.fullCount = list.length;
    this.thinnable.push(mesh);
    geo.setAttribute('aWater', new THREE.InstancedBufferAttribute(new Float32Array(list.map((r) => r.water)), 1));
    mesh.name = name;
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    return mesh;
  }

  // ------------------------------------------------------------ controls

  setSnow(s: Partial<SurfaceSettings>): void {
    setSurface(s);
    if (s.coverage !== undefined) {
      this.snowCaps.visible = s.coverage > 0.03;
      this.snowCaps.scale.setScalar(1);
      const k = Math.min(1, s.coverage / 0.25);
      (this.snowCaps.material as THREE.MeshStandardMaterial).opacity = k;
      (this.snowCaps.material as THREE.MeshStandardMaterial).transparent = k < 1;
    }
  }

  setIce(amount: number): void {
    if (Math.abs(amount - this.iceAmount) < 1e-3) return;
    this.iceAmount = amount;
    this.ice.geometry.dispose();
    this.ice.geometry = iceGeometry(this.ground, amount);
    this.ice.visible = amount > 0.01;
  }

  setLook(id: LookId): void {
    this.look = id;
    const L = LOOKS[id];
    const u = this.shared;
    (u.uShallow.value as THREE.Color).set(L.water.shallow);
    (u.uDeep.value as THREE.Color).set(L.water.deep);
    (u.uSky.value as THREE.Color).set(L.sky.horizon).lerp(new THREE.Color(L.sky.top), 0.4);
    u.uAmbient.value = L.water.ambient;
    (u.uSunDir.value as THREE.Vector3).set(...L.sun.dir).normalize();
    (u.uSunColor.value as THREE.Color).set(L.sun.color).multiplyScalar(Math.min(1.2, L.sun.intensity));
    const glint = new THREE.Color('#ffb35a').multiplyScalar(L.lanterns * 0.5);
    for (let i = 0; i < MAX_GLINTS; i++) (u.uGlintColor.value[i] as THREE.Color).copy(glint).multiplyScalar(i === 0 ? L.windows / Math.max(0.01, L.lanterns) : 1);
    for (const gl of this.glows) gl.mat.opacity = Math.min(1, gl.base * L.lanterns);
    for (const m of this.glowMats) m.emissiveIntensity = 1.2 * L.windows;
    this.mistMat.opacity = L.mist.opacity;
    this.mistMat.color.set(L.mist.color);
    this.waterfall.material.uniforms.uBright.value = L.waterfall;
    (this.waterfall.material.uniforms.uTint.value as THREE.Color).set(L.sun.color);
    this.waterfallMist.material.opacity = 0.35 + L.mist.opacity;
    const sky = this.sky.material.uniforms;
    sky.uTop.value.set(L.sky.top); sky.uHorizon.value.set(L.sky.horizon); sky.uGlow.value.set(L.sky.glow); sky.uSunDir.value.set(...L.sun.dir);
    setGlowForLight(id === 'dusk' ? 'dusk' : id === 'night' ? 'night' : 'twilight');
  }

  /** Reflection tier. Low: baked cube maps everywhere (+ a tiny pool mirror if poolMirror). High: planar mirrors on the pool and the bridge reach. */
  setTier(tier: Tier, poolMirror = false): void {
    this.tier = tier;
    this.poolMirrorOnLow = poolMirror;
    // low tier: draw the larger 60 % of the rocks and pebbles (instance count only: no shader change, no recompile)
    for (const m of this.thinnable) m.count = Math.ceil(m.userData.fullCount * (tier === 'low' ? 0.6 : 1));
    for (const c of this.chunks) {
      if (!c.mirrorId) continue;
      const want = (c.mirrorTiers ?? []).includes(tier) && (tier === 'high' || (c.mirrorId === 'MIRROR_POOL' && poolMirror));
      const res = c.mirrorRes?.[tier] ?? 256;
      if (want && (!c.reflector || c.reflector.getRenderTarget().width !== res)) {
        c.reflector?.dispose();
        c.reflector?.removeFromParent();
        c.reflector = this.makeReflector(c, res);
        this.root.add(c.reflector);
      }
      if (c.reflector) c.reflector.visible = want;
      c.mesh.visible = !want;
    }
  }

  private makeReflector(c: WaterChunk, res: number): Reflector {
    const shader = { ...WATER_SHADER, uniforms: waterUniforms(this.shared.uNormals.value) };
    const r = new Reflector(c.mesh.geometry, { textureWidth: res, textureHeight: res, clipBias: 0.003, shader, multisample: 0 });
    const m = r.material as THREE.ShaderMaterial;
    for (const k of SHARED_KEYS) if (this.shared[k]) m.uniforms[k] = this.shared[k];
    m.uniforms.uStill.value = c.still;
    m.uniforms.uEnv.value = c.mesh.material.uniforms.uEnv.value;
    m.uniforms.uEnvMix.value = c.mesh.material.uniforms.uEnvMix.value;
    finishMirrorMaterial(m);
    m.needsUpdate = true;
    r.rotation.x = -Math.PI / 2;
    r.position.y = c.planeY;
    r.renderOrder = 2;
    r.name = `mirror_${c.mirrorId}`;
    // cheap reflection pass: skip mirrors far from the camera, never nest one mirror inside another, hide small things
    const original = r.onBeforeRender.bind(r);
    // refresh rate by time, not by call count (a mesh's onBeforeRender also runs inside other passes)
    let last = -1e9;
    const interval = c.mirrorId === 'MIRROR_POOL' ? 30 : 48;
    r.onBeforeRender = (renderer, scene, camera, ...rest) => {
      // reduced rate: about 30 Hz for the pool and 20 Hz for the bridge reach, which the slow water hides well
      const now = performance.now();
      if (mirrorBusy || camera.position.distanceTo(c.centre) > (c.mirrorMax ?? 45) || now - last < interval) return;
      last = now;
      mirrorBusy = true;
      // layer 1 = things only mirrors see (your own body when you look through your own eyes)
      r.getReflectionCamera(camera).layers.enable(1);
      const hidden = [...this.noReflect, ...(c.mirrorId === 'MIRROR_POOL' ? [] : this.farOnly)].filter((o) => o.visible);
      hidden.forEach((o) => { o.visible = false; });
      original(renderer, scene, camera, ...rest);
      hidden.forEach((o) => { o.visible = true; });
      mirrorBusy = false;
    };
    return r;
  }

  /**
   * Bake the cheap environment once per section: a 64 px cube map from each water section's middle, so the water reflects
   * the sky, blossom and warm cafe lights without rendering the scene again every frame. Call after the scene is built and
   * again when the light changes.
   */
  /**
   * Get ready to show: compile every shader without blocking (KHR_parallel_shader_compile where available), then bake the
   * cube maps. Run it behind a loading screen; it resolves with the time taken.
   */
  async prepare(scene: THREE.Scene, camera: THREE.Camera): Promise<{ compileMs: number; bakeMs: number }> {
    await this.ready;
    const t0 = performance.now();
    await this.renderer.compileAsync(scene, camera);
    const compileMs = performance.now() - t0;
    return { compileMs, bakeMs: this.bakeEnvironment(scene) };
  }

  bakeEnvironment(scene: THREE.Scene, size = 64): number {
    const t0 = performance.now();
    this.envTargets.forEach((t) => t.dispose());
    this.envTargets = [];
    const water = [...this.chunks.map((c) => c.mesh), ...this.chunks.flatMap((c) => (c.reflector ? [c.reflector] : [])), this.mist, this.ice];
    const was = water.map((w) => w.visible);
    water.forEach((w) => { w.visible = false; });
    // one bake per character run (sections of the same run share it)
    const byRun = new Map<string, THREE.WebGLCubeRenderTarget>();
    for (const c of this.chunks) {
      const key = `${c.character}:${Math.round(c.centre.x / 12)}:${Math.round(c.centre.z / 12)}`;
      let rt = byRun.get(key);
      if (!rt) {
        rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
        const cam = new THREE.CubeCamera(0.3, 700, rt);
        cam.position.set(c.centre.x, c.centre.y + 0.6, c.centre.z);
        scene.add(cam);
        cam.update(this.renderer, scene);
        scene.remove(cam);
        byRun.set(key, rt);
        this.envTargets.push(rt);
      }
      for (const m of [c.mesh.material, c.reflector?.material as THREE.ShaderMaterial | undefined]) {
        if (!m) continue;
        m.uniforms.uEnv.value = rt.texture;
        m.uniforms.uEnvMix.value = 1;
      }
    }
    water.forEach((w, i) => { w.visible = was[i]; });
    return performance.now() - t0;
  }

  update(_dt: number, elapsed: number): void {
    this.shared.uTime.value = elapsed;
    this.waterfall.material.uniforms.uTime.value = elapsed;
    const map = this.mistMat.map!;
    map.offset.x = (elapsed * 0.004) % 1;
    this.spray.forEach((sp, k) => { (sp.material as THREE.SpriteMaterial).opacity = 0.22 + 0.14 * Math.sin(elapsed * (0.9 + k * 0.37) + k * 1.7); sp.material.rotation = elapsed * 0.05 * (k % 2 ? 1 : -1); });
  }

  /** Walking API for players: blocked by the water and banks except on the bridge; height on bridge or ground. */
  blocked(x: number, z: number, margin = 0.25): boolean { return blocked(this.ground, x, z, margin); }
  heightAt(x: number, z: number): number { return walkHeight(this.ground, x, z); }

  /** Memory held by the stream's own render targets and generated textures, bytes (GPU estimate). */
  gpuExtraBytes(): number {
    let b = 128 * 128 * 4 * 1.33; // water normals
    b += this.envTargets.length * 6 * 64 * 64 * 8 * 1.33; // half-float cube maps
    for (const c of this.chunks) if (c.reflector?.visible) { const t = c.reflector.getRenderTarget(); b += t.width * t.height * 8 + t.width * t.height * 4; }
    b += 1024 * 553 * 4 * 1.33 + 64 * 128 * 4 + 128 * 128 * 4 * 2; // sign, footprint, grass, mist canvases
    return b;
  }

  describe() {
    return {
      tier: this.tier, poolMirrorOnLow: this.poolMirrorOnLow, look: this.look,
      sections: this.chunks.map((c) => ({ character: c.character, mirror: c.mirrorId ?? null, mirrorOn: !!c.reflector?.visible })),
      boulders: this.boulderCount, pebbles: this.pebbleCount, envBakes: this.envTargets.length,
    };
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.envTargets.forEach((t) => t.dispose());
    for (const c of this.chunks) c.reflector?.dispose();
  }
}

export { groundAt };
