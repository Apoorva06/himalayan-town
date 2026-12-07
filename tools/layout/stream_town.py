"""The shared stream (W08.1, src/world/config/stream.json) laid along layout revision 2 for the V04 town (5 Dec 2026).

    python tools/layout/stream_town.py

Writes src/world/config/streamTown.json: stream.json with the town's changes, so StreamWorld builds it unchanged:
- the distant waterfall sits in the square's mountain view (the "square -> mountains" corridor, NNW);
- the rocky upstream comes down from the north-east, east of the temple, and enters the spring pool from the north-east
  (stream.json's sample route ran through rev 2's stargazing terrace, trail cottage and temple);
- the cafe reach (points 10-23: x, z, width; levels from 11 on) is the cafe's data, unchanged;
- the spring pool stays at the cafe's built spot behind the cafe, with reflection_spot / ritual_space and the explorers'
  bridge (the cafe's footbridge spot) and its "For the Curious" sign facing the balcony;
- the stone steps leave the pool's north-west bank and climb to the stargazing terrace (they replace rev 2's hidden trail);
- the village stretch and the cascade into the forest as in stream.json;
- FLAT TOWN (until W01 terrain): every bank top ('ground') is 6 cm below the town's snow (the snow field overlaps the bank
  tops, no z-fighting), the hills are dropped, and the water sits in a channel cut into the flat ground. The pool and its
  outlet are lowered (0 -> -0.45 / -0.55) and the upstream runs from -0.05 down to -0.36, because water cannot stand
  above flat ground. RE-SEAT AT W01: put 'ground' and the pool/upstream levels back to stream.json's values (pool at 0 with
  0.3 m banks, upstream from +4.2 m) once the terrain carries them.
The cafe draws its own path to the spring (internationalCafe.json path), so PATH_SPRING is left out here (no double ribbon);
PATH_TO_STEPS goes with the old steps.
Also writes docs/layout/proposal/stream_check.json: clearances of the stream against rev 2's buildings, paths, gardens and
corridors (filled in by rev2_proposal.py, which reads streamTown.json).
"""
import copy
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CFG = ROOT / 'src' / 'world' / 'config'

TOWN_GROUND = -0.06
# the rerouted upstream (points 2-6), north-east of the temple; the pool (7-9) and everything after keep their x, z
UPSTREAM = [
    {'x': 64.0, 'z': -86.0, 'width': 1.5, 'level': -0.05},
    {'x': 62.0, 'z': -71.0, 'width': 1.8, 'level': -0.12},
    {'x': 61.0, 'z': -56.5, 'width': 1.6, 'level': -0.2},
    {'x': 55.5, 'z': -45.2, 'width': 2.0, 'level': -0.28},
    {'x': 41.0, 'z': -45.6, 'width': 1.7, 'level': -0.36},
]
WATERFALL_X = -13.5  # on the line from the square's centre through (-3.9, -54): the square -> mountains corridor
STEPS = [[30.4, -42.9], [30.0, -44.1], [29.5, -45.3], [29.2, -46.6], [28.6, -47.7], [28.3, -49.0], [27.7, -50.1], [27.4, -51.4],
         [26.8, -52.5], [26.5, -53.8], [26.2, -55.0]]


