"""Plant archetypes: each turns a parameter dict (species.json: species defaults + variant overrides) into meshes per
material, for one level of detail (lod 0 close, lod 1 medium). Adding a species = adding data; adding a new growth
habit = adding one function to ARCHETYPES.

    conifer    tiered whorls of branches with needle-spray cards (deodar, silver fir) or hanging needle tufts (blue pine)
    broadleaf  recursive forking limbs with twig, blossom, leaf or berry cards (cherry, chinar, poplar, willow, harsingar)
    shrub      many stems from the ground, arching, with sprig cards (cotoneaster, rose, sarcococca, viburnum)
    ground     small ground items: fern, grass tuft, moss on stone, leaf and petal litter, fallen cones
"""
import numpy as np

from geom import UP, Mesh, blob, card, cross, direction, norm, rotate_y, tube
from layout import cell_rect

WOOD, FOLIAGE = 0.0, 1.0


class Plant:
    """Meshes by material name plus the cards' centres (for snow catch and ambient occlusion)."""

    def __init__(self, p):
        self.p = p
        self.meshes = {}
        self.masked = set()
        self.centres = []
        self.tips = []  # bough and twig tips: (tip point, outward direction, branch length), for ornament and wish anchors
        self.boughs = []  # points along the limbs (broadleaf), for ribbons tied on the wood

    def mesh(self, name, masked=False):
        if masked:
            self.masked.add(name)
        return self.meshes.setdefault(name, Mesh())

    def foliage(self):
        return self.mesh('foliage', masked=True)


def jitter(rng, v, frac):
    return v * (1 + rng.uniform(-frac, frac))


def lerp(a, b, t):
    return a + (b - a) * t


# ---------------------------------------------------------------- shared pieces

def trunk_path(p, rng, lod):
    """Trunk centre line with gentle wobble, lean and (deodar) a nodding leader. Returns points and radius function."""
    h = p['height']
    n = max(4, int(h / (1.2 if lod == 0 else 3.0)) + 1)
    ys = np.linspace(0, h, n)
    if lod == 0:  # extra rings near the ground: the root flare curves smoothly instead of in facets
        ys = np.unique(np.r_[ys, [y for y in (0.12, 0.3, 0.55, 0.85) if y < h * 0.2]])
    lean = np.radians(p.get('lean', 0))
    lean_az = rng.uniform(0, 2 * np.pi)
    wob = p.get('wobble', 0.04) * h
    phase = rng.uniform(0, 6.3, 2)
    pts = []
    for y in ys:
        f = y / h
        off = np.array([np.sin(f * 5.1 + phase[0]), 0, np.cos(f * 4.3 + phase[1])]) * wob * f
        off += np.array([np.cos(lean_az), 0, np.sin(lean_az)]) * np.sin(lean) * y
        nod = p.get('nod', 0)
        if nod and f > 0.86:
            off += np.array([np.cos(lean_az + 1.3), -0.4, np.sin(lean_az + 1.3)]) * nod * ((f - 0.86) / 0.14) ** 2
        pts.append(np.array([0, y, 0]) + off)
    r0 = p['trunk_radius']

    def radius(y):
        f = min(max(y / h, 0), 1)
        flare = 1 + p.get('flare', 0.35) * np.exp(-y / max(0.5, r0 * 3))
        return max(0.012, r0 * (1 - f) ** p.get('taper', 0.85) * flare + 0.01 * (1 - f))

    return np.array(pts), radius


def trunk_point(pts, y):
    """Point on the trunk polyline at height y (linear interpolation by height)."""
    ys = pts[:, 1]
    i = int(np.clip(np.searchsorted(ys, y) - 1, 0, len(pts) - 2))
    t = (y - ys[i]) / max(1e-6, ys[i + 1] - ys[i])
    return pts[i] + (pts[i + 1] - pts[i]) * np.clip(t, 0, 1)


