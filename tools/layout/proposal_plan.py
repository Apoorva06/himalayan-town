"""The suggested arrangement's companion data and its master plan (5 Dec 2026, for the user's review; nothing approved).

    python tools/layout/proposal_plan.py

Reads src/world/config/townBuildings.proposal.json (from src/world/town/propose.ts), townBuildings.json (the current town),
townGround.json (roads, square, areas) and townRules.json (corridors). Writes:
- src/world/config/townProposalExtras.json: gathering pockets, terrace levels, retaining walls, steps and ramps (data for
  W01), vegetation slots (data for W11), the stream's course, bench slots and the arrival's view-reveal stations;
- docs/layout/proposal/proposal_metrics.json: walking distances and times on the road network (player walk 4.5 m/s and a
  natural 1.3 m/s), loud-to-quiet distances with the sound mixer's music allowances, congestion points, sightlines;
- docs/layout/proposal/master_layout.svg: the labelled top-down plan (current buildings ghosted under the suggested ones).
Standard library only.
"""
import heapq
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CFG = ROOT / 'src' / 'world' / 'config'
OUT = ROOT / 'docs' / 'layout' / 'proposal'
WALK, NATURAL = 4.5, 1.3  # m/s: the player's walk (src/player/Player.tsx) and a natural strolling pace

EXTENTS = {'farmhouse_garden': (-12.5, 7.2, -4.6, 7.7), 'house_2f_a': (-5.7, 5.7, -4.2, 7.4), 'cottage_a': (-4.2, 4.2, -3.2, 3.4),
           'granary_a': (-1.9, 1.9, -1.9, 2.3), 'tower_a': (-5.2, 4.2, -4.2, 4.2), 'temple': (-10, 11.75, -9, 12.44)}


def load(name):
    return json.loads((CFG / name).read_text(encoding='utf-8'))


def corners(b, m=0.0):
    e = EXTENTS.get(b.get('model') or '') or EXTENTS.get(b['id']) or (-b['footprint']['w'] / 2, b['footprint']['w'] / 2, -b['footprint']['d'] / 2, b['footprint']['d'] / 2)
    r = math.radians(b['rotationY']); c, s = math.cos(r), math.sin(r)
    return [(b['x'] + lx * c + lz * s, b['z'] - lx * s + lz * c) for lx, lz in ((e[0] - m, e[2] - m), (e[1] + m, e[2] - m), (e[1] + m, e[3] + m), (e[0] - m, e[3] + m))]


def in_poly(poly, x, z):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, zi = poly[i]; xj, zj = poly[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
            inside = not inside
        j = i
    return inside


def seg_dist(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dz * dz
    t = 0 if not l2 else max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2))
    return math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t)


def path_dist(paths, x, z):
    return min(seg_dist((x, z), p['points'][i - 1], p['points'][i]) - p['width'] / 2 for p in paths for i in range(1, len(p['points'])))


# ---------- road network ----------

def network(paths, square=None):
    """Graph of path vertices; paths joined where a vertex lies within 3 m of another path's vertex. The square is open
    ground: every vertex on it or within 3 m of its edge joins every other such vertex in a straight line."""
    nodes, edges = [], {}
    def add(p):
        nodes.append(p); edges[len(nodes) - 1] = []; return len(nodes) - 1
    for p in paths:
        prev = None
        for pt in p['points']:
            i = add(tuple(pt))
            if prev is not None:
                d = math.dist(nodes[prev], nodes[i]); edges[prev].append((i, d)); edges[i].append((prev, d))
            prev = i
    for i in range(len(nodes)):
        for j in range(i + 1, len(nodes)):
            d = math.dist(nodes[i], nodes[j])
            if d < 6.0:  # junctions (the lanes meet with a few metres of open ground between their ends)
                edges[i].append((j, d)); edges[j].append((i, d))
    if square:
        near_sq = [i for i, p in enumerate(nodes) if in_poly(square, *p) or min(seg_dist(p, square[k - 1], square[k]) for k in range(len(square))) < 3.0]
        for a in near_sq:
            for b in near_sq:
                if a < b:
                    d = math.dist(nodes[a], nodes[b]); edges[a].append((b, d)); edges[b].append((a, d))
    return nodes, edges


