"""Geometry helpers for the vegetation generator: tapered tubes (trunks, branches), picture cards (needles, blossom,
leaves), small solids (cones, pebbles). Y is up, units are metres. Pure numpy; deterministic for a given seed."""
import math

import numpy as np

UP = np.array([0.0, 1.0, 0.0])


def norm(v):
    v = np.asarray(v, dtype=np.float64)
    if v.ndim == 1:  # fast path: most calls are single vectors
        n = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
        return v / max(n, 1e-9)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-9)


def cross(a, b):
    """Cross product; much faster than np.cross for single 3-vectors."""
    if np.ndim(a) == 1 and np.ndim(b) == 1:
        return np.array([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]])
    return np.cross(a, b)


class Mesh:
    """Growing triangle list for one material."""

    def __init__(self):
        self.p, self.n, self.uv, self.veg, self.idx = [], [], [], [], []
        self.count = 0

    def empty(self):
        return self.count == 0

    def add(self, p, n, uv, veg, tris):
        p = np.asarray(p, dtype=np.float32)
        self.p.append(p)
        self.n.append(np.asarray(n, dtype=np.float32))
        self.uv.append(np.asarray(uv, dtype=np.float32))
        veg = np.asarray(veg, dtype=np.float64)
        if veg.ndim == 1:
            veg = np.repeat(veg[None, :], len(p), axis=0)
        self.veg.append(veg)
        self.idx.append(np.asarray(tris, dtype=np.int64) + self.count)
        self.count += len(p)

    def triangles(self):
        return sum(len(i) for i in self.idx) // 3

    def arrays(self):
        idx = np.concatenate(self.idx).astype(np.uint16 if self.count < 65536 else np.uint32)
        veg = np.clip(np.round(np.concatenate(self.veg) * 255), 0, 255).astype(np.uint8)
        n = norm(np.concatenate(self.n)).astype(np.float32)
        return np.concatenate(self.p), n, np.concatenate(self.uv), veg, idx


def frames(points):
    """Parallel-transport frames (tangent, normal, binormal) along a polyline: tubes do not twist."""
    pts = np.asarray(points, dtype=np.float64)
    t = np.gradient(pts, axis=0) if len(pts) > 2 else np.repeat((pts[1:] - pts[:1]), len(pts), axis=0)
    t = norm(t)
    ref = np.array([1.0, 0, 0]) if abs(t[0][1]) > 0.9 else UP
    n = [norm(cross(t[0], ref))]
    for i in range(1, len(pts)):
        b = cross(t[i - 1], t[i])
        if np.linalg.norm(b) < 1e-8:
            n.append(n[-1])
            continue
        b = norm(b)
        ang = np.arccos(np.clip(np.dot(t[i - 1], t[i]), -1, 1))
        v = n[-1]
        v = v * np.cos(ang) + cross(b, v) * np.sin(ang) + b * np.dot(b, v) * (1 - np.cos(ang))  # Rodrigues
        n.append(norm(v))
    n = np.array(n)
    return t, n, cross(t, n)


def tube(mesh, points, radii, sides, veg_at, tile=1.0, cap=False):
    """Tapered tube along points. veg_at(i) -> (wind, snow, ao, kind) per ring. UVs in metres / tile: u around, v along."""
    pts = np.asarray(points, dtype=np.float64)
    t, nrm, bin_ = frames(pts)
    k = len(pts)
    circ = max(1, round(2 * np.pi * float(radii[0]) / tile))  # whole repeats around the base, so the seam matches
    ang = np.linspace(0, 2 * np.pi, sides + 1)
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    P, N, UV, V = [], [], [], []
    for i in range(k):
        ring_n = np.cos(ang)[:, None] * nrm[i] + np.sin(ang)[:, None] * bin_[i]
        P.append(pts[i] + ring_n * radii[i])
        N.append(ring_n)
        UV.append(np.stack([ang / (2 * np.pi) * circ, np.full(sides + 1, seg[i] / tile)], axis=1))
        V.append(np.repeat(np.asarray(veg_at(i), dtype=np.float64)[None], sides + 1, axis=0))
    tris = []
    w = sides + 1
    for i in range(k - 1):
        for j in range(sides):
            a, b = i * w + j, i * w + j + 1
            c, d = a + w, b + w
            tris += [a, c, b, b, c, d]
    P, N, UV, V = np.concatenate(P), np.concatenate(N), np.concatenate(UV), np.concatenate(V)
    if cap:  # close the bottom (stumps, cut ends)
        centre = len(P)
        P = np.vstack([P, pts[0]])
        N = np.vstack([N, -t[0]])
        UV = np.vstack([UV, [0.5, 0]])
        V = np.vstack([V, V[0]])
        for j in range(sides):
            tris += [centre, j + 1, j]
    mesh.add(P, N, UV, V, tris)


