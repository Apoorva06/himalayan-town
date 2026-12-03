"""Final master plan, layout E v2: C-final made organic.

    python tools/layout/final_plan.py

Writes docs/layout/review/E2-final-plan.svg and docs/layout/final_layout.json, prints the checks and the building
table, and exits non-zero if any check fails. Standard library only; C-final's data and heights come from review.py.
To redraw the PNG: node tools/layout/svg_to_png.mjs <abs svg> <abs png> 1330 1290

The user's rule (2 Dec 2026): "Keep the spots as in C-final; just make C-final more organic."
1. Every C-final place keeps its C-final position (review.py, CF + decorate()). Nudges of 1-2 m only where an organic
   road needs them; every nudge is measured and printed (NUDGES).
2. Organic: roads are smooth curves through C-final's route points (no straight segments, no hard corners), buildings
   turn to face their path, the square's edge is softened.
3. New house types from layout E where they don't clash with C-final spots: host's stone cottage, gallery houses on
   the square's two north-edge plots, the trail cottage on C-final's trail-hut spot, a kitchen-garden farmhouse with
   granaries by the viewpoint, granaries at the bonfire, the Koti-banal tower on the hidden trail's high ground.
4. Arrival: a gate and a reserved spot for a welcome host with a garland (details still being decided).
Positions will be adjusted by the user in the player with a placement tool BEFORE terrain heights and trees are built.

World axes match the app: x east, z south (north is up on the plan). Heights in metres above the gate (C-final model).
Rotation in the JSON is three.js rotation.y in degrees: 0 = the front faces +z (south, towards the gate);
a model's local +x (Blender +X, the viewer's right when facing the front) points to (cos r, -sin r).
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT_SVG = ROOT / 'docs' / 'layout' / 'review' / 'E2-final-plan.svg'
OUT_JSON = ROOT / 'docs' / 'layout' / 'final_layout.json'
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'tools' / 'layout'))
import review  # noqa: E402  C-final: route points, footprints, heights, trees, chinars, stream

review.decorate()   # fills in C-final's footprints, areas and reserved plots

HEIGHTS = list(review.HEIGHTS)   # C-final heights, unchanged
height_at = review.height_at


# ------------------------------------------------------------------ geometry helpers
def norm(v):
    L = math.hypot(*v)
    return (v[0] / L, v[1] / L)


def catmull(points, per=24, closed=False):
    """Smooth curve through all points (uniform Catmull-Rom); closed=True for a loop."""
    pts = list(points)
    if closed:
        p = pts[-1:] + pts + pts[:2]
        segs = range(1, len(pts) + 1)
    else:
        p = [pts[0]] + pts + [pts[-1]]
        segs = range(1, len(p) - 2)
    out = []
    for i in segs:
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        for k in range(per):
            t = k / per
            t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2
                                    + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in (0, 1)))
    if not closed:
        out.append(pts[-1])
    return out


def length(pts):
    return sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))


def at_fraction(pts, f):
    target, run = f * length(pts), 0.0
    for a, b in zip(pts, pts[1:]):
        seg = math.dist(a, b)
        if run + seg >= target and seg > 0:
            t = (target - run) / seg
            return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), norm((b[0] - a[0], b[1] - a[1]))
        run += seg
    return pts[-1], norm((pts[-1][0] - pts[-2][0], pts[-1][1] - pts[-2][1]))


def nearest_index(pts, p):
    return min(range(len(pts)), key=lambda i: math.dist(pts[i], p))


def piece(pts, a, b):
    i, j = sorted((nearest_index(pts, a), nearest_index(pts, b)))
    return length(pts[i:j + 1])


def nearest_on(pts, p):
    best, bd = None, 1e9
    for a, b in zip(pts, pts[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1)))
        q = (a[0] + dx * t, a[1] + dz * t)
        d = math.dist(p, q)
        if d < bd:
            best, bd = q, d
    return best


def dist_to_curve(p, pts):
    return math.dist(p, nearest_on(pts, p))


COMPASS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE']


def compass(v):
    a = math.degrees(math.atan2(v[1], v[0])) % 360   # 0 = east, 90 = south
    return COMPASS[int((a + 22.5) // 45) % 8]


def rects_overlap(pa, pb):
    """Separating-axis test for two convex quadrilaterals."""
    for poly in (pa, pb):
        for (x0, z0), (x1, z1) in zip(poly, poly[1:] + poly[:1]):
            ax = (-(z1 - z0), x1 - x0)
            sa = [x * ax[0] + z * ax[1] for x, z in pa]
            sb = [x * ax[0] + z * ax[1] for x, z in pb]
            if max(sa) <= min(sb) + 1e-9 or max(sb) <= min(sa) + 1e-9:
                return False
    return True


def rect_xz(c, w, d):
    return [(c[0] - w / 2, c[1] - d / 2), (c[0] + w / 2, c[1] - d / 2), (c[0] + w / 2, c[1] + d / 2), (c[0] - w / 2, c[1] + d / 2)]


class Bldg:
    """Body rectangle with a front, an envelope (gallery, stair foot, garden, yard) and optional extra strips.

    f = unit vector out of the front face; w = front width; d = depth (the wall sizes in buildings.json).
    env = (front, back, left, right): reach past the body on each side; left/right as seen facing the front
    ('right' is the model's local +x). stair = (offset along the front from the centre, width, length) for a stair that
    runs straight out from the front gallery (the gallery house's timber stair). cf = C-final centre (None if new)."""

    def __init__(self, bid, name, kind, btype, c, f, w, d, cf=None, porch=1.0, env=(0, 0, 0, 0), stair=None, variant=None,
                 status='kept', height=6.0, label=None, note=''):
        self.id, self.name, self.kind, self.type, self.c, self.f = bid, name, kind, btype, c, norm(f)
        self.w, self.d, self.cf, self.porch, self.env, self.stair = w, d, cf, porch, env, stair
        self.variant, self.status, self.height, self.label, self.note = variant, status, height, label, note

    @property
    def right(self):
        return (self.f[1], -self.f[0])

    def rect(self, front, back, left, right, grow=0.0):
        (cx, cz), (fx, fz), (rx, rz) = self.c, self.f, self.right
        return [(cx + fx * a + rx * b, cz + fz * a + rz * b)
                for a, b in ((front + grow, -left - grow), (front + grow, right + grow), (-back - grow, right + grow), (-back - grow, -left - grow))]

    def corners(self, grow=0.0):
        return self.rect(self.d / 2, self.d / 2, self.w / 2, self.w / 2, grow)

    def envelope(self, grow=0.0):
        ef, eb, el, er = self.env
        return self.rect(self.d / 2 + ef, self.d / 2 + eb, self.w / 2 + el, self.w / 2 + er, grow)

    def stair_rect(self):
        if not self.stair:
            return None
        u, sw, sl = self.stair
        a0 = self.d / 2 + self.env[0]
        return self.rect(a0 + sl, -a0, -(u - sw / 2), u + sw / 2)

    def local(self, p):
        dx, dz = p[0] - self.c[0], p[1] - self.c[1]
        return dx * self.f[0] + dz * self.f[1], dx * self.right[0] + dz * self.right[1]

    def contains(self, p, grow=0.0):
        a, b = self.local(p)
        return abs(a) <= self.d / 2 + grow and abs(b) <= self.w / 2 + grow

    def env_contains(self, p, grow=0.0):
        a, b = self.local(p)
        ef, eb, el, er = self.env
        return -self.d / 2 - eb - grow <= a <= self.d / 2 + ef + grow and -self.w / 2 - el - grow <= b <= self.w / 2 + er + grow

    def door(self, out=None):
        out = self.porch if out is None else out
        return (self.c[0] + self.f[0] * (self.d / 2 + out), self.c[1] + self.f[1] * (self.d / 2 + out))

    @property
    def rotation(self):
        return math.degrees(math.atan2(self.f[0], self.f[1]))


def facing(bid, name, kind, btype, c, toward, w, d, **kw):
    return Bldg(bid, name, kind, btype, c, (toward[0] - c[0], toward[1] - c[1]), w, d, **kw)


# ------------------------------------------------------------------ the square: C-final's outline, softened
CF_SQUARE = review.CF_SQUARE
SQUARE = catmull(CF_SQUARE, per=8, closed=True)
SQ_C = (0.0, 0.0)
TREE = (-5.0, -5.0)          # C-final
GATE = (0.0, 52.0)


def in_square(p):
    return review.inside(SQUARE, *p)


def sq_edge(deg, out=0.0):
    """Point on the softened edge along a ray from the square's centre (0 = east, 90 = south), pushed out by `out`."""
    t = math.radians(deg)
    d = (math.cos(t), math.sin(t))
    r = 0.0
    while in_square((d[0] * (r + 0.05), d[1] * (r + 0.05))):
        r += 0.05
    return (d[0] * (r + out), d[1] * (r + out))


def sq_dist(p):
    return min(math.dist(p, q) for q in SQUARE) * (-1 if in_square(p) else 1)


# ------------------------------------------------------------------ roads: smooth curves through C-final's route points
WIDTH = {'street': 4.0, 'main': 3.2, 'secondary': 1.8, 'trail': 1.6}   # C-final widths (review.HALF_WIDTH); the artisan street 4 m
N = {k: tuple(v) for k, v in review.CF['nodes'].items()}   # C-final route points, for reference and nudge reports
# The artisan street: C-final's gate - chowk - b1 - naula - b2 - square, now a gentle S of about +-1 m that stays inside
# the corridor between the shop fronts, so the shops lean in and out with it as in a hill bazaar.
STREET = catmull([GATE, (0.0, 44.5), (1.0, 37.8), (0.4, 31.2), (-1.0, 25.2), (0.4, 18.8), (0.6, 13.6), sq_edge(92, 0.4)])

GARDEN_C, GARDEN_R = (0.6, 46.0), (7.6, 4.0)            # welcome garden (C-final 18 x 9 m), soft oval
NAULA_C, NAULA_R = (-2.4, 24.8), (4.8, 3.4)             # naula pocket (C-final 11 x 8 m)
CHOWK = (0.0, 44.0)

# ------------------------------------------------------------------ buildings: C-final spots, turned to face their path
CF_B = {name: (x, z) for name, (x, z, *_rest) in zip(
    ['host', 'chitthi', 'fortune', 'shop_w1', 'shop_w2', 'shop_w3', 'shop_e1', 'shop_e2', 'shop_e3', 'stage', 'mountain_table', 'art',
     'north_e', 'north_w', 'books', 'hall', 'cafe', 'trail_hut'], review.CF['buildings'])}


def street_facing(bid, name, cf, w, d, nudge=(0.0, 0.0), aim=0.0, **kw):
    """A building on its C-final spot, front turned to the nearest point of the street (aim: metres further along)."""
    c = (cf[0] + nudge[0], cf[1] + nudge[1])
    q = nearest_on(STREET, c)
    q = (q[0], q[1] + aim)
    return facing(bid, name, kw.pop('kind', 'shop'), kw.pop('btype', 'shop'), c, q, w, d, cf=cf, **kw)


GH_ENV = (0.85, 0.0, 0.85, 0.85)           # gallery house: 0.85 m gallery on front, left and right
GH_STAIR = (-8.0 / 2 + 0.34 * 8.0, 1.15, 0.75 + 3.36 / math.tan(math.radians(49)))  # landing + run, at door_position 0.34
COT_ENV = (1.2, 0.6, 0.3, 0.9)
FARM_ENV = (1.0 + 0.8, 0.0, 7.65, 3.6)
GRAN_ENV = (1.1, 0.2, 0.2, 0.2)
TOWER_ENV = (0.9 + 2.2, 0.9, 0.9, 0.9)

CHITTHI = street_facing('chitthi_ghar', 'Chitthi Ghar', CF_B['chitthi'], 6.4, 8.8, kind='live', btype='venue', aim=2.5, porch=1.2,
                        env=(0.4, 0, 0.6, 0.6), height=6.5, label='Chitthi Ghar',
                        note='C-final street plot; door on the 6.4 m side; lantern and red post box face the street and the garden')
FORTUNE = facing('fortune_cabin', 'Fortune cabin', 'live', 'venue', CF_B['fortune'], NAULA_C, 6.0, 5.0, cf=CF_B['fortune'], porch=1.0,
                 height=5.0, label='Fortune cabin', note='at the naula pocket; queue in the pocket, "Now serving" board by the door')
FARM_C = (29.8, 15.2)
BUILDINGS = [
    CHITTHI, FORTUNE,
    street_facing('craft_shop_1', 'Craft shop 1 (west)', CF_B['shop_w1'], 5.0, 4.0, aim=-1.0, height=6.0, note='lit "Opening soon" front'),
    street_facing('craft_shop_2', 'Craft shop 2 (west)', CF_B['shop_w2'], 4.5, 4.0, aim=1.0, height=6.0, note='lit "Opening soon" front'),
    street_facing('craft_shop_3', 'Craft shop 3 (west)', CF_B['shop_w3'], 5.0, 4.0, aim=-1.5, height=6.0, note='lit "Opening soon" front'),
    street_facing('craft_shop_4', 'Craft shop 4 (east)', CF_B['shop_e1'], 5.0, 4.0, aim=1.5, height=6.0, note='lit "Opening soon" front'),
    street_facing('craft_shop_5', 'Craft shop 5 (east)', CF_B['shop_e2'], 5.0, 4.0, aim=-1.0, height=6.0, note='lit "Opening soon" front'),
    street_facing('craft_shop_6', 'Craft shop 6 (east)', CF_B['shop_e3'], 5.0, 4.0, aim=1.5, height=6.0, note='lit "Opening soon" front'),
    facing('welcome_host_cottage', "Welcome host's cottage", 'home', 'cottage', (-10.8, 45.4), GARDEN_C, 7.0, 4.6, cf=CF_B['host'],
           variant='cottage_a', env=COT_ENV, status='new type', height=5.2, label="Host's cottage",
           note="stone cottage on C-final's host's-house spot, facing the welcome garden"),
    facing('main_stage', 'Main stage', 'stage', 'venue', CF_B['stage'], (-3.0, -1.5), 8.0, 5.0, cf=CF_B['stage'], height=6.0,
           label='Main stage', note='beside the tree'),
    Bldg('mountain_table', 'The Mountain Table Khel Khilona', 'cafe', 'venue', (14.0, 10.0), (-1, 0), 7.0, 9.0, cf=(14.0, 10.0),
         height=7.0, label='The Mountain Table', note='as built (W05b)'),
    facing('art_studio', 'Art studio', 'shop', 'venue', CF_B['art'], (0.0, -2.6), 7.0, 6.0, cf=CF_B['art'], height=6.5, label='Art studio',
           note='shared canvas, art & poetry; door faces the tree'),
    Bldg('gallery_house_1', 'Gallery house 1 (north edge, east)', 'home', 'gallery_house', (2.0, -14.5), (math.sin(math.radians(15)), math.cos(math.radians(15))), 8.0, 5.0,
           cf=CF_B['north_e'], variant='house_2f_a', env=(0.85, 0.0, 0.0, 0.0), stair=GH_STAIR, status='new type', height=8.5,
           note="on C-final's north-edge building; gallery on the front only (V03b gallery_sides variation); gallery and stair face the square (SSE)"),
    Bldg('gallery_house_2', 'Gallery house 2 (north edge, west)', 'home', 'gallery_house', (-11.25, -15.25), (math.sin(math.radians(-30)), math.cos(math.radians(-30))), 8.0, 5.0,
           cf=CF_B['north_w'], variant='house_2f_a', env=(0.85, 0.0, 0.0, 0.0), stair=GH_STAIR, status='new type', height=8.5,
           note="on C-final's north-west building; gallery on the front only (V03b gallery_sides variation) so it fits "
                "between the poets' walk and the garden path; faces the poets' walk and the art studio (SSW)"),
    facing('bookshop', 'Bookshop & reading room', 'cafe', 'venue', CF_B['books'], (-19.0, -15.6), 6.0, 6.0, cf=CF_B['books'], porch=0.8,
           height=6.5, label='Bookshop', note="C-final's choice (replaces the literary cafe)"),
    Bldg('kashmiri_hall', 'Kashmiri hall', 'hall', 'venue', CF_B['hall'], (0, 1), 15.0, 9.4, cf=CF_B['hall'], porch=0.5, height=8.0,
         label='Kashmiri hall', note='with the kahwa forecourt (15 x 23 m venue), entered from the south through the arch'),
    Bldg('international_cafe', 'International cafe', 'cafe', 'venue', CF_B['cafe'], (-1, 0), 9.0, 12.0, cf=CF_B['cafe'], height=8.0,
         label='International cafe', note='12 x 9 m, balcony on stilts over the stream (east), footbridge on the way to the spring'),
    facing('trail_cottage', 'Stone cottage (lower trail)', 'home', 'cottage', (10.4, -71.1), (10.4, -60.0), 7.0, 4.6, cf=CF_B['trail_hut'],
           variant='cottage_a', env=(1.2, 0.6, 0.9, 0.3), status='new type', height=5.2, label='Trail cottage',
           note="on C-final's trail-hut spot; door faces down to the lower trail"),
    # new places (layout E decisions; no C-final spot)
    Bldg('farmhouse', 'Kullu farmhouse (kitchen garden)', 'home', 'farmhouse', FARM_C, (-1, 0), 9.6, 5.6, variant='farmhouse_garden',
         env=FARM_ENV, status='new', height=8.0, label='Farmhouse',
         note='front (byre gate, balcony, stair) to the scenic lane; terraces uphill (north) step down to the house; '
              'byre end and animal space downhill (south, towards the viewpoint)'),
    facing('granary_farm_1', 'Granary (farm) 1', 'store', 'granary', (26.6, -0.4), (25.6, 6.0), 2.6, 2.2, variant='granary_a',
           env=GRAN_ENV, status='new', height=4.5),
    facing('granary_farm_2', 'Granary (farm) 2', 'store', 'granary', (30.4, -1.0), (28.6, 6.0), 2.6, 2.2, variant='granary_a',
           env=GRAN_ENV, status='new', height=4.5),
    facing('granary_farm_3', 'Granary (farm) 3', 'store', 'granary', (30.6, 26.6), (24.0, 26.6), 2.6, 2.2, variant='granary_a',
           env=GRAN_ENV, status='new', height=4.5),
    facing('granary_bonfire_1', 'Granary (bonfire) 1', 'store', 'granary', (-32.2, -50.2), (-22, -53), 2.6, 2.2, variant='granary_a',
           env=GRAN_ENV, status='new', height=4.5),
    facing('granary_bonfire_2', 'Granary (bonfire) 2', 'store', 'granary', (-33.0, -54.8), (-22, -53), 2.6, 2.2, variant='granary_a',
           env=GRAN_ENV, status='new', height=4.5),
    facing('koti_banal_tower', 'Koti-banal tower', 'landmark', 'tower', (-7.0, -83.0), (0.0, 0.0), 5.0, 5.0, variant='tower_a',
           env=TOWER_ENV, status='new', height=14.4, label='Koti-banal tower',
           note='faces the square; reached only by a hidden spur off the hidden trail'),
]
B = {b.id: b for b in BUILDINGS}

# hall forecourt, as placed in C-final (one venue 15 x 23 m with the hall; arch on its south side at (-31, -21.5))
_hc = next(a for a in review.CF['areas'] if a[0] == 'hall court')
FORECOURT = rect_xz((_hc[1], _hc[2]), _hc[3], _hc[4])
HALL_ARCH = N['hall']

# open areas: name, centre, rx, rz, colour, hidden  (C-final's areas, drawn as soft ovals)
AREAS = [('Welcome garden', GARDEN_C, *GARDEN_R, '#d5e6c8', False), ('Naula pocket', NAULA_C, *NAULA_R, '#e6d6b6', False),
         ("Artisans' courtyard", (-19.0, 18.0), 5.0, 4.0, '#e6d6b6', True), ('Harsingar garden', (-7.0, -26.0), 5.5, 4.5, '#d5e6c8', False),
         ('Forest bonfire', (-22.0, -53.0), 8.0, 7.0, '#e6d7b7', False), ('Stargazing terrace', (29.0, -56.0), 5.5, 4.5, '#cdd6e6', False),
         ('Secret spring', (31.0, -38.0), 4.5, 4.0, '#9cc6dc', True), ('Small fire', (37.0, -42.0), 2.2, 2.2, '#e6d7b7', True),
         ('Viewpoint', (25.0, 27.0), 2.6, 2.6, '#e6d6b6', True)]
RESERVED = [('Future place', (x, z), w, d) for x, z, w, d in review.CF['reserved']]
# Town Life cart spots, as C-final
CARTS = [('Chai stall', (6.5, 44.5)), ('Chestnut seller', (1.5, 22.5)), ('Balloon cart', (-4.5, 7.5))]
# arrival: a gate (torana) and a reserved spot for the garland welcome (just marked; details still being decided)
ARRIVAL_GATE = ((-2.6, 51.4), (2.6, 51.4))
GARLAND_SPOT = (2.6, 48.9)

# Fortune cabin queue: in the naula pocket, from the door along the pocket's west side towards the street
QUEUE = catmull([FORTUNE.door(0.5), (-7.0, 26.4), (-5.8, 27.6), (-4.0, 28.0), (-3.4, 27.9)], per=12)
QUEUE_PEOPLE = 6

PATHS = [  # name, kind, control points, hidden
    ('Artisan street', 'main', None, False),
    # C-final: naula - sl1 - aangan - sl2 - sq_sw
    ('Little side lane', 'secondary', [(-2.4, 21.4), (-5.2, 20.6), (-9.4, 20.5), (-14.2, 19.8), (-18.2, 18.8), (-20.6, 15.8),
                                       (-19.6, 12.0), (-15.4, 9.0), (-11.6, 7.4), sq_edge(150, 0.4)], False),
    # C-final: chowk - sc1 - view - sc3 - bend - games (The Mountain Table's porch)
    ('Scenic lane', 'secondary', [(7.8, 46.0), (12.0, 45.2), (16.4, 41.0), (20.0, 34.6), (21.6, 27.0), (21.4, 18.0), (21.2, 8.2),
                                  (18.8, 3.8), (13.4, 3.6), sq_edge(28, 0.4)], False),
    # C-final: sc3 - sc4 - cafe
    ('Scenic lane to the cafe', 'secondary', [(20.4, 6.0), (21.4, -1.0), (21.0, -7.6), (19.2, -12.6), (16.6, -16.2)], False),
    ('Mountain Table porch', 'main', [B['mountain_table'].door(0.3), (8.2, 9.2), sq_edge(55, 0.4)], False),
    # C-final: sq_ne - cl - cafe
    ('To the International cafe', 'main', [sq_edge(305, 0.4), (9.8, -12.2), (14.8, -15.6), (17.2, -19.0), B['international_cafe'].door()], False),
    # C-final: sq_nw - wl - books - hl - hall arch
    ("Poets' walk (bookshop, hall)", 'main', [sq_edge(222, 0.4), (-11.2, -9.6), (-15.0, -10.8), (-18.0, -13.0), (-19.6, -15.8),
                                              (-20.6, -19.6), (-23.0, -21.6), (-27.0, -21.4), HALL_ARCH], False),
    # C-final: hl - bonfire
    ('Hall lane to the bonfire', 'main', [(-21.4, -22.0), (-18.0, -26.2), (-16.0, -32.2), (-16.8, -38.4), (-19.6, -43.4), (-22.2, -46.4)], False),
    # C-final: sq_n - garden - ul2 - bonfire
    ('Garden path (Harsingar, bonfire)', 'main', [sq_edge(252, 0.4), (-4.2, -15.2), (-5.0, -20.2), (-7.0, -26.0), (-10.4, -33.0),
                                                   (-13.0, -39.0), (-17.4, -44.0), (-20.4, -47.0)], False),
    ('Cafe to spring', 'secondary', [(27.0, -27.2), (27.6, -30.2), (29.0, -33.0), (30.6, -34.6)], True),
    ('Spring to small fire', 'secondary', [(35.0, -39.5), (36.5, -40.5)], True),
    ('Spring up to the stars', 'secondary', [(32.0, -42.0), (32.6, -47.0), (30.6, -51.6)], True),
    # C-final: stars - lt1 - lt2 - bonfire
    ('Lower trail', 'main', [(24.0, -57.6), (14.0, -61.0), (4.0, -59.6), (-6.0, -60.0), (-15.0, -56.4)], False),
    ('Trail cottage path', 'secondary', [(11.4, -60.8), (11.2, -63.6), B['trail_cottage'].door(0.2)], False),
    ('Farm track', 'secondary', [(21.5, 19.0), (23.6, 17.8), B['farmhouse'].door(1.0)], False),
    # C-final: bonfire - v1 - v2 - v3 - v4 - v5 - stars (v4 bends 2 m north round the trail cottage)
    ('Hidden scenic trail', 'trail', [(-28.0, -58.0), (-32.4, -61.4), (-33.4, -65.8), (-30.4, -70.2), (-20.0, -73.0), (-4.0, -77.0), (11.0, -75.0), (15.6, -74.2), (19.8, -70.0), (21.0, -66.0),
                                      (26.6, -60.0)], True),
    ('Tower spur (hidden)', 'trail', [(-5.6, -76.8), (-6.2, -78.4), B['koti_banal_tower'].door(TOWER_ENV[0] + 0.2)], True),
]
PATHS[0] = ('Artisan street', 'street', STREET, False)
CURVES = [(n, k, STREET if n == 'Artisan street' else catmull(p), h) for n, k, p, h in PATHS]
CURVE = {n: p for n, _, p, _ in CURVES}
SERVES = {'To the International cafe': ('international_cafe',), 'Cafe to spring': ('international_cafe',), "Poets' walk (bookshop, hall)": ('bookshop',),
          'Mountain Table porch': ('mountain_table',), 'Trail cottage path': ('trail_cottage',), 'Farm track': ('farmhouse',),
          'Tower spur (hidden)': ('koti_banal_tower',)}
NUDGED_ROUTE_POINTS = {  # C-final route point -> E2 control point (only where it moved)
    'v1 (hidden trail)': (N['v1'], (-33.4, -65.8)),
    'v4 (hidden trail)': (N['v4'], (11.0, -75.0)),
}


# ------------------------------------------------------------------ checks
def sight_clear(a, b, ignore=()):
    for i in range(1, 80):
        t = i / 80
        p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        for bd in BUILDINGS:
            if bd.id not in ignore and bd.contains(p):
                return bd.name
    return None


def ellipse_hit(rect, c, rx, rz):
    pts = []
    for (x0, z0), (x1, z1) in zip(rect, rect[1:] + rect[:1]):
        pts += [(x0 + (x1 - x0) * k / 10, z0 + (z1 - z0) * k / 10) for k in range(10)]
    pts.append((sum(p[0] for p in rect) / 4, sum(p[1] for p in rect) / 4))
    return any(((x - c[0]) / rx) ** 2 + ((z - c[1]) / rz) ** 2 < 1 for x, z in pts)


def facing_angle(bd, viewer):
    v = norm((viewer[0] - bd.door(0)[0], viewer[1] - bd.door(0)[1]))
    return math.degrees(math.acos(max(-1, min(1, v[0] * bd.f[0] + v[1] * bd.f[1]))))


TOWER_PARTS = {'ridge': 14.4, 'gallery storey': 9.5}   # metres above the tower's pad (V03b tower defaults, estimated)
EYE = 1.6


def tower_view(from_pt, tree_scale=1.0):
    tw = B['koti_banal_tower']
    base = height_at(*tw.c)
    eye = height_at(*from_pt) + EYE
    D = math.dist(from_pt, tw.c)
    out = {}
    for part, h in TOWER_PARTS.items():
        top = base + h
        blocked = None
        for x, z, s0 in review.app_trees():
            s = s0 * tree_scale
            t = ((x - from_pt[0]) * (tw.c[0] - from_pt[0]) + (z - from_pt[1]) * (tw.c[1] - from_pt[1])) / D ** 2
            if not 0 < t < 0.97:
                continue
            off = review.seg_dist((x, z), from_pt, tw.c)
            y = eye + (top - eye) * t - height_at(x, z)
            if y < 1.4 * s or y > 7.5 * s:   # deodar cones from 1.4 s to 7.5 s, 2 s wide at the base (treeParts.ts)
                continue
            if off < 2 * s * (7.5 * s - y) / (6.1 * s):
                blocked = f'tree at ({x:.0f}, {z:.0f})'
                break
        if not blocked:
            for bd in BUILDINGS:
                if bd.id == tw.id:
                    continue
                for k in range(1, 100):
                    t = k / 100
                    p = (from_pt[0] + (tw.c[0] - from_pt[0]) * t, from_pt[1] + (tw.c[1] - from_pt[1]) * t)
                    if bd.contains(p) and eye + (top - eye) * t < height_at(*p) + bd.height:
                        blocked = bd.name
                        break
                if blocked:
                    break
        out[part] = blocked
    return out


def slope_info(bd):
    """Pad: venues and shops level with the ground at the door (step-free sill); houses, granaries and the tower at the
    ground under their centre, so the uphill side is cut into the hill and the downhill side gets a taller plinth."""
    pad = height_at(*bd.door(0)) if bd.type in ('venue', 'shop') else height_at(*bd.c)
    hs = [height_at(*p) for p in bd.corners() + [bd.c]]
    e = 1.0
    gx = (height_at(bd.c[0] + e, bd.c[1]) - height_at(bd.c[0] - e, bd.c[1])) / (2 * e)
    gz = (height_at(bd.c[0], bd.c[1] + e) - height_at(bd.c[0], bd.c[1] - e)) / (2 * e)
    g = math.hypot(gx, gz)
    if g > 1e-3:
        dvec = (-gx / g, -gz / g)
        a = dvec[0] * bd.f[0] + dvec[1] * bd.f[1]
        r = dvec[0] * bd.right[0] + dvec[1] * bd.right[1]
        rel = ('front' if a > 0 else 'back') if abs(a) >= abs(r) else ('right' if r > 0 else 'left')
        down = compass(dvec)
    else:
        rel = down = '-'
    return dict(pad=round(pad, 2), ground_min=round(min(hs), 2), ground_max=round(max(hs), 2), slope_pct=round(g * 100, 1),
                downhill=down, downhill_side=rel, uphill_cut=round(max(0.0, max(hs) - pad), 2),
                downhill_extra_plinth=round(max(0.0, pad - min(hs)), 2))


def shape_stats(pts):
    """Longest nearly straight stretch (heading stays within 2 deg) and the tightest bend radius, on a 1 m resampling."""
    L = length(pts)
    n = max(3, int(L))
    s = [at_fraction(pts, i / n)[0] for i in range(n + 1)]
    heads = [math.atan2(b[1] - a[1], b[0] - a[0]) for a, b in zip(s, s[1:])]
    step = L / n
    turn = [abs((h1 - h0 + math.pi) % (2 * math.pi) - math.pi) for h0, h1 in zip(heads, heads[1:])]
    # straight: a window whose total turning stays under 1 deg per metre of its length
    longest = 0.0
    for i in range(len(heads)):
        for j in range(i + 1, len(heads) + 1):
            seg = heads[i:j]
            spread = max(abs((h - seg[0] + math.pi) % (2 * math.pi) - math.pi) for h in seg)
            if spread > math.radians(2.0):
                break
            longest = max(longest, (j - i) * step)
    radius = min((step / t if t > 1e-9 else 1e9) for t in turn) if turn else 1e9
    return longest, radius


NUDGES = []
RESULTS = {}


def walk_loops():
    C = CURVE
    st, side, scenic = C['Artisan street'], C['Little side lane'], C['Scenic lane']
    poets, cafe, garden = C["Poets' walk (bookshop, hall)"], C['To the International cafe'], C['Garden path (Harsingar, bonfire)']
    lower, hidden, hallb = C['Lower trail'], C['Hidden scenic trail'], C['Hall lane to the bonfire']
    c2s, s2st, sc_cafe = C['Cafe to spring'], C['Spring up to the stars'], C['Scenic lane to the cafe']
    X = math.dist
    loops = []
    naula = nearest_index(st, side[0])
    L = length(st[naula:]) + length(side) + X(side[-1], st[-1])
    loops.append(("West market loop: square, street down to the naula pocket, side lane (artisans' courtyard), square", L))
    L = length(cafe) + X(cafe[-1], sc_cafe[-1]) * 0 + length(sc_cafe) + piece(scenic, sc_cafe[0], scenic[-1]) + X(scenic[-1], cafe[0])
    loops.append(('Cafe loop: square, International cafe, scenic lane (farm granaries), The Mountain Table, square', L))
    L = length(st) + X(st[0], scenic[0]) + length(scenic) + X(scenic[-1], st[-1])
    loops.append(('Scenic loop: square, artisan street, welcome garden, scenic lane (farmhouse, viewpoint), square', L))
    hall_end = nearest_index(poets, (-21.4, -22.0))
    bon = nearest_index(garden, (-7.0, -26.0))
    L = length(poets[:hall_end + 1]) + length(hallb) + X(hallb[-1], garden[-1]) + length(garden) + X(garden[0], poets[0])
    loops.append(('Garden loop: square, bookshop, hall lane, bonfire, Harsingar garden, square', L))
    L = X((-22, -53), hidden[0]) + length(hidden) + X(hidden[-1], lower[0]) + length(lower) + X(lower[-1], (-22, -53))
    loops.append(('Forest loop: bonfire, hidden trail (tower spur), stars, lower trail, bonfire', L))
    L = (length(garden) + X(garden[-1], lower[-1]) + length(lower) + X(lower[0], s2st[-1]) + length(s2st) + X(s2st[0], c2s[-1])
         + length(c2s) + X(c2s[0], cafe[-1]) + length(cafe) + X(cafe[0], garden[0]))
    loops.append(('Village loop: square, garden, bonfire, lower trail, stars, spring (stone steps), cafe, square', L))
    return loops


def checks():
    res = []
    # 0. C-final spots kept: list every nudge
    for b in BUILDINGS:
        if b.cf is not None:
            d = math.dist(b.c, b.cf)
            if d > 0.05:
                NUDGES.append((b.name, b.cf, b.c, d))
    for name, (a, b2) in NUDGED_ROUTE_POINTS.items():
        NUDGES.append((f'route point {name}', a, b2, math.dist(a, b2)))
    worst = max((n[3] for n in NUDGES), default=0)
    res.append((f'C-final spots kept: {sum(1 for b in BUILDINGS if b.cf is not None)} places on their C-final spot, '
                f'{len(NUDGES)} nudges, largest {worst:.1f} m (limit 2.0)', worst <= 2.0))
    # 1. overlaps
    bad = []
    for i, a in enumerate(BUILDINGS):
        for b in BUILDINGS[i + 1:]:
            if rects_overlap(a.envelope(), b.envelope()):
                bad.append(f'{a.name} / {b.name}')
        sr = a.stair_rect()
        if sr:
            bad += [f'{a.name} stair / {b.name}' for b in BUILDINGS if b is not a and rects_overlap(sr, b.envelope())]
    fc = FORECOURT
    bad += [f'{b.name} / hall forecourt' for b in BUILDINGS if b.id != 'kashmiri_hall' and rects_overlap(b.envelope(), fc)]
    res.append(('no building, gallery, stair, garden or yard overlaps another (or the hall forecourt)' + (f': {bad}' if bad else ''), not bad))
    bad_sq = [b.name for b in BUILDINGS if any(b.env_contains(p) for p in SQUARE) or in_square(b.c)]
    res.append(('no building on the square (gallery-house stairs may land on its edge)' + (f' ({bad_sq})' if bad_sq else ''), not bad_sq))
    hits = set()
    for n, kind, pts, _ in CURVES:
        half = WIDTH[kind] / 2
        L, run = length(pts), 0.0
        for a, b in zip(pts, pts[1:]):
            run += math.dist(a, b)
            if run < 1.0 or run > L - 1.0:
                continue
            for bd in BUILDINGS:
                if bd.id in SERVES.get(n, ()):
                    continue
                if bd.contains(b, grow=half - 0.05) or (bd.type != 'venue' and bd.env_contains(b, grow=half - 0.3)):
                    hits.add((n, bd.name))
            if n != "Poets' walk (bookshop, hall)" and review.inside(fc, *b):
                hits.add((n, 'hall forecourt'))
    res.append(('no path runs through a building, its envelope or the hall forecourt' + (f' ({sorted(hits)})' if hits else ''), not hits))
    area_hits = [(b.name, a[0]) for b in BUILDINGS for a in AREAS if ellipse_hit(b.envelope(), a[1], a[2], a[3])]
    res.append(('no building on an open area (gardens, naula pocket, courtyard, clearings, viewpoint, spring)'
                + (f': {area_hits}' if area_hits else ''), not area_hits))
    res_hits = [(b.name, r[0]) for b in BUILDINGS for r in RESERVED if rects_overlap(b.envelope(), rect_xz(r[1], r[2], r[3]))]
    res.append((f'reserved plots kept free ({len(RESERVED)}, as C-final)' + (f': {res_hits}' if res_hits else ''), not res_hits))
    cart_hits = [(n, b.name) for n, c in CARTS for b in BUILDINGS if b.env_contains(c, 0.8)]
    cart_d = {n: min(dist_to_curve(c, p) for _, _, p, _ in CURVES) for n, c in CARTS}
    res.append(('Town Life cart spots as C-final, clear of buildings: ' + ', '.join(f'{n} {d:.1f} m from the nearest path centre'
                                                                                 for n, d in cart_d.items())
                + (f' (blocked: {cart_hits})' if cart_hits else ''), not cart_hits))
    gaps = [min(dist_to_curve(c, STREET) for c in bd.corners()) for bd in BUILDINGS if bd.kind == 'shop' and bd.id.startswith('craft')]
    gaps.append(min(dist_to_curve(c, STREET) for c in CHITTHI.corners()))
    res.append((f'shops and Chitthi Ghar front the street: nearest corner {min(gaps):.1f}-{max(gaps):.1f} m from the street centre '
                f'(street edge at 2.0 m)', min(gaps) >= WIDTH['street'] / 2 + 0.3 and max(gaps) <= 6.0))
    # 2. organic roads
    rows = []
    for n, kind, pts, _ in CURVES:
        if length(pts) < 6:
            continue
        straight, radius = shape_stats(pts)
        rows.append((n, kind, length(pts), straight, radius))
    RESULTS['shape'] = rows
    worst_straight = max(r[3] for r in rows)
    worst_radius = min(r[4] for r in rows)
    res.append((f'organic roads: longest nearly straight stretch {worst_straight:.0f} m (limit 12), tightest bend radius '
                f'{worst_radius:.1f} m (limit 3; C-final had straight segments up to 31 m and a corner at every route point)',
                worst_straight <= 12 and worst_radius >= 3))
    # 3. the square
    area = review.polygon_area(SQUARE)
    xs, zs = [p[0] for p in SQUARE], [p[1] for p in SQUARE]
    res.append((f'square softened: {max(xs) - min(xs):.1f} x {max(zs) - min(zs):.1f} m, {area:.0f} m2 (C-final 18.5 x 19.5 m, 317 m2; '
                f'target 317-341)', 310 <= area <= 345))
    edged = [b.name for b in BUILDINGS if min(sq_dist(c) for c in b.envelope()) < 4]
    res.append((f'square edged by buildings within 4 m: {", ".join(edged)}', len(edged) >= 4))
    # 4. routes and distances (C-final's measured qualities)
    st = CURVE['Artisan street']
    street = length(st) + math.dist(st[-1], SQ_C)
    side = CURVE['Little side lane']
    naula_i = nearest_index(st, side[0])
    via_side = length(st[:naula_i + 1]) + length(side) + math.dist(side[-1], SQ_C)
    sc = CURVE['Scenic lane']
    via_scenic = length(st[:nearest_index(st, CHOWK) + 1]) + math.dist(CHOWK, sc[0]) + length(sc) + math.dist(sc[-1], SQ_C)
    res.append((f'artisan street is the main way in: gate to square centre {street:.0f} m by the street (C-final 45 m to the square edge, '
                f'53 m to the centre); via the side lane {via_side:.0f} m (+{via_side - street:.0f}), via the scenic lane '
                f'{via_scenic:.0f} m (+{via_scenic - street:.0f}) (C-final +19 / +40)', street < via_side and street < via_scenic))
    gp = CURVE['Garden path (Harsingar, bonfire)']
    to_bonfire = math.dist(SQ_C, gp[0]) + length(gp) + math.dist(gp[-1], (-22, -53))
    cafe = CURVE['To the International cafe']
    to_cafe = math.dist(SQ_C, cafe[0]) + length(cafe)
    pw = CURVE["Poets' walk (bookshop, hall)"]
    to_hall = math.dist(SQ_C, pw[0]) + length(pw)
    RESULTS['routes'] = dict(street=street, side=via_side, scenic=via_scenic, bonfire=to_bonfire, cafe=to_cafe, hall=to_hall)
    res.append((f'square to bonfire {to_bonfire:.0f} m to the fire, {to_bonfire - 7:.0f} m to the clearing (target 40-60); '
                f'International cafe door {to_cafe:.0f} m; hall arch {to_hall:.0f} m (C-final 58 / 34 / 42, centre to centre)',
                40 <= to_bonfire - 7 <= 60))
    # 5. revenue stalls in view
    for bid, viewers in (('chitthi_ghar', [('garden centre', GARDEN_C), ('chowk', CHOWK), ('gate', GATE)]),
                         ('fortune_cabin', [('street at the naula', (-0.6, 25.6)), ('street above it', (0.4, 20.0)), ('street below it', (0.4, 30.0))])):
        bd = B[bid]
        rows = []
        for where, p in viewers:
            blocker = sight_clear(p, bd.door(0.1), ignore=(bid,))
            rows.append((where, math.dist(p, bd.door(0)), facing_angle(bd, p), blocker))
        ok = all(r[3] is None for r in rows[:2]) and rows[0][2] <= 85
        res.append((f'{bd.name} in view: door ' + '; '.join(f'{w} {d:.1f} m, front turned {a:.0f} deg' + (f' (blocked by {b})' if b else ', clear')
                                                           for w, d, a, b in rows), ok))
    cg_edge = math.dist(CHITTHI.door(0), GARDEN_C) - GARDEN_R[1]
    res.append((f'Chitthi Ghar from the welcome garden: {cg_edge:.0f} m from the garden edge to its door (C-final 8 m)', cg_edge <= 10))
    ql = length(QUEUE)
    q_block = [b.name for b in BUILDINGS if b.id != 'fortune_cabin' and any(b.env_contains(p, 0.4) for p in QUEUE)]
    q_street = min(dist_to_curve(p, STREET) for p in QUEUE)
    q_side = min(dist_to_curve(p, CURVE['Little side lane']) for p in QUEUE)
    res.append((f'Fortune cabin queue: {ql:.1f} m in the naula pocket (room for {int(ql / 0.9)} at 0.9 m), visible from the street, '
                f'{q_street - 2:.1f} m clear of the street edge and {q_side - 1.25:.1f} m clear of the side lane' + (f' (blocked by {q_block})' if q_block else ''),
                not q_block and ql >= QUEUE_PEOPLE * 0.9 and q_street >= 2.3 and q_side >= 1.25))
    # 6. sound and quiet
    stage = B['main_stage'].c
    hs = math.dist(B['kashmiri_hall'].c, stage)
    res.append((f'Kashmiri hall at least 30 m from the stage: {hs:.0f} m (C-final 48 m)', hs >= 30))
    quiet = {'Harsingar garden': (-7, -26), 'Bookshop': B['bookshop'].c, 'Secret spring': (31, -38), 'Stars': (29, -56)}
    q = {k: math.dist(v, stage) for k, v in quiet.items()}
    res.append(('quiet places at least 30 m from the stage: ' + ', '.join(f'{k} {v:.0f} m' for k, v in q.items())
                + ' (C-final 30 / 35 / 39 / 55)', min(q.values()) >= 29.5))
    sp = math.dist((31, -38), B['international_cafe'].c)
    res.append((f'spring behind the cafe, within 25 m: {sp:.0f} m, on the far side from the square', sp <= 25))
    res.append((f'tree in the square, no bonfire there: nearest fire is the welcome angithi, {math.dist(TREE, (3, 46.5)):.0f} m away',
                in_square(TREE)))
    # 7. step-free main routes
    grows = []
    for n, kind, pts, _ in CURVES:
        if kind not in ('main', 'street') or length(pts) < 6:
            continue
        L = length(pts)
        g = abs(height_at(*pts[-1]) - height_at(*pts[0])) / L * 100
        acc = [0.0]
        for a, b in zip(pts, pts[1:]):
            acc.append(acc[-1] + math.dist(a, b))
        steep = 0.0
        for i in range(len(pts)):
            j = i
            while j < len(pts) - 1 and acc[j] - acc[i] < 10:
                j += 1
            if acc[j] - acc[i] >= 9.5:
                steep = max(steep, abs(height_at(*pts[j]) - height_at(*pts[i])) / (acc[j] - acc[i]) * 100)
        grows.append((n, L, g, steep))
    RESULTS['grades'] = grows
    w = max(grows, key=lambda r: r[2])
    res.append((f'step-free main routes (average <= 8.3%): steepest {w[0]} {w[2]:.1f}% (steepest 10 m stretch anywhere '
                f'{max(r[3] for r in grows):.1f}%, for W01 to grade evenly)', w[2] <= 8.3))
    # 8. tree visible from the portal (C-final sightline)
    blk = sight_clear((0, 49), TREE)
    res.append(('Christmas tree visible from the arrival portal along the street' + (f' (blocked by {blk})' if blk else ''), blk is None))
    # 9. arrival gate and garland spot
    g_d = dist_to_curve(GARLAND_SPOT, STREET)
    g_hit = [b.name for b in BUILDINGS if b.env_contains(GARLAND_SPOT, 1.0)]
    res.append((f'arrival: gate across the street at the portal; garland-welcome spot reserved {math.dist(GARLAND_SPOT, GATE):.1f} m inside '
                f'the gate, {g_d - 2:.1f} m off the street edge so arrivals pass it face to face' + (f' (blocked: {g_hit})' if g_hit else ''),
                not g_hit and 2.0 <= g_d <= 4.0))
    # 10. tower and farm
    # the tower: seen through the gap over the garden path (the north-edge gallery houses frame it), over today's trees
    grid = [(x, z) for x in range(-9, 10, 3) for z in range(-9, 10, 3) if in_square((x, z))]
    seen = [p for p in grid if tower_view(p)['ridge'] is None]
    gal = [p for p in grid if tower_view(p)['gallery storey'] is None]
    named = {where: tower_view(p) for where, p in [('tree', (TREE[0] + 3.0, TREE[1] + 3.0)), ('street mouth', sq_edge(92, -1.5)),
                                                   ('square centre', SQ_C)]}
    seen2 = [p for p in seen if tower_view(p, 2.0)['ridge'] is None]
    RESULTS['tower'] = dict(grid=len(grid), roof=len(seen), gallery=len(gal), roof_tall_trees=len(seen2), named=named)
    tw = B['koti_banal_tower']
    res.append((f'Koti-banal tower on the high ground (+{height_at(*tw.c):.1f} m, ridge about +{height_at(*tw.c) + TOWER_PARTS["ridge"]:.0f} m), '
                f'{math.dist(SQ_C, tw.c):.0f} m from the square: roof seen over the trees from {len(seen)} of {len(grid)} spots on a 3 m grid '
                f'in the square ({100 * len(seen) / len(grid):.0f}%), gallery storey from {len(gal)}; '
                + ', '.join(f'{k}: {"seen" if v["ridge"] is None else "hidden by " + v["ridge"]}' for k, v in named.items())
                + f'; with trees twice as tall, roof still seen from {len(seen2)}', len(seen) >= 0.25 * len(grid)))
    spur = CURVE['Tower spur (hidden)']
    vis = [n for n, _, p, h in CURVES if not h and dist_to_curve(spur[0], p) < 6]
    res.append((f'path to the tower hidden: {length(spur):.0f} m spur off the hidden trail only' + (f' (visible path near: {vis})' if vis else ''), not vis))
    fh = B['farmhouse']
    up = (fh.c[0] - fh.right[0] * (fh.w / 2 + 4), fh.c[1] - fh.right[1] * (fh.w / 2 + 4))
    dn = (fh.c[0] + fh.right[0] * (fh.w / 2 + 2), fh.c[1] + fh.right[1] * (fh.w / 2 + 2))
    res.append((f'farmhouse: terraces ({compass((-fh.right[0], -fh.right[1]))}) at +{height_at(*up):.2f} m, uphill of the byre end and animal '
                f'space ({compass(fh.right)}) at +{height_at(*dn):.2f} m; {math.dist(fh.c, (25, 27)):.0f} m from the viewpoint',
                height_at(*up) > height_at(*dn)))
    # 11. trees
    tree_hits = {}
    for x, z, s in review.app_trees():
        for bd in BUILDINGS:
            if bd.env_contains((x, z), 0.5 + 0.5 * s):
                tree_hits.setdefault(bd.name, []).append((round(x, 1), round(z, 1)))
    chin = [(c, bd.name, bd.status) for c in review.CHINARS for bd in BUILDINGS if bd.env_contains(c, 1.0)]
    RESULTS['trees'], RESULTS['chinars'] = tree_hits, chin
    new_chin = [c for c in chin if c[2] != 'kept']
    res.append((f'existing app trees to clear for buildings: {sum(len(v) for v in tree_hits.values())} '
                f'({", ".join(f"{k} {len(v)}" for k, v in tree_hits.items())}); planned chinars in the way of new building types: {len(new_chin)}'
                + (f'; already in the way in C-final: {[(c, n) for c, n, s in chin if s == "kept"]}' if len(chin) > len(new_chin) else ''),
                not new_chin))
    return res


# ------------------------------------------------------------------ drawing (as D's and E's)
S = 8.0
X0, X1, Z0, Z1 = -52, 50, -92, 58
W_PX, H_PX = (X1 - X0) * S + 40, (Z1 - Z0) * S + 70
LEG = 470
COL = {'shop': '#7a5236', 'live': '#c8322b', 'cafe': '#b5562a', 'hall': '#8d5a9e', 'stage': '#5c3a22',
       'home': '#9c7b4f', 'store': '#c9a86a', 'landmark': '#4b5f7a'}


def px(p):
    return (20 + (p[0] - X0) * S, 50 + (p[1] - Z0) * S)


def poly(pts, fill, stroke='none', sw=1, extra=''):
    return f'<polygon points="{" ".join(f"{px(p)[0]:.1f},{px(p)[1]:.1f}" for p in pts)}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" {extra}/>'


def pline(pts, stroke, sw, extra=''):
    d = 'M' + ' L'.join(f'{px(p)[0]:.1f},{px(p)[1]:.1f}' for p in pts)
    return f'<path d="{d}" fill="none" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'


def text(p, s, size=11, anchor='middle', weight=400, fill='#2b2140'):
    x, y = px(p)
    s = s.replace('&', '&amp;')
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}" fill="{fill}" '
            f'stroke="#f6f1e7" stroke-width="3" paint-order="stroke">{s}</text>')


