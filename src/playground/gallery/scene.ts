/**
 * The material gallery's scene (ML1, dev only): every library material on real surfaces, built from simple geometry with
 * UVs in metres (as in the building kit), plus a swatch row with one sphere and one flat panel per material.
 *
 * Stations: wall corner (stone plinth, mud and lime plaster, deodar courses, dark corner post), table (polished walnut,
 * brass lamp with glass chimney, ceramic cups, copper pot), window (weathered frame, clear and frosted panes, window glow
 * behind, iron bars), candle and leather chair, desk with parchment, slate roof edge, hearth with fire, fairy lights.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CATALOGUE, createEmissiveLight, createEmissiveMaterial, createRugFringe, createTownMaterial, type TownMaterial } from '../../materials';

type Axis = 'x' | 'y' | 'z';

/** Box-projected UVs in metres from each vertex's normal; `grain` makes v run along that axis where possible (wood). */
export function metreUv(geometry: THREE.BufferGeometry, grain?: Axis, scale = 1): THREE.BufferGeometry {
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    const dominant: Axis = ax >= ay && ax >= az ? 'x' : ay >= az ? 'y' : 'z';
    const others = (['x', 'y', 'z'] as Axis[]).filter((a) => a !== dominant);
    let [a, b] = others;
    if (grain && a === grain) [a, b] = [b, a]; // v follows the grain axis
    else if (!grain && dominant !== 'y') [a, b] = [others.find((o) => o !== 'y')!, 'y']; // walls: v up
    uv[i * 2] = v[a] * scale;
    uv[i * 2 + 1] = v[b] * scale;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

/** A box w x h x d (metres) with metre UVs, its base centred at the origin. */
function box(w: number, h: number, d: number, grain?: Axis): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  return metreUv(g, grain);
}

/** Native cylinder/lathe UVs rescaled to metres (u around the circumference, v up). */
function metreRound(g: THREE.BufferGeometry, circumference: number, height: number): THREE.BufferGeometry {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circumference, uv.getY(i) * height);
  return g;
}

function lathe(profile: [number, number][], segments = 40): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += pts[i].distanceTo(pts[i - 1]);
  const maxR = Math.max(...profile.map(([r]) => r));
  return metreRound(new THREE.LatheGeometry(pts, segments), 2 * Math.PI * maxR, length);
}

export interface GalleryView { id: string; label: string; position: [number, number, number]; target: [number, number, number] }
export interface Gallery {
  root: THREE.Group;
  views: GalleryView[];
  /** Warm point lights that belong to the scene (lamps, candle, hearth) and twilight lanterns along the swatch row. */
  lamps: THREE.PointLight[];
  lanterns: THREE.PointLight[];
  materials: Map<string, TownMaterial>;
  fireMeshes: THREE.Mesh[];
}

