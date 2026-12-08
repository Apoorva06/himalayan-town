"""
W01 terrain generator: the town's hillside from the layout data (placement data in, terrain out).

    python tools/terrain/build_terrain.py [--variant suggested|current]

Inputs (src/world/config): townBuildings(.proposal).json, townGround(.proposal).json, townProposalExtras.json (stream,
tree slots) and terrainLevels.json (anchors, pad levels, rules). Outputs:

- public/assets/terrain/<variant>/height.png   16-bit heights, 0.5 m grid over the walkable town (192 x 192 m)
- public/assets/terrain/<variant>/far.png      16-bit heights, 8 m grid out to +-640 m (valley, ridges, mountains)
- public/assets/terrain/<variant>/splat.png    RGBA ground blend (paved, trodden, flagstones, forest floor), 512 px
- src/world/config/terrain/<variant>.json       metadata: ranges, pads, walls, steps, stream bed, reports
- docs/terrain/section_<variant>.svg            cross-sections with the levels

How the surface is made (all deterministic, standard library only):
1. natural hillside = regional trend (rises to the north, falls into the valley south and east) + a smooth surface through
   the anchors (Gaussian-weighted residuals) + gentle value noise, faded to the far terrain at the map border;
2. lanes and roads: a height profile along each path (sampled from the hillside, smoothed, pinned to the pads it enters,
   gradient-limited: main routes 1:15 target, 1:12 hard limit) flattened across its width;
3. flat pads for buildings, places, the square and the farm terraces; each pad blends into the slope with a soft bank, or
   with a dry-stone retaining wall where the difference is more than `wallThreshold`;
4. the stream gully carved along the stream course (bed always falling downstream).
"""
import argparse
import hashlib
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from png import write_gray16, write_rgba8  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CONFIG = os.path.join(ROOT, 'src', 'world', 'config')


def load(name):
    with open(os.path.join(CONFIG, name), encoding='utf-8') as f:
        return json.load(f)


# ---------------------------------------------------------------- maths helpers

def smoothstep(a, b, x):
    if b == a:
        return 0.0 if x < a else 1.0
    t = (x - a) / (b - a)
    t = 0.0 if t < 0 else 1.0 if t > 1 else t
    return t * t * (3 - 2 * t)


def _hash(ix, iz, seed):
    h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff) / 65535.0


def value_noise(x, z, seed):
    ix, iz = math.floor(x), math.floor(z)
    fx, fz = x - ix, z - iz
    ux, uz = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)
    a, b = _hash(ix, iz, seed), _hash(ix + 1, iz, seed)
    c, d = _hash(ix, iz + 1, seed), _hash(ix + 1, iz + 1, seed)
    return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz - 0.5  # -0.5..0.5


def fbm(x, z, octaves):
    """octaves: [(wavelength m, amplitude m, seed)]."""
    return sum(value_noise(x / w, z / w, s) * a * 2 for w, a, s in octaves)


def seg_closest(px, pz, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az
    l2 = dx * dx + dz * dz
    t = 0.0 if l2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / l2))
    cx, cz = ax + dx * t, az + dz * t
    return math.hypot(px - cx, pz - cz), t


# ---------------------------------------------------------------- the natural hillside

CENTRE = (5.0, -10.0)  # middle of the town, for the valley and mountain directions


TREND = {'scale': 1.0, 'farScale': 1.0}  # set per terrain variant (terrainLevels.<variant>.json "trend")


def trend(x, z):
    """Regional slope: gate 0 m, square +1.8 (times the variant's scale), rising into the forest north of the town; the
    forest backdrop keeps its height (the scale eases to farScale beyond the town)."""
    k = TREND['scale'] + (TREND['farScale'] - TREND['scale']) * smoothstep(-70, -112, z)
    return k * _trend(x, z)


def _trend(x, z):
    if z >= 0:
        t = 1.8 - 0.0346 * z
    else:
        n = -z
        t = 1.8 + 0.01 * n + 0.0006 * n * n if n <= 160 else 1.8 + 1.6 + 15.36 + (n - 160) * 0.2
    if x < -40:  # the spur rises gently to the west
        t += 0.05 * (-x - 40)
    if x > 20:  # the east side of the town leans down towards the valley (the café looks out over it)
        t -= 0.06 * (x - 20) * smoothstep(-58, -40, z)
    return t


def valleyness(x, z):
    """1 towards the valley (south and east), 0 towards the mountains (north) and the western spur."""
    a = math.degrees(math.atan2(z - CENTRE[1], x - CENTRE[0]))  # 0 = east, 90 = south, -90 = north
    return smoothstep(-38, -12, a) * (1 - smoothstep(128, 166, a))


def far_height(x, z):
    """The whole landscape without the town: valley floor, opposite ridges, mountains (the far map and the near border)."""
    r = math.hypot(x - CENTRE[0], z - CENTRE[1])
    a = math.atan2(z - CENTRE[1], x - CENTRE[0])
    v = valleyness(x, z)
    base = trend(x, z)
    # the valley: the rim is closest due east (below the café's balcony), farther round to the south (beyond the gate)
    rim = 42 + 30 * smoothstep(0.15, 0.9, math.sin(a))
    # the far side: a low first ridge, then higher ones behind it (layered silhouettes in the haze)
    ridge1 = (30 + 26 * (value_noise(a * 4.0, 0.5, 11) + 0.5)) * smoothstep(rim + 105, rim + 215, r) * (1 - smoothstep(rim + 250, rim + 330, r))
    ridge2 = (55 + 45 * (value_noise(a * 3.0, 2.5, 12) + 0.5) + 25 * (value_noise(a * 11.0, 3.5, 14) + 0.5)) * smoothstep(rim + 240, rim + 430, r)
    valley = -55 * smoothstep(rim, rim + 95, r) + ridge1 + ridge2
    far_ridge = 0.0
    valley_h = min(base, 0.0) * (1 - smoothstep(rim, rim + 60, r)) + valley + far_ridge
    # mountains behind: layered peaks rising beyond the forest
    peaks = (60 * (value_noise(a * 6.0, 7.5, 21) + 0.5) + 35 * (value_noise(a * 15.0, 1.5, 22) + 0.5)) * smoothstep(120, 330, r)
    mount_h = base + peaks
    h = mount_h * (1 - v) + (base * (1 - smoothstep(rim - 10, rim, r)) + valley_h * smoothstep(rim - 10, rim, r)) * v
    # broad undulation everywhere (forested slopes, folds)
    h += fbm(x, z, [(140, 3.5, 31), (55, 1.6, 32)]) * smoothstep(40, 140, r)
    return h


class Inputs:
    def __init__(self, variant, buildings_file=None, terrain='A'):
        suffix = '.proposal' if variant == 'suggested' else ''
        self.variant = variant
        self.levels = load(f'terrainLevels.{terrain}.json')
        self.terrain = terrain
        self.buildings = load(f'townBuildings{suffix}.json')['buildings']
        if buildings_file:  # the placement tool's live positions (Rebuild terrain)
            with open(buildings_file, encoding='utf-8') as f:
                live = {b['id']: b for b in json.load(f)['buildings']}
            self.buildings = [dict(b, x=live[b['id']]['x'], z=live[b['id']]['z'], rotationY=live[b['id']]['rotationY']) if b['id'] in live else b for b in self.buildings]
        self.ground = load(f'townGround{suffix}.json')
        self.extras = load('townProposalExtras.json') if variant == 'suggested' else {}
        self.rules = self.levels['rules']
        g = self.levels['grid']
        self.x0, self.z0, self.size, self.step = g['x0'], g['z0'], g['size'], g['step']
        self.n = int(round(self.size / self.step)) + 1
        areas = {a['name']: a for a in self.ground['areas']}
        bids = {b['id']: b for b in self.buildings}
        self.anchors = []
        for a in self.levels['anchors']:
            src = areas.get(a['name']) or bids.get(a['name'])
            x = a.get('x', src['centre'][0] if src and 'centre' in src else src['x'] if src else 0)
            z = a.get('z', src['centre'][1] if src and 'centre' in src else src['z'] if src else 0)
            r = a.get('r')
            if r is None:
                r = max(src.get('rx', 0), src.get('rz', 0)) if src and 'rx' in src else max(src['footprint']['w'], src['footprint']['d']) / 2 + 2
            self.anchors.append((x, z, a['level'], r))


