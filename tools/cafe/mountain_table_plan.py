"""The Mountain Table floor plan: checks and SVG drawing, read from the same data file the app uses.

    python tools/cafe/mountain_table_plan.py

Reads src/world/config/mountainTable.json, writes docs/cafe/mountain-table-plan.svg and prints the checks.
Collision here mirrors src/physics/collision.ts: walls and the doorway as flat edges, furniture by exact distance
(rounded corners), armchairs and the round table as circles. Standard library only.
"""
import json
import math
import sys
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = json.loads((ROOT / 'src' / 'world' / 'config' / 'mountainTable.json').read_text(encoding='utf-8'))
OUT = ROOT / 'docs' / 'cafe' / 'mountain-table-plan.svg'
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'tools' / 'layout'))
import review  # noqa: E402  C-final lanes and square

R = 0.45  # avatar radius, src/physics/collision.ts
SEAT, ARMCHAIR_R = 0.44, 0.38
IW, ID = DATA['interior']['w'], DATA['interior']['d']
DOOR = DATA['entrance']['z']
CX, CZ, W, D, WALL = DATA['centre']['x'], DATA['centre']['z'], DATA['outer']['w'], DATA['outer']['d'], DATA['wall']
PORCH = DATA['porch']['depth']
DOORSTEP, BEND = DATA['lane']['doorstep'], DATA['lane']['bend']
WATCH = DATA['watchZone']
HEARTH = (DATA['hearth']['x'], DATA['hearth']['z'])
SEATS = DATA['seats']
AREAS = ['A', 'B', 'C', 'D', 'E', 'F']
MID = (DOOR[0] + DOOR[1]) / 2


def rect(o):
    return (o['x'] - o['w'] / 2, o['z'] - o['d'] / 2, o['w'], o['d'])


ROUNDED = [rect(t) for t in DATA['tables'] if t['shape'] == 'rect'] + [rect(f) for f in DATA['fixed']] \
    + [(s['x'] - SEAT / 2, s['z'] - SEAT / 2, SEAT, SEAT) for s in SEATS if s['kind'] != 'armchair']
CIRCLES = [(t['x'], t['z'], t['w'] / 2) for t in DATA['tables'] if t['shape'] == 'round'] \
    + [(s['x'], s['z'], ARMCHAIR_R) for s in SEATS if s['kind'] == 'armchair']
# A seated adult and their seat, as a circle round the seat centre (shoulders, knees, a chair pushed back a little).
# Sizes from common anthropometric figures: seated knee-to-back about 0.6 m, shoulder width about 0.45 m.
OCCUPANT = {'chair': 0.36, 'cushion': 0.36, 'bench': 0.3, 'stool': 0.32, 'armchair': 0.44}
SEATED = [rect(t) for t in DATA['tables'] if t['shape'] == 'rect'] + [rect(f) for f in DATA['fixed']]
SEATED_CIRCLES = [(t['x'], t['z'], t['w'] / 2) for t in DATA['tables'] if t['shape'] == 'round']     + [(s['x'], s['z'], OCCUPANT[s['kind']]) for s in SEATS]
# Places a visitor must reach along an aisle wide enough for two people to pass (1.1 m), with every seat taken.
# For a table group the aisle only has to reach the edge of the group: nobody walks through a ring of seated people.
_T = {t['id']: t for t in DATA['tables']}
_F = {f['id']: f for f in DATA['fixed']}
DESTINATIONS = {
    'chai counter (front, west end)': (_F['chai_counter']['x'] - 0.6, 1.45, 0.8), 'fireside circle': (_T['F']['x'], _T['F']['z'], 1.95),
    'card and Ludo booth': (_T['D']['x'], 4.3, 0.85), 'game shelves': (IW - 0.75, _F['game_shelves']['z'], 0.75),
    'little game table': (_T['E']['x'], _T['E']['z'], 1.25), 'chess window': (_T['C']['x'], _T['C']['z'], 1.2),
    "traveller's table": (_T['B']['x'], _T['B']['z'], 1.6), 'communal table': (_T['A']['x'], _T['A']['z'], 1.75)}