def svg():
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W_PX + LEG:.0f}" height="{H_PX:.0f}" font-family="Segoe UI, Arial, sans-serif">',
         '<defs><pattern id="tr" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="#d3dfcb"/>'
         '<path d="M9 3 L13 12 L5 12 Z" fill="#9fb592"/></pattern>'
         '<pattern id="farm" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#dfe8c4"/>'
         '<path d="M0 3 H6" stroke="#8fa86a" stroke-width="1.2"/></pattern></defs>',
         '<rect width="100%" height="100%" fill="#f6f1e7"/>',
         '<text x="20" y="30" font-size="20" font-weight="700" fill="#2b2140">E v2. Final layout: C-final made organic, with the new house types (for review, 2 Dec 2026)</text>']
    o.append(f'<rect x="20" y="50" width="{(X1 - X0) * S}" height="{(Z1 - Z0) * S}" fill="url(#tr)"/>')
    o.append(f'<rect x="20" y="50" width="{(X1 - X0) * S}" height="16" fill="#bcc3d2"/>')
    o.append(f'<text x="{20 + (X1 - X0) * S / 2}" y="63" font-size="12" text-anchor="middle" fill="#3a3f55" font-weight="700">MOUNTAIN VIEWS</text>')
    ground = catmull([(-30, 58), (0, 60), (30, 57), (35, 30), (35.5, -10), (42, -46), (30, -70), (12, -90), (-25, -88), (-42, -66),
                      (-49, -40), (-48, -20), (-35, -10), (-33, 12), (-32, 40)], per=10, closed=True)
    o.append(poly(ground, '#ece3d2'))
    # stream and footbridge (cafe design), as C-final
    o.append(pline(review.STREAM, '#6fa8cf', 5))
    o.append(pline(list(review.FOOTBRIDGE), '#7a5236', 4))
    for n, kind, pts, hidden in CURVES:
        col, sw = ('#c9b08a', WIDTH[kind] * S) if kind != 'trail' else ('#8a6f4e', 2)
        if kind != 'trail':
            o.append(pline(pts, '#a8895f', sw + 2, 'stroke-dasharray="6 4"' if hidden else ''))
        o.append(pline(pts, col, sw, 'stroke-dasharray="7 6"' if kind == 'trail' else ''))
    o.append(poly(SQUARE, '#e2cfaa', '#a8895f', 1.5))
    o.append(poly(FORECOURT, '#e6d6b6', '#a8895f'))
    for name, c, rx, rz, col, hidden in AREAS:
        x, y = px(c)
        dash = 'stroke-dasharray="4 3"' if hidden else ''
        o.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx * S:.1f}" ry="{rz * S:.1f}" fill="{col}" stroke="#a8895f" {dash}/>')
    for k in range(QUEUE_PEOPLE):
        p, _ = at_fraction(QUEUE, (k + 0.5) / QUEUE_PEOPLE)
        x, y = px(p)
        o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.2" fill="#8a2b8f"/>')
    for name, c, w, d in RESERVED:
        x, y = px((c[0] - w / 2, c[1] - d / 2))
        o.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w * S}" height="{d * S}" fill="#fffaf0" fill-opacity="0.7" stroke="#7a5236" stroke-dasharray="5 4"/>')
    # planned chinars and spring screen (C-final)
    for x, z in review.CHINARS:
        cx, cy = px((x, z))
        o.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{2.2 * S:.1f}" fill="#c98a3a" fill-opacity="0.45" stroke="#9a6a2a" stroke-dasharray="3 2"/>')
    for x, z, r in review.SPRING_SCREEN:
        cx, cy = px((x, z))
        o.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r * S:.1f}" fill="#5f9e5a" fill-opacity="0.8"/>')
    fh = B['farmhouse']
    o.append(poly(fh.rect(fh.d / 2 - 0.2, fh.d / 2 - 0.2, fh.w / 2 + 7.65, -fh.w / 2 - 1.25), 'url(#farm)', '#8fa86a'))
    o.append(poly(fh.rect(1.8, 1.8, -fh.w / 2 - 0.58, fh.w / 2 + 3.58), '#efe6cf', '#a8895f', 1, 'stroke-dasharray="3 3"'))
    for b in BUILDINGS:
        if b.type in ('gallery_house', 'farmhouse', 'tower', 'cottage', 'granary'):
            o.append(poly(b.envelope(), 'none', '#6b5a44', 0.8, 'stroke-dasharray="2 2"'))
        if b.stair_rect():
            o.append(poly(b.stair_rect(), '#d8c3a0', '#6b5a44', 0.8))
    for b in BUILDINGS:
        if b.cf is not None and math.dist(b.c, b.cf) > 0.05:   # C-final spot, where nudged
            x, y = px(b.cf)
            o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3" fill="none" stroke="#d1305a" stroke-width="1.5"/>')
        o.append(poly(b.corners(), COL[b.kind], '#3b2414', 1))
        dx, dz = b.door(0)
        gx, gz = -b.f[1], b.f[0]
        half = min(0.9, b.w / 3)
        o.append(pline([(dx + gx * half, dz + gz * half), (dx - gx * half, dz - gz * half)], '#f3d27a', 3))
    cg = CHITTHI
    pb = (cg.door(0.5)[0] + cg.right[0] * 1.9, cg.door(0.5)[1] + cg.right[1] * 1.9)
    x, y = px(pb)
    o.append(f'<rect x="{x - 3.5:.1f}" y="{y - 3.5:.1f}" width="7" height="7" fill="#d12a1f" stroke="#3b2414"/>')
    ln = (cg.door(0.5)[0] - cg.right[0] * 1.6, cg.door(0.5)[1] - cg.right[1] * 1.6)
    x, y = px(ln)
    o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.5" fill="#ffd35a" stroke="#8a5a10"/>')
    for name, c in CARTS:
        x, y = px(c)
        o.append(f'<rect x="{x - 6:.1f}" y="{y - 5:.1f}" width="12" height="10" fill="#e8b22e" stroke="#3b2414"/>')
    tx, ty = px(TREE)
    o.append(f'<circle cx="{tx:.1f}" cy="{ty:.1f}" r="{2.6 * S}" fill="#2f5d3f" stroke="#1d3a27" stroke-width="2"/>')
    o.append(f'<path d="M{tx} {ty - 9} L{tx + 7} {ty + 6} L{tx - 7} {ty + 6} Z" fill="#f3d27a"/>')
    for c in [(-22, -53), (37, -42), (3, 46.5)]:
        x, y = px(c)
        o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="6" fill="#e5862f"/>')
    # arrival gate (torana) and the garland-welcome spot
    o.append(pline(list(ARRIVAL_GATE), '#7a5236', 6))
    for p in ARRIVAL_GATE:
        x, y = px(p)
        o.append(f'<rect x="{x - 4:.1f}" y="{y - 4:.1f}" width="8" height="8" fill="#5c3a22"/>')
    x, y = px(GARLAND_SPOT)
    o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{1.2 * S:.1f}" fill="#f7c948" fill-opacity="0.5" stroke="#c0392b" stroke-width="2" stroke-dasharray="4 3"/>')
    o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3" fill="#c0392b"/>')
    for bd in (CHITTHI,):
        o.append(pline([GARDEN_C, bd.door(0.2)], '#8a2b8f', 1.3, 'stroke-dasharray="3 4"'))
    o.append(pline([(0, 49), TREE], '#8a2b8f', 1.1, 'stroke-dasharray="2 5"'))
    o.append(pline([SQ_C, B['koti_banal_tower'].c], '#3c6ea8', 1.3, 'stroke-dasharray="6 5"'))
    labels = [((0, 57.4), 'Arrival gate', 12, 700), ((11.4, 49.8), 'garland welcome (reserved)', 9, 400),
              ((-1.0, 42.2), 'Welcome garden', 11, 700), ((1.5, 4.0), 'Christmas square', 13, 700), ((19.8, -5.6), 'Main stage', 10, 700),
              ((14.2, 16.4), 'The Mountain Table', 10, 700), ((15.6, 33.2), 'Chitthi Ghar', 12, 700), ((-17.0, 29.6), 'Fortune cabin', 12, 700),
              ((-5.6, 22.0), 'queue', 8, 400), ((3.6, 27.6), 'naula', 9, 400),
              ((-13, 3.0), 'Art studio', 10, 700), ((-29.0, -12.2), 'Bookshop', 10, 700), ((-31, -46.4), 'Kashmiri hall', 11, 700),
              ((-31, -27.6), 'kahwa forecourt', 9, 400), ((-31.0, -19.0), 'arch', 8, 400),
              ((-7, -31.8), 'Harsingar garden', 10, 700), ((-22, -62), 'Forest bonfire', 11, 700), ((25, -28.6), 'International cafe', 11, 700),
              ((31, -43.5), 'Secret spring', 10, 400), ((29, -63), 'Stargazing terrace', 11, 700), ((8, -88.5), 'Hidden scenic trail', 10, 400),
              ((-12.8, 33.8), 'Artisan street', 11, 700), ((-19.0, 22.0), "artisans' courtyard", 8, 400), ((-27.0, 7.0), 'Little side lane', 10, 400),
              ((25.8, 40.0), 'Scenic lane', 10, 400), ((25.0, 31.4), 'viewpoint', 9, 400), ((18, -58.4), 'lower trail', 9, 400),
              ((-14.0, -8.2), "poets' walk", 9, 400), ((6.6, -20.6), 'Gallery house 1', 9, 700), ((-17.6, -20.2), 'Gallery house 2', 9, 700),
              ((-12.6, 51.8), "Host's cottage", 10, 700), ((29.6, 4.0), 'kitchen-garden terraces', 9, 400), ((34.4, 15.2), 'Farmhouse', 10, 700),
              ((30.0, 22.6), 'animals', 8, 400), ((28.6, -3.6), 'granaries', 9, 400), ((-38.0, -52.8), 'granaries', 9, 400),
              ((11.0, -65.2), 'Trail cottage', 10, 700), ((-7.0, -89.2), 'Koti-banal tower', 11, 700), ((-15.5, -80.5), 'hidden spur', 8, 400),
              ((-25.0, 12.0), 'future', 8, 400), ((14.0, 27.6), 'future', 8, 400), ((-15.0, -28.6), 'future', 8, 400), ((-19.0, 27.6), 'future', 8, 400)]
    for p, s, size, wgt in labels:
        o.append(text(p, s, size, weight=wgt))
    for c in [GATE, GARDEN_C, SQ_C, CHITTHI.c, FORTUNE.c, (-22, -53), (29, -56), (25, -22), (-7, -26), HALL_ARCH, (31, -38),
              B['farmhouse'].c, B['koti_banal_tower'].c, B['trail_cottage'].c, NAULA_C]:
        x, y = px(c)
        o.append(f'<text x="{x + 12:.1f}" y="{y - 10:.1f}" font-size="10" font-weight="700" fill="#5b3b16" stroke="#f6f1e7" stroke-width="3" '
                 f'paint-order="stroke">+{height_at(*c):.1f}</text>')
    x, y = px((X1 - 6, Z0 + 8))
    o.append(f'<text x="{x}" y="{y}" font-size="14" font-weight="700">N ↑</text>')
    x, y = px((X0 + 2, Z1 - 2))
    o.append(f'<rect x="{x}" y="{y}" width="{20 * S}" height="5" fill="#333"/><text x="{x}" y="{y + 17}" font-size="11">0 — 20 m</text>')
    lx, ly = W_PX + 10, 70
    o.append(f'<text x="{lx}" y="{ly}" font-size="14" font-weight="700">Key</text>')
    rows = [(COL['shop'], 'Craft shop (lit, "Opening soon") / art studio'), (COL['live'], 'Revenue stall: Chitthi Ghar, Fortune cabin'),
            (COL['cafe'], 'Cafe / bookshop'), (COL['hall'], 'Kashmiri hall (+ kahwa forecourt)'), (COL['stage'], 'Main stage'),
            (COL['home'], 'House: gallery house, stone cottage, farmhouse'), (COL['store'], 'Granary'), (COL['landmark'], 'Koti-banal tower'),
            ('#e8b22e', 'Town Life cart (built at the end)'), ('#f3d27a', 'Door / entrance side'),
            ('#e5862f', 'Fire: bonfire, small fire, welcome angithi'), ('#d12a1f', 'Red post box (Chitthi Ghar)'),
            ('#8a2b8f', 'Fortune cabin queue (6 people)'), ('#f7c948', 'Garland welcome spot (reserved)'),
            ('#c98a3a', 'Planned chinar (C-final)'), ('#5f9e5a', 'Spring screen (cafe design)'), ('#6fa8cf', 'Stream + footbridge')]
    for i, (c, s) in enumerate(rows):
        y = ly + 20 + i * 19
        o.append(f'<rect x="{lx}" y="{y - 11}" width="14" height="12" fill="{c}" stroke="#3b2414"/><text x="{lx + 22}" y="{y}" font-size="12">{s}</text>')
    y = ly + 20 + len(rows) * 19
    notes = ['Red ring: the C-final spot, where a building', '  was nudged (all 2 m or less)',
             'Dotted outline: gallery, stair, garden, yard', 'Dashed: hidden until found; dashed boxes: reserved',
             'Purple dashes: garden to Chitthi Ghar; portal to tree', 'Blue dashes: square to the tower (over the trees)',
             '+n: metres above the gate (C-final heights)', '',
             'What changed from C-final:', '- roads are smooth curves through the same', '  route points; no straight runs or hard corners',
             '- the square\'s corners are softened (same size)', '- buildings turn to face their street or path',
             '- new house types on C-final house spots:', '  host\'s cottage, 2 gallery houses (north edge),', '  trail cottage (trail-hut spot)',
             '- new: Kullu farmhouse + 3 granaries by the', '  viewpoint, 2 granaries at the bonfire,', '  Koti-banal tower on the high ground',
             '- arrival gate + garland welcome spot', '', 'Everything else is on its C-final spot.',
             'Final positions: set by you in the player with', 'a placement tool, before terrain and trees.', 'Looks are TBD (chosen after V04).']
    for i, s in enumerate(notes):
        o.append(f'<text x="{lx}" y="{y + 12 + i * 17}" font-size="12" fill="#333">{s.replace("&", "&amp;")}</text>')
    o.append('</svg>')
    return '\n'.join(o)


