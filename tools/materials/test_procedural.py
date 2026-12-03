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
