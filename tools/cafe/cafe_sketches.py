"""International Café sketches, round 2: 14 x 10 m plan, outside views and the stream view. Design only, not app code.

    python tools/cafe/cafe_sketches.py

Writes three SVG sheets to docs/cafe/v2/ and prints the checks. Metres; x east, z south, as in the app.
Standard library only.
"""
import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'docs' / 'cafe' / 'v2'
R = 0.45  # avatar radius, src/physics/collision.ts
WALL = 0.4

# --- site (centre unchanged from C-final) ---
CAFE = (18.0, 32.0, -27.0, -17.0)          # x0, x1, z0, z1
TERRACE = (32.0, 36.0, -23.0, -17.0)       # the north 4 m of the east wall has no deck: the stream bay
SPRING, POOL_R = (31.0, -38.0), 3.5
STREAM = [(33.8, -36.8), (36.6, -34.5), (36.2, -31.0), (35.7, -28.6), (34.4, -26.4), (34.4, -24.3), (37.2, -22.6), (38.1, -19.0), (38.6, -13.0)]
STREAM_W = 1.2
BRIDGE = ((33.9, -28.6), (37.5, -28.6))
REAR_PATH = [(28.1, -27.0), (29.2, -28.8), (31.3, -29.5), BRIDGE[0], BRIDGE[1], (38.6, -31.0), (38.9, -35.0), (36.8, -37.2), (34.6, -38.0)]
# Tall planting and rocks: x, z, radius. Must be taller than eye level.
SCREEN = [(24.0, -31.4, 1.4), (26.4, -32.2, 1.5), (28.9, -32.6, 1.5), (31.4, -32.7, 1.5), (33.8, -32.8, 1.5),
          (35.1, -34.2, 0.8), (37.45, -33.0, 0.7), (21.8, -30.4, 1.3)]

# heights, metres above the gate (C-final: cafe +2.5, spring +1.5)
FLOOR, SPRING_WATER, BRIDGE_DECK, BAY_WATER, SOUTH_WATER = 2.5, 1.5, 1.95, 1.25, 1.0
EYE, SILL = 1.2, 0.45                      # seated eye and window sill above the floor

# --- floor plan: u east, v south from the north-west inner corner ---
IW, ID = CAFE[1] - CAFE[0] - 2 * WALL, CAFE[3] - CAFE[2] - 2 * WALL
FRONT_DOOR, REAR_DOOR = (3.3, 4.9), (9.0, 10.4)   # u ranges, south and north walls
TERRACE_DOOR = (7.2, 8.6)                          # v range, east wall
BAY_GLASS, BIG_GLASS = (0.5, 3.3), (4.1, 7.1)      # v ranges, east wall


def around(table, seats_u, v_top, v_bottom):
    return [(u, v) for u in seats_u for v in (v_top, v_bottom)]


# name, kind, u, v, w, d  (all block walking)
SOLID = [
    ('stove and shelves', 'wood', 0.0, 0.0, 3.8, 0.55), ('chai counter', 'wood', 0.9, 1.45, 3.0, 0.6),
    ('stone hearth', 'stone', 5.4, 0.0, 2.4, 0.75),
    ('sofa', 'soft', 4.7, 1.75, 0.85, 1.9), ('sofa', 'soft', 7.65, 1.75, 0.85, 1.9),
    ('low table', 'wood', 6.1, 2.15, 1.0, 0.9),
    ('communal table, 10', 'wood', 2.1, 4.9, 3.2, 1.05),
    ('world map wall', 'wall', 0.0, 3.5, 0.22, 3.4),
    ('bookshelf', 'wood', 2.35, 7.6, 0.35, 1.6),
    ('armchair', 'soft', 0.0, 8.45, 0.7, 0.75), ('armchair', 'soft', 1.6, 8.45, 0.7, 0.75), ('corner table', 'wood', 0.9, 8.6, 0.5, 0.5),
    ('piano', 'dark', 6.5, ID - 0.65, 1.6, 0.65),
    ('window table A', 'wood', 12.05, 0.95, 0.75, 0.75), ('window table B', 'wood', 12.05, 2.45, 0.75, 0.75),
    ('window table C', 'wood', 12.05, 4.65, 0.75, 0.75), ('window table D', 'wood', 12.05, 6.0, 0.75, 0.75),
    ('cup wall', 'wall', IW - 4.4, 0.0, 0.0, 0.0),
]
SEATS = (
    around(None, (2.5, 3.3, 4.1, 4.9), 4.55, 6.3) + [(1.75, 5.42), (5.65, 5.42)]          # communal, 10
    + [(5.1, 2.2), (5.1, 3.2), (8.1, 2.2), (8.1, 3.2), (6.15, 4.05), (7.05, 4.05)]       # fireplace lounge, 6
    + [(0.38, 8.82), (1.95, 8.82)]                                                       # quiet corner, 2
    + [(11.65, v) for v in (1.32, 2.82)] + [(12.42, 0.6), (12.42, 3.5)]                  # stream bay, 4
    + [(11.65, v) for v in (5.02, 6.37)]                                                 # big window, 2
    + [(9.8, ID - 0.35), (10.7, ID - 0.35), (11.6, ID - 0.35)]                           # south bench, 3
    + [(7.3, ID - 0.95)]                                                                 # piano stool
)
CUP_WALL = (3.95, 0.0, 1.2, 0.18)
SOLID = [s for s in SOLID if s[4] > 0] + [('cup shelves', 'wall', *CUP_WALL), ('south bench', 'soft', 9.3, ID - 0.55, 2.9, 0.55)]
BAY_SEAT = (12.42, 0.6)                     # a seat beside the glass
BACK_SEAT_U = 11.65                          # a seat one step back from the glass
ANCHORS = {'1 chai sound': (2.4, 1.75), '2 stream sound': (IW - 0.15, 1.9), '3 host': (5.35, 7.7)}