def route(nodes, edges, a, b):
    near = lambda p: min(range(len(nodes)), key=lambda i: math.dist(nodes[i], p))
    s, t = near(a), near(b)
    dist = {s: math.dist(a, nodes[s])}
    q = [(dist[s], s)]
    while q:
        d, i = heapq.heappop(q)
        if i == t:
            return round(d + math.dist(nodes[t], b), 1)
        if d > dist.get(i, 1e9):
            continue
        for j, w in edges[i]:
            if d + w < dist.get(j, 1e9):
                dist[j] = d + w; heapq.heappush(q, (d + w, j))
    return None


# ---------- extras ----------

def extras(suggested, ground, rules):
    blds = suggested['buildings']
    paths = ground['paths']
    square = ground['square']['outline']
    area = {a['name']: a for a in ground['areas']}
    pockets = [
        {'id': 'arrival_welcome', 'label': 'Welcome pocket by the garland spot', 'x': 2.6, 'z': 47.5, 'r': 3.0, 'seats': 4, 'why': 'first pause inside the gate; the tree glimpsed up the street'},
        {'id': 'chai_corner', 'label': 'Chai stall corner', 'x': 6.0, 'z': 43.2, 'r': 2.5, 'seats': 3, 'why': 'a cup in hand by Chitthi Ghar and the first shops'},
        {'id': 'naula_pocket', 'label': 'Naula pocket (House of Fortune queue)', 'x': -3.0, 'z': 25.5, 'r': 3.5, 'seats': 6, 'why': 'the bazaar widens at the water spout; the fortune queue waits here, seen from the street'},
        {'id': 'chestnut_bend', 'label': 'Chestnut seller bend', 'x': 2.5, 'z': 21.0, 'r': 2.5, 'seats': 2, 'why': 'warm smell and a bench where the street bends'},
        {'id': 'tree_ring', 'label': 'Seats round the fir', 'x': -5.0, 'z': -5.0, 'r': 5.5, 'seats': 12, 'why': 'the heart of the square: a low stone ring to sit round the tree'},
        {'id': 'stage_audience', 'label': 'Stage audience', 'x': 5.5, 'z': -2.0, 'r': 5.0, 'seats': 0, 'why': 'standing room facing the stage, 7-10 m from it, clear of the street mouth'},
        {'id': 'gallery_steps', 'label': 'Gallery-house steps', 'x': 2.0, 'z': -11.0, 'r': 2.0, 'seats': 4, 'why': 'sit on the steps under the galleries and watch the square'},
        {'id': 'harsingar_circle', 'label': 'Harsingar storytelling circle', 'x': area["Harsingar garden"]['centre'][0], 'z': area["Harsingar garden"]['centre'][1], 'r': 4.0, 'seats': 10, 'why': 'intimate and quiet, 30 m from the stage'},
        {'id': 'viewpoint', 'label': 'Valley viewpoint bench', 'x': 25.0, 'z': 27.0, 'r': 2.2, 'seats': 2, 'why': 'sit and admire the view down the valley'},
        {'id': 'cafe_overlook', 'label': 'Café balcony overlook', 'x': 32.3, 'z': -18.5, 'r': 2.0, 'seats': 0, 'why': 'the café looks over the stream and the valley (approved balcony)'},
        {'id': 'farm_courtyard', 'label': 'Farm courtyard (aangan)', 'x': 37.0, 'z': 10.0, 'r': 3.0, 'seats': 2, 'why': 'shared courtyard between the farmhouse and its granaries'},
        {'id': 'bonfire_logs', 'label': 'Bonfire log ring', 'x': -22.0, 'z': -53.0, 'r': 5.0, 'seats': 14, 'why': 'the deodar clearing'},
        {'id': 'spring_nook', 'label': 'Spring nook', 'x': 31.0, 'z': -38.0, 'r': 2.5, 'seats': 2, 'why': 'silent; behind the café'},
        {'id': 'stars_terrace', 'label': 'Stargazing terrace', 'x': 29.0, 'z': -56.0, 'r': 4.0, 'seats': 6, 'why': 'silent; open sky'},
    ]
    # terrace levels (W01): elevations follow the approved master layout's height model
    terraces = [
        {'id': 'gate_garden', 'level': 0.3, 'kind': 'terrace', 'centre': [0.6, 46.0], 'size': [15, 8], 'note': 'arrival garden, step-free from the gate'},
        {'id': 'bazaar_lower', 'level': 0.6, 'kind': 'slope', 'from': [0.0, 44.0], 'to': [0.5, 28.0], 'note': 'street climbs gently (4.2%): shop sills step-free, uphill (west) shops cut in by 0.3 m'},
        {'id': 'bazaar_upper', 'level': 1.3, 'kind': 'slope', 'from': [0.5, 28.0], 'to': [-0.3, 10.0], 'note': 'naula pocket level platform at +1.0'},
        {'id': 'square', 'level': 1.8, 'kind': 'terrace', 'centre': [-0.2, 0.0], 'size': [19, 20], 'note': 'level gathering platform; 0.5 m ramp up from the street mouth'},
        {'id': 'north_edge', 'level': 2.3, 'kind': 'terrace', 'centre': [4.0, -19.0], 'size': [20, 10], 'note': 'gallery houses one step above the square; their galleries look down over it'},
        {'id': 'north_second_row', 'level': 3.0, 'kind': 'terrace', 'centre': [8.0, -35.0], 'size': [14, 10], 'note': 'second row up the slope: layered rooflines'},
        {'id': 'harsingar', 'level': 3.0, 'kind': 'terrace', 'centre': [-7.0, -26.0], 'size': [11, 9], 'note': 'garden terrace with a low dry-stone edge'},
        {'id': 'hall_forecourt', 'level': 3.8, 'kind': 'terrace', 'centre': [-31.0, -28.3], 'size': [15, 13.6], 'note': 'cut 1.2 m into the hill'},
        {'id': 'bonfire_clearing', 'level': 5.0, 'kind': 'terrace', 'centre': [-22.0, -53.0], 'size': [16, 14], 'note': 'slightly raised deodar clearing'},
        {'id': 'stars', 'level': 8.0, 'kind': 'terrace', 'centre': [29.0, -56.0], 'size': [11, 9], 'note': 'scenic, elevated'},
        {'id': 'temple_platform', 'level': 8.5, 'kind': 'terrace', 'centre': [50.5, -57.0], 'size': [22, 22], 'note': 'its own 0.9 m platform on top'},
        {'id': 'tower_knoll', 'level': 9.0, 'kind': 'terrace', 'centre': [-7.0, -83.5], 'size': [10, 10], 'note': 'high ground like Naggar castle'},
        {'id': 'farm', 'level': 1.5, 'kind': 'terrace', 'centre': [38.0, 12.0], 'size': [20, 16], 'note': 'farmhouse and granary courtyard; garden terraces step down west to the lane'},
    ]
    walls = [
        {'id': 'square_north_wall', 'height': 0.5, 'line': [[-9.0, -10.4], [9.0, -10.0]], 'note': 'low retaining wall + seat edge between the square and the gallery-house terrace'},
        {'id': 'north_row_wall', 'height': 0.7, 'line': [[1.0, -28.5], [15.0, -28.0]], 'note': 'dry-stone wall under the second-row house'},
        {'id': 'hall_cut_wall', 'height': 1.2, 'line': [[-38.5, -44.5], [-23.5, -44.5]], 'note': 'the hall is cut 1.2 m into the hill'},
        {'id': 'stars_wall', 'height': 1.0, 'line': [[23.5, -51.5], [34.5, -51.5]], 'note': 'downhill edge of the stargazing terrace'},
        {'id': 'tower_knoll_wall', 'height': 1.0, 'line': [[-12.5, -78.0], [-1.5, -78.0]], 'note': 'knoll edge'},
        {'id': 'farm_terrace_walls', 'height': 0.5, 'line': [[25.0, 12.0], [25.0, 22.0]], 'note': 'kitchen-garden terraces stepping down to the scenic lane'},
        {'id': 'bazaar_uphill_walls', 'height': 0.3, 'line': [[-9.0, 40.0], [-9.0, 14.0]], 'note': 'behind the west (uphill) shops'},
    ]
    steps = [
        {'id': 'street_mouth_ramp', 'kind': 'ramp', 'from': [-0.3, 11.0], 'to': [-0.5, 8.0], 'rise': 0.5, 'note': 'step-free 1:12 into the square'},
        {'id': 'garden_path_steps', 'kind': 'steps', 'from': [-3.4, -10.5], 'to': [-4.5, -18.0], 'rise': 0.7, 'note': 'stone steps beside a ramp between the gallery houses'},
        {'id': 'hall_lane_steps', 'kind': 'ramp', 'from': [-21.4, -22.0], 'to': [-22.2, -46.4], 'rise': 1.2, 'note': 'graded evenly (≤ 8.3%)'},
        {'id': 'spring_steps', 'kind': 'steps', 'from': [27.0, -27.2], 'to': [30.6, -34.6], 'rise': 1.0, 'note': 'hidden stone steps down to the spring'},
        {'id': 'stars_steps', 'kind': 'steps', 'from': [32.0, -42.0], 'to': [30.6, -51.6], 'rise': 6.5, 'note': 'explorers\' climb to the stars'},
    ]
    # vegetation slots (W11): deodar clusters, chinars from the approved layout, the Harsingar tree, apple trees by the farm
    def clear(x, z, m=1.5):
        if any(in_poly(corners(b, m), x, z) for b in blds):
            return False
        if path_dist(paths, x, z) < 1.2 or in_poly(square, x, z):
            return False
        for c in rules['corridors']:
            if c['kind'] == 'disc' and math.hypot(x - c['centre'][0], z - c['centre'][1]) < c['r']:
                return False
            if c['kind'] == 'band' and seg_dist((x, z), c['from'], c['to']) < c['width'] / 2 + 0.5:
                return False
        return True
    trees = []
    def ring(cx, cz, r0, r1, n, kind, seed):
        k = 0
        for i in range(n * 4):
            a = (i * 2.399963 + seed) % (2 * math.pi)
            r = r0 + (r1 - r0) * ((i * 0.618034 + seed) % 1)
            x, z = round(cx + r * math.cos(a), 1), round(cz + r * math.sin(a), 1)
            if clear(x, z) and all(math.hypot(x - t['x'], z - t['z']) > 3.2 for t in trees):
                trees.append({'kind': kind, 'x': x, 'z': z}); k += 1
            if k >= n:
                break
    ring(-22, -53, 9, 14, 16, 'deodar', 0.3)        # the bonfire's deodar clearing
    ring(-7, -83.5, 7, 13, 10, 'deodar', 1.1)       # round the tower knoll (path hidden)
    ring(29, -56, 9, 13, 8, 'deodar', 2.2)          # framing the stars (outside the open-sky disc)
    ring(31, -38, 4, 8, 6, 'deodar', 0.7)           # the hidden spring's grove
    ring(8, -35, 7, 11, 6, 'deodar', 1.7)           # behind the second-row house (forest edge)
    for x, z in [[-12.5, -22.5], [-1.5, -31], [-25, 12.5], [-9, 50.5], [-41, -26]]:
        if clear(x, z, 0.5):
            trees.append({'kind': 'chinar', 'x': x, 'z': z})
    trees.append({'kind': 'harsingar', 'x': -6.0, 'z': -27.5})
    ring(37, 9, 7, 11, 5, 'apple', 0.9)
    stream = [[34.0, -36.2], [35.6, -35.0], [36.6, -33.2], [36.4, -31.0], [35.7, -28.6], [34.9, -26.6], [34.8, -24.0], [34.8, -20.0],
              [34.8, -16.0], [34.9, -14.3], [35.6, -12.2], [37.2, -9.8], [39.6, -8.0], [42.5, -7.2], [46.5, -1.0], [50.0, 7.5], [54.0, 18.0]]
    reveal = [{'at_m': d, 'note': n} for d, n in [
        (0, 'gate: the welcome garden, warm lanterns; the fir is a glimpse at the top of the street'),
        (15, 'first shops and Chitthi Ghar turn towards you; the street bends, the tree hides'),
        (30, 'the naula pocket opens: the House of Fortune and its queue on the left'),
        (42, 'the street mouth: the lit fir and the stage appear'),
        (50, 'the square: the tree at the heart, the gallery houses above, the mountains framed north')]]
    # proposed connecting trails (data for W01/W11): close the loops between the hidden discoveries
    trails = [
        {'id': 'cafe_round_to_spring', 'label': 'Round the café to the spring steps', 'points': [[18.0, -22.0], [19.0, -28.5], [24.0, -29.5], [27.0, -27.2]], 'hidden': True},
        {'id': 'lower_trail_to_stars', 'label': 'Lower trail up to the stars', 'points': [[24.0, -57.6], [27.0, -57.0], [29.0, -56.0]], 'hidden': False},
        {'id': 'stars_to_temple', 'label': 'Stars to the temple steps', 'points': [[29.0, -56.0], [33.5, -57.0], [38.0, -57.0]], 'hidden': False},
        {'id': 'bonfire_to_scenic_trail', 'label': 'Bonfire clearing to the hidden scenic trail', 'points': [[-20.4, -47.0], [-22.0, -53.0], [-25.5, -55.5], [-28.0, -58.0]], 'hidden': True},
        {'id': 'spring_nook', 'label': 'Through the spring nook to the stars path', 'points': [[30.6, -34.6], [31.0, -38.0], [32.0, -42.0]], 'hidden': True},
    ]
    benches = [{'pocket': p['id'], 'x': p['x'], 'z': p['z'], 'seats': p['seats']} for p in pockets if p['seats']]
    return {'comment': 'Suggested arrangement companion data (5 Dec 2026, for review; generated by tools/layout/proposal_plan.py). '
                       'Pockets, terraces, walls and steps (W01), vegetation slots (W11), the stream course and bench slots are '
                       'data only: shown as markers in the placement tool and on the master plan, not built.',
            'pockets': pockets, 'terraces': terraces, 'walls': walls, 'steps': steps, 'trees': trees, 'stream': stream,
            'benches': benches, 'reveal': reveal, 'trails': trails}


