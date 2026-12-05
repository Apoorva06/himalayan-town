"""The town traced from the user's own concept drawing (5 Dec 2026): the master composition for the arrangement.

    python tools/layout/drawing_plan.py <path to concept-user.png>

The drawing (docs/layout/review/concept-user.png on main, 580 x 870 px, north up, arrival at the bottom) is traced here
in its own pixels: the path network, the square, the places and the buildings. One drawing pixel is 0.15 m, with the
drawing's square centred on the town's origin. That scale keeps the approved walking specs: square to bonfire 40-60 m,
spring within 25 m behind the café, quiet places at least 30 m from the stage.

Buildings keep their real sizes (models and venue footprints). Where a real size cannot sit where the drawing puts it,
it moves to the nearest legal spot (no overlap, not on a path, not in the square, out of the protected views) and the
deviation is listed. Writes docs/layout/proposal/drawing_plan.json and docs/layout/proposal/drawing_vs_plan.html
(the drawing, the plan, and the plan over the drawing), rendered to PNG by scripts/render-drawing-plan.mjs.
Nothing is placed in the town by this script.
"""
import base64
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs' / 'layout' / 'proposal'
S = 0.15                      # metres per drawing pixel
CX, CY = 288, 480             # the drawing's square centre -> town (0, 0)
W, H = 580, 870


def m(p):
    return (round((p[0] - CX) * S, 2), round((p[1] - CY) * S, 2))


def px(q):
    return (q[0] / S + CX, q[1] / S + CY)


# ---------- the drawing, traced (drawing pixels) ----------

PATHS = {
    'Artisan street': ('street', 4.0, False, [(282, 832), (277, 800), (266, 770), (268, 745), (288, 720), (310, 695), (318, 665), (308, 635), (292, 608), (284, 585), (286, 566)]),
    'Little side lane': ('secondary', 1.8, False, [(266, 742), (222, 728), (172, 712), (130, 690), (107, 652), (108, 610), (125, 584), (166, 562), (205, 534), (222, 522)]),
    'Scenic lane': ('secondary', 1.8, False, [(312, 652), (352, 630), (398, 615), (436, 596), (452, 566), (450, 532), (430, 500), (402, 476), (378, 466)]),
    'Lane to the Whispering Garden': ('main', 3.2, False, [(296, 390), (284, 355), (266, 322), (256, 296)]),
    "Poets' walk (square to the literary café)": ('main', 3.2, False, [(292, 392), (262, 382), (230, 377), (196, 372), (168, 364)]),
    'West path (bookshop, Kashmiri hall, bonfire)': ('main', 3.2, False, [(150, 332), (128, 302), (108, 268), (96, 232), (100, 196)]),
    'Upper path (Kashmiri hall, Whispering Garden, spring)': ('main', 3.2, False, [(168, 262), (212, 252), (250, 262), (290, 268), (330, 262), (372, 260), (410, 250), (440, 240), (462, 231)]),
    'Lane to the International café': ('main', 3.2, False, [(380, 258), (410, 272), (430, 284)]),
    'Hidden scenic trail': ('trail', 1.6, True, [(140, 95), (176, 76), (230, 66), (300, 66), (356, 72), (382, 86)]),
    'Hidden trail down to the spring': ('trail', 1.6, True, [(462, 110), (482, 135), (495, 160), (496, 192)]),
}
SQUARE_R_DRAWN = 92           # px: 13.8 m in the drawing
SQUARE_R = 11.0               # m: real size kept near the approved square (336 m2): 380 m2
TREE = (288, 470)
PLACES = {  # name: (drawing px centre, drawn radius px), places that are open ground (not buildings)
    'Welcome garden': ((282, 776), (68, 24)),
    'Christmas square': ((288, 480), (92, 92)),
    'The Whispering Garden (stories, quiet)': ((277, 250), (63, 40)),
    'Forest bonfire': ((128, 135), (58, 43)),
    # kept at today's built spot (31, -38) behind the International café: the café's stream source, the explorers' bridge,
    # reflection_spot / ritual_space and the balcony view lines depend on it (coordinator, 5 Dec 2026); drawn 8 m west
    'Secret spring': ((288 + 31 / 0.15, 480 - 38 / 0.15), (45, 35)),
    'Stargazing terrace': ((450, 90), (68, 23)),
    'Small fire': ((288 + 37 / 0.15, 480 - 42 / 0.15), (8, 8)),  # stays beside the kept spring, at its built spot (37, -42)
    'Arrival portal': ((282, 830), (15, 10)),
}