def card(mesh, origin, axis_u, axis_v, rect, veg, normal=None, bend=0.0, snow_rows=None, droop_normal=0.0):
    """Picture card: origin = middle of the card's top edge (where it attaches); axis_u = half width vector,
    axis_v = full length vector (top to bottom of the picture). rect = (u0, v0, u1, v1) in the atlas (glTF UV, v down).
    bend curves the card along its length (droop) by that many metres at the far end. Normal defaults to the face normal.
    snow_rows = (top, tip): snow-catch multipliers along the card (a hanging tuft holds snow at its top, not its tip).
    droop_normal tips the normals of the drooping part outwards and down a little, so a curved spray shades softly."""
    o, au, av = (np.asarray(x, dtype=np.float64) for x in (origin, axis_u, axis_v))
    face = norm(cross(av, au))
    nn = face if normal is None else norm(normal)
    u0, v0, u1, v1 = rect
    rows = 3 if bend else 2
    P, UV, N, V = [], [], [], []
    veg = np.asarray(veg, dtype=np.float64)
    along = norm(av) if np.linalg.norm(av) > 1e-9 else UP
    for r in range(rows):
        f = r / (rows - 1)
        drop = UP * (-bend * f * f)
        P += [o - au + av * f + drop, o + au + av * f + drop]
        UV += [[u0, v0 + (v1 - v0) * f], [u1, v0 + (v1 - v0) * f]]
        n = norm(nn + (along - UP) * droop_normal * f) if droop_normal else nn
        N += [n, n]
        row = veg.copy()
        if snow_rows is not None:
            row[1] *= snow_rows[0] + (snow_rows[1] - snow_rows[0]) * f
        V += [row, row]
    tris = []
    for r in range(rows - 1):
        a = r * 2
        tris += [a, a + 2, a + 1, a + 1, a + 2, a + 3]
    mesh.add(P, N, UV, V, tris)


def blob(mesh, centre, radius, veg, rings=3, sides=5, squash=1.0, rng=None, rough=0.0, tile=0.3):
    """Low-poly lumpy ellipsoid (pine cone body, berry, pebble)."""
    P, N, UV = [], [], []
    for i in range(rings + 1):
        phi = np.pi * i / rings
        for j in range(sides + 1):
            th = 2 * np.pi * j / sides
            d = np.array([np.sin(phi) * np.cos(th), np.cos(phi), np.sin(phi) * np.sin(th)])
            r = radius * (1 + (rng.uniform(-rough, rough) if rng is not None and 0 < i < rings and j < sides else 0))
            P.append(centre + d * r * np.array([1, squash, 1]))
            N.append(d)
            UV.append([j / sides * 2 * np.pi * radius / tile, phi * radius / tile])
    w = sides + 1
    tris = []
    for i in range(rings):
        for j in range(sides):
            a, b = i * w + j, i * w + j + 1
            tris += [a, b, a + w, b, b + w, a + w]
    mesh.add(P, N, UV, veg, tris)


def rotate_y(v, ang):
    c, s = np.cos(ang), np.sin(ang)
    v = np.asarray(v, dtype=np.float64)
    return np.array([c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]])


def direction(azimuth, pitch):
    """Unit vector: azimuth around Y (radians), pitch above the horizon (radians, negative = down)."""
    return np.array([np.cos(pitch) * np.cos(azimuth), np.sin(pitch), np.cos(pitch) * np.sin(azimuth)])
