"""Kashmiri textiles drawn as textures: embroidered cushions and bolsters (crewel, aari), carpets (knotted, runner,
namda, gabba). Original designs inspired by the references in docs/visual-references/shared-assets (#13-#20) and
05-kashmiri-hall (#13 durbar carpet); nothing is copied from a photo.

Patterns are laid out in metres, so a long runner repeats its medallions instead of stretching one.
Images are sRGB values 0..1, rows bottom-up (Blender convention).
"""
import math

import numpy as np

from props.common import image_mat, mesh, noise2, place, rgb

PALETTES = {  # thread colours per style
    'crewel': ['b5542f', '737434', '4f6a80', 'c89a48', '8a2a2a', '9a6a7a'],
    'aari': ['efe4cc', 'd8a640', '3d6a8a', '5e8a4e', 'd96a5a', 'e9c4c0'],
    'pastel': ['f2d7d0', 'f4e9c8', 'b9dcc8', 'd8b04e', 'e8a0a8', 'ffffff'],
}


# ---------------------------------------------------------------- drawing primitives (vectorised masks)
def _stitch(mask, x, y, colour, img, pitch=0.004):
    """Fill a mask with thread colour and a chain-stitch ripple (pitch in the same units as x, y)."""
    ripple = 0.84 + 0.16 * np.abs(np.sin((x + y) / pitch * math.pi))
    img[mask] = rgb(colour)[None, :] * ripple[mask][:, None]
    # dark outline gives the raised-thread look
    edge = mask & ~(np.roll(mask, 1, 0) & np.roll(mask, -1, 0) & np.roll(mask, 1, 1) & np.roll(mask, -1, 1))
    img[edge] = img[edge] * 0.6


def _flower(lx, ly, size, petals=6):
    rho, phi = np.hypot(lx, ly) / size, np.arctan2(ly, lx)
    return rho < 0.55 + 0.45 * np.abs(np.cos(petals / 2 * phi)), rho < 0.28


def _leaf(lx, ly, length, width):
    """Lens-shaped leaf along +x from the origin."""
    t = lx / length
    return (t > 0) & (t < 1) & (np.abs(ly) < width * np.sin(np.clip(t, 0, 1) * math.pi))


def _boteh(lx, ly, size):
    """Paisley (boteh): a round head and a tapering tail curling up to one side. Returns (outline, inner)."""
    head = np.hypot(lx + 0.3 * size, ly) < 0.55 * size
    t = (lx + 0.1 * size) / (1.0 * size)
    curve = 0.45 * size * np.clip(t, 0, 1) ** 2
    width = 0.5 * size * np.clip(1 - t, 0, 1) ** 1.4
    tail = (t > 0) & (t < 1) & (np.abs(ly - curve) < width)
    inner = np.hypot(lx + 0.32 * size, ly) < 0.3 * size
    return head | tail, inner


def _rotate(x, y, cx, cy, a):
    dx, dy = x - cx, y - cy
    return dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a)


def _grid(w_m, d_m, px_per_m, max_px=2048):
    w, h = min(max_px, int(w_m * px_per_m)), min(max_px, int(d_m * px_per_m))
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    return (xx + 0.5) / w * w_m, (yy + 0.5) / h * d_m, w, h


# ---------------------------------------------------------------- cushions
CUSHION_STYLES = {  # name: (ground, thread palette, motif)
    'crewel_ivory': ('e9ddc3', 'crewel', 'flower'),
    'aari_crimson': ('8f1425', 'aari', 'boteh'),
    'aari_blue': ('3d5a80', 'pastel', 'vine'),
    'aari_wine': ('5a0d1b', 'aari', 'flower'),
}


