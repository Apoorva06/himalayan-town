"""International Café circulation check: how wide is the way to every place a visitor goes, with chairs empty and occupied.

    python tools/cafe/circulation.py [config.json] [--svg plan.svg] [--title "..."] [--json out.json]

Reads the app's café config (default src/world/config/internationalCafe.json) and builds the same collision shapes as the town
(src/world/config/internationalCafe.ts): walls with the three door gaps (rounded jambs), furniture as rounded boxes, chairs as
0.44 m boxes, armchairs and the bukhari as circles, the open door leaves, and the potted firs and bench outside the front door.

For every point of the floor it works out the clearance (distance to the nearest obstacle). A corridor is as wide as twice the
smallest clearance along it, so the widest route from the front door to each place is a "bottleneck" shortest path: one pass
of a max-min Dijkstra from outside the front door gives it for every point at once.

"Occupied" chairs: a seated person pushes the chair back about 0.2 m from the table and adds their back and elbows, so each
chair becomes a 0.5 m box moved 0.2 m away from the table it faces.

Targets (approved 4 Dec 2026): main routes and the gathering areas 1.2-1.5 m; secondary routes at least 0.9 m.
numpy only (already installed).
"""
import argparse
import heapq
import json
import math
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
STEP = 0.025
SEAT, ARMCHAIR_R, OCC_SEAT, OCC_BACK = 0.44, 0.38, 0.5, 0.2


def shapes(cfg, occupied=False, skip=None):
    """Collision shapes in interior coordinates (u east, v south from the inner north-west corner)."""
    T, IW, ID = cfg['wall'], cfg['interior']['w'], cfg['interior']['d']
    ox, oz = cfg['centre']['x'] - cfg['outer']['w'] / 2 + T, cfg['centre']['z'] - cfg['outer']['d'] / 2 + T
    d = cfg['doors']
    ma, mb = d['main']['span']; ra, rb = d['rear']['span']; ba, bb = d['balcony']['span']
    boxes = [  # (u0, u1, v0, v1)
        (-T, ma, ID, ID + T), (mb, IW + T, ID, ID + T), (-T, ra, -T, 0), (rb, IW + T, -T, 0), (-T, 0, -T, ID + T),
        (IW, IW + T, -T, ba), (IW, IW + T, bb, ID + T)]
    circles = []  # (u, v, r)
    for f in cfg['fixed']:
        if f['name'] == 'bukhari':
            circles.append((f['x'] + f['w'] / 2, f['z'] + f['d'] / 2, f['w'] / 2))
        else:
            boxes.append((f['x'], f['x'] + f['w'], f['z'], f['z'] + f['d']))
    for s in cfg['seats']:
        if s['id'] == skip: continue
        if s['kind'] == 'armchair':
            circles.append((s['x'], s['z'], ARMCHAIR_R)); continue
        if occupied and s['kind'] != 'stool':
            fu, fv = math.sin(s['facing']), math.cos(s['facing'])
            cu, cv, h = s['x'] - fu * OCC_BACK, s['z'] - fv * OCC_BACK, OCC_SEAT / 2
        elif occupied:
            cu, cv, h = s['x'], s['z'] - 0.15, OCC_SEAT / 2   # the piano stool: the player sits facing the piano (north)
        else:
            cu, cv, h = s['x'], s['z'], SEAT / 2
        boxes.append((cu - h, cu + h, cv - h, cv + h))
    a = math.radians(170)
    leaf, rear = (mb - ma) / 2, rb - ra
    for hinge, sign in ((ma, 1), (mb, -1)):
        for t in (0.15, 0.4, 0.65, 0.9):
            circles.append((hinge + sign * math.cos(a) * leaf * t, ID - 0.03 - math.sin(a) * leaf * t, 0.05))
    for t in (0.1, 0.3, 0.5, 0.7, 0.9):
        circles.append((ra + math.cos(a) * rear * t, 0.03 + math.sin(a) * rear * t, 0.05))
    for c in cfg['outdoor']['circles']:
        circles.append((c['x'] - ox, c['z'] - oz, c['r']))
    for b in cfg['outdoor']['boxes']:
        boxes.append((b['x0'] - ox, b['x1'] - ox, b['z0'] - oz, b['z1'] - oz))
    return boxes, circles, (IW, ID, T, ox, oz)


