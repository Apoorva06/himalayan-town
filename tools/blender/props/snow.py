"""Snow accumulation for the whole town: soft banks of snow swept or blown against wall bases.

A bank is one smooth mesh (no collapsed points, so it bakes cleanly): highest against the wall, easing down to
nothing at an irregular, wavy outer edge that slips just under the paving, and tapering away at both ends.
Use the town's snow material (library set 'snow'); give it a full lightmap weight so it bakes evenly.

Ground plane is (x, y), z up, metres.
"""
import math

import numpy as np

from props.common import mesh


def _wave(seed, scales=(0.9, 0.45, 0.2), amps=(0.5, 0.3, 0.2)):
    """A smooth 1D variation (a few sines with random phases; scales in metres), evaluated by _eval as 0..1."""
    rng = np.random.default_rng(seed)
    return [(rng.uniform(0, 2 * math.pi), s, a) for s, a in zip(scales, amps)]


def _eval(wave, s):
    return 0.5 + 0.5 * sum(a * math.sin(s / sc * 2 * math.pi * 0.35 + ph) for ph, sc, a in wave) / sum(a for _, _, a in wave)


def bank(name, a, b, inward, width, height, m, seed=0, step=0.1, across=9, base=0.012, sink=0.012):
    """Snow bank along a wall face from point a to point b (2D). `inward` points from the wall into the open.
    `width` and `height` are the typical reach from the wall and the depth against it (both vary along the bank)."""
    a, b, n = np.array(a, float), np.array(b, float), np.array(inward, float)
    n /= np.linalg.norm(n)
    length = float(np.linalg.norm(b - a))
    along = (b - a) / length
    rows = max(3, int(round(length / step)) + 1)
    w_wave, h_wave = _wave(seed), _wave(seed + 7, scales=(1.3, 0.6), amps=(0.7, 0.3))
    up = along[0] * n[1] - along[1] * n[0] > 0  # face winding that points the normals up
    verts, uvs, faces = [], [], []
    for i in range(rows):
        s = length * i / (rows - 1)
        end = math.sin(math.pi * i / (rows - 1)) ** 0.6  # taper at both ends
        reach = width * (0.55 + 0.6 * _eval(w_wave, s)) * (0.25 + 0.75 * end)
        depth = height * (0.55 + 0.6 * _eval(h_wave, s)) * end
        for j in range(across):
            t = j / (across - 1)
            out = -0.02 + t * (reach + 0.02)  # starts just inside the wall: no gap at the contact
            prof = (1 - t ** 2.5) ** 1.3       # a full, rounded mound: only its outer lip meets the paving
            z = base - sink * t + depth * prof
            p = a + along * s + n * out
            verts.append((p[0], p[1], z))
            uvs.append((s, out))
    for i in range(rows - 1):
        for j in range(across - 1):
            k = i * across + j
            f = (k, k + across, k + across + 1, k + 1)
            faces.append(f if up else f[::-1])
    return mesh(name, verts, faces, m, uvs, smooth=True)


def wall_banks(m, a, b, inward, seed, width=0.6, height=0.13, gap=(0.5, 1.1), piece=(1.4, 3.2)):
    """Several banks of varying length along one wall, with bare gaps between them (swept, wind-blown look)."""
    rng = np.random.default_rng(seed)
    a, b = np.array(a, float), np.array(b, float)
    total = float(np.linalg.norm(b - a))
    d = (b - a) / total
    out, s = [], rng.uniform(0.0, 0.4)
    k = 0
    while s < total - 0.6:
        ln = min(rng.uniform(*piece), total - s)
        out.append(bank('snow_bank', a + d * s, a + d * (s + ln), inward, width * rng.uniform(0.8, 1.15),
                        height * rng.uniform(0.75, 1.2), m, seed=seed * 31 + k))
        s += ln + rng.uniform(*gap)
        k += 1
    return out
