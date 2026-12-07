"""W01 terrain generator tests: python -m unittest discover -s tools/terrain -p "test_*.py"  (a few minutes: one full build per terrain variant)."""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import build_terrain as bt  # noqa: E402

ROOT = bt.ROOT


class Helpers(unittest.TestCase):
    def test_noise_is_repeatable_and_bounded(self):
        a = [bt.value_noise(x * 0.37, x * 0.11, 5) for x in range(200)]
        self.assertEqual(a, [bt.value_noise(x * 0.37, x * 0.11, 5) for x in range(200)])
        self.assertTrue(all(-0.5 <= v <= 0.5 for v in a))

    def test_pad_sdf(self):
        p = bt.Pad('t', 'house', 2.0, bt.rect_shape(10, 5, 6, 4, 30, 1.0))
        self.assertLess(p.sdf(10, 5), 0)
        self.assertGreater(p.sdf(30, 5), 0)
        for x, z, nx, nz in p.outline():
            self.assertAlmostEqual(p.sdf(x, z), 0, delta=0.05)

    def test_feature_blend(self):
        rules = {'wallThreshold': 0.85, 'wallBand': 0.45, 'bankMin': 3.0, 'bankSlope': 0.3}
        self.assertEqual(bt.apply_feature(5.0, 2.0, -0.1, True, rules)[0], 2.0)      # inside: the pad's level
        self.assertTrue(bt.apply_feature(5.0, 2.0, 0.2, True, rules)[1])             # big step: a wall
        self.assertFalse(bt.apply_feature(2.5, 2.0, 0.2, True, rules)[1])            # small step: a soft bank
        self.assertEqual(bt.apply_feature(2.5, 2.0, 5.0, True, rules)[0], 2.5)       # beyond the bank: untouched


class FullBuildA(unittest.TestCase):
    """Variant A (moderate). Variant B is the same class with another levels file."""
    TERRAIN = 'A'

    @classmethod
    def setUpClass(cls):
        cls.meta, cls.H = bt.build('suggested', write=False, log=lambda *_: None, terrain=cls.TERRAIN)
        with open(os.path.join(bt.CONFIG, 'terrain', f'{cls.TERRAIN}.json'), encoding='utf-8') as f:
            cls.saved = json.load(f)

    def test_regeneration_is_deterministic(self):
        """Building again from the same inputs gives byte-identical files to the ones committed."""
        self.assertEqual(self.meta['sha256'], self.saved['sha256'])

    def test_main_routes_within_step_free_limit(self):
        for p in self.meta['report']['paths']:
            if p['kind'] in ('street', 'main'):
                self.assertLessEqual(p['maxGrade'], 1 / 12 + 1e-3, p['name'])

    def test_buildings_on_their_pads(self):
        for b in self.meta['report']['buildings']:
            self.assertLessEqual(b['maxDeviation'], 0.05, b['id'])

    def test_no_wall_stones_in_the_stream_trench(self):
        """Walls stop at the stream's banks (the temple's base and every other wall)."""
        base = self.meta['stream']['base']
        self.assertTrue(base)
        for w in self.meta['walls']:
            for p in w['points']:
                self.assertGreater(p[2], -5, w['pad'])


class FullBuildB(FullBuildA):
    TERRAIN = 'B'


if __name__ == '__main__':
    unittest.main()
