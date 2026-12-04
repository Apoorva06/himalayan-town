"""Exports the approved International Café design (cafe_round3c.py) as the app's config file.

    python tools/cafe/export_config.py

Writes src/world/config/internationalCafe.json. That file drives the 3D building, the collision and the unit tests, so the
design checks (cafe_round3c.py) and the app share one set of numbers. Standard library only.

Interior coordinates (u east, v south) start at the inner north-west corner; the app converts them to town coordinates.
Headings follow the app: forward = (sin h, cos h) in (x, z), so 0 faces south and pi/2 faces east.
"""
import json
import math
from pathlib import Path

import cafe_round3c as d

# --- circulation pass (approved by the user 4 Dec 2026; measured with tools/cafe/circulation.py, docs/cafe/v7/) ---
# Small moves so every route is at least 0.9 m wide and the main routes about 1.2 m, with every chair OCCUPIED. Each table moves
# with its chairs, its pendant lamp and the props on it. (u, v) are interior metres, u east, v south.
#   east window table: 0.4 m east, clear of the front door (a chair stood 0.4 m inside it)
#   lower glass table: 0.5 m north, opening the piano corner (1.03 -> 1.2 m with the chairs taken)
#   upper glass table: 0.3 m east and 0.15 m north, opening the way to the rear door past the armchairs
#   west window table: 0.3 m east, so its west chair is not pressed against the wall
MOVES = [  # (SOLID entry: name, u, v) -> (du, dv)
    (('window table', 5.7, 7.25), (0.4, 0.0)),
    (('glass table', 8.0, 5.45), (0.0, -0.5)),
    (('glass table', 9.0, 3.55), (0.3, -0.15)),
    (('window table', 0.75, 7.25), (0.3, 0.0)),
]


def _circulation_pass():
    def shift(points, box, du, dv, margin):
        u0, v0, w, dd = box
        inside = lambda p: u0 - margin <= p[0] <= u0 + w + margin and v0 - margin <= p[1] <= v0 + dd + margin
        return [(p[0] + du, p[1] + dv) if inside(p) else p for p in points]
    solid, seats, pend = list(d.SOLID), list(d.SEATS), list(d.PENDANTS)
    cups, books, shawls = list(d.PROP_CUPS), list(d.PROP_BOOKS), list(d.PROP_SHAWLS)
    for (name, u, v), (du, dv) in MOVES:
        i = next(k for k, x in enumerate(solid) if x[0] == name and abs(x[2] - u) < 1e-6 and abs(x[3] - v) < 1e-6)
        box = solid[i][2:]
        solid[i] = (name, solid[i][1], u + du, v + dv, box[2], box[3])
        seats = shift(seats, box, du, dv, 0.5)          # its chairs stand within 0.5 m of the table
        pend, cups, books, shawls = (shift(x, box, du, dv, 0.1) for x in (pend, cups, books, shawls))
    d.SOLID, d.SEATS, d.PENDANTS, d.PROP_CUPS, d.PROP_BOOKS, d.PROP_SHAWLS = solid, seats, pend, cups, books, shawls


_circulation_pass()

OUT = Path(__file__).resolve().parents[2] / 'src' / 'world' / 'config' / 'internationalCafe.json'
E, W, S, N = math.pi / 2, -math.pi / 2, 0.0, math.pi
r = lambda v: round(float(v), 3)


def seat(id_, area, kind, uv, facing):
    return {'id': id_, 'area': area, 'kind': kind, 'x': r(uv[0]), 'z': r(uv[1]), 'facing': r(facing)}


