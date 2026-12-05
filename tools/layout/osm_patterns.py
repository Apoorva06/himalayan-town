"""Measure settlement patterns from OpenStreetMap building footprints (town-layout study, 5 Dec 2026).

    python tools/layout/osm_patterns.py <folder with <site>.json Overpass results> [--json out.json]

Each <site>.json is an Overpass result (`way["building"]` and `way["highway"]` with `out geom`). For each site:
- building count, footprint area (median), the long axis of each footprint (minimum-area rectangle);
- gap to the nearest neighbour, edge to edge (median, quartiles);
- hamlets: buildings closer than 6 m to one another, single linkage (cluster sizes);
- orientation: how far each building's axis turns from its hamlet's main axis (axes are taken modulo 90 degrees, since
  a footprint does not say which long side is the front);
- road frontage: share of buildings within 4 m of a road, and of those, how parallel they stand to it;
- density: buildings per hectare within 50 m of the densest point and in rings further out.
Data (c) OpenStreetMap contributors, ODbL. Standard library + numpy.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np

R = 6371000.0
GAP_CLUSTER = 6.0


def project(lat0, lon0):
    k = math.cos(math.radians(lat0))
    return lambda lat, lon: (math.radians(lon - lon0) * R * k, -math.radians(lat - lat0) * R)  # x east, z south


def hull(pts):
    pts = sorted(set(pts))
    if len(pts) < 3:
        return pts
    def half(seq):
        out = []
        for p in seq:
            while len(out) >= 2 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0:
                out.pop()
            out.append(p)
        return out
    lower, upper = half(pts), half(reversed(pts))
    return lower[:-1] + upper[:-1]


def min_rect_axis(pts):
    """Angle (degrees, 0..180) of the long side of the minimum-area rectangle, plus its length and width."""
    h = hull(pts)
    best = None
    for i in range(len(h)):
        (x0, z0), (x1, z1) = h[i], h[(i + 1) % len(h)]
        a = math.atan2(z1 - z0, x1 - x0)
        c, s = math.cos(a), math.sin(a)
        u = [x * c + z * s for x, z in h]
        v = [-x * s + z * c for x, z in h]
        w, d = max(u) - min(u), max(v) - min(v)
        if best is None or w * d < best[0]:
            best = (w * d, a if w >= d else a + math.pi / 2, max(w, d), min(w, d))
    return math.degrees(best[1]) % 180, best[2], best[3]


def seg_dist(p, a, b):
    ax, az = a; bx, bz = b; px, pz = p
    dx, dz = bx - ax, bz - az
    l2 = dx * dx + dz * dz
    t = 0 if l2 == 0 else max(0, min(1, ((px - ax) * dx + (pz - az) * dz) / l2))
    return math.hypot(px - ax - dx * t, pz - az - dz * t)


def poly_dist(p, q):
    best = float('inf')
    for a in p:
        for i in range(len(q) - 1):
            best = min(best, seg_dist(a, q[i], q[i + 1]))
    for a in q:
        for i in range(len(p) - 1):
            best = min(best, seg_dist(a, p[i], p[i + 1]))
    return best


def area(poly):
    return abs(sum(poly[i][0] * poly[i + 1][1] - poly[i + 1][0] * poly[i][1] for i in range(len(poly) - 1))) / 2


def axis_diff90(a, b):
    """Smallest difference between two axes modulo 90 degrees (0..45)."""
    d = abs(a - b) % 90
    return min(d, 90 - d)


def analyse(path):
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except ValueError:
        return {'site': path.stem, 'buildings': 0, 'note': 'Overpass returned no data'}
    ways = [e for e in data['elements'] if e.get('type') == 'way' and e.get('geometry')]
    blds = [w for w in ways if 'building' in w.get('tags', {})]
    roads = [w for w in ways if 'highway' in w.get('tags', {}) and w['tags']['highway'] not in ('steps',)]
    if len(blds) < 5:
        return {'site': path.stem, 'buildings': len(blds), 'note': 'too few mapped footprints to measure'}
    lat0 = np.mean([g['lat'] for w in blds for g in w['geometry']])
    lon0 = np.mean([g['lon'] for w in blds for g in w['geometry']])
    pr = project(lat0, lon0)
    polys = [[pr(g['lat'], g['lon']) for g in w['geometry']] for w in blds]
    polys = [p if p[0] == p[-1] else p + [p[0]] for p in polys]
    lines = [[pr(g['lat'], g['lon']) for g in w['geometry']] for w in roads]
    cent = np.array([np.mean(p[:-1], axis=0) for p in polys])
    rects = [min_rect_axis(p[:-1]) for p in polys]
    n = len(polys)
    # nearest neighbours (only check those whose centres are within 60 m)
    near = np.full(n, np.inf)
    links = []
    for i in range(n):
        for j in range(i + 1, n):
            if np.hypot(*(cent[i] - cent[j])) > 60:
                continue
            d = poly_dist(polys[i], polys[j])
            near[i] = min(near[i], d); near[j] = min(near[j], d)
            if d < GAP_CLUSTER:
                links.append((i, j))
    parent = list(range(n))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    for i, j in links:
        parent[find(i)] = find(j)
    clusters = {}
    for i in range(n):
        clusters.setdefault(find(i), []).append(i)
    sizes = sorted((len(c) for c in clusters.values()), reverse=True)
    # orientation spread inside hamlets of 3+: each axis against the hamlet's area-weighted mean axis (mod 90)
    spreads = []
    for c in clusters.values():
        if len(c) < 3:
            continue
        ang = np.radians([rects[i][0] * 4 for i in c])  # x4 folds 90-degree symmetry onto a full circle
        wts = np.array([area(polys[i]) for i in c])
        mean = math.degrees(math.atan2((wts * np.sin(ang)).sum(), (wts * np.cos(ang)).sum())) / 4 % 90
        spreads += [axis_diff90(rects[i][0], mean) for i in c]
    # road frontage
    front, parallel = 0, []
    for i in range(n):
        best = (float('inf'), None)
        for ln in lines:
            for k in range(len(ln) - 1):
                d = seg_dist(tuple(cent[i]), ln[k], ln[k + 1])
                if d < best[0]:
                    best = (d, math.degrees(math.atan2(ln[k + 1][1] - ln[k][1], ln[k + 1][0] - ln[k][0])) % 180)
        if best[1] is not None and best[0] - rects[i][2] / 2 < 4:
            front += 1
            parallel.append(axis_diff90(rects[i][0], best[1]))
    # density: densest 50 m disc, then rings around it
    counts = [(np.hypot(*(cent - cent[i]).T) < 50).sum() for i in range(n)]
    core = cent[int(np.argmax(counts))]
    dist = np.hypot(*(cent - core).T)
    rings = []
    for r0, r1 in [(0, 50), (50, 100), (100, 200), (200, 400)]:
        a_ha = math.pi * (r1 * r1 - r0 * r0) / 10000
        rings.append({'ring_m': [r0, r1], 'buildings_per_ha': round(float(((dist >= r0) & (dist < r1)).sum() / a_ha), 1)})
    q = lambda v, p: round(float(np.percentile(v, p)), 1)
    gaps = near[np.isfinite(near)]
    return {
        'site': path.stem, 'buildings': n,
        'footprint_m2_median': q([area(p) for p in polys], 50),
        'long_side_m_median': q([r[1] for r in rects], 50), 'short_side_m_median': q([r[2] for r in rects], 50),
        'gap_m': {'p25': q(gaps, 25), 'median': q(gaps, 50), 'p75': q(gaps, 75), 'share_touching_lt_1m': round(float((gaps < 1).mean()), 2)},
        'hamlets_gap_lt_6m': {'count_2plus': sum(1 for s in sizes if s >= 2), 'singles': sum(1 for s in sizes if s == 1), 'largest': sizes[:6],
                              'median_size_2plus': float(np.median([s for s in sizes if s >= 2])) if any(s >= 2 for s in sizes) else 0},
        'orientation_spread_deg_in_hamlets': {'median': q(spreads, 50), 'p75': q(spreads, 75), 'p90': q(spreads, 90), 'within_15': round(float((np.array(spreads) <= 15).mean()), 2)} if spreads else None,
        'road_frontage': {'share_within_4m_of_road': round(front / n, 2), 'axis_to_road_deg_median': q(parallel, 50) if parallel else None,
                          'parallel_within_15': round(float((np.array(parallel) <= 15).mean()), 2) if parallel else None},
        'density': rings,
    }


def main():
    folder = Path(sys.argv[1])
    out = [analyse(p) for p in sorted(folder.glob('*.json')) if p.stat().st_size > 200]
    text = json.dumps(out, indent=1)
    if '--json' in sys.argv:
        Path(sys.argv[sys.argv.index('--json') + 1]).write_text(text + '\n', encoding='utf-8')
    print(text)


if __name__ == '__main__':
    main()