def box_distance(p, b):
    x, z, w, d = b
    return math.dist(p, (min(max(p[0], x), x + w), min(max(p[1], z), z + d)))


def reachable(step=0.05, r=R, rounded=None, circles=None):
    """Flood fill from the doorway for a walker of radius r. Returns the free points reached."""
    rounded, circles = rounded or ROUNDED, circles or CIRCLES
    def free(x, z):
        in_door = DOOR[0] + r <= z <= DOOR[1] - r
        if not r <= z <= ID - r or x > IW - r:
            return False
        if x < r and not (in_door and x >= -0.01):
            return False
        return all(box_distance((x, z), b) >= r for b in rounded) and all(math.dist((x, z), (cx, cz)) >= c + r for cx, cz, c in circles)
    start = (0, round(MID / step))
    seen, todo = {start}, [start]
    while todo:
        i, j = todo.pop()
        for n in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if n not in seen and free(n[0] * step, n[1] * step):
                seen.add(n)
                todo.append(n)
    return [(i * step, j * step) for i, j in seen]


def footprint(s):
    r = 0.72 if s['kind'] == 'armchair' else SEAT
    return (s['x'] - r / 2, s['z'] - r / 2, r, r)


def overlap(a, b, tol=0.011):
    return min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]) > tol and min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]) > tol


def lane_gap(a, b, width, box, samples=3000):
    return min(box_distance((a[0] + (b[0] - a[0]) * i / samples, a[1] + (b[1] - a[1]) * i / samples), box) for i in range(samples + 1)) - width / 2


def lanes_with_new_nodes():
    """C-final lanes with the doorstep point and the bend in the scenic lane: (a, b, width, name)."""
    n = dict(review.CF['nodes'], games=tuple(DOORSTEP), bend=tuple(BEND))
    out = []
    for a, b, kind in review.CF['edges']:
        for p, q in ([(a, 'bend'), ('bend', b)] if (a, b) == ('sc3', 'games') else [(a, b)]):
            out.append((n[p], n[q], 3.2 if kind == 'main' else 1.8, f'{p}-{q}'))
    return out