def world(u, v):
    return CAFE[0] + WALL + u, CAFE[2] + WALL + v


def length(points):
    return sum(math.dist(a, b) for a, b in zip(points, points[1:]))


def reachable(step=0.05):
    def free(u, v):
        in_ns = any(a + R <= u <= b - R for a, b in (FRONT_DOOR, REAR_DOOR))
        in_e = TERRACE_DOOR[0] + R <= v <= TERRACE_DOOR[1] - R
        ok_u = R <= u <= IW - R or (in_e and R <= u <= IW + 0.01)
        ok_v = R <= v <= ID - R or (in_ns and -0.01 <= v <= ID + 0.01)
        return ok_u and ok_v and all(math.dist((u, v), (min(max(u, x), x + w), min(max(v, y), y + d))) >= R
                                     for _, _, x, y, w, d in SOLID)
    start = (round(sum(FRONT_DOOR) / 2 / step), round(ID / step))
    seen, todo = {start}, [start]
    while todo:
        i, j = todo.pop()
        for n in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if n not in seen and free(n[0] * step, n[1] * step):
                seen.add(n)
                todo.append(n)
    return [(i * step, j * step) for i, j in seen]


def segment_distance(p, a, b):
    ax, ay, bx, by = *a, *b
    t = max(0, min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
    return math.dist(p, (ax + t * (bx - ax), ay + t * (by - ay)))


def pool_points():
    return [(SPRING[0] + r * math.cos(a / 36 * math.tau), SPRING[1] + r * math.sin(a / 36 * math.tau))
            for r in (POOL_R, POOL_R * 0.66, POOL_R * 0.33) for a in range(36)] + [SPRING]


def visible_share(eye):
    """Share of sample points on the pool that no screen circle or the building blocks (flat, 2D)."""
    seen = 0
    points = pool_points()
    for p in points:
        blocked = any(segment_distance((x, z), eye, p) <= r for x, z, r in SCREEN)
        if not blocked:
            for k in range(1, 300):
                x, z = eye[0] + (p[0] - eye[0]) * k / 300, eye[1] + (p[1] - eye[1]) * k / 300
                if CAFE[0] < x < CAFE[1] and CAFE[2] < z < CAFE[3] and not (CAFE[0] < eye[0] < CAFE[1] and CAFE[2] < eye[1] < CAFE[3]):
                    blocked = True
                    break
        seen += not blocked
    return seen / len(points)


def first_visible_x(eye_x, edge_x, edge_height):
    """Nearest point on the water surface seen from a seated eye over an edge (sill or deck)."""
    eye = FLOOR + EYE
    slope = (eye - (FLOOR + edge_height)) / (edge_x - eye_x)
    return eye_x + (eye - BAY_WATER) / slope


def stream_x_at(z):
    for (x0, z0), (x1, z1) in zip(STREAM, STREAM[1:]):
        if min(z0, z1) <= z <= max(z0, z1) and z0 != z1:
            return x0 + (x1 - x0) * (z - z0) / (z1 - z0)
    raise ValueError(z)


VIEWPOINTS = {
    'stream-bay seat by the glass': world(*BAY_SEAT), 'big-window seat': world(11.65, 5.02), 'terrace, north-east corner': (35.7, -22.8),
    'middle of the footbridge': (35.7, -28.6), 'rear door': (28.1, -27.2), 'square side approach': (13, -15), 'scenic lane approach': (23, -8),
}


def checks():
    out = []
    cells = reachable()
    for name, door in (('rear door', (sum(REAR_DOOR) / 2, 0)), ('terrace door', (IW, sum(TERRACE_DOOR) / 2))):
        out.append((f'walk from front door to {name}', 'connected', any(math.dist(c, door) <= 0.1 for c in cells)))
    missed = [s for s in SEATS if not any(math.dist(s, c) <= 1.0 for c in cells)]
    out.append(('every seat reachable (stand within 1.0 m)', f'{len(SEATS) - len(missed)} of {len(SEATS)}; missed {missed}', not missed))
    eye_x, sill_x = world(*BAY_SEAT)[0], CAFE[1] - 0.2
    near = stream_x_at(world(*BAY_SEAT)[1]) - STREAM_W / 2
    limit = first_visible_x(eye_x, sill_x, SILL)
    shown = max(0.0, min(STREAM_W, near + STREAM_W - limit))
    out.append(('stream visible from a seat beside the bay glass', f'{shown:.1f} of {STREAM_W} m of water width in view', shown >= STREAM_W / 2))
    back = first_visible_x(world(BACK_SEAT_U, 0)[0], sill_x, SILL)
    out.append(('stream visible from a bay seat one step back', f'view reaches water from x={back:.1f}; far bank x={near + STREAM_W:.1f}', back < near + STREAM_W))
    deck_limit = first_visible_x(eye_x, TERRACE[1], 0.0)
    far = stream_x_at(-20.5) + STREAM_W / 2
    out.append(('stream from a big-window seat over the deck', f'view starts x={deck_limit:.1f}; stream ends x={far:.1f}', far >= deck_limit))
    down = [SPRING_WATER, BRIDGE_DECK - 0.6, BAY_WATER, SOUTH_WATER]
    out.append(('water always flows downhill', ' > '.join(f'+{h:.2f}' for h in down), all(a > b for a, b in zip(down, down[1:]))))
    for name, points, drop in (('rear door down to bridge', REAR_PATH[:4], FLOOR - BRIDGE_DECK),
                               ('bridge down to spring bank', REAR_PATH[4:], BRIDGE_DECK - 1.7)):
        g = drop / length(points)
        out.append((f'path {name}, within 1:12', f'{g:.1%} over {length(points):.1f} m', g <= 1 / 12))
    clash = [(x, z) for x, z, r in SCREEN if any(segment_distance((x, z), a, b) < r + 0.5 for a, b in zip(REAR_PATH, REAR_PATH[1:]))]
    out.append(('screen leaves the path clear (0.5 m)', f'clashes {clash}', not clash))
    for name, eye in VIEWPOINTS.items():
        share = visible_share(eye)
        out.append((f'spring pool hidden from {name}', f'{share:.0%} of sample points visible', share == 0))
    return out


class Sheet:
    def __init__(self, width, height, title, background='#f4efe4'):
        self.w, self.h = width, height
        self.parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" font-family="Segoe UI, sans-serif" fill="#2b1d12">']
        self.rect(0, 0, width, height, background)
        self.text(28, 40, title, 24, 'start', weight=700)

    def add(self, s):
        self.parts.append(s)

    def rect(self, x, y, w, h, fill, stroke='none', rx=0, extra=''):
        self.add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}" stroke="{stroke}" {extra}/>')

    def text(self, x, y, s, size=13, anchor='middle', fill='#2b1d12', weight=400, extra=''):
        self.add(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}" fill="{fill}" font-weight="{weight}" {extra}>{s.replace("&", "&amp;")}</text>')

    def poly(self, points, fill='none', stroke='none', width=1, closed=True, extra=''):
        pts = ' '.join(f'{x:.1f},{y:.1f}' for x, y in points)
        self.add(f'<{"polygon" if closed else "polyline"} points="{pts}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round" {extra}/>')

    def circle(self, x, y, r, fill, stroke='none', extra=''):
        self.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{fill}" stroke="{stroke}" {extra}/>')

    def save(self, name):
        (OUT / name).write_text('\n'.join(self.parts + ['</svg>']), encoding='utf-8')


