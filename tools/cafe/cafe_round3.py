"""International Café sketches, round 3: 12 x 9 m, east glass gable, south terrace. Design only, not app code.

    python tools/cafe/cafe_round3.py

Writes three SVG sheets to docs/cafe/v3/ and prints the checks. Metres; x east, z south, as in the app.
Standard library only; the drawing helper comes from cafe_sketches.py.
"""
import math
import random
from pathlib import Path

import cafe_sketches as base

OUT = Path(__file__).resolve().parents[2] / 'docs' / 'cafe' / 'v3'
base.OUT = OUT
R, WALL = base.R, base.WALL

# --- site (centre unchanged) ---
CAFE = (19.0, 31.0, -26.5, -17.5)      # 12 x 9 m: x0, x1, z0, z1
TERRACE = (21.0, 31.0, -17.5, -13.5)   # south side, 10 x 4 m, never east of the glass wall
SPRING, POOL_R = base.SPRING, base.POOL_R
STREAM = [(33.9, -36.8), (37.0, -34.6), (37.5, -31.0), (37.1, -28.6), (37.0, -25.0), (37.0, -18.5), (37.4, -15.0), (37.9, -11.0)]
STREAM_W = 1.4
BRIDGE = ((35.3, -28.6), (38.9, -28.6))
REAR_PATH = [(27.25, -26.5), (29.5, -28.6), (32.0, -29.3), BRIDGE[0], BRIDGE[1], (39.7, -31.0), (39.9, -35.2), (37.4, -37.8), (34.6, -38.0)]
SCREEN = [(23.2, -31.4, 1.4), (25.6, -32.2, 1.5), (28.1, -32.6, 1.5), (30.6, -32.7, 1.5), (33.1, -32.8, 1.5),
          (35.4, -33.0, 1.3), (38.35, -33.2, 0.65), (21.0, -30.4, 1.3)]

FLOOR, SPRING_WATER, BRIDGE_WATER, VIEW_WATER, SOUTH_WATER, BRIDGE_DECK = 2.5, 1.5, 1.35, 1.25, 1.0, 1.95
SOFA_EYE, GLASS_LIP = 1.1, 0.1         # low-seat eye and bottom of the glass above the floor

# --- floor plan: u east, v south from the north-west inner corner ---
IW, ID = CAFE[1] - CAFE[0] - 2 * WALL, CAFE[3] - CAFE[2] - 2 * WALL
MAIN_DOOR, REAR_DOOR = (3.1, 4.7), (7.2, 8.5)      # u ranges, south and north walls
GLASS = (1.9, 7.4)                                  # v range on the east wall
SOLID = [  # name, kind, u, v, w, d
    ('stove shelves', 'wood', 0.0, 0.0, 3.4, 0.5), ('chai counter', 'wood', 0.85, 1.35, 2.55, 0.55),
    ('cup wall', 'wall', 3.75, 0.0, 1.5, 0.18),
    ('bukhari', 'dark', 5.75, 1.45, 0.7, 0.7),
    ('bookshelves', 'wood', 0.0, 2.55, 0.35, 2.4), ('world map', 'wall', 0.0, 5.15, 0.18, 1.7),
    ('lounge sofa, 3', 'soft', 7.3, 3.45, 0.85, 2.4), ('low table', 'wood', 8.85, 4.15, 0.8, 1.0),
    ('armchair', 'soft', 8.4, 2.45, 0.7, 0.7), ('armchair', 'soft', 9.55, 2.45, 0.7, 0.7),
    ('armchair', 'soft', 8.4, 6.15, 0.7, 0.7), ('armchair', 'soft', 9.55, 6.15, 0.7, 0.7),
    ('window table A', 'wood', 10.25, 0.6, 0.7, 0.7),
    ('middle table', 'wood', 2.55, 4.0, 1.0, 1.0),
    ('window table B', 'wood', 0.75, 7.25, 0.65, 0.65), ('window table C', 'wood', 5.7, 7.25, 0.65, 0.65),
    ('piano', 'dark', 7.7, ID - 0.65, 1.55, 0.65),
]
LOUNGE = [(7.75, 3.95), (7.75, 4.65), (7.75, 5.35), (8.75, 2.8), (9.9, 2.8), (8.75, 6.5), (9.9, 6.5)]
SEATS = (LOUNGE
         + [(9.9, 0.95), (10.6, 1.65)]                                          # window table A
         + [(0.38, 7.57), (1.78, 7.57)] + [(5.33, 7.57), (6.73, 7.57)]          # window tables B, C
         + [(3.05, 3.62), (3.05, 5.38), (2.17, 4.5), (3.93, 4.5)]               # middle table
         + [(8.47, ID - 0.95)])                                                 # piano stool
