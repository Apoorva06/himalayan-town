"""Design review: four layouts measured the same way, plus labelled plans and visitor maps.

    python tools/layout/review.py               # plans + all measurements (several minutes)
    python tools/layout/review.py --plans-only  # redraw the plans only

Coordinates are metres in the app's frame: x east, z south (the forest and mountains are at negative z).
Standard library only. Writes SVGs to docs/layout/review/ and prints metrics as Markdown tables.
"""
import heapq
import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'docs' / 'layout' / 'review'
SPEEDS = {'stroll 1.0 m/s': 1.0, 'proposed avatar walk 2.2 m/s': 2.2, 'current avatar 4.5 m/s': 4.5}

# Visitor interest by function, identical for every layout so differences come from geometry only.
INTEREST = {'square': 3.0, 'bazaar': 2.0, 'bonfire': 2.0, 'cafe_intl': 1.5, 'cafe_chai': 1.0, 'cafe_chess': 1.0,
            'cafe_lit': 0.8, 'hall': 0.6, 'garden': 0.6, 'art': 0.5, 'poetry': 0.4, 'gifts': 0.3, 'arrival': 0.5,
            'crafts': 0.6, 'spring': 0.5, 'stars': 0.4, 'trail': 0.6}


def layout(name, nodes, edges, places, buildings=(), zones=(), sights=(), labels=(), notes=()):
    return dict(name=name, nodes=nodes, edges=edges, places=places, buildings=buildings, zones=zones, sights=sights, labels=labels, notes=notes)


# ------------------------------------------------------------------ the current prototype (as built)
# Paths in the app are painted strips; the whole snow field is walkable. Gaps between strips are 'snow' edges.
ORIGINAL = layout(
    'Current prototype',
    nodes={'gate': (0, 50), 'lane_s': (0, 44), 'sq_s': (0, 16), 'sq': (0, 0), 'sq_w': (-16, 1), 'sq_e': (16, 1), 'sq_n': (0, -16),
           'court': (0, -23), 'art': (-26, 1), 'poetry': (-26, -19), 'comm': (-26, -36), 'east_end': (36, 1), 'cafe_j': (25, 1),
           'cafe': (25, -18), 'spring_side': (32, -17), 'spring': (31, -38), 'bonfire': (-22, -53), 'trail_w': (-23, -60),
           'trail_e': (27, -60), 'stars': (29, -56), 'back_w_s': (-17, 41), 'back_w_n': (-17, 15), 'back_e_s': (17, 41), 'back_e_n': (17, 15)},
    edges=[('gate', 'lane_s', 'main'), ('lane_s', 'sq_s', 'main'), ('sq_s', 'sq', 'main'), ('sq', 'sq_w', 'main'), ('sq', 'sq_e', 'main'),
           ('sq', 'sq_n', 'main'), ('sq_n', 'court', 'main'), ('sq_w', 'art', 'main'), ('art', 'poetry', 'main'), ('poetry', 'comm', 'main'),
           ('sq_e', 'cafe_j', 'main'), ('cafe_j', 'east_end', 'main'), ('cafe_j', 'cafe', 'main'), ('cafe_j', 'spring_side', 'snow'),
           ('spring_side', 'spring', 'secondary'), ('comm', 'bonfire', 'snow'), ('bonfire', 'trail_w', 'snow'), ('trail_w', 'trail_e', 'trail'),
           ('trail_e', 'stars', 'snow'), ('back_w_s', 'back_w_n', 'main'), ('back_e_s', 'back_e_n', 'main'),
           ('back_w_n', 'sq', 'snow'), ('back_e_n', 'sq', 'snow'), ('back_w_s', 'lane_s', 'snow'), ('back_e_s', 'lane_s', 'snow')],
    places=[('square', 'sq', 16), ('bazaar', 'lane_s', 8), ('bazaar', 'sq_s', 8), ('bonfire', 'bonfire', 8), ('cafe_intl', 'cafe', 6),
            ('cafe_chess', 'east_end', 5), ('cafe_lit', 'east_end', 5), ('hall', 'comm', 6), ('garden', 'court', 6), ('art', 'art', 5),
            ('poetry', 'poetry', 5), ('arrival', 'gate', 6), ('crafts', 'back_w_n', 6), ('crafts', 'back_e_n', 6), ('spring', 'spring', 6),
            ('stars', 'stars', 5), ('trail', 'trail_w', 6), ('trail', 'trail_e', 6)],
)

# ------------------------------------------------------------------ A: the 41-place plan with minimal improvements
A = layout(
    'A. 41-place plan, minimal improvements',
    nodes={'gate': (0, 50), 'plaza': (0, 45), 'terrace': (0, 40.5), 'cross_w': (-17, 40.5), 'cross_e': (17, 40.5), 'sq_s': (0, 16),
           'sq': (0, 0), 'back_w_n': (-17, 13), 'back_e_n': (17, 13), 'sq_sw': (-12.5, 10.5), 'sq_se': (12.5, 10.5), 'sq_w': (-16, 1),
           'sq_e': (16, 1), 'sq_n': (0, -16), 'court': (0, -22), 'art': (-26, 1), 'poetry': (-26, -19), 'cl_w': (-26, -21),
           'hall': (-26, -36), 'fp': (-24.5, -42), 'bonfire': (-22, -50), 'lt1': (-10, -60), 'lt2': (10, -60), 'stars': (27, -57),
           'steps_top': (29.5, -50), 'spring': (30.5, -40), 'rear': (25, -25.5), 'cafe': (25, -15), 'cafe_j': (25, 1), 'chess': (31, -4),
           'books': (31, 6), 'cl_e': (17, -21), 'nook': (-8, -31), 'up1': (-38, -67), 'up2': (-20, -73), 'up3': (-4, -78),
           'up4': (12, -73), 'up5': (24, -67), 'smallfire': (36, -41), 'chai': (15, -14), 'gift': (-23, 9), 'welcome': (12, 45)},
    edges=[('gate', 'plaza', 'main'), ('plaza', 'terrace', 'main'), ('terrace', 'sq_s', 'main'), ('sq_s', 'sq', 'main'),
           ('terrace', 'cross_w', 'main'), ('terrace', 'cross_e', 'main'), ('cross_w', 'back_w_n', 'main'), ('cross_e', 'back_e_n', 'main'),
           ('back_w_n', 'sq_sw', 'main'), ('back_e_n', 'sq_se', 'main'), ('sq_sw', 'sq', 'main'), ('sq_se', 'sq', 'main'),
           ('sq', 'sq_w', 'main'), ('sq', 'sq_e', 'main'), ('sq', 'sq_n', 'main'), ('sq_n', 'court', 'main'), ('sq_w', 'art', 'main'),
           ('art', 'poetry', 'main'), ('poetry', 'cl_w', 'main'), ('cl_w', 'hall', 'main'), ('cl_w', 'court', 'main'), ('court', 'cl_e', 'main'),
           ('cl_e', 'cafe', 'main'), ('hall', 'fp', 'main'), ('fp', 'bonfire', 'main'), ('bonfire', 'lt1', 'main'), ('lt1', 'lt2', 'main'),
           ('lt2', 'stars', 'main'), ('stars', 'steps_top', 'secondary'), ('steps_top', 'spring', 'secondary'), ('spring', 'rear', 'secondary'),
           ('rear', 'cafe', 'secondary'), ('cafe', 'cafe_j', 'main'), ('cafe_j', 'sq_e', 'main'), ('cafe_j', 'chess', 'main'),
           ('cafe_j', 'books', 'main'), ('court', 'nook', 'secondary'), ('spring', 'smallfire', 'secondary'), ('bonfire', 'up1', 'trail'),
           ('up1', 'up2', 'trail'), ('up2', 'up3', 'trail'), ('up3', 'up4', 'trail'), ('up4', 'up5', 'trail'), ('up5', 'stars', 'trail'),
           ('sq_e', 'chai', 'secondary'), ('back_w_n', 'gift', 'secondary'), ('plaza', 'welcome', 'secondary')],
    places=[('square', 'sq', 16), ('bazaar', 'terrace', 7), ('bazaar', 'sq_s', 8), ('bonfire', 'bonfire', 8), ('cafe_intl', 'cafe', 6),
            ('cafe_chai', 'chai', 5), ('cafe_chess', 'chess', 5), ('cafe_lit', 'books', 5), ('hall', 'hall', 6), ('garden', 'court', 6),
            ('art', 'art', 5), ('poetry', 'poetry', 5), ('gifts', 'gift', 4), ('arrival', 'plaza', 6), ('crafts', 'cross_w', 6),
            ('crafts', 'cross_e', 6), ('spring', 'spring', 6), ('stars', 'stars', 5), ('trail', 'up1', 4), ('trail', 'up2', 4),
            ('trail', 'up3', 4), ('trail', 'up4', 4), ('trail', 'up5', 4), ('trail', 'lt1', 4)],
)