def add_trunk(plant, pts, radius, lod, rng):
    p = plant.p
    sides = p.get('trunk_sides_close', p.get('trunk_sides', 10)) if lod == 0 else 6  # rounder trunk only up close
    h = p['height']
    tube(plant.mesh(p['bark']), pts, [radius(q[1]) for q in pts], sides,
         lambda i: (0.02 + 0.25 * (pts[i][1] / h) ** 2, 0.25, 1.0, WOOD), tile=p.get('bark_tile', 1.2), cap=True)
    roots = p.get('roots', 0) if lod == 0 else min(p.get('roots', 0), 3)
    for k in range(roots):  # exposed roots running into the ground (old trees)
        az = 2 * np.pi * k / roots + rng.uniform(-0.3, 0.3)
        r = radius(0)
        start = np.array([np.cos(az) * r * 0.6, r * 0.9, np.sin(az) * r * 0.6])
        length = r * rng.uniform(2.5, 4.5)
        path = [start + direction(az, -0.25 - 0.35 * f) * length * f for f in np.linspace(0, 1, 5)]
        path = [np.array([q[0], max(q[1] - 0.12 * length * (i / 4) ** 2, -0.5), q[2]]) for i, q in enumerate(path)]  # dive in, not deep
        tube(plant.mesh(p['bark']), path, np.linspace(r * 0.45, r * 0.08, 5), 6 if lod == 0 else 4,
             lambda i: (0, 0.6, 0.85, WOOD), tile=p.get('bark_tile', 1.2))


def spray(plant, cell, base, along, width, length, rng, roll=0.0, bend=0.0, outward=None, wind=0.6, flip=None, snow=1.0, layers=1):
    """A flat needle or leaf spray lying along a branch: attached at base, extending `length` along `along`."""
    along = norm(along)
    side = cross(along, UP)
    if abs(side[0]) + abs(side[1]) + abs(side[2]) < 1e-4:
        side = np.array([1.0, 0, 0])
    side = norm(side)
    lift = norm(cross(side, along))  # the spray's upper face normal
    side = side * np.cos(roll) + lift * np.sin(roll)
    face = norm(cross(side, along))
    if face[1] < 0:
        face = -face
    nrm = norm(face * 0.65 + (outward if outward is not None else face) * 0.35 + UP * 0.2)
    rect = cell_rect(cell, flip if flip is not None else rng.random() < 0.5)
    card(plant.foliage(), base, side * width / 2, along * length, rect, (wind, snow, 1, FOLIAGE), normal=nrm, bend=bend,
         snow_rows=(1.0, 0.7), droop_normal=0.35)
    plant.centres.append(base + along * length * 0.5)
    for k in range(1, layers):  # deodar: overlapping layers hanging under the top spray
        side2 = norm(side * np.cos(0.35 * k) + face * np.sin(0.35 * k) * (1 if rng.random() < 0.5 else -1))
        off = -UP * 0.1 * k * length + along * length * 0.12 * k
        card(plant.foliage(), base + off, side2 * width * (0.85 ** k) / 2, along * length * (0.9 ** k), cell_rect(cell, rng.random() < 0.5),
             (wind, snow * 0.6, 0.85, FOLIAGE), normal=nrm, bend=bend * 1.4, snow_rows=(1.0, 0.5), droop_normal=0.45)


def hanging(plant, cell, tip, out, length, width, rng, cards=3, droop=0.75, wind=0.8, snow=1.0):
    """A tuft of crossed cards hanging from a twig tip (pine needle bunch, willow twigs, blossom clusters)."""
    out = norm(out * np.array([1, 0, 1]) + np.array([0, 1e-3, 0]))
    down = norm(out * (1 - droop) - UP * droop)
    a0 = rng.uniform(0, np.pi)
    for k in range(cards):
        a = a0 + np.pi * k / cards
        side = norm(rotate_y(np.array([1.0, 0, 0]), a))
        side = norm(side - down * np.dot(side, down))
        nrm = norm(out * 0.7 + UP * 1.0)  # mostly sky-facing: needle bunches scatter light, they are not flat boards
        dl = length * rng.uniform(0.8, 1.15)
        card(plant.foliage(), tip, side * width * rng.uniform(0.75, 1.1) / 2, norm(down + rng.normal(0, 0.15, 3)) * dl, cell_rect(cell, rng.random() < 0.5),
             (wind, snow, 1, FOLIAGE), normal=nrm, bend=dl * rng.uniform(0.1, 0.3), snow_rows=(0.9, 0.05))
    plant.centres.append(tip + down * length * 0.5)


# ---------------------------------------------------------------- conifer