def cushion_image(style, px=512, seed=0):
    """Top of a round floor cushion mapped over [-1, 1] (the side wraps the outer ring)."""
    ground, pal_name, motif = CUSHION_STYLES[style]
    pal = PALETTES[pal_name]
    yy, xx = np.mgrid[0:px, 0:px].astype(float)
    x, y = (xx + 0.5) / px * 2 - 1, (yy + 0.5) / px * 2 - 1
    r, th = np.hypot(x, y), np.arctan2(y, x)
    weave = 0.9 + 0.06 * np.sin(xx * 1.9) * np.sin(yy * 1.9) + 0.08 * noise2((px, px), 6, seed)
    img = rgb(ground)[None, None, :] * weave[..., None]
    # centre rosette
    outer, inner = _flower(x, y, 0.2, 8)
    _stitch(outer, x, y, pal[0], img, 0.02)
    _stitch(inner, x, y, pal[3], img, 0.02)
    # ring of six motifs
    for k in range(6):
        a = k * math.pi / 3 + math.pi / 6
        cx, cy = 0.5 * math.cos(a), 0.5 * math.sin(a)
        lx, ly = _rotate(x, y, cx, cy, a)
        if motif == 'boteh':
            outline, inner = _boteh(lx, ly, 0.17)
            _stitch(outline, x, y, pal[(k % 3) + 1], img, 0.02)
            _stitch(inner, x, y, pal[0], img, 0.02)
        elif motif == 'vine':
            for j, off in enumerate((-0.5, 0.5)):
                _stitch(_leaf(*_rotate(x, y, cx, cy, a + off + math.pi / 2), 0.2, 0.05), x, y, pal[2 + j], img, 0.02)
            o2, i2 = _flower(lx, ly, 0.1, 5)
            _stitch(o2, x, y, pal[4], img, 0.02)
            _stitch(i2, x, y, pal[1], img, 0.02)
        else:
            o2, i2 = _flower(lx, ly, 0.13, 5)
            _stitch(o2, x, y, pal[(k % 3) + 1], img, 0.02)
            _stitch(i2, x, y, pal[0], img, 0.02)
            _stitch(_leaf(*_rotate(x, y, cx, cy, a + 2.2), 0.16, 0.04), x, y, pal[1], img, 0.02)
    # a ring of small buds between the motifs, and sprigs scattered over the rest of the ground (aari and crewel
    # work covers most of the cloth)
    for k in range(12):
        a = k * math.pi / 6
        o2, i2 = _flower(*_rotate(x, y, 0.31 * math.cos(a), 0.31 * math.sin(a), a), 0.045, 5)
        _stitch(o2, x, y, pal[(k % 2) * 3 + 1], img, 0.02)
        _stitch(i2, x, y, pal[0], img, 0.02)
    for k in range(6):
        a = k * math.pi / 3
        for j, dr in enumerate((0.64, 0.68)):
            lx, ly = _rotate(x, y, dr * math.cos(a), dr * math.sin(a), a + (0.9 if j else -0.9))
            _stitch(_leaf(lx, ly, 0.1, 0.03), x, y, pal[1], img, 0.02)
        o2, i2 = _flower(x - 0.7 * math.cos(a), y - 0.7 * math.sin(a), 0.04, 5)
        _stitch(o2, x, y, pal[4], img, 0.02)
    # vine border near the edge of the top
    vine = (np.abs(r - (0.8 + 0.03 * np.sin(th * 14))) < 0.012) & (r < 0.9)
    _stitch(vine, x, y, pal[1], img, 0.02)
    for k in range(14):
        a = k * 2 * math.pi / 14 + 0.11
        lx, ly = _rotate(x, y, 0.83 * math.cos(a), 0.83 * math.sin(a), a + 1.2)
        _stitch(_leaf(lx, ly, 0.09, 0.025), x, y, pal[(k % 2) * 2], img, 0.02)
    return np.dstack([img, np.ones((px, px))])


def bolster_image(style, w=512, h=256, seed=0):
    """Wraps a bolster: u around, v along its length. Bands of aari/crewel work across the middle and ends."""
    ground, pal_name, _ = CUSHION_STYLES[style]
    pal = PALETTES[pal_name]
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    u, v = (xx + 0.5) / w, (yy + 0.5) / h
    img = rgb(ground)[None, None, :] * (0.9 + 0.1 * noise2((h, w), 8, seed))[..., None]
    for c in (0.5,):  # central vine band running round the bolster
        band = np.abs(v - c) < 0.12
        curve = c + 0.06 * np.sin(u * 2 * math.pi * 5)
        _stitch(band & (np.abs(v - curve) < 0.012), u, v, pal[1], img, 0.01)
        for k in range(10):
            cu = (k + 0.25) / 10
            cv = c + 0.06 * math.sin(cu * 2 * math.pi * 5)
            o, i = _flower((u - cu) * 2.0, v - cv, 0.05, 5)
            _stitch(o, u, v, pal[(k % 3) + 2] if len(pal) > 4 else pal[0], img, 0.01)
            _stitch(i, u, v, pal[0], img, 0.01)
    for c in (0.16, 0.84):  # end bands
        _stitch(np.abs(v - c) < 0.02, u, v, pal[3], img, 0.01)
        _stitch(np.abs(v - c - 0.035) < 0.008, u, v, pal[0], img, 0.01)
    return np.dstack([img, np.ones((h, w))])


