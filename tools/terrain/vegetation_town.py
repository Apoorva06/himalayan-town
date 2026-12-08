"""
Town-wide vegetation (user brief, 8 Dec 2026): placements from the approved vegetation library, area by area, as
editable data, generated from the layout and the working terrain (B), deterministic.

    python tools/terrain/vegetation_town.py   ->  src/world/config/landscape/vegetationTown.json

The user's distribution table drives it (artistic, not ratios): deodar dominant (giant = landmarks, mature = canopy,
young = succession); blue pine and silver fir in the outer forest, the Misty Grove and behind buildings; chinar at the
Kashmiri courtyard; willow and poplar along the stream; flowering padam between the wooden houses, on the street, at the
arrival, round the garden and framing the café; cotoneaster (winter berries) and wild-rose hips for colour; sweet box,
viburnum and harsingar in sheltered and garden spots; needles and cones under conifers, moss by rocks and water, dry
grass in exposed places. Natural groups (a big tree with younger ones and a shrub skirt), irregular gaps, clearings.

Kept clear: roads, building footprints and fronts, the square, the Whispering Garden's interior (the garden agent's),
the fire rings and seats of the two bonfire clearings (their trees: the bonfire agent's composed layout), the stream's trench, the structures,
the protected view corridors, the sightlines from the square to every venue front, the café balcony's valley view and
the stargazing terrace's sky. A small palette of library items keeps the draw calls inside the vegetation budget.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from build_terrain import CONFIG, value_noise, seg_closest  # noqa: E402
from street_sample import Ground  # noqa: E402

# the palette (library ids): few items, so a town of trees stays a few dozen draw calls
# (budget, 8 Dec: the lighter mature deodar and the young silver fir grown larger carry the canopy; 15 items in all)
TREE = {'giant': 'deodar_giant', 'deodar': 'deodar_mature_b', 'deodar2': 'deodar_mature_b', 'young': 'deodar_young',
        'fir': 'silverfir_young', 'pine': 'bluepine_old', 'chinar': 'chinar_mature', 'willow': 'willow_weeping',
        'poplar': 'poplar_mature', 'padam': 'cherry_mature'}
SMALL = {'berry': 'cotoneaster_mound', 'rose': 'cotoneaster_mound', 'sweetbox': 'sarcococca_clump', 'viburnum': 'sarcococca_clump',
         'harsingar': 'sarcococca_clump', 'fern': 'fern_clump', 'moss': 'moss_boulder', 'grass': 'grass_tussock', 'cones': 'litter_pinecones'}
TRUNK_R = {'deodar': 0.45, 'silverfir': 0.35, 'bluepine': 0.35, 'chinar': 0.45, 'willow': 0.3, 'poplar': 0.25, 'cherry': 0.22}
CROWN = {'deodar_giant': 6.0, 'deodar_mature_a': 4.2, 'deodar_mature_b': 4.0, 'deodar_young': 2.2, 'silverfir_mature': 3.0,
         'bluepine_old': 4.2, 'chinar_mature': 6.5, 'willow_weeping': 3.8, 'poplar_mature': 2.0, 'cherry_mature': 3.2}


def load(name):
    with open(os.path.join(CONFIG, name), encoding='utf-8') as f:
        return json.load(f)


def rnd(seed):
    s = [seed & 0xffffffff]

    def r():
        s[0] = (s[0] * 1664525 + 1013904223) & 0xffffffff
        return s[0] / 4294967296
    return r


def dist_poly(pts, x, z):
    return min(seg_closest(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])[0] for i in range(len(pts) - 1))


def build():
    ground = load('townGround.proposal.json')
    buildings = load('townBuildings.proposal.json')['buildings']
    stream = load('streamTown.json')
    structures = load('landscape/structures.json')
    H = Ground('B')
    paths = [p for p in ground['paths'] if len(p['points']) > 1]
    areas = {a['name']: a for a in ground['areas']}
    near = [p for p in stream['points'] if not p['character'].startswith('waterfall')]
    spts = [(p['x'], p['z']) for p in near]
    # the two fire clearings (bonfires.json, suggested): the ring and the seats stay open; trees frame them (planted here)
    fires = [(-24.0, -51.75, 6.5), (27.5, -40.7, 4.2)]
    clearings = [(-24.0, -51.75, 15.0), (27.5, -40.7, 9.0)]  # the bonfire agent's composed tree rings (no extra trees of mine there)
    approach = [((-28.2, -42.6), (-24.0, -51.75)), ((26.1, -37.35), (27.5, -40.7))]  # the fire seen between trunks from the path
    wg = ground['whisperingGarden']
    venues = [b for b in buildings if b['kind'] in ('venue', 'shop', 'stage')]

    def local(b, x, z):
        a = math.radians(b['rotationY'])
        dx, dz = x - b['x'], z - b['z']
        return dx * math.cos(a) - dz * math.sin(a), dx * math.sin(a) + dz * math.cos(a)

    def front(b, d):
        a = math.radians(b['rotationY'])
        return b['x'] + math.sin(a) * (b['footprint']['d'] / 2 + d), b['z'] + math.cos(a) * (b['footprint']['d'] / 2 + d)
    sight = [((0.0, 0.0), front(v, 1.0)) for v in venues]  # square → each venue front (the user: venues seen from the square)

    def clear(x, z, r, tree):
        """Is (x, z) free for a plant of radius r? Trees keep wider margins than shrubs."""
        if not (-92 < x < 92 and -108 < z < 76):
            return False
        for p in paths:
            if dist_poly(p['points'], x, z) < p['width'] / 2 + (1.4 if tree else 0.5) + r * (0.6 if tree else 0.3):
                return False
        for b in buildings:
            lx, lz = local(b, x, z)
            hw, hd = b['footprint']['w'] / 2, b['footprint']['d'] / 2
            m = (2.2 if tree else 0.7) + (r * 0.5 if tree else 0)
            if abs(lx) < hw + m and abs(lz) < hd + m:
                return False
            if b['kind'] in ('venue', 'shop', 'stage') and abs(lx) < hw + 2.0 and hd < lz < hd + (9.0 if tree else 3.5):
                return False  # the front, its apron and the view of it
        if math.hypot(x, z) < 14.5 + (2.0 if tree else 0):
            return False  # the square
        if ((x - wg['centre'][0]) / (wg['radius'][0] + 1.0)) ** 2 + ((z - wg['centre'][1]) / (wg['radius'][1] + 1.0)) ** 2 < 1:
            return False  # the Whispering Garden's interior is the garden agent's
        if any(math.hypot(x - fx, z - fz) < fr for fx, fz, fr in fires):
            return False
        if tree and any(dist_poly([a, b], x, z) < 1.8 for a, b in approach):
            return False
        if tree and any(math.hypot(x - cx, z - cz) < cr for cx, cz, cr in clearings):
            return False
        if dist_poly(spts, x, z) < (4.0 if tree else 2.2):
            return False  # the stream's trench and banks
        for s in structures['logBridges'] + structures['stairs']:
            if dist_poly([s['from'], s['to']], x, z) < s['width'] / 2 + 1.5:
                return False
        for c in ground.get('corridors', []):
            if c['kind'] == 'band' and tree and dist_poly([c['from'], c['to']], x, z) < c['width'] / 2 + 2.0:
                return False
            if c['kind'] == 'disc' and tree and math.hypot(x - c['centre'][0], z - c['centre'][1]) < c['r'] + 3.0:
                return False
        if tree:
            for a, b in sight:
                if dist_poly([a, b], x, z) < 2.4:
                    return False
            if 36 < x < 85 and -32 < z < -8:
                return False  # the café balcony's view east over the valley
        if H(x, z) < -1.5:
            return False  # the valley falls away: keep its views open
        return True

    def clear_base(x, z):
        for p in paths:
            if dist_poly(p['points'], x, z) < p['width'] / 2 + 1.0:
                return False
        for b in buildings:
            lx, lz = local(b, x, z)
            if abs(lx) < b['footprint']['w'] / 2 + 1.2 and abs(lz) < b['footprint']['d'] / 2 + 1.2:
                return False
        return dist_poly(spts, x, z) > 3.0

    placed, small = [], []

    def free(x, z, r):
        return all(math.hypot(x - a, z - b) > r + c for a, b, c in placed)

    def tree(item, x, z, r, rot, scale):
        placed.append((x, z, CROWN.get(item, 2.0) * 0.45 * scale))
        out['trees'].append({'item': item, 'x': round(x, 2), 'z': round(z, 2), 'rot': round(rot, 2), 'scale': round(scale, 2)})

    def plant(item, x, z, rot, scale):
        out['plants'].append({'item': item, 'x': round(x, 2), 'z': round(z, 2), 'rot': round(rot, 2), 'scale': round(scale, 2)})

    out = {'comment': 'Town-wide vegetation (user brief, 8 Dec 2026), generated by tools/terrain/vegetation_town.py from the layout and terrain B. Items are vegetation-library ids; y comes from the terrain at runtime. Editable: regenerate, or edit an entry.',
           'trees': [], 'plants': [], 'pending': ['buransh (Rhododendron arboreum): not yet in the library; add when it lands']}
    r = rnd(8121)

    def cluster(cx, cz, spec, spread, count, seed_tree=None):
        """A natural group: one big tree (seed_tree) with younger ones round it, irregular spacing."""
        if seed_tree:
            for _ in range(10):
                x, z = cx + (r() - 0.5) * spread * 0.4, cz + (r() - 0.5) * spread * 0.4
                if clear(x, z, 0.5, True) and free(x, z, CROWN[seed_tree] * 0.5):
                    tree(seed_tree, x, z, 0.5, r() * 6.28, 0.9 + r() * 0.25)
                    break
        n = 0
        for _ in range(count * 8):
            if n >= count:
                break
            a, d = r() * 6.28, spread * (0.35 + 0.65 * r())
            x, z = cx + math.cos(a) * d, cz + math.sin(a) * d
            item = spec[int(r() * len(spec))]
            sc = 0.8 + r() * 0.35
            if clear(x, z, 0.4, True) and free(x, z, CROWN.get(item, 2) * 0.45 * sc):
                tree(item, x, z, 0.4, r() * 6.28, sc)
                n += 1

    D, D2, Y, F, P = TREE['deodar'], TREE['deodar2'], TREE['young'], TREE['fir'], TREE['pine']
    # entrance: giant and mature deodars framing the arrival, flowering padam
    cluster(-11.0, 56.0, [D, Y], 6, 3, TREE['giant'])
    cluster(10.0, 55.0, [D2, Y], 6, 2, TREE['deodar'])
    for x, z in ((-6.5, 49.5), (5.5, 48.5)):
        cluster(x, z, [TREE['padam']], 1.5, 1)
    # artisan street: mature deodars behind the shops, an occasional padam between the wooden houses
    for b in [x for x in buildings if x['kind'] == 'shop']:
        a = math.radians(b['rotationY'])
        bx, bz = b['x'] - math.sin(a) * (b['footprint']['d'] / 2 + 5.5), b['z'] - math.cos(a) * (b['footprint']['d'] / 2 + 5.5)
        cluster(bx, bz, [D, Y, D2], 4.5, 1 + int(r() * 2), D if r() > 0.4 else None)
    for x, z in ((-9.5, 33.0), (9.0, 24.5), (-10.0, 22.5), (13.5, 33.5), (-14.0, 41.0), (-16.0, 8.0), (-20.5, 16.0), (16.5, 9.0)):
        cluster(x, z, [TREE['padam']], 2.5, 1)
    # padam between the wooden houses (the user's wish: pink blossom against snow, dark deodars and warm wood)
    for b in [x for x in buildings if x['kind'] == 'house']:
        cluster(b['x'] + (r() - 0.5) * 8, b['z'] + 6 + r() * 3, [TREE['padam']], 3.0, 1)
    # between the houses: young deodars and mature silver firs
    for b in [x for x in buildings if x['kind'] == 'house']:
        cluster(b['x'] + (r() - 0.5) * 6, b['z'] - 7 - r() * 3, [Y, F, Y], 5.5, 2 + int(r() * 2))
    # the square's perimeter: mature deodars outside it, never in the sightlines (clear() keeps those)
    for k in range(9):
        a = k / 9 * 6.28 + r() * 0.4
        cluster(math.cos(a) * 19, math.sin(a) * 19, [D, D2], 2.0, 1)
    # the two fire clearings: the bonfire agent's composed layout (config/bonfireClearingTrees.json, suggested arrangement),
    # planted as is (its approach gap keeps the fire visible from the path); a tree that would stand on a road or in a
    # building is left out and reported
    bct = load('bonfireClearingTrees.json')
    out['clearingsSkipped'] = []
    for fire in bct['fires']:
        for t in fire['arrangements']['suggested']['trees']:
            if clear_base(t['x'], t['z']) and all(dist_poly([sa, sb], t['x'], t['z']) > 2.4 for sa, sb in sight):
                tree(t['item'].replace('deodar_mature_a', 'deodar_mature_b'), t['x'], t['z'], 0.5, t['rot'], t['scale'])  # the lighter mature deodar (budget)
            else:
                out['clearingsSkipped'].append({'fire': fire['fire'], 'item': t['item'], 'x': t['x'], 'z': t['z']})
    # Kashmiri courtyard: chinar
    hall = next(b for b in buildings if b['id'] == 'kashmiri_hall')
    for dx, dz in ((-11.0, 8.0), (10.5, 9.5), (-12.0, 16.0), (12.0, 17.0), (0.0, 21.0)):
        if sum(1 for t in out['trees'] if t['item'] == TREE['chinar']) < 2:
            cluster(hall['x'] + dx, hall['z'] + dz, [TREE['chinar']], 3.0, 1)
    # Misty Grove (west and north-west of the bonfire): deodars, old blue pines, silver firs, dense
    for cx, cz in ((-40, -60), (-30, -68), (-16, -64), (-44, -48), (-50, -36), (-22, -78), (-36, -80)):
        cluster(cx, cz, [D, P, F, D2, Y], 7.5, 5, TREE['giant'] if r() > 0.6 else D)
    # round the Whispering Garden (outside it, behind): padam and a few deciduous trees
    for k in range(5):
        a = math.radians(200 + k * 35)
        cx, cz = wg['centre'][0] + math.cos(a) * (wg['radius'][0] + 4), wg['centre'][1] + math.sin(a) * (wg['radius'][1] + 4)
        cluster(cx, cz, [TREE['padam'], TREE['padam'], TREE['poplar']], 1.5, 1)
    # stream banks: willow and poplar
    for i, (x, z) in enumerate(spts):
        if i % 3 or z < -50:
            continue
        for side in ((1, -1) if r() > 0.5 else (-1, 1)):
            before = len(out['trees'])
            cluster(x + side * 5.5, z + (r() - 0.5) * 3, [TREE['willow'], TREE['poplar'], TREE['willow']], 2.0, 1)
            if len(out['trees']) > before:
                break
    # hidden spring: mature deodars and a willow round the pool
    cluster(25.0, -46.5, [D, D2], 3.5, 2)
    cluster(38.5, -36.0, [TREE['willow']], 1.5, 1)
    # the café: padam and deodars framing the balcony (north and south of its view)
    cluster(37.5, -34.5, [TREE['padam'], D], 2.5, 2)
    cluster(38.0, -5.0, [TREE['padam'], D2], 2.5, 2)
    # the temple: giant and mature deodars behind it (north and east)
    cluster(46.0, -76.5, [D, D2], 6.5, 4, TREE['giant'])
    cluster(60.0, -66.0, [D, D2], 5.0, 3, TREE['giant'])
    # outer forest: deodar dominant, blue pine and silver fir, in loose groups with clearings between
    g = 0
    for _ in range(260):
        cx, cz = -90 + r() * 180, -106 + r() * 180
        if math.hypot(cx - 5, cz + 10) < 42 and not (cz < -60 or cx < -30):
            continue  # the town's heart stays open; the forest is the frame
        if value_noise(cx / 23, cz / 23, 913) < -0.12:
            continue  # a clearing
        cluster(cx, cz, [D, D, D2, Y, P, F], 6.0, 3 + int(r() * 3), D if r() > 0.3 else TREE['giant'] if r() > 0.8 else None)
        g += 1
        if len(out['trees']) > 620:
            break

    # the ground layer: a skirt round each tree (needles and cones under conifers), moss by water and rocks, dry grass
    # where it is exposed, berries and rose hips for winter colour, sweet box and viburnum in sheltered spots
    for t in list(out['trees']):
        sp = t['item'].split('_')[0]
        conifer = sp in ('deodar', 'silverfir', 'bluepine')
        n = int(r() * (2.2 if conifer else 1.8))
        for _ in range(n):
            a, d = r() * 6.28, 1.0 + r() * CROWN.get(t['item'], 2) * 0.6
            x, z = t['x'] + math.cos(a) * d, t['z'] + math.sin(a) * d
            if not clear(x, z, 0.3, False):
                continue
            if conifer:
                item = SMALL['cones'] if r() < 0.4 else SMALL['fern'] if r() < 0.5 else SMALL['moss'] if r() < 0.4 else SMALL['berry']
            elif sp == 'cherry':
                item = SMALL['sweetbox'] if r() < 0.5 else SMALL['rose']
            else:
                item = SMALL['fern'] if r() < 0.5 else SMALL['grass']
            plant(item, x, z, r() * 6.28, 0.7 + r() * 0.5)
    for i, (x, z) in enumerate(spts):  # moss and ferns by the water
        if i % 2:
            continue
        for _ in range(2):
            a = r() * 6.28
            px, pz = x + math.cos(a) * 2.6, z + math.sin(a) * 2.6
            if clear(px, pz, 0.3, False):
                plant(SMALL['moss'] if r() < 0.5 else SMALL['fern'], px, pz, r() * 6.28, 0.7 + r() * 0.4)
    for _ in range(140):  # dry grass and berries in exposed open spots (not everywhere: noise-gated)
        x, z = -60 + r() * 120, -90 + r() * 145
        if value_noise(x / 9, z / 9, 921) < 0.15 or not clear(x, z, 0.3, False):
            continue
        plant(SMALL['grass'] if r() < 0.7 else SMALL['berry'], x, z, r() * 6.28, 0.6 + r() * 0.6)
    for k in range(10):  # sheltered planting round the garden (outside its interior) and the arrival
        a = math.radians(190 + k * 17)
        x, z = wg['centre'][0] + math.cos(a) * (wg['radius'][0] + 2.0), wg['centre'][1] + math.sin(a) * (wg['radius'][1] + 2.0)
        if clear(x, z, 0.3, False):
            plant([SMALL['harsingar'], SMALL['viburnum'], SMALL['sweetbox']][k % 3], x, z, r() * 6.28, 0.8 + r() * 0.3)
    for x, z in ((-4.5, 50.0), (3.5, 50.5), (-7.0, 47.0), (6.5, 46.0)):
        if clear(x, z, 0.3, False):
            plant(SMALL['berry'], x, z, r() * 6.28, 0.8)
    out['counts'] = {'trees': len(out['trees']), 'plants': len(out['plants']),
                     'items': sorted({p['item'] for p in out['trees'] + out['plants']})}
    with open(os.path.join(CONFIG, 'landscape', 'vegetationTown.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
        f.write('\n')
    return out


if __name__ == '__main__':
    o = build()
    print(o['counts']['trees'], o['counts']['plants'], len(o['counts']['items']))