# SEATS order in the design: bay 4, bukhari armchairs 2, middle table 4, glass tables 4, south window tables 4, piano stool 1
s = d.SEATS
inside = (
    [seat(f'SEAT_IC_BAY_{i + 1}', 'bay', 'chair', s[i], E) for i in range(4)]
    + [seat(f'SEAT_IC_FIRE_{i + 1}', 'bukhari', 'armchair', s[4 + i], N) for i in range(2)]
    + [seat('SEAT_IC_MID_1', 'middle', 'chair', s[6], S), seat('SEAT_IC_MID_2', 'middle', 'chair', s[7], N),
       seat('SEAT_IC_MID_3', 'middle', 'chair', s[8], E), seat('SEAT_IC_MID_4', 'middle', 'chair', s[9], W)]
    + [seat('SEAT_IC_GLASS_1', 'glass', 'chair', s[10], E), seat('SEAT_IC_GLASS_2', 'glass', 'chair', s[11], W),
       seat('SEAT_IC_GLASS_3', 'glass', 'chair', s[12], E), seat('SEAT_IC_GLASS_4', 'glass', 'chair', s[13], W)]
    + [seat('SEAT_IC_WIN_1', 'window', 'chair', s[14], E), seat('SEAT_IC_WIN_2', 'window', 'chair', s[15], W),
       seat('SEAT_IC_WIN_3', 'window', 'chair', s[16], E), seat('SEAT_IC_WIN_4', 'window', 'chair', s[17], W)]
    + [seat('SEAT_IC_PIANO', 'piano', 'stool', s[18], S)]
)
assert len(inside) == len(s) == 19

# balcony seats are in town coordinates (x, z); the chairs are angled towards the stream
deck_seats = []
for i, (x, z) in enumerate(d.DECK_SEATS):
    north = (i % 2 == 0)
    deck_seats.append({'id': f'SEAT_IC_DECK_{i + 1}', 'area': 'balcony', 'kind': 'chair', 'x': r(x), 'z': r(z), 'facing': r(math.pi / 4 if north else 3 * math.pi / 4)})

solid_kinds = {'wood': 'wood', 'soft': 'soft', 'dark': 'dark', 'wall': 'wall', 'stone': 'stone'}
# armchairs are seats (below), so they are not repeated as fixed pieces
fixed = [{'id': n.replace(' ', '_'), 'kind': solid_kinds[k], 'name': n, 'x': r(x), 'z': r(y), 'w': r(w), 'd': r(dd)} for n, k, x, y, w, dd in d.SOLID if n != 'armchair']

# the stream, from the pool's outflow into the forest east of the café (town coordinates, then widths and water levels)
stream = [
    # x, z, width, water level (metres relative to the café floor and the ground at the café)
    (34.0, -36.2, 0.8, 0.00), (35.6, -35.0, 1.0, -0.90), (36.6, -33.2, 1.2, -1.00), (36.4, -31.0, 1.3, -1.05), (35.7, -28.6, 1.4, -1.12),
    (34.9, -26.6, 1.8, -1.20), (34.8, -24.0, 2.2, -1.25), (34.8, -20.0, 2.2, -1.25), (34.8, -16.0, 2.2, -1.25), (34.9, -14.3, 2.2, -1.25),
    (35.6, -12.2, 1.8, -1.35), (37.2, -9.8, 1.4, -1.45), (39.6, -8.0, 1.4, -1.55), (42.5, -7.2, 1.4, -1.60),
]
path = [(27.25, -26.5), (29.2, -28.5), (31.4, -29.2), (33.2, -28.6), (38.0, -28.6), (39.6, -31.0), (39.8, -35.2), (38.2, -37.6), (35.4, -38.0)]
# low, dense shrubs and rocks that screen the spring from the café (a deodar's branches start 2 m up, so trees alone cannot): x, z, radius
screen = [(23.2, -31.4, 1.4), (25.6, -32.2, 1.5), (28.1, -32.6, 1.5), (30.6, -32.7, 1.5), (33.1, -32.8, 1.5), (34.4, -33.8, 1.1), (38.2, -33.4, 0.8), (21.0, -30.4, 1.3)]

