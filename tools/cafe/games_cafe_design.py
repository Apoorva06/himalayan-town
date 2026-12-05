"""Chess & carrom cafe design proposal: data, checks and SVG drawing.

    python tools/cafe/games_cafe_design.py

Writes docs/cafe/games-cafe-design.svg (ground floor, site and front view) and prints the checks.
Units are metres. World axes match the app: x east, z south. The cafe faces west onto the cafe lane.
Standard library only.
"""
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'docs' / 'cafe' / 'games-cafe-design.svg'
PLAYER_R = 0.45  # src/physics/collision.ts
WALL = 0.4
SEAT = 0.44

# Today: centre (31, -4), 6 m of frontage x 5 m deep. Proposed: 8 x 7, front wall stays at x = 28.5.
FRONTAGE, DEPTH = 8.0, 7.0
FRONT_X, CZ = 28.5, -4.0
IW, ID = FRONTAGE - 2 * WALL, DEPTH - 2 * WALL
# Interior: u runs from the north wall to the south wall, v from the back (east) to the front (west).
DOOR = (2.8, 4.4)

CARROM = [(1.75, 2.8), (5.45, 2.8)]  # table centres, 0.9 m square, 4 stools each
CHESS = [(1.25, 5.3), (5.95, 5.3)]   # table centres, 0.7 m square, 2 chairs each
SOLID = (  # kind, u, v, width, depth
    [('carrom', u - 0.45, v - 0.45, 0.9, 0.9) for u, v in CARROM]
    + [('chess', u - 0.35, v - 0.35, 0.7, 0.7) for u, v in CHESS]
    + [('watching bench', 0.3, 0.0, 3.6, 0.5), ('chai shelf', 4.8, 0.0, 2.4, 0.6),
       ('shared chess board', 0.0, 3.7, 0.2, 0.9), ('chalk slate', IW - 0.1, 3.2, 0.1, 1.4)]
)
SEATS = (
    [(u + du, v + dv) for u, v in CARROM for du, dv in ((-0.75, 0), (0.75, 0), (0, -0.75), (0, 0.75))]
    + [(u + du, v) for u, v in CHESS for du in (-0.65, 0.65)]
    + [(u, 0.25) for u in (0.8, 1.6, 2.4, 3.2)]
)
ANCHORS = {
    'AUDIO_carrom_N': CARROM[0], 'AUDIO_carrom_S': CARROM[1], 'AUDIO_chess': CHESS[0], 'AUDIO_kettle': (6.0, 0.3),
}

# Neighbours, from tools/layout/master_layout.py: x0, x1, z0, z1
CAFE_BOX = (FRONT_X, FRONT_X + DEPTH, CZ - FRONTAGE / 2, CZ + FRONTAGE / 2)
BOOKSHOP = (28.5, 33.5, 3.0, 9.0)
FORECOURT = (20.0, 30.0, -17.5, -12.5)
LANE_EDGE_X = 25 + 4 / 2
STAGE = (13.0, -3.0)
PLINTH = 0.5  # lowest stone plinth in the building rules


def reachable(blockers, step=0.05):
    """Flood fill from the door with the avatar's radius. Returns the set of free points reached."""
    def free(u, v):
        in_door = DOOR[0] + PLAYER_R <= u <= DOOR[1] - PLAYER_R
        if not PLAYER_R <= u <= IW - PLAYER_R or v < PLAYER_R:
            return False
        if v > ID - PLAYER_R and not (in_door and v <= ID + 0.01):
            return False
        return all(math.dist((u, v), (min(max(u, x), x + w), min(max(v, y), y + d))) >= PLAYER_R
                   for _, x, y, w, d in blockers)
    start = (round(sum(DOOR) / 2 / step), round(ID / step))
    seen, todo = {start}, [start]
    while todo:
        i, j = todo.pop()
        for n in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if n not in seen and free(n[0] * step, n[1] * step):
                seen.add(n)
                todo.append(n)
    return {(i * step, j * step) for i, j in seen}


def checks():
    out = []

    def seats_check(name, blockers):
        cells = reachable(blockers)
        missed = [(round(a, 2), round(b, 2)) for a, b in SEATS if not any(math.dist((a, b), c) <= 1.0 for c in cells)]
        out.append((name, f'{len(SEATS) - len(missed)} of {len(SEATS)}; missed {missed}', not missed))

    seats_check('every seat reachable, empty room (stand within 1.0 m)', SOLID)
    # Games keep people seated for a long time, so repeat with every seat taken.
    seats_check('every seat reachable, all seats occupied',
                SOLID + [('seat', u - SEAT / 2, v - SEAT / 2, SEAT, SEAT) for u, v in SEATS])
    gap = BOOKSHOP[2] - CAFE_BOX[3]
    out.append(('gap to the bookshop, at least 1.5 m', f'{gap:.1f} m', gap >= 1.5))
    clear = CAFE_BOX[3] <= FORECOURT[2] or CAFE_BOX[2] >= FORECOURT[3]
    out.append(('clear of the International Cafe forecourt', f'{CAFE_BOX[2] - FORECOURT[3]:.1f} m', clear))
    apron = FRONT_X - LANE_EDGE_X
    out.append(('front wall clear of the cafe lane', f'{apron:.1f} m apron', apron >= 1.0))
    slope = PLINTH / apron
    out.append((f'ramp to a {PLINTH} m raised floor across the apron, within 1:12',
                f'{slope:.0%}; the most that fits is a {apron / 12:.3f} m rise', slope <= 1 / 12))
    return out