# ------------------------------------------------------------------ B: compact mixed-use village (a mesh of short lanes)
B = layout(
    'B. Compact mixed-use village',
    nodes={'gate': (0, 44), 'entry': (0, 34), 'r_s': (0, 26), 'r_se': (20, 22), 'r_e': (26, 0), 'r_ne': (20, -22), 'r_n': (0, -26),
           'r_nw': (-20, -22), 'r_w': (-26, 0), 'r_sw': (-20, 22), 'sq_s': (0, 11), 'sq': (0, 0), 'sq_n': (0, -11), 'sq_w': (-9, 0),
           'sq_ne': (9, -9), 'sq_se': (9, 9), 'sq_sw': (-9, 9), 'knoll': (-6, -38), 'hall': (-32, -30), 'crafts': (-36, 6),
           'cafe': (18, -16), 'spring': (33, -26), 'stars': (24, -44), 'tr1': (-4, -50), 'tr2': (12, -52), 'view': (38, -2),
           'chai': (-12, 14), 'chess': (12, -12), 'lit': (-14, -12), 'garden': (-14, -16), 'gift': (12, 16), 'art': (-16, -4)},
    edges=[('gate', 'entry', 'main'), ('entry', 'r_s', 'main'), ('r_s', 'sq_s', 'main'), ('sq_s', 'sq', 'main'), ('sq', 'sq_n', 'main'),
           ('sq', 'sq_w', 'main'), ('sq', 'sq_ne', 'main'), ('sq', 'sq_se', 'main'), ('sq', 'sq_sw', 'main'), ('sq_n', 'r_n', 'main'),
           ('sq_w', 'r_w', 'main'), ('sq_ne', 'r_ne', 'main'), ('sq_se', 'r_se', 'main'), ('sq_sw', 'r_sw', 'main'),
           ('r_s', 'r_se', 'main'), ('r_se', 'r_e', 'main'), ('r_e', 'r_ne', 'main'), ('r_ne', 'r_n', 'main'), ('r_n', 'r_nw', 'main'),
           ('r_nw', 'r_w', 'main'), ('r_w', 'r_sw', 'main'), ('r_sw', 'r_s', 'main'), ('r_n', 'knoll', 'main'), ('r_nw', 'hall', 'main'),
           ('r_w', 'crafts', 'main'), ('r_ne', 'cafe', 'secondary'), ('cafe', 'spring', 'secondary'), ('knoll', 'tr1', 'trail'),
           ('tr1', 'tr2', 'trail'), ('tr2', 'stars', 'trail'), ('stars', 'spring', 'trail'), ('spring', 'view', 'trail'), ('view', 'r_e', 'trail'),
           ('sq_sw', 'chai', 'secondary'), ('sq_ne', 'chess', 'secondary'), ('sq_w', 'lit', 'secondary'), ('lit', 'garden', 'secondary'),
           ('sq_se', 'gift', 'secondary'), ('sq_w', 'art', 'secondary')],
    places=[('square', 'sq', 10), ('bazaar', 'sq_sw', 6), ('bazaar', 'sq_se', 6), ('bazaar', 'r_s', 6), ('bonfire', 'knoll', 7),
            ('cafe_intl', 'cafe', 6), ('cafe_chai', 'chai', 5), ('cafe_chess', 'chess', 5), ('cafe_lit', 'lit', 5), ('hall', 'hall', 6),
            ('garden', 'garden', 5), ('art', 'art', 4), ('poetry', 'lit', 4), ('gifts', 'gift', 4), ('arrival', 'entry', 6),
            ('crafts', 'crafts', 7), ('spring', 'spring', 6), ('stars', 'stars', 5), ('trail', 'tr1', 4), ('trail', 'tr2', 4), ('trail', 'view', 4)],
)

# ------------------------------------------------------------------ C: organically unfolding mountain town (recommended)
C = layout(
    'C. Unfolding mountain town',
    nodes={'gate': (0, 52), 'chowk': (0, 44), 'b1': (-1, 34), 'naula': (-2, 24), 'b2': (-1, 17), 'sq_s': (0, 11), 'sq': (0, 0),
           'aangan': (-19, 21), 'sq_sw': (-9, 10), 'sq_w': (-10, -2), 'art': (-19, -1), 'lit': (-19, -12), 'pl2': (-20, -24),
           'hall': (-22, -32), 'sq_n': (-2, -13), 'garden': (-7, -24), 'ul2': (-13, -36), 'bonfire': (-22, -50), 'sq_ne': (8, -13),
           'chess': (13, -15), 'cafe': (20, -22), 'rear': (25, -27), 'spring': (30, -38), 'smallfire': (36, -41), 'stars': (28, -56),
           'lt1': (14, -60), 'lt2': (-6, -58), 'v1': (-34, -64), 'v2': (-20, -71), 'v3': (-4, -76), 'v4': (11, -72), 'v5': (21, -65),
           'chai': (10, 44), 'nook': (-14, -28), 'welcome': (-10, 44), 'gift': (-7, 36)},
    edges=[('gate', 'chowk', 'main'), ('chowk', 'b1', 'main'), ('b1', 'naula', 'main'), ('naula', 'b2', 'main'), ('b2', 'sq_s', 'main'),
           ('sq_s', 'sq', 'main'), ('naula', 'aangan', 'main'), ('aangan', 'sq_sw', 'main'), ('sq_sw', 'sq', 'main'), ('sq', 'sq_w', 'main'),
           ('sq_w', 'art', 'main'), ('art', 'lit', 'main'), ('lit', 'pl2', 'main'), ('pl2', 'hall', 'main'), ('hall', 'bonfire', 'main'),
           ('sq', 'sq_n', 'main'), ('sq_n', 'garden', 'main'), ('garden', 'ul2', 'main'), ('ul2', 'bonfire', 'main'), ('sq', 'sq_ne', 'main'),
           ('sq_ne', 'chess', 'main'), ('chess', 'cafe', 'main'), ('cafe', 'rear', 'secondary'), ('rear', 'spring', 'secondary'),
           ('spring', 'smallfire', 'secondary'), ('spring', 'stars', 'secondary'), ('stars', 'lt1', 'main'), ('lt1', 'lt2', 'main'),
           ('lt2', 'bonfire', 'main'), ('bonfire', 'v1', 'trail'), ('v1', 'v2', 'trail'), ('v2', 'v3', 'trail'), ('v3', 'v4', 'trail'),
           ('v4', 'v5', 'trail'), ('v5', 'stars', 'trail'), ('chowk', 'chai', 'secondary'), ('garden', 'nook', 'secondary'),
           ('chowk', 'welcome', 'secondary'), ('b1', 'gift', 'secondary')],
    places=[('square', 'sq', 10), ('bazaar', 'b1', 5), ('bazaar', 'naula', 6), ('bazaar', 'b2', 5), ('bonfire', 'bonfire', 8),
            ('cafe_intl', 'cafe', 6), ('cafe_chai', 'chai', 5), ('cafe_chess', 'chess', 5), ('cafe_lit', 'lit', 5), ('hall', 'hall', 6),
            ('garden', 'garden', 6), ('art', 'art', 5), ('poetry', 'lit', 4), ('gifts', 'gift', 4), ('arrival', 'chowk', 7),
            ('crafts', 'aangan', 7), ('spring', 'spring', 6), ('stars', 'stars', 5), ('trail', 'v1', 4), ('trail', 'v2', 4),
            ('trail', 'v3', 4), ('trail', 'v4', 4), ('trail', 'v5', 4)],
)
# ------------------------------------------------------------------ C-final: the user's concept with the four review fixes
# Fixes: (1) square about 18-19 m, edged by buildings; (2) a social arrival (host, angithi, benches, a live stall in view);
# (3) the artisan street is the dominant route, the side and scenic lanes are narrower and longer; (4) shops shoulder to shoulder.
# Names and activities follow the user's place plan (Chitthi Ghar, Fortune cabin, The Mountain Table, open-mic hall).
# Existing app positions are reused where they fit: tree, stage, International cafe, spring, small fire, stars, bonfire.
CF_SQUARE = [(-9.5, -1), (-8.5, -7.5), (-4, -10), (4, -10), (8.5, -6.5), (9, 1), (8, 8), (3, 9.5), (-4, 9.5), (-8.5, 7)]
CF = layout(
    'C-final. Your concept + four fixes',
    nodes={'gate': (0, 52), 'chowk': (0, 44), 'welcome': (-8, 45), 'letters': (3.5, 36.5), 'b1': (1, 35), 'naula': (-2, 25),
           'fortune': (-7, 25), 'b2': (1, 17), 'sq_s': (0, 10), 'sq': (0, 0), 'sq_sw': (-7, 7), 'sq_nw': (-7, -8), 'sq_n': (-3, -10),
           'sq_ne': (6, -9), 'art': (-10, -2), 'games': (8.2, 10), 'bend': (8.3, 5.2), 'sl1': (-7, 19.5), 'aangan': (-18, 17), 'sl2': (-14, 9),
           'sc1': (14.5, 42.5), 'view': (23, 27), 'sc3': (20, 4), 'sc4': (21, -8), 'cl': (15, -16), 'cafe': (25, -22), 'rear': (27, -29),
           'spring': (31, -38), 'smallfire': (37, -42), 'stars': (29, -56), 'lt1': (14, -61), 'lt2': (-6, -60), 'wl': (-15, -11),
           'books': (-20, -16), 'hl': (-21, -22), 'hall': (-31, -21.5), 'garden': (-7, -26), 'ul2': (-13, -39), 'bonfire': (-22, -53),
           'v1': (-34, -66), 'v2': (-20, -73), 'v3': (-4, -77), 'v4': (11, -73), 'v5': (21, -66)},
    edges=[('gate', 'chowk', 'main'), ('chowk', 'b1', 'main'), ('b1', 'naula', 'main'), ('naula', 'b2', 'main'), ('b2', 'sq_s', 'main'),
           ('sq_s', 'sq', 'main'), ('chowk', 'welcome', 'secondary'), ('b1', 'letters', 'main'), ('naula', 'fortune', 'main'),
           ('naula', 'sl1', 'secondary'), ('sl1', 'aangan', 'secondary'), ('aangan', 'sl2', 'secondary'), ('sl2', 'sq_sw', 'secondary'),
           ('sq_sw', 'sq', 'main'), ('chowk', 'sc1', 'secondary'), ('sc1', 'view', 'secondary'), ('view', 'sc3', 'secondary'),
           ('sc3', 'bend', 'secondary'), ('bend', 'games', 'secondary'), ('games', 'sq', 'main'), ('sc3', 'sc4', 'secondary'), ('sc4', 'cafe', 'secondary'),
           ('sq', 'art', 'main'), ('sq', 'sq_nw', 'main'), ('sq_nw', 'wl', 'main'), ('wl', 'books', 'main'), ('books', 'hl', 'main'), ('hl', 'hall', 'main'),
           ('hl', 'bonfire', 'main'), ('sq', 'sq_n', 'main'), ('sq_n', 'garden', 'main'), ('garden', 'ul2', 'main'), ('ul2', 'bonfire', 'main'),
           ('sq', 'sq_ne', 'main'), ('sq_ne', 'cl', 'main'), ('cl', 'cafe', 'main'), ('cafe', 'rear', 'secondary'), ('rear', 'spring', 'secondary'),
           ('spring', 'smallfire', 'secondary'), ('spring', 'stars', 'secondary'), ('stars', 'lt1', 'main'), ('lt1', 'lt2', 'main'),
           ('lt2', 'bonfire', 'main'), ('bonfire', 'v1', 'trail'), ('v1', 'v2', 'trail'), ('v2', 'v3', 'trail'), ('v3', 'v4', 'trail'),
           ('v4', 'v5', 'trail'), ('v5', 'stars', 'trail')],
    places=[('square', 'sq', 9), ('bazaar', 'b1', 5), ('bazaar', 'naula', 6), ('bazaar', 'b2', 5), ('bonfire', 'bonfire', 8),
            ('cafe_intl', 'cafe', 6), ('cafe_chai', 'games', 5), ('cafe_chess', 'games', 5), ('cafe_lit', 'letters', 4), ('fortune', 'fortune', 4),
            ('hall', 'hall', 6), ('garden', 'garden', 6), ('art', 'art', 5), ('poetry', 'art', 4), ('books', 'books', 4), ('gifts', 'b2', 4),
            ('arrival', 'chowk', 7), ('crafts', 'aangan', 7), ('spring', 'spring', 6), ('stars', 'stars', 5), ('trail', 'v1', 4), ('trail', 'v2', 4),
            ('trail', 'v3', 4), ('trail', 'v4', 4), ('trail', 'v5', 4)],
)
INTEREST.update({'fortune': 1.0, 'books': 0.4})  # new in C-final only