PENDANTS = [(2.1, 1.62), (3.05, 4.5), (9.25, 4.65), (10.6, 0.95), (1.07, 7.57), (6.02, 7.57)]
ANCHORS = {'1 chai sound': (2.1, 1.62), '2 stream sound': (IW - 0.15, 5.75), '3 host': (4.9, 6.2)}
TERRACE_TABLES = [(27.0, -15.5), (29.8, -15.5)]


def world(u, v):
    return CAFE[0] + WALL + u, CAFE[2] + WALL + v


def reachable(step=0.05):
    def free(u, v):
        in_door = any(a + R <= u <= b - R for a, b in (MAIN_DOOR, REAR_DOOR))
        ok_v = R <= v <= ID - R or (in_door and -0.01 <= v <= ID + 0.01)
        return R <= u <= IW - R and ok_v and all(
            math.dist((u, v), (min(max(u, x), x + w), min(max(v, y), y + d))) >= R for _, _, x, y, w, d in SOLID)
    start = (round(sum(MAIN_DOOR) / 2 / step), round(ID / step))
    seen, todo = {start}, [start]
    while todo:
        i, j = todo.pop()
        for n in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if n not in seen and free(n[0] * step, n[1] * step):
                seen.add(n)
                todo.append(n)
    return [(i * step, j * step) for i, j in seen]


def first_water_x(eye_x, edge_x, edge_height, eye=SOFA_EYE):
    """Nearest x on the water seen over an edge (heights above the floor)."""
    return eye_x + (eye + FLOOR - VIEW_WATER) * (edge_x - eye_x) / (eye - edge_height)


def pool_visible(eye):
    seen, points = 0, base.pool_points()
    for p in points:
        blocked = any(base.segment_distance((x, z), eye, p) <= r for x, z, r in SCREEN)
        inside = CAFE[0] < eye[0] < CAFE[1] and CAFE[2] < eye[1] < CAFE[3]
        for k in range(1, 300):
            if blocked or inside:
                break
            x, z = eye[0] + (p[0] - eye[0]) * k / 300, eye[1] + (p[1] - eye[1]) * k / 300
            blocked = CAFE[0] < x < CAFE[1] and CAFE[2] < z < CAFE[3]
        seen += not blocked
    return seen / len(points)


VIEWPOINTS = {
    **{f'lounge seat {i}': world(*s) for i, s in enumerate(LOUNGE, 1)},
    'window table A': world(10.6, 1.65), 'terrace, east end': (30.5, -15.5), 'terrace, west end': (21.5, -15.5),
    'middle of the footbridge': (37.1, -28.6), 'rear door': (27.25, -26.7), 'square side approach': (13, -15), 'south approach': (23, -8),
}