# ---------- metrics ----------

def metrics(suggested, ground, extra):
    paths = [p for p in ground['paths']] + [{'points': t['points'], 'width': 1.6, 'hidden': t['hidden'], 'kind': 'trail'} for t in extra['trails']]
    nodes, edges = network(paths, ground['square']['outline'])
    places = {'gate': (0, 51.5), 'square_tree': (-5, -5), 'stage': (7.5, -2.5), 'bonfire': (-22, -53), 'harsingar': (-7, -26),
              'spring': (31, -38), 'stars': (29, -56), 'international_cafe_door': (18, -22), 'mountain_table_door': (6.6, 9.4),
              'chitthi_ghar': (4.5, 38.6), 'house_of_fortune': (-8.0, 24.6), 'kashmiri_arch': (-31, -21.5), 'bookshop': (-21.5, -16),
              'farm': (26, 15.2), 'temple': (38, -57), 'tower': (-6.5, -77.2)}
    pairs = [('gate', 'square_tree'), ('square_tree', 'bonfire'), ('square_tree', 'stage'), ('square_tree', 'international_cafe_door'),
             ('international_cafe_door', 'spring'), ('spring', 'stars'), ('stars', 'temple'), ('square_tree', 'harsingar'),
             ('square_tree', 'kashmiri_arch'), ('gate', 'chitthi_ghar'), ('gate', 'house_of_fortune'), ('square_tree', 'mountain_table_door'),
             ('square_tree', 'farm'), ('bonfire', 'tower')]
    walks = []
    for a, b in pairs:
        d = route(nodes, edges, places[a], places[b])
        walks.append({'from': a, 'to': b, 'metres': d, 'seconds_at_4_5': round(d / WALK, 1) if d else None, 'seconds_at_1_3': round(d / NATURAL, 1) if d else None})
    loud = {'stage': (13, -3), 'square_tree': (-5, -5), 'international_cafe': (25, -22), 'mountain_table': (14, 10), 'bonfire': (-22, -53)}
    quiet = {'spring (allowance 0)': (31, -38), 'stars (0)': (29, -56), 'harsingar garden (quiet)': (-7, -26), 'bookshop / reading (0)': (-24.5, -16), 'temple': (50.5, -57)}
    acoustic = [{'loud': l, 'quiet': q, 'metres': round(math.dist(lp, qp), 1)} for l, lp in loud.items() for q, qp in quiet.items()]
    return {'walks': walks, 'acoustic': acoustic,
            'allowances': {'square': 1.0, 'lanes': 0.5, 'main bonfire': 0.15, 'café': 0.2, 'community hall': 0.1, 'spring / reading / stars': 0},
            'speeds': {'player_walk': WALK, 'player_run': 8.0, 'natural': NATURAL}}