def clearance(cfg, occupied=False, skip=None):
    boxes, circles, (IW, ID, T, ox, oz) = shapes(cfg, occupied, skip)
    us = np.arange(-T, IW + T, STEP) + STEP / 2
    vs = np.arange(-T, ID + 2.2, STEP) + STEP / 2
    U, V = np.meshgrid(us, vs, indexing='ij')
    c = np.full(U.shape, 9.0)
    for u0, u1, v0, v1 in boxes:
        du = np.maximum(np.maximum(u0 - U, 0), U - u1); dv = np.maximum(np.maximum(v0 - V, 0), V - v1)
        c = np.minimum(c, np.hypot(du, dv))
    for u, v, r in circles:
        c = np.minimum(c, np.maximum(np.hypot(U - u, V - v) - r, 0))
    # the edge of the measured area (outside, south) is open ground, not a wall: cap it so it never looks like a bottleneck
    return us, vs, c


def bottleneck(us, vs, c, start=None, seeds=None, window=None):
    """Max-min Dijkstra: best[i, j] = the largest clearance that is never undercut on some route from start to (i, j).
    With seeds ({(i, j): value}) and a window (i0, i1, j0, j1) it continues a previous result inside a small area only."""
    nu, nv = c.shape
    i0, i1, j0, j1 = window or (0, nu, 0, nv)
    cl = c.tolist()
    best = {}
    heap = []
    if start is not None:
        i, j = int((start[0] - us[0]) / STEP + 0.5), int((start[1] - vs[0]) / STEP + 0.5)
        seeds = {(i, j): cl[i][j]}
    for (i, j), b in seeds.items():
        best[(i, j)] = b; heap.append((-b, i, j))
    heapq.heapify(heap)
    done = set()
    while heap:
        b, i, j = heapq.heappop(heap); b = -b
        if (i, j) in done: continue
        done.add((i, j))
        for k, l in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if i0 <= k < i1 and j0 <= l < j1 and (k, l) not in done:
                nb = min(b, cl[k][l])
                if nb > best.get((k, l), 0.0):
                    best[(k, l)] = nb; heapq.heappush(heap, (-nb, k, l))
    out = np.zeros_like(c)
    for (i, j), b in best.items(): out[i, j] = b
    return out


def near(us, vs, best, c, p, radius):
    """The best corridor to any standing spot within `radius` of p (a body of 0.3 m must fit there)."""
    U, V = np.meshgrid(us, vs, indexing='ij')
    m = (np.hypot(U - p[0], V - p[1]) <= radius) & (c >= 0.3)
    return float(best[m].max()) if m.any() else 0.0


# where visitors go; "main" routes target 1.2 m, the rest 0.9 m. Positions follow the furniture they belong to.
def places(cfg):
    IW, ID = cfg['interior']['w'], cfg['interior']['d']
    f = {x['name']: x for x in cfg['fixed']}
    d = cfg['doors']
    counter, piano = f['chai counter'], f['piano']
    arm = [s for s in cfg['seats'] if s['kind'] == 'armchair']
    out = [
        ('main', 'chai counter (front)', (counter['x'] + counter['w'] / 2, counter['z'] + counter['d'] + 0.4), 0.3),
        ('main', 'fireside, between the armchairs', ((arm[0]['x'] + arm[1]['x']) / 2, arm[0]['z'] + 0.6), 0.35),
        ('main', 'balcony door (inside)', (IW - 0.5, sum(d['balcony']['span']) / 2), 0.2),
        ('main', 'rear door (inside)', (sum(d['rear']['span']) / 2, 0.55), 0.2),
        ('main', 'piano corner (listening, 1.2 m in front)', (piano['x'] + piano['w'] / 2, piano['z'] - 1.2), 0.4),
        ('main', 'room centre (gathering)', (IW / 2 - 0.3, ID / 2 + 0.6), 0.5),
        ('second', 'bookshelves', (0.85, 3.75), 0.35),
        ('second', 'world map', (0.75, 6.0), 0.35),
    ]
    for s in cfg['seats']:
        if s['kind'] != 'armchair':
            out.append(('seat', s['id'].replace('SEAT_IC_', '').lower(), (s['x'], s['z']), 0.6))
    return out


