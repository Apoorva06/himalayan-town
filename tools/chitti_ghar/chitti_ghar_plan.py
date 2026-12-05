"""Chitti Ghar floor plan: data, checks and SVG drawing.

    python tools/chitti_ghar/chitti_ghar_plan.py

Writes docs/chitti_ghar/floor-plan.svg and prints the checks. Standard library only.
The plan is drawn in the building's own frame: the entrance wall is on the left ("west" in the code), and
interior coordinates (X, Z) start at the inner corner left of the entrance: X runs into the building, Z along it.
Position and orientation in the town come from the approved final master layout (docs/layout/final_layout.json,
approved 3 Dec 2026: C-final made organic, same spots): on the artisan street near the arrival, the door facing the
street and turned towards the welcome garden. The writing-corner windows face south, over the garden and the town.
"""
import math
import sys
from collections import deque
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs' / 'chitti_ghar' / 'floor-plan.svg'
DATA = ROOT / 'src' / 'world' / 'config' / 'chitthiGhar.json'
sys.dont_write_bytecode = True

PLAYER_R = 0.45  # src/physics/collision.ts
WALL = 0.4
W, D = 8.8, 6.4                                # depth (into the building) x entrance-wall width

sys.path.insert(0, str(ROOT / 'tools' / 'layout'))
FINAL = json.loads((ROOT / 'docs' / 'layout' / 'final_layout.json').read_text(encoding='utf-8'))
SITE = next(b for b in FINAL['buildings'] if b['id'] == 'chitthi_ghar')
CX, CZ = SITE['x'], SITE['z']
_r = math.radians(SITE['rotation_y_deg'])           # three.js rotation.y; 0 = front faces +z (the layout's convention)
FRONT = (math.sin(_r), math.cos(_r))                 # world direction the entrance faces
FRONT_DEG = math.degrees(math.atan2(FRONT[1], FRONT[0]))
PAD = SITE['elevation']
IW, ID = W - 2 * WALL, D - 2 * WALL           # 7.2 x 5.6 inside
DOOR = (2.1, 3.7)                              # Z range of the open door on the west wall (1.6 m wide)
PORCH = 1.2                                    # stone steps and porch west of the wall
SEAT_REACH = 1.0                               # avatar must be able to stand within this of a seat centre

# Fixed things that block walking: name, X, Z, width, depth (all inside coordinates).
FIXED = [
    ('fireplace', 2.0, 0.0, 1.6, 0.55),
    ('firewood', 3.7, 0.0, 0.6, 0.45),
    ('letter wall (pigeonholes)', 7.5, 1.3, 0.5, 3.0),
    ('writer desk', 5.6, 1.9, 0.9, 1.8),
    ('postcard rack', 0.9, 5.15, 1.1, 0.45),
    ('visitor desk 1', 2.35, 4.95, 1.1, 0.55),
    ('visitor desk 2', 4.7, 4.95, 1.1, 0.55),
    ('fireside bench', 2.0, 1.05, 1.4, 0.5),
    ('fireside side table', 1.46, 0.36, 0.44, 0.44),
    ('clock + service board wall', 0.0, 4.3, 0.15, 1.2),
]
# Seats and chairs: name, X, Z, size. Writer's seat is not a visitor seat.
SEATS = [
    ('visitor chair A (opposite writer)', 4.7, 2.55, 0.44),
    ('visitor chair B (opposite writer)', 4.7, 3.35, 0.44),
    ('fireside armchair 1', 1.0, 1.2, 0.72),
    ('fireside armchair 2', 5.7, 0.85, 0.72),
    ('fireside bench seat 1', 2.4, 1.3, 0.44),
    ('fireside bench seat 2', 3.0, 1.3, 0.44),
    ('writing corner chair 1', 2.9, 4.3, 0.44),
    ('writing corner chair 2', 5.25, 4.3, 0.44),
]
WRITER = ('writer seat (facing the door)', 6.75, 2.8, 0.44)
CAT = ('cat cushion', 2.8, 0.85, 0.5)  # decorative, walkable
CHAIR_BLOCKS = True  # chairs and armchairs block walking like furniture