def polygon_area(poly):
    return abs(sum(x0 * z1 - x1 * z0 for (x0, z0), (x1, z1) in zip(poly, poly[1:] + poly[:1]))) / 2


def inside(poly, x, z):
    hit = False
    for (x0, z0), (x1, z1) in zip(poly, poly[1:] + poly[:1]):
        if (z0 > z) != (z1 > z) and x < x0 + (z - z0) * (x1 - x0) / (z1 - z0):
            hit = not hit
    return hit


LAYOUTS = {'Original': ORIGINAL, 'A': A, 'B': B, 'C': C, 'C-final': CF}
ROUTES = {  # (from, to) in each layout's node names
    'Original': {'arrival to square centre': ('gate', 'sq'), 'square to bonfire': ('sq', 'bonfire'), 'square to main cafe': ('sq', 'cafe'),
                 'square to community hall': ('sq', 'comm')},
    'A': {'arrival to square centre': ('gate', 'sq'), 'square to bonfire': ('sq', 'bonfire'), 'square to main cafe': ('sq', 'cafe'),
          'square to community hall': ('sq', 'hall')},
    'B': {'arrival to square centre': ('gate', 'sq'), 'square to bonfire': ('sq', 'knoll'), 'square to main cafe': ('sq', 'cafe'),
          'square to community hall': ('sq', 'hall')},
    'C': {'arrival to square centre': ('gate', 'sq'), 'square to bonfire': ('sq', 'bonfire'), 'square to main cafe': ('sq', 'cafe'),
          'square to community hall': ('sq', 'hall')},
    'C-final': {'arrival to square centre': ('gate', 'sq'), 'square to bonfire': ('sq', 'bonfire'), 'square to main cafe': ('sq', 'cafe'),
                'square to community hall': ('sq', 'hall')},
}
SQUARE_AREA = {'Original': math.pi * 16 ** 2, 'A': math.pi * 16 ** 2, 'B': 18 * 22, 'C': 18 * 22, 'C-final': polygon_area(CF_SQUARE)}
IN_SQUARE = {'Original': lambda x, z: x * x + z * z <= 256, 'A': lambda x, z: x * x + z * z <= 256,
             'B': lambda x, z: abs(x) <= 9 and abs(z) <= 11, 'C': lambda x, z: abs(x) <= 9 and abs(z) <= 11,
             'C-final': lambda x, z: inside(CF_SQUARE, x, z)}
ALLOWED_ENDS = {'gate', 'nook', 'welcome', 'gift', 'chai', 'chess', 'books', 'smallfire', 'view', 'lit', 'garden', 'art', 'crafts', 'hall', 'cafe',
                'letters', 'fortune'}


def graph(lay, kinds):
    adj = {}
    for a, b, kind in lay['edges']:
        if kind in kinds:
            d = math.dist(lay['nodes'][a], lay['nodes'][b])
            adj.setdefault(a, []).append((b, d))
            adj.setdefault(b, []).append((a, d))
    return adj


def shortest(adj, start, goal):
    best, queue = {start: 0.0}, [(0.0, start)]
    while queue:
        d, n = heapq.heappop(queue)
        if n == goal:
            return d
        if d > best.get(n, 1e9):
            continue
        for m, w in adj.get(n, []):
            if d + w < best.get(m, 1e9):
                best[m] = d + w
                heapq.heappush(queue, (d + w, m))
    return None


def edge_samples(lay, kinds, step=2.0):
    pts = []
    for a, b, kind in lay['edges']:
        if kind not in kinds:
            continue
        (x0, z0), (x1, z1) = lay['nodes'][a], lay['nodes'][b]
        n = max(1, int(math.dist((x0, z0), (x1, z1)) / step))
        pts += [(x0 + (x1 - x0) * (i + 0.5) / n, z0 + (z1 - z0) * (i + 0.5) / n) for i in range(n)]
    return pts


def metrics(key):
    lay = LAYOUTS[key]
    walk = ('main', 'secondary', 'snow')
    adj = graph(lay, walk + ('trail',))
    core = graph(lay, ('main', 'secondary'))
    length = {k: sum(math.dist(lay['nodes'][a], lay['nodes'][b]) for a, b, kind in lay['edges'] if kind == k) for k in ('main', 'secondary', 'snow', 'trail')}
    degree = {n: len(v) for n, v in core.items()}
    junctions = sum(1 for d in degree.values() if d >= 3)
    dead = sorted(n for n, d in degree.items() if d == 1 and n not in ALLOWED_ENDS)
    place_pts = [lay['nodes'][n] for f, n, r in lay['places'] if INTEREST[f] >= 0.4]
    samples = edge_samples(lay, ('main', 'secondary'))
    inactive = sum(1 for p in samples if min(math.dist(p, q) for q in place_pts) > 20) / max(len(samples), 1)
    core_pts = [lay['nodes'][n] for f, n, r in lay['places'] if f not in ('trail', 'stars')]
    xs, zs = [p[0] for p in core_pts], [p[1] for p in core_pts]
    routes = {name: shortest(adj, a, b) for name, (a, b) in ROUTES[key].items()}
    return dict(length=length, junctions=junctions, dead=dead, inactive=inactive, extent=(max(xs) - min(xs), max(zs) - min(zs)),
                routes=routes, places=len({n for f, n, r in lay['places']}))


def simulate(key, visitors, event=False, trials=1500, seed=7):
    """Average number of other visitors within 25 m and 50 m, ignoring walls; share with nobody within 25 m."""
    lay = LAYOUTS[key]
    rng = random.Random(seed)
    places = [(lay['nodes'][n], r, INTEREST[f], f) for f, n, r in lay['places']]
    by_function = {}
    for p in places:
        by_function.setdefault(p[3], []).append(p)
    # the same total interest per function, shared between that function's spots
    weighted = [(pos, r, w / len(by_function[f])) for f, spots in by_function.items() for pos, r, w, _ in spots]
    total = sum(w for _, _, w in weighted)
    samples = edge_samples(lay, ('main', 'secondary'))
    square = lay['nodes']['sq']
    near25 = near50 = alone = in_square = arrival_view = 0
    gate = lay['nodes']['gate']
    for _ in range(trials):
        people = []
        for _ in range(visitors):
            u = rng.random()
            if event and u < 0.65:
                r = math.sqrt(rng.random()) * min(10, SQUARE_AREA[key] ** 0.5 / 2)
                a = rng.random() * math.tau
                people.append((square[0] + r * math.cos(a), square[1] + r * math.sin(a)))
            elif u < (0.65 if event else 0) + 0.25 * (0.35 if event else 1):
                people.append(rng.choice(samples))
            else:
                pick, acc = rng.random() * total, 0.0
                for pos, r, w in weighted:
                    acc += w
                    if acc >= pick:
                        break
                rr, a = math.sqrt(rng.random()) * r, rng.random() * math.tau
                people.append((pos[0] + rr * math.cos(a), pos[1] + rr * math.sin(a)))
        in_square += sum(1 for p in people if IN_SQUARE[key](*p))
        # what a new arrival sees: other visitors within 60 m, in front of the gate (towards the town)
        arrival_view += sum(1 for p in people if math.dist(p, gate) <= 60 and p[1] < gate[1])
        for i, p in enumerate(people):
            d = [math.dist(p, q) for j, q in enumerate(people) if j != i]
            n25 = sum(1 for v in d if v <= 25)
            near25 += n25
            near50 += sum(1 for v in d if v <= 50)
            alone += n25 == 0
    n = trials * visitors
    return near25 / n, near50 / n, alone / n, in_square / trials, arrival_view / trials


# ------------------------------------------------------------------ drawing
S, M = 6.2, 30
X0, X1, Z0, Z1 = -60, 60, -84, 64
COL = {'main': '#dcc196', 'secondary': '#e8d8b8', 'trail': '#7b5a36', 'snow': '#bbbbbb'}
ZONE = {'active': ('#f29c4b', 0.22), 'intimate': ('#e6c34a', 0.22), 'quiet': ('#7fb0e0', 0.26)}