def seat_access(cfg, occ, us, vs, best, s):
    """Width of the way to a standing spot beside this chair (within 0.55 m of it, where a visitor pulls it out and sits),
    with this chair left out (it is the one they are about to sit on) and, when occupied, every other chair taken."""
    _, _, c = clearance(cfg, occ, skip=s['id'])
    p = (s['x'], s['z'])
    W = int(1.6 / STEP)
    ip, jp = int((p[0] - us[0]) / STEP), int((p[1] - vs[0]) / STEP)
    win = (max(ip - W, 0), min(ip + W, len(us)), max(jp - W, 0), min(jp + W, len(vs)))
    seeds = {}
    for i in range(win[0], win[1]):
        for j in (win[2], win[3] - 1): seeds[(i, j)] = float(best[i, j])
    for j in range(win[2], win[3]):
        for i in (win[0], win[1] - 1): seeds[(i, j)] = float(best[i, j])
    local = bottleneck(us, vs, c, seeds=seeds, window=win)
    return round(2 * near(us, vs, local, c, p, 0.55), 2)


def measure(cfg):
    ID = cfg['interior']['d']
    start = (sum(cfg['doors']['main']['span']) / 2, ID + 1.6)
    res = {}
    for occ in (False, True):
        us, vs, c = clearance(cfg, occ)
        best = bottleneck(us, vs, c, start)
        key = 'occupied' if occ else 'empty'
        res[key] = {name: round(2 * near(us, vs, best, c, p, r), 2) for kind, name, p, r in places(cfg) if kind != 'seat'}
        for s in cfg['seats']:
            if s['kind'] != 'armchair':
                res[key][s['id'].replace('SEAT_IC_', '').lower()] = seat_access(cfg, occ, us, vs, best, s)
        res['grid' + ('Occ' if occ else '')] = (us, vs, c)
    res['kinds'] = {name: k for k, name, _, _ in places(cfg)}
    return res


def walkable(cfg, occupied=False):
    us, vs, c = clearance(cfg, occupied)
    IW, ID = cfg['interior']['w'], cfg['interior']['d']
    U, V = np.meshgrid(us, vs, indexing='ij')
    inside = (U > 0) & (U < IW) & (V > 0) & (V < ID)
    return float(((c >= 0.3) & inside).sum() * STEP * STEP), float(inside.sum() * STEP * STEP)