# the six shops, as drawn (3 west, 3 east), and the shop agent's themes
SHOPS = [('craft_shop_1', 'Pashmina & Shawls', (158, 714), 'W'), ('craft_shop_2', 'Papier-mâché & Kashmiri Crafts', (216, 664), 'W'),
         ('craft_shop_3', 'Kahwa, Saffron & Kangra Tea', (202, 610), 'W'), ('craft_shop_4', 'Kullu Woollens', (375, 722), 'E'),
         ('craft_shop_5', 'The Everlasting Garden (crochet)', (378, 670), 'E'), ('craft_shop_6', 'Guest Artisan Pop-up (incl. Himalayan art)', (362, 612), 'E')]
# venues: id: (drawing label, drawn centre px, facing rule)
VENUES = {
    'main_stage': ('Stage', (363, 445), 'square'),
    'chitthi_ghar': ('Art & poetry = Chitthi Ghar', (198, 405), 'square'),
    'fortune_cabin': ('Chai & cards = House of Fortune', (112, 553), 'lane'),
    'bookshop': ('Literary café / Bookshop', (118, 360), 'lane'),
    'kashmiri_hall': ('Kashmiri hall (+ forecourt)', (161, 212), ('deg', 0)),
    'international_cafe': ('International café (valley terrace)', (454.7, 333.3), ('deg', -90)),
    'mountain_table': ('Game café = The Mountain Table', (462, 520), ('deg', -90)),
    'temple': ('Temple (beside the stargazing terrace)', (520, 70), ('deg', -90)),
}
# where the drawing itself puts each venue (the targets above may differ: see the deviations list)
DRAWN_AT = {'kashmiri_hall': (125, 237), 'bookshop': (118, 350), 'international_cafe': (447, 298), 'temple': (520, 70)}
# houses in the in-between areas (drawing has trees there; hamlets fill them), drawing px targets
HOUSES = {
    'welcome_host_cottage': ('Welcome-host cottage', (200, 790)),
    # user's notes (5 Dec 2026): out of the market area (the street is for the six shops) and away from the square, the
    # north view and the secret spring. A: upper north-west, a small hamlet with the two bonfire granaries west of the
    # Kashmiri hall; B: upper north-east, beyond the café and the spring, a quiet hamlet with the trail cottage by the top
    # trail, clear of the stargazing sky
    'gallery_house_1': ('Gallery house A (bonfire hamlet)', (48, 227)),
    'gallery_house_2': ('Gallery house B (top-trail hamlet)', (371, 7)),
    'farmhouse': ('Farmhouse (scenic lane)', (510, 640)),
    'granary_farm_1': ('Granary (farm)', (500, 590)),
    'granary_farm_2': ('Granary (farm)', (530, 590)),
    'granary_farm_3': ('Granary (farm)', (530, 690)),
    'granary_bonfire_1': ('Granary (bonfire)', (60, 150)),
    'granary_bonfire_2': ('Granary (bonfire)', (60, 190)),
    'trail_cottage': ('Trail cottage (top-trail hamlet)', (451, 13)),
    'koti_banal_tower': ('Koti-banal tower (alone)', (248, 13)),
}
# real extents, local [minX, maxX, minZ, maxZ] (front = +z)
EXTENTS = {'farmhouse_garden': (-12.5, 7.2, -4.6, 7.7), 'house_2f_a': (-5.7, 5.7, -4.2, 7.4), 'cottage_a': (-4.2, 4.2, -3.2, 3.4),
           'granary_a': (-1.9, 1.9, -1.9, 2.3), 'tower_a': (-5.2, 4.2, -4.2, 4.2), 'temple': (-10, 11.75, -9, 12.44),
           'kashmiri_hall': (-7.5, 7.5, -4.7, 18.3)}  # the hall plus its forecourt in front
VALLEY = 0.0


# ---------- geometry ----------

def corners(x, z, rot, ext, margin=0.0):
    r = math.radians(rot); c, s = math.cos(r), math.sin(r)
    return [(x + lx * c + lz * s, z - lx * s + lz * c) for lx, lz in
            ((ext[0] - margin, ext[2] - margin), (ext[1] + margin, ext[2] - margin), (ext[1] + margin, ext[3] + margin), (ext[0] - margin, ext[3] + margin))]


def seg_dist(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dz * dz
    t = 0 if not l2 else max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2))
    return math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t)