def hillside_fn(inp):
    """The smooth designed hillside (no small noise): trend + Gaussian-weighted residuals through the anchors."""
    anchors = [(x, z, lv - trend(x, z), max(r, 6.0) + 10.0) for x, z, lv, r in inp.anchors]
    x0, z0, size = inp.x0, inp.z0, inp.size

    def fade(x, z):  # 1 inside, 0 at the near map's border (the far terrain takes over there)
        e = min(x - x0, x0 + size - x, z - z0, z0 + size - z)
        return smoothstep(2.0, 22.0, e)

    def f(x, z):
        num, den = 0.0, 0.08
        for ax, az, res, s in anchors:
            d2 = ((x - ax) ** 2 + (z - az) ** 2) / (s * s)
            if d2 < 9:
                w = math.exp(-d2)
                num += w * res
                den += w
        town = trend(x, z) + num / den
        k = fade(x, z)
        far = far_height(x, z)
        # inside the town ring the designed hillside rules; the valley and mountains take over beyond it
        r = math.hypot(x - CENTRE[0], z - CENTRE[1])
        blend = (1 - smoothstep(58, 92, r)) * k
        return far + (town - far) * blend if blend < 1 else town
    return f


def detail_noise(x, z):
    return fbm(x, z, [(34, 0.45, 41), (13, 0.16, 42), (5, 0.05, 43)])


# ---------------------------------------------------------------- features (pads and paths)

class Pad:
    """A flat pad: an oriented rounded rectangle, a circle or an ellipse, at one level."""

    def __init__(self, pid, kind, level, shape, walls=True, label=None, wall_threshold=None, wobble=0.0, fill_only=False):
        self.wall_threshold, self.wobble, self.fill_only, self.seed = wall_threshold, wobble, fill_only, sum(map(ord, pid)) % 997
        self.id, self.kind, self.level, self.shape, self.walls, self.label = pid, kind, level, shape, walls, label or pid
        s = shape
        if s['type'] == 'rect':
            ext = math.hypot(s['hw'], s['hd'])
        elif s['type'] == 'circle':
            ext = s['r']
        else:
            ext = max(s['rx'], s['rz'])
        self.bbox = (s['cx'] - ext, s['cz'] - ext, s['cx'] + ext, s['cz'] + ext)

    def sdf(self, x, z):
        d = self._sdf(x, z)
        return d + self.wobble * (value_noise(x / 3.1, z / 3.1, self.seed) + 0.6 * value_noise(x / 1.3, z / 1.3, self.seed + 1)) if self.wobble else d

    def _sdf(self, x, z):
        s = self.shape
        dx, dz = x - s['cx'], z - s['cz']
        if s['type'] == 'circle':
            return math.hypot(dx, dz) - s['r']
        if s['type'] == 'ellipse':
            k = math.hypot(dx / s['rx'], dz / s['rz'])
            return (k - 1) * min(s['rx'], s['rz'])
        c, sn = s['c'], s['s']
        lx, lz = dx * c - dz * sn, dx * sn + dz * c
        rr = s.get('round', 1.0)
        qx, qz = abs(lx) - (s['hw'] - rr), abs(lz) - (s['hd'] - rr)
        return math.hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0) - rr

    def outline(self, spacing=0.5):
        """Points round the edge with outward normals (moved onto the wobbled edge)."""
        pts = self._outline(spacing)
        if not self.wobble:
            return pts
        out = []
        for x, z, nx, nz in pts:
            w = self.sdf(x, z) - self._sdf(x, z)
            out.append((x - nx * w, z - nz * w, nx, nz))
        return out

    def _outline(self, spacing=0.5):
        s, pts = self.shape, []
        if s['type'] in ('circle', 'ellipse'):
            rx = s.get('rx', s.get('r')); rz = s.get('rz', s.get('r'))
            n = max(16, int(2 * math.pi * max(rx, rz) / spacing))
            for i in range(n):
                t = 2 * math.pi * i / n
                x, z = s['cx'] + rx * math.cos(t), s['cz'] + rz * math.sin(t)
                nx, nz = math.cos(t) / rx, math.sin(t) / rz
                l = math.hypot(nx, nz)
                pts.append((x, z, nx / l, nz / l))
            return pts
        hw, hd, rr = s['hw'], s['hd'], s.get('round', 1.0)
        local = []
        for sx, sz in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
            cx, cz = sx * (hw - rr), sz * (hd - rr)
            a0 = math.atan2(sz, sx) - math.pi / 4
            for k in range(5):
                a = a0 + (math.pi / 2) * k / 4
                local.append((cx + rr * math.cos(a), cz + rr * math.sin(a), math.cos(a), math.sin(a)))
        # resample the closed loop evenly
        loop = local + [local[0]]
        c, sn = s['c'], s['s']
        for i in range(len(loop) - 1):
            ax, az, anx, anz = loop[i]
            bx, bz, bnx, bnz = loop[i + 1]
            seg = math.hypot(bx - ax, bz - az)
            m = max(1, int(seg / spacing))
            for k in range(m):
                t = k / m
                lx, lz = ax + (bx - ax) * t, az + (bz - az) * t
                nx, nz = anx + (bnx - anx) * t, anz + (bnz - anz) * t
                l = math.hypot(nx, nz) or 1
                nx, nz = nx / l, nz / l
                # local -> world (three.js rotation about y)
                pts.append((s['cx'] + lx * c + lz * sn, s['cz'] - lx * sn + lz * c, nx * c + nz * sn, -nx * sn + nz * c))
        return pts


def rect_shape(cx, cz, w, d, rot_deg, margin, rnd=1.0):
    a = math.radians(rot_deg)
    return {'type': 'rect', 'cx': cx, 'cz': cz, 'hw': w / 2 + margin, 'hd': d / 2 + margin, 'c': math.cos(a), 's': math.sin(a), 'round': rnd}


