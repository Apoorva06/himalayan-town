"""International Café design proposal: data, checks and SVG drawings.

    python tools/cafe/cafe_design.py

Writes docs/cafe/cafe-design.svg (ground floor, site and front view) and prints the checks.
Units are metres. World axes match the app: x east, z south. Standard library only.
"""
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'docs' / 'cafe' / 'cafe-design.svg'
PLAYER_R = 0.45  # src/physics/collision.ts
WALL = 0.4

# Footprint: same centre as today (25, -22), proposed 11 x 8 instead of 10 x 7.
CX, CZ, W, D = 25.0, -22.0, 11.0, 8.0
IW, ID = W - 2 * WALL, D - 2 * WALL  # interior; u runs east, v runs south from the north-west inner corner
FRONT_DOOR = (4.35, 5.95)  # u range, south wall
REAR_DOOR = (7.9, 9.3)     # u range, north wall

# Furniture: kind, u, v, width, depth. Everything listed blocks walking.
SOLID = [
    ('counter', 0.9, 1.35, 3.3, 0.55), ('stove shelf', 0.0, 0.0, 4.2, 0.5),
    ('communal table', 0.95, 3.75, 3.2, 1.0),
    ('window bench W', 0.0, ID - 0.5, 3.8, 0.5), ('window bench E', 6.6, ID - 0.5, 3.6, 0.5),
    ('small table', 7.1, 5.55, 0.7, 0.7), ('small table', 9.0, 5.55, 0.7, 0.7),
    ('bukhari stove', IW - 0.7, 2.6, 0.7, 0.7), ('cup wall shelf', 0.0, 2.3, 0.25, 1.2),
]
# Seats: u, v of the seat centre. 0.45 m square; the avatar sits by pressing a prompt, so they do not block.
SEATS = (
    [(u, v) for v in (3.4, 5.1) for u in (1.35, 2.15, 2.95, 3.75)] + [(0.6, 4.25), (4.5, 4.25)]  # communal, 10
    + [(u, ID - 0.25) for u in (0.5, 1.4, 2.3, 3.2)]          # west window bench, 4
    + [(7.6, ID - 0.25), (9.2, ID - 0.25), (7.45, 5.15), (9.35, 5.15)]  # two window tables, 4
    + [(9.0, 1.8), (9.0, 4.1)]                                 # beside the bukhari, 2
)
ANCHORS = {  # name: (u, v)
    'AUDIO_chai_counter': (2.4, 1.6), 'AUDIO_music': (0.3, 5.9), 'HOST': (6.35, 5.3), 'SMOKE_stove': (IW - 0.35, 2.95),
}
LIGHTS = [(2.55, 4.25), (8.6, 3.4)]  # the only 2 real point lights; all other lamps are emissive

# Site
TERRACE = (CX - W / 2, CZ + D / 2, W, 5.5)  # x, z (north edge), width, depth
TERRACE_TABLES = [(21.0, -15.7), (29.0, -15.7)]
FLOOR_Y, SPRING_Y, SQUARE_Y = 1.0, -0.5, 0.0
LANE = [(25, 1), (25, TERRACE[1] + TERRACE[3])]
REAR_PATH = [(28.1, -26.0), (28.1, -27.4), (22.0, -28.4), (22.0, -29.8), (28.0, -31.8), (30.0, -34.5)]
SPRING = (31.0, -38.0)
HOUSE_CHAI = (12.0, 18.0, -16.5, -11.5)  # Chai & cards house from the layout proposal: x0, x1, z0, z1
CAFE_BOX = (CX - W / 2, CX + W / 2, CZ - D / 2, CZ + D / 2)
VIEWPOINTS = {'square centre': (0, 0), 'square north-east': (11, -11), 'cafe lane': (25, -6), 'east road': (20, 1)}


def world(u, v):
    return CAFE_BOX[0] + WALL + u, CAFE_BOX[2] + WALL + v


def length(points):
    return sum(math.dist(a, b) for a, b in zip(points, points[1:]))


def reachable(step=0.05):
    """Flood fill from the front door with the avatar's radius. Returns the set of free cells reached."""
    def free(u, v):
        in_door = any(a + PLAYER_R <= u <= b - PLAYER_R for a, b in (FRONT_DOOR, REAR_DOOR))
        if not (PLAYER_R <= u <= IW - PLAYER_R):
            return False
        if not (PLAYER_R <= v <= ID - PLAYER_R) and not (in_door and -0.01 <= v <= ID + 0.01):
            return False
        return all(math.dist((u, v), (min(max(u, x), x + w), min(max(v, y), y + d))) >= PLAYER_R
                   for _, x, y, w, d in SOLID)
    start = (round(sum(FRONT_DOOR) / 2 / step), round(ID / step))
    seen, todo = {start}, [start]
    while todo:
        i, j = todo.pop()
        for n in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if n not in seen and free(n[0] * step, n[1] * step):
                seen.add(n)
                todo.append(n)
    return {(i * step, j * step) for i, j in seen}