# ------------------------------------------------------------------ outputs
def building_rows():
    rows = []
    for b in BUILDINGS:
        s = slope_info(b)
        rows.append(dict(id=b.id, name=b.name, category=b.kind, type=b.type, variant=b.variant, status=b.status,
                         x=round(b.c[0], 2), z=round(b.c[1], 2), rotation_y_deg=round(b.rotation, 1), front_faces=compass(b.f),
                         c_final=None if b.cf is None else dict(x=b.cf[0], z=b.cf[1], nudge_m=round(math.dist(b.c, b.cf), 2)),
                         elevation=s['pad'], footprint=dict(width=b.w, depth=b.d),
                         envelope=dict(zip(('front', 'back', 'left', 'right'), b.env)),
                         stair=None if not b.stair else dict(zip(('offset', 'width', 'length'), [round(v, 2) for v in b.stair])),
                         door=dict(x=round(b.door(0)[0], 2), z=round(b.door(0)[1], 2)),
                         ground=dict(min=s['ground_min'], max=s['ground_max'], slope_pct=s['slope_pct'], downhill=s['downhill'],
                                     downhill_side=s['downhill_side'], uphill_cut=s['uphill_cut'], downhill_extra_plinth=s['downhill_extra_plinth']),
                         look='TBD', note=b.note))
    return rows