# windows per wall, as spans along that wall (plan coordinates). 'west' = entrance wall (faces the square), 'south' = plan bottom
# (faces north in town: the mountains, over the writing corner), 'north' = plan top (faces south in town), 'east' = behind the writer.
WINDOWS = {'west': [(0.35, 1.75), (3.95, 5.25)], 'south': [(2.3, 3.5), (4.65, 5.85)], 'north': [(5.4, 6.4)], 'east': [(0.45, 1.15)]}


def boxes():
    out = [(n, x, z, w, d) for n, x, z, w, d in FIXED]
    out += [(n, x - s / 2, z - s / 2, s, s) for n, x, z, s in SEATS]
    out.append((WRITER[0], WRITER[1] - WRITER[3] / 2, WRITER[2] - WRITER[3] / 2, WRITER[3], WRITER[3]))
    return out


def dist_to_box(px, pz, b):
    _, x, z, w, d = b
    dx = max(x - px, 0, px - (x + w))
    dz = max(z - pz, 0, pz - (z + d))
    return math.hypot(dx, dz)


def free(px, pz, bxs, margin=PLAYER_R):
    if px < margin and DOOR[0] + margin <= pz <= DOOR[1] - margin:
        return True  # the open door and the porch beyond it
    if px < margin or pz < margin or px > IW - margin or pz > ID - margin:
        return False
    return all(dist_to_box(px, pz, b) >= margin for b in bxs)


def reach(bxs, step=0.05):
    """Flood fill of avatar centres from outside the door. Returns a set of grid cells."""
    start = (-0.6, (DOOR[0] + DOOR[1]) / 2)
    ix = lambda v: round(v / step)
    seen, q = {(ix(start[0]), ix(start[1]))}, deque([(ix(start[0]), ix(start[1]))])
    while q:
        cx, cz = q.popleft()
        for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (cx + dx, cz + dz)
            if n in seen:
                continue
            px, pz = n[0] * step, n[1] * step
            if px < -0.6 or px > IW or pz < 0 or pz > ID:
                continue
            if free(px, pz, bxs):
                seen.add(n)
                q.append(n)
    return seen, step


def check():
    bxs = boxes()
    cells, step = reach(bxs)
    res = []
    for n, x, z, _ in SEATS:
        ok = any(math.hypot(cx * step - x, cz * step - z) <= SEAT_REACH for cx, cz in cells)
        res.append((f'seat reachable: {n}', ok))
    # overlaps between furniture (excluding the writer seat touching her desk)
    overlaps = []
    for i, a in enumerate(bxs):
        for b in bxs[i + 1:]:
            ax, az, aw, ad = a[1:]
            bx, bz, bw, bd = b[1:]
            if {a[0], b[0]} & {'fireside bench'} and ('bench seat' in a[0] + b[0]):
                continue  # people sit on the bench
            if ax < bx + bw and bx < ax + aw and az < bz + bd and bz < az + ad:
                overlaps.append((a[0], b[0]))
    res.append(('no furniture overlaps' + (f' ({overlaps})' if overlaps else ''), not overlaps))
    # writer visible from the entrance: clear line from the door centre to the writer seat
    door_c = (-0.2, (DOOR[0] + DOOR[1]) / 2)
    seg_ok = True
    for t in [i / 40 for i in range(41)]:
        px = door_c[0] + (WRITER[1] - door_c[0]) * t
        pz = door_c[1] + (WRITER[2] - door_c[1]) * t
        for n, x, z, w, d in bxs:
            if n.startswith(('writer', 'visitor chair')):
                continue  # seated people and her desk do not block the view of her head and shoulders
            if x <= px <= x + w and z <= pz <= z + d:
                seg_ok = False
    res.append(('writer visible from the door (clear sight line)', seg_ok))
    # aisle width: widest free gap check between the door and the writer's desk
    res.append(('door is 1.6 m wide (open, step-free sill)', DOOR[1] - DOOR[0] >= 1.5))
    capacity = len(SEATS)
    res.append((f'capacity: {capacity} visitor seats + the writer (target 6-8)', 6 <= capacity <= 8))
    # the final layout's site: same footprint (its checks used 6.4 x 8.8 m), door towards the street and the garden
    garden = next(x for x in FINAL['areas'] if x['name'] == 'Welcome garden')['centre']
    to_g = (garden[0] - CX, garden[1] - CZ); n = math.hypot(*to_g)
    toward = (FRONT[0] * to_g[0] + FRONT[1] * to_g[1]) / n
    res.append((f'site (final layout): centre ({CX:.2f}, {CZ:.2f}), rotation {SITE["rotation_y_deg"]} deg, entrance faces {FRONT_DEG:.0f} deg, pad +{PAD:.1f} m; '
                f'front turned towards the welcome garden (cos {toward:.2f})', FRONT[0] < -0.8 and toward > 0.6))
    # in the town frame the plan's +Z side (the writing corner) faces south, over the garden and the town
    th = math.atan2(FRONT[1], -FRONT[0])  # building rotation (front = local -X)
    zdir = (math.sin(th), math.cos(th))
    res.append((f'writing-corner windows (plan +Z side) look over the garden and the town: world direction ({zdir[0]:.2f}, {zdir[1]:.2f}), south = (0, 1)', zdir[1] > 0.8))
    return res