def crosses(a, b, box, samples=600):
    x0, x1, z0, z1 = box
    for k in range(samples + 1):
        t = k / samples
        x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
        if x0 <= x <= x1 and z0 <= z <= z1:
            return True
    return False


def checks():
    out = []
    cells = reachable()
    out.append(('front door to rear door, walking', 'connected', any(v < 0.05 for _, v in cells)))
    # A seat counts as reachable if the avatar can stand within 1.0 m of its centre.
    missed = [s for s in SEATS if not any(math.dist(s, c) <= 1.0 for c in cells)]
    out.append(('every seat reachable (stand within 1.0 m)', f'{len(SEATS) - len(missed)} of {len(SEATS)}; missed {missed}', not missed))
    host = any(math.dist(ANCHORS['HOST'], c) <= 0.1 for c in cells)
    out.append(('host spot is on open floor', str(host), host))
    front = (FLOOR_Y - SQUARE_Y) / length(LANE)
    out.append(('lane ramp up to the terrace, within 1:12', f'{front:.1%} over {length(LANE):.1f} m', front <= 1 / 12))
    direct = [(25, -25.5), (28, -31), (30, -34.5)]
    old = (FLOOR_Y - SPRING_Y) / length(direct)
    out.append(('layout A rear path as drawn, within 1:12', f'{old:.1%} over {length(direct):.1f} m', old <= 1 / 12))
    rear = (FLOOR_Y - SPRING_Y) / length(REAR_PATH)
    out.append(('proposed switchback rear path, within 1:12', f'{rear:.1%} over {length(REAR_PATH):.1f} m', rear <= 1 / 12))
    gap = CAFE_BOX[0] - HOUSE_CHAI[1]
    out.append(('gap to the Chai & cards house', f'{gap:.1f} m', gap >= 1.5))
    behind = SPRING[1] < CZ and math.dist((CX, CZ), SPRING) <= 25
    out.append(('spring behind the cafe, within 25 m', f'{math.dist((CX, CZ), SPRING):.1f} m', behind))
    for name, p in VIEWPOINTS.items():
        hidden = crosses(p, SPRING, CAFE_BOX) or crosses(p, SPRING, HOUSE_CHAI)
        out.append((f'spring centre hidden by buildings from {name}', 'hidden' if hidden else 'open line: needs planting', hidden))
    return out


def sound_note():
    """Distance gain of the counter at the spring, Web Audio 'inverse' model, TECHNICAL_SPEC 6.2 values."""
    d = math.dist(world(*ANCHORS['AUDIO_chai_counter']), SPRING)
    gain = 2 / (2 + 1.5 * (max(d, 2) - 2))
    db = 20 * math.log10(gain)
    return f'counter to spring {d:.1f} m: distance {db:.1f} dB, with the -12 dB wall cut {db - 12:.1f} dB'