def main():
    src = json.loads((CFG / 'stream.json').read_text(encoding='utf-8'))
    cfg = copy.deepcopy(src)
    pts = cfg['points']
    for i in (0, 1):
        pts[i]['x'] = WATERFALL_X + (0.1 if i else 0)
    for k, p in enumerate(UPSTREAM):
        pts[2 + k].update(p)
    for i in (7, 8, 9):
        pts[i]['level'] = -0.45
    pts[10]['level'] = -0.55
    # the cascade's drops are kept but compressed to a third below the village stretch, so the flat town is not cut by a
    # 5 m gorge (RE-SEAT AT W01: the forest falls away there, stream.json's levels come back)
    for p in pts[29:]:
        p['level'] = round(-1.95 + (p['level'] + 1.95) * 0.35, 3)
    for p in pts[2:]:
        depth = TOWN_GROUND - p['level']
        p['ground'] = TOWN_GROUND
        p.pop('groundForest', None)
        if depth > 1.9:  # deeper channel in flat ground: wider banks so the slopes stay walkable-looking (not on the cafe reach)
            run = round(max(1.4, depth * 1.2), 2)
            if p['character'] in ('calm', 'cascade') and pts.index(p) > 19:
                p['bankRun'] = {'village': run, 'forest': run}
    cfg['hills'] = []
    cfg['waterfall']['x'] = WATERFALL_X
    cfg['steps']['points'] = STEPS
    cfg['steps']['comment'] = 'town (rev 2): irregular stone steps from the pool\'s north-west bank up to the stargazing terrace'
    cfg['paths'] = [p for p in cfg['paths'] if p['id'] == 'PATH_STREAMSIDE']
    # the streamside walk keeps to the bank top: the flat-town channel is deeper, so push its points off the bank slope
    side = cfg['paths'][0]
    near = [p for p in pts[13:30]]
    def seg(q, a, b):
        dx, dz = b['x'] - a['x'], b['z'] - a['z']; l2 = dx * dx + dz * dz or 1
        t = max(0, min(1, ((q[0] - a['x']) * dx + (q[1] - a['z']) * dz) / l2))
        return (a['x'] + dx * t, a['z'] + dz * t), (a['width'] + (b['width'] - a['width']) * t)
    moved = []
    for q in side['points']:
        for _ in range(20):
            best = min((seg(q, near[i - 1], near[i]) for i in range(1, len(near))), key=lambda c: math.dist(q, c[0]))
            (cx, cz), w = best
            need = w / 2 + cfg['defaults']['bankRun']['village'] * 1.4 + side['width'] / 2 + 0.4
            d = math.dist(q, (cx, cz))
            if d >= need:
                break
            q = [round(cx + (q[0] - cx) / d * need, 2), round(cz + (q[1] - cz) / d * need, 2)]
        moved.append(q)
    side['points'] = moved
    side['comment'] = 'village side walk along the gentle stretch (town: kept on the bank top)'
    for l in cfg['lanterns']:
        if l['id'] == 'LANTERN_FIRST_STEP':
            l['x'], l['z'] = 31.3, -42.2
    # the ritual seats shift about 0.7 m south, off the north-east inflow's bank (the ledge, edge and reflection spot stay)
    for seat, (x, z) in (('SEAT_RITUAL_1', (38.6, -40.0)), ('SEAT_RITUAL_2', (37.2, -40.5)), ('SEAT_RITUAL_3', (38.3, -38.6))):
        for q in cfg['seats']:
            if q['id'] == seat:
                q['x'], q['z'] = x, z
    for o in cfg['outcrops']:
        if o['id'] == 'ROCK_POOL_LIP':
            o['x'], o['z'] = 36.2, -42.6
            o['comment'] = 'town: the inflow from the north-east drops into the pool beside it'
    # vegetation: keep the slots by the pool, the cafe reach and downstream; new deodars along the rerouted upstream
    keep = [v for v in cfg['vegetation_slots'] if v['id'] in {'VEG_S13', 'VEG_S14', 'VEG_S15', 'VEG_S16', 'VEG_S17', 'VEG_S18', 'VEG_S19', 'VEG_S20',
                                                              'VEG_S21', 'VEG_S22', 'VEG_S23', 'VEG_S24', 'VEG_S25', 'VEG_S26', 'VEG_S28'}]
    up = []
    species = ['deodar', 'deodar', 'blue_pine', 'deodar', 'silver_fir']
    for k in range(len(UPSTREAM) - 1):
        a, b = UPSTREAM[k], UPSTREAM[k + 1]
        dx, dz = b['x'] - a['x'], b['z'] - a['z']
        L = math.hypot(dx, dz)
        nx, nz = -dz / L, dx / L
        for t, side, off in ((0.3, 1, 4.6), (0.7, -1, 4.2)):
            up.append({'id': f'VEG_U{k * 2 + (side < 0) + 1:02d}', 'species': species[(k * 2 + (side < 0)) % len(species)],
                       'x': round(a['x'] + dx * t + nx * off * side, 1), 'z': round(a['z'] + dz * t + nz * off * side, 1), 'scale': 1.05,
                       'note': 'town: rerouted upstream'})
    cfg['vegetation_slots'] = keep + up
    cfg['comment'] = ('V04 town version of stream.json (generated by tools/layout/stream_town.py; do not edit by hand). ' +
                      'Layout revision 2 route; flat-town levels until W01 (see the tool\'s notes). ' + src['comment'])
    (CFG / 'streamTown.json').write_text(json.dumps(cfg, indent=1, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    print('streamTown.json written:', len(pts), 'points;', len(cfg['vegetation_slots']), 'vegetation slots')


if __name__ == '__main__':
    main()