def plan_sheet():
    s = Sheet(1560, 900, 'Sheet 1: floor plan and site')
    k, ox, oy = 66, 55, 120
    P = lambda u, v: (ox + u * k, oy + v * k)
    s.text(ox - 26, 78, f'Ground floor, 14 × 10 m outside ({IW * ID:.0f} m² inside). North is up.', 15, 'start', weight=600)
    s.rect(*P(-WALL, -WALL), (IW + 2 * WALL) * k, (ID + 2 * WALL) * k, '#5f4a3c')
    s.rect(*P(0, 0), IW * k, ID * k, '#e8d5b5')
    for a, b in (FRONT_DOOR,):
        s.rect(*P(a, ID), (b - a) * k, WALL * k, '#e8d5b5')
    s.rect(*P(REAR_DOOR[0], -WALL), (REAR_DOOR[1] - REAR_DOOR[0]) * k, WALL * k, '#e8d5b5')
    s.rect(*P(IW, TERRACE_DOOR[0]), WALL * k, (TERRACE_DOOR[1] - TERRACE_DOOR[0]) * k, '#e8d5b5')
    for a, b in (BAY_GLASS, BIG_GLASS):
        s.rect(*P(IW + 0.1, a), 0.2 * k, (b - a) * k, '#ffc45e', '#7a4a20')
    s.rect(*P(0.8, ID + 0.12), 1.4 * k, 0.16 * k, '#ffc45e')
    s.rect(*P(9.4, ID + 0.12), 2.6 * k, 0.16 * k, '#ffc45e')
    for u, v, w, d, c in ((4.4, 1.0, 4.4, 3.5, '#9d4b40'), (1.5, 4.25, 4.4, 2.35, '#41566b')):
        s.rect(*P(u, v), w * k, d * k, c, rx=8, extra='opacity="0.35"')
    colours = {'wood': '#8e5f3a', 'stone': '#8b857d', 'soft': '#6f7f68', 'dark': '#2d2522', 'wall': '#6b3f26'}
    for name, kind, u, v, w, d in SOLID:
        s.rect(*P(u, v), w * k, d * k, colours[kind], '#2b1d12', 5)
    for u, v in SEATS:
        s.rect(*P(u - 0.22, v - 0.22), 0.44 * k, 0.44 * k, '#cfa76f', '#2b1d12', 8)
    s.rect(*P(5.95, 0.15), 1.3 * k, 0.4 * k, '#ff8b2d')
    for u, v, label, colour in ((1.9, 0.34, 'stove, kettles', '#fff'), (3.15, 1.84, 'chai counter', '#fff'), (3.7, 5.5, 'communal table, 10', '#fff'),
                                (6.6, 1.2, 'fireplace lounge, 6', '#2b1d12'), (7.3, ID - 0.25, 'piano', '#fff'), (1.45, 7.45, 'quiet corner', '#2b1d12'),
                                (10.45, 1.95, 'stream bay, 4', '#2b1d12'), (10.35, 5.75, 'big window', '#2b1d12'), (10.7, 8.1, 'window bench', '#2b1d12'),
                                (4.55, 0.45, 'cup wall', '#fff'), (9.7, 0.4, 'to the stream path', '#2b1d12'), (4.1, ID - 0.15, 'main door', '#2b1d12'),
                                (12.2, 7.95, 'terrace', '#2b1d12')):
        s.text(*P(u, v), label, 13, fill=colour)
    s.text(*P(0.45, 5.2), 'world map and postcards', 13, extra=f'transform="rotate(-90 {P(0.45, 5.2)[0]} {P(0.45, 5.2)[1]})"')
    for name, (u, v) in ANCHORS.items():
        x, y = P(u, v)
        s.circle(x, y, 11, '#175e54', '#fff')
        s.text(x, y + 4, name[0], 12, fill='#fff')
    s.text(ox - 26, 790, f'{len(SEATS)} places to sit, including the piano stool.   1 chai sound   2 soft stream sound   3 host', 14, 'start')

    m, sx, sz = 21, 1010, 120
    S = lambda x, z: (sx + (x - 18 + 3) * m, sz + (z + 43) * m)
    s.text(sx, 78, 'Site: the stream and the hidden spring', 15, 'start', weight=600)
    s.rect(sx, sz, 25 * m, 31 * m, '#dbe3ea')
    s.circle(*S(*SPRING), POOL_R * m, '#6ea9c9', '#35718f')
    s.circle(*S(37.6, -41.2), 0.6 * m, '#f08a2c')
    s.poly([S(*p) for p in STREAM], stroke='#6ea9c9', width=STREAM_W * m, closed=False)
    s.poly([S(*p) for p in REAR_PATH], stroke='#a5845c', width=0.9 * m, closed=False, extra='stroke-dasharray="14 6"')
    s.rect(*S(TERRACE[0], TERRACE[2]), (TERRACE[1] - TERRACE[0]) * m, (TERRACE[3] - TERRACE[2]) * m, '#c9ad85', '#6b4a30')
    s.rect(*S(CAFE[0], CAFE[2]), 14 * m, 10 * m, '#75503a', '#3b2417')
    s.rect(*S(BRIDGE[0][0], BRIDGE[0][1] - 0.8), 3.6 * m, 1.6 * m, '#5a351f', '#2b1d12')
    for x, z, r in SCREEN:
        s.circle(*S(x, z), r * m, '#2f5c43', '#1f4030')
    for z in (-25.2, -24.6):
        s.circle(*S(35.7, z), 0.32 * m, '#8f8a84')
    for x, z, label, colour in ((25, -22, 'café', '#fff'), (31, -37.9, 'hidden spring', '#10303f'), (34, -19.7, 'terrace', '#2b1d12'),
                                (27.6, -32.2, 'tall deodars and rocks', '#fff'), (37.9, -27.3, 'footbridge', '#2b1d12'),
                                (29.2, -25.2, 'stream bay ›', '#fff'), (37.6, -42.4, 'small fire', '#2b1d12'), (36.6, -14.5, 'stream', '#10303f')):
        s.text(*S(x, z), label, 13, fill=colour)
    s.text(sx, sz + 31 * m + 24, 'Dashed: the one path to the spring, over the footbridge.', 13, 'start')
    s.save('1-plan-and-site.svg')