def checks():
    out = []
    counts = {a: sum(1 for s in SEATS if s['area'] == a) for a in AREAS}
    out.append(('22 seats: A6 B4 C2 D4 E2 F4', ' '.join(f'{a}{n}' for a, n in counts.items()), list(counts.values()) == [6, 4, 2, 4, 2, 4]))
    items = {f"table {t['id']}": rect(t) for t in DATA['tables']}
    items.update({f['id']: rect(f) for f in DATA['fixed']})
    items.update({s['id']: footprint(s) for s in SEATS})
    kinds = {s['id']: s['kind'] for s in SEATS}
    # bench seats are meant to sit on the booth banquette; armchairs are round, so they are compared as circles
    skip = lambda x, y: {x, y} <= {'booth_banquette', 'SEAT_D1', 'SEAT_D2'} or (kinds.get(x) == kinds.get(y) == 'armchair')
    bad = [f'{a}/{b}' for (a, p), (b, q) in combinations(items.items(), 2) if overlap(p, q) and not skip(a, b)]
    arm = [s for s in SEATS if s['kind'] == 'armchair']
    bad += [f"{a['id']}/{b['id']}" for a, b in combinations(arm, 2) if math.dist((a['x'], a['z']), (b['x'], b['z'])) < 2 * ARMCHAIR_R]
    bad += [f'{n} outside' for n, (x, z, w, d) in items.items() if x < -0.01 or z < -0.01 or x + w > IW + 0.01 or z + d > ID + 0.01]
    out.append(('no furniture or seats overlap, all inside the walls', ', '.join(bad) or 'none', not bad))
    cells = reachable()
    missed = [s['id'] for s in SEATS if not any(math.dist((s['x'], s['z']), c) <= 1.0 for c in cells)]
    out.append(('every seat reachable from the door, all seats taken (within 1.0 m)', f'{len(SEATS) - len(missed)} of {len(SEATS)}; missed {missed}', not missed))
    wz = (WATCH['x'], WATCH['z'], WATCH['w'], WATCH['d'])
    inside = [n for n, b in items.items() if overlap(b, wz, 0.001)]
    walkable = sum(1 for c in cells if wz[0] <= c[0] <= wz[0] + wz[2] and wz[1] <= c[1] <= wz[1] + wz[3]) * 0.05 ** 2
    out.append((f"open floor inside the entrance kept free ({WATCH['w']} x {WATCH['d']} m)", f'{walkable:.1f} m2 walkable; furniture inside: {inside or "none"}', not inside and walkable >= 3.5))
    chairs = {s['id']: s for s in SEATS if s['area'] == 'F'}
    tea = next(t for t in DATA['tables'] if t['id'] == 'F')
    dist = [math.dist((s['x'], s['z']), (tea['x'], tea['z'])) for s in chairs.values()]
    face = max(abs((s['facing'] - math.atan2(tea['x'] - s['x'], tea['z'] - s['z']) + math.pi) % (2 * math.pi) - math.pi) for s in chairs.values())
    across = abs((chairs['SEAT_F1']['facing'] - chairs['SEAT_F4']['facing']) % (2 * math.pi) - math.pi)
    ok = 0.8 <= min(dist) and max(dist) <= 1.3 and face < 0.1 and across < 0.1
    out.append(('fireside armchairs in a conversation circle round the tea table (two face to face)',
                f'{min(dist):.2f}-{max(dist):.2f} m from the table, facing error {math.degrees(face):.1f} degrees, F1/F4 opposite within {math.degrees(across):.1f} degrees', ok))
    seated = reachable(rounded=SEATED, circles=SEATED_CIRCLES)
    missed = [s['id'] for s in SEATS if not any(math.dist((s['x'], s['z']), c) <= 1.0 for c in seated)]
    out.append(('with 22 seated adults, every seat can still be reached (0.9 m wide walker)', f'{len(SEATS) - len(missed)} of {len(SEATS)}; missed {missed}', not missed))
    wide = reachable(r=0.55, rounded=SEATED, circles=SEATED_CIRCLES)
    short = [name for name, (x, z, d) in DESTINATIONS.items() if not any(math.dist((x, z), c) <= d for c in wide)]
    out.append(('1.1 m aisles (two people passing) from the door to every area, all seats taken', f'{len(DESTINATIONS) - len(short)} of {len(DESTINATIONS)}; not reached {short}', not short))
    outer = (CX - W / 2, CZ - D / 2, W, D)
    # the lane that ends at the doorstep is meant to reach the building, so it is left out
    gaps = [(lane_gap(a, b, w, outer), name) for a, b, w, name in lanes_with_new_nodes() if name != 'games-sq']
    gap, name = min(gaps)
    out.append(('other lanes clear of the walls (with the bend and the new doorstep)', f'tightest {gap:.2f} m ({name})', gap >= 0.1))
    sq = review.CF_SQUARE
    edge = min(lane_gap(p, q, 0, outer) for p, q in zip(sq, sq[1:] + sq[:1]))
    out.append((f'porch ({PORCH} m) stays off the square', f'{edge:.2f} m from the walls to the square edge', edge >= PORCH))
    return out


