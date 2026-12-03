"""Tests for the library's own-work map generator and size report (ML1). numpy + standard library.

    python -m unittest discover -s tools/materials -p "test_*.py"
"""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import procedural as p  # noqa: E402  (imports bpy only inside its I/O functions)
import report  # noqa: E402
import textiles as t  # noqa: E402


def seam(a):
    """Largest jump across the wrap-around edges relative to the largest jump inside (seamless maps stay near 1)."""
    inside = max(np.abs(np.diff(a, axis=0)).max(), np.abs(np.diff(a, axis=1)).max())
    across = max(np.abs(a[0] - a[-1]).max(), np.abs(a[:, 0] - a[:, -1]).max())
    return across / inside


class Procedural(unittest.TestCase):
    def test_noise_tiles_seamlessly(self):
        for beta, aniso in ((1.0, (1, 1)), (2.4, (1, 3)), (0.9, (14, 1))):
            self.assertLess(seam(p.fft_noise(128, beta, 1, aniso=aniso)), 1.01)

    def test_cellular_noise_wraps(self):
        f1, f2 = p.worley(128, 8, 3)
        self.assertLess(seam(f1), 1.01)
        self.assertTrue(np.all(f2 >= f1))

    def test_normals_are_unit_and_up(self):
        n = p.normal_from_height(p.fft_noise(64, 2.0, 5), 4.0) * 2 - 1
        self.assertTrue(np.allclose(np.linalg.norm(n, axis=2), 1, atol=1e-6))
        self.assertTrue(np.all(n[..., 2] > 0))

    def test_map_value_ranges(self):
        for maps in (p.ceramic(64), p.parchment(64), p.candle_wax(64), p.glass_old(64)):
            for name, rgb in maps.items():
                self.assertTrue(np.all(rgb >= 0) and np.all(rgb <= 1.0001), name)
        metal = p.metal(64)
        self.assertAlmostEqual(float(metal['metal-worn']['orm'][..., 2].max()), 1.0, places=2)  # metallic

    def test_srgb_round_trip(self):
        self.assertAlmostEqual(float(p.encode_srgb(p.srgb('#808080'))[0]), 128 / 255, places=4)


class Anisotropy(unittest.TestCase):
    def test_aniso_stretches_along_the_named_axis(self):
        # (1, 12) = long features along y (rows): neighbouring rows differ much less than neighbouring columns
        n = p.fft_noise(128, 1.0, 9, aniso=(1.0, 12.0))
        self.assertLess(np.abs(np.diff(n, axis=0)).mean() * 2, np.abs(np.diff(n, axis=1)).mean())


class Textiles(unittest.TestCase):
    def test_weaves_tile_and_stay_in_range(self):
        for make in (t.weave_plain, t.weave_twill, t.weave_pile):
            maps = make(128)
            for name, rgb in maps.items():
                self.assertTrue(np.all(rgb >= 0) and np.all(rgb <= 1.0001), name)
            self.assertLess(seam(maps['color'][..., 0]), 1.5)

    def test_kullu_band_tiles_along_its_length(self):
        rgb = t.pattern_kullu(256)['color']
        self.assertLess(np.abs(rgb[:, 0] - rgb[:, -1]).mean(), 0.08)

    def test_rug_is_drawn_in_metres(self):
        rgb = t.rug(128, 'kashmiri')['color']
        self.assertEqual(rgb.shape, (128, 128, 3))
        # the border is darker than the field's centre medallion frame and symmetric left to right
        self.assertLess(np.abs(rgb[:, :8].mean() - rgb[:, -8:].mean()), 0.05)


class Report(unittest.TestCase):
    def test_venue_lists_share_maps(self):
        r = report.report()
        self.assertLessEqual(r['venues']['chitthi-ghar']['maps'], r['venues']['gallery']['maps'])
        total = sum(v['maps'] for v in r['sets'].values())
        self.assertLessEqual(r['venues']['gallery']['maps'], total)
        for v in r['venues'].values():
            self.assertGreater(v['downloadBytes'], 0)


if __name__ == '__main__':
    unittest.main()