def svg(cfg, res, title, path, occupied=False):
    """Floor plan coloured by corridor width (2 x clearance), with the furniture, the seats and each route's width."""
    us, vs, c = res['gridOcc' if occupied else 'grid']
    IW, ID, T = cfg['interior']['w'], cfg['interior']['d'], cfg['wall']
    m, pad = 64, 30
    X = lambda u: pad + (u + T) * m
    Y = lambda v: pad + 40 + (v + T) * m
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{int(X(IW + T) + 330)}" height="{int(Y(ID + 2.2) + 70)}" font-family="Segoe UI, sans-serif" font-size="13">',
           '<rect width="100%" height="100%" fill="#fbf8f3"/>', f'<text x="{pad}" y="{pad + 8}" font-size="18" font-weight="600">{title}</text>']
    cols = [(0.3, '#c9483a'), (0.45, '#e89b3c'), (0.6, '#f2d16b'), (0.75, '#a8cf86'), (99, '#6fae6a')]
    k = 2   # draw every 2nd cell
    for i in range(0, len(us), k):
        for j in range(0, len(vs), k):
            r = c[i, j]
            if r < 0.3: continue
            col = next(cc for lim, cc in cols if r < lim)
            out.append(f'<rect x="{X(us[i] - STEP / 2):.1f}" y="{Y(vs[j] - STEP / 2):.1f}" width="{k * STEP * m + 0.3:.1f}" height="{k * STEP * m + 0.3:.1f}" fill="{col}"/>')
    boxes, circles, _ = shapes(cfg, occupied)
    for u0, u1, v0, v1 in boxes:
        out.append(f'<rect x="{X(u0):.1f}" y="{Y(v0):.1f}" width="{(u1 - u0) * m:.1f}" height="{(v1 - v0) * m:.1f}" fill="#6b5240" stroke="#3a2a1e" stroke-width="0.8"/>')
    for u, v, r in circles:
        out.append(f'<circle cx="{X(u):.1f}" cy="{Y(v):.1f}" r="{max(r * m, 2):.1f}" fill="#6b5240" stroke="#3a2a1e" stroke-width="0.8"/>')
    for f in cfg['fixed']:
        out.append(f'<text x="{X(f["x"] + f["w"] / 2):.1f}" y="{Y(f["z"] + f["d"] / 2) + 4:.1f}" text-anchor="middle" font-size="10" fill="#fff">{f["name"]}</text>')
    # chair facing ticks
    for s in cfg['seats']:
        fu, fv = math.sin(s['facing']), math.cos(s['facing'])
        out.append(f'<line x1="{X(s["x"]):.1f}" y1="{Y(s["z"]):.1f}" x2="{X(s["x"] + fu * 0.25):.1f}" y2="{Y(s["z"] + fv * 0.25):.1f}" stroke="#fff" stroke-width="2"/>')
    # route widths
    y = pad + 70
    lx = X(IW + T) + 20
    out.append(f'<text x="{lx}" y="{y}" font-weight="600">From the front door (empty / occupied chairs)</text>')
    for name, w in res['empty'].items():
        y += 17
        wo, kind = res['occupied'][name], res['kinds'][name]
        need = 1.2 if kind == 'main' else 0.9
        col = '#2c7a2c' if wo >= need else '#b8721c' if wo >= 0.9 else '#b03a2e'
        out.append(f'<text x="{lx}" y="{y}" fill="{col}">{name}{" *" if kind == "main" else ""}: {w:.2f} / {wo:.2f} m</text>')
    y += 26
    for lim, col, lab in [(0.45, '#e89b3c', 'aisle 0.60-0.90 m'), (0.6, '#f2d16b', '0.90-1.20 m'), (0.75, '#a8cf86', '1.20-1.50 m'), (99, '#6fae6a', '1.50 m and more')]:
        out.append(f'<rect x="{lx}" y="{y - 11}" width="14" height="14" fill="{col}"/><text x="{lx + 20}" y="{y}">{lab}</text>'); y += 18
    out.append(f'<text x="{lx}" y="{y + 8}" font-size="11">Colour = width of the free floor at that spot (2 x distance to</text>')
    out.append(f'<text x="{lx}" y="{y + 22}" font-size="11">the nearest obstacle), for a 1.75 m adult (0.30 m radius).</text>')
    out.append(f'<text x="{lx}" y="{y + 36}" font-size="11">* main route or gathering area (target 1.2-1.5 m); others 0.9 m.</text>')
    out.append(f'<text x="{pad}" y="{Y(ID + 2.2) + 30}" font-size="12">North at the top. Front door at the bottom (outside: potted firs and the bench), rear door top right, balcony door right.</text>')
    out.append('</svg>')
    Path(path).write_text('\n'.join(out), encoding='utf-8')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('config', nargs='?', default=str(ROOT / 'src/world/config/internationalCafe.json'))
    ap.add_argument('--svg'); ap.add_argument('--title', default='International Café: free floor and route widths')
    ap.add_argument('--json'); ap.add_argument('--svg-occupied')
    a = ap.parse_args()
    cfg = json.loads(Path(a.config).read_text(encoding='utf-8'))
    res = measure(cfg)
    wa, room = walkable(cfg); wo, _ = walkable(cfg, True)
    print(f'walkable floor: {wa:.1f} of {room:.1f} m2 ({100 * wa / room:.0f}%) empty, {wo:.1f} m2 ({100 * wo / room:.0f}%) occupied')
    for name, w in res['empty'].items():
        kind = res['kinds'][name]; need = 1.2 if kind == 'main' else 0.9; o = res['occupied'][name]
        flag = '' if o >= need else '   <- under 0.9 m' if o < 0.9 else '   <- under 1.2 m (main)'
        print(f'  {"*" if kind == "main" else " "} {name:36s} {w:5.2f}  occupied {o:5.2f}{flag}')
    if a.svg: svg(cfg, res, a.title, a.svg)
    if a.svg_occupied: svg(cfg, res, a.title + ' (every chair occupied)', a.svg_occupied, True)
    if a.json:
        Path(a.json).write_text(json.dumps({'walkable': [wa, wo, room], 'empty': res['empty'], 'occupied': res['occupied'], 'kinds': res['kinds']}, indent=1), encoding='utf-8')


if __name__ == '__main__':
    main()