export function buildGallery(): Gallery {
  const root = new THREE.Group();
  root.name = 'material-gallery';
  const views: GalleryView[] = [];
  const lamps: THREE.PointLight[] = [];
  const lanterns: THREE.PointLight[] = [];
  const fireMeshes: THREE.Mesh[] = [];
  const mats = new Map<string, TownMaterial>();
  const M = (id: string) => {
    if (!mats.has(id)) mats.set(id, createTownMaterial(id));
    return mats.get(id)!;
  };
  const add = (g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number], r: [number, number, number] = [0, 0, 0], parent: THREE.Object3D = root) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...p);
    mesh.rotation.set(...r);
    mesh.castShadow = mesh.receiveShadow = !(m as THREE.MeshStandardMaterial).transparent;
    parent.add(mesh);
    return mesh;
  };
  /** A small brass lantern with its flame and warm point light (the dreamy lamp light textiles are judged under). */
  const hangingLantern = (p: [number, number, number]) => {
    add(lathe([[0, 0], [0.05, 0], [0.055, 0.02], [0.03, 0.03], [0.03, 0.15], [0.055, 0.16], [0.05, 0.18], [0.01, 0.22], [0, 0.22]], 16), M('brass-antique'), [p[0], p[1] - 0.12, p[2]]);
    add(lathe([[0.028, 0], [0.032, 0.06], [0.028, 0.12]], 16), M('glass-frosted'), [p[0], p[1] - 0.09, p[2]]);
    add(new THREE.SphereGeometry(0.01, 10, 8).scale(1, 2, 1), createEmissiveMaterial('lamp-flame'), [p[0], p[1] - 0.04, p[2]]);
    light('lamp-flame', [p[0], p[1] - 0.03, p[2]]);
  };
  const light = (id: string, p: [number, number, number], scale = 1) => {
    const l = createEmissiveLight(id, scale)!;
    l.position.set(...p);
    l.castShadow = false;
    root.add(l);
    lamps.push(l);
    return l;
  };

  // ground: plain, neutral, so it does not compete with the materials
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 60), new THREE.MeshStandardMaterial({ color: '#6f6c68', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(18, -0.001, 0);
  ground.receiveShadow = true;
  root.add(ground);

  /* ---- 1. wall corner: stone plinth, mud and lime plaster, deodar courses, dark corner post, floorboards ---- */
  {
    const x = 0;
    add(box(3.6, 0.02, 3.6), M('floorboards'), [x + 1.8, 0, 1.8]);
    // left wall along z (mud plaster), right wall along x (lime plaster); stone plinth below both
    add(box(0.45, 0.8, 3.6), M('stone-wall'), [x, 0, 1.8]); // stone: no grain axis, courses stay horizontal
    add(box(3.6, 0.8, 0.45), M('stone-wall'), [x + 1.8, 0, 0]);
    add(box(0.4, 1.9, 3.6), M('plaster-mud'), [x, 0.8, 1.8]);
    add(box(3.6, 1.9, 0.4), M('plaster-lime'), [x + 1.8, 0.8, 0]);
    for (const y of [0.8, 1.75, 2.7]) {
      add(box(0.5, 0.18, 3.6, 'z'), M('deodar-aged'), [x, y - 0.09, 1.8]);
      add(box(3.6, 0.18, 0.5, 'x'), M('deodar-aged'), [x + 1.8, y - 0.09, 0]);
    }
    add(box(0.3, 3.0, 0.3, 'y'), M('timber-structural-dark'), [x + 0.32, 0, 0.32]);
    add(box(3.6, 0.22, 0.24, 'x'), M('timber-structural-dark'), [x + 1.8, 2.78, 0.5]); // ceiling joist
    hangingLantern([x + 1.5, 2.45, 1.3]); // warm lamp light for judging the woods and plaster at dusk and night
    views.push({ id: 'wall', label: 'Wall corner', position: [x + 4.2, 1.7, 4.4], target: [x + 0.8, 1.2, 0.8] });
    // a close interior view that fills the screen with floor, plaster and beams (the case where the rich shader was slow)
    views.push({ id: 'interior', label: 'Interior close-up (performance view)', position: [x + 1.9, 1.15, 1.9], target: [x + 0.3, 0.9, 0.3] });
  }

  /* ---- 2. table: polished walnut, brass lamp with glass chimney, ceramic cups, copper pot ---- */
  {
    const x = 6;
    add(box(3.2, 0.02, 3.2), M('floorboards'), [x, 0, 0.6]);
    add(box(1.3, 0.05, 0.8, 'x'), M('wood-polished-walnut'), [x, 0.72, 0.6]);
    for (const [dx, dz] of [[-0.58, -0.33], [0.58, -0.33], [-0.58, 0.33], [0.58, 0.33]]) add(box(0.06, 0.72, 0.06, 'y'), M('wood-polished-walnut'), [x + dx, 0, 0.6 + dz]);
    // brass oil lamp: foot, stem, font, then a glass chimney and the flame
    const lampX = x - 0.3, top = 0.77;
    add(lathe([[0, 0], [0.09, 0], [0.09, 0.015], [0.03, 0.04], [0.018, 0.16], [0.06, 0.2], [0.07, 0.24], [0.035, 0.28], [0, 0.28]]), M('brass-antique'), [lampX, top, 0.5]);
    add(lathe([[0.03, 0], [0.045, 0.04], [0.05, 0.1], [0.032, 0.2], [0.03, 0.22]], 32), M('glass-clear'), [lampX, top + 0.28, 0.5]);
    add(new THREE.SphereGeometry(0.012, 12, 8).scale(1, 2.2, 1), createEmissiveMaterial('lamp-flame'), [lampX, top + 0.33, 0.5]);
    light('lamp-flame', [lampX, top + 0.36, 0.5]);
    // ceramic cups on saucers, an earthen jug and a copper pot
    const cup = lathe([[0, 0], [0.026, 0], [0.03, 0.005], [0.04, 0.07], [0.042, 0.08], [0.038, 0.08], [0.035, 0.012], [0, 0.012]], 32);
    const saucer = lathe([[0, 0], [0.06, 0], [0.075, 0.012], [0.07, 0.014], [0.055, 0.004], [0, 0.004]], 32);
    for (const [dx, dz] of [[0.15, 0.35], [0.38, 0.75]]) {
      add(saucer, M('ceramic-glazed'), [x + dx, top, dz]);
      add(cup, M('ceramic-glazed'), [x + dx, top + 0.004, dz]);
    }
    add(lathe([[0, 0], [0.05, 0], [0.08, 0.06], [0.085, 0.12], [0.05, 0.2], [0.035, 0.24], [0.045, 0.26], [0.04, 0.27], [0, 0.27]]), M('ceramic-earthen'), [x + 0.45, top, 0.42]);
    add(lathe([[0, 0], [0.1, 0], [0.13, 0.05], [0.14, 0.11], [0.11, 0.17], [0.09, 0.18], [0.1, 0.2], [0.09, 0.205], [0, 0.205]]), M('copper-aged'), [x - 0.95, 0, 1.4]);
    views.push({ id: 'table', label: 'Table: walnut, brass lamp, ceramic, copper', position: [x + 0.9, 1.35, 1.85], target: [x, 0.85, 0.55] });
  }

  /* ---- 3. window: weathered frame, clear and frosted panes, warm room glow behind, wrought-iron bars ---- */
  {
    const x = 12;
    const wallMat = M('plaster-lime');
    add(box(1.0, 2.6, 0.4), wallMat, [x - 1.3, 0, 0]);
    add(box(1.0, 2.6, 0.4), wallMat, [x + 1.3, 0, 0]);
    add(box(1.6, 0.9, 0.4), wallMat, [x, 0, 0]);
    add(box(1.6, 0.5, 0.4), wallMat, [x, 2.1, 0]);
    add(box(3.6, 0.4, 0.5), M('stone-wall'), [x, -0.39, 0]);
    // frame and mullion
    const frame = M('wood-weathered-exterior');
    add(box(1.6, 0.08, 0.14, 'x'), frame, [x, 0.9, 0.15]);
    add(box(1.6, 0.08, 0.14, 'x'), frame, [x, 2.02, 0.15]);
    for (const dx of [-0.76, 0, 0.76]) add(box(0.08, 1.2, 0.14, 'y'), frame, [x + dx, 0.9, 0.15]);
    add(box(0.7, 1.1, 0.01), M('glass-clear'), [x - 0.38, 0.95, 0.15]);
    add(box(0.7, 1.1, 0.01), M('glass-frosted'), [x + 0.38, 0.95, 0.15]);
    // the room behind: a warm glowing back wall (window glow standard) and a dim side panel
    add(new THREE.PlaneGeometry(2.2, 1.6), createEmissiveMaterial('window-glow'), [x, 1.5, -0.9]);
    add(new THREE.PlaneGeometry(0.9, 1.2), createEmissiveMaterial('window-glow-dim'), [x + 0.9, 1.4, -0.5], [0, -Math.PI / 3, 0]);
    // wrought-iron bars in front of the clear pane and a lantern bracket
    for (const dx of [-0.6, -0.38, -0.16]) add(metreRound(new THREE.CylinderGeometry(0.011, 0.011, 1.12, 10), 0.07, 1.12), M('iron-wrought'), [x + dx, 1.46, 0.27]);
    add(box(0.04, 0.04, 0.5, 'z'), M('iron-wrought'), [x + 1.45, 2.3, 0.45]);
    views.push({ id: 'window', label: 'Window: clear and frosted glass, window glow', position: [x + 0.4, 1.5, 2.7], target: [x, 1.4, 0] });
  }

  /* ---- 4. candle and leather chair ---- */
  {
    const x = 18;
    add(box(3.2, 0.02, 3.2), M('floorboards'), [x, 0, 0.6]);
    const frame = M('wood-polished-honey');
    for (const [dx, dz] of [[-0.24, -0.22], [0.24, -0.22], [-0.24, 0.22], [0.24, 0.22]]) add(box(0.05, 0.44, 0.05, 'y'), frame, [x + dx, 0, 0.6 + dz]);
    for (const dx of [-0.24, 0.24]) add(box(0.05, 0.55, 0.05, 'y'), frame, [x + dx, 0.44, 0.38]);
    add(box(0.53, 0.05, 0.05, 'x'), frame, [x, 0.95, 0.38]);
    add(metreUv(new RoundedBoxGeometry(0.52, 0.09, 0.5, 4, 0.035).translate(0, 0.045, 0)), M('leather-aged'), [x, 0.43, 0.6]);
    add(metreUv(new RoundedBoxGeometry(0.46, 0.36, 0.05, 4, 0.02).translate(0, 0.18, 0)), M('leather-aged'), [x, 0.55, 0.39]);
    // candle on a brass holder, on a low stool
    add(box(0.36, 0.4, 0.36), M('wood-weathered-exterior'), [x + 0.7, 0, 0.9]);
    add(lathe([[0, 0], [0.07, 0], [0.075, 0.01], [0.02, 0.025], [0.018, 0.06], [0.035, 0.07], [0.036, 0.08], [0, 0.08]]), M('brass-antique'), [x + 0.7, 0.4, 0.9]);
    add(metreRound(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 24, 1), 0.14, 0.16).translate(0, 0.08, 0), M('candle-wax'), [x + 0.7, 0.48, 0.9]);
    add(new THREE.SphereGeometry(0.008, 10, 8).scale(1, 2.4, 1), createEmissiveMaterial('candle-flame'), [x + 0.7, 0.665, 0.9]);
    light('candle-flame', [x + 0.7, 0.69, 0.9]);
    views.push({ id: 'chair', label: 'Leather chair seat and candle', position: [x + 1.1, 1.15, 2.1], target: [x + 0.25, 0.55, 0.7] });
  }

  /* ---- 5. desk with parchment ---- */
  {
    const x = 23;
    add(box(3.0, 0.02, 3.0), M('floorboards'), [x, 0, 0.6]);
    add(box(1.2, 0.04, 0.65, 'x'), M('wood-polished-honey'), [x, 0.74, 0.6]);
    add(box(1.2, 0.74, 0.04, 'x'), M('wood-polished-honey'), [x, 0, 0.3]);
    for (const dx of [-0.58, 0.58]) add(box(0.04, 0.74, 0.6, 'y'), M('wood-polished-honey'), [x + dx, 0, 0.6]);
    // sheets: slightly curled planes, one rotated
    const sheet = (w: number, d: number, curl: number) => {
      const g = new THREE.PlaneGeometry(w, d, 16, 1).rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, curl * (p.getX(i) / (w / 2)) ** 2);
      g.computeVertexNormals();
      return metreUv(g);
    };
    add(sheet(0.21, 0.297, 0.006), M('parchment'), [x - 0.15, 0.782, 0.62], [0, 0.18, 0]);
    add(sheet(0.21, 0.297, 0.004), M('parchment'), [x + 0.12, 0.781, 0.58], [0, -0.1, 0]);
    add(lathe([[0, 0], [0.03, 0], [0.035, 0.03], [0.015, 0.05], [0.016, 0.06], [0, 0.06]], 24), M('ceramic-earthen'), [x + 0.42, 0.78, 0.45]);
    add(lathe([[0, 0], [0.05, 0], [0.055, 0.012], [0.02, 0.03], [0.012, 0.22], [0.035, 0.24], [0, 0.245]]), M('brass-antique'), [x - 0.45, 0.78, 0.4]);
    add(metreRound(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 20), 0.126, 0.12).translate(0, 0.06, 0), M('candle-wax'), [x - 0.45, 1.02, 0.4]);
    add(new THREE.SphereGeometry(0.007, 10, 8).scale(1, 2.4, 1), createEmissiveMaterial('candle-flame'), [x - 0.45, 1.155, 0.4]);
    light('candle-flame', [x - 0.45, 1.18, 0.4]);
    views.push({ id: 'desk', label: 'Desk with parchment', position: [x + 0.25, 1.45, 1.45], target: [x, 0.78, 0.55] });
  }

  /* ---- 6. slate roof edge with deodar eave and rafters, rock wall below, iron snow guard ---- */
  {
    const x = 29;
    const roof = new THREE.Group();
    roof.position.set(x, 2.4, 0);
    roof.rotation.x = 0.42;
    root.add(roof);
    add(box(3.4, 0.06, 2.4), M('slate-roof'), [0, 0, -1.0], [0, 0, 0], roof);
    add(box(3.4, 0.05, 0.6), M('slate-cleft'), [0, 0.06, 0.25], [0, 0, 0], roof);
    add(box(3.6, 0.14, 0.16, 'x'), M('deodar-aged'), [0, -0.16, 0.42], [0, 0, 0], roof);
    for (let i = -1.5; i <= 1.5; i += 0.6) add(box(0.1, 0.12, 0.6, 'z'), M('deodar-aged'), [i, -0.13, 0.3], [0, 0, 0], roof);
    add(box(3.4, 0.03, 0.03, 'x'), M('iron-wrought'), [0, 0.12, 0.38], [0, 0, 0], roof);
    // a Kath-Kuni wall under the eave: dry-stone courses between deodar beams (as in the references)
    for (const [y0, h] of [[0, 0.55], [0.73, 0.55], [1.46, 0.6]] as [number, number][]) {
      add(box(3.4, h, 0.45), M('stone-wall'), [x, y0, -0.7]);
      add(box(3.5, 0.18, 0.5, 'x'), M('deodar-aged'), [x, y0 + h, -0.7]);
    }
    views.push({ id: 'roof', label: 'Slate roof edge', position: [x + 2.6, 1.7, 3.4], target: [x, 2.3, 0] });
  }

  /* ---- 7. hearth with fire, and fairy lights over the whole gallery ---- */
  {
    const x = 35;
    // individual stones (the plain-rock material's intended use), merged into one mesh: one draw call
    add(stoneBlocks([[-0.8, 0, -0.5, 1.6, 0.35, 1.0], [-0.8, 0.35, -0.55, 1.6, 1.4, 0.3], [-0.8, 0.35, -0.25, 0.3, 1.0, 0.6], [0.5, 0.35, -0.25, 0.3, 1.0, 0.6]], 7),
      M('stone-rock'), [x, 0, 0]);
    add(box(1.8, 0.14, 1.0, 'x'), M('deodar-aged'), [x, 1.35, -0.1]);
    add(box(1.0, 0.04, 0.6), M('iron-wrought'), [x, 0.35, 0.05]);
    for (const [dx, h, s] of [[0, 0.42, 0.11], [-0.14, 0.3, 0.08], [0.15, 0.33, 0.085]] as [number, number, number][]) {
      fireMeshes.push(add(new THREE.ConeGeometry(s, h, 12, 1, true).translate(0, h / 2, 0), createEmissiveMaterial('fire'), [x + dx, 0.39, 0.05]));
    }
    for (const dx of [-0.2, 0, 0.2]) add(metreRound(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 10), 0.25, 0.5).rotateZ(Math.PI / 2), M('wood-weathered-exterior'), [x + dx * 0.3, 0.42, 0.05 + dx], [0, dx * 4, 0]);
    light('fire', [x, 0.8, 0.5]);
    views.push({ id: 'hearth', label: 'Hearth: stone, iron grate, fire', position: [x + 0.9, 1.3, 2.6], target: [x, 0.7, 0] });
  }
  {
    // fairy lights: one string of bulbs along the front of the stations (shared emissive, two shared point lights)
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.025, 10, 8), createEmissiveMaterial('fairy-lights'), 90);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 90; i++) {
      const t = i / 89, xx = -1 + t * 38;
      const sag = 0.25 * Math.sin(((xx + 1) / 6.33) * Math.PI) ** 2;
      bulbs.setMatrixAt(i, m.makeTranslation(xx, 3.1 - sag, 3.0));
    }
    root.add(bulbs);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 38, 4).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#1a1714' }));
    wire.position.set(18, 3.0, 3.0);
    root.add(wire);
    views.push({ id: 'overview', label: 'Overview', position: [18, 6.5, 14], target: [18, 1, 0] });
  }

  /* ---- textiles (ML2): cushions on a bench, rugs on floorboards, a blanket over a chair, a shawl on a rail, an embroidered panel ---- */
  const cloth = (id: string, override?: Record<string, number | string>) => {
    const key = `${id}:cloth:${JSON.stringify(override ?? {})}`;
    if (!mats.has(key)) mats.set(key, createTownMaterial(id, { side: THREE.DoubleSide, override }));
    return mats.get(key)!;
  };
  {
    const x = 41;
    add(box(3.0, 0.02, 2.4), M('floorboards'), [x, 0, 0.6]);
    add(box(1.8, 0.08, 0.5, 'x'), M('deodar-aged'), [x, 0.4, 0.2]);
    for (const dx of [-0.8, 0.8]) add(box(0.1, 0.4, 0.45, 'y'), M('deodar-aged'), [x + dx, 0, 0.2]);
    add(box(1.8, 0.5, 0.08, 'x'), M('deodar-aged'), [x, 0.48, -0.05]);
    const cushion = (w: number, h: number, d: number) => metreUv(new RoundedBoxGeometry(w, h, d, 5, Math.min(h, d) * 0.45).translate(0, h / 2, 0));
    add(cushion(0.55, 0.09, 0.42), cloth('cushion-upholstery'), [x - 0.45, 0.48, 0.22]);
    add(cushion(0.55, 0.09, 0.42), cloth('cushion-upholstery', { tint: '#6a7f9a', brightness: 1.3 }), [x + 0.15, 0.48, 0.22]);
    add(cushion(0.42, 0.38, 0.12), cloth('kashmiri-sozni'), [x - 0.1, 0.56, 0.04], [-0.15, 0.1, 0]);
    const plain = cloth('wool-himalayan', { tint: '#7d2a2a', brightness: 1.0 }); // the muted madder colourway
    const back = add(cushion(0.42, 0.38, 0.12), plain, [x + 0.5, 0.56, 0.04], [-0.12, -0.12, 0]);
    // piping round the face seam and a tufted button: cheap details that make a plain cushion read as made, not moulded
    const piping = new THREE.Mesh(new THREE.TubeGeometry(roundedRectPath(0.42, 0.38, 0.05), 96, 0.006, 6, true), cloth('wool-himalayan', { tint: '#5a0d1b', brightness: 0.8 }));
    piping.position.set(0, 0.19, 0);
    back.add(piping);
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8).scale(1, 1, 0.5), cloth('wool-himalayan', { tint: '#5a0d1b', brightness: 0.8 }));
    button.position.set(0, 0.19, 0.06);
    back.add(button);
    add(cushion(0.42, 0.38, 0.12), cloth('kashmiri-sozni-charcoal'), [x - 0.62, 0.56, 0.05], [-0.14, 0.18, 0]);
    add(metreRound(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 24).rotateZ(Math.PI / 2), 0.57, 0.5), cloth('linen-natural'), [x + 0.75, 0.57, 0.25]);
    hangingLantern([x + 0.95, 1.55, 0.75]);
    views.push({ id: 'cushions', label: 'Cushions on a deodar bench', position: [x + 0.4, 1.15, 1.9], target: [x, 0.55, 0.2] });
    views.push({ id: 'cushions-1.5m', label: 'Cushions at 1.5 m (sozni and plain wool)', position: [x + 0.35, 1.05, 1.5], target: [x + 0.15, 0.65, 0.1] });
  }
  {
    // the rug room (behind the stations): every library rug in its three sizes, each with the shared fringe
    const x = 47, z = -9.4;
    add(box(12.4, 0.02, 7.6), M('floorboards'), [x + 0.2, 0, z]);
    const rug = (id: string, size: [number, number], px: number, pz: number, ry: number, seed: number) => {
      const g = new THREE.BoxGeometry(size[0], 0.012, size[1]).translate(size[0] / 2, 0.006, size[1] / 2);
      metreUv(g);
      add(g, cloth(id), [px, 0.02, pz], [0, ry, 0]);
      const f = new THREE.Mesh(createRugFringe(size, { top: 0.012, seed }), cloth('rug-fringe'));
      f.position.set(px, 0.02, pz);
      f.rotation.y = ry;
      f.receiveShadow = true;
      root.add(f);
    };
    rug('rug-kashmiri-pile-large', [3.6, 2.6], x - 5.5, z - 3.2, 0, 1);
    rug('rug-kashmiri-pile', [2.0, 1.4], x - 1.2, z - 2.6, 0.03, 2);
    rug('rug-kashmiri-pile-runner', [2.6, 0.8], x + 1.6, z - 2.3, 0, 3);
    rug('rug-dhurrie-large', [3.6, 2.6], x - 5.5, z + 0.3, 0, 4);
    rug('rug-dhurrie', [2.0, 1.4], x - 1.2, z + 1.0, -0.04, 5);
    rug('rug-dhurrie-runner', [2.6, 0.8], x + 1.6, z + 1.3, 0, 6);
    hangingLantern([x - 2.0, 1.9, z - 0.2]);
    hangingLantern([x + 3.0, 1.9, z - 0.2]);
    views.push({ id: 'rugs', label: 'Rugs: runner, medium and large, with fringes', position: [x + 0.4, 6.2, z + 6.4], target: [x - 0.8, 0, z - 0.3] });
    views.push({ id: 'rug-fringe', label: 'Rug fringe close up', position: [x + 1.55, 0.55, z - 0.9], target: [x + 0.8, 0.02, z - 1.9] });
  }

  {
    const x = 53;
    add(box(3.0, 0.02, 2.6), M('floorboards'), [x, 0, 0.6]);
    const frame = M('wood-polished-walnut');
    for (const [dx, dz] of [[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.24], [0.26, 0.24]]) add(box(0.05, 0.45, 0.05, 'y'), frame, [x + dx, 0, 0.6 + dz]);
    add(box(0.58, 0.05, 0.54), frame, [x, 0.45, 0.6]);
    for (const dx of [-0.26, 0.26]) add(box(0.05, 0.6, 0.05, 'y'), frame, [x + dx, 0.5, 0.36]);
    add(box(0.58, 0.07, 0.05, 'x'), frame, [x, 1.05, 0.36]);
    // a blanket thrown over the back and seat, hanging in front: a drape along a path in the y-z plane
    const path: [number, number][] = [[0.05, 0.95], [0.45, 0.92], [0.52, 0.85], [0.52, 0.42], [1.06, 0.4], [1.12, 0.33], [1.14, 0.2]]; // front hem, seat, up the back, over
    add(drape(path, 0.7, 0, Infinity, 0.02), cloth('blanket-wool'), [x, 0, 0.0]);
    hangingLantern([x + 0.75, 1.5, 1.1]);
    views.push({ id: 'blanket', label: 'Woollen blanket over a chair', position: [x + 1.3, 1.2, 2.2], target: [x, 0.6, 0.6] });
  }
  {
    const x = 59;
    add(box(3.0, 0.02, 2.4), M('floorboards'), [x, 0, 0.6]);
    for (const dx of [-0.6, 0.6]) add(box(0.07, 1.5, 0.07, 'y'), M('deodar-aged'), [x + dx, 0, 0.3]);
    add(metreRound(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 16).rotateZ(Math.PI / 2), 0.16, 1.3), M('wood-polished-walnut'), [x, 1.42, 0.3]);
    // a shawl over the rail: Himalayan wool ground with Kullu-style border bands at both ends
    const path: [number, number][] = [[0.25, 0.42], [1.38, 0.35], [1.48, 0.32], [1.5, 0.3], [1.48, 0.28], [1.38, 0.25], [0.25, 0.18]];
    const band = 0.25;
    const length = pathLength(path);
    add(drape(path, 0.9, 0, band), cloth('kullu-shawl-border'), [x, 0, 0]);
    add(drape(path, 0.9, band, length - band), cloth('wool-himalayan', { tint: '#e9ddc3', brightness: 1.0 }), [x, 0, 0]);
    add(drape(path, 0.9, length - band, length), cloth('kullu-shawl-border'), [x, 0, 0]);
    hangingLantern([x + 0.95, 1.6, 0.9]);
    views.push({ id: 'shawl', label: 'Kullu-style shawl on a rail', position: [x + 0.7, 1.2, 2.0], target: [x, 0.9, 0.3] });
  }
  {
    const x = 65;
    add(box(3.2, 2.6, 0.3), M('plaster-lime'), [x, 0, -0.3]);
    add(box(3.2, 0.02, 2.4), M('floorboards'), [x, 0, 0.9]);
    // a framed sozni panel, a linen-covered table and a cotton curtain
    const panel = new THREE.PlaneGeometry(0.9, 0.65);
    metreUv(panel);
    add(panel, cloth('kashmiri-sozni'), [x - 0.6, 1.45, -0.13]);
    const frame = M('wood-polished-walnut');
    add(box(1.0, 0.05, 0.04, 'x'), frame, [x - 0.6, 1.1, -0.13]);
    add(box(1.0, 0.05, 0.04, 'x'), frame, [x - 0.6, 1.775, -0.13]);
    for (const dx of [-0.475, 0.475]) add(box(0.05, 0.725, 0.04, 'y'), frame, [x - 0.6 + dx, 1.1, -0.13]);
    add(box(0.7, 0.72, 0.5), M('wood-polished-honey'), [x + 0.7, 0, 0.25]);
    const cover: [number, number][] = [[0.5, 0.27], [0.74, 0.27], [0.74, -0.27], [0.5, -0.27]];
    add(drape(cover, 0.84, 0, Infinity, 0.004), cloth('linen-natural'), [x + 0.7, 0, 0.25]);
    const curtain = new THREE.PlaneGeometry(0.8, 1.6, 40, 1);
    const cp = curtain.attributes.position;
    for (let i = 0; i < cp.count; i++) cp.setZ(i, 0.04 * Math.sin(cp.getX(i) * 30) + 0.01 * Math.sin(cp.getX(i) * 71));
    curtain.computeVertexNormals();
    metreUv(curtain);
    add(curtain, cloth('cotton-soft'), [x + 1.15, 1.6, -0.08]);
    hangingLantern([x - 0.05, 1.85, 0.55]);
    views.push({ id: 'embroidery', label: 'Embroidered panel, linen, cotton', position: [x + 0.2, 1.4, 2.6], target: [x, 1.1, 0] });
    views.push({ id: 'sozni-close', label: 'Sozni embroidery close up (0.5 m)', position: [x - 0.45, 1.52, 0.38], target: [x - 0.6, 1.45, -0.13] });
    views.push({ id: 'sozni-2m', label: 'Sozni embroidery at 2 m', position: [x - 0.2, 1.55, 1.85], target: [x - 0.6, 1.45, -0.13] });
  }

  /* ---- swatch row: one sphere and one flat panel per material, labelled ---- */
  const swatchZ = 8;
  CATALOGUE.materials.forEach((def, i) => {
    const x = i * 1.6;
    const m = M(def.id);
    add(box(1.2, 1.2, 0.06), m, [x, 0.05, swatchZ - 0.5]);
    add(metreRound(new THREE.SphereGeometry(0.32, 48, 24), 2 * Math.PI * 0.32, Math.PI * 0.32), m, [x, 0.42, swatchZ + 0.15]);
    add(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 24), new THREE.MeshStandardMaterial({ color: '#55524e', roughness: 0.9 }), [x, 0, swatchZ + 0.15]);
    root.add(label(def.label, [x, 1.42, swatchZ - 0.45]));
    views.push({ id: `m:${def.id}`, label: def.label, position: [x + 0.5, 1.05, swatchZ + 2.6], target: [x, 0.7, swatchZ - 0.2] });
    if (i % 3 === 1) {
      const l = new THREE.PointLight('#ffb066', 0, 6, 2);
      l.position.set(x, 1.9, swatchZ + 1.3);
      root.add(l);
      lanterns.push(l);
    }
  });
  CATALOGUE.emissive.forEach((e, i) => {
    const x = i * 1.6;
    add(new THREE.SphereGeometry(0.12, 24, 16), createEmissiveMaterial(e.id), [x, 0.5, swatchZ + 3.2]);
    root.add(label(e.label, [x, 0.85, swatchZ + 3.2]));
    views.push({ id: `e:${e.id}`, label: e.label, position: [x + 0.3, 0.8, swatchZ + 4.6], target: [x, 0.5, swatchZ + 3.2] });
  });

  return { root, views, lamps, lanterns, materials: mats, fireMeshes };
}