def checks():
    out = []
    cells = reachable()
    rear = (sum(REAR_DOOR) / 2, 0)
    out.append(('walk from main door to rear door', 'connected', any(math.dist(c, rear) <= 0.1 for c in cells)))
    missed = [s for s in SEATS if not any(math.dist(s, c) <= 1.0 for c in cells)]
    out.append(('every seat reachable (stand within 1.0 m)', f'{len(SEATS) - len(missed)} of {len(SEATS)}; missed {missed}', not missed))
    out.append(('size within 12 x 9 m', f'{CAFE[1] - CAFE[0]:.0f} x {CAFE[3] - CAFE[2]:.0f} m', CAFE[1] - CAFE[0] <= 12 and CAFE[3] - CAFE[2] <= 9))
    out.append(('group lounge holds 6 to 8', str(len(LOUNGE)), 6 <= len(LOUNGE) <= 8))
    out.append(('terrace does not reach east of the glass', f'terrace ends x={TERRACE[1]}', TERRACE[1] <= CAFE[1]))
    near = base.segment_distance
    bank = STREAM_W / 2
    clear = True
    for seat in LOUNGE:
        ex, ez = world(*seat)
        table_far = world(9.65, 0)[0]
        if ex < table_far and 4.15 <= seat[1] <= 5.15:
            ray = SOFA_EYE - (SOFA_EYE + FLOOR - VIEW_WATER) * (table_far - ex) / (base_x(ez) - ex)
            clear = clear and ray > 0.45
    for label, shore, snow in (('raised bank lip (first draft)', RAISED_LIP, 0.0), ('low pebble shore', LOW_SHORE, 0.0),
                               ('low shore with 5 cm snow', LOW_SHORE, 0.05), ('low shore with 10 cm snow', LOW_SHORE, 0.10)):
        shares = lounge_view(shore, snow)
        out.append((f'all lounge seats see half the stream: {label}', 'metres of 1.4 in view: ' + ', '.join(f'{v:.1f}' for v in shares), min(shares) >= STREAM_W / 2))
    out.append(('low table does not block the back sofa', 'sight line passes above it', clear))
    window = water_in_view(world(10.6, 0)[0], base_x(-25.0) - bank, LOW_SHORE)
    out.append(('stream from window table A, if its glass is also low', f'{window:.1f} of 1.4 m in view', window >= bank))
    sill = first_water_x(world(*LOUNGE[1])[0], CAFE[1], 0.45)
    out.append(('same view with an ordinary 0.45 m sill (comparison)', f'back sofa view starts x={sill:.1f}', sill < base_x(-21.5) + bank))
    heights = [SPRING_WATER, BRIDGE_WATER, VIEW_WATER, SOUTH_WATER]
    out.append(('water always flows downhill', ' > '.join(f'+{h:.2f}' for h in heights), all(a > b for a, b in zip(heights, heights[1:]))))
    for name, pts, drop in (('rear door to bridge', REAR_PATH[:4], FLOOR - BRIDGE_DECK), ('bridge to spring bank', REAR_PATH[4:], BRIDGE_DECK - 1.7)):
        g = drop / base.length(pts)
        out.append((f'path {name}, within 1:12', f'{g:.1%} over {base.length(pts):.1f} m', g <= 1 / 12))
    clash = [(x, z) for x, z, r in SCREEN if any(near((x, z), a, b) < r + 0.5 for a, b in zip(REAR_PATH, REAR_PATH[1:]))]
    out.append(('screen leaves the path clear (0.5 m)', f'clashes {clash}', not clash))
    seen = {n: pool_visible(p) for n, p in VIEWPOINTS.items()}
    bad = {n: f'{v:.0%}' for n, v in seen.items() if v}
    out.append((f'spring pool hidden from {len(seen)} spots', f'visible from: {bad or "none"}', not bad))
    return out


def base_x(z):
    for (x0, z0), (x1, z1) in zip(STREAM, STREAM[1:]):
        if min(z0, z1) <= z <= max(z0, z1) and z0 != z1:
            return x0 + (x1 - x0) * (z - z0) / (z1 - z0)
    raise ValueError(z)


# Ground between the glass and the water: (metres before the near water edge, height). Used by the test and the drawing.
RAISED_LIP = [(0.25, 1.55), (0.0, 1.25)]                 # the first draft's bank
LOW_SHORE = [(1.3, 1.38), (0.0, 1.25)]                   # a gently sloping pebble shore
GROUND_AT_WALL = 1.60