def make_pads(inp, hill):
    lv, rules, pads = inp.levels['padLevels'], inp.rules, []
    soft = set(inp.levels.get('softPlaces', []))
    stepped = inp.levels.get('steppedBases', {})
    unpadded = set(inp.levels.get('unpaddedPlaces', []))
    for a in inp.ground['areas']:
        if a['name'] in unpadded:  # follows the slope (a garden the street climbs through)
            continue
        level = lv.get(a['name'], round(hill(*a['centre']), 2))
        sb = stepped.get(a['name'])
        if sb:
            for k, (margin, drop) in reversed(list(enumerate(sb['steps']))):
                ring = {'type': 'ellipse', 'cx': a['centre'][0], 'cz': a['centre'][1], 'rx': a['rx'] + 0.6 + margin, 'rz': a['rz'] + 0.6 + margin}
                pads.append(Pad(f"{a['name']}_step_{k + 1}", 'step', round(level - drop, 2), ring, wall_threshold=sb.get('wallThreshold', 0.45),
                                wobble=sb.get('wobble', 0.8), fill_only=True, label=f"{a['name']} step {k + 1}"))
        shape = {'type': 'ellipse', 'cx': a['centre'][0], 'cz': a['centre'][1], 'rx': a['rx'] + 0.6, 'rz': a['rz'] + 0.6}
        pads.append(Pad(a['name'], 'place', level, shape, walls=a['name'] not in soft, wall_threshold=sb.get('wallThreshold') if sb else None,
                        wobble=sb.get('wobble', 0.0) * 0.5 if sb else 0.0))
    # the arrival forecourt outside the gate
    pads.append(Pad('arrival', 'place', 0.0, {'type': 'ellipse', 'cx': -0.9, 'cz': 55.5, 'rx': 7.0, 'rz': 3.0}))
    farm = next((b for b in inp.buildings if b['id'] == inp.levels['farmTerraces']['around']), None)
    for b in inp.buildings:
        f = b['footprint']
        level = lv.get(b['id'], round(hill(b['x'], b['z']), 2))
        sb = stepped.get(b['id'])
        if sb:  # set into the slope: irregular dry-stone steps on the downhill side only, widest first
            for k, (margin, drop) in reversed(list(enumerate(sb['steps']))):
                pads.append(Pad(f"{b['id']}_step_{k + 1}", 'step', round(level - drop, 2), rect_shape(b['x'], b['z'], f['w'], f['d'], b['rotationY'], rules['padMargin'] + margin, 2.5),
                                wall_threshold=sb.get('wallThreshold', 0.45), wobble=sb.get('wobble', 0.8), fill_only=True, label=f"{b['name']} step {k + 1}"))
        pads.append(Pad(b['id'], b['kind'], level, rect_shape(b['x'], b['z'], f['w'], f['d'], b['rotationY'], rules['padMargin']), label=b['name'],
                        wall_threshold=sb.get('wallThreshold') if sb else None, wobble=sb.get('wobble', 0.0) * 0.5 if sb else 0.0))
    if farm:
        ft = inp.levels['farmTerraces']
        a = math.radians(farm['rotationY'])
        c, s = math.cos(a), math.sin(a)
        for i in range(ft['count']):
            lx = ft['offset'][0] + i * ft['width']
            lz = ft['offset'][1] + (i % 2) * 1.5
            cx, cz = farm['x'] + lx * c + lz * s, farm['z'] - lx * s + lz * c
            if i == 0:
                first = hill(cx, cz)
            level = round(min(hill(cx, cz) + 0.2, first - i * ft['drop']), 2)
            pads.append(Pad(f'farm_terrace_{i + 1}', 'field', level, rect_shape(cx, cz, ft['width'] - 0.2, ft['length'] - i * 1.5, farm['rotationY'], 0.0, 0.6), wall_threshold=0.35))
    byid = {x.id: x for x in pads}
    for sp in inp.levels.get('sitePads', {}).get('pads', []):
        host = next((b for b in inp.buildings if b['id'] == sp['follows']), None)
        if host is None:
            continue
        shape = rect_shape(host['x'] + sp['dx'], host['z'] + sp['dz'], sp['w'], sp['d'], 0.0, 0.0, sp.get('round', 1.5))
        pads.append(Pad(sp['id'], 'site', byid[sp['follows']].level, shape, walls=False, label=sp['id'].replace('_', ' ')))
    sq = inp.ground['square']
    r = max(math.hypot(x, z) for x, z in sq['outline']) + 1.0
    pads.append(Pad('square', 'square', lv.get('square', 1.8), {'type': 'circle', 'cx': 0.0, 'cz': 0.0, 'r': r}))
    return pads


def apply_feature(h, level, d, walls, rules, threshold=None, fill_only=False):
    """Blend a height h toward a feature's level at signed distance d (<= 0 inside). Returns (new h, wall?, weight).
    fill_only: only raises lower ground (a step of a stepped base on the downhill side; never cuts into the slope)."""
    if fill_only and h >= level:
        return h, False, 0.0
    if d <= 0:
        return level, False, 1.0
    diff = abs(level - h)
    # a stepped base's low steps get walls; where the ground falls away more than that (a valley rim) it banks out softly
    if walls and diff > (threshold or rules['wallThreshold']) and not (fill_only and diff > 1.4):
        band = rules['wallBand']
        if d >= band:
            return h, False, 0.0
        w = 1 - smoothstep(0, band, d)
        return h + (level - h) * w, True, w
    band = max(rules['bankMin'], diff / rules['bankSlope'])
    if d >= band:
        return h, False, 0.0
    w = 1 - smoothstep(0, band, d)
    return h + (level - h) * w, False, w


