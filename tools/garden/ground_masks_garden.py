"""Masks for the Whispering Garden's ground, made by the SHARED natural snow and footpath generator.

    python tools/garden/ground_masks_garden.py

Calls tools/terrain/ground_masks.build_masks (the landscape session's function, unchanged) with the garden's own data:
the walking route as trails (paths that appear and disappear under the snow, trodden where people walk), the garden pad
(class 'garden'), the stone edge as a wall (drifts along it), stone seats and the cairn as rocks, the benches, and the
trees for drifts against trunks and thin snow under the crowns. Writes public/assets/textures/whispering-garden/
ground.png and classes.png (256 px over 32 x 32 m, the garden's local frame) for src/world/terrain/naturalGround.ts.
No garden-only copy of the material: the shader and the presets are the shared ones (config/groundPresets.json 'garden'
and 'trail').
"""
import json
import math
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'terrain'))
from ground_masks import build_masks  # noqa: E402  (the shared generator)
from png import write_rgba8  # noqa: E402



class Profile:
    def __init__(self, pts, kind='trail', hw=0.95):
        self.kind, self.hw = kind, hw
        # resample to about 25 cm, as the terrain's path profiles are
        self.pts = []
        for (ax, az), (bx, bz) in zip(pts, pts[1:]):
            n = max(1, int(math.hypot(bx - ax, bz - az) / 0.25))
            self.pts += [(ax + (bx - ax) * t / n, az + (bz - az) * t / n) for t in range(n)]
        self.pts.append(tuple(pts[-1]))


class GardenPad:
    """The garden as a pad of kind 'place' (class 'garden'): an ellipse round the seating."""
    def __init__(self, cx, cz, rx, rz):
        self.id, self.kind, self.cx, self.cz, self.rx, self.rz = 'The Whispering Garden', 'place', cx, cz, rx, rz
        self.bbox = (cx - rx - 2, cz - rz - 2, cx + rx + 2, cz + rz + 2)

    def sdf(self, x, z):
        k = math.hypot((x - self.cx) / self.rx, (z - self.cz) / self.rz)
        return (k - 1) * min(self.rx, self.rz)


def main():
    cfg = json.load(open(os.path.join(ROOT, 'src', 'world', 'config', 'whisperingGarden.json'), encoding='utf-8'))
    BOX = cfg['groundMasks']
    route = cfg['route']
    lines = [list(map(tuple, l)) for l in route['lines']]
    pr = route['perimeter']
    arc = [(pr['centre'][0] + pr['radius'] * math.sin(math.radians(pr['fromDeg'] + i * (pr['toDeg'] - pr['fromDeg']) / 40)),
            pr['centre'][1] + pr['radius'] * math.cos(math.radians(pr['fromDeg'] + i * (pr['toDeg'] - pr['fromDeg']) / 40))) for i in range(41)]
    # the route as walked paths: usage only (packed, trodden snow, earth showing, footprints), kind 'secondary', so no
    # 'trail' class. The shared trail preset lays scattered stones whose dark tint and hard cell edges read as black
    # shards on the snow in the garden's evening light (reported to the landscape session; not forked here).
    profiles = [Profile(l, 'secondary') for l in lines] + [Profile(arc, 'secondary', 0.9)]
    e = cfg['edge']
    wall = [(e['centre'][0] + e['radius'] * math.sin(math.radians(e['fromDeg'] + i * (e['toDeg'] - e['fromDeg']) / 30)),
             e['centre'][1] + e['radius'] * math.cos(math.radians(e['fromDeg'] + i * (e['toDeg'] - e['fromDeg']) / 30))) for i in range(31)]
    rocks = [(s['x'], s['z'], 0, max(s['size'][0], s['size'][2]) / 2) for s in cfg['seats'] if s['kind'] == 'stone_seat']
    rocks += [(l['x'], l['z'], 0, 0.3) for l in cfg['lanterns'] if l['mount'] == 'stone']
    rocks += [(s['x'], s['z'], 0, s['s']) for s in cfg['stonesExposed']]
    sample = {'benches': [{'x': s['x'], 'z': s['z']} for s in cfg['seats'] if s['kind'] == 'sheltered_bench'], 'planters': [],
              'plants': [{'item': p['item'], 'x': p['x'], 'z': p['z'], 'scale': p.get('scale', 1)} for p in cfg['plants']
                         if p['item'].split('_')[0] in ('deodar', 'bluepine', 'chinar', 'cherry', 'poplar', 'willow')]}
    S, x0, z0, size = BOX['px'], BOX['x0'], BOX['z0'], BOX['size']
    # no 'garden' pad class: in a woodland garden the stones show only along the walking route (trail class), not
    # over the whole ground (the shared 'garden' preset paves a third of its area, as a formal courtyard garden would)
    ground, classes = build_masks(S, x0, z0, size, lambda x, z: 0.0, profiles, [], [], [{'points': wall}],
                                  rocks, sample, {'trees': []})
    out = os.path.join(ROOT, 'public', 'assets', 'textures', 'whispering-garden')
    os.makedirs(out, exist_ok=True)
    write_rgba8(os.path.join(out, 'ground.png'), S, S, ground)
    write_rgba8(os.path.join(out, 'classes.png'), S, S, classes)
    print('ground masks', S, 'px over', size, 'm at', (x0, z0))


if __name__ == '__main__':
    main()