_mats = {}


def cushion_mat(style):
    if style not in _mats:
        _mats[style] = image_mat(f'cushion_{style}', cushion_image(style, seed=len(_mats)), rough=0.92)
    return _mats[style]


def bolster_mat(style):
    key = 'b_' + style
    if key not in _mats:
        _mats[key] = image_mat(f'bolster_{style}', bolster_image(style, seed=len(_mats)), rough=0.92)
    return _mats[key]


def cushion(style, at, r, trim=None):
    """Round floor cushion (same shape as before) with its embroidered top; planar UVs from above."""
    prof = [(0, 0), (r * 0.8, 0), (r * 0.98, 0.035), (r, 0.07), (r * 0.9, 0.12), (r * 0.55, 0.14), (0.04, 0.125), (0, 0.12)]
    seg = 28
    verts, uvs, faces = [], [], []
    for rr, z in prof:
        for i in range(seg):
            a = 2 * math.pi * i / seg
            px, py = rr * math.cos(a), rr * math.sin(a)
            verts.append((px, py, z))
            uvs.append((0.5 + px / r / 2 * 0.98, 0.5 + py / r / 2 * 0.98))
    for j in range(len(prof) - 1):
        for i in range(seg):
            k = (i + 1) % seg
            faces.append((j * seg + i, j * seg + k, (j + 1) * seg + k, (j + 1) * seg + i))
    o = mesh('cushion', verts, faces, cushion_mat(style), uvs, smooth=True)
    o.data.validate()
    return place([o], at)


def bolster(style, at, length, r, rz=0.0):
    """Bolster lying along its local X (then turned by rz); u around, v along."""
    from props.common import lathe
    prof = [(0.0, -length / 2 - 0.03), (r * 0.55, -length / 2), (r, -length / 2 + 0.07), (r, length / 2 - 0.07), (r * 0.55, length / 2), (0.0, length / 2 + 0.03)]
    o = lathe('bolster', prof, bolster_mat(style), seg=20)
    o.rotation_euler = (0, math.pi / 2, 0)
    return place([o], at, rz)