def in_poly(poly, x, z):
    inside, j = False, len(poly) - 1
    for i in range(len(poly)):
        xi, zi = poly[i]; xj, zj = poly[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
            inside = not inside
        j = i
    return inside


def poly_overlap(a, b):
    for poly in (a, b):
        for i in range(len(poly)):
            p, q = poly[i], poly[(i + 1) % len(poly)]
            ax, az = -(q[1] - p[1]), q[0] - p[0]
            pa = [v[0] * ax + v[1] * az for v in a]; pb = [v[0] * ax + v[1] * az for v in b]
            if max(pa) <= min(pb) or max(pb) <= min(pa):
                return False
    return True


def poly_path_dist(poly, pts):
    best = min(seg_dist(v, pts[i - 1], pts[i]) for v in poly for i in range(1, len(pts)))
    for i in range(1, len(pts)):
        for v in (pts[i - 1], pts[i]):
            if in_poly(poly, *v):
                return 0
    # edges of the polygon against path vertices
    for k in range(len(poly)):
        a, b = poly[k], poly[(k + 1) % len(poly)]
        best = min(best, min(seg_dist(v, a, b) for v in pts))
    return best


def smooth(pts, n=6):
    """Catmull-Rom through the traced points (metres)."""
    out = []
    P = [pts[0]] + pts + [pts[-1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n; t2, t3 = t * t, t * t * t
            out.append(tuple(round(0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3), 2) for j in (0, 1)))
    out.append(pts[-1])
    return out


def facing(x, z, to):
    return math.degrees(math.atan2(to[0] - x, to[1] - z))


def norm(d):
    d = (d + 180) % 360 - 180
    return round(d, 1)


# ---------- plan ----------

def plan():
    layout = json.loads((ROOT / 'src' / 'world' / 'config' / 'townBuildings.json').read_text(encoding='utf-8'))
    by_id = {b['id']: b for b in layout['buildings']}
    paths = {name: {'kind': k, 'width': w, 'hidden': h, 'points': smooth([m(p) for p in pts])} for name, (k, w, h, pts) in PATHS.items()}
    street = paths['Artisan street']['points']
    sq = (0.0, 0.0)
    corridors = [('arrival → fir', m((282, 830)), m(TREE), 2.5), ('square → stage', sq, m((363, 445)), 5.0),
                 ('square → mountains (north, over the Whispering Garden lane)', sq, m((262, 120)), 3.0)]
    placed, notes = [], {}

    def ext_of(b):
        return EXTENTS.get(b['model'] or '') or EXTENTS.get(b['id']) or (-b['footprint']['w'] / 2, b['footprint']['w'] / 2, -b['footprint']['d'] / 2, b['footprint']['d'] / 2)

    def nearest_path_point(x, z, names=None):
        best = (1e9, None)
        for name, p in paths.items():
            if names and name not in names:
                continue
            pts = p['points']
            for i in range(1, len(pts)):
                a, b = pts[i - 1], pts[i]
                dx, dz = b[0] - a[0], b[1] - a[1]; l2 = dx * dx + dz * dz
                t = 0 if not l2 else max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2))
                q = (a[0] + dx * t, a[1] + dz * t); d = math.hypot(x - q[0], z - q[1])
                if d < best[0]:
                    best = (d, q)
        return best[1]

    def legal(bid, x, z, rot, ext, kind):
        poly = corners(x, z, rot, ext, 0.25)
        wide = corners(x, z, rot, ext, 0.7)  # between houses at least 0.6 m (the rules' overlap margin, 0.3 m each side)
        for o in placed:
            if poly_overlap(wide if kind == 'house' and o['kind'] == 'house' else poly, o['poly']):
                return False
        body = (-7.5, 7.5, -4.7, 4.7) if bid == 'kashmiri_hall' else ext  # its forecourt is open ground: paths may cross it
        for name, p in paths.items():
            if poly_path_dist(corners(x, z, rot, body), p['points']) < p['width'] / 2 + 0.2:
                return False
        if bid != 'main_stage' and any(math.hypot(v[0], v[1]) < SQUARE_R + 0.5 for v in corners(x, z, rot, ext)):
            return False
        for name, a, b, w in corridors:
            if bid == 'main_stage' and 'stage' in name:
                continue
            if any(seg_dist(v, a, b) < w / 2 for v in poly) or poly_path_dist(corners(x, z, rot, ext), [a, b]) < w / 2:
                return False
            # exact: points every 0.25 m along the view, inside the footprint or within half the band's width of it
            body_poly = corners(x, z, rot, ext)
            n = max(2, int(math.dist(a, b) / 0.25))
            for k in range(n + 1):
                q = (a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)
                if in_poly(body_poly, *q) or min(seg_dist(q, body_poly[i - 1], body_poly[i]) for i in range(4)) < w / 2:
                    return False
        # the stargazing terrace's open sky (a disc of 8 m) stays clear of every building
        sc = m(PLACES['Stargazing terrace'][0])
        sky = corners(x, z, rot, ext)
        if in_poly(sky, *sc) or min(seg_dist(sc, sky[i - 1], sky[i]) for i in range(4)) < 8.0:
            return False
        for name, keep in (('Stargazing terrace', 8.0), ('Secret spring', 12.0)):
            c = m(PLACES[name][0])
            if kind == 'house' and any(math.hypot(v[0] - c[0], v[1] - c[1]) < keep for v in poly):
                return False
        for name, (c, r) in PLACES.items():
            if name in ('Christmas square', 'Arrival portal'):
                continue
            cm, rx, rz = m(c), r[0] * S * 0.8, r[1] * S * 0.8
            if any(((v[0] - cm[0]) / rx) ** 2 + ((v[1] - cm[1]) / rz) ** 2 < 1 for v in poly):
                return False
        return True

    def put(bid, label, target_px, rule, kind):
        b = by_id[bid]
        ext = ext_of(b)
        tx, tz = m(target_px)
        def rot_at(x, z):
            if isinstance(rule, tuple):
                return rule[1]
            if rule == 'square':
                return norm(facing(x, z, sq))
            if rule == 'street':
                return norm(facing(x, z, nearest_path_point(x, z, ['Artisan street'])))
            if rule == 'lane':
                return norm(facing(x, z, nearest_path_point(x, z)))
            # valley: south, leaning to the nearest path by at most 15 degrees
            lane = norm(facing(x, z, nearest_path_point(x, z)))
            return norm(max(-15, min(15, lane)))
        best = None
        for ring in range(0, 40):
            cands = []
            for dx in range(-ring, ring + 1):
                for dz in range(-ring, ring + 1):
                    if max(abs(dx), abs(dz)) != ring:
                        continue
                    x, z = tx + dx * 0.5, tz + dz * 0.5
                    cands.append((math.hypot(dx, dz) * 0.5, x, z))
            for d, x, z in sorted(cands):
                r = rot_at(x, z)
                if legal(bid, x, z, r, ext, kind):
                    best = (x, z, r, d); break
            if best:
                break
        x, z, r, d = best if best else (tx, tz, rot_at(tx, tz), None)
        placed.append({'id': bid, 'label': label, 'x': round(x, 2), 'z': round(z, 2), 'rotationY': r, 'poly': corners(x, z, r, ext), 'kind': kind,
                       'drawn': (tx, tz), 'off': round(math.hypot(x - tx, z - tz), 1)})
        return placed[-1]

    # the shops first: on the street's side as drawn, pulled to the street edge (the drawing's spacing is schematic)
    for sid, theme, p, side in SHOPS:
        mp = m(p)
        if sid == 'craft_shop_1':  # drawn on the little side lane where it leaves the street: kept there, facing that lane
            sh = put(sid, theme, p, 'lane', 'shop')
        else:
            q = min(street, key=lambda s: abs(s[1] - mp[1]))
            sign = -1 if side == 'W' else 1
            sh = put(sid, theme, px((q[0] + sign * 7.0, mp[1])), 'street', 'shop')
        sh['drawnShop'] = mp
    for vid, (label, p, rule) in VENUES.items():
        v = put(vid, label, p, rule, 'venue')
        v['drawnVenue'] = m(DRAWN_AT.get(vid, p))
    for b in placed:
        if b.get('drawnVenue'):
            b['off'] = round(math.hypot(b['x'] - b['drawnVenue'][0], b['z'] - b['drawnVenue'][1]), 1)
    for hid, (label, p) in HOUSES.items():
        put(hid, label, p, 'valley', 'house')
    for b in placed:
        if b.get('drawnShop'):
            b['off'] = round(math.hypot(b['x'] - b['drawnShop'][0], b['z'] - b['drawnShop'][1]), 1)
    return paths, placed, corridors


