"""Alternative A (the first 41-place proposal, not chosen): data, rule checks and a labelled top-down SVG map.

    python tools/layout/master_layout.py

Writes docs/layout/review/A-plan.svg and prints the checks. World units are metres:
x to the east, z to the south (north, the forest and mountains, is negative z), as in the app.
Standard library only.
"""
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'docs' / 'layout' / 'review' / 'A-plan.svg'
WALK = 4.5  # avatar walking speed in the app, m/s

# status: K kept as is, R existing building or place with a new role, N new, X removed
# buildings: number, name, x, z, width (along x before rotation), depth, rotated 90 degrees?, status
BUILDINGS = [
    (2, 'Welcome house (faces the plaza)', 12, 45, 6, 5, True, 'R'),
    (None, 'Kutch embroidery', -8.5, 20, 5.2, 4, True, 'K'), (None, 'Channapatna toys', -8.5, 28, 5.2, 4, True, 'K'),
    (None, 'Jaipur blue pottery', -8.5, 36, 5.2, 4, True, 'K'), (None, 'Madhubani art', 8.5, 20, 5.2, 4, True, 'K'),
    (None, 'Dhokra metalwork', 8.5, 28, 5.2, 4, True, 'K'), (None, 'Papier-mache', 8.5, 36, 5.2, 4, True, 'K'),
    (None, 'Chikankari', -22, 18, 6, 5, True, 'K'), (None, 'Pattachitra', -22, 28, 6, 5, True, 'K'),
    (None, 'Textile stall', -22, 38, 5, 4, True, 'N'),
    (None, 'Winter bakery', 22, 18, 6, 5, True, 'K'), (None, 'Bamboo & cane', 22, 28, 6, 5, True, 'K'),
    (None, 'Artisan studio', 22, 38, 6, 5, True, 'N'),
    (8, 'Gifts (faces the back lane)', -23, 9, 6, 5, True, 'N'),
    (15, 'Chess & carrom', 31, -4, 6, 5, True, 'K'), (16, 'Bookshop', 31, 6, 6, 5, True, 'K'),
    (17, 'Chai & cards', 15, -14, 6, 5, False, 'R'),
    (18, 'International cafe', 25, -22, 10, 7, False, 'K'),
    (21, 'Art studio', -30, 1, 7, 5, True, 'K'), (22, 'Poems & letters', -30, -19, 6, 5, True, 'K'),
    (23, 'Kashmiri community hall', -34.5, -36, 12, 9, True, 'R'),
    (27, 'Hidden bookshop nook', -9, -31, 4, 3, False, 'N'),
    (30, 'Chai counter', -15, -49, 3, 1.5, False, 'N'),
    (40, "Dog's hut & woodcarver", 12, -74, 4, 4, False, 'N'),
    (13, 'Clock tower (optional)', 8, 12, 2, 2, False, 'N'),
    (None, 'plain house (removed)', -14, -13, 6, 5, False, 'X'), (None, 'plain house (removed)', -12, 45, 6, 5, False, 'X'),
    (None, 'placeholder house (replaced)', -33, -36, 7, 5, True, 'X'),
]
STAGE = (10, 'Main stage', 13, -3, 8, 5, True, 'K')

# open places: number, name, x, z, radius or (w, d), status, kind
PLACES = [
    (9, 'Central square', 0, 0, 16, 'K', 'square'),
    (25, 'Harsingar courtyard', 0, -23, 7, 'K', 'court'),
    (29, 'Main bonfire +3 m', -22, -53, 9, 'K', 'clearing'),
    (33, 'Stargazing terrace +6 m', 29, -56, 6, 'K', 'terrace'),
    (5, 'Craft terrace', 0, 40.5, (12, 4.5), 'N', 'terrace'),
    (None, 'Entrance plaza', 0, 46, (12, 6), 'N', 'terrace'),
    (3, 'Arrival garden', -12, 45, (8, 6), 'N', 'garden'),
    (11, 'Wishing corner', -12, -11, (6, 5), 'N', 'garden'),
    (None, 'Cafe forecourt', 25, -15, (10, 5), 'N', 'terrace'),
    (None, 'Hall forecourt', -26, -36, (5, 9), 'N', 'terrace'),
    (None, 'Audience lawn', 4, -3, (10, 12), 'K', 'lawn'),
]
SPRING = (34, 31, -38, 3.5)
SMALL_FIRE = (35, 37, -42)
TREE = (-5, -5, 3.6)