def water_in_view(seat_x, near_x, shore, snow=0.0, eye=SOFA_EYE):
    """Metres of water width visible, testing the ray against the glass bottom and the ground."""
    eye_h = FLOOR + eye
    blockers = [(CAFE[1], FLOOR + GLASS_LIP), (CAFE[1] + 0.01, GROUND_AT_WALL + snow)]
    blockers += [(near_x - back, h + (snow if back else 0.0)) for back, h in shore]
    shown = 0
    for k in range(140):
        x = near_x + (k + 0.5) / 100
        slope = (eye_h - VIEW_WATER) / (x - seat_x)
        shown += all(eye_h - slope * (bx - seat_x) >= bh - 1e-9 for bx, bh in blockers if seat_x < bx < x)
    return shown / 100


def lounge_view(shore, snow=0.0):
    out = []
    for s in LOUNGE:
        ex, ez = world(*s)
        near_x = min(base_x(z) for z in (ez - 1.5, ez, ez + 1.5)) - STREAM_W / 2
        out.append(water_in_view(ex, near_x, shore, snow))
    return out


def plan_sheet():
    s = base.Sheet(1560, 920, 'Round 3, sheet 1: floor plan and site')
    k, ox, oy = 74, 55, 125
    P = lambda u, v: (ox + u * k, oy + v * k)
    s.text(ox - 26, 80, f'Ground floor, 12 × 9 m outside ({IW * ID:.0f} m² inside). North is up.', 15, 'start', weight=600)
    s.rect(*P(-WALL, -WALL), (IW + 2 * WALL) * k, (ID + 2 * WALL) * k, '#6a5444')
    s.rect(*P(0, 0), IW * k, ID * k, '#f0e2c8')
    s.rect(*P(MAIN_DOOR[0], ID), (MAIN_DOOR[1] - MAIN_DOOR[0]) * k, WALL * k, '#f0e2c8')
    s.rect(*P(REAR_DOOR[0], -WALL), (REAR_DOOR[1] - REAR_DOOR[0]) * k, WALL * k, '#f0e2c8')
    s.rect(*P(IW, GLASS[0]), WALL * k, (GLASS[1] - GLASS[0]) * k, '#f0e2c8')
    s.rect(*P(IW + 0.3, GLASS[0]), 0.1 * k, (GLASS[1] - GLASS[0]) * k, '#ffc45e', '#7a4a20')
    s.rect(*P(IW + 0.1, 0.2), 0.2 * k, 1.2 * k, '#ffc45e', '#7a4a20')
    for a, b in ((0.4, 2.0), (5.3, 6.9), (9.5, 10.8)):
        s.rect(*P(a, ID + 0.12), (b - a) * k, 0.16 * k, '#ffc45e')
    for u, v, w, d, c in ((6.95, 2.15, 3.65, 5.0, '#9d4b40'), (1.8, 3.25, 2.5, 2.5, '#41566b')):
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
        s.circle(*P(u, v), 9, '#ffcf5a', '#8a5a10')
    for u, v, label, colour in ((1.7, 0.3, 'stove, kettles', '#fff'), (2.75, 1.68, 'chai counter', '#fff'), (4.5, 0.48, 'cup wall', '#2b1d12'),
                                (6.1, 2.75, 'bukhari', '#2b1d12'), (9.25, 5.75, 'glass lounge, 7', '#2b1d12'), (10.0, 0.25, 'window table', '#2b1d12'),
                                (3.9, ID - 0.15, 'main door', '#2b1d12'), (7.85, 0.35, 'to the stream', '#2b1d12'), (8.47, ID - 0.25, 'piano', '#fff'),
                                (3.05, 2.95, 'café table, 4', '#2b1d12'), (1.07, 6.75, 'window table', '#2b1d12'), (6.0, 6.75, 'window table', '#2b1d12')):
        s.text(*P(u, v), label, 13, fill=colour)
    for u, v, label in ((0.62, 3.75, 'bookshelves'), (0.5, 6.0, 'map and postcards')):
        x, y = P(u, v)
        s.text(x, y, label, 13, extra=f'transform="rotate(-90 {x} {y})"')
    ax, ay = P(10.4, 4.65)
    s.poly([(ax, ay), (ax + 62, ay)], stroke='#175e54', width=4, closed=False)
    s.poly([(ax + 62, ay - 9), (ax + 78, ay), (ax + 62, ay + 9)], '#175e54')
    s.text(ax + 40, ay - 16, 'view', 13, fill='#175e54', weight=700)
    for name, (u, v) in ANCHORS.items():
        x, y = P(u, v)
        s.circle(x, y, 11, '#175e54', '#fff')
        s.text(x, y + 4, name[0], 12, fill='#fff')
    s.text(ox - 26, 860, f'{len(SEATS)} places to sit inside, including the piano stool.   Yellow dots: pendant lamps.   1 chai sound   2 soft stream sound   3 host', 14, 'start')

    m, sx, sz = 21, 1045, 125
    S = lambda x, z: (sx + (x - 18) * m, sz + (z + 43) * m)
    s.text(sx, 80, 'Site', 15, 'start', weight=600)
    s.rect(sx, sz, 23 * m, 33 * m, '#dbe3ea')
    s.circle(*S(*SPRING), POOL_R * m, '#6ea9c9', '#35718f')
    s.circle(*S(37.8, -41.3), 0.6 * m, '#f08a2c')
    s.poly([S(*p) for p in STREAM], stroke='#6ea9c9', width=STREAM_W * m, closed=False)
    s.poly([S(*p) for p in REAR_PATH], stroke='#a5845c', width=0.9 * m, closed=False, extra='stroke-dasharray="14 6"')
    for ez in (-24.2, -21.5, -18.7):
        s.poly([S(31, ez), S(40.8, ez + (ez + 21.5) * 1.1)], stroke='#175e54', width=1.5, closed=False, extra='stroke-dasharray="3 5"')
    s.rect(*S(TERRACE[0], TERRACE[2]), (TERRACE[1] - TERRACE[0]) * m, (TERRACE[3] - TERRACE[2]) * m, '#cdb08a', '#6b4a30')
    for x, z in TERRACE_TABLES:
        s.circle(*S(x, z), 0.5 * m, '#a87649', '#2b1d12')
        for dx, dz in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            s.circle(*S(x + dx * 0.9, z + dz * 0.9), 0.22 * m, '#d9b47c', '#2b1d12')
    s.rect(*S(CAFE[0], CAFE[2]), 12 * m, 9 * m, '#7a543d', '#3b2417')
    s.poly([S(31, -24.2), S(31, -18.7)], stroke='#ffc45e', width=7, closed=False)
    s.rect(*S(BRIDGE[0][0], BRIDGE[0][1] - 0.8), 3.6 * m, 1.6 * m, '#5a351f', '#2b1d12')
    for x, z, r in SCREEN:
        s.circle(*S(x, z), r * m, '#2f5c43', '#1f4030')
    for x, z, label, colour in ((25, -22, 'café 12 × 9', '#fff'), (31, -37.9, 'hidden spring', '#10303f'), (24.4, -15.3, 'terrace', '#2b1d12'),
                                (27.6, -32.2, 'tall deodars and rocks', '#fff'), (38.6, -27.2, 'footbridge', '#2b1d12'),
                                (33.9, -21.2, 'view east', '#175e54'), (37.6, -42.5, 'small fire', '#2b1d12'), (36.2, -11.8, 'stream', '#10303f')):
        s.text(*S(x, z), label, 13, fill=colour)
    s.text(sx, sz + 33 * m + 22, 'Dashed brown: the one path to the spring.', 13, 'start')
    s.save('1-plan-and-site.svg')


