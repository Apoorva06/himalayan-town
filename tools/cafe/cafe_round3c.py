"""International Café sketches, round 3 with approved changes: five 2-seat balcony tables, host closing control, reserved spots. Design only.

    python tools/cafe/cafe_round3c.py

Writes four SVG sheets to docs/cafe/v3c/ and prints the checks. Metres; x east, z south, as in the app.
Standard library only; the drawing helper comes from cafe_sketches.py.
"""
import math
import random
from pathlib import Path

import cafe_sketches as base

OUT = Path(__file__).resolve().parents[2] / 'docs' / 'cafe' / 'v3c'
base.OUT = OUT
R, WALL = base.R, base.WALL

# --- site ---
CAFE = (19.0, 31.0, -26.5, -17.5)       # 12 x 9 m
DECK = (31.0, 33.6, -22.8, -14.3)       # stream balcony: x0, x1, z0, z1
SPRING, POOL_R = base.SPRING, base.POOL_R
NEAR_EDGE, WIDE, NARROW = 33.7, 2.2, 1.4
REACH_Z = (-26.6, -14.3)                # where the stream is wide and calm
UPPER = [(33.9, -36.8), (36.0, -34.5), (36.2, -31.0), (35.5, -28.6), (34.5, -26.6)]
LOWER = [(34.6, -14.3), (35.5, -11.6)]
BRIDGE = ((33.7, -28.6), (37.3, -28.6))
REAR_PATH = [(27.25, -26.5), (29.5, -28.5), (31.7, -29.2), BRIDGE[0], BRIDGE[1], (38.2, -31.0), (38.2, -35.2), (36.8, -37.8), (34.6, -38.0)]
SCREEN = [(23.2, -31.4, 1.4), (25.6, -32.2, 1.5), (28.1, -32.6, 1.5), (30.6, -32.7, 1.5), (33.1, -32.8, 1.5),
          (35.2, -33.0, 1.2), (36.75, -33.1, 0.6), (21.0, -30.4, 1.3)]

# heights, metres above the gate
FLOOR, SPRING_WATER, BRIDGE_WATER, VIEW_WATER, SOUTH_WATER, BRIDGE_DECK = 2.5, 1.5, 1.38, 1.25, 1.0, 1.95
EYE = 1.2                               # seated eye above the floor or deck
SILL, LEDGE = 0.45, 0.65
TOE = 0.10                              # toe board along the balcony edge, above the floor                # bay window sill and top of the table beside it
SHORE = [(31.0, 1.60), (32.4, 1.38), (NEAR_EDGE, VIEW_WATER)]   # low pebble shore under the balcony

# --- floor plan: u east, v south from the north-west inner corner ---
IW, ID = CAFE[1] - CAFE[0] - 2 * WALL, CAFE[3] - CAFE[2] - 2 * WALL
MAIN_DOOR, REAR_DOOR = (3.1, 4.7), (7.2, 8.5)   # u ranges
BAY_GLASS, TALL_GLASS, DECK_DOOR = (0.15, 2.85), (3.0, 7.35), (5.6, 7.0)   # v ranges on the east wall
SOLID = [  # name, kind, u, v, w, d
    ('stove shelves', 'wood', 0.0, 0.0, 3.4, 0.5), ('coffee counter', 'wood', 0.85, 1.55, 2.55, 0.55),
    ('cup wall', 'wall', 3.75, 0.0, 1.5, 0.18), ('bukhari', 'dark', 5.75, 1.45, 0.7, 0.7),
    ('bookshelves', 'wood', 0.0, 2.55, 0.35, 2.4), ('world map', 'wall', 0.0, 5.15, 0.18, 1.7),
    ('stream-bay table', 'wood', 10.7, 0.35, 0.45, 2.3),
    ('armchair', 'soft', 4.9, 2.95, 0.75, 0.75), ('armchair', 'soft', 6.55, 2.95, 0.75, 0.75),
    ('middle table', 'wood', 2.55, 4.0, 1.0, 1.0),
    ('glass table', 'wood', 9.0, 3.55, 0.7, 0.7), ('glass table', 'wood', 8.0, 5.45, 0.7, 0.7),
    ('window table', 'wood', 0.75, 7.25, 0.65, 0.65), ('window table', 'wood', 5.7, 7.25, 0.65, 0.65),
    ('piano', 'dark', 7.7, ID - 0.65, 1.55, 0.65),
]
BAY = [(10.4, 0.52), (10.4, 1.17), (10.4, 1.83), (10.4, 2.48)]       # four in a row, facing the water
SEATS = (BAY
         + [(5.27, 3.32), (6.92, 3.32)]                               # armchairs by the bukhari
         + [(3.05, 3.62), (3.05, 5.38), (2.17, 4.5), (3.93, 4.5)]     # middle table
         + [(8.62, 3.9), (10.08, 3.9), (7.62, 5.8), (9.08, 5.8)]      # two tables by the tall glass
         + [(0.38, 7.57), (1.78, 7.57), (5.33, 7.57), (6.73, 7.57)]   # south window tables
         + [(8.47, ID - 0.95)])                                       # piano stool
PENDANTS = [(2.1, 1.82), (3.05, 4.5), (9.35, 3.9), (8.35, 5.8), (10.9, 1.5), (1.07, 7.57), (6.02, 7.57)]
ANCHORS = {'1 coffee sound': (2.1, 1.82), '2 stream sound': (10.9, 0.9), '3 host': (4.9, 6.2)}

# balcony: table centres in world metres, and their seats
DECK_TABLES = [(33.1, z) for z in (-21.95, -20.25, -18.55, -16.85, -15.15)]
DECK_SEATS = [(33.15, z + d) for _, z in DECK_TABLES for d in (-0.52, 0.52)]
TABLE_R = 0.3
DECK_DOOR_Z = (CAFE[2] + WALL + DECK_DOOR[0], CAFE[2] + WALL + DECK_DOOR[1])


# Host control: the balcony is an "area" the host can close. Closing puts a gate across the balcony door with a small sign.
# The sign words are not decided; they are added later.
GATE = ((IW - 0.3, DECK_DOOR[0]), (IW - 0.3, DECK_DOOR[1]))        # interior (u, v) ends of the gate line
SIGN_SPOT = (IW - 0.42, sum(DECK_DOOR) / 2)                        # hangs on the gate
# Reserved spots, named for later use as anchors. Props sit on furniture; staff stand on the floor.
PROP_CUPS = [(10.95, 0.9), (10.95, 2.0), (3.05, 4.72), (9.35, 3.9), (2.9, 1.82)]            # steaming cups, inside (u, v)
PROP_CUPS_DECK = [(33.04, -21.95), (33.04, -18.55), (33.04, -15.15)]                         # on balcony tables (x, z)
PROP_BOOKS = [(1.07, 7.57), (5.05, 3.05)]                                                    # open books
PROP_SHAWLS = [(6.92, 3.4), (10.4, 2.48)]                                                    # a shawl on a chair
PROP_SHAWLS_DECK = [(33.15, -19.07)]
STAFF = {'barista': (2.1, 1.02), 'attendant': (10.6, 7.55)}                                # standing spots, interior (u, v)


def world(u, v):
    return CAFE[0] + WALL + u, CAFE[2] + WALL + v


