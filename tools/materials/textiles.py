"""Own-work textile maps for the material library, phase 2 (ML2). Runs inside Blender for JPEG I/O; numpy for the drawing.

    python tools/blender/run.py tools/materials/textiles.py                  # every set
    python tools/blender/run.py tools/materials/textiles.py -- weave-twill   # only these sets

All designs are our own, drawn procedurally after studying the reference photos (no motif is copied):
  weave-plain, weave-twill, weave-pile   512, tileable relief (colour = neutral yarn variation, tinted per material)
  pattern-kullu                          1K, a Kullu-style border band: stepped diamonds, zigzags and small lozenges on a
                                         natural ground, tileable along u (the band's length)
  pattern-sozni                          1K, Kashmiri sozni / aari-style field: paisleys (boteh) and chinar leaves in fine
                                         stitches with raised relief, tileable
  rug-dhurrie, rug-kashmiri              1K, whole rugs (not tiling), drawn in metres for a 2.0 x 1.4 m rug
  pattern-lattice                        512, two-tone diamond lattice for cushion upholstery (greyscale, tinted)
  pattern-blanket                        1K, Gaddi-style woollen check (natural greys and browns with dark and red stripes)
Maps follow the library rules: colour sRGB, normal OpenGL linear, ORM linear (AO, roughness, metalness 0). Fixed seeds.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from procedural import (TEXTURES, ROOT, encode_srgb, fft_noise, mix, normal_from_height, save, smooth, srgb,  # noqa: E402
                        worley)

TAG = {1024: '1k', 512: '512', 256: '256'}
QUALITY = {'color': 92, 'normal': 92, 'orm': 90}


def grid(n):
    """u, v in 0..1 (Blender pixel order: row 0 = bottom, so v grows upwards)."""
    u = np.linspace(0, 1, n, endpoint=False)[None, :] + np.zeros((n, 1))
    v = np.linspace(0, 1, n, endpoint=False)[:, None] + np.zeros((1, n))
    return u, v


def yarn(n, seed):
    """Per-thread thickness and tone variation: slubs, fuzz."""
    return fft_noise(n, 1.0, seed), fft_noise(n, 0.4, seed + 1)


# ---------------------------------------------------------------- weaves (relief)

def weave_plain(n=512, threads=64):
    """Plain weave (linen, cotton): warp and weft alternate over/under; slubby yarns."""
    u, v = grid(n)
    slub_u = fft_noise(n, 1.6, 101, aniso=(1.0, 20.0))  # thickness changes along each warp thread
    slub_v = fft_noise(n, 1.6, 102, aniso=(20.0, 1.0))
    a, b = u * threads, v * threads
    over = (np.floor(a) + np.floor(b)) % 2  # which thread is on top in this cell
    warp = np.sin(np.pi * (a % 1)) ** 0.6 * (0.8 + 0.4 * slub_u)
    weft = np.sin(np.pi * (b % 1)) ** 0.6 * (0.8 + 0.4 * slub_v)
    arch_w = np.sin(np.pi * (b % 1))  # the top thread arches over the cell
    arch_f = np.sin(np.pi * (a % 1))
    height = np.where(over > 0, warp * (0.6 + 0.4 * arch_w), weft * (0.6 + 0.4 * arch_f))
    tone, fuzz = yarn(n, 103)
    grey = 0.82 + 0.1 * (tone - 0.5) + 0.08 * (height - 0.5) - 0.12 * smooth(0.7, 0.9, slub_u * slub_v * 1.6)
    return {
        'color': encode_srgb(np.repeat(np.clip(grey, 0, 1)[..., None], 3, axis=2)),
        'normal': normal_from_height(height + 0.15 * fuzz, 2.2),
        'orm': np.clip(np.stack([0.75 + 0.25 * height, 0.88 + 0.1 * fuzz, np.zeros_like(u)], axis=2), 0, 1),
    }


def weave_twill(n=512, threads=48):
    """2/2 twill (Himalayan woollens, pattu): diagonal ribs, thick hairy yarn."""
    u, v = grid(n)
    a, b = u * threads, v * threads
    rib = np.floor(a) + np.floor(b)  # cells on the same diagonal share a rib
    over = (rib % 4) < 2
    thread_u = np.sin(np.pi * (a % 1)) ** 0.5
    thread_v = np.sin(np.pi * (b % 1)) ** 0.5
    slub = fft_noise(n, 1.4, 111, aniso=(1.0, 12.0))
    height = np.where(over, thread_u * (0.7 + 0.3 * np.sin(np.pi * (b % 1))), thread_v * (0.7 + 0.3 * np.sin(np.pi * (a % 1))))
    height *= 0.85 + 0.3 * slub
    tone, fuzz = yarn(n, 113)
    hair = fft_noise(n, 0.2, 114)  # fine fibres standing off the surface
    # heathered hand-spun yarn (4 Dec 2026): fibre streaks along the warp and slubs, so plain wool never reads as flat plastic
    heather = fft_noise(n, 1.4, 115, aniso=(1.0, 8.0))
    grey = 0.78 + 0.12 * (tone - 0.5) + 0.1 * (height - 0.5) + 0.11 * (heather - 0.5) - 0.06 * smooth(0.65, 0.85, slub)  # hair: in the normal map only
    return {
        'color': encode_srgb(np.repeat(np.clip(grey, 0, 1)[..., None], 3, axis=2)),
        'normal': normal_from_height(height + 0.35 * hair, 2.0),
        'orm': np.clip(np.stack([0.85 + 0.15 * height, np.full_like(u, 0.97), np.zeros_like(u)], axis=2), 0, 1),
    }


def weave_pile(n=512, cells=70):
    """Knotted pile (carpets): dense tufts, each a soft dome with its own tone; slightly flattened along the nap."""
    f1, f2 = worley(n, cells, 121)
    tuft = 1 - np.clip(f1 / 0.75, 0, 1) ** 1.5
    nap = fft_noise(n, 1.8, 122, aniso=(1.0, 4.0))
    tone, fuzz = yarn(n, 123)
    height = 0.7 * tuft + 0.3 * nap + 0.15 * fuzz
    grey = 0.8 + 0.12 * (tone - 0.5) + 0.12 * (tuft - 0.5) - 0.08 * (1 - smooth(0.0, 0.12, f2 - f1))
    return {
        'color': encode_srgb(np.repeat(np.clip(grey, 0, 1)[..., None], 3, axis=2)),
        'normal': normal_from_height(height, 1.6),
        'orm': np.clip(np.stack([0.65 + 0.35 * tuft, np.full_like(tuft, 1.0), np.zeros_like(tuft)], axis=2), 0, 1),
    }


# ---------------------------------------------------------------- drawing helpers (metres, tileable)

class Canvas:
    """A colour canvas in metres. Tileable canvases wrap shapes across the edges."""

    def __init__(self, n, width_m, height_m, ground, tile=True):
        self.n, self.w, self.h, self.tile = n, width_m, height_m, tile
        self.col = np.ones((n, n, 3)) * srgb(ground)
        self.relief = np.zeros((n, n))

    def window(self, cx, cy, rx, ry):
        """Pixel index arrays around (cx, cy) +- (rx, ry) metres and the local offsets (metres) of each pixel."""
        sx, sy = self.n / self.w, self.n / self.h
        x0, x1 = int(math.floor((cx - rx) * sx)), int(math.ceil((cx + rx) * sx))
        y0, y1 = int(math.floor((cy - ry) * sy)), int(math.ceil((cy + ry) * sy))
        xs, ys = np.arange(x0, x1), np.arange(y0, y1)
        if not self.tile:
            xs, ys = xs[(xs >= 0) & (xs < self.n)], ys[(ys >= 0) & (ys < self.n)]
        lx = (xs + 0.5) / sx - cx
        ly = (ys + 0.5) / sy - cy
        return np.ix_(ys % self.n, xs % self.n), lx[None, :], ly[:, None]

    def paint(self, idx, mask, colour, relief=0.0):
        mask = np.clip(mask, 0, 1)
        if not mask.any():
            return
        c = self.col[idx]
        self.col[idx] = c * (1 - mask[..., None]) + srgb(colour) * mask[..., None]
        if relief:
            self.relief[idx] = np.maximum(self.relief[idx], mask * relief)

    def rect(self, x0, y0, x1, y1, colour, relief=0.0, soft=0.0008):
        idx, lx, ly = self.window((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 + 0.003, (y1 - y0) / 2 + 0.003)
        hx, hy = (x1 - x0) / 2, (y1 - y0) / 2
        m = smooth(-soft, soft, hx - np.abs(lx)) * smooth(-soft, soft, hy - np.abs(ly))
        self.paint(idx, m, colour, relief)


def aa(d, px):
    """Anti-aliased inside mask from a signed distance (negative inside), px = metres per pixel."""
    return smooth(px, -px, d)


def diamond(cv, cx, cy, rx, ry, colour, relief=0.0, stepped=0):
    idx, lx, ly = cv.window(cx, cy, rx + 0.004, ry + 0.004)
    px = cv.w / cv.n
    if stepped:  # stepped (pixel-woven) edges as in Kullu weaving
        q = ry / stepped
        lyq = (np.floor(np.abs(ly) / q) + 0.5) * q
        d = np.abs(lx) / rx + lyq / ry - 1
    else:
        d = np.abs(lx) / rx + np.abs(ly) / ry - 1
    cv.paint(idx, aa(d * min(rx, ry), px), colour, relief)


def disc(cv, cx, cy, r, colour, relief=0.0):
    idx, lx, ly = cv.window(cx, cy, r + 0.003, r + 0.003)
    cv.paint(idx, aa(np.hypot(lx, ly) - r, cv.w / cv.n), colour, relief)


# ---------------------------------------------------------------- patterns

KULLU = {'ground': '#e6dfd0', 'black': '#23201d', 'red': '#b3262c', 'yellow': '#d9a531', 'green': '#2f7650', 'pink': '#c03a72',
         'blue': '#2d4f8a', 'orange': '#d0652a'}


def pattern_kullu(n=1024):
    """A Kullu-style border band, 0.25 m square tile: thin rules, a zigzag row, a row of stepped diamonds with inner
    lozenges in alternating colours, and small dot rows. Tileable along u; v holds one whole band (edges = ground)."""
    W = H = 0.25
    cv = Canvas(n, W, H, KULLU['ground'])
    k = KULLU
    for y, c in ((0.022, k['black']), (0.228, k['black'])):
        cv.rect(0, y - 0.002, W, y + 0.002, c, 0.4)
    for y, c in ((0.034, k['red']), (0.216, k['red'])):
        cv.rect(0, y - 0.004, W, y + 0.004, c, 0.5)
    # zigzag rows (pixel-stepped)
    for yc, c in ((0.056, k['green']), (0.194, k['blue'])):  # zigzag rows, stepped as woven
        steps = 80
        for i in range(steps):
            x = i * W / steps
            tri = abs(((i % 10) / 10.0) * 2 - 1)  # triangle wave, 8 peaks per tile
            cv.rect(x, yc - 0.009 + 0.012 * tri, x + W / steps + 0.0004, yc - 0.004 + 0.012 * tri, c, 0.6)
    # the main row: stepped diamonds with inner lozenges, alternating palettes
    pal = [(k['red'], k['yellow'], k['black']), (k['pink'], k['green'], k['yellow']), (k['blue'], k['orange'], k['ground'])]
    for i in range(5):
        cx = (i + 0.5) * W / 5
        o, m, inner = pal[i % 3]
        diamond(cv, cx, 0.125, 0.024, 0.045, o, 0.8, stepped=6)
        diamond(cv, cx, 0.125, 0.015, 0.028, m, 0.9, stepped=4)
        diamond(cv, cx, 0.125, 0.006, 0.011, inner, 1.0)
        # small lozenges between the big ones
        diamond(cv, cx + W / 10, 0.125, 0.006, 0.012, k['yellow'] if i % 2 else k['green'], 0.7)
    for yc in (0.085, 0.165):
        for i in range(25):
            disc(cv, (i + 0.5) * W / 25, yc, 0.0022, k['black'] if i % 2 else k['red'], 0.6)
    return finish_pattern(cv, weave_seed=131, wool=True)


def paisley(cv, cx, cy, size, angle, fill, outline, inner, relief=1.0):
    """A boteh (paisley) of our own construction: a round base tapering upwards into a tip bent to one side, as a union of
    discs along a curve; an outline, an inner echo line and a small flower of dots in the belly."""
    px = cv.w / cv.n
    idx, lx, ly = cv.window(cx, cy, size * 1.2, size * 1.2)
    ca, sa = math.cos(angle), math.sin(angle)
    x, y = lx * ca + ly * sa, -lx * sa + ly * ca
    d = np.full(np.broadcast(x, y).shape, 9.0)
    for t in np.linspace(0, 1, 40):
        r = size * 0.42 * (1 - t) ** 0.85 + px * 0.5
        bx, by = size * 0.42 * t ** 2.4, size * (-0.35 + 1.05 * t)
        d = np.minimum(d, np.hypot(x - bx, y - by) - r)
    cv.paint(idx, aa(d, px), outline, relief * 0.8)
    cv.paint(idx, aa(d + size * 0.045, px), fill, relief)
    cv.paint(idx, aa(np.abs(d + size * 0.14) - size * 0.018, px), inner, relief * 1.1)
    for j in range(6):
        a = j * math.pi / 3
        cv.paint(idx, aa(np.hypot(x - 0.09 * size * math.cos(a), y + size * 0.3 - 0.09 * size * math.sin(a)) - size * 0.04, px), inner, relief * 1.1)
    cv.paint(idx, aa(np.hypot(x, y + size * 0.3) - size * 0.035, px), outline, relief * 1.1)


def segment(x, y, ax, ay, bx, by):
    """Distance from points to the segment a-b."""
    dx, dy = bx - ax, by - ay
    t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(x - ax - t * dx, y - ay - t * dy)


def chinar(cv, cx, cy, size, angle, fill, vein, relief=1.0):
    """A chinar (plane-tree) leaf of our own construction: five pointed lobes from a polar curve, a short stem and veins."""
    px = cv.w / cv.n
    idx, lx, ly = cv.window(cx, cy, size * 1.2, size * 1.2)
    ca, sa = math.cos(angle), math.sin(angle)
    x, y = lx * ca + ly * sa, -lx * sa + ly * ca
    th = np.arctan2(y, x) - math.pi / 2
    lobes = 0.5 + 0.5 * np.abs(np.cos(2.5 * th)) ** 1.6
    r = size * (0.45 + 0.55 * lobes) * (1 - 0.25 * (np.cos(th) < -0.6))
    d = np.hypot(x, y) - r * 0.6
    cv.paint(idx, aa(d, px), fill, relief)
    cv.paint(idx, aa(segment(x, y, 0, -size * 0.3, size * 0.05, -size * 0.85) - size * 0.022, px), vein, relief * 0.6)  # stem
    for k in range(5):
        a = math.pi / 2 + (k - 2) * 0.55
        ex, ey = math.cos(a), math.sin(a)
        t = np.clip(x * ex + y * ey, 0, size * 0.55)
        dv = np.hypot(x - t * ex, y - t * ey) - size * 0.012
        cv.paint(idx, aa(np.maximum(dv, d), px), vein, relief * 1.1)


# ---------------------------------------------------------------- sozni (ML2 follow-up, 4 Dec 2026): stitched, not printed

class Stitches:
    """Per-pixel stitch data on top of a Canvas: kind (0 ground, 1 satin fill, 2 chain outline) and a phase whose integer
    steps are individual stitches (satin) or chain loops (aari). The relief, sheen and thread shading are made from these."""

    def __init__(self, cv):
        self.cv = cv
        self.kind = np.zeros((cv.n, cv.n), dtype=np.int8)
        self.phase = np.zeros((cv.n, cv.n))
        self.height = np.zeros((cv.n, cv.n))

    def satin(self, idx, mask, colour, phase, raised=1.0):
        m = np.clip(mask, 0, 1)
        self.cv.paint(idx, m, colour)
        on = m > 0.5
        k, p, h = self.kind[idx], self.phase[idx], self.height[idx]
        k[on], p[on], h[on] = 1, np.broadcast_to(phase, m.shape)[on], raised
        self.kind[idx], self.phase[idx], self.height[idx] = k, p, h

    def chain(self, idx, mask, colour, along, raised=1.15):
        m = np.clip(mask, 0, 1)
        self.cv.paint(idx, m, colour)
        on = m > 0.5
        k, p, h = self.kind[idx], self.phase[idx], self.height[idx]
        k[on], p[on], h[on] = 2, np.broadcast_to(along, m.shape)[on], raised
        self.kind[idx], self.phase[idx], self.height[idx] = k, p, h


SATIN = 0.0008   # metres between satin stitches (silk floss)
LOOP = 0.0019    # metres per chain-stitch loop (aari hook)


def sz_paisley(st, cx, cy, size, angle, fill, edge, inner):
    """Paisley: satin fill fanning from the belly, an aari chain outline, an inner chain echo and a satin rosette."""
    cv = st.cv
    px = cv.w / cv.n
    idx, lx, ly = cv.window(cx, cy, size * 1.25, size * 1.25)
    ca, sa = math.cos(angle), math.sin(angle)
    x, y = lx * ca + ly * sa, -lx * sa + ly * ca
    d = np.full(np.broadcast(x, y).shape, 9.0)
    for t in np.linspace(0, 1, 40):
        r = size * 0.42 * (1 - t) ** 0.85 + px * 0.5
        d = np.minimum(d, np.hypot(x - size * 0.42 * t ** 2.4, y - size * (-0.35 + 1.05 * t)) - r)
    bx, by = 0.0, -size * 0.18
    th = np.arctan2(y - by, x - bx)
    rr = np.hypot(x - bx, y - by)
    circ = 2 * math.pi * size * 0.3
    st.satin(idx, aa(d + size * 0.05, px), fill, th / (2 * math.pi) * circ / SATIN)
    st.chain(idx, aa(np.abs(d + size * 0.025) - size * 0.022, px), edge, th / (2 * math.pi) * 2 * math.pi * size * 0.45 / LOOP)
    st.chain(idx, aa(np.abs(d + size * 0.15) - size * 0.016, px), inner, th / (2 * math.pi) * 2 * math.pi * size * 0.3 / LOOP)
    st.chain(idx, aa(np.abs(d + size * 0.24) - size * 0.012, px), edge, th / (2 * math.pi) * 2 * math.pi * size * 0.22 / LOOP)
    for j in range(6):  # rosette in the belly: six satin petals, stitches across each petal
        a = j * math.pi / 3
        ex, ey = math.cos(a), math.sin(a)
        u = (x - bx) * ex + (y - by) * ey - size * 0.09
        v = -(x - bx) * ey + (y - by) * ex
        st.satin(idx, aa(np.hypot(u / 1.6, v) - size * 0.045, px), inner, u / SATIN, 1.1)
    st.satin(idx, aa(rr - size * 0.04, px), edge, (x - bx) / SATIN, 1.2)


def sz_chinar(st, cx, cy, size, angle, fill, vein):
    """Chinar leaf: five lobes in satin, stitches fanning from the stem; chain-stitched veins and stem."""
    cv = st.cv
    px = cv.w / cv.n
    idx, lx, ly = cv.window(cx, cy, size * 1.3, size * 1.3)
    ca, sa = math.cos(angle), math.sin(angle)
    x, y = lx * ca + ly * sa, -lx * sa + ly * ca
    th = np.arctan2(y, x) - math.pi / 2
    lobes = 0.5 + 0.5 * np.abs(np.cos(2.5 * th)) ** 1.6
    r = size * (0.45 + 0.55 * lobes) * (1 - 0.25 * (np.cos(th) < -0.6))
    d = np.hypot(x, y) - r * 0.6
    st.satin(idx, aa(d, px), fill, (np.arctan2(y, x) / (2 * math.pi)) * 2 * math.pi * size * 0.35 / SATIN)
    along = np.hypot(x, y) / LOOP
    st.chain(idx, aa(segment(x, y, 0, -size * 0.25, size * 0.04, -size * 0.8) - size * 0.02, px), vein, -y / LOOP)
    for k in range(5):
        a = math.pi / 2 + (k - 2) * 0.55
        ex, ey = math.cos(a), math.sin(a)
        t = np.clip(x * ex + y * ey, 0, size * 0.5)
        dv = np.hypot(x - t * ex, y - t * ey) - size * 0.016
        st.chain(idx, aa(np.maximum(dv, d + size * 0.02), px), vein, along)


def sz_leaflet(st, cx, cy, length, angle, colour):
    """A small leaf on a vine: satin stitches laid across its width, so the ridges step along its axis."""
    cv = st.cv
    px = cv.w / cv.n
    idx, lx, ly = cv.window(cx, cy, length, length)
    ca, sa = math.cos(angle), math.sin(angle)
    x, y = lx * ca + ly * sa, -lx * sa + ly * ca
    d = np.hypot(x / (length * 0.5), y / (length * 0.22)) - 1
    st.satin(idx, aa(d * length * 0.22, px), colour, x / SATIN, 0.9)


def sz_flower(st, cx, cy, r, petals, colour, centre):
    cv = st.cv
    px = cv.w / cv.n
    idx, lx, ly = cv.window(cx, cy, r * 1.3, r * 1.3)
    for j in range(petals):
        a = j * 2 * math.pi / petals
        ex, ey = math.cos(a), math.sin(a)
        u = lx * ex + ly * ey - r * 0.55
        v = -lx * ey + ly * ex
        st.satin(idx, aa(np.hypot(u / 1.5, v) - r * 0.32, px), colour, v / SATIN, 0.85)
    st.satin(idx, aa(np.hypot(lx, ly) - r * 0.28, px), centre, lx / SATIN, 1.05)


SOZNI = {'ground': '#ece2cc', 'maroon': '#7a1f2c', 'rose': '#b44a55', 'saffron': '#c99434', 'olive': '#5d6b34', 'leaf': '#3f6440',
         'indigo': '#2f4a72', 'teal': '#2f6a6a', 'ivory': '#f1e7d2', 'brown': '#6b4630'}


def pattern_sozni(n=1024):
    """Kashmiri sozni / aari-style field (own design), 0.25 m tile: a scrolling vine lattice carrying paisleys and chinar leaves,
    packed edge to edge with leaflets, five-petal flowers and buds. Every motif is worked in satin stitches whose direction
    follows its shape, outlined in aari chain stitch; the relief and the lower, silk-like roughness come from the stitches."""
    W = H = 0.25
    s = SOZNI
    cv = Canvas(n, W, H, s['ground'])
    st = Stitches(cv)
    rng = np.random.default_rng(141)
    u, v = grid(n)
    px = W / n
    # vines: three meanders (whole periods across the tile, so they tile), stem in diagonal satin
    for k in range(3):
        yc = (k + 0.5) * H / 3
        off = np.abs(v * H - yc - 0.012 * np.sin(2 * np.pi * u * 3 + k * 1.9)) - 0.0011
        st.satin((slice(None), slice(None)), aa(off, px), s['olive'], ((u * W + v * H) / 1.414) / SATIN, 0.8)
    # leaflets along the vines first (the big motifs are worked over them)
    for k in range(3):
        yc = (k + 0.5) * H / 3
        for j in range(22):
            x = (j + 0.5) * W / 22
            slope = 0.012 * 2 * math.pi * 3 / W * math.cos(2 * math.pi * x / W * 3 + k * 1.9)
            y = yc + 0.012 * math.sin(2 * math.pi * x / W * 3 + k * 1.9)
            side = 1 if j % 2 else -1
            a = math.atan(slope) + side * 0.8
            sz_leaflet(st, x + 0.006 * math.cos(a), y + 0.006 * math.sin(a), 0.011, a, s['leaf'] if j % 3 else s['olive'])
    # curling tendrils between the vines, each ending in a small spiral, with leaflets
    for k in range(3):
        for j in range(6):
            x0 = (j + 0.25 + 0.5 * (k % 2)) * W / 6
            y0 = (k + 0.5) * H / 3 + 0.012 * math.sin(2 * math.pi * x0 / W * 3 + k * 1.9)
            sgn = 1 if (j + k) % 2 else -1
            pts = [(x0 + 0.004 * t * 8 * math.cos(1.2 + t * 4.5) * (1 - 0.5 * t), y0 + sgn * (0.012 * t + 0.006 * math.sin(t * 4.5) * (1 - 0.5 * t)))
                   for t in np.linspace(0, 1, 18)]
            for (ax, ay), (bx2, by2) in zip(pts, pts[1:]):
                idx, lx, ly = cv.window((ax + bx2) / 2, (ay + by2) / 2, 0.006, 0.006)
                dseg = segment(lx + (ax + bx2) / 2, ly + (ay + by2) / 2, ax, ay, bx2, by2) - 0.0007
                st.chain(idx, aa(dseg, px), s['olive'], (lx + ly) / LOOP, 0.9)
            mx, my = pts[9]
            sz_leaflet(st, mx, my, 0.01, sgn * 0.6 + 1.2, s['leaf'])
    pal = [(s['rose'], s['maroon'], s['saffron']), (s['indigo'], s['maroon'], s['ivory']), (s['teal'], s['indigo'], s['saffron'])]
    for row in range(3):
        for col in range(3):
            cx = (col + 0.5 * (row % 2) + 0.25) * W / 3
            cy = (row + 0.5) * H / 3 + 0.012 * math.sin(2 * math.pi * (cx / W) * 3 + row * 1.9)
            if (row + col) % 2 == 0:
                f, e, i = pal[(row + col) % 3]
                sz_paisley(st, cx, cy + 0.004, 0.05, rng.uniform(-0.4, 0.4), f, e, i)
            else:
                sz_chinar(st, cx, cy + 0.005, 0.036, rng.uniform(-0.5, 0.5), [s['leaf'], s['brown'], s['saffron']][(row + col) % 3],
                          s['saffron'] if col % 2 else s['ivory'])
    # pack the remaining ground with flowers, leaf pairs and buds (rejection sampling on the covered area, wrapping)
    covered = st.kind > 0
    flowers = 0
    # largest first, so flowers take the big gaps and leaf pairs and buds only the small ones left
    for r, tries in ((0.0095, 3000), (0.0075, 3000), (0.006, 3000), (0.0045, 3000), (0.003, 1500)):
        for _ in range(tries):
            x, y = rng.uniform(0, W), rng.uniform(0, H)
            ix, iy = int(x / px), int(y / px)
            m = int((r + 0.0005) / px) + 1
            win = covered[np.ix_(np.arange(iy - m, iy + m) % n, np.arange(ix - m, ix + m) % n)]
            if win.any():
                continue
            if r > 0.0055:
                sz_flower(st, x, y, r, 5 if flowers % 3 else 6, [s['rose'], s['indigo'], s['saffron'], s['teal'], s['maroon']][flowers % 5],
                          s['saffron'] if flowers % 5 != 2 else s['maroon'])
            elif r > 0.004:
                a = rng.uniform(0, math.pi)
                for side in (-1, 1):
                    sz_leaflet(st, x + side * 0.0026 * math.cos(a), y + side * 0.0026 * math.sin(a), 0.0075, a + side * 0.35, s['leaf'] if flowers % 2 else s['olive'])
            else:
                a = rng.uniform(0, math.pi)
                sz_leaflet(st, x, y, 0.0058, a, [s['maroon'], s['rose'], s['indigo']][flowers % 3])
            covered[np.ix_(np.arange(iy - m, iy + m) % n, np.arange(ix - m, ix + m) % n)] = True
            flowers += 1
    # thread shading: each satin stitch is a slightly rounded strand, each chain loop a small bump
    satin = np.abs(np.sin(np.pi * st.phase)) ** 0.6
    loops = 0.5 + 0.5 * np.cos(2 * np.pi * st.phase)
    strand = np.where(st.kind == 1, satin, np.where(st.kind == 2, loops, 0.0))
    stitched = st.kind > 0
    cv.col *= np.where(stitched[..., None], (0.82 + 0.3 * strand)[..., None], 1.0)
    tone = fft_noise(n, 1.8, 143)
    cv.col *= (0.95 + 0.08 * tone)[..., None]
    ground = 0.5 + 0.5 * np.sin(2 * np.pi * u * 520) * np.sin(2 * np.pi * v * 520)  # fine pashmina weave, 0.48 mm
    height = np.where(stitched, 0.55 * st.height + 0.35 * strand * st.height, 0.08 * ground) + 0.04 * fft_noise(n, 0.4, 144)
    # roughness and AO per area only (silk satin, chain, wool ground): the per-strand shading is in the normal and colour maps,
    # and flat areas keep this map small to download (the hall's budget, 4 Dec 2026)
    rough = np.where(st.kind == 1, 0.46, np.where(st.kind == 2, 0.56, 0.93))
    ao = np.where(stitched, 0.95, 0.86)
    return {
        'color': encode_srgb(cv.col),
        'normal': normal_from_height(height, 5.0),
        'orm': np.clip(np.stack([ao, rough, np.zeros_like(height)], axis=2), 0, 1),
    }


# ---------------------------------------------------------------- sozni, realism pass (4 Dec 2026): jaal on a wool ground

# muted vegetable dyes, three shades each (dark, mid, light), as in real sozni where each motif is worked in tonal steps
DYES = {
    'madder': ('#6b302b', '#8e4a3f', '#b07562'), 'indigo': ('#2e3a4d', '#45566d', '#6b7c91'),
    'mustard': ('#77602e', '#9c8044', '#c2a66d'), 'moss': ('#454d31', '#626a46', '#888c66'),
    'ivory': ('#b3a88f', '#cdc2a7', '#e2d8c0'),
}
# ground cloths: pashmina / raffal wool in authentic tones (no bright cream)
GROUNDS = {'pattern-sozni': '#b3a387', 'pattern-sozni-charcoal': '#3b3936', 'pattern-sozni-maroon': '#5a2a2c'}


def shade(dye, t):
    """Three tonal bands of one dye over a field t in 0..1 (0 = dark edge, 1 = light centre), slightly softened."""
    d, m, l = (srgb(c) for c in DYES[dye])
    t = np.clip(t, 0, 1)[..., None]
    w1, w2 = smooth(0.30, 0.37, t), smooth(0.64, 0.71, t)
    return d * (1 - w1) + m * w1 * (1 - w2) + l * w2


class Layer:
    """Embroidery painted over transparent ground: premultiplied colour + coverage, so one layout serves every ground colour."""

    def __init__(self, n, W):
        self.n, self.w, self.h, self.tile = n, W, W, True
        self.col = np.zeros((n, n, 3))
        self.alpha = np.zeros((n, n))
        self.kind = np.zeros((n, n), dtype=np.int8)
        self.phase = np.zeros((n, n))
        self.height = np.zeros((n, n))

    window = Canvas.window

    def stitch(self, idx, mask, rgb, phase, kind, raised):
        m = np.clip(mask, 0, 1)
        if not m.any():
            return
        rgb = np.broadcast_to(rgb, m.shape + (3,)) if np.ndim(rgb) == 1 else rgb
        self.col[idx] = self.col[idx] * (1 - m[..., None]) + rgb * m[..., None]
        self.alpha[idx] = self.alpha[idx] * (1 - m) + m
        on = m > 0.5
        k, p, h = self.kind[idx], self.phase[idx], self.height[idx]
        k[on], p[on], h[on] = kind, np.broadcast_to(phase, m.shape)[on], raised
        self.kind[idx], self.phase[idx], self.height[idx] = k, p, h


def rot(lx, ly, angle, mirror=1):
    ca, sa = math.cos(angle), math.sin(angle)
    return (lx * ca + ly * sa) * mirror, -lx * sa + ly * ca


def jaal_kairi(L, cx, cy, size, angle, mirror, dye, edge_dye, inner_dye, rng):
    """A kairi (paisley), never twice the same: own size, bend, tip curl and fatness. Satin body in three tonal bands from a
    dark edge to a light heart, chain outline and inner echo, an inner spray of leaflets and a small shaded flower."""
    px = L.w / L.n
    bend, curl, fat = rng.uniform(0.32, 0.5), rng.uniform(2.0, 2.9), rng.uniform(0.38, 0.45)
    idx, lx, ly = L.window(cx, cy, size * 1.3, size * 1.3)
    x, y = rot(lx, ly, angle, mirror)
    d = np.full(np.broadcast(x, y).shape, 9.0)
    for t in np.linspace(0, 1, 44):
        r = size * fat * (1 - t) ** 0.85 + px * 0.5
        d = np.minimum(d, np.hypot(x - size * bend * t ** curl, y - size * (-0.35 + 1.05 * t)) - r)
    bx, by = 0.0, -size * 0.17
    th = np.arctan2(y - by, x - bx)
    depth = np.clip(-d / (size * 0.32), 0, 1)
    L.stitch(idx, aa(d + size * 0.04, px), shade(dye, depth), th / (2 * math.pi) * 2 * math.pi * size * 0.3 / SATIN, 1, 1.0)
    L.stitch(idx, aa(np.abs(d + size * 0.02) - size * 0.017, px), srgb(DYES[edge_dye][0]), th * size * 0.45 / LOOP, 2, 1.15)
    L.stitch(idx, aa(np.abs(d + size * 0.13) - size * 0.012, px), srgb(DYES[edge_dye][2]), th * size * 0.3 / LOOP, 2, 1.1)
    L.stitch(idx, aa(np.abs(d + size * 0.2) - size * 0.009, px), srgb(DYES[inner_dye][1]), th * size * 0.24 / LOOP, 2, 1.05)
    L.stitch(idx, aa(np.abs(d + size * 0.27) - size * 0.008, px), srgb(DYES['ivory'][1]), th * size * 0.18 / LOOP, 2, 1.05)
    # inner spray: three leaflets fanning up from the heart, each shaded base to tip, then a small flower
    for k in (-1, 0, 1):
        a = math.pi / 2 + k * 0.55 + rng.uniform(-0.1, 0.1)
        ex, ey = math.cos(a), math.sin(a)
        u = (x - bx) * ex + (y - by) * ey - size * 0.12
        v = -(x - bx) * ey + (y - by) * ex
        leaf = np.hypot(u / (size * 0.1), v / (size * 0.035)) - 1
        L.stitch(idx, aa(leaf * size * 0.035, px), shade(inner_dye, 0.2 + 0.8 * np.clip(u / (size * 0.2) + 0.5, 0, 1)), u / SATIN, 1, 1.05)
    for j in range(5):
        a = j * 2 * math.pi / 5 + 0.3
        ex, ey = math.cos(a), math.sin(a)
        u = (x - bx) * ex + (y - by) * ey - size * 0.05
        v = -(x - bx) * ey + (y - by) * ex
        petal = np.hypot(u / 1.5, v) - size * 0.03
        L.stitch(idx, aa(petal, px), shade(edge_dye, np.clip(1 - np.hypot(x - bx, y - by) / (size * 0.1), 0, 1)), v / SATIN, 1, 1.1)
    L.stitch(idx, aa(np.hypot(x - bx, y - by) - size * 0.025, px), srgb(DYES['mustard'][1]), (x + y) / SATIN, 1, 1.2)


def jaal_chinar(L, cx, cy, size, angle, dye, vein_dye, rng):
    """Chinar leaf at a trellis node: five lobes with slightly uneven depth, shaded dark at the rim to light at the centre."""
    px = L.w / L.n
    idx, lx, ly = L.window(cx, cy, size * 1.3, size * 1.3)
    x, y = rot(lx, ly, angle)
    th = np.arctan2(y, x) - math.pi / 2
    jitter = 1 + 0.06 * np.sin(5 * th + rng.uniform(0, 6))
    lobes = 0.5 + 0.5 * np.abs(np.cos(2.5 * th)) ** 1.6
    r = size * (0.45 + 0.55 * lobes) * (1 - 0.25 * (np.cos(th) < -0.6)) * jitter * 0.6
    rr = np.hypot(x, y)
    d = rr - r
    L.stitch(idx, aa(d, px), shade(dye, 1 - np.clip(rr / np.maximum(r, 1e-6), 0, 1)), np.arctan2(y, x) * size * 0.35 / SATIN, 1, 1.0)
    for k in range(5):
        a = math.pi / 2 + (k - 2) * 0.55
        ex, ey = math.cos(a), math.sin(a)
        t = np.clip(x * ex + y * ey, 0, size * 0.48)
        dv = np.hypot(x - t * ex, y - t * ey) - size * 0.013
        L.stitch(idx, aa(np.maximum(dv, d + size * 0.02), px), srgb(DYES[vein_dye][1]), rr / LOOP, 2, 1.1)


def jaal_leaf(L, cx, cy, length, angle, dye):
    px = L.w / L.n
    idx, lx, ly = L.window(cx, cy, length, length)
    x, y = rot(lx, ly, angle)
    d = np.hypot(x / (length * 0.5), y / (length * 0.2)) - 1
    L.stitch(idx, aa(d * length * 0.2, px), shade(dye, np.clip(x / length + 0.5, 0, 1)), x / SATIN, 1, 0.9)


def sozni_jaal(n=1024):
    """Kashmiri sozni (own design), 0.25 m tile: a jaal (ogee trellis) of continuous stitched vines; a different kairi in each
    of the four cells, chinar leaves at the four nodes, leaf sprays along the vines; muted vegetable dyes worked in three
    tonal steps per motif; a raffal / pashmina twill ground with fuzz. Returns the base set (oatmeal ground: colour, normal,
    ORM) and colour-only sets for the charcoal and maroon grounds (same stitches, same normal and ORM)."""
    W = 0.25
    px = W / n
    rng = np.random.default_rng(241)
    L = Layer(n, W)
    u, v = grid(n)
    X, Y = u * W, v * W
    # trellis: sinusoid vines per half-row, alternating phase, touching at the nodes (whole periods: tiles)
    for k in range(2):
        f = k * W / 2 + (W / 4) * np.sin(2 * np.pi * X / (W / 2) + k * np.pi)
        wob = 0.0012 * np.sin(2 * np.pi * X / W * 5 + k)  # hand-drawn wobble (whole periods: tiles)
        off = np.minimum.reduce([np.abs(Y - f - wob + s * W) for s in (-1, 0, 1)])
        L.stitch((slice(None), slice(None)), aa(off - 0.0019, px), shade('moss', 0.45 + 0.25 * np.sin(X * 90)), (X + Y) / 1.414 / SATIN, 1, 0.85)
        # a fine chain-stitch echo beside each vine, as on hand-worked jaal
        L.stitch((slice(None), slice(None)), aa(np.abs(off - 0.0042) - 0.0006, px), srgb(DYES['mustard'][1]), X / LOOP, 2, 0.8)
    # leaf sprays along the vines
    for k in range(2):
        for j in range(26):
            x = (j + 0.5) * W / 26 + rng.uniform(-0.002, 0.002)
            yv = k * W / 2 + (W / 4) * math.sin(2 * math.pi * x / (W / 2) + k * math.pi)
            slope = (W / 4) * (2 * math.pi / (W / 2)) * math.cos(2 * math.pi * x / (W / 2) + k * math.pi)
            side = 1 if j % 2 else -1
            a = math.atan(slope) + side * (0.75 + rng.uniform(-0.15, 0.15))
            jaal_leaf(L, (x + 0.006 * math.cos(a)) % W, (yv + 0.006 * math.sin(a)) % W, 0.011 * rng.uniform(0.85, 1.15), a,
                      'moss' if j % 3 else 'mustard')
    # chinar leaves at the nodes
    nodes = [(W / 8, W / 4), (5 * W / 8, W / 4), (3 * W / 8, 3 * W / 4), (7 * W / 8, 3 * W / 4)]
    for i, (x, y) in enumerate(nodes):
        jaal_chinar(L, x + rng.uniform(-0.002, 0.002), y + rng.uniform(-0.002, 0.002), 0.03 * rng.uniform(0.92, 1.08),
                    rng.uniform(-0.3, 0.3) + (0 if i % 2 else math.pi), ['moss', 'mustard', 'madder', 'moss'][i], 'ivory', rng)
    # a kairi in each cell, each different, leaning alternately
    cells = [(3 * W / 8, W / 4), (7 * W / 8, W / 4), (W / 8, 3 * W / 4), (5 * W / 8, 3 * W / 4)]
    plan = [('madder', 'indigo', 'moss'), ('indigo', 'madder', 'mustard'), ('mustard', 'madder', 'moss'), ('madder', 'moss', 'indigo')]
    for i, (x, y) in enumerate(cells):
        dye, edge, inner = plan[i]
        jaal_kairi(L, x + rng.uniform(-0.003, 0.003), y + rng.uniform(-0.003, 0.003) - 0.006, 0.066 * rng.uniform(0.93, 1.07),
                   (0.45 if i % 2 else -0.45) + rng.uniform(-0.12, 0.12), 1 if i % 2 else -1, dye, edge, inner, rng)
    # small sprays and a few buds in what is left (no field of clip-art flowers)
    covered = L.alpha > 0.3
    for r, tries in ((0.016, 600), (0.008, 3000), (0.0055, 4000)):
        for _ in range(tries):
            x, y = rng.uniform(0, W), rng.uniform(0, W)
            ix, iy = int(x / px), int(y / px)
            m = int((r + 0.0011) / px) + 1
            win = (np.arange(iy - m, iy + m) % n, np.arange(ix - m, ix + m) % n)
            if covered[np.ix_(*win)].any():
                continue
            a = rng.uniform(0, 2 * math.pi)
            if r > 0.012:  # a small kairi bud, again each different
                jaal_kairi(L, x, y, 0.02 * rng.uniform(0.9, 1.1), a, 1 if rng.random() > 0.5 else -1,
                           ['madder', 'indigo', 'mustard', 'moss'][rng.integers(4)], 'moss', 'mustard', rng)
            elif r > 0.007:  # a three-leaf sprig on a short chain stem
                for k in (-1, 0, 1):
                    b = a + k * 0.6
                    jaal_leaf(L, x + 0.004 * math.cos(b), y + 0.004 * math.sin(b), 0.008, b, 'moss' if k else 'mustard')
            else:  # a bud: two-tone satin teardrop
                idx, lx, ly = L.window(x, y, r, r)
                bx2, by2 = rot(lx, ly, a)
                bud = np.hypot(bx2 / (r * 0.55), by2 / (r * 0.32)) - 1
                L.stitch(idx, aa(bud * r * 0.32, px), shade(['madder', 'indigo', 'mustard'][rng.integers(3)], np.clip(bx2 / r + 0.5, 0, 1)),
                         bx2 / SATIN, 1, 0.9)
            covered[np.ix_(*win)] = True
    # thread shading on the embroidery
    satin = np.abs(np.sin(np.pi * L.phase)) ** 0.6
    loops = 0.5 + 0.5 * np.cos(2 * np.pi * L.phase)
    strand = np.where(L.kind == 1, satin, np.where(L.kind == 2, loops, 0.0))
    stitched = L.kind > 0
    emb = L.col * (0.84 + 0.26 * strand)[..., None]
    # raffal / pashmina twill ground: diagonal ribs (1.2 mm), heathered fibres, soft fuzz
    rib = 0.5 + 0.5 * np.sin(2 * np.pi * (X + Y) / 0.0012)
    heather = fft_noise(n, 0.5, 245, aniso=(1.0, 6.0))
    fuzz = fft_noise(n, 0.9, 246)
    cloud = fft_noise(n, 2.0, 247)
    ground_shade = 0.86 + 0.08 * rib + 0.1 * (heather - 0.5) + 0.06 * (cloud - 0.5)  # fuzz: in the normal map only
    height = np.where(stitched, 0.55 * L.height + 0.35 * strand * L.height, 0.07 * rib + 0.07 * fuzz)
    rough = np.where(L.kind == 1, 0.46, np.where(L.kind == 2, 0.56, 0.95))
    ao = np.full_like(height, 0.92)  # relief lives in the normal map; a flat AO keeps this map small
    out = {}
    for set_id, ground in GROUNDS.items():
        g = srgb(ground) * ground_shade[..., None]
        a = L.alpha[..., None]
        col = emb + g * (1 - a)  # premultiplied embroidery over the ground
        col = col * 0.93 + g.mean(axis=(0, 1)) * 0.07  # a slight fade towards the cloth: old, washed silk
        maps = {'color': encode_srgb(col)}
        if set_id == 'pattern-sozni':
            maps['normal'] = normal_from_height(height, 5.0)
            maps['orm'] = np.clip(np.stack([ao, rough, np.zeros_like(height)], axis=2), 0, 1)
        out[set_id] = maps
    return out


RUG_SIZES = {'runner': (2.6, 0.8), 'medium': (2.0, 1.4), 'large': (3.6, 2.6)}


def rug(n, design, size='medium'):
    """A whole rug drawn in metres (not tiling); colour only (the pile or flat weave comes from a weave set). Three sizes
    (RUG_SIZES, length x width): motif spacing stays at real scale and the layout adapts, so a large room's rug does not
    repeat a small rug's design. The rug's length runs along u."""
    W, H = RUG_SIZES[size]
    if design == 'dhurrie':
        p = {'ground': '#b8a589', 'a': '#8c3a2e', 'b': '#2f4a6a', 'c': '#c9a04e', 'd': '#3c3430', 'e': '#e2d8c6'}
        cv = Canvas(n, W, H, p['ground'], tile=False)
        cv.rect(0, 0, W, H, p['d'])
        cv.rect(0.05, 0.05, W - 0.05, H - 0.05, p['ground'])
        # rows across the width: alternate stripe bands (small lozenges) and rows of large stepped diamonds
        rows = max(3, int(round((H - 0.1) / 0.19)))
        step = (H - 0.1) / rows
        for i in range(rows):
            y = 0.05 + (i + 0.5) * step
            count = int((W - 0.1) / 0.16)
            if i % 2 == 0:
                cv.rect(0.05, y - 0.035, W - 0.05, y + 0.035, p['a'] if i % 4 == 0 else p['b'])
                for k in range(count):
                    diamond(cv, 0.05 + (k + 0.5) * (W - 0.1) / count, y, 0.045, 0.03, p['c'] if (k + i) % 2 else p['e'], stepped=4)
            else:
                big = max(1, int((W - 0.1) / 0.2))
                for k in range(big):
                    x = 0.05 + (k + 0.5) * (W - 0.1) / big
                    diamond(cv, x, y, 0.08, min(0.09, step * 0.45), p['b'] if k % 2 else p['a'], stepped=6)
                    diamond(cv, x, y, 0.035, min(0.04, step * 0.2), p['c'], stepped=3)
    else:
        p = {'field': '#7a1c26', 'border': '#26324a', 'ivory': '#e3d6bb', 'gold': '#c49a48', 'green': '#4b6a46', 'rose': '#b65a5a'}
        cv = Canvas(n, W, H, p['field'], tile=False)
        B = 0.17 if min(W, H) > 1.0 else 0.12  # border width (a runner has a narrower border)
        # field lattice of small chinar leaves and paisleys at real spacing, kept clear of the medallions
        meds = max(1, int(round(W / H))) if W / H > 1.6 else 1
        med_rx, med_ry = min((W - 2 * B) / meds * 0.36, 1.0), min((H - 2 * B) * 0.36, 0.8)
        centres = [(B + (W - 2 * B) * (k + 0.5) / meds, H / 2) for k in range(meds)]
        j = 0
        y = B + 0.08
        while y < H - B - 0.05:
            i = 0
            x = B + 0.08 + (0.057 if j % 2 else 0)
            while x < W - B - 0.05:
                if all(abs(x - cx) / (med_rx * 1.15) + abs(y - cy) / (med_ry * 1.15) >= 1 for cx, cy in centres):
                    if (i + j) % 2:
                        chinar(cv, x, y, 0.024, (i * 0.7) % 1.2 - 0.6, p['green'] if (i + 2 * j) % 3 else p['gold'], p['ivory'], 0)
                    else:
                        paisley(cv, x, y, 0.035, 0.3 if j % 2 else -0.3, p['rose'], p['gold'], p['ivory'], 0)
                x += 0.115
                i += 1
            y += 0.115
            j += 1
        for cx, cy in centres:
            diamond(cv, cx, cy, med_rx, med_ry, p['ivory'], stepped=10)
            diamond(cv, cx, cy, med_rx * 0.93, med_ry * 0.92, p['border'], stepped=10)
            diamond(cv, cx, cy, med_rx * 0.74, med_ry * 0.73, p['field'], stepped=8)
            ring = min(med_rx, med_ry) * 0.33
            for a in range(8):
                ang = a * math.pi / 4
                paisley(cv, cx + ring * 1.3 * math.cos(ang), cy + ring * math.sin(ang), min(0.06, ring * 0.45), ang - math.pi / 2, p['rose'], p['gold'], p['ivory'], 0)
            chinar(cv, cx, cy, min(0.06, ring * 0.45), 0, p['gold'], p['field'], 0)
        q = min(W, H) * 0.17
        for (x, y) in ((B, B), (W - B, B), (B, H - B), (W - B, H - B)):  # quarter medallions in the field corners
            diamond(cv, x, y, q * 1.33, q, p['ivory'], stepped=6)
            diamond(cv, x, y, q * 1.17, q * 0.86, p['border'], stepped=6)
        for (x0, y0, x1, y1) in ((0, 0, W, B), (0, H - B, W, H), (0, 0, B, H), (W - B, 0, W, H)):
            cv.rect(x0, y0, x1, y1, p['border'], soft=0.0)
        g1, g2 = 0.03, B - 0.015
        for (x0, y0, x1, y1) in ((g1, g1, W - g1, g1 + 0.015), (g1, H - g1 - 0.015, W - g1, H - g1), (g1, g1, g1 + 0.015, H - g1),
                                 (W - g1 - 0.015, g1, W - g1, H - g1), (g2, g2, W - g2, g2 + 0.015), (g2, H - g2 - 0.015, W - g2, H - g2),
                                 (g2, g2, g2 + 0.015, H - g2), (W - g2 - 0.015, g2, W - g2, H - g2)):
            cv.rect(x0, y0, x1, y1, p['ivory'], soft=0.0)
        mid = B / 2 + 0.008
        bs = 0.045 if B > 0.15 else 0.034
        for k in range(int((W - 0.3) / 0.115)):
            for (y, a) in ((mid, 0.0), (H - mid, math.pi)):
                paisley(cv, 0.2 + k * 0.115, y, bs, a, p['rose'], p['gold'], p['ivory'], 0)
        for k in range(int((H - 0.35) / 0.12)):
            for (x, a) in ((mid, -math.pi / 2), (W - mid, math.pi / 2)):
                chinar(cv, x, 0.22 + k * 0.12, bs * 0.66, a, p['green'], p['gold'], 0)
    # hand-made: slightly uneven dye (abrash) in bands along the weaving direction, and wear where people walk
    u, v = grid(n)
    abrash = fft_noise(n, 2.2, 152, aniso=(1.0, 8.0))
    cv.col *= (0.9 + 0.16 * abrash)[..., None]
    wear = np.exp(-(((u - 0.5) / 0.3) ** 2 + ((v - 0.5) / 0.3) ** 2))
    cv.col = mix(cv.col, cv.col * 0.85 + 0.08, wear * 0.35)
    return {'color': encode_srgb(cv.col)}


def pattern_lattice(n=512):
    """Two-tone diamond lattice for cushion upholstery (a jacquard look): greyscale, so each cushion takes its own tint."""
    W = 0.12
    cv = Canvas(n, W, W, '#d8d8d8')
    for i in range(4):
        for j in range(4):
            diamond(cv, (i + 0.5 * (j % 2)) * W / 4, (j + 0.5) * W / 4, W / 9, W / 9, '#8e8e8e', 0.6)
            disc(cv, (i + 0.5 * (j % 2)) * W / 4, (j + 0.5) * W / 4, W / 60, '#d8d8d8', 0.8)
    return finish_pattern(cv, weave_seed=161, wool=False, colour_only=True)


def pattern_blanket(n=1024):
    """Gaddi-style woollen blanket check, 0.6 m tile: natural grey and brown blocks crossed by dark and madder-red stripes."""
    W = 0.6
    u, v = grid(n)
    x, y = u * W, v * W

    def bands(t):
        # stripe layout across one repeat, in metres: (start, end, colour key)
        return [(0.0, 0.18, 'grey'), (0.18, 0.2, 'dark'), (0.2, 0.21, 'red'), (0.21, 0.23, 'dark'), (0.23, 0.41, 'brown'),
                (0.41, 0.42, 'white'), (0.42, 0.6, 'grey')]
    pal = {'grey': srgb('#8d8a84'), 'dark': srgb('#2b2724'), 'red': srgb('#8e2f2a'), 'brown': srgb('#6e5a48'), 'white': srgb('#d9d3c7')}
    warp = np.zeros((n, n, 3))
    weft = np.zeros((n, n, 3))
    for a, b, key in bands(None):
        warp += ((x >= a) & (x < b))[..., None] * pal[key]
        weft += ((y >= a) & (y < b))[..., None] * pal[key]
    # twill mixes warp and weft colours: alternate per thread diagonal, softened by the yarn hair
    threads = 160
    rib = ((np.floor(u * threads) + np.floor(v * threads)) % 4) < 2
    col = np.where(rib[..., None], warp * 0.62 + weft * 0.38, weft * 0.62 + warp * 0.38)
    col *= (0.9 + 0.18 * fft_noise(n, 1.0, 171))[..., None]
    return {'color': encode_srgb(col)}


def finish_pattern(cv, weave_seed, wool, relief_strength=2.5, own_relief=False, colour_only=False):
    """Hand-made unevenness on top of the drawing, and (for own-relief patterns) normal and ORM maps from the relief."""
    n = cv.n
    tone = fft_noise(n, 1.8, weave_seed)
    cv.col *= (0.94 + 0.1 * tone)[..., None]
    out = {'color': encode_srgb(cv.col)}
    if colour_only or not own_relief:
        return out
    u, v = grid(n)
    base = 0.5 + 0.5 * np.sin(2 * np.pi * u * 400) * np.sin(2 * np.pi * v * 400)  # the fine ground weave under the stitches
    height = 0.15 * base + cv.relief + 0.1 * fft_noise(n, 0.4, weave_seed + 1)
    out['normal'] = normal_from_height(height, relief_strength)
    out['orm'] = np.stack([0.75 + 0.25 * np.clip(height, 0, 1), 0.92 - 0.12 * (cv.relief > 0.05), np.zeros_like(height)], axis=2)
    return out


SETS = {
    'weave-plain': weave_plain,
    'weave-twill': weave_twill,
    'weave-pile': weave_pile,
    'pattern-kullu': pattern_kullu,
    'pattern-sozni': sozni_jaal,  # also writes pattern-sozni-charcoal and pattern-sozni-maroon (colour only)
    'rug-dhurrie': lambda: rug(1024, 'dhurrie'),
    'rug-kashmiri': lambda: rug(1024, 'kashmiri'),
    'rug-dhurrie-runner': lambda: rug(1024, 'dhurrie', 'runner'),
    'rug-dhurrie-large': lambda: rug(1024, 'dhurrie', 'large'),
    'rug-kashmiri-runner': lambda: rug(1024, 'kashmiri', 'runner'),
    'rug-kashmiri-large': lambda: rug(1024, 'kashmiri', 'large'),
    'pattern-lattice': pattern_lattice,
    'pattern-blanket': pattern_blanket,
}


def main():
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for set_id, make in SETS.items():
        if only and set_id not in only:
            continue
        made = make()
        nested = made if all(isinstance(m, dict) for m in made.values()) else {set_id: made}
        for out_id, maps in nested.items():
            for name, rgb in maps.items():
                path = os.path.join(TEXTURES, out_id, f'{out_id}_{name}_{TAG[rgb.shape[0]]}.jpg')
                save(rgb, path, QUALITY[name])
                print(f'{os.path.relpath(path, ROOT)}  {os.path.getsize(path)} bytes')


if __name__ == '__main__':
    main()
