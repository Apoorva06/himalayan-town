/**
 * Hand-made pieces for the tree and its base, all from the shared craft atlas, drawn together as ONE BatchedMesh
 * (one draw call): papier-mache baubles, crochet flowers and snowflakes, brass bells, felted pom-poms, carved wooden
 * stars, kraft and cloth bundles, wrapped gifts, ground lanterns and the pierced brass topper star.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../../../ritual/logic';
import { cellRect, type CellName } from './craftAtlas';

const wrap = (t: number) => (t > 1 ? t % 1 : t < 0 ? (t % 1) + 1 : t);
/** Remap a geometry's 0..1 UVs into an atlas cell; keep only position, normal and uv; make it indexed. */
function inCell(g: THREE.BufferGeometry, cell: CellName, repeat: [number, number] = [1, 1]): THREE.BufferGeometry {
  const [u0, v0, u1, v1] = cellRect(cell);
  const src = g.index ? g.toNonIndexed() : g;
  const uv = src.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const u = wrap(uv.getX(i) * repeat[0]), v = wrap(uv.getY(i) * repeat[1]);
    uv.setXY(i, u0 + (u1 - u0) * u, v0 + (v1 - v0) * v);
  }
  for (const k of Object.keys(src.attributes)) if (!['position', 'normal', 'uv'].includes(k)) src.deleteAttribute(k);
  return src;
}
function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeVertices(mergeGeometries(parts));
  parts.forEach((p) => p.dispose());
  g.computeBoundingSphere();
  return g;
}
const thread = (len: number, top: number) => inCell(new THREE.BoxGeometry(0.004, len, 0.004).translate(0, top + len / 2, 0), 'thread');

export function bauble(cell: CellName): THREE.BufferGeometry {
  const ball = new THREE.SphereGeometry(0.075, 12, 8);
  ball.scale(1, 1.06, 1);
  return join([
    inCell(ball, cell),
    inCell(new THREE.CylinderGeometry(0.016, 0.022, 0.026, 8).translate(0, 0.085, 0), 'brass'),
    inCell(new THREE.TorusGeometry(0.011, 0.003, 4, 8).translate(0, 0.106, 0), 'brass'),
    thread(0.12, 0.115),
  ]);
}

export function crochetFlower(): THREE.BufferGeometry {
  const disc = new THREE.CircleGeometry(0.07, 36);
  const p = disc.getAttribute('position');
  for (let i = 1; i < p.count; i++) { // scalloped petals, gently cupped
    const x = p.getX(i), y = p.getY(i), a = Math.atan2(y, x);
    const k = 0.72 + 0.28 * Math.abs(Math.cos(a * 3));
    p.setXYZ(i, x * k, y * k, -0.012 * k);
  }
  disc.computeVertexNormals();
  const centre = new THREE.SphereGeometry(0.018, 8, 6).scale(1, 1, 0.6).translate(0, 0, 0.004);
  return join([inCell(disc, 'crochet'), inCell(centre, 'felt'), thread(0.12, 0.05)]);
}

export function crochetSnowflake(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const arm = new THREE.BoxGeometry(0.011, 0.078, 0.005).translate(0, 0.039, 0);
    const b1 = new THREE.BoxGeometry(0.008, 0.028, 0.005).translate(0, 0.014, 0).rotateZ(0.8).translate(0, 0.045, 0);
    const b2 = new THREE.BoxGeometry(0.008, 0.028, 0.005).translate(0, 0.014, 0).rotateZ(-0.8).translate(0, 0.045, 0);
    for (const g of [arm, b1, b2]) parts.push(inCell(g.rotateZ((k / 6) * Math.PI * 2), 'crochet'));
  }
  parts.push(inCell(new THREE.CylinderGeometry(0.018, 0.018, 0.006, 10).rotateX(Math.PI / 2), 'crochet'), thread(0.12, 0.08));
  return join(parts);
}

export function bell(): THREE.BufferGeometry {
  const prof = [[0.001, -0.06], [0.05, -0.058], [0.052, -0.05], [0.04, -0.03], [0.032, 0.0], [0.028, 0.025], [0.018, 0.04], [0.001, 0.045]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  return join([
    inCell(new THREE.LatheGeometry(prof, 12), 'brass'),
    inCell(new THREE.SphereGeometry(0.012, 6, 4).translate(0, -0.06, 0), 'brass'),
    inCell(new THREE.TorusGeometry(0.01, 0.003, 4, 8).translate(0, 0.055, 0), 'brass'),
    thread(0.1, 0.062),
  ]);
}

export function pompom(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.055, 2);
  const p = g.getAttribute('position'), r = rng(seed);
  const bumps = Array.from({ length: 7 }, () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = v.clone().normalize();
    const fluff = 1 + bumps.reduce((s, b) => s + 0.06 * Math.max(0, d.dot(b)) ** 6, 0) + 0.03 * Math.sin(v.x * 140 + v.y * 90);
    p.setXYZ(i, v.x * fluff, v.y * fluff, v.z * fluff);
  }
  g.computeVertexNormals();
  return join([inCell(g, 'felt'), thread(0.12, 0.055)]);
}