WG = 'The Whispering Garden (stories, quiet)'


def whispering_slots(paths=None):
    """The Whispering Garden (user decisions 5 Dec 2026): stories, memories and quiet conversation only; not a flower garden.
    Slots only (no new assets). Seating is an IRREGULAR SEMICIRCLE on the garden's north half: sheltered wooden benches
    (small roof or back) mixed with natural stone seats, each turned to the storyteller's chair, which sits at the open
    (south) side, so listeners look past the storyteller down to the valley. A few subdued warm lanterns (fake glow, no
    real lights). Winter planting that matches the landscape: deodars and snowy shrubs. The upper path still crosses the
    garden's south edge; every slot keeps clear of it (checked below when paths are given)."""
    cx, cz = m(PLACES[WG][0])
    chair = (cx + 0.3, cz - 1.7)
    out = [{'kind': 'storyteller_chair', 'x': round(chair[0], 2), 'z': round(chair[1], 2), 'rot': 180,
            'note': 'small carved wooden chair at the open side of the semicircle, facing the listeners (north)'}]
    # hand-placed arc: (angle deg from east, counter-clockwise towards north; radius m; kind) - uneven on purpose
    arc = [(198, 4.3, 'stone_seat'), (214, 4.9, 'sheltered_bench'), (236, 4.1, 'stone_seat'), (251, 4.6, 'sheltered_bench'),
           (266, 3.9, 'stone_seat'), (279, 4.8, 'sheltered_bench'), (297, 4.2, 'stone_seat'), (316, 4.7, 'sheltered_bench'),
           (334, 4.0, 'stone_seat')]
    for ang, r, kind in arc:
        a = math.radians(ang)
        x, z = chair[0] + r * math.cos(a), chair[1] + r * math.sin(a)
        rot = round(math.degrees(math.atan2(chair[0] - x, chair[1] - z)))  # faces the chair (0 = facing +z / south)
        out.append({'kind': kind, 'x': round(x, 2), 'z': round(z, 2), 'rot': rot})
    for ang, r in ((190, 6.0), (262, 6.4), (345, 5.8)):  # three subdued lanterns, behind the seats
        a = math.radians(ang)
        out.append({'kind': 'lantern_glow', 'x': round(chair[0] + r * math.cos(a), 2), 'z': round(chair[1] + r * math.sin(a), 2),
                    'glow': 'fake (emissive + sprite), no real light', 'warmth': 'subdued warm'})
    for ang, r, kind in ((200, 9.0, 'deodar'), (220, 8.2, 'snowy_shrub'), (232, 9.0, 'deodar'), (258, 8.2, 'snowy_shrub'),
                         (283, 9.2, 'deodar'), (306, 8.1, 'snowy_shrub'), (330, 8.8, 'deodar'), (350, 8.0, 'snowy_shrub')):
        a = math.radians(ang)
        out.append({'kind': kind, 'x': round(chair[0] + r * math.cos(a), 2), 'z': round(chair[1] + r * math.sin(a), 2)})
    if paths:
        for sl in out:
            if sl['kind'] in ('deodar',):
                need = 1.6
            else:
                need = 0.6
            for name, pth in paths.items():
                pts = pth['points']
                d = min(seg_dist((sl['x'], sl['z']), pts[i - 1], pts[i]) for i in range(1, len(pts)))
                assert d >= pth['width'] / 2 + need, (sl, name, round(d, 2))
    return out