def svg():
    s = 60  # px per metre
    pad = 40
    wpx, hpx = int((W + PORCH + 2) * s + 2 * pad), int((D + 2) * s + 2 * pad)
    ox, oz = pad + (PORCH + 1) * s, pad + 1 * s  # outer north-west corner of the cottage

    def R(x, z, w, d, fill, stroke='#3a2a1c', op=1.0, extra=''):
        return (f'<rect x="{ox + x * s:.1f}" y="{oz + z * s:.1f}" width="{w * s:.1f}" height="{d * s:.1f}" fill="{fill}" '
                f'stroke="{stroke}" stroke-width="1" opacity="{op}" {extra}/>')

    def T(x, z, text, size=11, anchor='middle', fill='#2b2140'):
        return f'<text x="{ox + x * s:.1f}" y="{oz + z * s:.1f}" font-size="{size}" text-anchor="{anchor}" fill="{fill}" font-family="sans-serif">{text}</text>'

    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{wpx}" height="{hpx}" viewBox="0 0 {wpx} {hpx}">',
         f'<rect width="100%" height="100%" fill="#f6f1e7"/>']
    # outer walls and floor
    o.append(R(0, 0, W, D, '#6b5440', '#3a2a1c'))
    o.append(R(WALL, WALL, IW, ID, '#efe0c3', '#3a2a1c'))
    # door opening on west wall
    o.append(R(-0.02, WALL + DOOR[0], WALL + 0.04, DOOR[1] - DOOR[0], '#efe0c3', 'none'))
    # windows
    for side, spans in WINDOWS.items():
        for a, b in spans:
            if side == 'west':
                o.append(R(0.05, WALL + a, WALL - 0.1, b - a, '#9ec4d9', '#3a2a1c'))
            elif side == 'east':
                o.append(R(W - WALL + 0.05, WALL + a, WALL - 0.1, b - a, '#9ec4d9', '#3a2a1c'))
            elif side == 'north':
                o.append(R(WALL + a, 0.05, b - a, WALL - 0.1, '#9ec4d9', '#3a2a1c'))
            else:
                o.append(R(WALL + a, D - WALL + 0.05, b - a, WALL - 0.1, '#9ec4d9', '#3a2a1c'))
    # porch
    o.append(R(-PORCH, WALL + DOOR[0] - 0.3, PORCH, DOOR[1] - DOOR[0] + 0.6, '#cdbfa6', '#8a7a62'))
    o.append(R(-0.75, WALL + 0.55, 0.35, 0.9, '#b52a2a', '#3a2a1c'))  # post box, north of door
    o.append(T(-0.57, WALL + 0.45, 'post', 9))
    o.append(R(-0.8, WALL + DOOR[1] + 0.5, 0.45, 1.4, '#9a6b3c', '#3a2a1c'))  # bench south of the door
    o.append(T(-0.58, WALL + DOOR[1] + 1.5, 'bench', 9))
    o.append(R(-1.0, WALL + 0.1, 0.12, 0.8, '#e2c58a', '#3a2a1c'))  # hanging sign / board (north of the door)
    # interior items
    colours = {'fireplace': '#8a8f98', 'firewood': '#8a5a2b', 'letter wall (pigeonholes)': '#7a4b27', 'writer desk': '#8a5a2b',
               'postcard rack': '#a9743a', 'visitor desk 1': '#a9743a', 'visitor desk 2': '#a9743a', 'fireside bench': '#a9743a',
               'clock + service board wall': '#5c3a22'}
    for n, x, z, w, d in FIXED:
        o.append(R(WALL + x, WALL + z, w, d, colours.get(n, '#a9743a')))
    for n, x, z, sz in SEATS:
        o.append(R(WALL + x - sz / 2, WALL + z - sz / 2, sz, sz, '#c27b7b'))
    o.append(R(WALL + WRITER[1] - 0.22, WALL + WRITER[2] - 0.22, 0.44, 0.44, '#6a2a3a'))
    o.append(R(WALL + CAT[1] - 0.25, WALL + CAT[2] - 0.2, 0.5, 0.4, '#e9b86b', '#3a2a1c', 0.9))
    for lab, x, z, sz in [('Fireplace', 2.8, 0.38, 9), ('Writer', 6.75, 2.55, 10), ('Letter wall', 7.75, 2.8, 8),
                          ('Writer desk', 6.05, 2.85, 9), ('Postcard rack', 1.45, 5.75, 9), ('cat', 2.8, 0.85, 9),
                          ('Armchair', 1.0, 1.75, 9), ('Armchair', 5.7, 1.42, 9), ('Writing corner', 4.0, 5.5, 10),
                          ('visitors', 4.7, 3.0, 9), ('bench', 2.8, 1.75, 9), ('firewood', 4.0, 0.7, 8)]:
        o.append(T(WALL + x, WALL + z, lab, sz))
    o.append(T(W / 2, -0.35, 'courtyard side (south in town)', 10))
    o.append(T(W / 2, D + 0.9, f'Chitti Ghar · {W:.1f} x {D:.1f} m outside, {IW:.1f} x {ID:.1f} m inside · entrance (left) faces the square', 11))
    o.append(T(W / 2, D + 1.25, 'drawn in the building frame; in town the bottom wall (writing corner) faces north, to the mountains', 10, fill='#5a5a5a'))
    o.append('</svg>')
    return '\n'.join(o)