def flood(start, free, step=0.05):
    first = (round(start[0] / step), round(start[1] / step))
    seen, todo = {first}, [first]
    while todo:
        i, j = todo.pop()
        for n in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if n not in seen and free(n[0] * step, n[1] * step):
                seen.add(n)
                todo.append(n)
    return [(i * step, j * step) for i, j in seen]


def indoor_cells():
    def free(u, v):
        in_ns = any(a + R <= u <= b - R for a, b in (MAIN_DOOR, REAR_DOOR))
        in_e = DECK_DOOR[0] + R - 0.01 <= v <= DECK_DOOR[1] - R + 0.01
        ok_u = R <= u <= IW - R or (in_e and R <= u <= IW + 0.01)
        ok_v = R <= v <= ID - R or (in_ns and -0.01 <= v <= ID + 0.01)
        return ok_u and ok_v and all(math.dist((u, v), (min(max(u, x), x + w), min(max(v, y), y + d))) >= R for _, _, x, y, w, d in SOLID)
    return flood((sum(MAIN_DOOR) / 2, ID), free)


def deck_cells():
    def free(x, z):
        in_door = x < DECK[0] + R and DECK_DOOR_Z[0] + R - 0.01 <= z <= DECK_DOOR_Z[1] - R + 0.01 and x >= DECK[0] - 0.01
        on_deck = DECK[0] + R <= x <= DECK[1] - R and DECK[2] + R <= z <= DECK[3] - R
        return (on_deck or in_door) and all(math.dist((x, z), t) >= TABLE_R + R for t in DECK_TABLES)
    return flood((DECK[0], sum(DECK_DOOR_Z) / 2), free)


def gate_blocks(u, v):
    return abs(u - GATE[0][0]) < 0.06 and GATE[0][1] - 0.05 <= v <= GATE[1][1] + 0.05


def indoor_cells_with(gate_closed=False, blocked=()):
    def free(u, v):
        in_ns = any(a + R <= u <= b - R for a, b in (MAIN_DOOR, REAR_DOOR))
        in_e = DECK_DOOR[0] + R - 0.01 <= v <= DECK_DOOR[1] - R + 0.01
        ok_u = R <= u <= IW - R or (in_e and R <= u <= IW + 0.01)
        ok_v = R <= v <= ID - R or (in_ns and -0.01 <= v <= ID + 0.01)
        if gate_closed and gate_blocks(u, v):
            return False
        return (ok_u and ok_v and all(math.dist((u, v), (min(max(u, x), x + w), min(max(v, y), y + d))) >= R for _, _, x, y, w, d in SOLID)
                and all(math.dist((u, v), b) >= R + 0.1 for b in blocked))
    return flood((sum(MAIN_DOOR) / 2, ID), free)


def outside_reaches_balcony(west_rail=True):
    """Walk from open ground south-west of the building: can a visitor step onto the balcony without using its door?"""
    def free(x, z):
        if CAFE[0] - R < x < CAFE[1] + R and CAFE[2] - R < z < CAFE[3] + R:
            return False                                   # the building
        if not (24.0 <= x <= 36.0 and -30.0 <= z <= -10.0) or x > DECK[1] + 0.05:
            return False                                   # the search box; the bank and water east of the balcony
        if west_rail and abs(x - DECK[0]) < 0.12 and DECK[2] <= z <= DECK[3]:
            return False                                   # the rail along the balcony's south-west edge
        on_deck = DECK[0] <= x <= DECK[1] and DECK[2] <= z <= DECK[3]
        return on_deck or (x < DECK[0] and z > CAFE[3] - 4.0)
    cells = flood((29.5, -13.0), free)
    return [seat for seat in DECK_SEATS if any(math.dist(seat, c) <= 1.0 for c in cells if c[0] >= DECK[0] - 0.01)]


def stream_width(z):
    return WIDE if REACH_Z[0] <= z <= REACH_Z[1] else NARROW


def water_in_view(seat_x, edges, width, eye=EYE, snow=0.0):
    """Metres of water seen looking straight east. edges: (x, height above gate) the sight line must clear."""
    eye_h = FLOOR + eye
    blockers = list(edges) + [(x, h + snow) for x, h in SHORE[:-1]]
    shown, samples = 0, round(width * 100)
    for k in range(samples):
        x = NEAR_EDGE + (k + 0.5) / 100
        slope = (eye_h - VIEW_WATER) / (x - seat_x)
        shown += all(eye_h - slope * (bx - seat_x) >= bh - 1e-9 for bx, bh in blockers if seat_x < bx < x)
    return shown / 100


def bay_views(sill=SILL, ledge=LEDGE, snow=0.0, width=WIDE):
    x = world(BAY[0][0], 0)[0]
    edges = [(world(10.7, 0)[0], FLOOR + ledge), (world(11.15, 0)[0], FLOOR + ledge), (CAFE[1] - WALL, FLOOR + sill), (CAFE[1], FLOOR + sill)]
    return [water_in_view(x, edges, width, snow=snow)] * len(BAY)


def deck_views(width=WIDE, snow=0.0):
    return [water_in_view(x, [(DECK[1], FLOOR + TOE)], width, snow=snow) for x, _ in DECK_SEATS]


def pool_visible(eye):
    seen, points = 0, base.pool_points()
    inside = CAFE[0] < eye[0] < CAFE[1] and CAFE[2] < eye[1] < CAFE[3]
    for p in points:
        blocked = any(base.segment_distance((x, z), eye, p) <= r for x, z, r in SCREEN)
        for k in range(1, 300):
            if blocked or inside:
                break
            x, z = eye[0] + (p[0] - eye[0]) * k / 300, eye[1] + (p[1] - eye[1]) * k / 300
            blocked = CAFE[0] < x < CAFE[1] and CAFE[2] < z < CAFE[3]
        seen += not blocked
    return seen / len(points)


VIEWPOINTS = {
    **{f'bay seat {i}': world(*s) for i, s in enumerate(BAY, 1)},
    **{f'balcony seat {i}': s for i, s in enumerate(DECK_SEATS, 1)},
    'balcony, north-east corner': (33.5, -22.7), 'middle of the footbridge': (35.5, -28.6), 'rear door': (27.25, -26.7),
    'square side approach': (13, -15), 'south approach': (23, -8),
}


def fmt(values):
    return ', '.join(f'{v:.1f}' for v in values)