def draw():
    parts = []
    add = parts.append

    def rect(x, y, w, h, fill, stroke='#3b2a1e', extra=''):
        add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{fill}" stroke="{stroke}" {extra}/>')

    def text(x, y, s, size=12, anchor='middle', extra=''):
        s = s.replace('&', '&amp;')
        add(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}" {extra}>{s}</text>')

    def line(points, stroke, width, extra=''):
        pts = ' '.join(f'{x:.1f},{y:.1f}' for x, y in points)
        add(f'<polyline points="{pts}" fill="none" stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round" {extra}/>')

    def circle(x, y, r, fill, stroke='#3b2a1e'):
        add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{fill}" stroke="{stroke}"/>')

    add('<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1340" viewBox="0 0 1400 1340" font-family="Segoe UI, sans-serif" fill="#2b1d12">')
    rect(0, 0, 1400, 1340, '#f5f0e6', 'none')
    text(30, 38, 'International Café: design proposal', 24, 'start', 'font-weight="700"')

    # 1. ground floor
    s, ox, oy = 78, 70, 140

    def P(u, v):
        return ox + u * s, oy + v * s

    text(ox, 78, 'A. Ground floor (north up, spring side at the top)', 16, 'start', 'font-weight="600"')
    rect(*P(-WALL, -WALL), W * s, D * s, '#6d5444')
    rect(*P(0, 0), IW * s, ID * s, '#e7d3b1')
    for (a, b), v in ((FRONT_DOOR, ID), (REAR_DOOR, -WALL)):
        rect(*P(a, v), (b - a) * s, WALL * s, '#e7d3b1', 'none')
    for a, b in ((0.5, 3.4), (6.9, 9.9)):  # front windows
        rect(*P(a, ID + 0.12), (b - a) * s, 0.16 * s, '#ffc866')
    for a, b in ((1.0, 2.6), (3.6, 5.2)):  # east windows, along v
        rect(*P(IW + 0.12, a), 0.16 * s, (b - a) * s, '#ffc866')
    rect(*P(0.7, 2.95), 3.7 * s, 2.6 * s, '#a8483c', 'none', 'opacity="0.35"')  # rug
    for name, u, v, w, d in SOLID:
        if name == 'small table':
            circle(*P(u + w / 2, v + d / 2), w / 2 * s, '#9a6b43')
        else:
            rect(*P(u, v), w * s, d * s, '#35302d' if name == 'bukhari stove' else '#9a6b43')
    for u, v in SEATS:
        rect(*P(u - 0.22, v - 0.22), 0.44 * s, 0.44 * s, '#c9a06a', '#3b2a1e', 'rx="6"')
    text(*P(2.55, 4.33), 'communal table, 10', 13, extra='fill="#fff"')
    text(*P(3.4, 1.69), 'chai counter', 13, extra='fill="#fff"')
    text(*P(2.1, 0.32), 'stove, kettles, cups', 12, extra='fill="#fff"')
    text(*P(8.4, 3.05), 'bukhari', 12, 'start')
    text(*P(0.38, 2.15), 'cup wall', 12, 'start')
    text(*P(8.6, 0.55), 'to the spring', 13)
    text(*P(sum(FRONT_DOOR) / 2, ID - 0.15), 'entrance 1.6 m', 13)
    for i, (name, (u, v)) in enumerate(ANCHORS.items(), 1):
        x, y = P(u, v)
        circle(x, y, 11, '#1f5c4a', '#fff')
        text(x, y + 4, str(i), 12, extra='fill="#fff"')
    for u, v in LIGHTS:
        circle(*P(u, v - 0.0 if u > 5 else v - 0.38), 6, '#ffb000')
    key = '  '.join(f'{i} {n}' for i, n in enumerate(ANCHORS, 1)) + '    orange dot: real light'
    text(ox, oy + (D - WALL) * s + 28, key, 12, 'start')

    # 2. site
    k, sx, sz = 22, 960, 110

    def S(x, z):
        return sx + (x - 17) * k, sz + (z + 42) * k

    text(sx, 78, 'B. Site', 16, 'start', 'font-weight="600"')
    rect(sx, sz, 19 * k, 31 * k, '#cfdcc3', 'none')
    circle(*S(*SPRING), 3.5 * k, '#7fb3cf', '#3f7896')
    text(*S(31, -37.8), 'hidden spring', 12)
    line([S(*p) for p in [(25, -11), (25, -12.5)]], '#d9bd92', 4 * k)
    line([S(17, -21.5), S(19.5, -17)], '#d9bd92', 2 * k)
    line([S(*p) for p in REAR_PATH], '#8a6a45', 1.4 * k)
    rect(*S(TERRACE[0], TERRACE[1]), TERRACE[2] * k, TERRACE[3] * k, '#d8c8ac')
    for x, z in TERRACE_TABLES:
        circle(*S(x, z), 0.5 * k, '#9a6b43')
        for dx, dz in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            circle(*S(x + dx * 0.9, z + dz * 0.9), 0.22 * k, '#c9a06a')
    rect(*S(CAFE_BOX[0], CAFE_BOX[2]), W * k, D * k, '#7b5237')
    text(*S(CX, CZ + 0.3), 'café 11 × 8 m', 14, extra='fill="#fff"')
    rect(*S(17, HOUSE_CHAI[2]), (HOUSE_CHAI[1] - 17) * k, 5 * k, '#9b8a7c')
    for x, z in [(18.2, -25), (18.4, -27.2), (17.9, -29.5), (19.2, -31.3), (20.6, -33), (18.3, -33.8), (22.4, -34.6), (24.6, -35.6)]:
        circle(*S(x, z), 1.15 * k, '#2f5a3f', 'none')
    text(*S(20.8, -37), 'deodar and', 12)
    text(*S(20.8, -36.2), 'bamboo screen', 12)
    text(*S(26.3, -29), 'switchback, step-free', 12)
    text(*S(25, -13.4), 'forecourt terrace, +1.0 m', 12)
    text(*S(25, -11.6), 'ramp', 12)
    text(sx + 19 * k, sz + 31 * k + 22, 'North up. Trees are indicative.', 12, 'end')

    # 3. front elevation
    m, ex, ground = 62, 130, 1290

    def E(x, y):
        return ex + x * m, ground - y * m

    text(50, 820, 'C. Front view from the terrace (massing and materials, not final carving)', 16, 'start', 'font-weight="600"')
    y = 0.0
    rect(*E(-0.15, 0.2), (W + 0.3) * m, 0.2 * m, '#7c756e')
    y, i = 0.2, 0
    while y < 2.6 - 0.01:  # Kath-Kuni courses with protruding corner beams
        h = min(0.34 if i % 2 == 0 else 0.17, 2.6 - y)
        proud = 0.1 if i % 2 else 0.0
        rect(*E(-proud, y + h), (W + 2 * proud) * m, h * m, '#5a3a24' if i % 2 else '#a29a90')
        y, i = y + h, i + 1
    rect(*E(0, 4.8), W * m, 2.2 * m, '#6b4428')
    door_x = WALL + FRONT_DOOR[0]
    rect(*E(door_x - 0.18, 2.35), 1.96 * m, 2.35 * m, '#3f2415')
    rect(*E(door_x, 2.15), 1.6 * m, 2.15 * m, '#ffcf78')
    for a, w in ((0.9, 2.9), (7.3, 3.0)):
        rect(*E(a, 1.95), w * m, 1.25 * m, '#ffc866')
        for j in range(1, 8):
            line([E(a + w * j / 8, 0.7), E(a + w * j / 8, 1.95)], '#5a3a24', 2)
    rect(*E(-0.7, 2.75), (W + 1.4) * m, 0.2 * m, '#40271a')  # gallery floor
    for j in range(6):  # upper arched windows with pinjrakari lattice
        a = 0.55 + j * 1.75
        add(f'<path d="M{E(a, 3.1)[0]:.1f},{E(a, 3.1)[1]:.1f} V{E(a, 4.1)[1]:.1f} Q{E(a + .55, 4.75)[0]:.1f},{E(a + .55, 4.75)[1]:.1f} {E(a + 1.1, 4.1)[0]:.1f},{E(a + 1.1, 4.1)[1]:.1f} V{E(a, 3.1)[1]:.1f} Z" fill="#ffc866" stroke="#2e1a10" stroke-width="3"/>')
        for t in (0.28, 0.55, 0.82):
            line([E(a + 1.1 * t, 3.1), E(a + 1.1 * t, 4.15)], '#7a4f2c', 1.5)
        for h in (3.4, 3.75, 4.1):
            line([E(a, h), E(a + 1.1, h)], '#7a4f2c', 1.5)
    rect(*E(-0.7, 3.6), (W + 1.4) * m, 0.1 * m, '#40271a')  # railing
    for j in range(42):
        rect(*E(-0.68 + j * 0.3, 3.5), 0.07 * m, 0.75 * m, '#52331f', 'none')
    for post in (-0.62, 3.9, 6.95, W + 0.5):
        rect(*E(post, 4.8), 0.14 * m, 2.05 * m, '#40271a')
    roof = [E(-1.0, 4.75), E(1.7, 6.5), E(W - 1.7, 6.5), E(W + 1.0, 4.75)]
    add(f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in roof)}" fill="#4e5560" stroke="#2c3138"/>')
    line([E(1.65, 6.52), E(W - 1.65, 6.52)], '#fbfbff', 9)
    rect(*E(8.9, 7.0), 0.4 * m, 0.75 * m, '#8d8782')
    rect(*E(3.7, 2.72), 3.6 * m, 0.46 * m, '#efe3cc')
    text(*E(W / 2, 2.38), 'International Café', 20, extra='font-family="Kalam, Segoe Print, cursive"')
    for x in (3.65, 7.35):
        circle(*E(x, 2.05), 9, '#ffb000')
    line([(30, ground), (900, ground)], '#7c756e', 2)

    notes = ['Materials', 'Dry stone and deodar courses, corner beams proud', 'Timber upper gallery on front and sides',
             'Kashmiri carved door, walnut tone', 'Pinjrakari lattice in the upper windows', 'Slate roof, thin snow on the ridge',
             'Hand-lettered sign, two brass lanterns']
    for i, n in enumerate(notes):
        text(960, 1000 + i * 26, n, 15 if i == 0 else 13, 'start', 'font-weight="600"' if i == 0 else '')
    add('</svg>')
    return '\n'.join(parts)


if __name__ == '__main__':
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(draw(), encoding='utf-8')
    for name, detail, ok in checks():
        print(f'{"PASS" if ok else "FAIL"}  {name}: {detail}')
    print(sound_note())
    print(f'seats indoors: {len(SEATS)}; terrace: {len(TERRACE_TABLES) * 4}; interior {IW:.1f} x {ID:.1f} m = {IW * ID:.0f} m2')
    print(f'wrote {OUT}')