def conifer(p, rng, lod):
    plant = Plant(p)
    h = p['height']
    pts, radius = trunk_path(p, rng, lod)
    add_trunk(plant, pts, radius, lod, rng)
    crown0 = p['crown_base'] * h
    top = h * p.get('crown_top', 0.97)
    lmax = p['crown_radius']
    shape = p.get('shape', [0.9, 0.25])
    spacing = p['whorl_spacing'] * (1 if lod == 0 else p.get('lod1_spacing', 1.5))
    tier = p.get('tier', 0)  # deodar: branches gathered into layers with gaps between
    golden = np.pi * (3 - np.sqrt(5))
    az = rng.uniform(0, 6.3)
    y = crown0
    bark = plant.mesh(p['bark'])
    style = p.get('foliage_style', 'spray')
    # dead stubs below the living crown (older trees)
    for _ in range(p.get('stubs', 0) if lod == 0 else 0):
        sy = rng.uniform(1.5, crown0)
        sd = direction(rng.uniform(0, 6.3), rng.uniform(-0.4, 0.1))
        s0 = trunk_point(pts, sy)
        tube(bark, [s0, s0 + sd * rng.uniform(0.3, 1.0)], [radius(sy) * 0.25, 0.015], 4, lambda i: (0, 0.7, 0.8, WOOD), tile=1.0)
    while y < top:
        t = (y - crown0) / max(1e-6, top - crown0)
        if tier and (y / tier) % 1.0 > p.get('tier_fill', 0.6):
            y += spacing * 0.5
            continue
        count = rng.integers(p['per_whorl'][0], p['per_whorl'][1] + 1)
        for _ in range(count):
            az += golden + rng.uniform(-0.5, 0.5) * p.get('irregular', 0.3)
            if rng.random() < p.get('missing', 0.08):
                continue
            prof = (1 - t) ** shape[0] * (0.55 + 0.45 * min(1.0, t / max(shape[1], 1e-3)))
            length = jitter(rng, lmax * prof, p.get('length_jitter', 0.2)) + 0.25
            pitch = np.radians(lerp(p['pitch'][0], p['pitch'][1], t) + rng.uniform(-6, 6))
            branch(plant, pts, radius, y + rng.uniform(-0.2, 0.2) * spacing, az, pitch, length, lmax, lod, rng, style)
        y += spacing * rng.uniform(0.75, 1.25)
    # leader: the top spire carries a few short sprays
    if style == 'spray':
        n_lead = p.get('leader_sprays', 4) if lod == 0 else 3
        for k in range(n_lead):
            a = az + k * 2.4
            at = trunk_point(pts, h * (1 - 0.1 * k / n_lead) - 0.2)
            spray(plant, p['cell'], at, direction(a, np.radians(-35 - 15 * k / n_lead)), p['spray_width'] * 0.45,
                  p['spray_length'] * 0.55, rng, roll=0.4, outward=direction(a, 0), wind=1.0, bend=0.15)
    elif style == 'tuft':
        hanging(plant, p['cell'], pts[-1], direction(az, 0), p['tuft_length'] * 0.8, p['tuft_width'], rng, cards=2 if lod else 3)
    return plant