def px(x, z):
    return M + (x - X0) * S, M + 34 + (z - Z0) * S


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def draw_plan(key, title, legend, visitor=False):
    lay = LAYOUTS[key]
    w_map = (X1 - X0) * S + 2 * M
    h = (Z1 - Z0) * S + 2 * M + 40
    w = w_map + (0 if visitor else 470)
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.0f}" height="{h:.0f}" viewBox="0 0 {w:.0f} {h:.0f}" font-family="Segoe UI, Arial, sans-serif">',
         '<defs><pattern id="tr" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#d3dfcb"/>'
         '<path d="M5 14 l4 -8 l4 8 z M13 19 l3 -7 l3 7 z" fill="#8fab88"/></pattern>'
         '<marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#8a2b8f"/></marker></defs>',
         f'<rect width="{w:.0f}" height="{h:.0f}" fill="#f6f1e7"/>',
         f'<text x="{M}" y="26" font-size="20" font-weight="700" fill="#2b2140">{esc(title)}</text>']
    a, b = px(-62, -82), px(62, 62)
    o.append(f'<rect x="{a[0]:.1f}" y="{a[1]:.1f}" width="{b[0] - a[0]:.1f}" height="{b[1] - a[1]:.1f}" fill="url(#tr)"/>')
    top = px(-62, -84)
    o.append(f'<rect x="{top[0]:.1f}" y="{top[1]:.1f}" width="{b[0] - a[0]:.1f}" height="{2 * S:.1f}" fill="#bcc3d2"/>')
    for poly in lay.get('ground', []):
        d = ' '.join(f'{"M" if i == 0 else "L"}{px(*p)[0]:.1f},{px(*p)[1]:.1f}' for i, p in enumerate(poly)) + ' Z'
        o.append(f'<path d="{d}" fill="#ece4d3"/>')
    if not visitor:
        o += lay.get('svg_under', [])
        for kind, x, z, r in lay['zones']:
            c, alpha = ZONE[kind]
            cx, cz = px(x, z)
            o.append(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{r * S:.1f}" fill="{c}" fill-opacity="{alpha}"/>')
    for a, bnode, kind in lay['edges']:
        hidden = lay.get('hidden_nodes', set())
        if visitor and (kind != 'main' or a in hidden or bnode in hidden):
            continue
        (x0, z0), (x1, z1) = px(*lay['nodes'][a]), px(*lay['nodes'][bnode])
        if kind == 'trail':
            o.append(f'<line x1="{x0:.1f}" y1="{z0:.1f}" x2="{x1:.1f}" y2="{z1:.1f}" stroke="#f0e2c4" stroke-width="10" stroke-linecap="round"/>'
                     f'<line x1="{x0:.1f}" y1="{z0:.1f}" x2="{x1:.1f}" y2="{z1:.1f}" stroke="{COL[kind]}" stroke-width="2.4" stroke-dasharray="8 6"/>')
        elif kind == 'snow':
            o.append(f'<line x1="{x0:.1f}" y1="{z0:.1f}" x2="{x1:.1f}" y2="{z1:.1f}" stroke="#9a9a9a" stroke-width="2" stroke-dasharray="3 5"/>')
        else:
            width = (3.2 if kind == 'main' else 1.8) * S
            o.append(f'<line x1="{x0:.1f}" y1="{z0:.1f}" x2="{x1:.1f}" y2="{z1:.1f}" stroke="#a9875d" stroke-width="{width + 3:.1f}" stroke-linecap="round"/>'
                     f'<line x1="{x0:.1f}" y1="{z0:.1f}" x2="{x1:.1f}" y2="{z1:.1f}" stroke="{COL[kind]}" stroke-width="{width:.1f}" stroke-linecap="round"/>')
    for fill, poly in lay.get('plazas', []):
        d = ' '.join(f'{"M" if i == 0 else "L"}{px(*p)[0]:.1f},{px(*p)[1]:.1f}' for i, p in enumerate(poly)) + ' Z'
        o.append(f'<path d="{d}" fill="{fill}" stroke="#b49a72" stroke-width="1.5"/>')
    for area in lay.get('areas', []):
        name, x, z, sx, sz, fill = area
        if visitor and name in lay.get('hidden_areas', ('spring', 'stars')):
            continue
        a0 = px(x - sx / 2, z - sz / 2)
        o.append(f'<rect x="{a0[0]:.1f}" y="{a0[1]:.1f}" width="{sx * S:.1f}" height="{sz * S:.1f}" rx="{min(sx, sz) * S / 4:.1f}" fill="{fill}" stroke="#b49a72"/>')
    if 'tree' in lay:
        tx, tz = px(*lay['tree'])
        o.append(f'<circle cx="{tx:.1f}" cy="{tz:.1f}" r="{3.6 * S:.1f}" fill="#2f6b45" stroke="#1d4a2e" stroke-width="2"/><path d="M{tx:.1f},{tz - 12:.1f} l4,8 l-8,0 z" fill="#ffe08a"/>')
    for fx, fz in lay.get('fires', [])[:1] if visitor else lay.get('fires', []):
        cx, cz = px(fx, fz)
        o.append(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{1.4 * S:.1f}" fill="#f08a2a" stroke="#a34d0c" stroke-width="1.5"/>')
    if not visitor:
        for bx, bz, bw, bd in lay.get('reserved', []):
            a0 = px(bx - bw / 2, bz - bd / 2)
            o.append(f'<rect x="{a0[0]:.1f}" y="{a0[1]:.1f}" width="{bw * S:.1f}" height="{bd * S:.1f}" fill="#fffaf0" fill-opacity="0.7" stroke="#7a5236" stroke-width="1.5" stroke-dasharray="5 4"/>')
        for bx, bz, bw, bd, fill in lay['buildings']:
            a0 = px(bx - bw / 2, bz - bd / 2)
            o.append(f'<rect x="{a0[0]:.1f}" y="{a0[1]:.1f}" width="{bw * S:.1f}" height="{bd * S:.1f}" fill="{fill}" stroke="#3b2414"/>')
        for sight in lay['sights']:
            (x0, z0), (x1, z1), text = sight[:3]
            p0, p1 = px(x0, z0), px(x1, z1)
            tx, tz = px(*sight[3]) if len(sight) > 3 else ((p0[0] + p1[0]) / 2 + 6, (p0[1] + p1[1]) / 2)
            o.append(f'<line x1="{p0[0]:.1f}" y1="{p0[1]:.1f}" x2="{p1[0]:.1f}" y2="{p1[1]:.1f}" stroke="#8a2b8f" stroke-width="2" stroke-dasharray="2 4" marker-end="url(#ar)"/>'
                     f'<text x="{tx:.1f}" y="{tz:.1f}" font-size="11" fill="#8a2b8f">{esc(text)}</text>')
    if not visitor:
        o += lay.get('svg_over', [])
    for item in lay['labels']:
        n, x, z, text, show_visitor = item
        cx, cz = px(x, z)
        if visitor:
            if show_visitor:
                left = len(show_visitor) > 2 and show_visitor[2] == 'left'
                anchor = ' text-anchor="end"' if left else ''
                o.append(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="15" fill="#2b2140"/><text x="{cx:.1f}" y="{cz + 5:.1f}" font-size="14" font-weight="700" fill="#fff" text-anchor="middle">{show_visitor[0]}</text>'
                         f'<text x="{cx - 20 if left else cx + 20:.1f}" y="{cz + 5:.1f}" font-size="15" font-weight="700" fill="#2b2140" stroke="#f6f1e7" stroke-width="4" paint-order="stroke"{anchor}>{esc(show_visitor[1])}</text>')
            continue
        o.append(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="10" fill="#fff" stroke="#2b2140" stroke-width="2"/><text x="{cx:.1f}" y="{cz + 4:.1f}" font-size="11" font-weight="700" text-anchor="middle">{n}</text>')
    if visitor:
        gx, gz = px(*lay['nodes']['gate'])
        o.append(f'<text x="{gx:.1f}" y="{gz + 26:.1f}" font-size="14" font-weight="700" text-anchor="middle" fill="#b0451f">You arrive here</text>')
        o.append(f'<text x="{M}" y="{h - 12:.0f}" font-size="13" fill="#444">Visitor map: main routes and named places only. Hidden places appear once discovered. "Return to the square" is always one tap away.</text>')
    else:
        lx, y = w_map + 6, 60
        o.append(f'<text x="{lx}" y="{y}" font-size="14" font-weight="700">Key</text>')
        y += 18
        for kind, label in (('active', 'Lively: music, chatter, crowds'), ('intimate', 'Intimate: cafes, small groups'), ('quiet', 'Quiet: no stage music')):
            c, alpha = ZONE[kind]
            o.append(f'<circle cx="{lx + 8}" cy="{y - 4}" r="7" fill="{c}" fill-opacity="{alpha * 2}"/><text x="{lx + 22}" y="{y}" font-size="12">{label}</text>')
            y += 16
        o.append(f'<line x1="{lx}" y1="{y - 4}" x2="{lx + 16}" y2="{y - 4}" stroke="#8a2b8f" stroke-width="2" stroke-dasharray="2 4"/><text x="{lx + 22}" y="{y}" font-size="12">Key sightline</text>')
        y += 16
        o.append(f'<line x1="{lx}" y1="{y - 4}" x2="{lx + 16}" y2="{y - 4}" stroke="#7b5a36" stroke-width="2.4" stroke-dasharray="8 6"/><text x="{lx + 22}" y="{y}" font-size="12">Optional forest trail</text>')
        y += 16
        for fill, label, dashed in lay.get('swatches', []):
            style = 'fill="#fffaf0" stroke="#7a5236" stroke-dasharray="4 3"' if dashed else f'fill="{fill}" stroke="#3b2414"'
            o.append(f'<rect x="{lx + 2}" y="{y - 11}" width="12" height="10" {style}/><text x="{lx + 22}" y="{y}" font-size="12">{esc(label)}</text>')
            y += 16
        y += 6
        for line in legend:
            bold = ' font-weight="700"' if line.startswith('#') else ''
            o.append(f'<text x="{lx}" y="{y}" font-size="11.6"{bold}>{esc(line.lstrip("#"))}</text>')
            y += 15
        for line in lay['notes']:
            o.append(f'<text x="{lx}" y="{y}" font-size="11" fill="#555">{esc(line)}</text>')
            y += 14
    sx, sz = px(-56, 60)
    o.append(f'<rect x="{sx:.1f}" y="{sz - 5:.1f}" width="{20 * S:.1f}" height="5" fill="#333"/><text x="{sx:.1f}" y="{sz + 11:.1f}" font-size="11">0 — 20 m (9 s at 2.2 m/s)</text>')
    n0 = px(52, -40)
    o.append(f'<text x="{n0[0]:.1f}" y="{n0[1]:.1f}" font-size="15" font-weight="700" text-anchor="middle">N ↑</text>')
    o.append('</svg>')
    return '\n'.join(o)


BUILDING = '#7a5236'
CAFE = '#b5562a'
HALL = '#8d5a9e'
LIVE = '#c8322b'
CART = '#e8b22e'


def decorate():
    """Footprints, zones, sightlines and labels for drawing B and C (A uses master_layout.py)."""
    C.update(
        hidden_nodes={'spring', 'stars', 'lt1', 'lt2', 'rear', 'smallfire', 'nook'},
        tree=(-5, -5), fires=[(-22, -50), (36, -41)],
        ground=[[(-30, 60), (30, 60), (34, 30), (34, -30), (40, -46), (12, -66), (-30, -60), (-34, -24), (-32, 10)]],
        areas=[('square', 0, 0, 18, 22, '#e2cfaa'), ('chowk', 0, 44, 16, 10, '#e6d6b6'), ('naula pocket', -2, 24, 13, 9, '#e6d6b6'),
               ('aangan', -19, 21, 12, 10, '#e6d6b6'), ('garden', -7, -24, 11, 9, '#d5e6c8'), ('bonfire', -22, -50, 16, 14, '#e6d7b7'),
               ('stars', 28, -56, 11, 9, '#e6d7b7'), ('spring', 30, -38, 9, 8, '#9cc6dc'), ('hall court', -22, -32, 6, 6, '#e6d6b6')],
        buildings=[(-10.5, 44, 5, 6, BUILDING), (10.5, 44, 5, 6, CAFE), (-7, 37, 4, 5, BUILDING), (7, 37, 4, 5, BUILDING),
                   (-7, 31, 4, 5, BUILDING), (7, 31, 4, 5, BUILDING), (7.5, 23.5, 4, 5, BUILDING), (-7, 17.5, 4, 5, BUILDING), (7, 17.5, 4, 5, BUILDING),
                   (-26, 21, 5, 6, BUILDING), (-19, 28, 6, 4, BUILDING), (-15, 15, 5, 4, BUILDING), (13, -3, 5, 8, '#5c3a22'),
                   (15, -16, 6, 5, CAFE), (21, -23, 9, 7, CAFE), (-24, 1, 5, 7, BUILDING), (-25, -12, 6, 7, CAFE), (-30, -33, 9, 12, HALL),
                   (-14, -29, 3, 3, BUILDING), (11, -72, 4, 4, BUILDING)],
        zones=[('active', 0, 0, 20), ('active', 0, 30, 17), ('active', -22, -50, 11), ('intimate', -21, -8, 11), ('intimate', 21, -20, 9),
               ('intimate', -19, 21, 9), ('quiet', 31, -40, 9), ('quiet', 28, -56, 8), ('quiet', -8, -26, 7)],
        sights=[((0, 48), (-4, -2), 'tree visible on arrival'), ((-20, -46), (-2, 6), 'bonfire looks down on the square'),
                ((24, -22), (44, -18), 'cafe terrace: valley view')],
        labels=[(1, 0, 52, 'Gate + skippable portal', ('1', 'Entrance')), (2, -2, 44, 'Arrival chowk: welcome host', None),
                (3, -2, 24, 'Naula pocket: water spout, seats, demos', ('2', 'Bazaar')), (4, 10.5, 44, 'Chai & cards cafe (on arrival)', None),
                (5, -19, 21, "Artisans' courtyard (studios)", None), (6, 0, 0, 'Town square: tree, stage', ('3', 'Town square')),
                (7, 15, -16, 'Chess & carrom cafe (on the square)', None), (8, -24, 1, 'Art studio', ('4', "Poets' lane")),
                (9, -25, -12, 'Literary cafe & bookshop', None), (10, -30, -33, 'Kashmiri community hall +4 m', ('5', 'Community hall')),
                (11, -7, -24, 'Harsingar garden (+ hidden nook)', None), (12, -22, -50, 'Main bonfire +5 m', ('6', 'Bonfire')),
                (13, 21, -23, 'International cafe + terrace', ('7', 'International cafe')), (14, 30, -38, 'Hidden spring + small fire', None),
                (15, 28, -56, 'Stargazing terrace +8 m', None), (16, -20, -71, 'Forest trail discoveries', None)],
        notes=['Elevations relative to the gate (0 m): square +1.8,', 'cafe +2.5, spring +1.5 (hollow), hall +3.8,', 'bonfire +5, stars +8, trail up to +9.'],
    )
    B.update(
        hidden_nodes={'spring', 'stars', 'tr1', 'tr2', 'view'},
        tree=(-4, -4), fires=[(-6, -38)],
        ground=[[(-40, 46), (40, 46), (40, -32), (30, -50), (-14, -48), (-40, -36)]],
        areas=[('square', 0, 0, 18, 22, '#e2cfaa'), ('entry court', 0, 34, 12, 8, '#e6d6b6'), ('knoll', -6, -38, 12, 10, '#e6d7b7'),
               ('crafts court', -36, 6, 10, 12, '#e6d6b6'), ('garden', -14, -16, 7, 6, '#d5e6c8'), ('spring', 33, -26, 8, 7, '#9cc6dc'),
               ('stars', 24, -44, 9, 7, '#e6d7b7')],
        buildings=[(-14, 18, 10, 7, BUILDING), (14, 18, 10, 7, BUILDING), (-12, 14, 5, 4, CAFE), (12, 16, 4, 4, BUILDING),
                   (-15, -5, 8, 6, BUILDING), (-16, -11, 6, 4, CAFE), (12, -12, 5, 4, CAFE), (16, -18, 8, 6, CAFE), (11, -3, 4, 8, '#5c3a22'),
                   (-32, -30, 10, 8, HALL), (-40, 6, 4, 10, BUILDING), (-20, 30, 8, 5, BUILDING), (20, 30, 8, 5, BUILDING),
                   (-30, 14, 5, 10, BUILDING), (30, 14, 5, 10, BUILDING), (-30, -12, 5, 10, BUILDING), (30, -8, 5, 10, BUILDING)],
        zones=[('active', 0, 0, 20), ('active', 0, 28, 12), ('active', -6, -38, 10), ('intimate', -15, -12, 9), ('intimate', 15, -15, 9),
               ('quiet', 33, -26, 7), ('quiet', 24, -44, 7)],
        sights=[((0, 40), (-4, -2), 'tree through the entry lane'), ((-6, -34), (0, 4), 'knoll over the square')],
        labels=[(1, 0, 44, 'Gate + portal', ('1', 'Entrance')), (2, 0, 34, 'Entry court', None), (3, 0, 0, 'Square: tree, stage', ('2', 'Town square')),
                (4, -14, 20, 'SW block: craft shops + chai & cards cafe', ('3', 'Market lanes')), (5, 14, 20, 'SE block: craft shops, gifts', None),
                (6, -15, -9, 'NW block: art, poetry, literary cafe', None), (7, 15, -15, 'NE block: chess cafe, International cafe', ('4', 'Cafes')),
                (8, -6, -38, 'Bonfire knoll +4 m', ('5', 'Bonfire')), (9, -32, -30, 'Kashmiri community hall', ('6', 'Community hall')),
                (10, -36, 6, 'Craft workshops court', None), (11, 33, -26, 'Spring (below the cafe terrace)', None),
                (12, 24, -44, 'Stargazing knoll', None), (13, 4, -52, 'Perimeter forest trail', None)],
        notes=['A ring lane with radial lanes: 8 ring junctions.', 'Every place within about 40 m of the square.'],
    )
    CF.update(
        hidden_nodes={'spring', 'rear', 'smallfire'}, hidden_areas=('spring', 'aangan', 'viewpoint', 'cafe balcony', 'hall court'),
        tree=(-5, -5), fires=[(-22, -53), (37, -42), (3, 46.5)],
        ground=[[(-30, 60), (30, 60), (34, 30), (34, -30), (42, -46), (12, -68), (-30, -62), (-48, -40), (-48, -22), (-34, -12), (-32, 10)]],
        plazas=[('#e2cfaa', CF_SQUARE)],
        areas=[('welcome garden', 0, 45, 18, 9, '#d5e6c8'), ('naula pocket', -2, 25, 11, 8, '#e6d6b6'), ('aangan', -19, 18, 11, 9, '#e6d6b6'),
               ('garden', -7, -26, 11, 9, '#d5e6c8'), ('bonfire', -22, -53, 16, 14, '#e6d7b7'), ('stars', 29, -56, 11, 9, '#e6d7b7'),
               ('spring', 31, -38, 9, 8, '#9cc6dc'), ('hall court', -31, -28.3, 15, 13.6, '#e6d6b6'), ('cafe balcony', 32.3, -18.55, 2.6, 8.5, '#d9c39b'),
               ('viewpoint', 25, 27, 5, 5, '#e6d6b6')],
        buildings=[(-9, 45, 4, 4, BUILDING),                                   # welcome host's house
                   (8.65, 37.2, 8.8, 6.4, LIVE), (-10.5, 24.5, 5, 6, LIVE),       # Chitthi Ghar, Fortune cabin
                   (-6, 36.5, 4, 5, BUILDING), (-6.5, 31, 4, 4.5, BUILDING), (-6, 16.5, 4, 5, BUILDING),     # craft shops, west row
                   (6.5, 30.5, 4, 5, BUILDING), (7.5, 24, 4, 5, BUILDING), (6.5, 16.5, 4, 5, BUILDING),      # craft shops, east row
                   (13, -3, 5, 8, '#5c3a22'), (14, 10, 9, 7, CAFE), (-13, -2, 6, 7, BUILDING),             # stage, The Mountain Table, art studio
                   (2, -13.5, 6, 4, BUILDING), (-10, -14, 4, 4, BUILDING),                                  # north edge of the square
                   (-24, -16, 6, 6, BUILDING), (-31, -39.8, 15, 9.4, HALL), (25, -22, 12, 9, CAFE), (11, -73, 4, 4, BUILDING),
                   (6.5, 44.5, 2, 1.5, CART), (1.5, 22.5, 1.5, 1.5, CART), (-4.5, 7.5, 1.5, 1.5, CART)],  # Town Life carts: chai, chestnuts, balloons
        reserved=[(-25, 18, 5, 6), (-19, 24.5, 6, 4), (14, 24, 5, 5), (-15, -25, 5, 5)],
        swatches=[(BUILDING, 'Building (shops: lit, "Opening soon")', False), (LIVE, 'Live stall (staffed at events)', False),
                  (CAFE, 'Cafe', False), (HALL, 'Kashmiri hall', False), (CART, 'Town Life cart (spot reserved, built at the end)', False),
                  ('#2f5d3f', 'Existing tree (from the app)', False), ('#d23a2a', 'Existing tree in the way', False),
                  ('#c98a3a', 'Planned chinar', False), ('#5f9e5a', 'Planned spring screen (cafe design)', False),
                  ('#6fa8cf', 'Stream + footbridge (cafe design)', False), ('#9c7b52', 'Contour every 1 m; +n = m above the gate', False),
                  (None, 'Reserved plot for future places', True)],
        zones=[('active', 0, 0, 16), ('active', 0, 29, 14), ('active', -22, -53, 11), ('intimate', 0, 45, 9), ('intimate', 13, 9, 7),
               ('intimate', -17, -8, 9), ('intimate', 25, -21, 9), ('quiet', 31, -40, 9), ('quiet', 29, -56, 8), ('quiet', -7, -26, 7),
               ('quiet', -23, -16, 5)],
        sights=[((0, 49), (-4.5, -2), 'tree visible from the portal', (8, 50)), ((-20, -49), (-2, -8), 'bonfire glow above the roofs', (-12, -45)),
                ((31, -20), (46, -16), 'valley view'), ((26, 27), (44, 31), 'valley view')],
        labels=[(1, 0, 52, 'Arrival portal (skippable)', ('1', 'Arrival')),
                (2, -3, 44.5, 'Welcome garden: host, map, shawl colours; angithi + benches', ('2', 'Welcome garden')),
                (3, 8.65, 37.2, 'Chitthi Ghar: 8.8 x 6.4 m letter house, red post box (live)', ('3', 'Chitthi Ghar')),
                (4, -10.5, 24.5, 'Fortune cabin: tarot + astrology "for fun", queue outside', ('4', 'Fortune cabin')),
                (5, 7.5, 24, 'Artisan street: 6 craft shops, lit, "Opening soon" + Notify me', None),
                (6, 1, 2.5, 'Christmas square: tree, nightly lighting, clock chime', ('5', 'Christmas square')),
                (7, 13, -3, 'Main stage: scheduled performances', None),
                (8, 14, 10, 'The Mountain Table Khel Khilona: 9 x 7 m, porch to the square', ('6', 'The Mountain Table Khel Khilona')),
                (9, -13, -2, 'Art studio: shared canvas, art & poetry', ('7', 'Art studio', 'left')),
                (10, -24, -16, 'Bookshop & reading room (quiet)', ('8', 'Bookshop')),
                (11, -31, -36, 'Kashmiri hall + kahwa forecourt (15 x 23 m, entered from the south): open mic', ('9', 'Kashmiri hall')),
                (12, -7, -26, 'Harsingar garden: quiet storytelling', ('10', 'Harsingar garden')),
                (13, -22, -53, 'Forest bonfire (+5 m): group singing', ('11', 'Forest bonfire')),
                (14, 25, -22, 'International cafe 12 x 9 m + stream balcony', ('12', 'International cafe')),
                (15, 31, -38, 'Secret spring + small fire (hidden)', None),
                (16, 27, -56, 'Stargazing terrace: nakshatra names (+8 m)', ('13', 'Stargazing terrace')),
                (17, -20, -73, 'Hidden scenic trail: five discoveries', None),
                (18, -19, 18, "Side lane + artisans' courtyard", None),
                (19, 23, 27, 'Scenic lane: valley viewpoint', None),
                (20, 9, 46.5, 'Town Life: chai stall by the angithi', None), (21, 2, 20, 'Town Life: chestnut seller', None),
                (22, -7, 4.5, 'Town Life: balloon cart at the street mouth', None)],
        notes=['Elevations relative to the gate (0 m): square +1.8,', 'cafe +2.5, spring +1.5 (hollow), hall +3.8,', 'bonfire +5, stars +8, trail up to +9.',
               'Side and scenic lanes: narrower, dimmer, longer;', 'the artisan street is the obvious way in.'],
    )


def legend_a():
    return ['#A keeps the 41-place master plan and adds:', '- literary cafe + quiet reading in the hidden nook',
            '- "always open" vs "event" places marked', '- standing-table pockets along the lane', '- avatar walk 2.2 m/s, run 4.5 m/s',
            '(plan: docs/layout/review/A-plan.png)']



# ------------------------------------------------------------------ C-final terrain and trees
# Heights in metres above the gate (the datum the cafe designs use). TECHNICAL_SPEC 5.1 uses the square as 0: subtract 1.8.
# Each anchor is (x, z, height, flat radius): the ground is flat within the radius and blends between anchors (inverse distance).
HEIGHTS = [
    (0, 52, 0.0, 5), (0, 44, 0.3, 7), (1, 35, 0.6, 3), (-2, 25, 1.0, 5), (1, 17, 1.4, 3), (0, 0, 1.8, 9.5), (14, 10, 1.8, 5.5),
    (13, -3, 1.8, 4), (-13, -2, 2.0, 4), (-18, 17, 1.3, 5), (25, 27, 1.0, 3), (21, -8, 2.2, 2), (15, -16, 2.2, 2), (25, -22, 2.5, 7),
    (31, -38, 1.5, 4), (37, -42, 1.6, 3), (-15, -11, 2.2, 2), (-22, -16, 2.6, 4), (-31, -33, 3.8, 8), (-7, -26, 3.0, 5),
    (-13, -39, 4.0, 2), (-22, -53, 5.0, 8), (-6, -60, 6.0, 2), (14, -61, 7.0, 2), (29, -56, 8.0, 5), (-34, -66, 7.0, 2),
    (-20, -73, 8.5, 2), (-4, -77, 9.0, 2), (11, -73, 9.0, 2), (21, -66, 8.5, 2),
    # surroundings: mountains rise to the north, the valley falls away to the east and south
    (-58, -82, 13, 0), (0, -86, 12, 0), (58, -82, 13, 0), (-58, 0, 3, 0), (58, 0, -3, 0), (58, -40, 0, 0), (58, 40, -3, 0),
    (-58, 62, -1, 0), (0, 64, -1, 0), (58, 62, -2, 0)]


def height_at(x, z):
    num = den = 0.0
    for hx, hz, h, r in HEIGHTS:
        d = max(math.hypot(x - hx, z - hz) - r, 0.0)
        if d < 1e-6:
            return h
        w = 1 / d ** 2
        num, den = num + w * h, den + w
    return num / den


def route_gradients(lay, kinds=('main',)):
    """Average grade of each path between its two places. The app's terrain grades path corridors evenly (TECHNICAL_SPEC 5.1);
    the contour model here is only a drawing aid and bunches the climb between flat places."""
    out = []
    for a, b, kind in lay['edges']:
        if kind in kinds:
            length = math.dist(lay['nodes'][a], lay['nodes'][b])
            out.append((a, b, kind, length, abs(height_at(*lay['nodes'][a]) - height_at(*lay['nodes'][b])) / length))
    return out


def app_trees():
    """The town's existing trees, reproduced from src/world/config/trees.ts (same seeded generator)."""
    s = 42

    def r():
        nonlocal s
        s = (s * 16807) % 2147483647
        return (s - 1) / 2147483646

    def clear(x, z, cx, cz, rad):
        return (x - cx) ** 2 + (z - cz) ** 2 < rad * rad

    out, i = [], 0
    while i < 700 and len(out) < 170:
        i += 1
        x = (r() - 0.5) * 150
        z = -95 + r() * 165
        in_town = abs(x) < 38 and -46 < z < 54
        if in_town or clear(x, z, -22, -53, 10) or clear(x, z, 31, -38, 8) or clear(x, z, 37, -42, 5) or clear(x, z, 29, -56, 7):
            continue
        if abs(z + 60) < 2.5 and -24 < x < 32:
            continue
        if abs(x - 32) < 3 and -40 < z < -16:
            continue
        if abs(x + 25) < 3 and -50 < z < -30:
            continue
        if abs(x - 30) < 3.5 and -60 < z < -36:
            continue
        if -26 < x < -6 and -64 < z < -48:
            continue
        out.append((x, z, 0.8 + r() * 0.7))
    return out


def seg_dist(p, a, b):
    (qx, qz), (ax, az), (bx, bz) = p, a, b
    dx, dz = bx - ax, bz - az
    t = max(0.0, min(1.0, ((qx - ax) * dx + (qz - az) * dz) / (dx * dx + dz * dz or 1)))
    return math.hypot(qx - ax - t * dx, qz - az - t * dz)


TRUNK_CLEAR = 1.5  # keep trunks this far from a path edge (canopies may overhang)
HALF_WIDTH = {'main': 1.6, 'secondary': 0.9, 'trail': 0.8}


def tree_conflicts(lay):
    """Existing trees that stand on a C-final path, building, plaza or open space."""
    hits = []
    rects = [(bx, bz, bw, bd) for bx, bz, bw, bd, _ in lay['buildings']] + [(ax, az, aw, ad) for _, ax, az, aw, ad, _ in lay.get('areas', [])]
    for x, z, sc in app_trees():
        why = None
        for a, b, kind in lay['edges']:
            if seg_dist((x, z), lay['nodes'][a], lay['nodes'][b]) < HALF_WIDTH[kind] + TRUNK_CLEAR:
                why = 'trail' if kind == 'trail' else 'path'
                break
        if not why and any(abs(x - bx) < bw / 2 + 0.5 and abs(z - bz) < bd / 2 + 0.5 for bx, bz, bw, bd in rects):
            why = 'building or open space'
        if why:
            hits.append((x, z, sc, why))
    return hits


# planned trees: chinars by sheltered courtyards (TECHNICAL_SPEC 5.5) and the spring screen from the cafe design (tools/cafe/cafe_round3c.py)
CHINARS = [(-12.5, -22.5), (-1.5, -31), (-25, 12.5), (-9, 50.5), (-41, -26)]
SPRING_SCREEN = [(23.2, -31.4, 1.4), (25.6, -32.2, 1.5), (28.1, -32.6, 1.5), (30.6, -32.7, 1.5), (33.1, -32.8, 1.5),
                 (35.2, -33.0, 1.2), (36.75, -33.1, 0.6), (21.0, -30.4, 1.3)]
STREAM = [(33.9, -36.8), (36.0, -34.5), (36.2, -31.0), (35.5, -28.6), (34.5, -26.6), (34.6, -14.3), (35.5, -11.6)]
FOOTBRIDGE = ((33.7, -28.6), (37.3, -28.6))
SPOTS = [(0, 52), (0, 44), (-2, 25), (0, 0), (25, -22), (31, -38), (-22, -16), (-31, -33), (-7, -26), (-22, -53), (29, -56),
         (-4, -77), (-18, 17), (25, 27), (14, 10)]


_GRID = {}


def height_grid(step):
    if step not in _GRID:
        xs = [X0 + i * step for i in range(int((X1 - X0) / step) + 1)]
        zs = [Z0 + 2 + j * step for j in range(int((Z1 - Z0 - 4) / step) + 1)]
        _GRID[step] = (xs, zs, [[height_at(x, z) for x in xs] for z in zs])
    return _GRID[step]


def contour_segments(level, step=1.0):
    """Marching squares on a 1 m grid: line segments where the ground crosses the given height."""
    segs = []
    xs, zs, grid = height_grid(step)
    for j in range(len(zs) - 1):
        for i in range(len(xs) - 1):
            c = [(xs[i], zs[j], grid[j][i]), (xs[i + 1], zs[j], grid[j][i + 1]), (xs[i + 1], zs[j + 1], grid[j + 1][i + 1]), (xs[i], zs[j + 1], grid[j + 1][i])]
            pts = []
            for k in range(4):
                (xa, za, ha), (xb, zb, hb) = c[k], c[(k + 1) % 4]
                if (ha < level) != (hb < level):
                    t = (level - ha) / (hb - ha)
                    pts.append((xa + (xb - xa) * t, za + (zb - za) * t))
            if len(pts) >= 2:
                segs.append((pts[0], pts[1]))
            if len(pts) == 4:
                segs.append((pts[2], pts[3]))
    return segs


def cf_terrain_layers():
    under, over = [], []
    for level in range(-3, 14):
        d = ''.join(f'M{px(*a)[0]:.1f},{px(*a)[1]:.1f}L{px(*b)[0]:.1f},{px(*b)[1]:.1f}' for a, b in contour_segments(level))
        if d:
            under.append(f'<path d="{d}" stroke="#9c7b52" stroke-width="{1.5 if level % 5 == 0 else 0.7}" stroke-opacity="0.6" fill="none"/>')
    pts = ' '.join(f'{px(*q)[0]:.1f},{px(*q)[1]:.1f}' for q in STREAM)
    under.append(f'<polyline points="{pts}" fill="none" stroke="#6fa8cf" stroke-width="{1.6 * S:.1f}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.85"/>')
    a, b = px(*FOOTBRIDGE[0]), px(*FOOTBRIDGE[1])
    under.append(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="#7a5236" stroke-width="7"/>')
    conflicts = {(round(x, 3), round(z, 3)) for x, z, _, _ in tree_conflicts(CF)}
    for x, z, sc in app_trees():
        if not (X0 + 2 < x < X1 - 2 and Z0 + 4 < z < Z1 - 2):
            continue
        cx, cz = px(x, z)
        hit = (round(x, 3), round(z, 3)) in conflicts
        over.append(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{1.3 * sc * S:.1f}" fill="{"#d23a2a" if hit else "#2f5d3f"}" fill-opacity="{0.9 if hit else 0.75}" stroke="#1d3a27" stroke-width="0.6"/>')
    for x, z in CHINARS:
        cx, cz = px(x, z)
        over.append(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{3.2 * S:.1f}" fill="#c98a3a" fill-opacity="0.55" stroke="#8a5a1f" stroke-dasharray="3 2"/>')
    for x, z, rr in SPRING_SCREEN:
        cx, cz = px(x, z)
        over.append(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{rr * S:.1f}" fill="#5f9e5a" fill-opacity="0.8" stroke="#2f5d2a" stroke-dasharray="3 2"/>')
    for x, z in SPOTS:
        cx, cz = px(x, z)
        over.append(f'<text x="{cx + 13:.1f}" y="{cz - 9:.1f}" font-size="11" font-weight="700" fill="#5b3b16" stroke="#f6f1e7" stroke-width="3" paint-order="stroke">+{height_at(x, z):.1f}</text>')
    return under, over


def cf_terrain_report():
    print('| Main route | Length | Average grade | Step-free (≤ 8.3%) |')
    print('|---|---|---|---|')
    for a, b, kind, length, worst in route_gradients(CF):
        if worst > 0.04:
            print(f'| {a}–{b} | {length:.0f} m | {worst * 100:.1f}% | {"pass" if worst <= 0.083 else "FAIL"} |')
    worst_all = max(w for *_, w in route_gradients(CF))
    print(f'\nSteepest main-route stretch anywhere: {worst_all * 100:.1f}% (routes under 4% not listed)')
    hits = tree_conflicts(CF)
    kinds = {}
    for *_, why in hits:
        kinds[why] = kinds.get(why, 0) + 1
    print(f'Existing trees: {len(app_trees())}; in the way of C-final: {len(hits)} {kinds}')
    print('Spot heights:', ', '.join(f'({x}, {z}) +{height_at(x, z):.1f}' for x, z in SPOTS))

# ------------------------------------------------------------------ C-final elevation (side view along the main routes)
PROFILES = [
    ('Main route: portal, artisan street, square, Harsingar garden, bonfire, lower trail, stargazing terrace',
     [('gate', 'Portal'), ('chowk', 'Welcome garden'), ('b1', 'Chitthi Ghar'), ('naula', 'Naula / Fortune cabin'), ('b2', ''), ('sq_s', ''),
      ('sq', 'Christmas square'), ('sq_n', ''), ('garden', 'Harsingar garden'), ('ul2', ''), ('bonfire', 'Forest bonfire'), ('lt2', ''),
      ('lt1', ''), ('stars', 'Stargazing terrace')]),
    ('West: square, art studio lane, bookshop, Kashmiri hall',
     [('sq', 'Square'), ('sq_nw', ''), ('wl', ''), ('books', 'Bookshop'), ('hl', 'Hall lane'), ('hall', 'Kashmiri hall forecourt')]),
    ('East: square, café lane, International café, rear path, secret spring (hidden), steps to the stars',
     [('sq', 'Square'), ('sq_ne', ''), ('cl', ''), ('cafe', 'International café'), ('rear', ''), ('spring', 'Secret spring'), ('stars', 'Stars (stone steps)')]),
]


def draw_profiles():
    w, top, band, vx, hx = 1500, 70, 250, 14.0, 6.0   # vertical exaggeration: 14 px per metre up, 6 px per metre along
    h = top + band * len(PROFILES) + 40
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" font-family="Segoe UI, Arial, sans-serif">',
         f'<rect width="{w}" height="{h}" fill="#f6f1e7"/>',
         '<text x="30" y="32" font-size="20" font-weight="700" fill="#2b2140">C-final elevations: side views along the main routes</text>',
         '<text x="30" y="54" font-size="12.5" fill="#555">Heights in metres above the gate. Vertical scale exaggerated about 2.3× so the slopes can be seen. '
         'Grades are averages between places (all step-free routes ≤ 8.3%).</text>']
    for k, (title, stops) in enumerate(PROFILES):
        y0 = top + band * k
        base = y0 + band - 50
        o.append(f'<text x="30" y="{y0 + 22}" font-size="14" font-weight="700" fill="#2b2140">{esc(title)}</text>')
        dist, pts = 0.0, []
        for i, (node, label) in enumerate(stops):
            if i:
                dist += math.dist(CF['nodes'][stops[i - 1][0]], CF['nodes'][node])
            pts.append((dist, height_at(*CF['nodes'][node]), node, label))
        X = lambda d: 60 + d * hx
        Y = lambda m: base - m * vx
        for m in range(0, 11):
            if Y(m) < y0 + 30:
                break
            o.append(f'<line x1="50" y1="{Y(m):.1f}" x2="{X(dist) + 20:.1f}" y2="{Y(m):.1f}" stroke="#ddd2bd" stroke-width="{1.2 if m % 5 == 0 else 0.6}"/>'
                     f'<text x="44" y="{Y(m) + 4:.1f}" font-size="10" text-anchor="end" fill="#777">{m}</text>')
        ground = ' '.join(f'{X(d):.1f},{Y(hh):.1f}' for d, hh, _, _ in pts)
        o.append(f'<polygon points="{X(0):.1f},{base + 12} {ground} {X(dist):.1f},{base + 12}" fill="#e3d6bb" stroke="none"/>')
        o.append(f'<polyline points="{ground}" fill="none" stroke="#8a6a3e" stroke-width="3"/>')
        for i in range(1, len(pts)):
            (d0, h0, n0, _), (d1, h1, n1, _) = pts[i - 1], pts[i]
            grade = abs(h1 - h0) / max(d1 - d0, 0.01) * 100
            steps = {frozenset(('spring', 'stars'))}
            note = 'steps' if frozenset((n0, n1)) in steps else f'{grade:.1f}%'
            if frozenset((n0, n1)) == frozenset(('rear', 'spring')):
                note += ' → switchback 8% (café design)'
            colour = '#2f7d32' if grade <= 8.3 or note == 'steps' else '#b26a00'
            o.append(f'<text x="{(X(d0) + X(d1)) / 2:.1f}" y="{(Y(h0) + Y(h1)) / 2 + 16:.1f}" font-size="10" text-anchor="middle" fill="{colour}">{note}</text>')
        shown = 0
        for d, hh, node, label in pts:
            o.append(f'<circle cx="{X(d):.1f}" cy="{Y(hh):.1f}" r="{5 if label else 3}" fill="{"#2b2140" if label else "#8a6a3e"}"/>')
            if label:
                up, down = (12, 28) if shown % 2 == 0 else (30, 42)
                shown += 1
                o.append(f'<line x1="{X(d):.1f}" y1="{Y(hh) - 6:.1f}" x2="{X(d):.1f}" y2="{Y(hh) - up + 4:.1f}" stroke="#2b2140" stroke-width="0.6"/>'
                         f'<text x="{X(d):.1f}" y="{Y(hh) - up:.1f}" font-size="11.5" font-weight="700" text-anchor="middle" fill="#2b2140">{esc(label)}</text>'
                         f'<text x="{X(d):.1f}" y="{base + down:.1f}" font-size="10.5" text-anchor="middle" fill="#5b3b16">+{hh:.1f} m · {d:.0f} m</text>')
        o.append(f'<line x1="{X(0):.1f}" y1="{base + 12}" x2="{X(dist):.1f}" y2="{base + 12}" stroke="#bbb"/>')
    o.append('</svg>')
    return '\n'.join(o)


def walk(lay, seq):
    """Length of a route through consecutive nodes; every step must be an existing edge."""
    pairs = {frozenset((a, b)) for a, b, _ in lay['edges']}
    for a, b in zip(seq, seq[1:]):
        assert frozenset((a, b)) in pairs, f'no edge {a}-{b}'
    return sum(math.dist(lay['nodes'][a], lay['nodes'][b]) for a, b in zip(seq, seq[1:]))


def cf_report():
    """Rule checks and walking loops for C-final."""
    n = CF['nodes']
    adj = graph(CF, ('main', 'secondary', 'trail'))
    stage = (13, -3)
    xs, zs = [p[0] for p in CF_SQUARE], [p[1] for p in CF_SQUARE]
    sq_bonfire = shortest(adj, 'sq', 'bonfire')
    street = walk(CF, ['chowk', 'b1', 'naula', 'b2', 'sq_s', 'sq'])
    scenic = walk(CF, ['chowk', 'sc1', 'view', 'sc3', 'bend', 'games', 'sq'])
    side = walk(CF, ['naula', 'sl1', 'aangan', 'sl2', 'sq_sw', 'sq'])
    side_street = walk(CF, ['naula', 'b2', 'sq_s', 'sq'])
    checks = [
        ('Square size (target 18-20 m across, building-defined edges)', f'{max(xs) - min(xs):.1f} x {max(zs) - min(zs):.1f} m, {SQUARE_AREA["C-final"]:.0f} m2 (feels alive with about {SQUARE_AREA["C-final"] / 28:.0f} people)', max(xs) - min(xs) <= 21),
        ('Square to bonfire (target 40-60 m, visible)', f'{sq_bonfire:.0f} m', 40 <= sq_bonfire <= 60),
        ('Artisan street is the shortest way in', f'street {street:.0f} m; scenic lane {scenic:.0f} m (+{scenic - street:.0f}); side lane +{side - side_street:.0f} m from the naula', scenic > street and side > side_street),
        ('Live stall in view from the welcome garden', f'Chitthi Ghar {math.dist(n["chowk"], n["letters"]):.0f} m, Fortune cabin {math.dist(n["chowk"], n["fortune"]):.0f} m', math.dist(n['chowk'], n['letters']) <= 25),
        ('Kashmiri hall at least 30 m from the main stage', f'{math.dist(n["hall"], stage):.0f} m', math.dist(n['hall'], stage) >= 30),
        ('Spring behind the International cafe, within 25 m', f'{math.dist(n["cafe"], n["spring"]):.0f} m, on the far side from the square', math.dist(n['cafe'], n['spring']) <= 25 and n['spring'][1] < n['cafe'][1]),
        ('Tree in the square; no bonfire there', f'tree {math.dist((-5, -5), (0, 0)):.0f} m from centre; nearest fire {min(math.dist((0, 0), f) for f in CF["fires"]):.0f} m (welcome angithi)', inside(CF_SQUARE, -5, -5)),
    ]
    for name in ('garden', 'books', 'spring', 'stars'):
        d = math.dist(n[name], stage)
        checks.append((f'Quiet place at least 30 m from the stage: {name}', f'{d:.0f} m', d >= 30))
    print('| Check | Result | |')
    print('|---|---|---|')
    for name, result, ok in checks:
        print(f'| {name} | {result} | {"pass" if ok else "FAIL"} |')
    loops = {
        'West market loop: square, street, naula, side lane, back to the square': ['sq', 'sq_s', 'b2', 'naula', 'sl1', 'aangan', 'sl2', 'sq_sw', 'sq'],
        'Scenic loop: square, street, welcome garden, scenic lane, The Mountain Table': ['sq', 'sq_s', 'b2', 'naula', 'b1', 'chowk', 'sc1', 'view', 'sc3', 'bend', 'games', 'sq'],
        'Cafe loop: square, International cafe, valley edge, The Mountain Table': ['sq', 'sq_ne', 'cl', 'cafe', 'sc4', 'sc3', 'bend', 'games', 'sq'],
        'Garden loop: square, Harsingar garden, bonfire, hall, bookshop, art lane': ['sq', 'sq_n', 'garden', 'ul2', 'bonfire', 'hl', 'books', 'wl', 'sq_nw', 'sq'],
        'Village loop: art lane, hall, bonfire, lower trail, stars, spring, cafe': ['sq', 'sq_nw', 'wl', 'books', 'hl', 'bonfire', 'lt2', 'lt1', 'stars', 'spring', 'rear', 'cafe', 'cl', 'sq_ne', 'sq'],
        'Forest loop: bonfire, hidden scenic trail, stars, lower trail': ['bonfire', 'v1', 'v2', 'v3', 'v4', 'v5', 'stars', 'lt1', 'lt2', 'bonfire'],
    }
    print()
    print('| Loop | Length | At 1.0 / 2.2 / 4.5 m/s |')
    print('|---|---|---|')
    for name, seq in loops.items():
        d = walk(CF, seq)
        print(f'| {name} | {d:.0f} m | {d / 1.0 / 60:.1f} min / {d / 2.2:.0f} s / {d / 4.5:.0f} s |')


if __name__ == '__main__':
    decorate()
    OUT.mkdir(parents=True, exist_ok=True)
    A.update(hidden_nodes={'stars', 'spring', 'steps_top', 'rear', 'smallfire', 'lt1', 'lt2', 'nook'}, labels=[(1, 0, 50, '', ('1', 'Entrance')), (2, 0, 28, '', ('2', 'Artisan lane')), (3, 0, 0, '', ('3', 'Town square')),
                     (4, 25, -15, '', ('4', 'Cafe lane')), (5, -26, -19, '', ('5', 'Poetry lane & hall')), (6, -22, -50, '', ('6', 'Bonfire')),
                     (7, 0, -22, '', ('7', 'Harsingar courtyard'))])
    CF['svg_under'], CF['svg_over'] = cf_terrain_layers()
    plans = {'C': ('C. Unfolding mountain town (recommended)', [f'{n}  {t}' for n, x, z, t, v in C['labels']]),
             'B': ('B. Compact mixed-use village', [f'{n}  {t}' for n, x, z, t, v in B['labels']]),
             'C-final': ('C-final: your concept + four fixes (proposed master layout)', [f'{n}  {t}' for n, x, z, t, v in CF['labels']])}
    for key, (title, legend) in plans.items():
        (OUT / f'{key}-plan.svg').write_text(draw_plan(key, title, legend), encoding='utf-8')
    for key in ('A', 'B', 'C', 'C-final'):
        (OUT / f'{key}-visitor-map.svg').write_text(draw_plan(key, f'{LAYOUTS[key]["name"]}: visitor map', [], visitor=True), encoding='utf-8')
    (OUT / 'C-final-elevation.svg').write_text(draw_profiles(), encoding='utf-8')
    if '--plans-only' in __import__('sys').argv:
        raise SystemExit(0)
    print('| Measure | ' + ' | '.join(LAYOUTS) + ' |')
    print('|---|' + '---|' * len(LAYOUTS))
    rows = {k: metrics(k) for k in LAYOUTS}
    print('| Named places (map spots) | ' + ' | '.join(str(rows[k]['places']) for k in LAYOUTS) + ' |')
    print('| Core extent E–W × N–S (m) | ' + ' | '.join(f"{rows[k]['extent'][0]:.0f} × {rows[k]['extent'][1]:.0f}" for k in LAYOUTS) + ' |')
    print('| Paths: main + secondary (m) | ' + ' | '.join(f"{rows[k]['length']['main'] + rows[k]['length']['secondary']:.0f}" for k in LAYOUTS) + ' |')
    print('| Unpaved gaps walked on snow (m) | ' + ' | '.join(f"{rows[k]['length']['snow']:.0f}" for k in LAYOUTS) + ' |')
    print('| Optional forest trail (m) | ' + ' | '.join(f"{rows[k]['length']['trail']:.0f}" for k in LAYOUTS) + ' |')
    print('| Junctions on paths | ' + ' | '.join(str(rows[k]['junctions']) for k in LAYOUTS) + ' |')
    print('| Unintended dead ends | ' + ' | '.join(f"{len(rows[k]['dead'])} {rows[k]['dead']}" for k in LAYOUTS) + ' |')
    print('| Path length > 20 m from any activity | ' + ' | '.join(f"{rows[k]['inactive'] * 100:.0f}%" for k in LAYOUTS) + ' |')
    print('| Square area (m²) | ' + ' | '.join(f"{SQUARE_AREA[k]:.0f}" for k in LAYOUTS) + ' |')
    for route in ROUTES['A']:
        cells = []
        for k in LAYOUTS:
            d = rows[k]['routes'][route]
            cells.append('—' if d is None else f"{d:.0f} m: {d / 1.0:.0f} / {d / 2.2:.0f} / {d / 4.5:.0f} s")
        print(f'| {route} (stroll / 2.2 / 4.5 m/s) | ' + ' | '.join(cells) + ' |')
    print()
    print('| Attendance | Scenario | ' + ' | '.join(LAYOUTS) + ' |')
    print('|---|---|' + '---|' * len(LAYOUTS))
    for n in (15, 30, 50):
        for event in (False, True):
            cells = []
            for k in LAYOUTS:
                a25, a50, alone, sq, seen = simulate(k, n, event)
                need = SQUARE_AREA[k] / 28
                cells.append(f'{a25:.1f} within 25 m · {alone * 100:.0f}% alone · {sq:.1f} in square (needs {need:.0f}) · {seen:.1f} seen on arrival')
            print(f"| {n} | {'stage event' if event else 'free time'} | " + ' | '.join(cells) + ' |')
    print()
    cf_report()
    print()
    cf_terrain_report()