# ---------------------------------------------------------------- carpets
def knotted_image(w_m, d_m, field, border, seed=0, px_per_m=220, runner=False):
    """Kashmiri knotted carpet: guard stripes, a main border with a meandering vine and flowers, a field of small
    repeating flowers, and a medallion (one in the middle, or repeated every ~1.3 m along a runner) with corner pieces."""
    x, y, w, h = _grid(w_m, d_m, px_per_m)
    rng = np.random.default_rng(seed)
    img = rgb(field)[None, None, :] * (0.9 + 0.1 * noise2((h, w), 30, seed))[..., None]
    gold, ivory, blue, green, rose = 'c8963e', 'e9ddc3', '2c4262', '4e6b3a', 'b8475a'
    edge = np.minimum(np.minimum(x, w_m - x), np.minimum(y, d_m - y))
    bw = min(0.22, 0.14 * min(w_m, d_m))  # border width
    # field: small four-petal flowers on a diagonal lattice, 0.16 m apart
    p = 0.16
    cx, cy = (x % p) - p / 2, (y % p) - p / 2
    shift = ((np.floor(x / p) + np.floor(y / p)) % 2) == 0
    o, i = _flower(cx, cy, 0.035, 4)
    img[o & shift & (edge > bw)] = rgb(gold)
    img[i & shift & (edge > bw)] = rgb(ivory)
    img[_flower(cx, cy, 0.02, 4)[0] & ~shift & (edge > bw)] = rgb(blue)
    # medallion(s)
    centres = [(w_m / 2, d_m / 2)]
    msize = 0.36 * min(w_m - 2 * bw, d_m - 2 * bw)
    if runner:
        n = max(1, round((max(w_m, d_m) - 2 * bw) / 1.3))
        long_x = w_m > d_m
        L = (w_m if long_x else d_m) - 2 * bw
        centres = [((bw + L * (k + 0.5) / n, d_m / 2) if long_x else (w_m / 2, bw + L * (k + 0.5) / n)) for k in range(n)]
        msize = 0.42 * (min(w_m, d_m) - 2 * bw)
    for mx, my in centres:
        dx, dy = (x - mx) / msize, (y - my) / msize
        rr, th = np.hypot(dx, dy), np.arctan2(dy, dx)
        lobed = rr < 0.75 + 0.25 * np.abs(np.cos(4 * th)) ** 2
        img[lobed] = rgb(blue)
        img[rr < 0.62 + 0.12 * np.abs(np.cos(8 * th))] = rgb(ivory)
        img[rr < 0.5] = rgb(field)
        star = rr < 0.32 * (0.6 + 0.4 * np.abs(np.cos(4 * th)))
        img[star] = rgb(gold)
        img[rr < 0.1] = rgb(rose)
        ring = np.abs(rr - (0.75 + 0.25 * np.abs(np.cos(4 * th)) ** 2)) < 0.03
        img[ring] = rgb(gold)
    # corner quarter-medallions (not on runners)
    if not runner:
        for kx in (0, w_m):
            for ky in (0, d_m):
                rr = np.hypot(x - kx, y - ky) / (0.55 * msize)
                inside = edge > bw
                img[(rr < 1) & inside] = rgb(blue)
                img[(np.abs(rr - 0.85) < 0.06) & inside] = rgb(gold)
    # borders: outer guard, main band with vine and flowers, inner guard
    img[edge < 0.025] = rgb(border)
    img[(edge > 0.025) & (edge < 0.035)] = rgb(gold)
    band = (edge > 0.035) & (edge < bw - 0.03)
    img[band] = rgb(border)
    along = np.where(np.minimum(x, w_m - x) < np.minimum(y, d_m - y), y, x)  # position along the nearest edge
    mid = 0.035 + (bw - 0.065) / 2
    vine = band & (np.abs(edge - (mid + 0.25 * (bw - 0.065) * np.sin(along / 0.12 * math.pi))) < 0.006)
    img[vine] = rgb(gold)
    q = 0.24
    lx = (along % q) - q / 2
    o, i = _flower(lx, edge - mid, 0.028, 5)
    img[band & o] = rgb(rose)
    img[band & i] = rgb(ivory)
    img[(edge > bw - 0.03) & (edge < bw - 0.02)] = rgb(gold)
    img[(edge > bw - 0.02) & (edge < bw)] = rgb(ivory)
    # wear and the knotted pile: a fine grain and a soft lighter path down the middle
    pile = 0.92 + 0.08 * np.sin(x * 2 * math.pi / 0.004) * np.sin(y * 2 * math.pi / 0.004)
    img *= pile[..., None]
    return np.dstack([np.clip(img, 0, 1), np.ones((h, w))])