def branch(plant, pts, radius, y, az, pitch, length, lmax, lod, rng, style):
    p = plant.p
    h = p['height']
    base = trunk_point(pts, y)
    d = direction(az, pitch)
    k = 6 if lod == 0 else 3
    path, dirs = [base], []
    droop, tip_up = p.get('droop', 0.3), p.get('tip_up', 0.0)
    for i in range(1, k + 1):
        s = i / k
        d = norm(d + np.array([0, -droop * 1.2 / k + tip_up * 2.2 * s / k, 0]) + rng.normal(0, 0.04, 3))
        dirs.append(d)
        path.append(path[-1] + d * length / k)
    path = np.array(path)
    rb = max(0.02, radius(y) * p.get('branch_thickness', 0.4) * (length / lmax) ** 0.7)
    radii = np.linspace(rb, 0.008, len(path))
    radii[0] = rb * 1.35  # collar: the branch swells where it grows out of the trunk, so no hard seam
    wind_at = lambda i: (0.15 + 0.6 * i / k, 1.0, 0.9, WOOD)  # noqa: E731
    tube(plant.mesh(p['bark']), path, radii, (5 if lod == 0 else 3), wind_at, tile=p.get('bark_tile', 1.0))
    outward = norm(np.array([np.cos(az), 0.0, np.sin(az)]))
    plant.tips.append((path[-1], outward, length))
    cell = p['cell']
    if style == 'spray':
        sw, sl = p['spray_width'], p['spray_length']
        low_tier = y < h * (p['crown_base'] + (1 - p['crown_base']) * 0.35)  # the lower tiers seen from the path
        step = sl * (0.5 if lod == 0 else 0.85)
        f = p.get('bare_inner', 0.15)
        while f < 1.0:
            i = min(k - 1, int(f * k))
            at = path[0] + (path[-1] - path[0]) * f if k < 2 else path[i] + (path[i + 1] - path[i]) * (f * k - i)
            w = sw * (1.25 - 0.6 * f) * (1 if lod == 0 else 1.5) * rng.uniform(0.8, 1.15)
            ll = sl * (1 if lod == 0 else 1.4) * rng.uniform(0.85, 1.15)
            roll = rng.normal(0, p.get('roll', 0.22))
            spray(plant, cell, at, dirs[i], w, min(ll, length * (1.05 - f) + 0.2), rng, roll=roll, bend=p.get('bend', 0.08) * ll,
                  outward=outward, wind=0.3 + 0.6 * f, layers=p.get('layers', 1) if lod == 0 else 1)
            if lod == 0 and low_tier and f < p.get('depth_inner', 0.0):  # foreground depth near the trunk
                spray(plant, cell, at + UP * 0.05, dirs[i], w * 0.6, min(ll, length * (1.05 - f) + 0.2) * 0.85, rng,
                      roll=roll + (1.1 if rng.random() < 0.5 else -1.1), bend=p.get('bend', 0.08) * ll * 1.8, outward=outward,
                      wind=0.3 + 0.6 * f, snow=0.6)
            f += step / max(length, 0.5)
        # side shoots: short sprays angled off the branch, both sides
        shoots = int(length * p.get('shoots_per_m', 1.2) * (1 if lod == 0 else 0.6))
        for _ in range(shoots):
            f = rng.uniform(0.25, 0.95)
            i = min(k - 1, int(f * k))
            at = path[i] + (path[i + 1] - path[i]) * (f * k - i)
            side = 1 if rng.random() < 0.5 else -1
            sd = norm(dirs[i] + norm(cross(dirs[i], UP)) * side * rng.uniform(0.6, 1.2))
            spray(plant, cell, at, sd, sw * 0.7, sl * 0.8 * (1.1 - f * 0.4), rng, roll=rng.normal(0, 0.3), bend=0.05,
                  outward=outward, wind=0.4 + 0.5 * f)
    elif style == 'tuft':
        # blue pine: twigs along the outer part end in drooping needle bunches; long cones hang near the top
        twigs = max(2, int(length * p.get('twigs_per_m', 2.2) * (1 if lod == 0 else 0.7)))
        for j in range(twigs):
            f0 = p.get('twig_from', 0.3)
            f = f0 + (1 - f0) * (j + rng.random()) / twigs
            i = min(k - 1, int(f * k))
            at = path[i] + (path[i + 1] - path[i]) * (f * k - i)
            sd = norm(dirs[i] + norm(cross(dirs[i], UP)) * rng.uniform(-1, 1) + UP * rng.uniform(0.1, 0.6))
            tl = rng.uniform(0.2, 0.5) * (1 - 0.3 * f)
            tip = at + sd * tl
            if lod == 0:
                tube(plant.mesh(p['bark']), [at, tip], [0.018, 0.006], 3, lambda i: (0.5, 1, 0.9, WOOD), tile=0.4)
            cards = p.get('tuft_cards', 3) if lod == 0 else 2
            scale = 1 if lod == 0 else 1.35
            hanging(plant, cell, tip, sd, p['tuft_length'] * rng.uniform(0.8, 1.2) * scale, p['tuft_width'] * scale, rng, cards=cards,
                    droop=p.get('tuft_droop', 0.7), wind=0.5 + 0.5 * f)
        tip = path[-1]
        hanging(plant, cell, tip, dirs[-1], p['tuft_length'] * 1.1, p['tuft_width'] * 1.2, rng, cards=3 if lod == 0 else 2, droop=0.45)
        if lod == 0 and y > h * 0.55 and rng.random() < p.get('cone_chance', 0.3):
            for _ in range(rng.integers(1, 4)):
                at = path[rng.integers(2, k)] + rng.normal(0, 0.05, 3)
                cl = rng.uniform(0.15, 0.28)
                tube(plant.mesh('cone'), [at, at - UP * cl * 0.5 + outward * 0.03, at - UP * cl], [0.03, 0.035, 0.012], 5,
                     lambda i: (0.7, 0.9, 0.9, WOOD), tile=0.15)


