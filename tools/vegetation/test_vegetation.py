"""Tests for the vegetation generator (python -m unittest discover -s tools/vegetation -p "test_*.py")."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from archetypes import ARCHETYPES, shade  # noqa: E402
from build import params, resolve  # noqa: E402
from geom import Mesh, card, frames, tube  # noqa: E402
from glb import Builder, read_glb_json, write_png  # noqa: E402
from layout import CELLS, cell_rect  # noqa: E402

SPECIES = resolve(json.loads(Path(__file__).with_name('species.json').read_text(encoding='utf-8')))  # 'inherits' resolved (hero trees)


def make(sid, variant, lod=1):
    p = params(sid, SPECIES[sid], variant)
    plant = ARCHETYPES[p['archetype']](p, np.random.default_rng(p['seed']), lod)
    shade(plant)
    return p, plant


class Geometry(unittest.TestCase):
    def test_tube_counts_and_closed_seam(self):
        m = Mesh()
        tube(m, [[0, 0, 0], [0, 1, 0], [0.2, 2, 0]], [0.3, 0.2, 0.1], 6, lambda i: (0, 1, 1, 0), cap=True)
        p, n, uv, veg, idx = m.arrays()
        self.assertEqual(m.triangles(), 2 * 6 * 2 + 6)
        self.assertTrue(np.allclose(p[0], p[6], atol=1e-5))  # first and last ring vertex coincide (UV seam)
        self.assertTrue(np.allclose(np.linalg.norm(n, axis=1), 1, atol=1e-3))

    def test_frames_do_not_twist(self):
        t, n, b = frames(np.array([[0, 0, 0], [0, 1, 0], [0, 2, 0.1], [0, 3, 0.3]], dtype=float))
        self.assertTrue(np.all(np.abs(np.einsum('ij,ij->i', t, n)) < 1e-6))
        self.assertTrue(np.all(np.einsum('ij,ij->i', n[1:], n[:-1]) > 0.9))

    def test_card_uses_its_cell(self):
        m = Mesh()
        card(m, [0, 0, 0], [0.5, 0, 0], [0, 0, 1], cell_rect('pine'), (0, 1, 1, 1))
        u0, v0, u1, v1 = cell_rect('pine')
        uv = m.arrays()[2]
        self.assertAlmostEqual(float(uv[:, 0].min()), u0, places=5)
        self.assertAlmostEqual(float(uv[:, 1].max()), v1, places=5)

    def test_cells_inside_atlas_and_halves(self):
        for c in CELLS:
            r = cell_rect(c)
            self.assertTrue(0 < r[0] < r[2] < 1 and 0 < r[1] < r[3] < 1)
        left, right = cell_rect('petals:L'), cell_rect('petals:R')
        self.assertLess(left[2], right[0])


class Species(unittest.TestCase):
    def test_every_variant_builds_with_valid_data(self):
        for sid, sp in SPECIES.items():
            for variant in sp['variants']:
                with self.subTest(item=f'{sid}_{variant}'):
                    p, plant = make(sid, variant, lod=1)
                    self.assertTrue(any(not m.empty() for m in plant.meshes.values()))
                    for m in plant.meshes.values():
                        if m.empty():
                            continue
                        pos, n, uv, veg, idx = m.arrays()
                        self.assertTrue(np.isfinite(pos).all())
                        self.assertLess(int(idx.max()), len(pos))
                        self.assertGreaterEqual(float(pos[:, 1].min()), -2.0)  # roots and footings only just below ground

    def test_at_least_three_variants_per_species(self):
        for sid, sp in SPECIES.items():
            if sp['round'] == 0:  # hero specimens for landmarks (the square's Christmas fir and wishing cherry): one variant
                continue
            self.assertGreaterEqual(len(sp['variants']), 3, sid)

    def test_hero_trees_inherit_and_export_anchors(self):
        for sid, base in (('xmasfir', 'silverfir'), ('wishcherry', 'cherry')):
            self.assertEqual(SPECIES[sid]['archetype'], SPECIES[base]['archetype'])
            self.assertEqual(SPECIES[sid]['defaults']['bark_set'], SPECIES[base]['defaults']['bark_set'])
            _, plant = make(sid, 'hero', lod=0)
            self.assertGreater(len(plant.tips), 50)

    def test_deterministic(self):
        _, a = make('cherry', 'young')
        _, b = make('cherry', 'young')
        self.assertTrue(np.array_equal(a.meshes['foliage'].arrays()[0], b.meshes['foliage'].arrays()[0]))

    def test_snow_catch_lower_under_the_crown(self):
        _, plant = make('deodar', 'young', lod=1)
        pos, _, _, veg, _ = plant.meshes['bark-deodar'].arrays()
        trunk_low = veg[(np.hypot(pos[:, 0], pos[:, 2]) < 0.2) & (pos[:, 1] < 2.5), 1]
        self.assertLess(float(trunk_low.mean()), 255 * 0.25)

    def test_medium_version_is_lighter(self):
        for sid, variant in (('deodar', 'mature_a'), ('bluepine', 'mature'), ('silverfir', 'young'), ('cherry', 'mature')):
            t0 = sum(m.triangles() for m in make(sid, variant, 0)[1].meshes.values())
            t1 = sum(m.triangles() for m in make(sid, variant, 1)[1].meshes.values())
            self.assertLess(t1, t0 * 0.6, sid)


class Files(unittest.TestCase):
    def test_glb_round_trip(self):
        _, plant = make('cherry', 'young')
        b = Builder()
        b.add_node('cherry_young_lod1', [(k, m, k in plant.masked) for k, m in plant.meshes.items()], extras={'height': 3})
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / 't.glb'
            b.write(path)
            data = path.read_bytes()
            self.assertEqual(data[:4], b'glTF')
            j = read_glb_json(path)
            self.assertEqual(j['nodes'][0]['name'], 'cherry_young_lod1')
            prim = j['meshes'][0]['primitives'][0]
            self.assertIn('_VEG', prim['attributes'])
            foliage = [m for m in j['materials'] if m['name'] == 'foliage'][0]
            self.assertEqual(foliage['alphaMode'], 'MASK')

    def test_png_signature(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / 'x.png'
            write_png(path, np.zeros((4, 4, 4), np.uint8))
            self.assertEqual(path.read_bytes()[:8], b'\x89PNG\r\n\x1a\n')


if __name__ == '__main__':
    unittest.main()
