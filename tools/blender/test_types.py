"""Tests for the house types (V03b, ASSET-06 support). System Python, no Blender:

    python -m unittest discover -s tools/blender -p "test_*.py"
"""
import hashlib
import json
import os
import sys
import unittest

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from kathkuni.cottage import Cottage  # noqa: E402
from kathkuni.farmhouse import Farmhouse  # noqa: E402
from kathkuni.granary import Granary  # noqa: E402
from kathkuni.house import House  # noqa: E402
from kathkuni.params import from_dict  # noqa: E402
from kathkuni.tower import Tower  # noqa: E402
from kathkuni.uv import mesh_uvs, stretch  # noqa: E402
from test_uv import off_plane  # noqa: E402

TYPES = {'house': House, 'cottage': Cottage, 'farmhouse': Farmhouse, 'granary': Granary, 'tower': Tower}
# geometry hash of the gallery house (seed 7). The V03b split kept it byte-identical to V03 (LOD0 'bcce02ca53cb2daa',
# lod 1 '3d583c6f60a2e383'); the slope-ready foundation skirt (user request, 2 Dec 2026) changed it on purpose to:
HOUSE_V03 = {0: '5093d8bfd32bb90c', 1: '860e28ca6625ada4'}
# provisional LOD0 triangle ceilings (the size budgets of V03b.9 are checked on the compressed files)
MAX_TRIANGLES = {'house': 25000, 'cottage': 20000, 'farmhouse': 40000, 'granary': 9000, 'tower': 42000}


def geometry_hash(builder):
    return hashlib.sha256(repr(sorted(builder.parts.items())).encode()).hexdigest()[:16]


def triangles(builder):
    return sum(len(face) - 2 for _, faces in builder.parts.values() for face in faces)


def configs():
    out = {}
    for name in ('buildings.json', 'variations.json'):
        with open(os.path.join(HERE, name), encoding='utf-8') as handle:
            out.update(json.load(handle))
    return out


class TypesTest(unittest.TestCase):
    def test_gallery_house_geometry_pinned(self):
        for lod, expected in HOUSE_V03.items():
            builder, _ = House(from_dict({'seed': 7}), lod).build()
            self.assertEqual(geometry_hash(builder), expected)

    def test_every_variant_is_deterministic_and_within_budget(self):
        for name, data in configs().items():
            params = from_dict(data)
            first, anchors = TYPES[params.type](params, 0).build()
            second, _ = TYPES[params.type](params, 0).build()
            self.assertEqual(geometry_hash(first), geometry_hash(second), name)
            self.assertLessEqual(triangles(first), MAX_TRIANGLES[params.type], name)
            self.assertIn('DOOR_01', anchors, name)
            lowest = min(v[2] for verts, _ in first.parts.values() for v in verts)
            # slope-ready: the foundation skirt reaches 1.5 m below the ground line (deeper under terraces 6.4 m down a slope)
            self.assertLessEqual(lowest, -1.49, f'{name}: no foundation skirt below the ground line')
            self.assertGreaterEqual(lowest, -1.5 - 6.5 * params.garden_slope - 0.01, f'{name}: geometry deeper than its footing')

    def test_print_hashes(self):
        rows = []
        for name, data in configs().items():
            params = from_dict(data)
            builder, _ = TYPES[params.type](params, 0).build()
            rows.append(f'{name} {geometry_hash(builder)} {triangles(builder)} tris')
        print('\n' + '\n'.join(rows))

    def test_seeds_differ(self):
        """No two neighbours alike: different seeds (with variation on) give different sizes."""
        for kind in ('cottage', 'farmhouse', 'granary', 'tower'):
            a = TYPES[kind](from_dict({'type': kind, 'seed': 1, 'vary': True}), 0)
            b = TYPES[kind](from_dict({'type': kind, 'seed': 2, 'vary': True}), 0)
            self.assertNotEqual((a.hw, a.hd, a.eave), (b.hw, b.hd, b.eave), kind)

    def test_uvs_unstretched_on_flat_faces(self):
        for kind in ('cottage', 'farmhouse', 'granary', 'tower'):
            builder, _ = TYPES[kind](from_dict({'type': kind, 'seed': 3, 'roof_covering': 'shingle'}), 0).build()
            flat, bumpy = 0.0, 0.0
            for material, (verts, faces) in builder.parts.items():
                if material == 'hay':  # box-projected on purpose (kathkuni/uv.py BOX)
                    continue
                for face, uvs in zip(faces, mesh_uvs(verts, faces, material)):
                    points = [verts[i] for i in face]
                    worst = max([0.0] + [abs(r - 1.0) for r in stretch(points, uvs)])
                    if off_plane(points) <= 0.002:
                        flat = max(flat, worst)
                    else:
                        bumpy = max(bumpy, worst)
            print(f'\n{kind}: flat faces worst stretch {flat:.2%}, uneven stones worst {bumpy:.1%}')
            self.assertLess(flat, 0.01, kind)
            # uneven stones: depth along an edge cannot appear in a flat texture; the worst are 2-4 cm split stones
            self.assertLess(bumpy, 0.4, kind)

    def test_bad_parameters_are_rejected(self):
        with self.assertRaises(ValueError):
            from_dict({'type': 'palace'})
        with self.assertRaises(ValueError):
            from_dict({'type': 'cottage', 'roof_covering': 'tin'})
        with self.assertRaises(ValueError):
            from_dict({'type': 'tower', 'gallery_sides': ['front', 'front']})
        with self.assertRaises(ValueError):
            Farmhouse(from_dict({'type': 'farmhouse', 'gallery_sides': ['left']}), 0)
        with self.assertRaises(ValueError):
            Tower(from_dict({'type': 'tower', 'storeys': 6}), 0)


if __name__ == '__main__':
    unittest.main()
