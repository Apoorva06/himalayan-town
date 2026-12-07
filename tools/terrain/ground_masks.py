"""
Masks for the town-wide natural snow and footpath material (src/world/terrain/naturalGround.ts), generated with the
terrain from the same data, so they follow the placement whenever the terrain is rebuilt:

ground.png (RGBA, 512 px over the near map):
  R usage    where people walk most: the path graph (street > main > lane > trail) along each path's walking line,
             more at junctions and in front of shop counters and venue doors; drives trodden snow, worn stone, footprints
  G drift    snow piled against buildings, walls, boulders, benches, planters and trunks (more on their shaded north side)
             and in hollows
  B canopy   thinner snow under tree crowns (tree slots, the street sample's trees): needles and earth show
  A exposed  patches of grass, moss and soil where the snow is thin: macro noise, sun-facing and steeper ground; never
             on the paths or in drifts
classes.png (RGBA): R garden, G courtyard (venue grounds and forecourts), B trail (forest and bonfire trails), A spare.
"""
import math

from build_terrain import smoothstep, value_noise, seg_closest

TRUNKS = {'deodar': 3.6, 'bluepine': 3.0, 'silverfir': 2.6, 'chinar': 4.5, 'cherry': 2.5, 'poplar': 2.0, 'willow': 3.0}