def draw():
    parts = []
    add = parts.append

    def rect(x, y, w, h, fill, stroke='#3b2a1e', extra=''):
        add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{fill}" stroke="{stroke}" {extra}/>')

    def text(x, y, s, size=12, anchor='middle', extra=''):
        add(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}" {extra}>{s.replace("&", "&amp;")}</text>')

    def line(points, stroke, width, extra=''):
        pts = ' '.join(f'{x:.1f},{y:.1f}' for x, y in points)
        add(f'<polyline points="{pts}" fill="none" stroke="{stroke}" stroke-width="{width}" {extra}/>')

    def circle(x, y, r, fill, stroke='#3b2a1e'):
        add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{fill}" stroke="{stroke}"/>')

    add('<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1300" viewBox="0 0 1400 1300" font-family="Segoe UI, sans-serif" fill="#2b1d12">')
    rect(0, 0, 1400, 1300, '#f5f0e6', 'none')
    text(30, 38, 'Chess & Carrom Café: design proposal', 24, 'start', 'font-weight="700"')

    # A. ground floor
    s, ox, oy = 96, 70, 140

    def P(u, v):
        return ox + u * s, oy + v * s

    text(ox - 40, 78, 'A. Ground floor (lane and entrance at the bottom, north to the left)', 16, 'start', 'font-weight="600"')
    rect(*P(-WALL, -WALL), FRONTAGE * s, DEPTH * s, '#6d5444')
    rect(*P(0, 0), IW * s, ID * s, '#e7d3b1')
    rect(*P(DOOR[0], ID), (DOOR[1] - DOOR[0]) * s, WALL * s, '#e7d3b1', 'none')
    for a, b in ((0.3, 2.4), (4.8, 6.9)):  # front windows
        rect(*P(a, ID + 0.12), (b - a) * s, 0.16 * s, '#ffc866')
    for u, v in CARROM:  # rug under each carrom table
        rect(*P(u - 1.05, v - 1.05), 2.1 * s, 2.1 * s, '#a8483c', 'none', 'opacity="0.3" rx="10"')
    for name, u, v, w, d in SOLID:
        rect(*P(u, v), w * s, d * s, '#e9c98f' if name == 'carrom' else '#9a6b43')
    for u, v in CARROM:
        for du in (-0.36, 0.36):
            for dv in (-0.36, 0.36):
                circle(*P(u + du, v + dv), 5, '#3b2a1e')
        circle(*P(u, v), 0.12 * s, 'none', '#a8483c')
    for u, v in CHESS:
        for i in range(4):
            for j in range(4):
                rect(*P(u - 0.24 + i * 0.12, v - 0.24 + j * 0.12), 0.12 * s, 0.12 * s,
                     '#3b2a1e' if (i + j) % 2 else '#f1e4c8', 'none')
    for u, v in SEATS:
        rect(*P(u - SEAT / 2, v - SEAT / 2), SEAT * s, SEAT * s, '#c9a06a', '#3b2a1e', 'rx="8"')
    for u, v in CARROM:
        text(*P(u, v - 1.12), 'carrom, 4', 13)
    for u, v in CHESS:
        text(*P(u, v - 0.5), 'chess, 2', 13)
    text(*P(2.1, 0.72), 'watching bench, 4', 13)
    text(*P(6.0, 0.36), 'chai shelf', 13, extra='fill="#fff"')
    text(*P(0.3, 4.2), 'shared board', 13, 'start')
    text(*P(IW - 0.2, 4.75), 'chalk slate', 13, 'end')
    text(*P(sum(DOOR) / 2, ID - 0.15), 'entrance 1.6 m', 13)
    for i, (u, v) in enumerate(ANCHORS.values(), 1):
        x, y = P(u, v + (0.27 if i < 3 else 0))
        if i == 4:
            x, y = P(7.0, 0.85)
        if i == 3:
            x, y = P(u, v + 0.58)
        circle(x, y, 11, '#1f5c4a', '#fff')
        text(x, y + 4, str(i), 12, extra='fill="#fff"')
    text(ox, oy + (DEPTH - WALL) * s + 28, '   '.join(f'{i} {n}' for i, n in enumerate(ANCHORS, 1)), 12, 'start')

    # B. site
    k, sx, sz = 24, 920, 120

    def S(x, z):
        return sx + (x - 18) * k, sz + (z + 19) * k

    def box(b, fill, label, colour='#fff', extra=''):
        rect(*S(b[0], b[2]), (b[1] - b[0]) * k, (b[3] - b[2]) * k, fill, extra=extra)
        text(*S((b[0] + b[1]) / 2, (b[2] + b[3]) / 2 + 0.2), label, 13, extra=f'fill="{colour}"')

    text(sx, 78, 'B. Site (north up)', 16, 'start', 'font-weight="600"')
    rect(sx, sz, 19 * k, 30 * k, '#cfdcc3', 'none')
    rect(*S(23, -12.5), 4 * k, 15.5 * k, '#d9bd92', 'none')
    rect(*S(18, -1), 9 * k, 4 * k, '#d9bd92', 'none')
    text(*S(25, -7), 'café lane', 12)
    box(FORECOURT, '#d8c8ac', 'International Café forecourt', '#2b1d12')
    box(BOOKSHOP, '#9b8a7c', 'bookshop')
    box(CAFE_BOX, '#7b5237', '')
    text(*S(32, -7.4), 'games café 8 × 7 m', 13, extra='fill="#fff"')
    rect(*S(28.5, -7), 5 * k, 6 * k, 'none', '#ffd98a', 'stroke-dasharray="6 5" stroke-width="2"')
    text(*S(31, -1.5), 'dashed: today, 6 × 5', 11, extra='fill="#ffd98a"')
    text(sx, sz + 30 * k + 22, f'Main stage centre is {FRONT_X - STAGE[0]:.1f} m west of the door.', 12, 'start')

    # C. front elevation
    m, ex, ground = 72, 140, 1245

    def E(x, y):
        return ex + x * m, ground - y * m

    text(30, 885, 'C. Front view from the lane (massing and materials, not final carving)', 16, 'start', 'font-weight="600"')
    y, i = 0.0, 0
    while y < 2.8 - 0.01:  # Kath-Kuni courses with protruding corner beams
        h = min(0.34 if i % 2 == 0 else 0.17, 2.8 - y)
        proud = 0.1 if i % 2 else 0.0
        rect(*E(-proud, y + h), (FRONTAGE + 2 * proud) * m, h * m, '#5a3a24' if i % 2 else '#a29a90')
        y, i = y + h, i + 1
    door_x = WALL + DOOR[0]
    rect(*E(door_x - 0.16, 2.3), 1.92 * m, 2.3 * m, '#3f2415')
    rect(*E(door_x, 2.14), 1.6 * m, 2.14 * m, '#ffcf78')
    for a in (0.7, 5.2):  # wide windows with folded-back shutters, so passers-by see the games
        rect(*E(a, 2.05), 2.1 * m, 1.3 * m, '#ffc866')
        for shutter in (a - 0.34, a + 2.1):
            rect(*E(shutter, 2.05), 0.34 * m, 1.3 * m, '#6b4428')
        for j in (1, 2):
            line([E(a + 2.1 * j / 3, 0.75), E(a + 2.1 * j / 3, 2.05)], '#5a3a24', 3)
    roof = [E(-0.8, 2.85), E(1.6, 4.35), E(FRONTAGE - 1.6, 4.35), E(FRONTAGE + 0.8, 2.85)]
    add(f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in roof)}" fill="#4e5560" stroke="#2c3138"/>')
    line([E(1.55, 4.37), E(FRONTAGE - 1.55, 4.37)], '#fbfbff', 9)
    rect(*E(2.6, 2.82), 2.8 * m, 0.46 * m, '#efe3cc')
    text(*E(FRONTAGE / 2, 2.48), 'Chess & Carrom', 24, extra='font-family="Kalam, Segoe Print, cursive"')
    for x in (3.15, 4.85):
        circle(*E(x, 2.0), 9, '#ffb000')
    line([(30, ground), (830, ground)], '#7c756e', 2)

    notes = ['Materials', 'Dry stone and deodar courses, corner beams proud', 'One storey with a deep slate roof',
             'Wide windows, timber shutters folded open', 'Floor level with the lane at the door',
             'Hand-lettered sign, two brass lanterns', 'Worn walnut-tone tables, wool rugs']
    for i, n in enumerate(notes):
        text(920, 1000 + i * 28, n, 15 if i == 0 else 13, 'start', 'font-weight="600"' if i == 0 else '')
    add('</svg>')
    return '\n'.join(parts)


if __name__ == '__main__':
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(draw(), encoding='utf-8')
    for name, detail, ok in checks():
        print(f'{"PASS" if ok else "FAIL"}  {name}: {detail}')
    print(f'seats indoors: {len(SEATS)}; interior {IW:.1f} x {ID:.1f} m = {IW * ID:.1f} m2 (today about {5.2 * 4.2:.1f} m2)')
    print(f'wrote {OUT}')