class PathProfile:
    def __init__(self, path, inp, base_at, pads, earlier=()):
        self.path, self.kind, self.hw = path, path['kind'], path['width'] / 2
        pts = path['points']
        # resample at 0.5 m
        self.pts, self.s = [], []
        acc = 0.0
        for i in range(len(pts) - 1):
            (ax, az), (bx, bz) = pts[i], pts[i + 1]
            seg = math.hypot(bx - ax, bz - az)
            m = max(1, int(math.ceil(seg / 0.5)))
            for k in range(m):
                t = k / m
                self.pts.append((ax + (bx - ax) * t, az + (bz - az) * t))
                self.s.append(acc + seg * t)
            acc += seg
        self.pts.append(tuple(pts[-1])); self.s.append(acc)
        self.length = acc
        rules = inp.rules
        grade = {'street': rules['mainTargetGrade'], 'main': rules['mainTargetGrade'], 'secondary': rules['secondaryMaxGrade']}.get(self.kind, rules['trailMaxGrade'])
        n = len(self.pts)
        pinned = [None] * n
        h = [0.0] * n
        def pad_at(x, z, within):
            best = None
            for k, p in enumerate(pads):
                b = p.bbox
                if p.kind in ('field', 'step', 'shop') or x < b[0] - within or x > b[2] + within or z < b[1] - within or z > b[3] + within:
                    continue
                d = p.sdf(x, z)
                if d < within and (best is None or (round(d, 1), -k) < best[0]):
                    best = ((round(d, 1), -k), p)
            return best[1] if best else None

        # where each end leads: the pad 2.5 m on beyond it (a lane that stops short of a clearing still climbs to it)
        tips = {}
        for end, a, b in ((0, 1, 0), (n - 1, n - 2, n - 1)):
            (ax, az), (bx, bz) = self.pts[a], self.pts[b]
            L = math.hypot(bx - ax, bz - az) or 1
            tips[end] = pad_at(bx + (bx - ax) / L * 2.5, bz + (bz - az) / L * 2.5, 1.0) or pad_at(bx, bz, 1.5)
        for i, (x, z) in enumerate(self.pts):
            h[i] = base_at(x, z)
            p = pad_at(x, z, -0.2)
            if p is None and (i < 4 or i > n - 5):
                p = tips[0 if i < 4 else n - 1]
            if p is not None:
                pinned[i] = p.level
            for other in earlier:  # junctions: meet the more important lane at its own height
                d, lv, _ = other.nearest(x, z)
                if d < other.hw:
                    pinned[i] = lv
                    break
        # smooth the free parts (window about 8 m)
        for _ in range(3):
            out = h[:]
            for i in range(n):
                lo, hi = max(0, i - 8), min(n, i + 9)
                out[i] = sum(h[lo:hi]) / (hi - lo)
            h = out
        for i in range(n):
            if pinned[i] is not None:
                h[i] = pinned[i]
        # free runs between pins: an even ramp where the limit cannot be met, else the smoothed ground clamped to the limit
        runs, i = [], 0
        while i < n:
            if pinned[i] is None:
                j = i
                while j + 1 < n and pinned[j + 1] is None:
                    j += 1
                runs.append((i, j)); i = j + 1
            else:
                i += 1
        for a, b in runs:
            ha = h[a - 1] if a > 0 else None
            hb = h[b + 1] if b + 1 < n else None
            if ha is not None and hb is not None:
                sa, sb = self.s[a - 1], self.s[b + 1]
                if abs(hb - ha) > grade * (sb - sa) * 0.98:
                    for k in range(a, b + 1):
                        h[k] = ha + (hb - ha) * (self.s[k] - sa) / (sb - sa)
                    continue
            for _ in range(40):
                for k in range(max(a, 1), b + 1):
                    ds = self.s[k] - self.s[k - 1]
                    h[k] = max(h[k - 1] - grade * ds, min(h[k - 1] + grade * ds, h[k]))
                for k in range(min(b, n - 2), a - 1, -1):
                    ds = self.s[k + 1] - self.s[k]
                    h[k] = max(h[k + 1] - grade * ds, min(h[k + 1] + grade * ds, h[k]))
        self.h = h
        xs = [p[0] for p in self.pts]; zs = [p[1] for p in self.pts]
        m = self.hw + max(rules['bankMin'], 4.0) + 1
        self.bbox = (min(xs) - m, min(zs) - m, max(xs) + m, max(zs) + m)

    def nearest(self, x, z):
        best, bi, bt = 1e9, 0, 0.0
        for i in range(len(self.pts) - 1):
            ax, az = self.pts[i]; bx, bz = self.pts[i + 1]
            if abs(x - ax) > best + 1 and abs(x - bx) > best + 1:
                continue
            d, t = seg_closest(x, z, ax, az, bx, bz)
            if d < best:
                best, bi, bt = d, i, t
        return best, self.h[bi] + (self.h[bi + 1] - self.h[bi]) * bt, self.s[bi] + (self.s[bi + 1] - self.s[bi]) * bt

    def grades(self, height_at, window=2.0):
        """(max grade over `window` m, average grade) along the centre line of the built terrain."""
        samples, step = [], 0.25
        s, i = 0.0, 0
        while s <= self.length:
            while i < len(self.s) - 2 and self.s[i + 1] < s:
                i += 1
            seg = self.s[i + 1] - self.s[i] or 1
            t = (s - self.s[i]) / seg
            x = self.pts[i][0] + (self.pts[i + 1][0] - self.pts[i][0]) * t
            z = self.pts[i][1] + (self.pts[i + 1][1] - self.pts[i][1]) * t
            samples.append((s, x, z, height_at(x, z)))
            s += step
        k = max(1, int(window / step))
        worst, at = 0.0, None
        for j in range(len(samples) - k):
            g = abs(samples[j + k][3] - samples[j][3]) / (samples[j + k][0] - samples[j][0])
            if g > worst:
                worst, at = g, (round(samples[j][1], 1), round(samples[j][2], 1))
        total = sum(abs(samples[j + 1][3] - samples[j][3]) for j in range(len(samples) - 1))
        rise = samples[-1][3] - samples[0][3] if samples else 0
        return worst, (total / self.length if self.length else 0), at, rise


# ---------------------------------------------------------------- the build