def whispering_zone(paths, placed):
    cx, cz = m(PLACES[WG][0])
    st = next(b for b in placed if b.get('id') == 'main_stage')
    sx, sz = st['x'], st['z']
    return {'name': 'The Whispering Garden', 'formerly': 'Harsingar garden', 'centre': [round(cx, 2), round(cz, 2)],
            'radius': [round(PLACES[WG][1][0] * S, 1), round(PLACES[WG][1][1] * S, 1)],
            'purpose': 'storytelling sessions, memories and quiet conversation; no other major activity; not a flower garden',
            'quietZone': True, 'zoneTags': ['quiet'], 'musicAllowance': 0, 'soundAllowance': 0,
            'audio': 'quiet zone for the spatial audio system: stage and venue music must reach 0 inside this ellipse (attenuate/duck); '
                     'only voices and ambient winter sound',
            'stageDistance_m': round(math.hypot(cx - sx, cz - sz), 1), 'stageDistanceGuideline_m': 30,
            'lighting': 'a few subdued warm lanterns, fake glow only, no real lights',
            'vegetation': 'deodars and snowy shrubs matching the winter landscape; no harsingar tree',
            'seating': 'irregular semicircle of sheltered wooden benches (small roofs or backs) and natural stone seats; storyteller chair at the open side',
            'slots': whispering_slots(paths)}


