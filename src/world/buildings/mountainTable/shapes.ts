import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Procedural shapes for The Mountain Table: soft snow, turned posts, brackets, bells, cups and garlands.
 * All return plain BufferGeometry in their own frame; the Kit places and merges them.
 */

/** Smooth value noise in 2D, seeded; returns 0..1. */
export function noise2(seed: number) {
  const hash = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

/**
 * A soft, irregular snow blanket on a roof slope. Frame: the ridge runs along x through the origin; the slope falls
 * towards +z at `pitch`. Thickness varies with noise, thins at the gable ends, and rolls over the eave in a rounded lip
 * that hangs a little below it. Vertex colours shade hollows faintly blue.
 */
export function snowSlope(length: number, slopeLength: number, pitch: number, seed: number, thickness = 0.18, ridgeTaper = 0): THREE.BufferGeometry {
  const n = noise2(seed);
  const nx = Math.max(8, Math.round(length / 0.12)), nv = Math.max(6, Math.round(slopeLength / 0.15)), lip = 5;
  const down = new THREE.Vector3(0, -Math.sin(pitch), Math.cos(pitch));
  const up = new THREE.Vector3(0, Math.cos(pitch), Math.sin(pitch));
  const pos: number[] = [], col: number[] = [], uv: number[] = [];
  const rows = nv + 1 + lip;
  const depth = (x: number, v: number) => {
    const edge = Math.min(1, (length / 2 - Math.abs(x)) / 0.3); // thin out at the gable ends
    const bumps = 0.65 + 0.5 * n(x * 1.1, v * 1.4) + 0.25 * n(x * 3.7 + 9, v * 3.1);
    return thickness * Math.max(0.15, edge) * bumps;
  };
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i <= nx; i++) {
      const x = -length / 2 + (i / nx) * length;
      let p: THREE.Vector3, shade: number;
      if (r <= nv) {
        const v = (r / nv) * slopeLength;
        const taper = ridgeTaper > 0 ? Math.min(1, v / ridgeTaper) ** 2 : 1; // thin near the ridge where asked
        const t = depth(x, v) * (r === 0 ? 0.6 : 1) * Math.max(0.05, taper);
        p = down.clone().multiplyScalar(v).addScaledVector(up, t);
        shade = 0.9 + 0.1 * Math.min(1, t / thickness);
      } else {
        // the lip: a quarter-roll over the eave, sagging between irregular high points
        const k = (r - nv) / lip, phi = k * Math.PI * 0.75;
        const t = depth(x, slopeLength);
        const sag = 0.04 * n(x * 2.3, 5) * k;
        p = down.clone().multiplyScalar(slopeLength + Math.sin(phi) * t * 0.9).addScaledVector(up, Math.cos(phi) * t - sag);
        shade = 0.86 + 0.1 * (1 - k);
      }
      pos.push(x, p.y, p.z); // the slope's own vectors have no x: x runs along the ridge
      col.push(shade * 0.97, shade * 0.98, shade);
      uv.push(x / 2, (r / rows) * slopeLength / 2);
    }
  }
  const index: number[] = [];
  for (let r = 0; r < rows - 1; r++) for (let i = 0; i < nx; i++) {
    const a = r * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); // kept by the Kit when no colour is given
  return g;
}

/** A soft snow pad (sills, benches, post tops): a rounded box with a lumpy top. */
export function snowPad(w: number, h: number, d: number, seed: number): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(h, w, d) * 0.45);
  const n = noise2(seed), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) p.setY(i, p.getY(i) * (0.7 + 0.6 * n(p.getX(i) * 6, p.getZ(i) * 6)));
  }
  g.computeVertexNormals();
  return g;
}