def outside_sheet():
    s = Sheet(1560, 1300, 'Sheet 2: the outside at winter dusk (shape and mood, not final carving)', '#f4efe4')
    rng = random.Random(4)
    m = 58

    def view(top, ground, ox, width, title):
        s.add(f'<linearGradient id="sky{top}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27345c"/><stop offset="1" stop-color="#a9a6c6"/></linearGradient>')
        s.rect(28, top, 1504, ground - top + 62, f'url(#sky{top})', rx=6)
        s.poly([(28, ground), (260, top + 130), (420, top + 230), (700, top + 90), (930, top + 240), (1220, top + 120), (1532, top + 260), (1532, ground)], '#6f7ca3')
        s.rect(28, ground, 1504, 62, '#cbd5ea')
        for _ in range(170):
            s.circle(rng.uniform(32, 1528), rng.uniform(top + 4, ground + 55), rng.uniform(0.8, 2.2), '#fff', extra='opacity="0.8"')
        s.text(48, top + 30, title, 17, 'start', '#fff', 600)
        return lambda x, y: (ox + x * m, ground - y * m)

    def tree(E, x, h):
        for i in range(4):
            base, half = h * (0.15 + i * 0.2), (1.1 - i * 0.2)
            s.poly([E(x - half, base), E(x, base + h * 0.34), E(x + half, base)], '#1d3b35')
            s.poly([E(x - half * 0.45, base + h * 0.19), E(x, base + h * 0.34), E(x + half * 0.45, base + h * 0.19)], '#e9eefb')

    def walls(E, a, b):
        y, i = 0.0, 0
        s.rect(*E(a - 0.2, 0.4), (b - a + 0.4) * m, 0.4 * m, '#6e6a66')
        y = 0.4
        while y < 2.8 - 0.01:
            h = min(0.34 if i % 2 == 0 else 0.17, 2.8 - y)
            proud = 0.12 if i % 2 else 0.0
            s.rect(*E(a - proud, y + h), (b - a + 2 * proud) * m, h * m, '#4a2e1e' if i % 2 else '#8f867c')
            if i % 2 == 0:
                x = a + 0.1
                while x < b - 0.3:
                    w = rng.uniform(0.25, 0.65)
                    s.rect(*E(x, y + h - 0.02), min(w, b - x - 0.05) * m, (h - 0.04) * m, rng.choice(['#978d82', '#827a72', '#a2988c']), rx=3)
                    x += w + 0.03
            y, i = y + h, i + 1

    def glass(E, a, b, y0, y1, cols, rows=2):
        s.rect(*E(a - 0.14, y1 + 0.14), (b - a + 0.28) * m, (y1 - y0 + 0.28) * m, '#2c170c')
        s.rect(*E(a, y1), (b - a) * m, (y1 - y0) * m, '#ffbd5c')
        for j in range(1, cols):
            s.rect(*E(a + (b - a) * j / cols - 0.035, y1), 0.07 * m, (y1 - y0) * m, '#3a2112')
        for j in range(1, rows):
            s.rect(*E(a, y0 + (y1 - y0) * j / rows + 0.025), (b - a) * m, 0.05 * m, '#3a2112')
        s.poly([E(a - 0.3, y0), E(b + 0.3, y0), E(b + 1.0, -0.1), E(a - 1.0, -0.1)], '#ffbd5c', extra='opacity="0.14"')

    def gallery(E, a, b):
        s.rect(*E(a, 4.9), (b - a) * m, 2.1 * m, '#58351f')
        x = a + 0.5
        while x + 0.9 <= b - 0.3:
            s.add(f'<path d="M{E(x, 3.35)[0]:.1f},{E(x, 3.35)[1]:.1f} V{E(x, 4.2)[1]:.1f} Q{E(x + .45, 4.85)[0]:.1f},{E(x + .45, 4.85)[1]:.1f} {E(x + .9, 4.2)[0]:.1f},{E(x + .9, 4.2)[1]:.1f} V{E(x, 3.35)[1]:.1f} Z" fill="#ffc96f" stroke="#2c170c" stroke-width="4"/>')
            for t in (0.3, 0.6):
                s.rect(*E(x + t, 4.35), 0.03 * m, 1.0 * m, '#6e4423')
            for y in (3.7, 4.05):
                s.rect(*E(x, y), 0.9 * m, 0.03 * m, '#6e4423')
            x += 1.45
        s.rect(*E(a - 0.65, 3.0), (b - a + 1.3) * m, 0.22 * m, '#35200f')
        s.rect(*E(a - 0.65, 3.78), (b - a + 1.3) * m, 0.1 * m, '#35200f')
        x = a - 0.62
        while x < b + 0.6:
            s.rect(*E(x, 3.7), 0.07 * m, 0.72 * m, '#43291a')
            x += 0.24
        for x in (a - 0.6, a + (b - a) / 3, a + 2 * (b - a) / 3, b + 0.45):
            s.rect(*E(x, 4.95), 0.15 * m, 2.17 * m, '#35200f')

    def roof(E, a, b):
        s.poly([E(a - 1.1, 4.85), E(a + 1.8, 6.55), E(b - 1.8, 6.55), E(b + 1.1, 4.85)], '#3f4657')
        top = [E(a - 1.1, 5.0), E(a + 1.8, 6.78), E(b - 1.8, 6.78), E(b + 1.1, 5.0)]
        edge, x = [], b + 1.1
        while x > a - 1.1:
            t = min(1.0, (x - (a - 1.1)) / 2.9, (b + 1.1 - x) / 2.9)
            edge.append(E(x, 4.98 + 1.25 * t + rng.uniform(-0.1, 0.08)))
            x -= 0.55
        s.poly(top + edge, '#f3f5fd')

    def chimney(E, x):
        s.rect(*E(x, 7.45), 0.75 * m, 1.3 * m, '#7f766e')
        s.rect(*E(x - 0.08, 7.58), 0.91 * m, 0.16 * m, '#f3f5fd')
        for i in range(5):
            s.circle(*E(x + 0.5 + i * 0.28, 7.75 + i * 0.22), 9 + i * 4, '#e8e8f2', extra=f'opacity="{0.5 - i * 0.08:.2f}"')

    def lantern(E, x, y):
        s.circle(*E(x, y), 24, '#ffb347', extra='opacity="0.25"')
        s.rect(E(x, y)[0] - 6, E(x, y)[1] - 9, 12, 18, '#ffd27a', '#2c170c', 3)

    E = view(62, 600, 370, 14, 'South: the main entrance')
    for x, h in ((-3.2, 5.2), (-1.7, 3.8), (15.6, 4.6), (17.0, 5.8)):
        tree(E, x, h)
    walls(E, 0, 14)
    glass(E, 1.2, 2.6, 0.95, 2.35, 3)
    glass(E, 9.8, 12.4, 0.95, 2.35, 5)
    s.rect(*E(3.5, 2.55), 2.0 * m, 2.55 * m, '#2c170c')
    s.rect(*E(3.7, 2.35), 1.6 * m, 2.35 * m, '#6a3c1e')
    for x in (3.82, 4.56):
        for y in (2.15, 1.05):
            s.rect(*E(x, y), 0.62 * m, 0.9 * m, 'none', '#c98e52', 4, 'stroke-width="3"')
            s.circle(*E(x + 0.31, y - 0.45), 11, 'none', '#c98e52', 'stroke-width="2"')
    gallery(E, 0, 14)
    roof(E, 0, 14)
    chimney(E, 6.4)
    lantern(E, 3.1, 2.0)
    lantern(E, 5.9, 2.0)
    s.rect(*E(5.9, 2.82), 3.4 * m, 0.46 * m, '#efe2c6', '#2c170c', 4)
    s.text(*E(7.6, 2.48), 'International Café', 21, extra='font-family="Kalam, Segoe Print, cursive"')

    E = view(678, 1216, 330, 10, 'East: terrace and big window on the left, stream bay and footbridge on the right')
    # looking west: south is on the left, north on the right
    for x, h in ((-2.6, 4.4), (13.4, 5.6), (14.9, 4.4), (16.3, 6.0)):
        tree(E, x, h)
    walls(E, 0, 10)
    gallery(E, 0, 10)
    s.rect(*E(0.7, 4.75), 4.9 * m, 4.75 * m, '#2c170c')            # the tall framed glass section
    glass(E, 0.95, 5.35, 0.2, 4.5, 5, 4)
    glass(E, 6.7, 9.5, SILL, 2.2, 4)
    roof(E, 0, 10)
    s.poly([E(0.35, 4.75), E(3.15, 6.15), E(5.95, 4.75)], '#2c170c')
    s.poly([E(0.95, 4.68), E(3.15, 5.78), E(5.35, 4.68)], '#ffbd5c')
    s.poly([E(0.1, 4.78), E(3.15, 6.34), E(6.2, 4.78)], stroke='#f3f5fd', width=13, closed=False)
    chimney(E, 7.3)
    s.rect(*E(-0.3, 0.12), 6.4 * m, 0.24 * m, '#6a4326')            # terrace deck and rail
    s.rect(*E(-0.3, 1.0), 6.4 * m, 0.09 * m, '#3f2514')
    for i in range(14):
        s.rect(*E(-0.3 + i * 0.49, 1.0), 0.08 * m, 0.9 * m, '#4d2f1a')
    for x in (-0.25, 6.0):
        lantern(E, x, 1.3)
    s.poly([E(6.1, 0.05), E(10.8, 0.05), E(12.6, -0.85), E(5.4, -0.85)], '#4d89ad')
    for x, y, r in ((6.2, -0.1, 20), (7.0, -0.35, 15), (9.9, -0.1, 24), (10.7, -0.4, 17), (5.6, -0.55, 18)):
        s.circle(*E(x, y), r, '#7b7a80')
        s.circle(E(x, y)[0], E(x, y)[1] - r * 0.55, r * 0.6, '#eef2fb')
    for i in range(9):
        s.rect(*E(10.55 + i * 0.28, 0.22), 0.24 * m, 0.14 * m, '#68401f', '#2c170c')
    s.poly([E(10.55, 0.9), E(11.8, 1.08), E(13.05, 0.9)], stroke='#3f2514', width=6, closed=False)
    for x in (10.6, 11.8, 13.0):
        s.rect(*E(x, 1.0), 0.08 * m, 0.85 * m, '#3f2514')
    for x, y, label in ((3.1, -0.55, 'terrace'), (8.5, -0.6, 'stream'), (11.8, 1.45, 'footbridge'), (8.1, 2.55, 'stream-bay window')):
        s.text(*E(x, y), label, 14, fill='#10182f' if y < 0 else '#fff', weight=600)
    s.save('2-outside.svg')