def wishing_tree(paths, placed, corridors):
    """The wishing tree (user decision 5 Dec 2026): separate from the Christmas fir, which stays at the square's centre.
    A mature tree (about 7 m tall, crown about 6.5 m across) on the square, to one side of the main stage, with a visitor
    ring of about 6 m radius for tying ribbons and a spot for the "Wishes from the town" board. Searched on a 0.25 m grid:
    the ring keeps clear of the stage, its audience space (in front of the stage, 10.5 m deep, fanning out), the protected
    corridors (arrival -> fir, square -> stage, square -> mountains) and the fir; the crown keeps 0.5 m from every building;
    the trunk keeps 1.5 m off every path; the tree is seen from the artisan street's mouth (nothing in between); trunk at
    most 14 m from the square's centre (on the square or its rim, where the ring becomes a paved bay). Nearest to the
    stage wins. The tree itself is the Christmas tree agent's WishingTree component (markers until it lands)."""
    st = next(b for b in placed if b['id'] == 'main_stage')
    r = math.radians(st['rotationY']); c, s_ = math.cos(r), math.sin(r)
    L = lambda lx, lz: (st['x'] + lx * c + lz * s_, st['z'] - lx * s_ + lz * c)
    audience = [L(-5, 2.5), L(5, 2.5), L(6.5, 13), L(-6.5, 13)]
    fir = m(TREE)
    mouth = paths['Artisan street']['points'][-1]
    RING, CROWN = 6.0, 6.5

    def pdist(p, poly):
        return -1 if in_poly(poly, *p) else min(seg_dist(p, poly[i - 1], poly[i]) for i in range(len(poly)))

    def seen(p):
        for b in placed:
            poly = b['poly']
            for k in range(1, 21):
                q = (mouth[0] + (p[0] - mouth[0]) * k / 21, mouth[1] + (p[1] - mouth[1]) * k / 21)
                if in_poly(poly, *q):
                    return False
        return True
    best = None
    for xi in range(-60, 100):
        for zi in range(-80, 80):
            p = (xi * 0.25, zi * 0.25)
            if math.hypot(*p) > 14 or math.dist(p, fir) < RING + 3.8:
                continue
            if pdist(p, st['poly']) < RING + 0.3 or pdist(p, audience) < RING:
                continue
            if any(seg_dist(p, a, b) < RING + w / 2 for _, a, b, w in corridors):
                continue
            if any(pdist(p, b['poly']) < CROWN / 2 + 0.5 for b in placed):
                continue
            if min(min(seg_dist(p, q['points'][i - 1], q['points'][i]) for i in range(1, len(q['points']))) - q['width'] / 2 for q in paths.values()) < 1.5:
                continue
            if not seen(p):
                continue
            d = math.dist(p, (st['x'], st['z']))
            if best is None or d < best[0]:
                best = (d, p)
    assert best, 'no spot for the wishing tree'
    x, z = best[1]
    lx = (x - st['x']) * c - (z - st['z']) * s_
    # the board: just outside the ring, on the side towards the street mouth, off the paths
    a = math.atan2(mouth[1] - z, mouth[0] - x)
    for da in (0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75):
        bx, bz = x + (RING + 1.2) * math.cos(a + da), z + (RING + 1.2) * math.sin(a + da)
        pd = min(min(seg_dist((bx, bz), q['points'][i - 1], q['points'][i]) for i in range(1, len(q['points']))) - q['width'] / 2 for q in paths.values())
        if pd > 0.8 and all(pdist((bx, bz), b['poly']) > 1.0 for b in placed):
            break
    board_rot = round(math.degrees(math.atan2(mouth[0] - bx, mouth[1] - bz)))  # faces people coming up the street
    return {'component': 'WishingTree', 'note': 'separate from the Christmas fir (centre of the square); markers until the component lands',
            'slot': {'id': 'wishing_tree', 'x': round(x, 2), 'z': round(z, 2), 'height': 7.0, 'crown': CROWN,
                     'side': 'south-east of the stage (the audience side stays clear; seen from the street mouth)',
                     'stageDistance': round(best[0], 1), 'stageSide': 'right' if lx > 0 else 'left', 'fromSquareCentre': round(math.hypot(x, z), 1)},
            'ring': {'id': 'wishing_tree_ring', 'centre': [round(x, 2), round(z, 2)], 'r': RING, 'use': 'tying ribbons; paved bay of the square'},
            'board': {'id': 'wishes_board', 'x': round(bx, 2), 'z': round(bz, 2), 'rot': board_rot, 'label': 'Wishes from the town'},
            'audience': [[round(u, 2), round(v, 2)] for u, v in audience]}


