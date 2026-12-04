"""Z-fighting scan for a building (standard library only): finds different surfaces that lie in the same plane and overlap.

    python tools/audit/zfight_scan.py --glb assets-src/models/buildings/cafe_international_lod0.glb --app <app.json> [--out report.json]

Two surfaces drawn in the same plane (within 2 mm) at the same place make the GPU flip between them pixel by pixel as the
view moves: the shimmer seen while walking or turning. This reads every triangle of the Blender shell (an uncompressed GLB)
and, optionally, the app-built geometry (JSON {name: [x, y, z, ...]} in the same frame), groups triangles by plane, and
reports pairs of different meshes whose triangles overlap there, with the overlapping area. Same-mesh overlaps are ignored.
"""
import argparse
import json
import math
import struct
from collections import defaultdict

TOL_D = 0.002      # planes closer than 2 mm count as the same plane
TOL_N = 0.999      # normals within about 2.5 degrees


def read_glb(path):
    data = open(path, 'rb').read()
    jlen = struct.unpack('<I', data[12:16])[0]
    gltf = json.loads(data[20:20 + jlen])
    bin_start = 20 + jlen + 8
    acc, views = gltf['accessors'], gltf['bufferViews']

    def read(i):
        a = acc[i]; v = views[a['bufferView']]
        off = bin_start + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        comps = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        fmt = {5126: 'f', 5123: 'H', 5125: 'I', 5121: 'B'}[a['componentType']]
        size = struct.calcsize(fmt)
        stride = v.get('byteStride') or size * comps
        return [struct.unpack_from('<' + fmt * comps, data, off + k * stride) for k in range(a['count'])]
    meshes = {}
    for node in gltf['nodes']:
        if 'mesh' not in node:
            continue
        mesh = gltf['meshes'][node['mesh']]
        t = node.get('translation', [0, 0, 0])
        for prim in mesh['primitives']:
            pos = read(prim['attributes']['POSITION'])
            idx = [i[0] for i in read(prim['indices'])] if 'indices' in prim else list(range(len(pos)))
            tris = []
            for k in range(0, len(idx), 3):
                tris.append([tuple(pos[idx[k + j]][c] + t[c] for c in range(3)) for j in range(3)])
            meshes[f"shell:{node.get('name', mesh.get('name'))}"] = tris
    return meshes


def read_app(path):
    raw = json.load(open(path, encoding='utf-8'))
    out = {}
    for name, flat in raw.items():
        pts = [tuple(flat[i:i + 3]) for i in range(0, len(flat), 3)]
        out[name] = [pts[i:i + 3] for i in range(0, len(pts) - 2, 3)]
    return out


def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def project(tri, n):
    """2D coordinates of a triangle in its plane (drop the largest normal axis)."""
    ax = max(range(3), key=lambda i: abs(n[i]))
    keep = [i for i in range(3) if i != ax]
    return [(p[keep[0]], p[keep[1]]) for p in tri]


def clip(subject, clipper):
    """Sutherland-Hodgman polygon clip (convex clipper), 2D."""
    def inside(p, a, b): return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= -1e-12
    def inter(p, q, a, b):
        x1, y1, x2, y2, x3, y3, x4, y4 = *p, *q, *a, *b
        den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
        if abs(den) < 1e-15: return q
        t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den
        return (x1 + t * (x2 - x1), y1 + t * (y2 - y1))
    out = subject
    for i in range(len(clipper)):
        a, b = clipper[i], clipper[(i + 1) % len(clipper)]
        inp, out = out, []
        if not inp: break
        for j in range(len(inp)):
            p, q = inp[j], inp[(j + 1) % len(inp)]
            if inside(q, a, b):
                if not inside(p, a, b): out.append(inter(p, q, a, b))
                out.append(q)
            elif inside(p, a, b): out.append(inter(p, q, a, b))
    return out


def area2(poly):
    return abs(sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))) / 2


def ccw(t):
    return t if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) >= 0 else [t[0], t[2], t[1]]


def scan(meshes, min_area=0.0004, same=False):
    buckets = defaultdict(list)
    for name, tris in meshes.items():
        for tri in tris:
            n = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]))
            ln = math.sqrt(dot(n, n))
            if ln < 1e-9: continue
            n = tuple(c / ln for c in n)
            facing = n
            # canonical direction for the plane key; the true facing is kept, because only surfaces facing the SAME way fight
            # (two faces touching back to back, like a beam under the ceiling boards, are never both drawn)
            if n[max(range(3), key=lambda i: abs(n[i]))] < 0: n = tuple(-c for c in n)
            d = dot(n, tri[0])
            key = (round(n[0], 2), round(n[1], 2), round(n[2], 2), round(d / TOL_D))
            buckets[key].append((name, n, d, tri, facing))
    pairs = defaultdict(lambda: {'area': 0.0, 'where': None})
    keys = list(buckets)
    for key in keys:
        group = buckets[key] + buckets.get((*key[:3], key[3] + 1), [])
        names = {g[0] for g in group}
        if len(names) < 2 and not same: continue
        for i in range(len(group)):
            a = group[i]
            pa = ccw(project(a[3], a[1]))
            ax0, ax1 = min(p[0] for p in pa), max(p[0] for p in pa)
            ay0, ay1 = min(p[1] for p in pa), max(p[1] for p in pa)
            for b in group[i + 1:]:
                if (a[0] == b[0] and not same) or dot(a[4], b[4]) < TOL_N or abs(a[2] - b[2]) > TOL_D: continue
                pb = ccw(project(b[3], b[1]))
                if max(p[0] for p in pb) < ax0 or min(p[0] for p in pb) > ax1 or max(p[1] for p in pb) < ay0 or min(p[1] for p in pb) > ay1: continue
                poly = clip(pa, pb)
                if len(poly) >= 3:
                    ar = area2(poly)
                    if ar > 1e-6:
                        k = tuple(sorted((a[0], b[0])))
                        pairs[k]['area'] += ar
                        pairs[k]['where'] = pairs[k]['where'] or [round(c, 2) for c in a[3][0]]
    return sorted(([k[0], k[1], round(v['area'], 4), v['where']] for k, v in pairs.items() if v['area'] >= min_area), key=lambda r: -r[2])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--glb')
    ap.add_argument('--app')
    ap.add_argument('--out')
    ap.add_argument('--self', action='store_true', help='also report overlaps inside one mesh (merged furniture: all chairs of one material are one mesh)')
    ap.add_argument('--app-only', action='store_true', help='scan only the app geometry')
    a = ap.parse_args()
    meshes = {} if a.app_only else read_glb(a.glb)
    if a.app: meshes.update(read_app(a.app))
    rows = scan(meshes, same=a.self)
    print(f'{sum(len(t) for t in meshes.values())} triangles in {len(meshes)} meshes; {len(rows)} overlapping same-plane pairs (>= 4 cm^2)')
    for r in rows[:40]: print(f'  {r[2]*1e4:9.0f} cm^2  {r[0]}  <->  {r[1]}  near {r[3]}')
    if a.out: json.dump(rows, open(a.out, 'w'), indent=1)


if __name__ == '__main__':
    main()