def draw():
    parts = []
    add = parts.append

    def box(x, y, w, h, fill, stroke='#3b2a1e', extra=''):
        add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{fill}" stroke="{stroke}" {extra}/>')

    def text(x, y, s, size=13, anchor='middle', extra=''):
        add(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}" {extra}>{s.replace("&", "&amp;")}</text>')

    def circle(x, y, r, fill, stroke='#3b2a1e', extra=''):
        add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{fill}" stroke="{stroke}" {extra}/>')

    add('<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1130" viewBox="0 0 1400 1130" font-family="Segoe UI, sans-serif" fill="#2b1d12">')
    box(0, 0, 1400, 1130, '#f5f0e6', 'none')
    text(30, 40, 'The Mountain Table · Khel Khilona: floor plan', 25, 'start', 'font-weight="700"')
    text(30, 68, f'{W:g} × {D:g} m outside, {IW} × {ID} m inside. North up; the entrance faces west, toward the square. Drawn from src/world/config/mountainTable.json.', 14, 'start')
    s, ox, oy = 112, 170, 130

    def P(x, z):
        return ox + x * s, oy + z * s

    pz0, pz1 = DATA['porch']['zSpan']
    box(*P(-WALL - PORCH, MID + pz0), PORCH * s, (pz1 - pz0) * s, '#c9ab84')
    text(*P(-WALL - PORCH / 2, MID + pz0 - 0.1), 'porch', 13)
    for sgn in (-1, 1):
        z = MID + sgn * 1.9
        box(*P(-WALL - 0.55, z - 0.55), 0.4 * s, 1.1 * s, '#9a6b43')
        text(*P(-WALL - 0.65, z + 0.04), 'bench', 12, 'end')
    box(*P(-WALL, -WALL), W * s, D * s, '#6d5444')
    box(*P(0, 0), IW * s, ID * s, '#e7d3b1')
    box(*P(-WALL, DOOR[0]), WALL * s, (DOOR[1] - DOOR[0]) * s, '#e7d3b1', 'none')
    for w in DATA['windows']:
        a, b = w['span']
        if w['wall'] == 'west':
            box(*P(-0.28, a), 0.16 * s, (b - a) * s, '#ffc866')
        else:
            box(*P(a, -0.28 if w['wall'] == 'north' else ID + 0.12), (b - a) * s, 0.16 * s, '#ffc866')
    box(*P(WATCH['x'], WATCH['z']), WATCH['w'] * s, WATCH['d'] * s, 'none', '#2f6f6a', 'stroke-dasharray="7 5" stroke-width="2.5"')
    text(*P(WATCH['x'] + WATCH['w'] / 2, WATCH['z'] + 0.3), 'open floor: stand and watch', 13, extra='fill="#2f6f6a"')
    text(*P(0.1, MID + 0.04), 'entrance 1.6 m', 13, 'start')
    for f in DATA['fixed']:
        x, z, w, d = rect(f)
        box(*P(x, z), w * s, d * s, '#4a433f' if f['kind'] == 'fireplace' else '#7c2f3a' if f['kind'] == 'banquette' else '#9a6b43')
    for r in DATA['reserved']:
        x, z, w, d = rect(r)
        box(*P(x, z), w * s, d * s, 'none', '#8a6a45', 'stroke-dasharray="6 4"')
    for t in DATA['tables']:
        if t['shape'] == 'round':
            circle(*P(t['x'], t['z']), t['w'] / 2 * s, '#9a6b43')
        else:
            x, z, w, d = rect(t)
            box(*P(x, z), w * s, d * s, '#9a6b43', extra='rx="6"')
        text(P(t['x'], t['z'])[0], P(t['x'], t['z'])[1] + 7, t['id'], 20, extra='fill="#fff" font-weight="700"')
    colours = {'A': '#c98f6a', 'B': '#d4a24c', 'C': '#c9a06a', 'D': '#b9606a', 'E': '#c9a06a', 'F': '#6f8a6a'}
    for sd in SEATS:
        x, y = P(sd['x'], sd['z'])
        if sd['kind'] == 'armchair':
            circle(x, y, ARMCHAIR_R * s, colours['F'])
            add(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{x + math.sin(sd["facing"]) * 0.3 * s:.1f}" y2="{y + math.cos(sd["facing"]) * 0.3 * s:.1f}" stroke="#fff" stroke-width="3"/>')
        else:
            box(x - SEAT / 2 * s, y - SEAT / 2 * s, SEAT * s, SEAT * s, colours[sd['area']], extra='rx="8"')
        text(x, y + 4, sd['id'].replace('SEAT_', ''), 12)
    text(*P(HEARTH[0] - 1.0, HEARTH[1]), 'F fireside', 15, extra='font-weight="700"')
    for i, (ax, az) in enumerate(DATA['anchors'].values(), 1):
        px, py = P(ax, az)
        circle(px, py, 10, '#1f5c4a', '#fff')
        text(px, py + 4, str(i), 11, extra='fill="#fff"')
    tx = 1185
    text(tx, 140, 'Seating (22)', 16, 'start', 'font-weight="700"')
    for i, r in enumerate(['A  communal table, 6', "B  traveller's table, 4", 'C  chess window, 2', 'D  card & Ludo booth, 4', 'E  little game table, 2', 'F  fireside armchairs, 4']):
        text(tx, 168 + i * 24, r, 13, 'start')
    text(tx, 350, 'Anchors (kept for later)', 16, 'start', 'font-weight="700"')
    for i, name in enumerate(DATA['anchors'], 1):
        text(tx, 354 + i * 24, f'{i}  {name}', 13, 'start')
    for i, r in enumerate(['Yellow bars: windows', 'Dashed brown: chai maker space', 'Dashed green: open floor']):
        text(tx, 600 + i * 22, r, 13, 'start')

    # site inset
    k, sx, sz = 13, 80, 945

    def S(x, z):
        return sx + (x + 1) * k, sz + (z - 3) * k

    text(30, 928, 'Site (north up): new doorstep point and a bend in the scenic lane', 15, 'start', 'font-weight="700"')
    add(f'<clipPath id="c"><rect x="{sx}" y="{sz}" width="{26 * k}" height="{13 * k}"/></clipPath><g clip-path="url(#c)">')
    box(sx, sz, 26 * k, 13 * k, '#cfdcc3', 'none')
    add(f'<polygon points="{" ".join(f"{a:.1f},{b:.1f}" for a, b in (S(*p) for p in review.CF_SQUARE))}" fill="#e2cfaa" stroke="#a98d62"/>')
    for a, b, w, _ in lanes_with_new_nodes():
        (x0, y0), (x1, y1) = S(*a), S(*b)
        add(f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" stroke="#d9bd92" stroke-width="{w * k:.1f}" stroke-linecap="round"/>')
    box(*S(CX - W / 2, CZ - D / 2), W * k, D * k, '#7b5237')
    box(*S(CX - 3, CZ - 2.5), 6 * k, 5 * k, 'none', '#ffd98a', 'stroke-dasharray="5 4"')
    for p in (BEND, DOORSTEP):
        circle(*S(*p), 4, '#c8322b', 'none')
    add('</g>')
    text(*S(CX, CZ + 0.3), 'café', 13, extra='fill="#fff"')
    text(450, 980, 'Brown: 9 × 7 m. Dashed: the 6 × 5 m mapped before.', 13, 'start')
    text(450, 1003, f'Red dots: doorstep ({DOORSTEP[0]}, {DOORSTEP[1]}) and bend ({BEND[0]}, {BEND[1]}).', 13, 'start')
    add('</svg>')
    return '\n'.join(parts)


if __name__ == '__main__':
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(draw(), encoding='utf-8')
    results = checks()
    for name, detail, ok in results:
        print(f'{"PASS" if ok else "FAIL"}  {name}: {detail}')
    print(f'wrote {OUT}')
    sys.exit(0 if all(ok for _, _, ok in results) else 1)