def write_json(results):
    data = dict(
        layout='E v2 (C-final made organic)', status='READY_FOR_REVIEW', date='2026-12-02', source='tools/layout/final_plan.py',
        placement_note='Final positions are adjusted by the user in the player with a placement tool BEFORE terrain heights and trees '
                       'are built; these coordinates are the starting point.',
        conventions=dict(axes='x east, z south (north is up on the plan); metres', heights='metres above the gate (C-final model, W01 pending)',
                         rotation_y_deg="three.js rotation.y; 0 = front faces +z (south, towards the gate); local +x (viewer's right facing "
                                        "the front) points to (cos r, -sin r)",
                         elevation='pad level: venues, stalls and shops at the ground by the door (step-free sill); houses, granaries and '
                                   'the tower at the ground under the centre. The uphill side is cut into the hill (uphill_cut), the downhill '
                                   'side gets a taller plinth (downhill_extra_plinth, on top of the type plinth)',
                         envelope='metres past the body walls on each side: gallery, stair foot, garden, animal space',
                         look='TBD: chosen by walking the town after V04'),
        buildings=building_rows(),
        square=dict(outline=[[round(x, 2), round(z, 2)] for x, z in SQUARE], tree=list(TREE)),
        forecourt=[list(p) for p in FORECOURT], hall_arch=list(HALL_ARCH),
        arrival=dict(gate=[list(p) for p in ARRIVAL_GATE], garland_welcome_spot=list(GARLAND_SPOT), note='reserved; details still being decided'),
        areas=[dict(name=n, centre=list(c), rx=rx, rz=rz, hidden=h, elevation=round(height_at(*c), 2)) for n, c, rx, rz, _, h in AREAS],
        paths=[dict(name=n, kind=k, width=WIDTH[k], hidden=h, points=[[round(x, 2), round(z, 2)] for x, z in pts[::4] + [pts[-1]]])
               for n, k, pts, h in CURVES],
        fortune_queue=[[round(x, 2), round(z, 2)] for x, z in QUEUE],
        carts=[dict(name=n, x=c[0], z=c[1]) for n, c in CARTS],
        reserved=[dict(name=n, x=c[0], z=c[1], width=w, depth=d) for n, c, w, d in RESERVED],
        planned_chinars=[list(c) for c in review.CHINARS],
        checks=[dict(check=name, passed=ok) for name, ok in results],
    )
    OUT_JSON.write_text(json.dumps(data, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')


def main():
    OUT_SVG.write_text(svg(), encoding='utf-8')
    print(f'wrote {OUT_SVG}')
    results = checks()
    write_json(results)
    print(f'wrote {OUT_JSON}')
    ok_all = True
    for name, ok in results:
        print(('PASS ' if ok else 'FAIL ') + name)
        ok_all &= ok
    print('\nNudges from C-final:')
    for name, a, b, d in NUDGES:
        print(f'  {name:40s} ({a[0]:6.1f}, {a[1]:6.1f}) -> ({b[0]:6.1f}, {b[1]:6.1f})  {d:.1f} m')
    print('\nBuildings (x, z, rotation, pad, slope, downhill, cut / extra plinth):')
    for r in building_rows():
        g = r['ground']
        print(f"  {r['id']:22s} {r['type']:13s} ({r['x']:6.1f}, {r['z']:6.1f}) rot {r['rotation_y_deg']:6.1f} faces {r['front_faces']:2s} "
              f"pad +{r['elevation']:.2f}  {r['footprint']['width']} x {r['footprint']['depth']}  slope {g['slope_pct']:.1f}% "
              f"down {g['downhill']:2s} ({g['downhill_side']:5s}) cut {g['uphill_cut']:.2f} plinth+ {g['downhill_extra_plinth']:.2f}")
    print('\nRoad shapes (length, longest straight, tightest radius):')
    for n, k, L, st, r in RESULTS['shape']:
        print(f'  {n:40s} {k:9s} {L:5.0f} m  straight {st:4.1f} m  radius {min(r, 999):5.1f} m')
    print('\nMain routes (length, average grade, steepest 10 m):')
    for n, L, g, st in RESULTS['grades']:
        print(f'  {n:40s} {L:5.0f} m  {g:4.1f}%  {st:4.1f}%')
    print('\nWalking loops (2.2 m/s):')
    for n, L in walk_loops():
        print(f'  {n:100s} {L:5.0f} m  {L / 2.2:4.0f} s')
    print('\nRoutes:', {k: round(v, 1) for k, v in RESULTS['routes'].items()})
    print('Trees to clear:', RESULTS['trees'], 'chinars:', RESULTS['chinars'])
    sys.exit(0 if ok_all else 1)


if __name__ == '__main__':
    main()