def checks():
    out = []
    cells = indoor_cells()
    for name, door in (('rear door', (sum(REAR_DOOR) / 2, 0)), ('balcony door', (IW, sum(DECK_DOOR) / 2))):
        out.append((f'walk from main door to {name}', 'connected', any(math.dist(c, door) <= 0.11 for c in cells)))
    missed = [s for s in SEATS if not any(math.dist(s, c) <= 1.0 for c in cells)]
    out.append(('every indoor seat reachable (stand within 1.0 m)', f'{len(SEATS) - len(missed)} of {len(SEATS)}; missed {missed}', not missed))
    dc = deck_cells()
    missed = [s for s in DECK_SEATS if not any(math.dist(s, c) <= 1.0 for c in dc)]
    out.append(('every balcony seat reachable from its door', f'{len(DECK_SEATS) - len(missed)} of {len(DECK_SEATS)}; missed {missed}', not missed))
    out.append(('size within 12 x 9 m', f'{CAFE[1] - CAFE[0]:.0f} x {CAFE[3] - CAFE[2]:.0f} m', CAFE[1] - CAFE[0] <= 12 and CAFE[3] - CAFE[2] <= 9))
    out.append(('balcony leaves the stream bay clear', f'balcony starts {DECK[2] - world(0, BAY_GLASS[1])[1]:.2f} m south of the bay glass', DECK[2] >= world(0, BAY_GLASS[1])[1]))
    for label, values, width in (
            ('bay seats, 45 cm sill', bay_views(), WIDE), ('bay seats, 45 cm sill, 5 cm snow', bay_views(snow=0.05), WIDE),
            ('balcony seats, wide stream', deck_views(), WIDE), ('balcony seats, wide stream, 10 cm snow', deck_views(snow=0.10), WIDE),
            ('comparison: balcony seats, stream only 1.4 m wide', deck_views(width=NARROW), NARROW),
            ('comparison: bay seats, 75 cm sill', bay_views(sill=0.75, ledge=0.75), WIDE)):
        out.append((f'{label}: each sees 0.7 m or more', f'metres of {width} in view: {fmt(values)}', min(values) >= 0.7))
    seats_per_table = {}
    for x, z in DECK_SEATS:
        seats_per_table.setdefault(min(DECK_TABLES, key=lambda t: abs(t[1] - z)), []).append((x, z))
    out.append(('balcony: 5 two-seat tables, every seat at the rail', f'{len(DECK_TABLES)} tables, {len(DECK_SEATS)} seats, all at x={DECK_SEATS[0][0]}',
                len(DECK_TABLES) == 5 and all(len(v) == 2 for v in seats_per_table.values()) and all(abs(x - DECK[1] + 0.45) < 0.01 for x, _ in DECK_SEATS)))
    closed = indoor_cells_with(gate_closed=True)
    gate_ok = not any(math.dist(c, (IW - 0.05, sum(DECK_DOOR) / 2)) <= 0.2 for c in closed)
    missed = [seat for seat in SEATS if not any(math.dist(seat, c) <= 1.0 for c in closed)]
    out.append(('closed: the gate keeps people off the balcony', 'balcony door not reachable' if gate_ok else 'still reachable', gate_ok))
    out.append(('closed: every indoor seat still reachable', f'{len(SEATS) - len(missed)} of {len(SEATS)}', not missed))
    leaks = outside_reaches_balcony(True)
    out.append(('balcony can be entered only through its door (rail on the south-west edge)', f'seats reachable from outside: {len(leaks)}', not leaks))
    leaks2 = outside_reaches_balcony(False)
    out.append(('comparison: the same without that rail', f'seats reachable from outside: {len(leaks2)} of {len(DECK_SEATS)}', not leaks2))
    furniture = [(x, y, x + w, y + d) for _, _, x, y, w, d in SOLID]
    off = [c for c in PROP_CUPS + PROP_BOOKS + PROP_SHAWLS if not (any(a - 0.05 <= c[0] <= c2 + 0.05 and b - 0.05 <= c[1] <= d + 0.05 for a, b, c2, d in furniture)
                                                                    or any(math.dist(c, seat) <= 0.3 for seat in SEATS))]
    out.append(('indoor prop spots all sit on furniture', f'{len(PROP_CUPS) + len(PROP_BOOKS) + len(PROP_SHAWLS)} spots; off furniture: {off}', not off))
    deck_off = [c for c in PROP_CUPS_DECK + PROP_SHAWLS_DECK
                if not (any(math.dist(c, (t[0], t[1])) <= TABLE_R for t in DECK_TABLES) or any(math.dist(c, seat) <= 0.3 for seat in DECK_SEATS))]
    out.append(('balcony prop spots all sit on a table or chair', f'{len(PROP_CUPS_DECK) + len(PROP_SHAWLS_DECK)} spots; off furniture: {deck_off}', not deck_off))
    still = indoor_cells_with(blocked=[STAFF['attendant']])
    seats_ok = all(any(math.dist(seat, c) <= 1.0 for c in still) for seat in SEATS)
    door_ok = any(math.dist(c, (IW, sum(DECK_DOOR) / 2)) <= 0.11 for c in still) and any(math.dist(c, (sum(REAR_DOOR) / 2, 0)) <= 0.11 for c in still)
    out.append(('an attendant standing at the balcony door blocks nothing', 'doors and seats still reachable' if seats_ok and door_ok else 'blocked', seats_ok and door_ok))
    counter = next(x for x in SOLID if x[0] == 'coffee counter')
    gap = counter[3] - 0.5
    out.append(('working gap behind the coffee counter, at least 1.0 m', f'{gap:.2f} m between the stove shelves and the counter', gap >= 1.0))
    heights = [SPRING_WATER, BRIDGE_WATER, VIEW_WATER, SOUTH_WATER]
    out.append(('water always flows downhill', ' > '.join(f'+{h:.2f}' for h in heights), all(a > b for a, b in zip(heights, heights[1:]))))
    for name, pts, drop in (('rear door to bridge', REAR_PATH[:4], FLOOR - BRIDGE_DECK), ('bridge to spring bank', REAR_PATH[4:], BRIDGE_DECK - 1.7)):
        g = drop / base.length(pts)
        out.append((f'path {name}, within 1:12', f'{g:.1%} over {base.length(pts):.1f} m', g <= 1 / 12))
    clash = [(x, z) for x, z, r in SCREEN if any(base.segment_distance((x, z), a, b) < r + 0.5 for a, b in zip(REAR_PATH, REAR_PATH[1:]))]
    out.append(('screen leaves the path clear (0.5 m)', f'clashes {clash}', not clash))
    bad = {n: f'{v:.0%}' for n, p in VIEWPOINTS.items() if (v := pool_visible(p))}
    out.append((f'spring pool hidden from {len(VIEWPOINTS)} spots', f'visible from: {bad or "none"}', not bad))
    return out


