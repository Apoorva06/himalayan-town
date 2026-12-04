"""Paint the shared vegetation atlas (own work): needle sprays, blossom, twigs, berries, leaves, fern, grass, moss,
litter. numpy + standard library; fixed seeds, so the picture is reproducible.

    python tools/vegetation/atlas.py            # PNG + KTX2 (ETC1S with alpha) + a dark-background preview

Writes public/assets/textures/vegetation-atlas/vegetation-atlas_color_2048.ktx2 (shipped), the source PNG in
assets-src/textures/vegetation-atlas/ and assets-src/textures/vegetation-atlas-preview.png. Cells: layout.py (attachment point at the top middle of each cell).
Colours are sRGB, straight alpha; transparent pixels carry the nearby colour (dilated) so mipmaps keep no dark fringes.
Each painter draws from the reference study (docs/visual-references/trees, flowers), by hand-tuned rules, not by tracing.
"""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from glb import write_png  # noqa: E402
from layout import CELLS, GRID, SIZE  # noqa: E402

PROJECT = Path(__file__).resolve().parents[2]
OUT = PROJECT / 'public' / 'assets' / 'textures' / 'vegetation-atlas'
C = SIZE // GRID  # 512


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


class Canvas:
    """Painting surface. Strokes are queued and drawn in vectorised batches (two layers: 0 = twigs underneath,
    1 = needles/blades on top; order inside a layer does not matter). Shapes are drawn at once, after the queue."""

    def __init__(self, n=C):
        self.n = n
        self.rgb = np.zeros((n, n, 3))
        self.a = np.zeros((n, n))
        self.queue = {0: [], 1: []}

    def _blend(self, y0, y1, x0, x1, cov, col):
        if cov.size == 0:
            return
        rgb, a = self.rgb[y0:y1, x0:x1], self.a[y0:y1, x0:x1]
        c = cov[..., None]
        rgb[:] = rgb * (1 - c) + np.asarray(col) * c
        a[:] = a + cov * (1 - a)

    def seg(self, p0, p1, w0, w1, col, alpha=1.0, shade=0.0, layer=1):
        """Queue a tapered anti-aliased stroke from p0 to p1 (x, y pixels), widths w0..w1. shade darkens towards the start."""
        self.queue[layer].append((p0[0], p0[1], p1[0], p1[1], w0, w1, col[0], col[1], col[2], alpha, shade))

    def flush(self):
        for layer in (0, 1):
            q = np.array(self.queue[layer], dtype=np.float64).reshape(-1, 11)
            self.queue[layer] = []
            if len(q):
                ext = np.maximum(np.abs(q[:, 2] - q[:, 0]), np.abs(q[:, 3] - q[:, 1])) + np.maximum(q[:, 4], q[:, 5]) + 3
                for size in (16, 32, 64, 128, 256, 600):  # group strokes by size so each batch uses a small grid
                    sel = (ext <= size) & (ext > size / 2 if size > 16 else True)
                    for chunk in range(0, int(sel.sum()), max(1, 3_000_000 // (size * size))):
                        self._draw(q[sel][chunk:chunk + max(1, 3_000_000 // (size * size))], size)

    def _draw(self, q, s):
        x0, y0, x1, y1, w0, w1 = (q[:, i][:, None, None] for i in range(6))
        col, alpha, shade = q[:, 6:9], q[:, 9][:, None, None], q[:, 10][:, None, None]
        r = np.maximum(w0, w1) / 2 + 1
        bx = np.floor(np.minimum(x0, x1) - r).astype(np.int64)
        by = np.floor(np.minimum(y0, y1) - r).astype(np.int64)
        oy, ox = np.mgrid[0:s, 0:s]
        X, Y = bx + ox + 0.5, by + oy + 0.5
        dx, dy = x1 - x0, y1 - y0
        ll = np.maximum(dx * dx + dy * dy, 1e-9)
        t = np.clip(((X - x0) * dx + (Y - y0) * dy) / ll, 0, 1)
        d = np.hypot(X - (x0 + t * dx), Y - (y0 + t * dy))
        cov = np.clip((w0 + (w1 - w0) * t) / 2 + 0.5 - d, 0, 1) * alpha
        dark = 1 - shade * (1 - t)
        xi, yi = (bx + ox).astype(np.int64), (by + oy).astype(np.int64)
        ok = (xi >= 0) & (xi < self.n) & (yi >= 0) & (yi < self.n) & (cov > 0)
        idx = (yi * self.n + xi)[ok]
        c = cov[ok]
        m = self.n * self.n
        wsum = np.bincount(idx, c, m)
        logt = np.bincount(idx, np.log1p(-np.minimum(c, 0.995)), m)
        cols = [np.bincount(idx, (cov * col[:, k][:, None, None] * dark)[ok], m) for k in range(3)]
        ab = (1 - np.exp(logt)).reshape(self.n, self.n)
        cb = np.stack(cols, axis=1) / np.maximum(wsum, 1e-9)[:, None]
        cb = cb.reshape(self.n, self.n, 3)
        self.rgb = self.rgb * (1 - ab[..., None]) + cb * ab[..., None]
        self.a = self.a + ab * (1 - self.a)

    def curve(self, pts, w0, w1, col, alpha=1.0, shade=0.0, layer=1):
        n = len(pts) - 1
        for i in range(n):
            self.seg(pts[i], pts[i + 1], w0 + (w1 - w0) * i / n, w0 + (w1 - w0) * (i + 1) / n, col, alpha, shade if i == 0 else 0, layer)

    def shape(self, cx, cy, radius, fn, col, alpha=1.0, rot=0.0, centre_col=None, centre_frac=0.0):
        """Filled polar shape r(theta) = radius * fn(theta) (petal flowers, leaves, berries)."""
        self.flush()
        r = radius * 1.6 + 1
        bx0, bx1 = int(max(0, cx - r)), int(min(self.n, cx + r + 1))
        by0, by1 = int(max(0, cy - r)), int(min(self.n, cy + r + 1))
        if bx0 >= bx1 or by0 >= by1:
            return
        yy, xx = np.mgrid[by0:by1, bx0:bx1] + 0.5
        th = np.arctan2(yy - cy, xx - cx) - rot
        d = np.hypot(xx - cx, yy - cy)
        edge = radius * fn(th)
        cov = np.clip(edge - d + 0.5, 0, 1) * alpha
        colour = np.broadcast_to(np.asarray(col, dtype=float), (by1 - by0, bx1 - bx0, 3)).copy()
        if centre_col is not None:
            k = np.clip(1 - d / np.maximum(1e-6, edge * centre_frac), 0, 1)[..., None]
            colour = colour * (1 - k) + np.asarray(centre_col) * k
        colour *= (0.82 + 0.18 * np.clip(d / np.maximum(edge, 1e-6), 0, 1))[..., None]  # a little depth in each shape
        self._blend(by0, by1, bx0, bx1, cov, colour)


def vary(col, rng, amt=0.08):
    return np.clip(col * (1 + rng.uniform(-amt, amt)) + rng.uniform(-amt / 3, amt / 3, 3), 0, 1)


def bezier(p0, p1, p2, n=6):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * np.array(p0) + 2 * (1 - t) * t * np.array(p1) + t * t * np.array(p2)


def branchy(cv, rng, start, angle, length, width, col, depth, spread=0.9, side_len=0.55, sides=7, leaf=None, zig=0.0):
    """Main twig with alternating side twigs (recursive). leaf(x, y, direction, depth) decorates every twig."""
    pts = [np.array(start, dtype=float)]
    a = angle
    steps = 6
    for i in range(steps):
        a += rng.normal(0, 0.06) + (zig * (1 if i % 2 else -1))
        pts.append(pts[-1] + np.array([math.cos(a), math.sin(a)]) * length / steps)
    cv.curve(pts, width, width * 0.35, col, layer=0)
    if leaf:
        for i, p in enumerate(pts[1:], 1):
            leaf(p[0], p[1], a, depth, i / steps)
    if depth <= 0:
        return
    for k in range(sides):
        f = 0.12 + 0.8 * (k + rng.random() * 0.6) / sides
        i = min(steps - 1, int(f * steps))
        at = pts[i] + (pts[i + 1] - pts[i]) * (f * steps - i)
        sgn = 1 if k % 2 else -1
        branchy(cv, rng, at, a + sgn * spread * rng.uniform(0.75, 1.15), length * side_len * (1.1 - 0.6 * f), width * 0.6, col, depth - 1,
                spread, side_len, max(2, sides - 3), leaf, zig)


# ---------------------------------------------------------------- painters

def deodar(cv, rng):
    """Deodar spray seen from above: a tapering frond of twigs set with short-shoot rosettes of stiff needles, deep
    blue-green to grey-green with silvery new growth at the tips; feathered, soft edges (no hard pad outline)."""
    cols = [hexc('#1c352d'), hexc('#2c4a40'), hexc('#3e5d53'), hexc('#5b766c'), hexc('#7f978f')]
    twig = hexc('#3e3026')

    def rosettes(x, y, a, depth, f):
        # fewer, smaller rosettes towards the tip and the outer twigs: the spray thins out softly
        for _ in range(3 if depth >= 2 else 2):
            if rng.random() < 0.25 * f:
                continue
            cx, cy = x + rng.normal(0, 7), y + rng.normal(0, 7)
            n = rng.integers(12, 20)
            tip = f > 0.7 or depth == 0
            for j in range(n):
                th = rng.uniform(0, 2 * math.pi)
                ln = rng.uniform(7, 15) * (0.85 if tip else 1.0)
                k = min(4, int(rng.random() ** 0.8 * 4.6) + (1 if tip and rng.random() < 0.35 else 0))
                cv.seg((cx, cy), (cx + math.cos(th) * ln, cy + math.sin(th) * ln * 0.85), 1.6, 0.6, vary(cols[k], rng, 0.07), shade=0.45)

    branchy(cv, rng, (256, 4), math.pi / 2, 480, 6, twig, 2, spread=0.75, side_len=0.42, sides=11, leaf=rosettes, zig=0.04)


def fir(cv, rng):
    """Silver fir spray: pinnate twigs with dense, flattened, two-ranked needles, very dark green, a few paler tips."""
    dark, mid, tip = hexc('#0f1c15'), hexc('#18291f'), hexc('#2b4434')
    twig = hexc('#4a3c2e')

    def ranks(x, y, a, depth, f):
        for s in (-1, 1):
            for j in range(6):
                along = rng.uniform(-30, 30)
                bx, by = x + math.cos(a) * along, y + math.sin(a) * along
                th = a + s * rng.uniform(1.0, 1.5)
                ln = rng.uniform(14, 24) * (1.0 - 0.3 * f)
                col = vary(tip if (f > 0.8 and rng.random() < 0.4) else dark if rng.random() < 0.6 else mid, rng, 0.08)
                cv.seg((bx, by), (bx + math.cos(th) * ln, by + math.sin(th) * ln), 2.6, 1.1, col, shade=0.3)

    branchy(cv, rng, (256, 4), math.pi / 2, 480, 6, twig, 2, spread=0.85, side_len=0.5, sides=10, leaf=ranks)


def pine(cv, rng):
    """Blue pine tuft: a short twig end with fascicles of five long, fine, soft grey-blue needles that hang and splay a
    little, longest in the middle (a horse-tail shape), paler towards the tips."""
    cols = [hexc('#4f6866'), hexc('#6c8786'), hexc('#90a8a6'), hexc('#b2c3c0')]
    twig = hexc('#5e4c3c')
    tw = bezier((256, 2), (260, 40), (254, 90), 6)
    cv.curve(tw, 8, 5, twig)
    for k in range(150):
        f = rng.random() ** 0.6
        base = tw[min(len(tw) - 1, int(f * (len(tw) - 1)))] + rng.normal(0, 3, 2)
        spread = rng.normal(0, 0.45)
        for j in range(5):
            ln = rng.uniform(300, 470) * (1 - 0.3 * abs(spread))
            dx = (spread + rng.normal(0, 0.12)) * ln * 0.4
            p = bezier(base, base + np.array([dx * 0.8, ln * 0.3]), base + np.array([dx + rng.normal(0, 14), ln]), 8)
            cv.curve(p, 1.5, 0.7, vary(cols[min(3, int(rng.random() * 3.4))], rng, 0.05), alpha=0.95, shade=0.35)


def blossom_flower(cv, rng, x, y, size, pale, deep, centre):
    petals = 5
    rot = rng.uniform(0, 2 * math.pi)
    col = pale * (1 - rng.random() * 0.6) + deep * rng.random() * 0.6
    cv.shape(x, y, size, lambda th: 0.62 + 0.38 * np.abs(np.cos(th * petals / 2)) ** 0.6, col, rot=rot, centre_col=centre, centre_frac=0.35)
    for _ in range(4 if size < 10 else 6):  # stamens
        a = rng.uniform(0, 2 * math.pi)
        cv.seg((x, y), (x + math.cos(a) * size * 0.45, y + math.sin(a) * size * 0.45), 1.0, 1.0, hexc('#f3dfa0'), alpha=0.8)


def cherry(cv, rng):
    """Prunus cerasoides in flower: dark glossy twig, clusters of 2-4 five-petalled flowers, pale to deep pink, red calyx."""
    pale, deep, centre = hexc('#f6d2da'), hexc('#d7708e'), hexc('#a8304f')
    twig = hexc('#3a221d')
    flowers = []

    def clusters(x, y, a, depth, f):
        for _ in range(2):
            if rng.random() < 0.7:
                flowers.append((x + rng.normal(0, 9), y + rng.normal(0, 9), depth))

    branchy(cv, rng, (256, 4), math.pi / 2, 400, 9, twig, 2, spread=0.7, side_len=0.5, sides=6, leaf=clusters, zig=0.1)
    for x, y, depth in flowers:  # umbels of 3-7 small florets on short red pedicels, some still in bud
        for _ in range(rng.integers(3, 8)):
            fx, fy = x + rng.normal(0, 10), y + rng.normal(0, 10)
            cv.seg((x, y), (fx, fy), 1.2, 0.9, hexc('#7a2c30'))
            if rng.random() < 0.22:
                cv.shape(fx, fy, rng.uniform(3, 4.5), lambda th: 0.8 + 0.2 * np.cos(th), hexc('#c8506e'))
            else:
                blossom_flower(cv, rng, fx, fy, rng.uniform(6, 9), pale, deep, centre)


def twig(cv, rng):
    """Fine bare winter twigs, grey-brown, with small buds."""
    col = hexc('#4e4038')

    def buds(x, y, a, depth, f):
        if depth == 0 and rng.random() < 0.5:
            cv.shape(x, y, 3, lambda th: 0.7 + 0.3 * np.cos(th), hexc('#5d3c2e'))

    branchy(cv, rng, (256, 4), math.pi / 2, 480, 8, col, 3, spread=0.6, side_len=0.6, sides=6, leaf=buds, zig=0.1)


def willow(cv, rng):
    """Bare willow: long, thin, olive-gold twigs hanging straight down from the top."""
    cols = [hexc('#9b8a3e'), hexc('#b6a24c'), hexc('#7d6e34'), hexc('#c4b060')]
    for k in range(26):
        x = 256 + rng.normal(0, 60)
        sway = rng.normal(0, 30)
        ln = rng.uniform(380, 505)
        p = bezier((256 + rng.normal(0, 10), 2), (x, ln * 0.3), (x + sway, ln), 8)
        col = vary(cols[rng.integers(0, 4)], rng, 0.08)
        cv.curve(p, 3.2, 1.5, col)
        for t in np.linspace(0.15, 0.95, 7):  # buds along the twig
            q = p[int(t * (len(p) - 1))]
            cv.shape(q[0] + 1.5, q[1], 2.0, lambda th: 1.0, col * 0.7)


def viburnum(cv, rng):
    """Viburnum grandiflorum: dense rounded clusters of tubular pink-white flowers on a bare twig, deep pink buds."""
    twig_col = hexc('#4a3a32')
    tw = bezier((256, 2), (270, 140), (250, 300), 7)
    cv.curve(tw, 10, 6, twig_col)
    for cx, cy, r in ((250, 330, 95), (180, 200, 60), (330, 230, 55)):
        if cx != 250:
            cv.curve(bezier(tw[3], ((tw[3][0] + cx) / 2, tw[3][1] + 10), (cx, cy), 4), 6, 4, twig_col)
        for _ in range(int(r * 0.9)):
            a, d = rng.uniform(0, 2 * math.pi), r * math.sqrt(rng.random())
            x, y = cx + math.cos(a) * d, cy + math.sin(a) * d * 0.8
            if rng.random() < 0.3:
                cv.shape(x, y, rng.uniform(5, 7), lambda th: 0.75 + 0.25 * np.cos(th), hexc('#c4587e'))
            else:
                col = hexc('#f7e4ea') * (1 - rng.random() * 0.3) + hexc('#e39ab6') * rng.random() * 0.3
                cv.shape(x, y, rng.uniform(8, 12), lambda th: 0.7 + 0.3 * np.abs(np.cos(th * 2.5)), col, rot=rng.uniform(0, 6), centre_col=hexc('#d0789a'), centre_frac=0.3)


def leafy(cv, rng, twig_col, leaf_cols, leaf_len, leaf_w, sides, fruit=None, flower=None, depth=2, length=460, spread=0.9):
    """Twig with alternating simple leaves (lanceolate when leaf_w is small), optional fruits and flowers."""
    def leaves(x, y, a, d, f):
        for s in (-1, 1):
            if rng.random() < 0.85:
                th = a + s * rng.uniform(0.6, 1.1)
                ln = leaf_len * rng.uniform(0.75, 1.2)
                cx, cy = x + math.cos(th) * ln * 0.5, y + math.sin(th) * ln * 0.5
                col = vary(leaf_cols[rng.integers(0, len(leaf_cols))], rng, 0.1)
                cv.shape(cx, cy, ln / 2, lambda t: 1 / np.sqrt(np.cos(t) ** 2 + (np.sin(t) / leaf_w) ** 2), col, rot=th)
                cv.seg((cx - math.cos(th) * ln * 0.45, cy - math.sin(th) * ln * 0.45), (cx + math.cos(th) * ln * 0.4, cy + math.sin(th) * ln * 0.4),
                       1.0, 0.6, col * 0.75, alpha=0.6)
        if fruit and rng.random() < 0.55:
            fruit(x + rng.normal(0, 8), y + rng.normal(0, 8))
        if flower and rng.random() < 0.45:
            flower(x + rng.normal(0, 10), y + rng.normal(0, 10))

    branchy(cv, rng, (256, 4), math.pi / 2, length, 6, twig_col, depth, spread=spread, side_len=0.55, sides=sides, leaf=leaves)


def cotoneaster(cv, rng):
    def berry(x, y):
        for _ in range(rng.integers(1, 4)):
            bx, by = x + rng.normal(0, 7), y + rng.normal(0, 7)
            cv.shape(bx, by, rng.uniform(6, 8), lambda th: 1.0, vary(hexc('#b4231d'), rng, 0.1), centre_col=hexc('#e85a40'), centre_frac=0.25)
    leafy(cv, rng, hexc('#4a3a30'), [hexc('#2b4527'), hexc('#3a5a30'), hexc('#24381f')], 16, 0.55, 8, fruit=lambda x, y: berry(x, y) if rng.random() < 0.4 else None, depth=2)


def rosehip(cv, rng):
    """Bare rose cane with thorns and oval red-orange hips crowned by dry sepals."""
    cane = hexc('#5a3a2c')

    def hips(x, y, a, depth, f):
        if rng.random() < 0.25:  # thorn
            th = a + (1 if rng.random() < 0.5 else -1) * 1.2
            cv.seg((x, y), (x + math.cos(th) * 8, y + math.sin(th) * 8), 3, 0.5, hexc('#7a5a40'))
        if depth == 0 and rng.random() < 0.6:
            hx, hy = x + rng.normal(0, 10), y + rng.normal(0, 10) + 14
            cv.seg((x, y), (hx, hy - 10), 1.8, 1.6, cane)
            cv.shape(hx, hy, rng.uniform(10, 13), lambda th: 0.75 + 0.25 * np.abs(np.sin(th)), vary(hexc('#b8321c'), rng, 0.1),
                     rot=0, centre_col=hexc('#e86a3a'), centre_frac=0.3)
            for k in range(4):
                s = rng.uniform(0, math.pi)
                cv.seg((hx, hy + 9), (hx + math.cos(s) * 8, hy + 12 + math.sin(s) * 5), 1.4, 0.8, hexc('#3a2a20'))

    branchy(cv, rng, (256, 4), math.pi / 2, 480, 8, cane, 2, spread=0.7, side_len=0.55, sides=6, leaf=hips, zig=0.08)


def harsingar(cv, rng):
    def flower(x, y):
        cv.seg((x, y), (x, y + 10), 3, 2.5, hexc('#f07a12'))  # orange tube
        cv.shape(x, y, rng.uniform(10, 13), lambda th: 0.55 + 0.45 * np.abs(np.cos(th * 3.5)), hexc('#fbf8f0'), rot=rng.uniform(0, 6),
                 centre_col=hexc('#f59a2a'), centre_frac=0.25)
    leafy(cv, rng, hexc('#5a4a38'), [hexc('#3a5528'), hexc('#4a6430'), hexc('#2f4622')], 56, 0.45, 5, flower=flower, depth=1, spread=1.0)


def sarcococca(cv, rng):
    def flower(x, y):
        for _ in range(rng.integers(2, 5)):
            cv.shape(x + rng.normal(0, 5), y + rng.normal(0, 5), 4.5, lambda th: 0.6 + 0.4 * np.abs(np.cos(th * 2)), hexc('#f4f1e6'))
    leafy(cv, rng, hexc('#3e4a30'), [hexc('#244a2a'), hexc('#2f5a32'), hexc('#1c3c22')], 60, 0.32, 5, flower=flower, depth=1, spread=0.8)


def fern(cv, rng):
    """Winter fern frond: a rachis with pinnae, dull green fading to rust, frost on the edges."""
    green, rust, frost = hexc('#55633a'), hexc('#8a6a3a'), hexc('#dfe8ee')
    rach = bezier((256, 2), (262, 250), (240, 505), 12)
    cv.curve(rach, 5, 2, hexc('#5a4a30'))
    for i in range(1, len(rach) * 3):
        f = i / (len(rach) * 3)
        p = rach[min(len(rach) - 1, int(f * (len(rach) - 1)))]
        for s in (-1, 1):
            ln = 120 * math.sin(math.pi * min(1, f * 1.1 + 0.08)) + 10
            th = math.pi / 2 + s * 1.15
            end = p + np.array([math.cos(th) * ln, math.sin(th) * ln * 0.6 + 12])
            col = green * (1 - f) + rust * f
            cv.curve(bezier(p, (p + end) / 2 + np.array([0, -6]), end, 4), 9 * (1 - 0.6 * f) + 3, 2, vary(col, rng, 0.1))
            if rng.random() < 0.7:
                cv.seg(end + np.array([-4, -2]), end, 2.5, 1.5, frost, alpha=0.8)


def grass(cv, rng):
    """Dry golden tussock blades and a few seed heads (picture grows down from the base at the top)."""
    cols = [hexc('#c9a862'), hexc('#a8884a'), hexc('#dcc184'), hexc('#8c7040')]
    for k in range(90):
        x0 = 256 + rng.normal(0, 30)
        ln = rng.uniform(280, 500)
        bend = rng.normal(0, 90)
        p = bezier((x0, 2), (x0 + bend * 0.3, ln * 0.5), (x0 + bend, ln), 8)
        cv.curve(p, rng.uniform(3, 5), 0.8, vary(cols[rng.integers(0, 4)], rng, 0.08), shade=0.3)
        if rng.random() < 0.15:
            for j in range(10):
                q = p[-1] + np.array([rng.normal(0, 4), -j * 5])
                cv.shape(q[0], q[1], 3, lambda th: 0.6 + 0.4 * np.abs(np.cos(th)), hexc('#e0cc98'))


def moss(cv, rng):
    """Moss cushion seen from above: irregular, soft-edged patch of tiny green stars, frost-dusted in places."""
    cols = [hexc('#3f5a24'), hexc('#5a7a2e'), hexc('#6f8f3a'), hexc('#2e4419')]
    yy, xx = np.mgrid[0:C, 0:C] + 0.5
    edge = 210 + 25 * np.sin(np.arctan2(yy - 256, xx - 256) * 5 + 1.3) + 15 * np.sin(np.arctan2(yy - 256, xx - 256) * 11)
    inside = np.hypot(xx - 256, yy - 256) < edge
    for _ in range(9000):
        x, y = rng.uniform(0, C, 2)
        if not inside[int(y), int(x)]:
            continue
        col = vary(cols[rng.integers(0, 4)], rng, 0.12)
        for k in range(5):
            a = rng.uniform(0, 2 * math.pi)
            cv.seg((x, y), (x + math.cos(a) * 5, y + math.sin(a) * 5), 1.8, 0.6, col)
    for _ in range(500):
        x, y = rng.uniform(0, C, 2)
        if inside[int(y), int(x)]:
            cv.shape(x, y, 1.5, lambda th: 1.0, hexc('#e6edf2'), alpha=0.7)


def leaves(cv, rng):
    """Fallen litter: dry ochre and brown leaves with a few deodar needles."""
    cols = [hexc('#7a5030'), hexc('#9a6a38'), hexc('#5a3a24'), hexc('#b08a4a')]
    for _ in range(46):
        x, y = rng.uniform(50, 462, 2)
        ln = rng.uniform(26, 46)
        th = rng.uniform(0, 2 * math.pi)
        col = vary(cols[rng.integers(0, 4)], rng, 0.1)
        cv.shape(x, y, ln, lambda t: 0.5 + 0.3 * np.abs(np.cos(t * 2.5)) * np.abs(np.cos(t)), col, rot=th, centre_col=col * 0.7, centre_frac=0.2)
        cv.seg((x - math.cos(th) * ln, y - math.sin(th) * ln), (x + math.cos(th) * ln * 0.8, y + math.sin(th) * ln * 0.8), 1.2, 0.6, col * 0.6)
    for _ in range(160):
        x, y = rng.uniform(40, 472, 2)
        a = rng.uniform(0, 2 * math.pi)
        cv.seg((x, y), (x + math.cos(a) * 16, y + math.sin(a) * 16), 1.5, 1.0, hexc('#6a5a3a'))


def petals(cv, rng):
    """Left half: fallen pink cherry petals. Right half: fallen harsingar flowers (white, orange tube)."""
    for _ in range(140):
        x, y = rng.uniform(16, 240), rng.uniform(16, 496)
        col = hexc('#f6d0da') * (1 - rng.random() * 0.5) + hexc('#d7708e') * rng.random() * 0.5
        cv.shape(x, y, rng.uniform(6, 9), lambda t: 0.65 + 0.35 * np.cos(t) ** 2, col, rot=rng.uniform(0, 6))
    for _ in range(60):
        x, y = rng.uniform(272, 496), rng.uniform(16, 496)
        rot = rng.uniform(0, 6)
        cv.seg((x, y), (x + math.cos(rot) * 12, y + math.sin(rot) * 12), 3, 2.5, hexc('#f07a12'))
        cv.shape(x, y, rng.uniform(10, 12), lambda th: 0.55 + 0.45 * np.abs(np.cos(th * 3.5)), hexc('#fbf8f0'), rot=rot,
                 centre_col=hexc('#f59a2a'), centre_frac=0.25)


PAINTERS = {'deodar': deodar, 'fir': fir, 'pine': pine, 'cherry': cherry, 'twig': twig, 'willow': willow, 'viburnum': viburnum,
            'cotoneaster': cotoneaster, 'rosehip': rosehip, 'harsingar': harsingar, 'sarcococca': sarcococca, 'fern': fern,
            'grass': grass, 'moss': moss, 'leaves': leaves, 'petals': petals}


def dilate(rgb, a, rounds=24):
    """Spread colour into transparent pixels (premultiplied box blur, repeated) so mipmaps keep the right colour."""
    pre = rgb * a[..., None]
    w = a.copy()
    out = rgb.copy()
    filled = a > 0.01
    for _ in range(rounds):
        pre_b = sum(np.roll(np.roll(pre, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
        w_b = sum(np.roll(np.roll(w, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
        new = (w_b > 1e-4) & ~filled
        out[new] = pre_b[new] / w_b[new][:, None]
        pre = out * np.maximum(w, (w_b > 1e-4) * 0.5)[..., None]
        w = np.maximum(w, (w_b > 1e-4) * 0.5)
        filled |= new
    return out


def paint(only=None):
    atlas = np.zeros((SIZE, SIZE, 4))
    for i, name in enumerate(CELLS):
        cv = Canvas()
        PAINTERS[name](cv, np.random.default_rng(1000 + i))
        cv.flush()
        rgb = dilate(cv.rgb, cv.a)
        y, x = (i // GRID) * C, (i % GRID) * C
        atlas[y:y + C, x:x + C, :3] = rgb
        atlas[y:y + C, x:x + C, 3] = cv.a
        print(f'  {name:12} coverage {cv.a.mean() * 100:4.1f} %')
    return atlas


def main():
    atlas = paint()
    rgba = np.clip(np.round(atlas * 255), 0, 255).astype(np.uint8)
    png = PROJECT / 'assets-src' / 'textures' / 'vegetation-atlas' / 'vegetation-atlas_color_2048.png'  # source; only the KTX2 ships
    print(png.relative_to(PROJECT), write_png(png, rgba), 'bytes')
    preview = atlas[..., :3] * atlas[..., 3:] + np.array([0.12, 0.13, 0.16]) * (1 - atlas[..., 3:])
    write_png(PROJECT / 'assets-src' / 'textures' / 'vegetation-atlas-preview.png',
              np.dstack([np.clip(preview[::2, ::2] * 255, 0, 255).astype(np.uint8), np.full((SIZE // 2, SIZE // 2), 255, np.uint8)]))
    sys.path.insert(0, str(PROJECT / 'tools' / 'textures'))
    from compress import encode  # noqa: E402 - shared toktx settings (ETC1S, mipmaps), not flipped: glTF UV convention
    ktx = OUT / 'vegetation-atlas_color_2048.ktx2'
    print(ktx.relative_to(PROJECT), encode(png, ktx, {'encode': 'etc1s', 'etc1sQuality': 255, 'etc1sLevel': 4}, True, flip=False), 'bytes')
    return 0


if __name__ == '__main__':
    sys.exit(main())