# paths: name, points, width (m), kind main|secondary|trail|removed, status
PATHS = [
    ('Artisan lane', [(0, 50), (0, 16)], 7, 'main', 'K'),
    ('Cross lane', [(-17, 40.5), (17, 40.5)], 3.5, 'main', 'N'),
    ('West back lane', [(-17, 40.5), (-17, 13), (-12.5, 10.5)], 4, 'main', 'K'),
    ('East back lane', [(17, 40.5), (17, 13), (12.5, 10.5)], 4, 'main', 'K'),
    ('West road', [(-16, 1), (-26.5, 1)], 4, 'main', 'K'),
    ('Poetry lane', [(-26, 1), (-26, -36)], 3.5, 'main', 'K'),
    ('Forest path', [(-26, -36), (-24.5, -42), (-22, -46)], 3, 'main', 'N'),
    ('Lower forest trail', [(-17, -57), (-10, -60), (10, -60), (22, -58.5), (25, -57)], 2.5, 'main', 'K'),
    ('East road', [(16, 1), (27, 1)], 4, 'main', 'K'),
    ('Cafe lane', [(25, 1), (25, -12.5)], 4, 'main', 'K'),
    ('North path', [(0, -16), (0, -16.5)], 5, 'main', 'K'),
    ('Courtyard lane', [(-26, -21), (-7, -22)], 3, 'main', 'N'),
    ('Courtyard lane', [(7, -22), (17, -21), (19.5, -17)], 3, 'main', 'N'),
    ('Cafe rear path', [(25, -25.5), (28, -31), (30, -34.5)], 2, 'secondary', 'N'),
    ('Stone steps', [(30.5, -41.5), (29.5, -50)], 1.6, 'secondary', 'N'),
    ('To small fire', [(34.2, -39.5), (36, -41)], 1.5, 'secondary', 'N'),
    ('Nook gap', [(-4.5, -27.5), (-7.5, -30)], 1.2, 'secondary', 'N'),
    ('Upper scenic trail', [(-27, -57), (-33, -62), (-38, -67), (-30, -72), (-20, -73), (-10, -77), (-4, -78), (5, -76), (12, -71),
                            (19, -71), (24, -67), (27, -61.5)], 1.8, 'trail', 'N'),
    ('Side path to spring (removed)', [(32, -17), (32, -39)], 2.5, 'removed', 'X'),
]

# small markers without a footprint: number, name, x, z, status
MARKERS = [
    (1, 'Entrance gate', 0, 50, 'K'), (4, 'Artisan lane', 0, 26, 'K'), (6, 'West back lane', -17, 33, 'K'),
    (7, 'East back lane', 17, 33, 'K'), (12, 'Photo spot', -5, 3, 'N'), (14, 'East road', 21, 1, 'K'),
    (19, 'Cafe rear path', 27.5, -30, 'N'), (20, 'West road', -21, 1, 'K'), (24, 'North path', 0, -14.5, 'K'),
    (26, 'Courtyard lane', -16, -21.5, 'N'), (28, 'Forest path', -24.5, -42, 'N'), (31, 'Lower forest trail', 0, -60, 'K'),
    (32, 'Resting spot', -6, -61, 'N'), (32, 'Resting spot', 14, -61, 'N'), (36, 'Stone steps', 30, -46, 'N'),
    (37, 'Valley viewpoint', -38, -67, 'N'), (38, 'Hidden poetry stones', -20, -73, 'N'), (39, 'Mystery door', -4, -78, 'N'),
    (41, 'Firefly glade', 24, -67, 'N'),
]
QUIET = [('spring', 32, -40, 10), ('stars', 29, -56, 7), ('nook', -9, -31, 4), ('upper trail', None, None, None)]
BOUNDS = (-62, 62, -82, 60)