def plan_sheet():
    s = base.Sheet(1560, 920, 'Round 3 with your changes, sheet 1: floor plan and site')
    k, ox, oy = 74, 55, 125
    P = lambda u, v: (ox + u * k, oy + v * k)
    s.text(ox - 26, 80, f'Ground floor, 12 × 9 m outside ({IW * ID:.0f} m² inside). North is up.', 15, 'start', weight=600)
    s.rect(*P(-WALL, -WALL), (IW + 2 * WALL) * k, (ID + 2 * WALL) * k, '#6a5444')
    s.rect(*P(0, 0), IW * k, ID * k, '#f0e2c8')
    s.rect(*P(MAIN_DOOR[0], ID), (MAIN_DOOR[1] - MAIN_DOOR[0]) * k, WALL * k, '#f0e2c8')
    s.rect(*P(REAR_DOOR[0], -WALL), (REAR_DOOR[1] - REAR_DOOR[0]) * k, WALL * k, '#f0e2c8')
    for a, b in (BAY_GLASS, TALL_GLASS):
        s.rect(*P(IW + 0.14, a), 0.2 * k, (b - a) * k, '#ffc45e', '#7a4a20')
    s.rect(*P(IW, DECK_DOOR[0]), WALL * k, (DECK_DOOR[1] - DECK_DOOR[0]) * k, '#f0e2c8', '#7a4a20', extra='stroke-dasharray="5 4"')
    for a, b in ((0.4, 2.0), (5.3, 6.9), (9.5, 10.8)):
        s.rect(*P(a, ID + 0.12), (b - a) * k, 0.16 * k, '#ffc45e')
    for u, v, w, d, c in ((4.7, 2.55, 2.85, 1.6, '#9d4b40'), (1.8, 3.25, 2.5, 2.5, '#41566b')):
        s.rect(*P(u, v), w * k, d * k, c, rx=10, extra='opacity="0.28"')
    s.circle(*P(6.1, 1.8), 0.75 * k, '#c9bda8', extra='opacity="0.7"')
    colours = {'wood': '#a87649', 'soft': '#6f8068', 'dark': '#332a26', 'wall': '#6b3f26'}
    for name, kind, u, v, w, d in SOLID:
        if name == 'bukhari':
            s.circle(*P(u + w / 2, v + d / 2), w / 2 * k, colours[kind], '#111')
            s.circle(*P(u + w / 2, v + d / 2), 0.14 * k, '#ff8b2d')
        else:
            s.rect(*P(u, v), w * k, d * k, colours[kind], '#2b1d12', 5)
    for u, v in SEATS:
        s.rect(*P(u - 0.21, v - 0.21), 0.42 * k, 0.42 * k, '#d9b47c', '#2b1d12', 9)
    for u, v in PENDANTS:
        s.circle(*P(u, v), 8, '#ffcf5a', '#8a5a10')
    for u, v, label, colour in ((1.7, 0.3, 'stove, kettles', '#fff'), (2.75, 1.88, 'coffee counter', '#fff'), (4.5, 0.48, 'cup wall', '#2b1d12'),
                                (6.1, 2.72, 'bukhari', '#2b1d12'), (6.1, 4.05, 'two armchairs', '#2b1d12'), (9.3, 1.4, 'stream-bay', '#2b1d12'),
                                (9.3, 1.68, 'window seat, 4', '#2b1d12'), (9.35, 3.2, 'mountain view', '#2b1d12'), (3.9, ID - 0.15, 'main door', '#2b1d12'),
                                (7.85, 0.35, 'to the stream', '#2b1d12'), (8.47, ID - 0.25, 'piano', '#fff'), (3.05, 2.95, 'café table, 4', '#2b1d12'),
                                (1.07, 6.75, 'window table', '#2b1d12'), (6.0, 6.75, 'window table', '#2b1d12'), (10.4, 6.75, 'balcony door', '#2b1d12')):
        s.text(*P(u, v), label, 13, fill=colour)
    for u, v, label in ((0.62, 3.75, 'bookshelves'), (0.5, 6.0, 'map and postcards')):
        x, y = P(u, v)
        s.text(x, y, label, 13, extra=f'transform="rotate(-90 {x} {y})"')
    for name, (u, v) in ANCHORS.items():
        x, y = P(u, v)
        s.circle(x, y, 11, '#175e54', '#fff')
        s.text(x, y + 4, name[0], 12, fill='#fff')
    s.text(ox - 26, 860, f'{len(SEATS)} places inside (with the piano stool) + {len(DECK_SEATS)} on the balcony.   Yellow dots: pendant lamps.   1 chai sound   2 soft stream sound   3 host', 14, 'start')

    m, sx, sz = 22, 1045, 125
    S = lambda x, z: (sx + (x - 18) * m, sz + (z + 43) * m)
    s.text(sx, 80, 'Site: the balcony sits at the water’s edge', 15, 'start', weight=600)
    s.rect(sx, sz, 22 * m, 32 * m, '#dbe3ea')
    s.circle(*S(*SPRING), POOL_R * m, '#6ea9c9', '#35718f')
    s.circle(*S(37.2, -41.3), 0.6 * m, '#f08a2c')
    s.poly([S(*p) for p in UPPER], stroke='#6ea9c9', width=NARROW * m, closed=False)
    s.poly([S(*p) for p in LOWER], stroke='#6ea9c9', width=NARROW * m, closed=False)
    s.poly([S(NEAR_EDGE, REACH_Z[0]), S(NEAR_EDGE + WIDE, REACH_Z[0] + 0.5), S(NEAR_EDGE + WIDE, REACH_Z[1]), S(NEAR_EDGE, REACH_Z[1])], '#6ea9c9')
    s.poly([S(*p) for p in REAR_PATH], stroke='#a5845c', width=0.9 * m, closed=False, extra='stroke-dasharray="14 6"')
    s.rect(*S(CAFE[0], CAFE[2]), 12 * m, 9 * m, '#7a543d', '#3b2417')
    s.rect(*S(DECK[0], DECK[2]), (DECK[1] - DECK[0]) * m, (DECK[3] - DECK[2]) * m, '#cdb08a', '#6b4a30')
    s.poly([S(DECK[0], DECK[2]), S(DECK[1], DECK[2]), S(DECK[1], DECK[3]), S(DECK[0], DECK[3])], stroke='#2e1b0f', width=3, closed=False, extra='stroke-dasharray="3 4"')
    for t in DECK_TABLES:
        s.circle(*S(*t), TABLE_R * m, '#a87649', '#2b1d12')
    for seat in DECK_SEATS:
        s.circle(*S(*seat), 0.2 * m, '#d9b47c', '#2b1d12')
    for z in (-21.0, -19.0, -15.0):
        s.circle(*S(33.45, z), 5, '#ffb347', '#6b3f10')
    s.poly([S(DECK[0], DECK[3]), S(DECK[0], -17.5)], stroke='#2e1b0f', width=5, closed=False)
    for a, b in (BAY_GLASS, TALL_GLASS):
        s.poly([S(31, CAFE[2] + WALL + a), S(31, CAFE[2] + WALL + b)], stroke='#ffc45e', width=6, closed=False)
    s.rect(*S(BRIDGE[0][0], BRIDGE[0][1] - 0.8), 3.6 * m, 1.6 * m, '#5a351f', '#2b1d12')
    for x, z, r in SCREEN:
        s.circle(*S(x, z), r * m, '#2f5c43', '#1f4030')
    for x, z, label, colour in ((24.5, -22, 'café 12 × 9', '#fff'), (31, -37.9, 'hidden spring', '#10303f'), (27.6, -32.2, 'tall deodars and rocks', '#fff'),
                                (38.6, -27.2, 'footbridge', '#2b1d12'), (28.6, -24.6, 'bay seats ›', '#fff'), (29.0, -15.6, 'balcony ›', '#2b1d12'),
                                (37.3, -42.5, 'small fire', '#2b1d12'), (37.8, -12.6, 'stream', '#10303f')):
        s.text(*S(x, z), label, 13, fill=colour)
    s.text(sx, sz + 32 * m + 24, 'Dashed: the one path to the spring. Orange dots: lanterns.', 13, 'start')
    s.save('1-plan-and-site.svg')