def build(variant='suggested', write=True, log=print, buildings_file=None, terrain='A'):
    inp = Inputs(variant, buildings_file, terrain)
    TREND.update(inp.levels.get('trend', {'scale': 1.0, 'farScale': 1.0}))
    rules = inp.rules
    hill = hillside_fn(inp)
    n, step, x0, z0 = inp.n, inp.step, inp.x0, inp.z0
    pads = make_pads(inp, hill)
    pads_sorted = [p for p in pads if p.kind == 'field'] + [p for p in pads if p.kind == 'place'] + \
        [p for p in pads if p.kind == 'site'] + [p for p in pads if p.kind == 'step'] + \
        [p for p in pads if p.kind not in ('field', 'place', 'square', 'site', 'step')] + [p for p in pads if p.kind == 'square']

    def base_with_pads(x, z):
        h = hill(x, z)
        for p in pads_sorted:
            b = p.bbox
            if x < b[0] - 9 or x > b[2] + 9 or z < b[1] - 9 or z > b[3] + 9:
                continue
            h, _, _ = apply_feature(h, p.level, p.sdf(x, z), p.walls, rules, p.wall_threshold, p.fill_only)
        return h

    paths = [p for p in inp.ground['paths'] if len(p['points']) >= 2]
    order = {'trail': 0, 'secondary': 1, 'main': 2, 'street': 3}
    paths.sort(key=lambda p: -order.get(p['kind'], 0))  # most important first: the others meet them at junctions
    profiles = []
    for p in paths:
        profiles.append(PathProfile(p, inp, base_with_pads, pads_sorted, [q for q in profiles if q.kind in ('street', 'main', 'secondary')]))
    profiles.reverse()  # applied least important first
    # shops sit at the street's level at their front (step-free entrances), and their apron is paved to the street
    street = next((q for q in profiles if q.kind == 'street'), None)
    aprons = []
    for p in pads:
        b = next((x for x in inp.buildings if x['id'] == p.id and x['kind'] == 'shop'), None)
        if b is None or street is None:
            continue
        a = math.radians(b['rotationY'])
        fx, fz = math.sin(a), math.cos(a)
        reach = b['footprint']['d'] / 2
        tx, tz = b['x'] + fx * (reach + 1.0), b['z'] + fz * (reach + 1.0)
        d, lv, _ = street.nearest(tx, tz)
        p.level = round(lv, 2)
        aprons.append((b, fx, fz, reach))
    log(f'profiles: {len(profiles)} paths')

    # 1. natural ground
    H = [0.0] * (n * n)
    for j in range(n):
        z = z0 + j * step
        for i in range(n):
            x = x0 + i * step
            r = math.hypot(x - CENTRE[0], z - CENTRE[1])
            e = min(x - x0, x0 + inp.size - x, z - z0, z0 + inp.size - z)
            k = smoothstep(2.0, 22.0, e) * (1 - smoothstep(70, 92, r))
            H[j * n + i] = hill(x, z) + detail_noise(x, z) * k
    log('natural ground done')
    wall = bytearray(n * n)
    trail = bytearray(n * n)
    paved = bytearray(n * n); trodden = bytearray(n * n); flag = bytearray(n * n)

    def cells(b, extra):
        i0 = max(0, int((b[0] - extra - x0) / step)); i1 = min(n - 1, int((b[2] + extra - x0) / step) + 1)
        j0 = max(0, int((b[1] - extra - z0) / step)); j1 = min(n - 1, int((b[3] + extra - z0) / step) + 1)
        for j in range(j0, j1 + 1):
            for i in range(i0, i1 + 1):
                yield i, j, x0 + i * step, z0 + j * step

    # 2. paths: each cell follows its nearest lane (so lanes meeting at a junction do not fight over the banks)
    def nearest_path(x, z, only_main=False):
        best = None
        for pr in profiles:
            if only_main and pr.kind not in ('street', 'main'):
                continue
            b = pr.bbox
            if x < b[0] or x > b[2] or z < b[1] or z > b[3]:
                continue
            d, level, _ = pr.nearest(x, z)
            d -= pr.hw
            if best is None or d < best[0]:
                best = (d, level, pr)
        return best

    ux0 = min(pr.bbox[0] for pr in profiles); uz0 = min(pr.bbox[1] for pr in profiles)
    ux1 = max(pr.bbox[2] for pr in profiles); uz1 = max(pr.bbox[3] for pr in profiles)
    for i, j, x, z in cells((ux0, uz0, ux1, uz1), 0):
        best = nearest_path(x, z)
        if best is None or best[0] > 6.5:
            continue
        d, level, pr = best
        k = j * n + i
        H[k], _, _ = apply_feature(H[k], level, d, False, rules)  # lanes ease into the slope: no walls
        # ground blend: paved setts on the street and main paths, trodden snow on lanes and trails
        v = int(255 * (1 - smoothstep(-0.35, 0.25, d)))
        if pr.kind in ('street', 'main'):
            paved[k] = max(paved[k], v)
        elif pr.kind == 'trail':
            trail[k] = max(trail[k], v)       # forest and bonfire trails: compacted earth, needles, no paving
        else:
            trodden[k] = max(trodden[k], v)   # secondary lanes: narrower irregular stone
    for b, fx, fz, reach in aprons:  # from the shop's counter face to the street, a little wider than the shop
        hw = b['footprint']['w'] / 2 + 0.4
        cx, cz = b['x'] + fx * (reach + 1.6), b['z'] + fz * (reach + 1.6)
        sh = {'type': 'rect', 'cx': cx, 'cz': cz, 'hw': hw, 'hd': 1.8, 'c': math.cos(math.radians(b['rotationY'])), 's': math.sin(math.radians(b['rotationY'])), 'round': 0.8}
        ap = Pad('apron', 'apron', 0, sh)
        for i, j, x, z in cells(ap.bbox, 0.5):
            d = ap.sdf(x, z) + 0.6 * (value_noise(x * 1.7, z * 1.7, 61))  # an irregular edge into the snow
            v = int(255 * (1 - smoothstep(-0.3, 0.3, d)))
            if v:
                paved[j * n + i] = max(paved[j * n + i], v)
    log('paths done')
    # 3. pads (a pad's bank never spills onto another pad's flat)
    locked = bytearray(n * n)
    for p in pads_sorted:
        for i, j, x, z in cells(p.bbox, 6.0):
            d = p.sdf(x, z)
            k = j * n + i
            if d > 0 and locked[k]:
                continue
            if p.fill_only and H[k] >= p.level:
                continue
            nh, is_wall, w = apply_feature(H[k], p.level, d, p.walls, rules, p.wall_threshold, p.fill_only)
            H[k] = nh
            if d <= 0:
                locked[k] = 1
                wall[k] = 0
            elif is_wall:
                wall[k] = 1
            elif w > 0.5:
                wall[k] = 0
            if p.kind == 'square' and d < 0:
                flag[k] = 255
    # main routes again over the pads' banks and walls (their profiles already meet each pad at its level)
    soft_bank = dict(rules, bankMin=1.5, bankSlope=0.5)
    for i, j, x, z in cells((ux0, uz0, ux1, uz1), 0):
        k = j * n + i
        if locked[k]:
            continue
        best = nearest_path(x, z, True)
        if best is None or best[0] > 3.5:
            continue
        H[k], _, w = apply_feature(H[k], best[1], best[0], False, soft_bank)
        if w > 0.3:
            wall[k] = 0
    log('pads done')
    smask = bytearray(n * n)  # cells the stream's trench and banks own (no wall stones there)
    # 4. the shared stream (config/streamTown.json, the V04 stream): each point gets a base height (the terrain's bank level
    # there, never rising downstream, the café's reach at the café's floor); the banks are levelled to it and the trench
    # carved out below the stream's own banks and water, which ride on the base (src/world/terrain/streamOnTerrain.ts)
    stream = None
    st_path = os.path.join(CONFIG, 'streamTown.json')
    if variant == 'suggested' and os.path.exists(st_path):
        with open(st_path, encoding='utf-8') as f:
            st = json.load(f)
        P = st['points']
        near_idx = [i for i, p in enumerate(P) if not p['character'].startswith('waterfall')]

        def sample(x, z):
            fi, fj = (x - x0) / step, (z - z0) / step
            if fi < 0 or fj < 0 or fi > n - 1 or fj > n - 1:
                return far_height(x, z)
            i, j = min(n - 2, int(fi)), min(n - 2, int(fj))
            tx, tz = fi - i, fj - j
            a, b = H[j * n + i], H[j * n + i + 1]
            c, d = H[(j + 1) * n + i], H[(j + 1) * n + i + 1]
            return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz
        cafe_pad = next((p for p in pads if p.id == 'international_cafe'), None)
        cb = st.get('cafeBank', {})
        base = [0.0] * len(P)
        pin = set()
        for i in near_idx:
            p = P[i]
            if cafe_pad and (p['character'] in ('cafe', 'spring_pool') or (p['character'] in ('calm', 'rocky') and cb and cb['z0'] - 12 <= p['z'] <= cb['z1'] + 2 and abs(p['x'] - cb['x']) < 8)):
                base[i] = cafe_pad.level
                pin.add(i)
            else:
                base[i] = sample(p['x'], p['z'])
        sm = base[:]
        for i in near_idx:  # light smoothing, then never rising downstream
            nb = [base[k] for k in near_idx if abs(k - i) <= 1]
            sm[i] = sum(nb) / len(nb) if i not in pin else base[i]
        pinned = pin
        for a, b in reversed(list(zip(near_idx, near_idx[1:]))):  # upstream of the café's reach: at least as high
            if a not in pinned:
                sm[a] = max(sm[a], sm[b])
        for a, b in zip(near_idx, near_idx[1:]):                   # downstream: never rising
            if b not in pinned:
                sm[b] = min(sm[b], sm[a])
        base = [round(v, 3) for v in sm]
        # the centreline as the stream draws it (Catmull-Rom through the near points)
        dense = []
        for a in range(len(near_idx) - 1):
            i1, i2 = near_idx[a], near_idx[a + 1]
            p1, p2 = P[i1], P[i2]
            p0 = P[near_idx[a - 1]] if a > 0 else {'x': 2 * p1['x'] - p2['x'], 'z': 2 * p1['z'] - p2['z']}
            p3 = P[near_idx[min(len(near_idx) - 1, a + 2)]]
            L = math.hypot(p2['x'] - p1['x'], p2['z'] - p1['z'])
            m = max(2, round(L / 0.35))
            r1 = p1.get('bankRun', st['defaults']['bankRun']); r2 = p2.get('bankRun', st['defaults']['bankRun'])
            for k in range(m):
                t = k / m; t2 = t * t; t3 = t2 * t
                cr = lambda A, B, C, D: 0.5 * (2 * B + (-A + C) * t + (2 * A - 5 * B + 4 * C - D) * t2 + (-A + 3 * B - 3 * C + D) * t3)
                dense.append((cr(p0['x'], p1['x'], p2['x'], p3['x']), cr(p0['z'], p1['z'], p2['z'], p3['z']),
                              (p1['width'] + (p2['width'] - p1['width']) * t) / 2,
                              base[i1] + (base[i2] - base[i1]) * t,
                              r1['village'] + (r2['village'] - r1['village']) * t, r1['forest'] + (r2['forest'] - r1['forest']) * t))
        # bucket the samples (4 m cells) for the nearest-sample search
        buckets = {}
        for q, d in enumerate(dense):
            buckets.setdefault((int(d[0] // 4), int(d[1] // 4)), []).append(q)
        xs = [d[0] for d in dense]; zs = [d[1] for d in dense]
        for i, j, x, z in cells((min(xs), min(zs), max(xs), max(zs)), 8.0):
            best, bq = 1e9, -1
            cx, cz = int(x // 4), int(z // 4)
            for bx in (cx - 2, cx - 1, cx, cx + 1, cx + 2):
                for bz in (cz - 2, cz - 1, cz, cz + 1, cz + 2):
                    for q in buckets.get((bx, bz), ()):
                        d2 = (dense[q][0] - x) ** 2 + (dense[q][1] - z) ** 2
                        if d2 < best:
                            best, bq = d2, q
            if bq < 0:
                continue
            sx, sz, hw, bh, rv, rf = dense[bq]
            a_, b_ = dense[max(0, bq - 1)], dense[min(len(dense) - 1, bq + 1)]
            tx_, tz_ = b_[0] - a_[0], b_[1] - a_[1]
            ln = math.hypot(tx_, tz_) or 1
            side = (x - sx) * (-tz_ / ln) + (z - sz) * (tx_ / ln)  # > 0: the village side
            half = hw + (rv if side >= 0 else rf)
            dist = math.sqrt(best)
            k = j * n + i
            if dist < half - 0.3:
                H[k] = bh - 2.0                      # under the stream's own water and banks
                smask[k] = 1
                wall[k] = 0
            elif locked[k]:
                continue                             # a pad keeps its level (the stream's own banks meet it)
            elif dist < half + 0.6:
                H[k] = bh                            # the bank tops, level with the stream's own
                smask[k] = 1
            elif dist < half + 4.5:
                H[k] = bh + (H[k] - bh) * smoothstep(half + 0.6, half + 4.5, dist)
        stream = {'source': 'streamTown.json', 'base': base,
                  'note': 'base: metres added to each stream point (level, ground) so the stream rides on the terrain; 0 for the far waterfall'}
    log('stream done')
    # 4b. the landscape's stairs (config/landscape/structures.json) are bedded in the ground: under each stair the terrain
    # follows its rise (a little below the treads), and the banks either side ease into it, so no tread sinks into a
    # terrace and no bank stands as a cliff behind a bridge's end
    st_path2 = os.path.join(CONFIG, 'landscape', 'structures.json')
    if os.path.exists(st_path2):
        with open(st_path2, encoding='utf-8') as f:
            stj2 = json.load(f)

        def hs(x, z):
            fi, fj = (x - x0) / step, (z - z0) / step
            i, j = min(n - 2, max(0, int(fi))), min(n - 2, max(0, int(fj)))
            tx, tz = fi - i, fj - j
            a_, b_ = H[j * n + i], H[j * n + i + 1]
            c_, d_ = H[(j + 1) * n + i], H[(j + 1) * n + i + 1]
            return (a_ + (b_ - a_) * tx) * (1 - tz) + (c_ + (d_ - c_) * tx) * tz

        def bank_near(x, z):
            if not stream:
                return -1e9
            best, h = 1e18, -1e9
            for i, p in enumerate(P):
                d = (p['x'] - x) ** 2 + (p['z'] - z) ** 2
                if stream['base'][i] and d < best:
                    best, h = d, stream['base'][i] + p['ground']
            return h
        bridges = stj2.get('logBridges', [])
        for sdef in stj2.get('stairs', []):
            (ax, az), (bx, bz) = sdef['from'], sdef['to']
            def end_h(pt):
                g = hs(*pt)
                for b in bridges:
                    if any(math.hypot(e[0] - pt[0], e[1] - pt[1]) < 1.0 for e in (b['from'], b['to'])):
                        return max(g, bank_near((b['from'][0] + b['to'][0]) / 2, (b['from'][1] + b['to'][1]) / 2))
                return g
            ha, hb = end_h((ax, az)), end_h((bx, bz))
            L = math.hypot(bx - ax, bz - az) or 1
            hw, ease = sdef['width'] / 2 + 0.35, 2.2
            xs, zs = (ax, bx), (az, bz)
            for i, j, x, z in cells((min(xs), min(zs), max(xs), max(zs)), hw + ease + 1.0):
                t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (L * L)
                if t < -0.15 or t > 1.15:
                    continue
                d = abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / L
                if d > hw + ease:
                    continue
                k = j * n + i
                if locked[k]:
                    continue  # a building's or place's pad stays flat (the temple's forecourt); the stair meets it
                nst = max(1, math.ceil(abs(ha - hb) / sdef['riser']))
                target = ha + (hb - ha) * min(1.0, max(0.0, math.floor(min(1.0, max(0.0, t)) * nst + 0.5) / nst)) - 0.07  # just under each tread
                w = 1 - smoothstep(hw, hw + ease, d)
                if t < 0:
                    w *= 1 - smoothstep(0.0, 0.15, -t)
                elif t > 1:
                    w *= 1 - smoothstep(0.0, 0.15, t - 1)
                H[k] = H[k] + (target - H[k]) * w
                if w > 0.3:
                    wall[k] = 0
        log('stairs bedded')

    def height_at(x, z):
        fi, fj = (x - x0) / step, (z - z0) / step
        i, j = min(n - 2, max(0, int(math.floor(fi)))), min(n - 2, max(0, int(math.floor(fj))))
        tx, tz = fi - i, fj - j
        a, b = H[j * n + i], H[j * n + i + 1]
        c, d = H[(j + 1) * n + i], H[(j + 1) * n + i + 1]
        return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz

    # 5. retaining walls (runs of wall cells along pad edges)
    st_file = os.path.join(CONFIG, 'landscape', 'structures.json')
    openings = []
    if os.path.exists(st_file):
        with open(st_file, encoding='utf-8') as f:
            stj = json.load(f)
        openings = [(o['from'][0], o['from'][1], o['to'][0], o['to'][1], o['width']) for o in stj.get('stairs', []) + stj.get('logBridges', [])]
    walls = []
    for p in pads_sorted:
        if not p.walls:
            continue
        run, gap = [], 0
        pts = p.outline(0.5)
        for (x, z, nx, nz) in pts + pts[:1]:
            i, j = int(round((x + nx * 0.2 - x0) / step)), int(round((z + nz * 0.2 - z0) / step))
            ok = 0 <= i < n and 0 <= j < n and wall[j * n + i] == 1
            io, jo = int(round((x + nx * 1.2 - x0) / step)), int(round((z + nz * 1.2 - z0) / step))
            ok = ok and not (0 <= io < n and 0 <= jo < n and (smask[jo * n + io] or smask[j * n + i]))
            ok = ok and not any(abs((x - sx0) * (sz1 - sz0) - (z - sz0) * (sx1 - sx0)) / (math.hypot(sx1 - sx0, sz1 - sz0) or 1) < sw / 2 + 0.6
                                and -0.8 <= ((x - sx0) * (sx1 - sx0) + (z - sz0) * (sz1 - sz0)) / ((sx1 - sx0) ** 2 + (sz1 - sz0) ** 2 or 1) * math.hypot(sx1 - sx0, sz1 - sz0) <= math.hypot(sx1 - sx0, sz1 - sz0) + 0.8
                                for sx0, sz0, sx1, sz1, sw in openings)  # the landscape's stairs and bridges pass here
            inside, outside = height_at(x - nx * 0.4, z - nz * 0.4), height_at(x + nx * 0.9, z + nz * 0.9)
            ok = ok and abs(inside - outside) > (p.wall_threshold or rules['wallThreshold']) * 0.7
            if ok:
                top, bottom = max(inside, outside), min(inside, outside)
                face = 1 if outside < inside else -1  # stones face the lower side
                off = rules['wallBand'] if face == 1 else 0.0  # the face stands at the foot of the steep band
                run.append([round(x + nx * off, 2), round(z + nz * off, 2), round(bottom - 0.25, 2), round(top + 0.04, 2), round(nx * face, 3), round(nz * face, 3)])
            elif run:
                gap += 1
                if gap <= 4:  # short gaps are bridged (low wall), so a terrace edge reads as one wall
                    off = rules['wallBand'] if run[-1][4] * nx + run[-1][5] * nz > 0 else 0.0
                    run.append([round(x + nx * off, 2), round(z + nz * off, 2), round(min(inside, outside) - 0.25, 2), round(max(inside, outside) + 0.04, 2), run[-1][4], run[-1][5]])
                    continue
                run = run[:len(run) - (gap - 1)]
                if len(run) >= 3:
                    walls.append({'pad': p.id, 'points': run})
                run = []
            if ok:
                gap = 0
        run = run[:len(run) - gap] if gap else run
        if len(run) >= 3:
            walls.append({'pad': p.id, 'points': run})
    for w in walls:
        pts = w['points']
        w['length'] = round(sum(math.hypot(pts[q + 1][0] - pts[q][0], pts[q + 1][1] - pts[q][1]) for q in range(len(pts) - 1)), 1)
        w['maxHeight'] = round(max(p[3] - p[2] - 0.3 for p in pts), 2)
    log(f'walls: {len(walls)}')

    # 5b. rock outcrops and shrub slots: along stepped bases on their downhill side, and at the ends of walls (a wall
    # dies into the slope behind a boulder, not with a cut end)
    rocks, shrubs = [], []
    rk = lambda *a: value_noise(*a) + 0.5
    for p in pads_sorted:
        if p.kind != 'step':
            continue
        host = next(q for q in pads if q.id == p.id.rsplit('_step_', 1)[0])  # the building or place it steps down from
        for q, (x, z, nx, nz) in enumerate(p.outline(0.5)):
            if q % 5 or height_at(x + nx * 1.5, z + nz * 1.5) > host.level - 0.5:
                continue
            if smask[int(round((z + nz - z0) / step)) * n + int(round((x + nx - x0) / step))]:
                continue
            u = rk(x * 0.7, z * 0.7, 501)
            if u < 0.35:
                continue
            r = 0.35 + 0.6 * rk(x, z, 502)
            ox, oz = x + nx * (0.3 + r * 0.5), z + nz * (0.3 + r * 0.5)
            rocks.append([round(ox, 2), round(oz, 2), round(height_at(ox, oz) - r * 0.35, 2), round(r, 2), round(rk(x, z, 503) * 6.28, 2)])
            if u > 0.75:
                shrubs.append({'kind': 'snowy_shrub', 'x': round(x + nx * 2.2, 2), 'z': round(z + nz * 2.2, 2), 'y': round(height_at(x + nx * 2.2, z + nz * 2.2), 2), 'near': host.id})
    for w in walls:
        for end, nxt in ((w['points'][0], w['points'][1]), (w['points'][-1], w['points'][-2])):
            dx, dz = end[0] - nxt[0], end[1] - nxt[1]
            L = math.hypot(dx, dz) or 1
            r = 0.45 + 0.4 * rk(end[0], end[1], 504)
            x, z = end[0] + dx / L * r * 0.6, end[1] + dz / L * r * 0.6
            rocks.append([round(x, 2), round(z, 2), round(height_at(x, z) - r * 0.4, 2), round(r, 2), round(rk(x, z, 505) * 6.28, 2)])

    # 6. stone steps on steep secondary paths and trails
    steps = []
    for pr in profiles:
        if pr.kind in ('street', 'main') or 'door path' in pr.path['name']:  # door paths are short: a ramp, not a lone tread
            continue
        q = 0
        while q < len(pr.pts) - 4:
            (ax, az), (bx, bz) = pr.pts[q], pr.pts[q + 4]
            ha, hb = height_at(ax, az), height_at(bx, bz)
            g = abs(hb - ha) / (pr.s[q + 4] - pr.s[q])
            if g > rules['stepsAboveGrade']:
                rot = math.degrees(math.atan2(bx - ax, bz - az))
                steps.append([round((ax + bx) / 2, 2), round((az + bz) / 2, 2), round((ha + hb) / 2, 3), round(rot, 1), round(pr.hw * 2, 2), round(g, 3)])
                q += max(1, int(round(0.15 / g / 0.5 * 2)))  # one tread per 15 cm of rise
            else:
                q += 1

    # 7. ground blend texture (splat, 512 px over the near map): R paved, G trodden, B flagstones, A forest floor
    S = 512
    sr, sg, sb, sa = [0] * (S * S), [0] * (S * S), [0] * (S * S), [0] * (S * S)
    tree_pts = [(t['x'], t['z']) for t in inp.extras.get('trees', [])]
    for jj in range(S):
        z = z0 + (jj + 0.5) * inp.size / S
        for ii in range(S):
            x = x0 + (ii + 0.5) * inp.size / S
            fi, fj = (x - x0) / step, (z - z0) / step
            i, j = int(fi), int(fj)
            k = j * n + i
            o = jj * S + ii
            sr[o], sg[o], sb[o] = paved[k], trodden[k], flag[k]
            # forest floor: north slopes beyond the town, under the tree slots, at the foot of walls
            r = math.hypot(x - CENTRE[0], z - CENTRE[1])
            f = smoothstep(-40, -64, z) * (0.6 + 0.4 * (value_noise(x / 9, z / 9, 77) + 0.5)) * smoothstep(40, 60, r + 25)
            for tx, tz in tree_pts:
                if abs(x - tx) < 3 and abs(z - tz) < 3:
                    f = max(f, 1 - smoothstep(1.0, 3.0, math.hypot(x - tx, z - tz)))
            if wall[k]:
                f = max(f, 0.55)
            sa[o] = max(int(255 * max(0.0, min(1.0, f)) * (1 - paved[k] / 255) * (1 - flag[k] / 255)), trail[k])
    log('splat done')
    # masks for the natural snow and footpath material (usage, drift, canopy, exposed; garden, courtyard, trail)
    from ground_masks import build_masks
    sample_path = os.path.join(CONFIG, 'landscape', 'streetSample.json')
    sample = json.load(open(sample_path, encoding='utf-8')) if os.path.exists(sample_path) else None
    ground_masks, class_masks = build_masks(S, x0, z0, inp.size, height_at, profiles, pads, inp.buildings, walls, rocks, sample, inp.extras)
    log('ground masks done')

    # 8. far map
    far = inp.levels['far']
    fn = int(far['half'] * 2 / far['step']) + 1
    F = []
    for j in range(fn):
        z = -far['half'] + j * far['step']
        for i in range(fn):
            x = -far['half'] + i * far['step']
            inside_near = x0 <= x <= x0 + inp.size and z0 <= z <= z0 + inp.size
            F.append(height_at(x, z) if inside_near else far_height(x, z))

    # 9. reports
    report = {'paths': [], 'buildings': [], 'sightlines': [], 'venues': []}
    for pr in profiles:
        worst, avg, at, rise = pr.grades(height_at)
        report['paths'].append({'name': pr.path['name'], 'kind': pr.kind, 'length': round(pr.length, 1), 'maxGrade': round(worst, 4), 'avgGrade': round(avg, 4), 'at': at,
                                'from': round(pr.h[0], 2), 'to': round(pr.h[-1], 2)})
    for b in inp.buildings:
        p = next(x for x in pads if x.id == b['id'])
        f = b['footprint']
        a = math.radians(b['rotationY'])
        c, s = math.cos(a), math.sin(a)
        corners = [(b['x'] + lx * c + lz * s, b['z'] - lx * s + lz * c) for lx in (-f['w'] / 2, f['w'] / 2) for lz in (-f['d'] / 2, f['d'] / 2)]
        dev = max(abs(height_at(x, z) - p.level) for x, z in corners + [(b['x'], b['z'])])
        report['buildings'].append({'id': b['id'], 'kind': b['kind'], 'pad': p.level, 'layoutElevation': b.get('elevation'), 'maxDeviation': round(dev, 3)})

    def sight(ax, az, ay, bx, bz, by, skip=1.5):
        L = math.hypot(bx - ax, bz - az)
        m = int(L / 0.5)
        worst = -1e9
        for q in range(1, m):
            t = q / m
            if t * L < 0.8 or (1 - t) * L < skip:
                continue
            x, z = ax + (bx - ax) * t, az + (bz - az) * t
            worst = max(worst, height_at(x, z) - (ay + (by - ay) * t))
        return worst  # > 0: the hillside cuts the line

    eye = 1.6
    SQ = next(p.level for p in pads if p.id == 'square')
    sq_eye = [(0.0, 9.0), (-6.0, 6.0), (6.0, -4.0), (0.0, -9.0)]
    venues = [b for b in inp.buildings if b['kind'] in ('venue', 'stage')]
    for v in venues:
        f = v['footprint']
        dx, dz = -v['x'], -v['z']
        L = math.hypot(dx, dz) or 1
        fx, fz = v['x'] + dx / L * min(f['w'], f['d']) / 2, v['z'] + dz / L * min(f['w'], f['d']) / 2
        base = next(x for x in pads if x.id == v['id']).level
        best = min(sight(ex, ez, height_at(ex, ez) + eye, fx, fz, base + 2.4) for ex, ez in sq_eye)
        report['venues'].append({'id': v['id'], 'pad': base, 'aboveSquare': round(base - SQ, 2), 'frontSignClear': best < -0.2, 'margin': round(-best, 2),
                                 'front': [round(fx, 1), round(fz, 1)], 'fromSquare': round(math.hypot(fx, fz), 1),
                                 'bearing': round(math.degrees(math.atan2(fx, -fz)) % 360)})  # 0 = north (up the hill), 90 = east
    lookouts = [('arrival (gate)', -0.9, 52.0), ('street, shops', -1.5, 32.0), ('street top', -0.6, 16.0), ("Poets' walk", -12.0, -15.6),
                ('lane to the Whispering Garden', -2.5, -22.0), ('upper path', 10.0, -35.0), ('lane to the International café', 17.0, -31.5)]
    stage = next(b for b in inp.buildings if b['id'] == 'main_stage')
    for name, x, z in lookouts:
        y = height_at(x, z) + eye
        for tname, tx, tz, ty in (('square (fir)', 0.0, -1.5, SQ + 3.0), ('stage', stage['x'], stage['z'], SQ + 2.0)):
            m = sight(x, z, y, tx, tz, ty, skip=3.0)
            report['sightlines'].append({'from': name, 'to': tname, 'clear': m < -0.2, 'margin': round(-m, 2)})
    report['walls'] = {'count': len(walls), 'totalLength': round(sum(w['length'] for w in walls), 1), 'maxHeight': max([w['maxHeight'] for w in walls] or [0])}
    report['steps'] = len(steps)
    report['slots'] = [{'kind': t['kind'], 'x': t['x'], 'z': t['z'], 'y': round(height_at(t['x'], t['z']), 3)} for t in inp.extras.get('trees', [])]

    # encode
    hmin, hmax = math.floor(min(H)) - 1, math.ceil(max(H)) + 1
    q16 = [int(round((h - hmin) / (hmax - hmin) * 65535)) for h in H]
    fmin, fmax = math.floor(min(F)) - 1, math.ceil(max(F)) + 1
    f16 = [int(round((h - fmin) / (fmax - fmin) * 65535)) for h in F]
    meta = {
        'comment': 'Generated by tools/terrain/build_terrain.py (W01). Do not edit: change terrainLevels.json or the layout and rebuild.',
        'variant': variant,
        'terrain': terrain,
        'near': {'file': f'assets/terrain/{terrain}/height.png', 'x0': x0, 'z0': z0, 'size': inp.size, 'n': n, 'min': hmin, 'max': hmax},
        'far': {'file': f'assets/terrain/{terrain}/far.png', 'x0': -far['half'], 'z0': -far['half'], 'size': far['half'] * 2, 'n': fn, 'min': fmin, 'max': fmax},
        'splat': {'file': f'assets/terrain/{terrain}/splat.png', 'size': S},
        'ground': {'file': f'assets/terrain/{terrain}/ground.png', 'classes': f'assets/terrain/{terrain}/classes.png', 'size': S},
        'rules': rules,
        'pads': [{'id': p.id, 'kind': p.kind, 'level': p.level, 'label': p.label} for p in pads],
        'walls': walls,
        'steps': steps,
        'rocks': rocks,
        'shrubSlots': shrubs,
        'stream': stream,
        'report': report,
    }
    out = os.path.join(ROOT, 'public', 'assets', 'terrain', terrain)
    if write:
        os.makedirs(out, exist_ok=True)
    target = (lambda name: os.path.join(out, name)) if write else (lambda name: None)
    meta['sha256'] = {
        'height': hashlib.sha256(write_gray16(target('height.png'), n, n, q16)).hexdigest(),
        'far': hashlib.sha256(write_gray16(target('far.png'), fn, fn, f16)).hexdigest(),
        'splat': hashlib.sha256(write_rgba8(target('splat.png'), S, S, [sr, sg, sb, sa])).hexdigest(),
        'ground': hashlib.sha256(write_rgba8(target('ground.png'), S, S, ground_masks)).hexdigest(),
        'classes': hashlib.sha256(write_rgba8(target('classes.png'), S, S, class_masks)).hexdigest(),
    }
    if write:
        os.makedirs(os.path.join(CONFIG, 'terrain'), exist_ok=True)
        with open(os.path.join(CONFIG, 'terrain', f'{terrain}.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(meta, f, indent=1, ensure_ascii=False)
            f.write('\n')
        from section import write_sections
        write_sections(os.path.join(ROOT, 'docs', 'terrain', f'section_{terrain}.svg'), height_at, pads, inp)
    return meta, H


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--variant', default='suggested', choices=['suggested', 'current'])
    ap.add_argument('--terrain', default='A', help='terrain variant: reads src/world/config/terrainLevels.<terrain>.json (A, B)')
    ap.add_argument('--buildings', help='a JSON file {"buildings": [...]} with live positions (the placement tool)')
    a = ap.parse_args(argv)
    meta, _ = build(a.variant, buildings_file=a.buildings, terrain=a.terrain)
    r = meta['report']
    for p in r['paths']:
        if p['kind'] in ('street', 'main'):
            print(f"  {p['name']:<55} {p['length']:6.1f} m  max {p['maxGrade'] * 100:5.2f}%  avg {p['avgGrade'] * 100:5.2f}%  {p['from']:+.2f} -> {p['to']:+.2f}")
    print('walls', r['walls'], 'steps', r['steps'])
    print('buildings off pad >5 cm:', [b for b in r['buildings'] if b['maxDeviation'] > 0.05])
    print('venues:', [(v['id'], v['aboveSquare'], v['frontSignClear']) for v in r['venues']])
    print('sightlines blocked:', [s for s in r['sightlines'] if not s['clear']])


if __name__ == '__main__':
    main()