LEGEND = [
    ('Arrival and market (south)', [
        (1, 'K', 'Entrance gate'), (2, 'R', 'Welcome house on the entrance plaza: host, map, avatars, invites'),
        (3, 'N', 'Arrival garden: deodars, benches, activity board'), (4, 'K', 'Artisan lane: 6 open-front craft shops'),
        (5, 'N', 'Craft terrace + cross lane joining the market lanes'), (6, 'K', 'West back lane: Chikankari, Pattachitra + new textile stall'),
        (7, 'K', 'East back lane: bakery, bamboo & cane + new artisan studio'), (8, 'N', 'Gift & postcard shop (near its reserved spot)')]),
    ('Central square', [
        (9, 'K', 'Central square and Christmas tree'), (10, 'K', 'Main stage and audience lawn'),
        (11, 'N', 'Wishing corner: wishing wall under a chinar'), (12, 'N', 'Photo spot facing the tree'), (13, 'N', 'Clock tower (optional)')]),
    ('Cafes (east)', [
        (14, 'K', 'East road'), (15, 'K', 'Chess & carrom cafe'), (16, 'K', 'Bookshop and reading room'),
        (17, 'R', 'Chai & cards house (second small cafe)'), (18, 'K', 'International cafe + new forecourt terrace'),
        (19, 'N', 'Cafe rear garden path to the spring')]),
    ('Arts and community (west)', [
        (20, 'K', 'West road (ends at the studio)'), (21, 'K', 'Art studio'), (22, 'K', 'Poetry lane: Poems & letters'),
        (23, 'R', 'Kashmiri community hall +2 m, forecourt')]),
    ('Courtyards (middle)', [
        (24, 'K', 'North path'), (25, 'K', 'Harsingar courtyard: garlands'), (26, 'N', 'Courtyard lane: poetry lane to cafe'),
        (27, 'N', 'Hidden bookshop nook')]),
    ('Forest and quiet places (north)', [
        (28, 'N', 'Forest path to the bonfire'), (29, 'K', 'Main forest bonfire +3 m, log ring'), (30, 'N', 'Bonfire chai counter'),
        (31, 'K', 'Lower forest trail (step-free)'), (32, 'N', 'Resting spots'), (33, 'K', 'Stargazing terrace +6 m'),
        (34, 'K', 'Hidden spring, footbridge, fireflies'), (35, 'K', 'Small spring bonfire'),
        (36, 'N', 'Stone steps spring to stars (not step-free)')]),
    ('Upper scenic trail (new loop)', [
        (37, 'N', 'Valley viewpoint'), (38, 'N', 'Hidden poetry stones'), (39, 'N', 'Mystery door'),
        (40, 'N', "Mountain dog's hut, hidden woodcarver"), (41, 'N', 'Firefly glade')]),
]


def length(points):
    return sum(math.dist(a, b) for a, b in zip(points, points[1:]))