def outside_sheet():
    s = base.Sheet(1560, 1400, 'Round 3 with your changes, sheet 2: the outside, Himalayan with European touches (flat sketch)')
    rng = random.Random(7)
    m = 62

    def view(top, ground, ox, title):
        s.add(f'<linearGradient id="sky{top}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27345c"/><stop offset="1" stop-color="#b1a8c4"/></linearGradient>')
        s.rect(28, top, 1504, ground - top + 96, f'url(#sky{top})', rx=6)
        s.poly([(28, ground), (250, top + 190), (430, top + 300), (720, top + 140), (960, top + 300), (1250, top + 170), (1532, top + 320), (1532, ground)], '#6f7ca3')
        s.rect(28, ground, 1504, 96, '#cbd5ea')
        for _ in range(190):
            s.circle(rng.uniform(32, 1528), rng.uniform(top + 4, ground + 90), rng.uniform(0.8, 2.2), '#fff', extra='opacity="0.8"')
        s.text(48, top + 30, title, 17, 'start', '#fff', 600)
        return lambda x, y: (ox + x * m, ground - y * m)

    def tree(E, x, h):
        for i in range(4):
            b, half = h * (0.15 + i * 0.2), 1.1 - i * 0.2
            s.poly([E(x - half, b), E(x, b + h * 0.34), E(x + half, b)], '#1d3b35')
            s.poly([E(x - half * 0.45, b + h * 0.19), E(x, b + h * 0.34), E(x + half * 0.45, b + h * 0.19)], '#e9eefb')

    def courses(E, a, b, top=2.8):
        s.rect(*E(a - 0.18, 0.4), (b - a + 0.36) * m, 0.4 * m, '#6e6a66')
        y, i = 0.4, 0
        while y < top - 0.01:
            h = min(0.34 if i % 2 == 0 else 0.17, top - y)
            proud = 0.12 if i % 2 else 0.0
            s.rect(*E(a - proud, y + h), (b - a + 2 * proud) * m, h * m, '#4a2e1e' if i % 2 else '#928a80')
            if i % 2 == 0:
                x = a + 0.08
                while x < b - 0.28:
                    w = rng.uniform(0.25, 0.65)
                    s.rect(*E(x, y + h - 0.02), min(w, b - x - 0.05) * m, (h - 0.04) * m, rng.choice(['#9b9186', '#857d75', '#a69c90']), rx=3)
                    x += w + 0.03
            y, i = y + h, i + 1

    def window(E, a, w, y0, h, box=True, panes=2):
        s.rect(*E(a - 0.1, y0 + h + 0.1), (w + 0.2) * m, (h + 0.2) * m, '#2c170c')
        s.rect(*E(a, y0 + h), w * m, h * m, '#ffc766')
        for j in range(1, panes):
            s.rect(*E(a + w * j / panes - 0.03, y0 + h), 0.06 * m, h * m, '#3a2112')
        s.rect(*E(a, y0 + h * 0.7), w * m, 0.05 * m, '#3a2112')
        if box:
            for j in range(int(w / 0.16)):
                x = a + 0.06 + j * 0.16
                s.circle(*E(x, y0 - 0.04 + rng.uniform(-0.03, 0.06)), 8, rng.choice(['#244a36', '#2f5b41']))
                if j % 3 == 1:
                    s.circle(*E(x + 0.05, y0), 3.2, '#b32b2b')
                if j % 2 == 0:
                    s.circle(*E(x, y0 + 0.09), 3.6, '#f3f5fd')
            s.rect(*E(a - 0.12, y0 - 0.06), (w + 0.24) * m, 0.25 * m, '#6b3f22', '#2c170c', 2)

    def lantern(E, x, y):
        s.circle(*E(x, y), 22, '#ffb347', extra='opacity="0.25"')
        s.rect(E(x, y)[0] - 6, E(x, y)[1] - 9, 12, 18, '#ffd27a', '#2c170c', 3)

    def open_rail(E, a, b, posts):
        s.rect(*E(a, 0.2), (b - a) * m, 0.1 * m, '#2e1b0f')          # toe board
        s.rect(*E(a, 1.05), (b - a) * m, 0.07 * m, '#2e1b0f')        # top rail
        for h in (0.75, 0.42):
            s.rect(*E(a, h), (b - a) * m, 0.03 * m, '#2e1b0f')       # thin rods
        for i in range(posts + 1):
            s.rect(*E(a + (b - a) * i / posts - 0.035, 1.04), 0.07 * m, 1.04 * m, '#2e1b0f')

    def deck_base(E, a, b, posts):
        xs = [a + 0.1 + (b - a - 0.35) * i / posts for i in range(posts + 1)]
        for x in xs:
            s.rect(*E(x, 0), 0.22 * m, 1.0 * m, '#5a3a22', '#2e1b0f', 2)     # visible timber stilts
        for x0, x1 in zip(xs, xs[1:]):
            s.poly([E(x0 + 0.22, -0.22), E(x1, -0.85)], stroke='#4a2e1a', width=4, closed=False)
            s.poly([E(x0 + 0.22, -0.85), E(x1, -0.22)], stroke='#4a2e1a', width=4, closed=False)
        s.rect(*E(a, 0.04), (b - a) * m, 0.2 * m, '#6a4326', '#2e1b0f')

    def stream(E, a, b, rocks):
        s.poly([E(a, -0.95), E(b, -0.95), E(b, -1.4), E(a, -1.4)], '#4d89ad')
        for i in range(int((b - a) / 0.9)):
            x = a + 0.3 + i * 0.9
            s.poly([E(x, -1.15 - (i % 3) * 0.07), E(x + 0.45, -1.15 - (i % 3) * 0.07)], stroke='#bfe0f2', width=2, closed=False)
        for x in rocks:
            r = rng.uniform(12, 20)
            s.circle(*E(x, -0.95), r, '#7b7a80')
            s.circle(E(x, -0.95)[0], E(x, -0.95)[1] - r * 0.55, r * 0.6, '#eef2fb')

    def flue(E, x, y0, y1):
        s.rect(*E(x, y1), 0.22 * m, (y1 - y0) * m, '#3b3a3d')
        s.rect(*E(x - 0.1, y1 + 0.12), 0.42 * m, 0.1 * m, '#2a292c')
        for i in range(4):
            s.circle(*E(x + 0.35 + i * 0.28, y1 + 0.32 + i * 0.17), 8 + i * 4, '#e8e8f2', extra=f'opacity="{0.5 - i * 0.09:.2f}"')

    # East: looking west, so south is on the left. x_e = -17.5 - z
    E = view(62, 640, 520, 'East, seen from across the stream: stream balcony on the left, bay window seat on the right')
    for x, h in ((-6.4, 4.6), (-5.1, 6.0), (11.9, 5.2), (13.4, 6.6), (14.9, 4.4)):
        tree(E, x, h)
    courses(E, 0, 9)
    s.poly([E(0, 2.8), E(0, 4.4), E(4.5, 7.4), E(9, 4.4), E(9, 2.8)], '#6a4125')
    flue(E, 2.1, 5.7, 7.5)
    outline = [E(1.2, 0.0), E(1.2, 4.55), E(4.5, 6.7), E(5.45, 6.1), E(5.45, 0.0)]
    s.poly(outline, '#ffbf5e', '#2c170c', 12)
    for x, top in ((2.05, 5.1), (2.9, 5.65), (3.75, 6.2), (4.6, 6.62)):
        s.rect(*E(x - 0.035, top), 0.07 * m, top * m, '#3a2112')
    for y in (2.35, 4.5):
        s.rect(*E(1.2, y + 0.05), 4.25 * m, 0.1 * m, '#3a2112')
    for x in (2.45, 3.35, 4.2):
        s.poly([E(x, 4.4), E(x, 3.4)], stroke='#4a2c14', width=2, closed=False)
        s.circle(*E(x, 3.3), 11, '#fff2c4', '#8a5a10')
    window(E, 5.85, 2.65, SILL, 1.75, box=False, panes=4)
    for x in (6.2, 6.87, 7.53, 8.2):   # the four bay seats seen through the glass
        s.circle(*E(x, 1.28), 11, '#5a2f1f', extra='opacity="0.8"')
        s.rect(*E(x - 0.2, 1.1), 0.4 * m, 0.45 * m, '#7a3d2c', rx=8, extra='opacity="0.8"')
    window(E, 0.3, 0.55, 0.95, 1.2)
    for a, b in ((-0.75, 4.5), (4.5, 9.75)):
        ya, yb = (4.0, 7.48) if a < 4 else (7.48, 4.0)
        s.poly([E(a, ya), E(b, yb), E(b, yb + 0.3), E(a, ya + 0.3)], '#3f4657')
        s.poly([E(a, ya + 0.28), E(b, yb + 0.28), E(b, yb + 0.55), E(a, ya + 0.55)], '#f3f5fd')
    lantern(E, 1.0, 2.35)
    lantern(E, 8.75, 2.4)
    deck_base(E, -3.2, 5.3, 6)
    for i, x in enumerate((4.45, 2.75, 1.05, -0.65, -2.35)):
        blanket = ('#9c3d35', '#3f5f78', '#8a6a2f', '#9c3d35', '#3f5f78')[i]
        for side in (-0.52, 0.52):
            s.rect(*E(x + side - 0.04, 0.95), 0.08 * m, 0.93 * m, '#5a3a22')
            s.rect(*E(x + side - 0.2, 0.46), 0.4 * m, 0.08 * m, '#5a3a22')
        s.poly([E(x + 0.34, 0.97), E(x + 0.62, 0.97), E(x + 0.68, 0.5), E(x + 0.3, 0.5)], blanket)
        s.rect(*E(x - 0.3, 0.76), 0.6 * m, 0.07 * m, '#8a5c36', '#2e1b0f')
        s.rect(*E(x - 0.03, 0.72), 0.06 * m, 0.7 * m, '#4a2e1a')
        s.circle(*E(x, 0.9), 15, '#ffb347', extra='opacity="0.3"')
        s.rect(E(x, 0.9)[0] - 4, E(x, 0.9)[1] - 6, 8, 12, '#ffd27a', '#2c170c', 2)
    open_rail(E, -3.2, 5.3, 8)
    for x in (-3.15, 1.2, 5.25):
        lantern(E, x, 1.4)
    stream(E, -5.8, 15.2, (-4.9, -3.4, 6.4, 8.1, 13.6))
    for i in range(9):   # footbridge, flat deck
        s.rect(*E(10.0 + i * 0.28, -0.4), 0.24 * m, 0.13 * m, '#68401f', '#2c170c')
    for x in (10.05, 11.25, 12.45):
        s.rect(*E(x, 0.35), 0.07 * m, 0.78 * m, '#3f2514')
    s.rect(*E(10.0, 0.38), 2.55 * m, 0.07 * m, '#3f2514')
    for x, y, label in ((-1.0, 1.85, 'stream balcony, open railing'), (7.2, -0.35, 'bay window seat, 4'), (11.3, 0.75, 'footbridge'), (2.6, -1.25, 'stream')):
        s.text(*E(x, y), label, 14, fill='#10182f' if y < 0 else '#fff', weight=600)

    # South: x_e = x - 19
    E = view(790, 1290, 270, 'South: the main entrance. The balcony and stream are at the right-hand end')
    for x, h in ((-2.9, 5.4), (-1.4, 4.0), (18.0, 4.6), (19.4, 6.0)):
        tree(E, x, h)
    courses(E, 0, 12)
    s.rect(*E(0, 4.75), 12 * m, 1.95 * m, '#6a4125')
    flue(E, 6.1, 5.8, 6.9)
    x = 0.45
    while x < 11.1:
        s.add(f'<path d="M{E(x, 3.3)[0]:.1f},{E(x, 3.3)[1]:.1f} V{E(x, 4.05)[1]:.1f} Q{E(x + .4, 4.65)[0]:.1f},{E(x + .4, 4.65)[1]:.1f} {E(x + .8, 4.05)[0]:.1f},{E(x + .8, 4.05)[1]:.1f} V{E(x, 3.3)[1]:.1f} Z" fill="#ffcb72" stroke="#2c170c" stroke-width="4"/>')
        s.rect(*E(x + 0.38, 4.2), 0.04 * m, 0.9 * m, '#6e4423')
        x += 1.3
    s.rect(*E(-0.55, 3.02), 13.0 * m, 0.22 * m, '#35200f')
    s.rect(*E(-0.55, 3.74), 13.0 * m, 0.09 * m, '#35200f')
    x = -0.5
    while x < 12.4:
        s.rect(*E(x, 3.68), 0.065 * m, 0.68 * m, '#43291a')
        x += 0.25
    for x in (-0.5, 3.8, 8.1, 12.3):
        s.rect(*E(x, 4.85), 0.15 * m, 2.05 * m, '#35200f')
    for a, w in ((0.85, 1.5), (5.7, 1.5), (9.6, 1.4)):
        window(E, a, w, 0.95, 1.25)
    s.rect(*E(3.35, 2.55), 1.9 * m, 2.55 * m, '#2c170c')
    s.rect(*E(3.5, 2.4), 1.6 * m, 2.4 * m, '#6a3c1e')
    for x in (3.62, 4.36):
        for y in (2.2, 1.1):
            s.rect(*E(x, y), 0.62 * m, 0.92 * m, 'none', '#d09656', 4, 'stroke-width="3"')
            s.circle(*E(x + 0.31, y - 0.46), 11, 'none', '#d09656', 'stroke-width="2"')
    s.poly([E(-0.9, 4.8), E(0.1, 6.55), E(12.0, 6.55), E(12.75, 4.8)], '#3f4657')
    snow, x = [E(-0.9, 4.95), E(0.1, 6.82), E(12.0, 6.82), E(12.75, 4.95)], 12.6
    while x > -0.8:
        t = min(1.0, (x + 0.9) / 1.1, (12.75 - x) / 0.9)
        snow.append(E(x, 4.98 + 1.2 * t + rng.uniform(-0.1, 0.08)))
        x -= 0.55
    s.poly(snow, '#f3f5fd')
    lantern(E, 3.05, 2.1)
    lantern(E, 5.45, 2.1)
    s.rect(*E(2.6, 2.99), 3.4 * m, 0.4 * m, '#f0e4c8', '#2c170c', 4)
    s.text(*E(4.3, 2.69), 'International Café', 21, extra='font-family="Kalam, Segoe Print, cursive"')
    deck_base(E, 12.0, 14.6, 2)
    open_rail(E, 12.0, 14.6, 3)
    lantern(E, 14.55, 1.4)
    stream(E, 14.7, 17.0, (14.75, 16.95))
    s.text(*E(13.3, 1.65), 'balcony', 14, fill='#fff', weight=600)
    s.text(*E(15.85, -1.65), 'stream', 14, fill='#10182f', weight=600)
    s.save('2-outside.svg')