function starShape(points: number, outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? inner : outer;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i) s.lineTo(x, y); else s.moveTo(x, y);
  }
  s.closePath();
  return s;
}
/** Extruded shape with UVs normalised to 0..1 over its size (ExtrudeGeometry writes UVs in shape units). */
function extrude(shape: THREE.Shape, depth: number, bevel: number, size: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, wrap(uv.getX(i) / size + 0.5), wrap(uv.getY(i) / size + 0.5));
  g.translate(0, 0, -depth / 2);
  return g;
}

export function woodStar(): THREE.BufferGeometry {
  return join([
    inCell(extrude(starShape(5, 0.075, 0.032), 0.014, 0.003, 0.16), 'wood'),
    inCell(extrude(starShape(5, 0.04, 0.017), 0.006, 0, 0.16).translate(0, 0, 0.0095), 'woodPale'),
    thread(0.12, 0.072),
  ]);
}

export function bundle(cell: CellName): THREE.BufferGeometry {
  return join([
    inCell(new THREE.BoxGeometry(0.11, 0.085, 0.08), cell),
    inCell(new THREE.BoxGeometry(0.114, 0.089, 0.012), 'twine'),
    inCell(new THREE.BoxGeometry(0.012, 0.089, 0.084), 'twine'),
    inCell(new THREE.TorusGeometry(0.014, 0.004, 4, 8).translate(0, 0.055, 0), 'twine'),
    inCell(new THREE.TorusGeometry(0.014, 0.004, 4, 8).rotateY(Math.PI / 2).translate(0, 0.055, 0), 'twine'),
    thread(0.1, 0.06),
  ]);
}

/** A ground gift: a unit box (scaled per instance) with twine bands and a bow; no hanging thread. */
export function gift(cell: CellName): THREE.BufferGeometry {
  return join([
    inCell(new THREE.BoxGeometry(1, 1, 1), cell, [1, 1]),
    inCell(new THREE.BoxGeometry(1.01, 1.01, 0.07), 'twine'),
    inCell(new THREE.BoxGeometry(0.07, 1.01, 1.01), 'twine'),
    inCell(new THREE.TorusGeometry(0.1, 0.025, 4, 10).scale(1, 1, 0.6).translate(0.08, 0.56, 0), 'twine'),
    inCell(new THREE.TorusGeometry(0.1, 0.025, 4, 10).scale(1, 1, 0.6).translate(-0.08, 0.56, 0), 'twine'),
  ]);
}

/** A small hill lantern: iron frame and roof, four warm glowing panes (the panes glow through the shader, no light). */
export function lantern(): THREE.BufferGeometry {
  const parts = [
    inCell(new THREE.BoxGeometry(0.2, 0.03, 0.2).translate(0, 0.015, 0), 'iron'),
    inCell(new THREE.BoxGeometry(0.15, 0.2, 0.15).translate(0, 0.13, 0), 'glow'),
    inCell(new THREE.ConeGeometry(0.15, 0.1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.28, 0), 'iron'),
    inCell(new THREE.TorusGeometry(0.025, 0.006, 4, 8).translate(0, 0.35, 0), 'iron'),
  ];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.push(inCell(new THREE.BoxGeometry(0.018, 0.22, 0.018).translate(x * 0.08, 0.13, z * 0.08), 'iron'));
  return join(parts);
}

/** The topper: an eight-pointed brass star pierced like a hill lamp, lit from inside (the glow shows through the holes). */
export function topperStar(): THREE.BufferGeometry {
  const s = starShape(8, 0.55, 0.27);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 2, h = new THREE.Path();
    h.absarc(Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0.03, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const c = new THREE.Path(); c.absarc(0, 0, 0.07, 0, Math.PI * 2, true); s.holes.push(c);
  const ring = new THREE.Shape(); ring.absarc(0, 0, 0.13, 0, Math.PI * 2, false);
  const ringHole = new THREE.Path(); ringHole.absarc(0, 0, 0.1, 0, Math.PI * 2, true); ring.holes.push(ringHole);
  return join([
    inCell(extrude(s, 0.05, 0.012, 1.2), 'brass'),
    inCell(extrude(ring, 0.07, 0.006, 1.2), 'brass'),
    inCell(new THREE.CircleGeometry(0.25, 24), 'glow'), // the lit core inside the star, seen through the piercings
    inCell(new THREE.CylinderGeometry(0.025, 0.04, 0.4, 8).translate(0, -0.7, 0), 'brass'), // the spike it is tied on with
  ]);
}