def checks():
    out = []
    square_r = 16
    via_west = [(-16, 1), (-26, 1), (-26, -36), (-24.5, -42), (-22, -46)]
    via_court = [(0, -16), (0, -16.5), (-7, -22), (-26, -21), (-26, -36), (-24.5, -42), (-22, -46)]
    for name, route in (('square edge to bonfire clearing, west road', via_west), ('square edge to bonfire clearing, courtyard lane', via_court)):
        d = length(route)
        out.append((name, f'{d:.0f} m, {d / WALK:.1f} s', 45 <= d <= 68))
    d = length([(0, 50), (0, 16)])
    out.append(('entrance gate to square edge', f'{d:.0f} m, {d / WALK:.1f} s', True))
    loops = {
        'market loop (one side)': [(0, 16), (0, 40.5), (-17, 40.5), (-17, 13), (-12.5, 10.5)],
        'courtyard loop': [(0, -16), (0, -16.5), (7, -22), (17, -21), (19.5, -17), (25, -12.5), (25, 1), (16, 1)],
        'village loop (spec diagram)': [(-16, 1), (-26, 1), (-26, -36), (-24.5, -42), (-22, -46), (-17, -57), (-10, -60), (10, -60),
                                        (22, -58.5), (25, -57), (29.5, -50), (30.5, -41.5), (30, -34.5), (28, -31), (25, -25.5),
                                        (25, -12.5), (25, 1), (16, 1)],
        'forest loop (upper + lower trail)': [p for p in PATHS if p[0] == 'Upper scenic trail'][0][1] + [(25, -57), (22, -58.5), (10, -60), (-10, -60), (-17, -57)],
    }
    for name, route in loops.items():
        d = length(route)
        out.append((name, f'{d:.0f} m, {d / WALK:.0f} s', True))
    hall, stage = (-26, -36), (13, -3)
    out.append(('community hall forecourt to main stage', f'{math.dist(hall, stage):.0f} m', math.dist(hall, stage) >= 30))
    cafe, spring = (25, -22), (31, -38)
    behind = (spring[1] - cafe[1]) < 0  # the cafe faces south (+z); behind means further north
    out.append(('spring behind the cafe (cafe faces south)', f'{math.dist(cafe, spring):.0f} m away, behind: {behind}', behind and math.dist(cafe, spring) <= 25))
    for name, place in (('spring', (31, -38)), ('stargazing terrace', (29, -56)), ('hidden bookshop nook', (-9, -31)), ('bookshop', (31, 6))):
        d = math.dist(place, stage)
        out.append((f'{name} to main stage', f'{d:.0f} m', d >= 30))
    tree_to_square = math.dist(TREE[:2], (0, 0))
    out.append(('Christmas tree inside the square; no bonfire there', f'tree {tree_to_square:.0f} m from centre; nearest fire {math.dist((0, 0), (-22, -53)):.0f} m', tree_to_square < 16))
    return out


# ---------------------------------------------------------------- drawing
S = 7.0          # pixels per metre
M = 34           # margin
X0, X1, Z0, Z1 = -64, 64, -86, 62
W_MAP = (X1 - X0) * S + 2 * M
H = (Z1 - Z0) * S + 2 * M + 30
W_LEG = 520
COL = {'K': '#7a5236', 'R': '#c9762b', 'N': '#2f8a55', 'X': '#c0392b'}
TAG = {'K': 'kept', 'R': 'new role', 'N': 'new', 'X': 'removed'}


def px(x, z):
    return M + (x - X0) * S, M + 30 + (z - Z0) * S


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def rect(x, z, w, d, rotated):
    if rotated:
        w, d = d, w
    a = px(x - w / 2, z - d / 2)
    return a[0], a[1], w * S, d * S