/** A turned, eight-sided wooden post (chamfered like carved deodar posts), from the floor to `height`. */
export function turnedPost(height: number, radius = 0.085): THREE.BufferGeometry {
  const r = radius, h = height;
  const profile = [
    [r * 1.35, 0], [r * 1.35, 0.06], [r * 1.15, 0.09], [r * 1.15, 0.16], [r * 0.95, 0.2],
    [r, h * 0.45], [r * 0.85, h * 0.5], [r, h * 0.55],
    [r, h - 0.32], [r * 1.2, h - 0.28], [r * 1.2, h - 0.22], [r * 0.95, h - 0.18], [r * 1.4, h - 0.08], [r * 1.4, h], [0, h],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry([new THREE.Vector2(0, 0), ...profile], 8);
}

/** A carved roof bracket in the x-y plane (x along the beam, y up), `size` tall, `depth` thick, centred on z = 0. */
export function bracket(size: number, depth: number, mirror = false): THREE.BufferGeometry {
  const s = mirror ? -1 : 1, k = size;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(s * 0.13 * k, 0);
  shape.bezierCurveTo(s * 0.14 * k, 0.35 * k, s * 0.42 * k, 0.6 * k, s * k, 0.66 * k);
  // small scallops along the lower edge
  shape.lineTo(s * k, 0.8 * k);
  shape.lineTo(s * 0.86 * k, 0.86 * k);
  shape.lineTo(s * 0.86 * k, k);
  shape.lineTo(0, k);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** A small brass bell (opening downwards), height h. */
export function bell(h: number): THREE.BufferGeometry {
  const pts = [[0.02, 1], [0.18, 0.98], [0.3, 0.85], [0.34, 0.55], [0.42, 0.2], [0.55, 0.04], [0.56, 0], [0.5, 0.02], [0.38, 0.2], [0.3, 0.55]]
    .map(([x, y]) => new THREE.Vector2(x * h, y * h));
  return new THREE.LatheGeometry(pts, 12);
}

/** A hand-thrown mug or cup (open top), height h, radius r. */
export function cup(h: number, r: number): THREE.BufferGeometry {
  const pts = [[0, 0], [r * 0.85, 0], [r, 0.08 * h], [r * 1.02, h], [r * 0.92, h], [r * 0.9, 0.12 * h], [0, 0.12 * h]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 14);
}

/** A round-bellied kettle body with a lid knob; spout and handle are added separately. */
export function kettleBody(h: number, r: number): THREE.BufferGeometry {
  const pts = [[0, 0], [r * 0.75, 0], [r, 0.25 * h], [r * 0.95, 0.6 * h], [r * 0.55, 0.85 * h], [r * 0.45, 0.88 * h], [r * 0.15, 0.95 * h], [r * 0.12, h], [0, h]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 16);
}

/** A stone mortar (khal-batta / ginger crusher). */
export function mortar(h: number, r: number): THREE.BufferGeometry {
  const pts = [[0, 0], [r * 0.8, 0], [r, 0.3 * h], [r, h], [r * 0.75, h], [r * 0.6, 0.45 * h], [0, 0.4 * h]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 14);
}

/** Lampshade (fabric drum or copper dome), open at both ends; y = 0 at the bottom rim. */
export function shade(h: number, rBottom: number, rTop: number, dome = false): THREE.BufferGeometry {
  const pts = dome
    ? [[rBottom, 0], [rBottom * 0.98, h * 0.2], [rBottom * 0.8, h * 0.6], [rTop * 1.4, h * 0.9], [rTop, h]]
    : [[rBottom, 0], [rBottom * 0.97, h * 0.05], [rTop * 1.02, h * 0.95], [rTop, h]];
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 20);
}

/** Points along a hanging garland between a and b, sagging by `sag` in the middle. */
export function swag(a: THREE.Vector3, b: THREE.Vector3, sag: number, steps: number): THREE.Vector3[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return a.clone().lerp(b, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0));
  });
}

/** A rounded box: soft furniture, cushions and blankets. */
export function soft(w: number, h: number, d: number, radius: number): THREE.BufferGeometry {
  // small pieces need fewer rounding steps
  const segments = Math.max(w, h, d) < 0.3 ? 1 : 2;
  return new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, w / 2, h / 2, d / 2));
}