def data():
    """Everything the 3D building and its collision need, in plan coordinates (metres)."""
    r = lambda v: round(v, 3)
    return {
        'name': 'The Letter House — Chitthi Ghar', 'note': 'Generated by tools/chitti_ghar/chitti_ghar_plan.py. Do not edit by hand.',
        'site': {'centre': [r(CX), r(CZ)], 'front': [r(FRONT[0]), r(FRONT[1])], 'pad': r(PAD), 'source': 'docs/layout/final_layout.json'},
        'outer': {'depth': W, 'width': D}, 'wall': WALL, 'interior': {'depth': IW, 'width': ID},
        'door': [DOOR[0], DOOR[1]], 'porch': PORCH, 'windows': WINDOWS,
        'fixed': [{'id': n, 'x': x, 'z': z, 'w': w, 'd': d} for n, x, z, w, d in FIXED],
        'seats': [{'id': n, 'x': x, 'z': z, 'size': sz} for n, x, z, sz in SEATS],
        'writer': {'x': WRITER[1], 'z': WRITER[2]}, 'cat': {'x': CAT[1], 'z': CAT[2]},
    }


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(svg(), encoding='utf-8')
    DATA.write_text(json.dumps(data(), indent=2, ensure_ascii=False) + chr(10), encoding='utf-8')
    print(f'wrote {DATA}')
    print(f'wrote {OUT}')
    print(f'centre ({CX}, {CZ}), outside {W} x {D}, inside {IW:.1f} x {ID:.1f}')
    allok = True
    for name, ok in check():
        print(('PASS ' if ok else 'FAIL ') + name)
        allok &= ok
    sys.exit(0 if allok else 1)


if __name__ == '__main__':
    main()