/** A rounded rectangle in the x-y plane (width w, height h, corner radius r), closed: for piping round a cushion face. */
function roundedRectPath(w: number, h: number, r: number): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const x = w / 2 - r, y = h / 2 - r;
  const pts: [number, number][] = [];
  for (const [cx, cy, a0] of [[x, y, 0], [-x, y, Math.PI / 2], [-x, -y, Math.PI], [x, -y, 1.5 * Math.PI]] as [number, number, number][]) {
    for (let i = 0; i <= 6; i++) { const a = a0 + (i / 6) * (Math.PI / 2); pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  }
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    path.add(new THREE.LineCurve3(new THREE.Vector3(ax, ay, 0), new THREE.Vector3(bx, by, 0)));
  }
  return path;
}

/** Length of a polyline in the y-z plane. */
function pathLength(path: [number, number][]): number {
  let l = 0;
  for (let i = 1; i < path.length; i++) l += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return l;
}

/**
 * A cloth draped along a path of [y, z] points (the cloth's length), `width` metres wide in x and centred on x = 0, from
 * s0 to s1 metres along the path. UVs in metres (u across, v along from s0 + vOffset). Soft folds across the width; `lift`
 * pushes the cloth off the surface it lies on, to the left of the direction of travel in the y-z plane (so a path should run
 * upwards on the side facing +z).
 */