def outside_sheet():
    s = base.Sheet(1560, 1390, 'Round 3, sheet 2: the outside, Himalayan with European touches (flat sketch, not final detail)')
    rng = random.Random(7)
    m = 62

    def view(top, ground, ox, title):
        s.add(f'<linearGradient id="sky{top}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27345c"/><stop offset="1" stop-color="#b1a8c4"/></linearGradient>')
        s.rect(28, top, 1504, ground - top + 74, f'url(#sky{top})', rx=6)
        s.poly([(28, ground), (250, top + 190), (430, top + 300), (720, top + 140), (960, top + 300), (1250, top + 170), (1532, top + 320), (1532, ground)], '#6f7ca3')
        s.rect(28, ground, 1504, 74, '#cbd5ea')
        for _ in range(190):
            s.circle(rng.uniform(32, 1528), rng.uniform(top + 4, ground + 68), rng.uniform(0.8, 2.2), '#fff', extra='opacity="0.8"')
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

    def window(E, a, w, y0, h, box=True):
        s.rect(*E(a - 0.1, y0 + h + 0.1), (w + 0.2) * m, (h + 0.2) * m, '#2c170c')
        s.rect(*E(a, y0 + h), w * m, h * m, '#ffc766')
        s.rect(*E(a + w / 2 - 0.03, y0 + h), 0.06 * m, h * m, '#3a2112')
        s.rect(*E(a, y0 + h * 0.66), w * m, 0.05 * m, '#3a2112')
        if box:  # winter window box: evergreen sprigs, red berries, snow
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

    def open_rail(E, a, b):
        s.rect(*E(a, 0.1), (b - a) * m, 0.22 * m, '#6a4326')
        for h in (1.0, 0.55):
            s.rect(*E(a, h), (b - a) * m, 0.05 * m, '#2e1b0f')
        x = a
        while x <= b + 0.01:
            s.rect(*E(x - 0.04, 1.04), 0.08 * m, 0.96 * m, '#2e1b0f')
            x += (b - a) / 6

    def flue(E, x, y0, y1):
        s.rect(*E(x, y1), 0.22 * m, (y1 - y0) * m, '#3b3a3d')
        s.rect(*E(x - 0.1, y1 + 0.12), 0.42 * m, 0.1 * m, '#2a292c')
        for i in range(5):
            s.circle(*E(x + 0.35 + i * 0.28, y1 + 0.35 + i * 0.2), 8 + i * 4, '#e8e8f2', extra=f'opacity="{0.5 - i * 0.08:.2f}"')

    # East: the gable end (looking west, so south is on the left)
    E = view(62, 660, 520, 'East: the tall glass gable, facing the stream and mountains. South terrace at the left')
    for x, h in ((-6.4, 4.6), (-5.1, 6.0), (11.9, 5.2), (13.4, 6.6), (14.9, 4.4)):
        tree(E, x, h)
    courses(E, 0, 9)
    s.poly([E(0, 2.8), E(0, 4.4), E(4.5, 7.4), E(9, 4.4), E(9, 2.8)], '#6a4125')   # timber gable
    flue(E, 2.1, 5.7, 7.5)
    outline = [E(1.25, 0.1), E(1.25, 4.55), E(4.2, 6.5), E(7.15, 4.55), E(7.15, 0.1)]
    s.poly(outline, '#ffbf5e', '#2c170c', 12)
    for x in (2.43, 3.61, 4.79, 5.97):
        top = 4.55 + 1.95 * (1 - abs(x - 4.2) / 2.95)
        s.rect(*E(x - 0.035, top), 0.07 * m, (top - 0.1) * m, '#3a2112')
    for y in (2.35, 4.5):
        s.rect(*E(1.25, y + 0.05), 5.9 * m, 0.1 * m, '#3a2112')
    for x in (2.4, 4.2, 6.0):   # pendant lamps seen through the glass
        s.poly([E(x, 4.4), E(x, 3.35)], stroke='#4a2c14', width=2, closed=False)
        s.circle(*E(x, 3.25), 11, '#fff2c4', '#8a5a10')
    for x in (2.2, 3.5, 5.0, 6.2):  # lounge chair backs
        s.rect(*E(x - 0.35, 0.95), 0.7 * m, 0.8 * m, '#7a4a34', rx=14, extra='opacity="0.75"')
    window(E, 7.35, 1.15, GLASS_LIP, 2.05, box=False)   # window table A: low glass, so no window box
    window(E, 0.28, 0.6, 0.95, 1.15)
    for a, b in ((-0.75, 4.5), (4.5, 9.75)):
        ya, yb = (4.0, 7.48) if a < 4 else (7.48, 4.0)
        s.poly([E(a, ya), E(b, yb), E(b, yb + 0.3), E(a, ya + 0.3)], '#3f4657')
        s.poly([E(a, ya + 0.28), E(b, yb + 0.28), E(b, yb + 0.55), E(a, ya + 0.55)], '#f3f5fd')
    open_rail(E, -4.0, 0.0)
    lantern(E, -3.9, 1.35)
    lantern(E, 1.02, 2.1)
    lantern(E, 7.38, 2.45)
    s.poly([E(-5.5, -0.35), E(14.8, -0.35), E(14.8, -0.85), E(-5.5, -0.85)], '#4d89ad')
    for x in (-4.6, -1.7, 2.9, 7.8, 9.9, 13.7):
        r = rng.uniform(13, 21)
        s.circle(*E(x, -0.33), r, '#7b7a80')
        s.circle(E(x, -0.33)[0], E(x, -0.33)[1] - r * 0.55, r * 0.6, '#eef2fb')
    for i in range(9):
        s.rect(*E(9.8 + i * 0.28, 0.2), 0.24 * m, 0.13 * m, '#68401f', '#2c170c')
    for x in (9.85, 11.05, 12.25):
        s.rect(*E(x, 0.95), 0.07 * m, 0.8 * m, '#3f2514')
    s.rect(*E(9.8, 0.98), 2.55 * m, 0.07 * m, '#3f2514')
    for x, y, label in ((-2.0, 1.55, 'open railing'), (11.1, 1.35, 'footbridge'), (4.5, -0.66, 'stream, about 5 m beyond the glass')):
        s.text(*E(x, y), label, 14, fill='#fff', weight=600)

    # South: the entrance side
    E = view(800, 1312, 400, 'South: entrance from the terrace. The glass gable is on the right-hand end')
    for x, h in ((-3.8, 5.4), (-2.2, 4.0), (14.4, 4.6), (16.0, 6.0)):
        tree(E, x, h)
    courses(E, 0, 12)
    s.rect(*E(0, 4.75), 12 * m, 1.95 * m, '#6a4125')
    flue(E, 6.1, 5.8, 7.0)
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
    window(E, 0.85, 1.5, 0.95, 1.25)
    window(E, 5.7, 1.5, 0.95, 1.25)
    window(E, 9.6, 1.4, 0.95, 1.25)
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
    s.poly([E(12.03, 0.1), E(12.03, 2.75)], stroke='#ffbf5e', width=9, closed=False)
    s.poly([E(12.3, 0.1), E(14.2, -0.4), E(12.3, -0.4)], '#ffbf5e', extra='opacity="0.25"')
    lantern(E, 3.05, 2.1)
    lantern(E, 5.45, 2.1)
    s.rect(*E(2.6, 2.99), 3.4 * m, 0.4 * m, '#f0e4c8', '#2c170c', 4)
    s.text(*E(4.3, 2.69), 'International Café', 21, extra='font-family="Kalam, Segoe Print, cursive"')
    open_rail(E, 2.0, 3.2)
    open_rail(E, 5.5, 12.0)
    for x in (11.95,):
        lantern(E, x, 1.35)
    s.text(*E(8.7, -0.75), 'open terrace railing, gap at the entrance path', 14, fill='#10182f', weight=600)
    s.save('2-outside.svg')


