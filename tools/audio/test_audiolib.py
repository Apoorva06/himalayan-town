"""Fixture tests for the audio tools (A01.6, ADK-S5). Run: python -m unittest discover -s tools/audio"""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import audiolib as A  # noqa: E402
import synth  # noqa: E402

SR = A.SR


class Loudness(unittest.TestCase):
    def test_sine_reference(self):
        # BS.1770: a 997 Hz sine at 0.1 peak (mono) reads −23.0 LUFS; true peak −20 dBTP
        t = np.arange(5 * SR) / SR
        m = A.loudness_np((0.1 * np.sin(2 * np.pi * 997 * t))[:, None])
        self.assertAlmostEqual(m['integrated'], -23.0, delta=0.15)
        self.assertAlmostEqual(m['momentaryMax'], -23.0, delta=0.2)
        self.assertAlmostEqual(m['truePeak'], -20.0, delta=0.1)

    def test_gating_ignores_silence(self):
        t = np.arange(3 * SR) / SR
        x = np.concatenate([0.1 * np.sin(2 * np.pi * 997 * t), np.zeros(10 * SR)])[:, None]
        # the 10 s of silence is gated out; the blocks straddling the end of the tone still count (as in BS.1770)
        self.assertAlmostEqual(A.loudness_np(x)['integrated'], -23.0, delta=0.3)


class Loops(unittest.TestCase):
    def test_loop_is_seamless_and_wrap_padded(self):
        rng = np.random.default_rng(1)
        x = np.cumsum(rng.standard_normal((30 * SR, 1)), axis=0) * 1e-3  # brown noise: smooth, clicks would show
        x -= x.mean()
        y, ls, le = A.make_loop(x, 10, 5, xfade=2)
        a, b = int(round(ls * SR)), int(round(le * SR))
        loop = y[a:b, 0]
        steps = np.abs(np.diff(loop))
        self.assertLessEqual(abs(loop[-1] - loop[0]), np.percentile(steps, 99.9))
        # wrap padding: audio before loopStart equals the end of the loop, after loopEnd the start
        np.testing.assert_allclose(y[:a, 0], loop[-a:])
        np.testing.assert_allclose(y[b:, 0], loop[:len(y) - b])

    def test_calm_window_avoids_an_event(self):
        rng = np.random.default_rng(2)
        x = rng.standard_normal((40 * SR, 1)) * 0.01
        x[5 * SR:6 * SR] *= 30  # a loud event at 5–6 s
        s = A.calm_window(x, 10)
        self.assertTrue(s >= 6 or s + 10 <= 5)


class Slicing(unittest.TestCase):
    def test_finds_separate_hits(self):
        x = np.zeros((10 * SR, 1))
        rng = np.random.default_rng(3)
        for k in range(8):
            i = int((0.5 + k * 1.1) * SR)
            n = int(0.2 * SR)
            x[i:i + n, 0] = rng.standard_normal(n) * np.exp(-np.arange(n) / (0.03 * SR)) * (0.5 + 0.05 * k)
        cuts = A.slices(x, 8, 0.4)
        self.assertEqual(len(cuts), 8)
        for c in cuts:
            self.assertLess(len(c), 0.41 * SR)
            self.assertLess(abs(c[0, 0]), 1e-3)  # faded in


class Spectral(unittest.TestCase):
    def test_band_energy_for_a_tone(self):
        t = np.arange(SR) / SR
        b = A.band_energy(np.sin(2 * np.pi * 250 * t)[:, None])
        self.assertGreater(b['150-400'], 0.95)
        self.assertLess(b['>300'], 0.05)


class Synth(unittest.TestCase):
    def test_deterministic_and_bounded(self):
        for name in ('ui_confirm', 'discovery', 'lantern_glow'):
            a, b = synth.render(name), synth.render(name)
            np.testing.assert_array_equal(a, b)
            self.assertLessEqual(np.abs(a).max(), 0.51)


if __name__ == '__main__':
    unittest.main()