data = {
    'comment': 'International Café. Generated by tools/cafe/export_config.py from the approved design (cafe_round3c.py). Do not edit by hand.',
    'id': 'cafe_main',
    'centre': {'x': 25.0, 'z': -22.0},
    'outer': {'w': 12.0, 'd': 9.0},
    'wall': d.WALL,
    'interior': {'w': r(d.IW), 'd': r(d.ID)},
    'heights': {'wall': 2.9, 'eave': 4.6, 'ridge': 7.0, 'pitchDeg': 28, 'floor': 0.0},
    'doors': {'main': {'wall': 'south', 'span': list(d.MAIN_DOOR), 'height': 2.45}, 'rear': {'wall': 'north', 'span': list(d.REAR_DOOR), 'height': 2.2},
              'balcony': {'wall': 'east', 'span': list(d.DECK_DOOR), 'height': 2.2}},
    # the shell (tools/blender/kathkuni/cafe.py) uses the same openings: face u = interior u + 0.4 on the south and west faces
    'glass': {'bay': {'span': list(d.BAY_GLASS), 'sill': d.SILL, 'head': 2.2}, 'tall': {'span': list(d.TALL_GLASS), 'sill': 0.1, 'head': 4.6},
              'south': [[0.2, 2.6], [5.2, 7.2], [9.6, 11.0]], 'sillSouth': 0.6, 'headSouth': 2.4, 'west': [[0.5, 2.0]], 'sillWest': 0.9, 'headWest': 2.2},
    # outside the walls: the woodpile and its little roof, the bench under the west window (boxes), the potted firs by the door (circles)
    'outdoor': {'boxes': [{'x0': 18.35, 'x1': 19.07, 'z0': -20.2, 'z1': -17.8}, {'x0': 20.0, 'x1': 21.6, 'z0': -17.17, 'z1': -16.73}],
                # firs where they were: with the person-sized radius and slideMove (2 Dec 2026 access audit) nobody is trapped between fir and wall,
                # and further out they stood in the diagonal approach to the door
                # (the west one moved 0.55 m west: it stood on the natural diagonal line into the door for visitors coming from the square)
                'circles': [{'x': 21.15, 'z': -16.95, 'r': 0.32}, {'x': 24.9, 'z': -16.9, 'r': 0.32}]},
    'fixed': fixed,
    'seats': inside,
    'pendants': [[r(u), r(v)] for u, v in d.PENDANTS],
    'anchors': {k: [r(u), r(v)] for k, (u, v) in d.ANCHORS.items()},
    'balcony': {
        'deck': {'x0': d.DECK[0], 'x1': d.DECK[1], 'z0': d.DECK[2], 'z1': d.DECK[3]},
        'tables': [[r(x), r(z)] for x, z in d.DECK_TABLES], 'tableRadius': d.TABLE_R, 'seats': deck_seats,
        'lanterns': [[33.45, -21.0], [33.45, -19.0], [33.45, -15.0]],
    },
    'host': {
        'closable': ['cafe_balcony'],
        'notClosable': ['piano'],
        'areas': {'cafe_balcony': {'label': 'Balcony', 'gate': [list(p) for p in d.GATE], 'sign': list(d.SIGN_SPOT), 'signText': None}},
    },
    'props': {
        'cups': [[r(u), r(v)] for u, v in d.PROP_CUPS], 'cupsDeck': [[r(x), r(z)] for x, z in d.PROP_CUPS_DECK],
        'books': [[r(u), r(v)] for u, v in d.PROP_BOOKS], 'shawls': [[r(u), r(v)] for u, v in d.PROP_SHAWLS],
        'shawlsDeck': [[r(x), r(z)] for x, z in d.PROP_SHAWLS_DECK],
    },
    'staff': {'chaiwala': [r(d.STAFF['chai-wala'][0]), r(d.STAFF['chai-wala'][1])], 'attendant': [r(d.STAFF['attendant'][0]), r(d.STAFF['attendant'][1])]},
    'stream': {'points': [{'x': x, 'z': z, 'width': w, 'level': lv} for x, z, w, lv in stream], 'bankRun': {'west': 1.2, 'east': 1.0},
               'cafeBank': {'x': d.CAFE[1], 'z0': d.DECK[2] - 3.8, 'z1': d.DECK[3], 'topLevel': -0.9, 'blend': 2.0},
               'bridge': {'x0': 33.2, 'x1': 38.0, 'z': -28.6, 'width': 1.8, 'deckLevel': 0.0}},
    'path': [{'x': x, 'z': z} for x, z in path],
    'screen': [{'x': x, 'z': z, 'r': r_} for x, z, r_ in screen],
    'viewCheck': {'eye': d.EYE, 'sill': d.SILL, 'ledge': d.LEDGE, 'toe': d.TOE, 'nearEdge': d.NEAR_EDGE, 'wide': d.WIDE},
}
OUT.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
print(f'wrote {OUT}: {len(inside)} inside seats, {len(deck_seats)} balcony seats, {len(fixed)} fixed pieces, {len(stream)} stream points')