def section_sheet():
    s = base.Sheet(1400, 640, 'Round 3, sheet 3: the stream from the back sofa (side view, looking north)')
    eye_x = world(*LOUNGE[1])[0]
    m, left = 88, 25.6
    P = lambda x, h: (50 + (x - left) * m, 110 + (4.6 - h) * m)
    centre = base_x(-21.5)
    near, far = centre - STREAM_W / 2, centre + STREAM_W / 2
    ground = [P(31.0, FLOOR), P(31.0, GROUND_AT_WALL), P(near - 1.3, 1.38), P(near, VIEW_WATER), P(near, VIEW_WATER - 0.3), P(far, VIEW_WATER - 0.3), P(far + 0.45, 1.75), P(40.4, 1.9),
              P(40.4, 0.65), P(25.6, 0.65), P(25.6, FLOOR)]
    s.poly(ground, '#c3b39a', '#7d6a52')
    s.poly([P(near - 0.1, VIEW_WATER), P(far + 0.1, VIEW_WATER), P(far, VIEW_WATER - 0.3), P(near, VIEW_WATER - 0.3)], '#5f9fc4')
    s.rect(*P(25.6, FLOOR), (31 - 25.6) * m, 0.09 * m, '#8a5c36')
    s.rect(*P(30.93, 4.55), 0.07 * m, (4.55 - FLOOR - GLASS_LIP) * m, '#bfe0ee', '#4d7f98')
    s.rect(*P(30.85, FLOOR + GLASS_LIP), 0.15 * m, GLASS_LIP * m, '#3a2112')
    s.rect(*P(eye_x - 0.45, FLOOR + 0.45), 0.85 * m, 0.45 * m, '#6f8068', '#2b1d12', 6)
    s.rect(*P(eye_x - 0.6, FLOOR + 0.9), 0.18 * m, 0.9 * m, '#6f8068', '#2b1d12', 6)
    table0, table1 = world(8.85, 0)[0], world(9.65, 0)[0]
    s.rect(*P(table0, FLOOR + 0.45), (table1 - table0) * m, 0.07 * m, '#a87649', '#2b1d12')
    hx, hy = P(eye_x, FLOOR + SOFA_EYE)
    s.circle(hx - 8, hy, 14, '#a8644a')
    s.poly([(hx - 12, hy + 14), P(eye_x - 0.2, FLOOR + 0.45), P(eye_x + 0.3, FLOOR + 0.45)], '#7d2f2b')
    s.poly([(hx, hy), P(centre, VIEW_WATER)], stroke='#2e7d46', width=3, closed=False, extra='stroke-dasharray="10 6"')
    s.circle(*P(centre, VIEW_WATER), 5, '#2e7d46')
    old = first_water_x(eye_x, CAFE[1], 0.45)
    s.poly([(hx, hy), P(31.0, FLOOR + 0.45), P(min(old, 40.2), VIEW_WATER + max(0, old - 40.2) * 0.14)], stroke='#b3372c', width=2, closed=False, extra='stroke-dasharray="3 5"')
    s.poly([(hx, hy), P(38.5, FLOOR + SOFA_EYE + 0.35)], stroke='#41566b', width=2, closed=False, extra='stroke-dasharray="8 6"')
    s.text(*P(38.55, FLOOR + SOFA_EYE + 0.45), 'towards the mountains (not tested)', 13, 'end')
    s.text(*P(eye_x, 1.25), 'back sofa', 14, weight=600)
    s.text(*P((table0 + table1) / 2, FLOOR + 0.62), 'low table', 12)
    s.text(*P(31.15, 4.35), 'glass, starts 10 cm above the floor', 13, 'start')
    s.text(*P(centre, 0.8), 'stream', 14, weight=600)
    s.text(700, 565, 'Green: with low glass, the water is in view.', 15, 'start', '#2e7d46', 700)
    s.text(700, 590, 'Red: with an ordinary 45 cm sill, the view passes over the stream.', 15, 'start', '#b3372c', 700)
    s.text(40, 622, f'Eye {SOFA_EYE} m above the floor. Floor +{FLOOR} m, water +{VIEW_WATER} m. The near bank must be a low shore. Heights are assumed; people and frames are not tested.', 13, 'start')
    s.save('3-stream-view.svg')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    plan_sheet()
    outside_sheet()
    section_sheet()
    for name, detail, ok in checks():
        print(f'{"PASS" if ok else "FAIL"}  {name}: {detail}')
    print(f'seats inside {len(SEATS)} (incl. piano stool); terrace {len(TERRACE_TABLES) * 4}; interior {IW:.1f} x {ID:.1f} = {IW * ID:.0f} m2; glass to near bank {base_x(-21.5) - STREAM_W / 2 - CAFE[1]:.1f} m')