# ---------- master plan (SVG) ----------

def svg(current, suggested, ground, rules, extra):
    minx, maxx, minz, maxz = -60, 62, -95, 58
    S = 7.0
    X = lambda x: (x - minx) * S
    Z = lambda z: (z - minz) * S
    w, h = (maxx - minx) * S, (maxz - minz) * S
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.0f}" height="{h + 90:.0f}" viewBox="0 0 {w:.0f} {h + 90:.0f}" font-family="Georgia, serif">',
           f'<rect width="100%" height="100%" fill="#eef0f5"/>']
    pts = lambda poly: ' '.join(f'{X(x):.1f},{Z(z):.1f}' for x, z in poly)
    # terraces (W01) as soft level tints
    for t in extra['terraces']:
        if t['kind'] == 'terrace':
            cx, cz = t['centre']; sw, sd = t['size']
            g = int(235 - t['level'] * 9)
            out.append(f'<rect x="{X(cx - sw / 2):.1f}" y="{Z(cz - sd / 2):.1f}" width="{sw * S:.1f}" height="{sd * S:.1f}" fill="rgb({g},{g},{g + 8})" opacity="0.55" rx="10"/>')
            out.append(f'<text x="{X(cx - sw / 2) + 4:.1f}" y="{Z(cz + sd / 2) - 4:.1f}" font-size="10" fill="#6a6f80">+{t["level"]} m</text>')
    for c in rules['corridors']:
        if c['kind'] == 'band':
            out.append(f'<line x1="{X(c["from"][0]):.1f}" y1="{Z(c["from"][1]):.1f}" x2="{X(c["to"][0]):.1f}" y2="{Z(c["to"][1]):.1f}" stroke="{c["colour"]}" stroke-width="{c["width"] * S:.1f}" opacity="0.35" stroke-linecap="round"/>')
        else:
            out.append(f'<circle cx="{X(c["centre"][0]):.1f}" cy="{Z(c["centre"][1]):.1f}" r="{c["r"] * S:.1f}" fill="{c["colour"]}" opacity="0.3"/>')
    out.append(f'<polygon points="{pts(ground["square"]["outline"])}" fill="#d8cfc4" stroke="#a89b8c"/>')
    for p in ground['paths']:
        col = '#b9a48f' if p['kind'] in ('street', 'main') else '#cdbfae'
        dash = ' stroke-dasharray="6 5"' if p['hidden'] else ''
        out.append(f'<polyline points="{pts(p["points"])}" fill="none" stroke="{col}" stroke-width="{p["width"] * S:.1f}" stroke-linejoin="round" stroke-linecap="round"{dash}/>')
    for t in extra['trails']:
        out.append(f'<polyline points="{pts(t["points"])}" fill="none" stroke="#8a7a60" stroke-width="{1.6 * S:.1f}" stroke-dasharray="5 6" opacity="0.7"/>')
    out.append(f'<polyline points="{pts(extra["stream"])}" fill="none" stroke="#6fa8dc" stroke-width="{1.8 * S:.1f}" stroke-linecap="round" opacity="0.8"/>')
    for wl in extra['walls']:
        out.append(f'<polyline points="{pts(wl["line"])}" fill="none" stroke="#7a6a5a" stroke-width="3"/>')
    for t in extra['trees']:
        col = {'deodar': '#2f5d45', 'chinar': '#b5652f', 'harsingar': '#e8a23a', 'apple': '#7a9a3a'}[t['kind']]
        out.append(f'<circle cx="{X(t["x"]):.1f}" cy="{Z(t["z"]):.1f}" r="{1.3 * S:.1f}" fill="{col}" opacity="0.55"/>')
    for p in extra['pockets']:
        out.append(f'<circle cx="{X(p["x"]):.1f}" cy="{Z(p["z"]):.1f}" r="{p["r"] * S:.1f}" fill="none" stroke="#e08a2c" stroke-width="2" stroke-dasharray="4 3"/>')
    cur = {b['id']: b for b in current['buildings']}
    commercial = set(rules['commercial'])
    for b in suggested['buildings']:
        c = cur.get(b['id'])
        if c and (abs(c['x'] - b['x']) > 0.05 or abs(c['z'] - b['z']) > 0.05 or abs(c['rotationY'] - b['rotationY']) > 0.05):
            out.append(f'<polygon points="{pts(corners(c))}" fill="none" stroke="#9a9aa8" stroke-dasharray="3 3"/>')
        fill = '#c0563b' if b['id'] in commercial else ('#7d6a58' if b['kind'] == 'house' else '#5a6f8a')
        out.append(f'<polygon points="{pts(corners(b))}" fill="{fill}" stroke="#2c2420" stroke-width="1.2" opacity="0.9"/>')
        r = math.radians(b['rotationY']); fx, fz = b['x'] + math.sin(r) * 2.5, b['z'] + math.cos(r) * 2.5
        out.append(f'<line x1="{X(b["x"]):.1f}" y1="{Z(b["z"]):.1f}" x2="{X(fx):.1f}" y2="{Z(fz):.1f}" stroke="#fff" stroke-width="2"/>')
        label = rules.get('shopThemes', {}).get(b['id'], b['name']).replace('&', '&amp;')
        out.append(f'<text x="{X(b["x"]):.1f}" y="{Z(b["z"]) - 2:.1f}" font-size="11" text-anchor="middle" fill="#1d1b3a" stroke="#fff" stroke-width="3" paint-order="stroke">{label}</text>')
    for a in ground['areas']:
        out.append(f'<text x="{X(a["centre"][0]):.1f}" y="{Z(a["centre"][1]):.1f}" font-size="11" font-style="italic" text-anchor="middle" fill="#3b5a7a">{a["name"]}</text>')
    out.append(f'<circle cx="{X(-5):.1f}" cy="{Z(-5):.1f}" r="{3 * S:.1f}" fill="#1d4a33"/><text x="{X(-5):.1f}" y="{Z(-5) + 4:.1f}" font-size="11" text-anchor="middle" fill="#fff">fir</text>')
    legend = [('#c0563b', 'commercial front (white tick = front)'), ('#7d6a58', 'house'), ('#5a6f8a', 'venue / other'), ('#9a9aa8', 'current spot (dashed)'),
              ('#e08a2c', 'gathering pocket'), ('#6fa8dc', 'stream (proposed course)'), ('#2f5d45', 'tree slots (W11)'), ('#7a6a5a', 'retaining wall (W01)')]
    for i, (col, label) in enumerate(legend):
        x0 = 12 + (i % 4) * 230; y0 = h + 22 + (i // 4) * 26
        out.append(f'<rect x="{x0}" y="{y0 - 11}" width="14" height="14" fill="{col}"/><text x="{x0 + 20}" y="{y0 + 1}" font-size="13" fill="#222">{label}</text>')
    out.append(f'<text x="{w - 12:.0f}" y="{h + 80:.0f}" font-size="12" text-anchor="end" fill="#555">Suggested arrangement (5 Dec 2026) for review. North is up; 10 m = {10 * S:.0f} px. Shaded bands: protected views.</text>')
    out.append('</svg>')
    return '\n'.join(out)


def main():
    suggested = load('townBuildings.proposal.json')
    current = load('townBuildings.json')
    ground = load('townGround.json')
    rules = load('townRules.json')
    extra = extras(suggested, ground, rules)
    (CFG / 'townProposalExtras.json').write_text(json.dumps(extra, indent=1, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    OUT.mkdir(parents=True, exist_ok=True)
    m = metrics(suggested, ground, extra)
    (OUT / 'proposal_metrics.json').write_text(json.dumps(m, indent=1) + '\n', encoding='utf-8', newline='\n')
    (OUT / 'master_layout.svg').write_text(svg(current, suggested, ground, rules, extra), encoding='utf-8', newline='\n')
    print(json.dumps(m['walks'], indent=0)[:2500])
    print(len(extra['trees']), 'tree slots', len(extra['pockets']), 'pockets')


if __name__ == '__main__':
    main()