def svg():
    o = []
    add = o.append
    add(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W_MAP + W_LEG:.0f}" height="{H:.0f}" viewBox="0 0 {W_MAP + W_LEG:.0f} {H:.0f}" font-family="Segoe UI, Arial, sans-serif">')
    add('<defs><pattern id="trees" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="#cfdcc6"/>'
        '<path d="M6 15 l4 -9 l4 9 z M15 21 l3.5 -8 l3.5 8 z" fill="#86a47f"/></pattern>'
        '<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#c9762b"/><line x1="0" y1="0" x2="0" y2="6" stroke="#f1c48f" stroke-width="2"/></pattern>'
        '<marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#333"/></marker></defs>')
    add(f'<rect width="{W_MAP + W_LEG:.0f}" height="{H:.0f}" fill="#f6f1e7"/>')
    add(f'<text x="{M}" y="26" font-size="21" font-weight="700" fill="#2b2140">Himalayan town: proposed master layout (for approval)</text>')
    # world: forest everywhere, then the town ground and clearings
    bx0, bz0 = px(BOUNDS[0], BOUNDS[2])
    bx1, bz1 = px(BOUNDS[1], BOUNDS[3])
    add(f'<rect x="{bx0:.1f}" y="{bz0:.1f}" width="{bx1 - bx0:.1f}" height="{bz1 - bz0:.1f}" fill="url(#trees)" stroke="#6d6d6d" stroke-dasharray="6 4"/>')
    mx0, mz0 = px(BOUNDS[0], Z0 + 1)
    add(f'<rect x="{mx0:.1f}" y="{mz0:.1f}" width="{bx1 - bx0:.1f}" height="{bz0 - mz0:.1f}" fill="#bcc3d2"/>')
    add(f'<text x="{(bx0 + bx1) / 2:.0f}" y="{(mz0 + bz0) / 2 + 5:.0f}" text-anchor="middle" font-size="13" fill="#3d4456">MOUNTAINS (scenery, outside the walkable area)</text>')
    tx, tz = px(-38, -46)
    tw, th = 76 * S, 100 * S
    add(f'<rect x="{tx:.1f}" y="{tz:.1f}" width="{tw:.1f}" height="{th:.1f}" rx="18" fill="#ece4d3"/>')
    for name, x, z, r in (('clearing', -22, -53, 10), ('clearing', 31, -38, 8), ('clearing', 29, -56, 7.5), ('clearing', 37, -42, 4)):
        cx, cz = px(x, z)
        add(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{r * S:.1f}" fill="#ece4d3"/>')
    # quiet zones
    for name, x, z, r in QUIET:
        if x is None:
            continue
        cx, cz = px(x, z)
        add(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{r * S:.1f}" fill="#8fb8e0" fill-opacity="0.28" stroke="#5b8fc4" stroke-dasharray="4 3"/>')
    # paths
    for name, pts, width, kind, status in PATHS:
        d = ' '.join(f'{"M" if i == 0 else "L"}{px(*p)[0]:.1f},{px(*p)[1]:.1f}' for i, p in enumerate(pts))
        if kind == 'main':
            add(f'<path d="{d}" fill="none" stroke="#a9875d" stroke-width="{width * S + 3:.1f}" stroke-linecap="round" stroke-linejoin="round"/>')
            add(f'<path d="{d}" fill="none" stroke="{"#e9d2a6" if status == "N" else "#dcc196"}" stroke-width="{width * S:.1f}" stroke-linecap="round" stroke-linejoin="round"/>')
            if status == 'N':
                add(f'<path d="{d}" fill="none" stroke="{COL["N"]}" stroke-width="1.6" stroke-dasharray="7 5"/>')
        elif kind == 'secondary':
            add(f'<path d="{d}" fill="none" stroke="#e6d6b8" stroke-width="{max(width * S, 7):.1f}" stroke-linecap="round" stroke-linejoin="round"/>')
            add(f'<path d="{d}" fill="none" stroke="{COL["N"]}" stroke-width="1.4" stroke-dasharray="3 4"/>')
        elif kind == 'trail':
            add(f'<path d="{d}" fill="none" stroke="#f0e2c4" stroke-width="{width * S + 4:.1f}" stroke-linecap="round" stroke-linejoin="round"/>')
            add(f'<path d="{d}" fill="none" stroke="#7b5a36" stroke-width="2.4" stroke-dasharray="9 6" stroke-linecap="round"/>')
        else:
            add(f'<path d="{d}" fill="none" stroke="{COL["X"]}" stroke-width="3" stroke-dasharray="6 5" opacity="0.85"/>')
    # open places
    for num, name, x, z, size, status, kind in PLACES:
        fill = {'square': '#e2cfaa', 'court': '#e9d9b8', 'clearing': '#e6d7b7', 'terrace': '#e9dcc0', 'garden': '#d5e6c8', 'lawn': '#d9e4c4'}[kind]
        stroke = COL['N'] if status == 'N' else '#a9875d'
        dash = ' stroke-dasharray="5 4"' if status == 'N' else ''
        if isinstance(size, tuple):
            x0, y0, w, h = rect(x, z, size[0], size[1], False)
            add(f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{w:.1f}" height="{h:.1f}" rx="5" fill="{fill}" stroke="{stroke}" stroke-width="1.5"{dash}/>')
        else:
            cx, cz = px(x, z)
            add(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{size * S:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="1.5"{dash}/>')
    # water, fires, tree
    cx, cz = px(SPRING[1], SPRING[2])
    add(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{SPRING[3] * S:.1f}" fill="#6fa8c8" stroke="#3f7896"/>')
    a, b = px(31, -36), px(31, -32)
    add(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="#6fa8c8" stroke-width="{1.6 * S:.1f}"/>')
    for x, z, r in ((-22, -53, 1.6), (37, -42, 1.0)):
        cx, cz = px(x, z)
        add(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{r * S:.1f}" fill="#f08a2a" stroke="#a34d0c" stroke-width="1.5"/>')
    for i in range(5):  # incomplete ring of logs
        ang = i / 6 * math.tau
        cx, cz = px(-22 + 4 * math.cos(ang), -53 + 4 * math.sin(ang))
        add(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{0.6 * S:.1f}" fill="#7a5236"/>')
    cx, cz = px(TREE[0], TREE[1])
    add(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="{TREE[2] * S:.1f}" fill="#2f6b45" stroke="#1d4a2e" stroke-width="2"/>'
        f'<path d="M{cx:.1f},{cz - 13:.1f} l4,9 l-8,0 z" fill="#ffe08a"/>')
    # buildings
    for num, name, x, z, w, d, rot, status in BUILDINGS + [STAGE]:
        x0, y0, rw, rh = rect(x, z, w, d, rot)
        if status == 'X':
            add(f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{rw:.1f}" height="{rh:.1f}" fill="none" stroke="{COL["X"]}" stroke-width="1.8" stroke-dasharray="4 3"/>'
                f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x0 + rw:.1f}" y2="{y0 + rh:.1f}" stroke="{COL["X"]}" stroke-width="1.2"/>')
            continue
        fill = 'url(#hatch)' if status == 'R' else COL[status]
        add(f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{rw:.1f}" height="{rh:.1f}" fill="{fill}" stroke="#3b2414" stroke-width="1.2"/>')
    # area names written on the map
    for text, x, z, size, angle in (('ARTISAN LANE', 3.6, 26, 11, 90), ('CENTRAL SQUARE', -2, 14.3, 12, 0), ('POETRY LANE', -23.4, -9, 10, 90),
                                    ('CAFE LANE', 27.6, -6, 10, 90), ('LOWER FOREST TRAIL', 0, -63.2, 11, 0),
                                    ('UPPER SCENIC TRAIL', -2, -81, 11, 0), ('FOREST', -48, -20, 14, 0), ('FOREST', 48, 20, 14, 0),
                                    ('ENTRANCE', 0, 55.5, 12, 0), ('quiet', 37.5, -33, 10, 0), ('quiet', 35.5, -60.5, 10, 0)):
        cx, cz = px(x, z)
        add(f'<text x="{cx:.1f}" y="{cz:.1f}" font-size="{size}" font-style="italic" fill="#4a3a2a" text-anchor="middle" letter-spacing="1"'
            + (f' transform="rotate({angle} {cx:.1f} {cz:.1f})"' if angle else '') + f'>{text}</text>')
    # numbered markers
    seen = set()
    marks = [(n, x, z, s) for n, _, x, z, *_r, s in [(b[0], b[1], b[2], b[3], b[7]) for b in BUILDINGS + [STAGE]] if n]
    marks += [(p[0], p[2], p[3], p[5]) for p in PLACES if p[0]]
    marks += [(m[0], m[2], m[3], m[4]) for m in MARKERS]
    marks += [(SPRING[0], SPRING[1] - 5.5, SPRING[2] + 1, 'K'), (SMALL_FIRE[0], SMALL_FIRE[1] + 3, SMALL_FIRE[2], 'K')]
    offsets = {9: (8, 9), 10: (0, -6.5), 29: (0, 6.5), 25: (5, 3), 33: (0, -8.5), 18: (-7.5, 0), 23: (0, -8), 3: (0, -4.5), 5: (7, 0), 11: (0, 0)}
    for n, x, z, status in marks:
        dx, dz = offsets.get(n, (0, 0)) if n not in seen else (0, 0)
        seen.add(n)
        cx, cz = px(x + dx, z + dz)
        add(f'<circle cx="{cx:.1f}" cy="{cz:.1f}" r="11" fill="#fff" stroke="{COL[status]}" stroke-width="2.6"/>'
            f'<text x="{cx:.1f}" y="{cz + 4.3:.1f}" font-size="12" font-weight="700" text-anchor="middle" fill="#222">{n}</text>')
    # compass and scale
    cx, cz = px(55, -44)
    add(f'<line x1="{cx:.1f}" y1="{cz + 22:.1f}" x2="{cx:.1f}" y2="{cz - 18:.1f}" stroke="#333" stroke-width="2.5" marker-end="url(#arrow)"/>'
        f'<text x="{cx:.1f}" y="{cz - 24:.1f}" font-size="14" font-weight="700" text-anchor="middle">N</text>')
    sx, sz = px(-58, 57)
    add(f'<rect x="{sx:.1f}" y="{sz - 6:.1f}" width="{20 * S:.1f}" height="6" fill="#333"/><text x="{sx:.1f}" y="{sz + 10:.1f}" font-size="11">0</text>'
        f'<text x="{sx + 20 * S:.1f}" y="{sz + 10:.1f}" font-size="11" text-anchor="end">20 m (about 4.5 s walk)</text>')
    # legend
    lx = W_MAP + 4
    y = 58
    add(f'<text x="{lx}" y="{y}" font-size="15" font-weight="700" fill="#2b2140">Key</text>')
    y += 20
    for status in 'KRNX':
        sw = f'<rect x="{lx}" y="{y - 11}" width="22" height="13" fill="{"url(#hatch)" if status == "R" else (COL[status] if status != "X" else "none")}" stroke="{COL[status] if status == "X" else "#3b2414"}"' + (' stroke-dasharray="4 3"' if status == 'X' else '') + '/>'
        label = {'K': 'Kept as it is', 'R': 'Existing building, new role', 'N': 'New', 'X': 'Removed or replaced'}[status]
        add(f'{sw}<text x="{lx + 30}" y="{y}" font-size="12.5">{label}</text>')
        y += 18
    for line, desc in ((('#dcc196', 9, None), 'Main route, step-free (gradient within 1:12)'), (('#e6d6b8', 6, '3 4'), 'Secondary path'),
                       (('#7b5a36', 2.4, '9 6'), 'Forest trail (natural, gentle)'), ((COL['X'], 3, '6 5'), 'Path removed')):
        colour, width, dash = line
        add(f'<line x1="{lx}" y1="{y - 4}" x2="{lx + 22}" y2="{y - 4}" stroke="{colour}" stroke-width="{width}"' + (f' stroke-dasharray="{dash}"' if dash else '') + f'/><text x="{lx + 30}" y="{y}" font-size="12.5">{desc}</text>')
        y += 18
    add(f'<circle cx="{lx + 11}" cy="{y - 4}" r="8" fill="#8fb8e0" fill-opacity="0.4" stroke="#5b8fc4" stroke-dasharray="4 3"/><text x="{lx + 30}" y="{y}" font-size="12.5">Quiet zone: no stage music</text>')
    y += 26
    for title, items in LEGEND:
        add(f'<text x="{lx}" y="{y}" font-size="13" font-weight="700" fill="#2b2140">{esc(title)}</text>')
        y += 16
        for n, status, text in items:
            add(f'<text x="{lx}" y="{y}" font-size="11.8"><tspan font-weight="700">{n}</tspan>  {esc(text)} <tspan fill="{COL[status]}" font-weight="700">[{TAG[status]}]</tspan></text>')
            y += 15
        y += 6
    add(f'<text x="{lx}" y="{H - 14:.0f}" font-size="10.5" fill="#555">Plan view, north up. Placeholder footprints; final shapes come from the building designs.</text>')
    add('</svg>')
    return '\n'.join(o)


if __name__ == '__main__':
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(svg(), encoding='utf-8')
    print('wrote', OUT)
    for name, value, ok in checks():
        print(f"{'PASS' if ok else 'FAIL'}  {name}: {value}")