def section_sheet():
    s = base.Sheet(1400, 1050, 'Round 3 with your changes, sheet 3: the water from the window seat and the balcony (side view, looking north)')
    m, left = 115, 27.9

    def panel(top, title, seat_x, deck, note):
        P = lambda x, h: (50 + (x - left) * m, top + (4.2 - h) * m)
        s.text(40, top - 8, title, 17, 'start', weight=600)
        far = NEAR_EDGE + WIDE
        s.poly([P(CAFE[1], FLOOR)] + [P(x, h) for x, h in SHORE] + [P(NEAR_EDGE, VIEW_WATER - 0.3), P(far, VIEW_WATER - 0.3), P(far + 0.4, 1.75),
                P(37.5, 1.85), P(37.5, 0.75), P(left, 0.75), P(left, FLOOR)], '#c3b39a', '#7d6a52')
        s.poly([P(NEAR_EDGE, VIEW_WATER), P(far + 0.08, VIEW_WATER), P(far, VIEW_WATER - 0.3), P(NEAR_EDGE, VIEW_WATER - 0.3)], '#5f9fc4')
        s.rect(*P(left, FLOOR), (CAFE[1] - left) * m, 0.09 * m, '#8a5c36')
        if deck:
            s.rect(*P(CAFE[1], FLOOR), (DECK[1] - CAFE[1]) * m, 0.1 * m, '#8a5c36', '#2e1b0f')
            s.rect(*P(DECK[1] - 0.12, FLOOR - 0.1), 0.07 * m, (FLOOR - 0.1 - 1.2) * m, '#4a2e1a')
            for h in (1.0, 0.55):
                s.circle(*P(DECK[1] - 0.04, FLOOR + h), 4, '#2e1b0f')
            s.rect(*P(DECK[1] - 0.06, FLOOR + 1.0), 0.04 * m, 1.0 * m, '#2e1b0f', extra='opacity="0.35"')
        else:
            s.rect(*P(CAFE[1] - WALL, FLOOR + SILL), WALL * m, SILL * m, '#6a4326')
            s.rect(*P(CAFE[1] - 0.08, 4.15), 0.06 * m, (4.15 - FLOOR - SILL) * m, '#bfe0ee', '#4d7f98')
            s.rect(*P(world(10.7, 0)[0], FLOOR + LEDGE), 0.45 * m, 0.07 * m, '#a87649', '#2b1d12')
            s.rect(*P(world(10.9, 0)[0], FLOOR + LEDGE - 0.07), 0.06 * m, (LEDGE - 0.07) * m, '#6a4326')
        hx, hy = P(seat_x, FLOOR + EYE)
        s.circle(hx - 9, hy, 15, '#a8644a')
        s.poly([(hx - 13, hy + 15), P(seat_x - 0.25, FLOOR + 0.45), P(seat_x + 0.12, FLOOR + 0.45)], '#7d2f2b')
        edges = [(DECK[1], FLOOR + TOE)] if deck else [(world(10.7, 0)[0], FLOOR + LEDGE), (world(11.15, 0)[0], FLOOR + LEDGE), (CAFE[1] - WALL, FLOOR + SILL), (CAFE[1], FLOOR + SILL)]
        shown = water_in_view(seat_x, edges, WIDE)
        nearest = far - shown + 0.005
        for x in (nearest, far - 0.02):
            s.poly([(hx, hy), P(x, VIEW_WATER)], stroke='#2e7d46', width=2.5, closed=False, extra='stroke-dasharray="10 6"')
        s.poly([P(nearest, VIEW_WATER + 0.01), P(far, VIEW_WATER + 0.01)], stroke='#2e7d46', width=6, closed=False)
        s.text(*P(NEAR_EDGE + WIDE / 2, 0.9), f'stream, {WIDE} m wide', 14, weight=600)
        s.text(1360, top + 40, f'{shown:.1f} m of the water in view', 18, 'end', '#2e7d46', 700)
        s.text(1360, top + 64, note, 13, 'end')

    panel(110, 'A. Stream-bay window seat (all four seats are the same distance from the glass)', world(BAY[0][0], 0)[0], False, 'sill 45 cm, table 65 cm high')
    panel(580, 'B. Balcony, seat beside the open railing', 33.15, True, f'balcony floor {FLOOR - VIEW_WATER:.2f} m above the water')
    s.text(40, 1030, 'Green bar: the part of the water seen. Railing posts and bars, other people and uneven snow are not tested. All heights are assumed.', 13, 'start')
    s.save('3-stream-view.svg')