def section_sheet():
    s = Sheet(1400, 980, 'Sheet 3: can you see the water from your seat? (side view, looking north)')
    eye_x = world(*BAY_SEAT)[0]
    m, left, base = 95, 29.0, 4.6

    def panel(top, title, deck, stream_x, verdict, good):
        P = lambda x, h: (70 + (x - left) * m, top + (base - h) * m)
        s.text(40, top - 12, title, 17, 'start', weight=600)
        near, far = stream_x - STREAM_W / 2, stream_x + STREAM_W / 2
        ground = [P(32.0, FLOOR), P(32.0, FLOOR - 0.9)]
        if deck:
            ground = [P(32.0, 1.75), P(near - 0.2, 1.65)]
        bed = ground + [P(near - 0.15, BAY_WATER), P(near, BAY_WATER - 0.3), P(far, BAY_WATER - 0.3), P(far + 0.15, BAY_WATER), P(far + 0.9, 1.7), P(42.0, 1.9), P(42.0, 0.8), P(29.0, 0.8), P(29.0, FLOOR), P(32.0, FLOOR)]
        s.poly(bed, '#c3b39a', '#7d6a52')
        s.poly([P(near - 0.15, BAY_WATER), P(far + 0.15, BAY_WATER), P(far, BAY_WATER - 0.3), P(near, BAY_WATER - 0.3)], '#5f9fc4')
        s.rect(*P(29.0, FLOOR), 3.0 * m, 0.1 * m, '#6a4326')
        s.rect(*P(31.7, FLOOR + SILL), 0.3 * m, SILL * m, '#6a4326')
        s.rect(*P(31.77, FLOOR + 2.1), 0.06 * m, (2.1 - SILL) * m, '#bfe0ee', '#4d7f98')
        if deck:
            s.rect(*P(32.0, FLOOR), (TERRACE[1] - 32.0) * m, 0.16 * m, '#8a5c36', '#3f2514')
            s.text(*P(34.0, FLOOR - 0.45), 'terrace deck, 4 m', 13)
        hx, hy = P(eye_x, FLOOR + EYE)
        s.circle(hx - 8, hy, 14, '#a8644a')
        s.poly([(hx - 12, hy + 14), P(eye_x - 0.18, FLOOR + 0.5), P(eye_x + 0.3, FLOOR + 0.5)], '#7d2f2b')
        edge = (TERRACE[1], FLOOR) if deck else (31.8, FLOOR + SILL)
        limit = first_visible_x(eye_x, edge[0], edge[1] - FLOOR)
        s.poly([(hx, hy), P(*edge), P(limit, BAY_WATER)], stroke='#2e7d46' if good else '#b3372c', width=3, closed=False, extra='stroke-dasharray="10 6"')
        s.circle(*P(limit, BAY_WATER), 5, '#2e7d46' if good else '#b3372c')
        s.text(*P(stream_x, BAY_WATER - 0.55), 'stream', 14, weight=600)
        s.text(*P(limit, BAY_WATER + 0.18 if good else BAY_WATER + 0.28), 'view reaches the water level here', 12, 'start' if good else 'middle')
        s.text(1360, top + 40, verdict, 17, 'end', '#2e7d46' if good else '#b3372c', 700)
        for h, label in ((FLOOR, f'floor +{FLOOR} m'), (BAY_WATER, f'water +{BAY_WATER} m')):
            s.text(1360, P(0, h)[1] + 4, label, 13, 'end')

    panel(100, 'A. Stream bay, seat beside the glass: no deck outside', False, stream_x_at(world(*BAY_SEAT)[1]), 'Water in view', True)
    panel(545, 'B. Big window, same distance from the glass: the terrace deck is in the way', True, stream_x_at(-20.5), 'Stream hidden by the deck', False)
    s.text(40, 958, f'Seated eye {EYE} m and window sill {SILL} m above the floor. Terrace rail (not drawn): it must be open; a solid 1.0 m rail hides the stream from a seated person. Heights are assumed.', 13, 'start')
    s.save('3-stream-view.svg')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    plan_sheet()
    outside_sheet()
    section_sheet()
    for name, detail, ok in checks():
        print(f'{"PASS" if ok else "FAIL"}  {name}: {detail}')
    print(f'seats {len(SEATS)} (including piano stool); interior {IW:.1f} x {ID:.1f} = {IW * ID:.0f} m2')
    print(f'terrace {(TERRACE[1] - TERRACE[0]) * (TERRACE[3] - TERRACE[2]):.0f} m2; north wall to pool edge {CAFE[2] - (SPRING[1] + POOL_R):.1f} m')