# ---------------------------------------------------------------- broadleaf

def broadleaf(p, rng, lod):
    plant = Plant(p)
    h = p['height']
    fork = p['fork_height']
    lean = np.radians(p.get('lean', 0))
    az0 = rng.uniform(0, 6.3)
    d0 = norm(UP + direction(az0, 0) * np.tan(lean))
    grow(plant, np.zeros(3), d0, fork, p['trunk_radius'], 0, lod, rng, h)
    lit = p.get('litter')
    if lit and lod == 0:  # fallen petals or flowers lying on top of the snow beneath the crown
        for _ in range(lit['pieces']):
            c = np.array([rng.normal(0, lit['spread']), 0.02 + rng.uniform(0, 0.01), rng.normal(0, lit['spread'])])
            a = rng.uniform(0, 6.3)
            s = lit['size'] * rng.uniform(0.7, 1.2)
            au, av = rotate_y(np.array([1.0, 0, 0]), a) * s / 2, rotate_y(np.array([0, 0, 1.0]), a) * s
            card(plant.foliage(), c - av / 2, au, av, cell_rect(lit['cell'], rng.random() < 0.5), (0, 0, 1, FOLIAGE), normal=UP)
    return plant


def grow(plant, start, d, length, radius, level, lod, rng, h):
    p = plant.p
    levels = p['levels'] - (1 if lod == 1 and p['levels'] > 2 else 0)
    k = 6 if level == 0 else (4 if level < 2 else 3)
    if lod == 1:
        k = max(2, k - 2)
    if level:  # start inside the parent limb, so the joint reads as one piece of wood
        start = start - d * radius * 0.8
    path = [start]
    dd = d
    grav = p['gravity'][min(level, len(p['gravity']) - 1)]
    for i in range(k):
        dd = norm(dd + UP * grav / k + rng.normal(0, p.get('kink', 0.12), 3))
        path.append(path[-1] + dd * length / k)
    path = np.array(path)
    end_r = radius * p.get('radius_ratio', 0.62)
    sides = [p.get('trunk_sides', 9), 6, 4, 3, 3][min(level, 4)]
    if lod == 1:
        sides = max(3, sides // 2 + 1)
    radii = np.linspace(radius, end_r, len(path))
    if level:
        radii[0] = radius * 1.2  # collar
    tube(plant.mesh(p['bark']), path, radii, sides,
         lambda i: (min(1, 0.05 + level * 0.25 + 0.2 * i / k), p.get('wood_snow', 1.0), 0.95, WOOD), tile=p.get('bark_tile', 1.0),
         cap=level == 0)
    if level == 0 and p.get('roots', 0):
        for kk in range(p['roots'] if lod == 0 else 2):
            az = 2 * np.pi * kk / p['roots'] + rng.uniform(-0.3, 0.3)
            s = np.array([np.cos(az) * radius * 0.5, radius * 0.8, np.sin(az) * radius * 0.5])
            tube(plant.mesh(p['bark']), [s, s + direction(az, -0.5) * radius * 2.5], [radius * 0.4, radius * 0.08], 5,
                 lambda i: (0, 0.6, 0.85, WOOD), tile=0.8)
    if level >= 1:
        plant.boughs.extend(path[1:])
    if level >= levels:
        plant.tips.append((path[-1], norm(np.array([path[-1][0], 0, path[-1][2]]) + 1e-6), length))
        twigs(plant, path, dd, level, lod, rng, h)
        return
    lo, hi = p['children'][min(level, len(p['children']) - 1)]
    n = int(rng.integers(lo, hi + 1))
    ratio = p['length_ratio'][min(level, len(p['length_ratio']) - 1)]
    spread = np.radians(p['spread'][min(level, len(p['spread']) - 1)])
    for c in range(n):
        last = c == n - 1 and p.get('leader', True)
        f = 1.0 if last else rng.uniform(p.get('child_start', 0.45), 0.95)
        i = min(k - 1, int(f * k))
        at = path[i] + (path[i + 1] - path[i]) * (f * k - i)
        az = 2 * np.pi * c / n + rng.uniform(-0.6, 0.6)
        axis = norm(cross(dd, direction(az, 0)) + rng.normal(0, 0.1, 3))
        ang = spread * (0.35 if last else rng.uniform(0.7, 1.2))
        nd = norm(dd * np.cos(ang) + cross(axis, dd) * np.sin(ang))
        child_len = length * ratio * rng.uniform(0.75, 1.15) * (1 if level else p.get('limb_scale', 1.0))
        child_r = max(0.01, radius * p.get('radius_ratio', 0.62) * (0.95 if last else rng.uniform(0.6, 0.85)))
        if level == 0 and not last and p.get('limb_height'):
            child_len *= 1.0
        grow(plant, at, nd, child_len, child_r, level + 1, lod, rng, h)


def twigs(plant, path, d, level, lod, rng, h):
    """Ends of the finest limbs: twig, blossom, leaf, berry or hanging (willow) cards."""
    p = plant.p
    tip = path[-1]
    outward = norm(np.array([tip[0], 0, tip[2]]) + rng.normal(0, 0.2, 3) * np.array([1, 0, 1]))
    wind = min(1.0, 0.6 + 0.1 * level)
    for spec in p['cards']:
        chance = spec.get('density', 1.0)
        count = spec.get('count', 1) if lod == 0 else max(1, spec.get('count', 1) // 2)
        scale = 1 if lod == 0 else 1.3
        for _ in range(count):
            if rng.random() > chance:
                continue
            f = rng.uniform(spec.get('from', 0.4), 1.0)
            at = path[0] + (tip - path[0]) * f
            size = spec['size'] * rng.uniform(0.75, 1.25) * scale
            if spec.get('hang'):
                hanging(plant, spec['cell'], at, d, size, spec.get('width', size * 0.5), rng, cards=2, droop=spec['hang'], wind=wind, snow=spec.get('snow', 1.0))
            else:
                sd = norm(d * 0.6 + rng.normal(0, 0.5, 3) + UP * spec.get('up', 0.2))
                if spec.get('crossed'):
                    side = norm(cross(sd, UP))
                    for a in (0.0, np.pi / 2):
                        s2 = side * np.cos(a) + norm(cross(side, sd)) * np.sin(a)
                        card(plant.foliage(), at, s2 * size * 0.45, sd * size, cell_rect(spec['cell'], rng.random() < 0.5),
                             (wind, spec.get('snow', 1.0), 1, FOLIAGE), normal=norm(outward + UP * 0.5), bend=0)
                    plant.centres.append(at + sd * size * 0.5)
                else:
                    spray(plant, spec['cell'], at, sd, size * 0.9, size, rng, roll=rng.normal(0, 0.6), outward=outward, wind=wind, snow=spec.get('snow', 1.0))
    for _ in range(p.get('seed_balls', 0) if lod == 0 else 0):  # chinar: seed balls hang through winter
        if rng.random() < 0.5:
            at = path[-2] + rng.normal(0, 0.1, 3)
            tube(plant.mesh(p['bark']), [at, at - UP * 0.12], [0.004, 0.003], 3, lambda i: (1, 0.5, 1, WOOD), tile=0.2)
            blob(plant.mesh('cone'), at - UP * 0.15, 0.03, (1, 0.6, 1, WOOD), rings=3, sides=5)


# ---------------------------------------------------------------- shrub

def shrub(p, rng, lod):
    plant = Plant(p)
    stems = int(rng.integers(p['stems'][0], p['stems'][1] + 1)) // (1 if lod == 0 else 2) or 1
    for s in range(stems):
        az = 2 * np.pi * s / stems + rng.uniform(-0.5, 0.5)
        tilt = np.radians(rng.uniform(*p['stem_tilt']))
        d = norm(UP * np.cos(tilt) + direction(az, 0) * np.sin(tilt))
        start = direction(az, 0) * rng.uniform(0, p.get('base_spread', 0.1))
        length = p['height'] * rng.uniform(0.7, 1.15) / max(0.3, np.cos(tilt) + 0.3 * p.get('arch', 0))
        pts, dd = [start], d
        k = 5 if lod == 0 else 3
        for i in range(k):
            dd = norm(dd - UP * p.get('arch', 0) * 1.5 / k + rng.normal(0, 0.08, 3))
            pts.append(pts[-1] + dd * length / k)
        pts = np.array(pts)
        tube(plant.mesh(p['bark']), pts, np.linspace(p['stem_radius'], p['stem_radius'] * 0.3, len(pts)), 4 if lod == 0 else 3,
             lambda i: (0.2 + 0.7 * i / k, 1, 0.9, WOOD), tile=0.3)
        outward = norm(direction(az, 0))
        for spec in p['cards']:
            count = spec.get('count', 3) if lod == 0 else max(1, int(spec.get('count', 3) * 0.5))
            for _ in range(count):
                if rng.random() > spec.get('density', 1.0):
                    continue
                f = rng.uniform(spec.get('from', 0.3), 1.0)
                i = min(k - 1, int(f * k))
                at = pts[i] + (pts[i + 1] - pts[i]) * (f * k - i)
                size = spec['size'] * rng.uniform(0.75, 1.2) * (1 if lod == 0 else 1.3)
                sd = norm(dd * 0.4 + outward * 0.6 + rng.normal(0, 0.45, 3) + UP * spec.get('up', 0.1))
                spray(plant, spec['cell'], at, sd, size * 0.9, size, rng, roll=rng.normal(0, 0.7), outward=outward, wind=0.5 + 0.4 * f)
    return plant


# ---------------------------------------------------------------- ground items

def ground(p, rng, lod):
    plant = Plant(p)
    kind = p['ground']
    cell = p.get('cell')
    snow = p.get('card_snow', 1.0)  # litter lies on top of the snow; moss is only partly covered
    if kind == 'fan':  # fern or grass tuft: arched blades/fronds from one crown
        n = int(rng.integers(*p['blades'])) // (1 if lod == 0 else 2)
        for i in range(n):
            az = 2 * np.pi * i / n + rng.uniform(-0.4, 0.4)
            pitch = np.radians(rng.uniform(*p['pitch']))
            length = p['height'] * rng.uniform(0.7, 1.2)
            d = direction(az, pitch)
            side = norm(cross(d, UP)) * p['width'] * rng.uniform(0.8, 1.2) / 2
            if p.get('upright'):  # grass: the card stands up, blades bend over
                side = norm(rotate_y(np.array([1.0, 0, 0]), az)) * p['width'] / 2
            card(plant.foliage(), direction(az, 0) * 0.03, side, d * length, cell_rect(cell, rng.random() < 0.5), (0.8, 1, 0.9, FOLIAGE),
                 normal=norm(UP + direction(az, 0) * 0.5), bend=length * p.get('bend', 0.3))
            plant.foliage().veg[-1][:, 1] *= snow
            plant.centres.append(d * length * 0.5)
    elif kind == 'patch':  # moss mat, fallen leaves or petals: a few overlapping flat decals
        n = int(rng.integers(*p['pieces']))
        for i in range(n):
            c = np.array([rng.normal(0, p['spread']), p.get('lift', 0.015) + 0.002 * i, rng.normal(0, p['spread'])])
            a = rng.uniform(0, 6.3)
            s = p['size'] * rng.uniform(0.7, 1.2)
            au = rotate_y(np.array([1.0, 0, 0]), a) * s / 2
            av = rotate_y(np.array([0, 0, 1.0]), a) * s
            card(plant.foliage(), c - av / 2, au, av, cell_rect(cell, rng.random() < 0.5), (0, snow, 1, FOLIAGE), normal=UP)
    elif kind == 'rock':  # stone with moss draped over its top
        r = p['size']
        blob(plant.mesh(p['bark']), np.array([0, r * 0.35, 0]), r, (0, 1, 1, WOOD), rings=5 if lod == 0 else 3, sides=9 if lod == 0 else 5,
             squash=0.6, rng=rng, rough=0.12, tile=0.8)
        for i in range(int(rng.integers(*p['pieces'])) // (1 if lod == 0 else 2)):
            a = rng.uniform(0, 6.3)
            c = np.array([0, r * 0.35 + r * 0.6 * 0.96, 0]) + rotate_y(np.array([r * rng.uniform(0, 0.5), 0, 0]), a)
            c[1] -= np.linalg.norm(c[[0, 2]]) ** 2 / r * 0.9
            s = r * rng.uniform(0.6, 1.0)
            au = rotate_y(np.array([1.0, 0, 0]), a + 1.2) * s / 2
            av = rotate_y(np.array([0, 0, 1.0]), a + 1.2) * s
            card(plant.foliage(), c - av / 2 + UP * 0.01, au, av, cell_rect(cell, False), (0, snow, 1, FOLIAGE), normal=UP, bend=s * 0.35)
    elif kind == 'cones':  # fallen cones scattered on the ground
        for i in range(int(rng.integers(*p['pieces']))):
            c = np.array([rng.normal(0, p['spread']), 0.03, rng.normal(0, p['spread'])])
            a = rng.uniform(0, 6.3)
            dirv = rotate_y(np.array([1.0, 0, 0]), a)
            ln = p['size'] * rng.uniform(0.7, 1.2)
            curve = UP * 0.01 + rotate_y(np.array([0, 0, 1.0]), a) * ln * 0.08
            tube(plant.mesh('cone'), [c, c + dirv * ln * 0.5 + curve, c + dirv * ln], [ln * 0.16, ln * 0.18, ln * 0.06],
                 6 if lod == 0 else 4, lambda i: (0, 0.8, 0.9, WOOD), tile=0.12, cap=True)
    return plant


ARCHETYPES = {'conifer': conifer, 'broadleaf': broadleaf, 'shrub': shrub, 'ground': ground}


# ---------------------------------------------------------------- snow catch and ambient occlusion

def shade(plant, cell=0.8):
    """Per-vertex snow catch (g) and ambient occlusion (b) from how many cards lie above each vertex.
    Snow settles where the sky is open above; the inner crown is darker. Vectorised per grid cell."""
    centres = np.array(plant.centres) if plant.centres else np.zeros((0, 3))
    keys = {}
    for c in centres:
        keys.setdefault((int(np.floor(c[0] / cell)), int(np.floor(c[2] / cell))), []).append(c)
    keys = {k: np.array(v) for k, v in keys.items()}
    k_snow, k_ao = plant.p.get('snow_shadow', 0.25), plant.p.get('ao_strength', 0.08)
    for mesh in plant.meshes.values():
        if mesh.empty():
            continue
        pos = np.concatenate(mesh.p).astype(np.float64)
        veg = np.concatenate(mesh.veg).copy()
        gx, gz = np.floor(pos[:, 0] / cell).astype(np.int64), np.floor(pos[:, 2] / cell).astype(np.int64)
        key = gx * 100003 + gz
        order = np.argsort(key, kind='stable')
        uniq, starts = np.unique(key[order], return_index=True)
        ends = np.r_[starts[1:], len(order)]
        above = np.zeros(len(pos))
        for u, s, e in zip(uniq, starts, ends):
            idx = order[s:e]
            ix, iz = int(gx[idx[0]]), int(gz[idx[0]])
            near = [keys[(ix + a, iz + b)] for a in (-1, 0, 1) for b in (-1, 0, 1) if (ix + a, iz + b) in keys]
            if not near:
                continue
            cs = np.concatenate(near)
            pp = pos[idx]
            dy = cs[None, :, 1] - pp[:, None, 1]
            dh = np.hypot(cs[None, :, 0] - pp[:, None, 0], cs[None, :, 2] - pp[:, None, 2])
            above[idx] = (((dy > 0.15) & (dy < 8)) * np.clip(1 - dh / (cell * 1.2), 0, 1)).sum(axis=1)
        veg[:, 1] *= np.exp(-k_snow * above)
        veg[:, 2] *= 0.55 + 0.45 * np.exp(-k_ao * above)
        mesh.veg = np.split(veg, np.cumsum([len(p) for p in mesh.p])[:-1])