def svg_plan(paths, placed, corridors, img64, mode):
    """mode: 'drawing' | 'plan' | 'overlay' (all in the drawing's own pixel frame)."""
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Segoe UI, Arial, sans-serif">']
    if mode in ('drawing', 'overlay'):
        out.append(f'<image href="data:image/png;base64,{img64}" x="0" y="0" width="{W}" height="{H}"/>')
    if mode == 'drawing':
        out.append('</svg>'); return '\n'.join(out)
    op = 0.62 if mode == 'overlay' else 1.0
    if mode == 'plan':
        out.append(f'<rect width="{W}" height="{H}" fill="#eef1ea"/>')
        # mountains and forest frame, as drawn
        out.append('<path d="M30,40 L95,10 L160,42 L235,6 L330,46 L430,10 L548,42 L548,55 L30,55 Z" fill="#aab6bd"/>')
        out.append('<text x="290" y="36" font-size="14" font-weight="700" text-anchor="middle" fill="#334">MOUNTAIN VIEWS</text>')
        for y in range(70, 830, 45):
            for x in (20, 46, 534, 560):
                out.append(f'<path d="M{x},{y - 12} L{x - 9},{y + 6} L{x + 9},{y + 6} Z" fill="#8fa98c"/>')
    g = [f'<g opacity="{op}">']
    P = lambda pts: ' '.join(f'{px(p)[0]:.1f},{px(p)[1]:.1f}' for p in pts)
    for name, a, b, w in corridors:
        g.append(f'<line x1="{px(a)[0]:.1f}" y1="{px(a)[1]:.1f}" x2="{px(b)[0]:.1f}" y2="{px(b)[1]:.1f}" stroke="#ffcf4a" stroke-width="{w / S:.1f}" opacity="0.25"/>')
    # square (real size) and places
    g.append(f'<circle cx="{CX}" cy="{CY}" r="{SQUARE_R / S:.1f}" fill="#e6c99a" stroke="#b08a5a" stroke-width="2"/>')
    for name, (c, r) in PLACES.items():
        if name in ('Christmas square', 'Arrival portal'):
            continue
        col = {'Secret spring': '#7ab8c8', 'Stargazing terrace': '#a9b8d8', 'Small fire': '#e08a2c'}.get(name, '#bccfa6')
        g.append(f'<ellipse cx="{c[0]}" cy="{c[1]}" rx="{r[0]}" ry="{r[1]}" fill="{col}" opacity="0.85"/>')
    for name, p in paths.items():
        dash = ' stroke-dasharray="7 6"' if p['hidden'] else ''
        g.append(f'<polyline points="{P(p["points"])}" fill="none" stroke="#a8865f" stroke-width="{max(5, p["width"] / S):.1f}" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"{dash}/>')
    wc, wr = PLACES[WG]
    g.append(f'<ellipse cx="{wc[0]}" cy="{wc[1]}" rx="{wr[0]}" ry="{wr[1]}" fill="none" stroke="#5a6f8a" stroke-width="1.4" stroke-dasharray="4 3"/>')
    g.append(f'<text x="{wc[0]}" y="{wc[1] - wr[1] - 4}" font-size="9" text-anchor="middle" fill="#3a4f6a">quiet zone · music 0</text>')
    g.append('<ellipse cx="450" cy="195" rx="45" ry="35" fill="none" stroke="#4a8a9a" stroke-width="1.2" stroke-dasharray="3 4"/>')
    g.append('<text x="440" y="200" font-size="9" text-anchor="middle" fill="#3a6a7a">drawn spring (kept at built spot)</text>')
    for slot in whispering_slots(paths):
        x, y = px((slot['x'], slot['z']))
        if slot['kind'] == 'stone_seat':
            g.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.8" fill="#9a9a92" stroke="#fff" stroke-width="1"/>')
        elif slot['kind'] == 'sheltered_bench':
            g.append(f'<g transform="translate({x:.1f},{y:.1f}) rotate({-slot["rot"]})"><rect x="-7" y="-3" width="14" height="6" fill="#8a6a44" stroke="#fff" stroke-width="1"/><rect x="-8" y="-5.5" width="16" height="2.5" fill="#5a3e24"/></g>')
        elif slot['kind'] == 'storyteller_chair':
            g.append(f'<rect x="{x - 6:.1f}" y="{y - 6:.1f}" width="12" height="12" fill="#6a4a2a" stroke="#fff" stroke-width="1.5"/>')
        elif slot['kind'] == 'lantern_glow':
            g.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="5" fill="#ffc46b" opacity="0.9"/>')
        else:
            g.append(f'<path d="M{x:.1f},{y - 8:.1f} L{x - 6:.1f},{y + 4:.1f} L{x + 6:.1f},{y + 4:.1f} Z" fill="#4f7d5f"/>')
    wt = wishing_tree(paths, placed, corridors)
    (wx, wy), rr = px((wt['slot']['x'], wt['slot']['z'])), wt['ring']['r'] / S
    g.append(f'<circle cx="{wx:.1f}" cy="{wy:.1f}" r="{rr:.1f}" fill="#e6c99a" stroke="#b08a5a" stroke-width="1.5" stroke-dasharray="5 3"/>')
    g.append(f'<polygon points="{P(wt["audience"])}" fill="#ff9f6a" opacity="0.18"/>')
    g.append(f'<circle cx="{wx:.1f}" cy="{wy:.1f}" r="{wt["slot"]["crown"] / 2 / S:.1f}" fill="#6f8f4a" stroke="#c0392b" stroke-width="2" opacity="0.9"/>')
    bx, by = px((wt['board']['x'], wt['board']['z']))
    g.append(f'<rect x="{bx - 7:.1f}" y="{by - 3:.1f}" width="14" height="6" fill="#7a4a2a" stroke="#fff"/>')
    g.append(f'<text x="{wx:.1f}" y="{wy + rr + 11:.1f}" font-size="10" text-anchor="middle" fill="#7a2a1a" font-weight="600">Wishing tree (ribbon ring 6 m)</text>')
    g.append(f'<text x="{bx:.1f}" y="{by - 6:.1f}" font-size="8" text-anchor="middle" fill="#5a3a1a">Wishes board</text>')
    tx, ty = px(m(TREE))
    g.append(f'<path d="M{tx},{ty - 28} L{tx - 22},{ty + 16} L{tx + 22},{ty + 16} Z" fill="#2f5d45"/>')
    g.append(f'<path d="M{CX - 12},{H - 50} q12,-22 24,0" fill="none" stroke="#7a5a3a" stroke-width="7"/>')
    cols = {'shop': '#c0563b', 'venue': '#5a6f8a', 'house': '#7d6a58'}
    for b in placed:
        pts = ' '.join(f'{px(v)[0]:.1f},{px(v)[1]:.1f}' for v in b['poly'])
        g.append(f'<polygon points="{pts}" fill="{cols[b["kind"]]}" stroke="#222" stroke-width="1.2"/>')
        r = math.radians(b['rotationY']); fx, fz = b['x'] + math.sin(r) * 3, b['z'] + math.cos(r) * 3
        g.append(f'<line x1="{px((b["x"], b["z"]))[0]:.1f}" y1="{px((b["x"], b["z"]))[1]:.1f}" x2="{px((fx, fz))[0]:.1f}" y2="{px((fx, fz))[1]:.1f}" stroke="#fff" stroke-width="2.5"/>')
    g.append('</g>')
    out += g
    # labels (on top, full strength), matching the drawing's names
    for b in placed:
        x, y = px((b['x'], b['z']))
        label = b['label'].replace('&', '&amp;')
        size = 9 if b['kind'] != 'venue' else 10
        out.append(f'<text x="{x:.1f}" y="{y - 4:.1f}" font-size="{size}" text-anchor="middle" fill="#111" stroke="#fff" stroke-width="3" paint-order="stroke">{label}</text>')
    if mode == 'plan':
        for name, (c, r) in PLACES.items():
            if name == 'Small fire':
                continue
            out.append(f'<text x="{c[0]}" y="{c[1] + (r[1] + 12 if name not in ("Christmas square",) else 30)}" font-size="11" font-style="italic" text-anchor="middle" fill="#2c4a3a">{name}</text>')
        for name, p in paths.items():
            mid = p['points'][len(p['points']) // 2]
            x, y = px(mid)
            if name in ('Artisan street', 'Little side lane', 'Scenic lane', 'Hidden scenic trail'):
                out.append(f'<text x="{x + 8:.1f}" y="{y:.1f}" font-size="10" fill="#6a4a2a">{name}</text>')
    out.append('</svg>')
    return '\n'.join(out)


def main():
    img = Path(sys.argv[1]).read_bytes()
    img64 = base64.b64encode(img).decode()
    paths, placed, corridors = plan()
    OUT.mkdir(parents=True, exist_ok=True)
    data = {'comment': 'The town traced from the user\'s concept drawing (5 Dec 2026), for approval before any 3D placement. '
                       'Metres: x east, z south; one drawing pixel = 0.15 m, square centre = origin. Generated by tools/layout/drawing_plan.py.',
            'scale_m_per_px': S, 'square': {'centre': [0, 0], 'radius': SQUARE_R, 'drawn_radius': round(SQUARE_R_DRAWN * S, 1)},
            'tree': list(m(TREE)),
            'paths': [{'name': n, **p} for n, p in paths.items()],
            'places': [{'name': n, 'centre': list(m(c)), 'radius': [round(r[0] * S, 1), round(r[1] * S, 1)]} for n, (c, r) in PLACES.items()],
            'buildings': [{k: v for k, v in b.items() if k not in ('poly',)} for b in placed],
            'whisperingGarden': whispering_zone(paths, placed),
            'wishingTree': wishing_tree(paths, placed, corridors)}
    (OUT / 'drawing_plan.json').write_text(json.dumps(data, indent=1, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    panels = [('Your drawing', svg_plan(paths, placed, corridors, img64, 'drawing')), ('Plan traced from it (real sizes)', svg_plan(paths, placed, corridors, img64, 'plan')),
              ('Plan over the drawing', svg_plan(paths, placed, corridors, img64, 'overlay'))]
    html = ['<html><head><meta charset="utf-8"></head><body style="margin:0;background:#fff;font-family:Segoe UI,Arial,sans-serif"><div style="display:flex;gap:16px;padding:12px">']
    for title, svg in panels:
        html.append(f'<div><div style="font-size:18px;font-weight:600;margin:0 0 6px 4px">{title}</div>{svg}</div>')
    html.append('</div></body></html>')
    (OUT / 'drawing_vs_plan.html').write_text('\n'.join(html), encoding='utf-8', newline='\n')
    for b in placed:
        print(f"{b['id']:24s} ({b['x']:7.2f}, {b['z']:7.2f}) rot {b['rotationY']:7.1f}  off drawing {b['off']} m")


if __name__ == '__main__':
    main()