def namda_image(w_m, d_m, seed=0, px_per_m=200):
    """Namda: felted wool (soft, mottled off-white) with bold aari chain-stitch flowers and leaves, as in #19."""
    x, y, w, h = _grid(w_m, d_m, px_per_m)
    rng = np.random.default_rng(seed)
    felt = 0.86 + 0.14 * noise2((h, w), 40, seed) + 0.04 * rng.random((h, w))
    img = rgb('d9cfbd')[None, None, :] * felt[..., None]
    pal = PALETTES['aari'][1:] + ['8f1425', '2c4262']
    edge = np.minimum(np.minimum(x, w_m - x), np.minimum(y, d_m - y))
    # border: a chain-stitch line and small flowers
    _stitch(np.abs(edge - 0.08) < 0.008, x, y, '2c4262', img, 0.006)
    _stitch(np.abs(edge - 0.1) < 0.004, x, y, '8f1425', img, 0.006)
    # large flowers with leafy stems spread over the field
    k = 0
    for fx in np.arange(0.36, w_m - 0.2, 0.5):
        for fy in np.arange(0.36, d_m - 0.2, 0.48):
            fx2, fy2 = fx + rng.uniform(-0.08, 0.08), fy + rng.uniform(-0.07, 0.07)
            size = rng.uniform(0.13, 0.19)
            # a curving stem with two buds, then the leaves and the big flower on top
            sa = rng.uniform(0, 2 * math.pi)
            sx_, sy_ = _rotate(x, y, fx2, fy2, sa)
            stem = (sx_ > 0) & (sx_ < size * 2.2) & (np.abs(sy_ - 0.25 * size * np.sin(sx_ / size * 2)) < 0.007)
            _stitch(stem, x, y, '4e6b3a', img, 0.006)
            for frac in (0.55, 1.0):
                bx_ = fx2 + math.cos(sa) * size * 2.2 * frac
                by_ = fy2 + math.sin(sa) * size * 2.2 * frac
                bo, bi = _flower(x - bx_, y - by_, size * 0.35, 5)
                _stitch(bo, x, y, pal[int(rng.integers(len(pal)))], img, 0.006)
            stem_a = rng.uniform(0, 2 * math.pi)
            for side in (-1, 1):
                lx, ly = _rotate(x, y, fx2, fy2, stem_a + side * 0.7)
                _stitch(_leaf(lx - size * 0.8, ly, size * 1.4, size * 0.35), x, y, '5e8a4e', img, 0.006)
            o, i = _flower(*_rotate(x, y, fx2, fy2, stem_a), size, rng.choice([5, 6, 8]))
            _stitch(o, x, y, pal[k % len(pal)], img, 0.006)
            _stitch(i, x, y, pal[(k + 3) % len(pal)], img, 0.006)
            k += 1
    return np.dstack([np.clip(img, 0, 1), np.ones((h, w))])


def gabba_image(w_m, d_m, seed=0, px_per_m=200):
    """Gabba: patchwork of dyed wool blankets in blocks, with appliqué shapes and chain-stitch outlines."""
    x, y, w, h = _grid(w_m, d_m, px_per_m)
    rng = np.random.default_rng(seed)
    colours = ['2c4262', '8f1425', 'c8963e', '4e6b3a', '5a0d1b', '3d5a80']
    img = np.zeros((h, w, 3))
    bx, by = 0.48, 0.44
    ix, iy = np.floor(x / bx).astype(int), np.floor(y / by).astype(int)
    pick = (ix * 7 + iy * 3 + seed) % len(colours)
    for k, c in enumerate(colours):
        img[pick == k] = rgb(c)
    img *= (0.88 + 0.12 * noise2((h, w), 30, seed))[..., None]
    lx, ly = (x % bx) - bx / 2, (y % by) - by / 2
    # appliqué: a contrasting lozenge or flower in each block
    loz = (np.abs(lx) / 0.15 + np.abs(ly) / 0.13) < 1
    inner = (np.abs(lx) / 0.08 + np.abs(ly) / 0.07) < 1
    img[loz] = rgb('e9ddc3') * (0.9 + 0.1 * noise2((h, w), 20, seed + 1))[loz][:, None]
    img[inner] = np.array([rgb(colours[(k + 2) % len(colours)]) for k in pick[inner]])
    # chain-stitch seams between blocks and round each appliqué
    seam = (np.abs(lx) > bx / 2 - 0.012) | (np.abs(ly) > by / 2 - 0.012)
    _stitch(seam, x, y, 'efe4cc', img, 0.006)
    _stitch(np.abs(np.abs(lx) / 0.15 + np.abs(ly) / 0.13 - 1) < 0.05, x, y, 'd8a640', img, 0.006)
    edge = np.minimum(np.minimum(x, w_m - x), np.minimum(y, d_m - y))
    img[edge < 0.04] = rgb('33190d')
    return np.dstack([np.clip(img, 0, 1), np.ones((h, w))])


def carpet_image(kind, w_m, d_m, field='8f1425', border='33190d', seed=0):
    if kind == 'namda':
        return namda_image(w_m, d_m, seed)
    if kind == 'gabba':
        return gabba_image(w_m, d_m, seed)
    return knotted_image(w_m, d_m, field, border, seed, runner=(kind == 'runner'))