def build_masks(S, x0, z0, size, height_at, profiles, pads, buildings, walls, rocks, sample, extras):
    px = size / S
    usage, drift, canopy, exposed = [0.0] * (S * S), [0.0] * (S * S), [0.0] * (S * S), [0.0] * (S * S)
    garden, court, trail = [0.0] * (S * S), [0.0] * (S * S), [0.0] * (S * S)

    def raster(bbox, fn):
        i0, i1 = max(0, int((bbox[0] - x0) / px)), min(S - 1, int((bbox[2] - x0) / px) + 1)
        j0, j1 = max(0, int((bbox[1] - z0) / px)), min(S - 1, int((bbox[3] - z0) / px) + 1)
        for j in range(j0, j1 + 1):
            z = z0 + (j + 0.5) * px
            for i in range(i0, i1 + 1):
                fn(j * S + i, x0 + (i + 0.5) * px, z)

    # usage: the walking line of each path (narrower than the path), weighted by kind; trails as their own class
    weight = {'street': 1.0, 'main': 0.75, 'secondary': 0.5, 'trail': 0.35}
    for pr in profiles:
        w0, hw = weight.get(pr.kind, 0.4), pr.hw
        pts = pr.pts[::2] + [pr.pts[-1]]
        xs, zs = [p[0] for p in pts], [p[1] for p in pts]
        bb = (min(xs) - hw - 1, min(zs) - hw - 1, max(xs) + hw + 1, max(zs) + hw + 1)
        ends = (pts[0], pts[-1])

        def f(k, x, z, pts=pts, w0=w0, hw=hw, kind=pr.kind, ends=ends):
            near = [seg_closest(x, z, *pts[q], *pts[q + 1])[0] for q in range(len(pts) - 1)
                    if min(pts[q][0], pts[q + 1][0]) - hw - 1 < x < max(pts[q][0], pts[q + 1][0]) + hw + 1
                    and min(pts[q][1], pts[q + 1][1]) - hw - 1 < z < max(pts[q][1], pts[q + 1][1]) + hw + 1]
            d = min(near) if near else 99
            if d > hw + 1:
                return
            line = math.exp(-(d / (hw * 0.6)) ** 2)            # the walking line, not a uniform band
            line *= 0.75 + 0.25 * (value_noise(x / 2.3, z / 2.3, 301) + 0.5)
            near_end = min(math.hypot(x - e[0], z - e[1]) for e in ends)
            line *= 1.0 + 0.4 * (1 - smoothstep(0, 3.0, near_end))  # junctions and door ends see more feet
            usage[k] = max(usage[k], min(1.0, w0 * line))
            if kind == 'trail':
                trail[k] = max(trail[k], 1 - smoothstep(hw * 0.7, hw + 0.6, d))
        raster(bb, f)
    # shop counters and venue doors: people stand there
    for b in buildings:
        if b['kind'] not in ('shop', 'venue', 'stage'):
            continue
        a = math.radians(b['rotationY'])
        fx, fz = math.sin(a), math.cos(a)
        cx, cz = b['x'] + fx * (b['footprint']['d'] / 2 + 1.4), b['z'] + fz * (b['footprint']['d'] / 2 + 1.4)
        r = b['footprint']['w'] * 0.45

        def f(k, x, z, cx=cx, cz=cz, r=r):
            usage[k] = max(usage[k], 0.6 * (1 - smoothstep(0.3 * r, r + 0.8, math.hypot(x - cx, z - cz))))
        raster((cx - r - 1, cz - r - 1, cx + r + 1, cz + r + 1), f)

    # drift: against building footprints (shaded north side more), walls, boulders, furniture, trunks
    for b in buildings:
        a = math.radians(b['rotationY'])
        c, s = math.cos(a), math.sin(a)
        hw, hd = b['footprint']['w'] / 2, b['footprint']['d'] / 2
        ext = math.hypot(hw, hd) + 2.6

        def f(k, x, z, b=b, c=c, s=s, hw=hw, hd=hd):
            dx, dz = x - b['x'], z - b['z']
            lx, lz = dx * c - dz * s, dx * s + dz * c
            qx, qz = abs(lx) - hw, abs(lz) - hd
            d = math.hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0)
            if d < 0 or d > 2.4:
                return
            north = 0.55 + 0.45 * smoothstep(0.2, -0.6, dz / (math.hypot(dx, dz) or 1))  # the shaded side holds more snow
            lump = 0.7 + 0.3 * (value_noise(x / 1.1, z / 1.1, 311) + 0.5)
            drift[k] = max(drift[k], (1 - smoothstep(0.15, 2.3, d)) * north * lump)
        raster((b['x'] - ext, b['z'] - ext, b['x'] + ext, b['z'] + ext), f)
    for w in walls:
        pts = [(p[0], p[1]) for p in w['points']]
        xs, zs = [p[0] for p in pts], [p[1] for p in pts]

        def f(k, x, z, pts=pts):
            d = min(seg_closest(x, z, *pts[q], *pts[q + 1])[0] for q in range(len(pts) - 1))
            if d < 1.6:
                drift[k] = max(drift[k], (1 - smoothstep(0.2, 1.5, d)) * (0.65 + 0.35 * (value_noise(x / 1.3, z / 1.3, 312) + 0.5)))
        raster((min(xs) - 2, min(zs) - 2, max(xs) + 2, max(zs) + 2), f)
    dots = [(r_[0], r_[1], r_[3]) for r_ in rocks]
    if sample:
        dots += [(b['x'], b['z'], 0.8) for b in sample.get('benches', [])] + [(p['x'], p['z'], p['r']) for p in sample.get('planters', [])]
        dots += [(p['x'], p['z'], 0.35) for p in sample.get('plants', []) if p['item'].split('_')[0] in TRUNKS]
    for x_, z_, r_ in dots:
        def f(k, x, z, x_=x_, z_=z_, r_=r_):
            d = math.hypot(x - x_, z - z_) - r_
            if 0 < d < 1.0:
                drift[k] = max(drift[k], (1 - smoothstep(0.0, 0.9, d)) * 0.7)
        raster((x_ - r_ - 1, z_ - r_ - 1, x_ + r_ + 1, z_ + r_ + 1), f)

    # canopy: thinner snow under crowns
    crowns = [(t['x'], t['z'], 2.8) for t in extras.get('trees', []) if t.get('kind') == 'deodar']
    if sample:
        crowns += [(p['x'], p['z'], TRUNKS[p['item'].split('_')[0]] * p['scale']) for p in sample.get('plants', []) if p['item'].split('_')[0] in TRUNKS]
    for x_, z_, r_ in crowns:
        def f(k, x, z, x_=x_, z_=z_, r_=r_):
            d = math.hypot(x - x_, z - z_)
            if d < r_:
                canopy[k] = max(canopy[k], (1 - smoothstep(0.2 * r_, 0.75 * r_, d)) * (0.6 + 0.4 * (value_noise(x / 0.9, z / 0.9, 321) + 0.5)))
        raster((x_ - r_, z_ - r_, x_ + r_, z_ + r_), f)

    # classes: gardens and courtyards from the pads
    for p in pads:
        if p.kind in ('site',) or (p.kind == 'place' and 'Garden' not in p.id and p.id not in ('arrival',)):
            target = court
        elif p.kind == 'place' and 'Garden' in p.id:
            target = garden
        else:
            continue
        def f(k, x, z, p=p, target=target):
            d = p.sdf(x, z) + 0.8 * value_noise(x / 2.1, z / 2.1, 331)
            target[k] = max(target[k], 1 - smoothstep(-0.6, 0.6, d))
        raster(p.bbox, f)

    # exposed patches: thin snow on sun-facing, steeper or windswept ground, never on paths or in drifts
    for j in range(S):
        z = z0 + (j + 0.5) * px
        for i in range(S):
            x = x0 + (i + 0.5) * px
            k = j * S + i
            h0 = height_at(x, z)
            south = (height_at(x, z - 0.8) - height_at(x, z + 0.8)) / 1.6       # ground falling to the south: sun
            steep = abs(height_at(x + 0.8, z) - height_at(x - 0.8, z)) / 1.6 + abs(south)
            n = (value_noise(x / 3.6, z / 3.6, 341) + 0.5) * 0.6 + (value_noise(x / 1.3, z / 1.3, 342) + 0.5) * 0.4
            e = smoothstep(0.66, 0.9, n + 0.2 * smoothstep(0.02, 0.2, south) + 0.25 * smoothstep(0.12, 0.45, steep))
            e *= (1 - min(1.0, usage[k] * 2.0)) * (1 - drift[k]) * (1 - garden[k] * 0.3)
            exposed[k] = max(e, canopy[k] * 0.35)
            del h0
    q = lambda v: max(0, min(255, int(round(v * 255))))
    ground = [[q(v) for v in usage], [q(v) for v in drift], [q(v) for v in canopy], [q(v) for v in exposed]]
    classes = [[q(v) for v in garden], [q(v) for v in court], [q(v) for v in trail], [0] * (S * S)]
    return ground, classes