def spots_sheet():
    s = base.Sheet(1600, 900, 'Round 3 with your changes, sheet 4: host closing control and reserved spots')
    k, ox, oy = 56, 40, 130
    P = lambda u, v: (ox + u * k, oy + v * k)
    s.text(ox, 80, 'Reserved spots (inside)', 15, 'start', weight=600)
    s.rect(*P(-WALL, -WALL), (IW + 2 * WALL) * k, (ID + 2 * WALL) * k, '#6a5444')
    s.rect(*P(0, 0), IW * k, ID * k, '#f0e2c8')
    for (a, b), v in ((MAIN_DOOR, ID), (REAR_DOOR, -WALL)):
        s.rect(*P(a, v), (b - a) * k, WALL * k, '#f0e2c8')
    s.rect(*P(IW, DECK_DOOR[0]), WALL * k, (DECK_DOOR[1] - DECK_DOOR[0]) * k, '#f0e2c8')
    for a, b in (BAY_GLASS, TALL_GLASS):
        s.rect(*P(IW + 0.14, a), 0.2 * k, (b - a) * k, '#ffc45e', '#7a4a20')
    colours = {'wood': '#a87649', 'soft': '#6f8068', 'dark': '#332a26', 'wall': '#6b3f26'}
    for name, kind, u, v, w, d in SOLID:
        if name == 'bukhari':
            s.circle(*P(u + w / 2, v + d / 2), w / 2 * k, colours[kind], '#111')
        else:
            s.rect(*P(u, v), w * k, d * k, colours[kind], '#2b1d12', 4)
    for u, v in SEATS:
        s.rect(*P(u - 0.21, v - 0.21), 0.42 * k, 0.42 * k, '#d9b47c', '#2b1d12', 8)

    def cup(x, y, scale=1.0):
        s.circle(x, y, 6 * scale, '#fff', '#2b1d12')
        s.poly([(x - 3, y - 8 * scale), (x - 1, y - 14 * scale), (x + 2, y - 18 * scale)], stroke='#7a6f66', width=2, closed=False)

    def book(x, y):
        s.rect(x - 9, y - 6, 18, 12, '#f8f2e0', '#2b1d12', 1)
        s.poly([(x, y - 6), (x, y + 6)], stroke='#2b1d12', width=1.5, closed=False)

    def shawl(x, y):
        s.poly([(x - 8, y - 7), (x + 9, y - 5), (x + 7, y + 8), (x - 7, y + 6)], '#b2362f', '#5c1511')

    for u, v in PROP_CUPS:
        cup(*P(u, v))
    for u, v in PROP_BOOKS:
        book(*P(u, v))
    for u, v in PROP_SHAWLS:
        shawl(*P(u, v))
    s.poly([P(*GATE[0]), P(*GATE[1])], stroke='#1f5c4a', width=6, closed=False, extra='stroke-dasharray="6 4"')
    for name, (u, v) in STAFF.items():
        x, y = P(u, v)
        s.poly([(x, y - 14), (x + 14, y), (x, y + 14), (x - 14, y)], '#1f5c4a', '#fff')
        s.text(x, y + 4, name[0].upper(), 12, fill='#fff', weight=700)
    sx, sy = P(*SIGN_SPOT)
    s.rect(sx - 18, sy - 10, 14, 20, '#f6ecd0', '#5a3a1a', 2)
    ly = oy + (ID + 0.9) * k
    for i, (kind, text) in enumerate((('cup', 'steaming cup, 5 inside + 3 on the balcony'), ('book', 'open book, 2'), ('shawl', 'shawl on a chair, 2 + 1 on the balcony'),
                                      ('staff', 'barista (B) behind the counter; attendant (A) beside the balcony door'), ('gate', 'gate and sign: only used when the host closes the balcony'))):
        x, y = ox + 14, ly + i * 30
        {'cup': lambda: cup(x, y), 'book': lambda: book(x, y), 'shawl': lambda: shawl(x, y),
         'staff': lambda: s.poly([(x, y - 11), (x + 11, y), (x, y + 11), (x - 11, y)], '#1f5c4a', '#fff'),
         'gate': lambda: s.poly([(x - 10, y), (x + 10, y)], stroke='#1f5c4a', width=5, closed=False, extra='stroke-dasharray="6 4"')}[kind]()
        s.text(x + 28, y + 5, text, 14, 'start')
    s.text(ox, ly + 5 * 30 + 10, 'Props are small and sit on furniture, so they never block walking. Staff spots stay clear of doors and routes.', 13, 'start')

    # balcony detail: open and closed, plan view
    m = 40
    for col, closed in enumerate((False, True)):
        x0 = 790 + col * 405
        S = lambda x, z, x0=x0: (x0 + (x - 28.6) * m, 150 + (z + 27.0) * m)
        s.text(x0, 112, 'Balcony OPEN' if not closed else 'Balcony CLOSED by the host', 16, 'start', '#1f5c4a' if not closed else '#a8322a', 700)
        s.rect(*S(28.6, -27.0), 9.2 * m, 13.2 * m, '#dbe3ea')
        s.poly([S(NEAR_EDGE, REACH_Z[0]), S(NEAR_EDGE + WIDE, REACH_Z[0] + 0.5), S(NEAR_EDGE + WIDE, REACH_Z[1]), S(NEAR_EDGE, REACH_Z[1])], '#6ea9c9')
        s.rect(*S(28.6, CAFE[2]), (CAFE[1] - 28.6) * m, (CAFE[3] - CAFE[2]) * m, '#7a543d', '#3b2417')
        s.poly([S(31, CAFE[2] + WALL + BAY_GLASS[0]), S(31, CAFE[2] + WALL + BAY_GLASS[1])], stroke='#ffc45e', width=6, closed=False)
        s.poly([S(31, CAFE[2] + WALL + TALL_GLASS[0]), S(31, CAFE[2] + WALL + TALL_GLASS[1])], stroke='#ffc45e', width=6, closed=False)
        s.rect(*S(*(DECK[0], DECK[2])), (DECK[1] - DECK[0]) * m, (DECK[3] - DECK[2]) * m, '#cdb08a', '#6b4a30')
        s.poly([S(DECK[0], DECK[3]), S(DECK[0], -17.5)], stroke='#2e1b0f', width=4, closed=False)
        fade = 'opacity="0.35"' if closed else ''
        for tx, tz in DECK_TABLES:
            s.circle(*S(tx, tz), TABLE_R * m, '#a87649', '#2b1d12', extra=fade)
        for sx_, sz_ in DECK_SEATS:
            s.circle(*S(sx_, sz_), 0.2 * m, '#d9b47c', '#2b1d12', extra=fade)
        for z in (-21.0, -19.0, -15.0):
            s.circle(*S(33.45, z), 5, '#6a6a6e' if closed else '#ffb347', '#444' if closed else '#6b3f10')
        if not closed:
            for cx, cz in PROP_CUPS_DECK:
                cup(*S(cx, cz), 0.8)
            for cx, cz in PROP_SHAWLS_DECK:
                shawl(*S(cx, cz))
            for i in range(2):
                s.rect(*S(32.4, -19.9 + i * 1.2), 0.5 * m, 0.4 * m, '#9c3d35', rx=3)
        gx, gz = world(*GATE[0])[0], world(*GATE[0])[1]
        gz2 = world(*GATE[1])[1]
        if closed:
            s.poly([S(gx, gz), S(gx, gz2)], stroke='#a8322a', width=7, closed=False)
            fx, fy = S(gx - 0.5, (gz + gz2) / 2)
            s.rect(fx - 22, fy - 16, 22, 32, '#f6ecd0', '#5a3a1a', 2)
            for j in range(4):
                s.poly([(fx - 18, fy - 10 + j * 7), (fx - 5, fy - 10 + j * 7)], stroke='#9a8a6a', width=1.5, closed=False)
            s.text(fx - 11, fy - 36, 'sign: words', 11)
            s.text(fx - 11, fy - 24, 'added later', 11)
            for j, line in enumerate(('Closed: chairs unavailable,', 'lanterns dimmed, props hidden,', 'gate and sign at the door')):
                s.text(x0, 150 + 13.2 * m + 22 + j * 18, line, 13, 'start', '#a8322a' if j == 0 else '#2b1d12')
        else:
            s.poly([S(gx, gz), S(gx, gz2)], stroke='#1f5c4a', width=4, closed=False, extra='stroke-dasharray="5 5"')
        ax, az = world(*STAFF['attendant'])
        s.poly([(S(ax, az)[0], S(ax, az)[1] - 11), (S(ax, az)[0] + 11, S(ax, az)[1]), (S(ax, az)[0], S(ax, az)[1] + 11), (S(ax, az)[0] - 11, S(ax, az)[1])], '#1f5c4a', '#fff')
        s.text(S(ax, az)[0], S(ax, az)[1] + 4, 'A', 11, fill='#fff', weight=700)
        s.text(*S(30.0, -24.4), 'inside', 12, fill='#fff')
    s.text(790, 150 + 13.2 * m + 100, 'Closing is one switch for the host. Everyone inside keeps the bay seats, the glass tables and the rest of the café,', 13, 'start')
    s.text(790, 150 + 13.2 * m + 120, 'so people gather together when attendance is low. The sign words are decided later.', 13, 'start')
    s.save('4-host-and-spots.svg')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    plan_sheet()
    outside_sheet()
    section_sheet()
    spots_sheet()
    for name, detail, ok in checks():
        print(f'{"PASS" if ok else "FAIL"}  {name}: {detail}')
    print(f'indoor seats {len(SEATS)} (incl. piano stool); balcony {len(DECK_SEATS)} at {len(DECK_TABLES)} tables; '
          f'balcony {DECK[1] - DECK[0]:.1f} x {DECK[3] - DECK[2]:.1f} m; balcony floor {FLOOR - VIEW_WATER:.2f} m above water')