function drape(path: [number, number][], width: number, s0: number, s1: number, lift = 0.015, vOffset = 0): THREE.BufferGeometry {
  const total = pathLength(path);
  const a = Math.max(0, s0), b = Math.min(total, s1);
  const seg = Math.max(8, Math.round((b - a) / 0.02));
  const g = new THREE.PlaneGeometry(width, b - a, 30, seg);
  const p = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const at = (s: number) => {
    let acc = 0;
    for (let i = 1; i < path.length; i++) {
      const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      if (acc + l >= s || i === path.length - 1) {
        const t = Math.min(1, (s - acc) / l);
        const y = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, z = path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t;
        const ny = -(path[i][1] - path[i - 1][1]) / l, nz = (path[i][0] - path[i - 1][0]) / l; // the side the cloth lifts to
        return [y, z, ny, nz];
      }
      acc += l;
    }
    return [path[0][0], path[0][1], 0, 1];
  };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const s = a + (p.getY(i) + (b - a) / 2);
    const [y, z, ny, nz] = at(s);
    const fold = lift + 0.012 * Math.sin(x * 23 + s * 3) * Math.min(1, s * 4) + 0.006 * Math.sin(x * 57);
    p.setXYZ(i, x, y + ny * fold, z + nz * fold);
    uv.setXY(i, x + width / 2, s - a + vOffset);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Dry-laid stones filling boxes [x, y, z, w, h, d] (min corner + size): courses 12-22 cm high, stones 22-50 cm long with 1 cm
 * gaps, each slightly turned and with its own UV offset so no two stones show the same patch of texture. One merged geometry.
 */
function stoneBlocks(boxes: [number, number, number, number, number, number][], seed: number): THREE.BufferGeometry {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const parts: THREE.BufferGeometry[] = [];
  for (const [bx, by, bz, bw, bh, bd] of boxes) {
    for (let y = by; y < by + bh - 0.05;) {
      const h = Math.min(0.1 + rnd() * 0.14, by + bh - y);
      for (let x = bx + (rnd() * 0.15); x < bx + bw - 0.08;) {
        const w = Math.min(0.22 + rnd() * 0.28, bx + bw - x);
        // rounded, slightly irregular stones (not bricks): chamfered edges, uneven faces, varied depth
        const r = Math.min(0.035, (h - 0.012) * 0.3);
        const g = new RoundedBoxGeometry(w - 0.012, h - 0.012, bd * (0.9 + rnd() * 0.1), 2, r);
        const pos = g.attributes.position as THREE.BufferAttribute;
        const bump = rnd() * 6;
        for (let i = 0; i < pos.count; i++) {
          const k = 1 + 0.06 * Math.sin(pos.getX(i) * 31 + bump) * Math.cos(pos.getY(i) * 23 + bump);
          pos.setXYZ(i, pos.getX(i) * (1 + 0.04 * Math.sin(pos.getY(i) * 40 + bump)), pos.getY(i) * k, pos.getZ(i));
        }
        g.computeVertexNormals();
        metreUv(g);
        const uv = g.attributes.uv as THREE.BufferAttribute;
        const du = rnd() * 3, dv = rnd() * 3;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
        g.rotateY((rnd() - 0.5) * 0.06).rotateZ((rnd() - 0.5) * 0.04);
        g.translate(x + w / 2, y + h / 2, bz + bd / 2 + (rnd() - 0.5) * 0.03);
        parts.push(g.index ? g.toNonIndexed() : g);
        x += w;
      }
      y += h;
    }
  }
  return mergeGeometries(parts);
}

function label(text: string, p: [number, number, number]): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const c = canvas.getContext('2d')!;
  c.fillStyle = 'rgba(10,10,14,0.6)';
  c.fillRect(0, 0, 512, 64);
  c.fillStyle = '#f2ead8';
  c.font = '26px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text.length > 38 ? `${text.slice(0, 37)}…` : text, 256, 33);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, toneMapped: false }));
  s.scale.set(1.5, 0.19, 1);
  s.position.set(...p);
  return s;
}
