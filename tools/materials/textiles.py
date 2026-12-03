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
    grey = 0.8 + 0.12 * (tone - 0.5) + 0.07 * (height - 0.5) + 0.05 * (hair - 0.5)
    return {
        'color': encode_srgb(np.repeat(np.clip(grey, 0, 1)[..., None], 3, axis=2)),
        'normal': normal_from_height(height + 0.35 * hair, 2.0),
        'orm': np.clip(np.stack([0.7 + 0.3 * height, np.full_like(u, 0.97), np.zeros_like(u)], axis=2), 0, 1),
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


SOZNI = {'ground': '#ece3d0', 'maroon': '#7d2230', 'rose': '#b84a52', 'leaf': '#4f6b3a', 'gold': '#c99a3e', 'blue': '#3b5a7a',
         'brown': '#6b4a32'}


def pattern_sozni(n=1024):
    """Kashmiri sozni / aari-style embroidery field, 0.4 m tile: an offset lattice of paisleys and chinar leaves with small
    flower sprigs, worked in fine stitches (stitch direction gives the relief) on a pale pashmina-like ground."""
    W = H = 0.4
    cv = Canvas(n, W, H, SOZNI['ground'])
    s = SOZNI
    rng = np.random.default_rng(141)
    # sinuous vines run across the tile (whole periods, so they tile) and carry the motifs
    u, v = grid(n)
    for k in range(4):
        yc = (k + 0.5) * H / 4
        vine = np.abs(v * H - yc - 0.018 * np.sin(2 * np.pi * u * 2 + k * 1.7)) - 0.0012
        cv.paint((slice(None), slice(None)), aa(vine, W / n), s['leaf'], 0.5)
    for row in range(4):
        for col in range(4):
            cx = (col + 0.5 * (row % 2) + 0.25) * W / 4
            cy = (row + 0.5) * H / 4 + 0.018 * math.sin(2 * math.pi * (cx / W) * 2 + row * 1.7)
            if (row + col) % 2 == 0:
                paisley(cv, cx, cy, 0.036, rng.uniform(-0.35, 0.35), [s['rose'], s['blue']][col % 2], s['maroon'], s['gold'])
            else:
                chinar(cv, cx, cy + 0.004, 0.026, rng.uniform(-0.5, 0.5), [s['leaf'], s['brown'], s['gold']][(row + col) % 3], s['gold'] if col % 3 else s['maroon'])
            for j in range(4):  # small flowers along the vine
                fx = cx + W / 8 + (j - 1.5) * 0.012
                fy = cy + 0.022 * math.sin(j * 2.1) + H / 8
                for q in range(5):
                    a = q * 2 * math.pi / 5
                    disc(cv, fx + 0.0035 * math.cos(a), fy + 0.0035 * math.sin(a), 0.0022, [s['rose'], s['blue'], s['gold']][(j + row) % 3], 0.7)
                disc(cv, fx, fy, 0.0015, s['gold'], 0.8)
    # stitch texture: fine diagonal satin stitches inside the embroidered areas
    u, v = grid(n)
    stitch = 0.5 + 0.5 * np.sin(2 * np.pi * (u + v) * 260 + 2.0 * fft_noise(n, 1.4, 142))
    emb = cv.relief > 0.05
    cv.col *= np.where(emb[..., None], (0.9 + 0.16 * stitch)[..., None], 1.0)
    cv.relief = cv.relief * (0.75 + 0.25 * stitch)
    return finish_pattern(cv, weave_seed=143, wool=False, relief_strength=4.0, own_relief=True)


def rug(n, design):
    """A whole rug, 2.0 x 1.4 m, drawn in metres (not tiling); colour only (the pile or flat weave comes from a weave set)."""
    W, H = 2.0, 1.4
    if design == 'dhurrie':
        p = {'ground': '#b8a589', 'a': '#8c3a2e', 'b': '#2f4a6a', 'c': '#c9a04e', 'd': '#3c3430', 'e': '#e2d8c6'}
        cv = Canvas(n, W, H, p['ground'], tile=False)
        # Himalayan flat-weave: banded field with stepped diamonds, a plain border and end bands
        cv.rect(0, 0, W, H, p['d'])
        cv.rect(0.05, 0.05, W - 0.05, H - 0.05, p['ground'])
        for i, (y, c) in enumerate(((0.12, p['a']), (0.32, p['b']), (0.7, p['a']), (1.08, p['b']), (1.28, p['a']))):
            cv.rect(0.05, y - 0.035, W - 0.05, y + 0.035, c)
            for k in range(12):
                diamond(cv, 0.12 + k * 0.16, y, 0.045, 0.03, p['c'] if (k + i) % 2 else p['e'], stepped=4)
        for y in (0.5, 0.9):
            for k in range(9):
                diamond(cv, 0.2 + k * 0.2, y, 0.08, 0.09, p['b'] if k % 2 else p['a'], stepped=6)
                diamond(cv, 0.2 + k * 0.2, y, 0.035, 0.04, p['c'], stepped=3)
    else:
        p = {'field': '#7a1c26', 'border': '#26324a', 'ivory': '#e3d6bb', 'gold': '#c49a48', 'green': '#4b6a46', 'rose': '#b65a5a'}
        cv = Canvas(n, W, H, p['field'], tile=False)
        # field first: a staggered lattice of small chinar leaves and paisleys, then the medallion and corner pieces,
        # then the border frame drawn over the edges (so nothing cuts it)
        for j in range(9):
            for i in range(14):
                x, y = 0.25 + i * 0.115 + (0.057 if j % 2 else 0), 0.25 + j * 0.115
                if x > W - 0.22 or y > H - 0.22:
                    continue
                if abs(x - W / 2) / 0.5 + abs(y - H / 2) / 0.36 < 1:
                    continue
                if (i + j) % 2:
                    chinar(cv, x, y, 0.024, (i * 0.7) % 1.2 - 0.6, p['green'] if (i + 2 * j) % 3 else p['gold'], p['ivory'], 0)
                else:
                    paisley(cv, x, y, 0.035, 0.3 if j % 2 else -0.3, p['rose'], p['gold'], p['ivory'], 0)
        diamond(cv, W / 2, H / 2, 0.46, 0.33, p['ivory'], stepped=10)
        diamond(cv, W / 2, H / 2, 0.43, 0.305, p['border'], stepped=10)
        diamond(cv, W / 2, H / 2, 0.34, 0.24, p['field'], stepped=8)
        for a in range(8):
            ang = a * math.pi / 4
            paisley(cv, W / 2 + 0.15 * math.cos(ang), H / 2 + 0.105 * math.sin(ang), 0.06, ang - math.pi / 2, p['rose'], p['gold'], p['ivory'], 0)
        chinar(cv, W / 2, H / 2, 0.06, 0, p['gold'], p['field'], 0)
        for (x, y) in ((0.17, 0.17), (W - 0.17, 0.17), (0.17, H - 0.17), (W - 0.17, H - 0.17)):  # quarter medallions
            diamond(cv, x, y, 0.24, 0.18, p['ivory'], stepped=6)
            diamond(cv, x, y, 0.21, 0.155, p['border'], stepped=6)
            chinar(cv, x + (0.06 if x < 1 else -0.06), y + (0.045 if y < 0.7 else -0.045), 0.025, 0, p['gold'], p['border'], 0)
        for (x0, y0, x1, y1) in ((0, 0, W, 0.17), (0, H - 0.17, W, H), (0, 0, 0.17, H), (W - 0.17, 0, W, H)):
            cv.rect(x0, y0, x1, y1, p['border'], soft=0.0)
        for (x0, y0, x1, y1) in ((0.03, 0.03, W - 0.03, 0.045), (0.03, H - 0.045, W - 0.03, H - 0.03), (0.03, 0.03, 0.045, H - 0.03),
                                 (W - 0.045, 0.03, W - 0.03, H - 0.03), (0.155, 0.155, W - 0.155, 0.17), (0.155, H - 0.17, W - 0.155, H - 0.155),
                                 (0.155, 0.155, 0.17, H - 0.155), (W - 0.17, 0.155, W - 0.155, H - 0.155)):
            cv.rect(x0, y0, x1, y1, p['ivory'], soft=0.0)
        for k in range(15):
            for (y, a) in ((0.1, 0.0), (H - 0.1, math.pi)):
                paisley(cv, 0.2 + k * 0.115, y, 0.045, a, p['rose'], p['gold'], p['ivory'], 0)
        for k in range(9):
            for (x, a) in ((0.1, -math.pi / 2), (W - 0.1, math.pi / 2)):
                chinar(cv, x, 0.22 + k * 0.12, 0.03, a, p['green'], p['gold'], 0)
    # hand-made: slightly uneven dye (abrash) in bands along the weaving direction, and wear in the middle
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
    'pattern-sozni': pattern_sozni,
    'rug-dhurrie': lambda: rug(1024, 'dhurrie'),
    'rug-kashmiri': lambda: rug(1024, 'kashmiri'),
    'pattern-lattice': pattern_lattice,
    'pattern-blanket': pattern_blanket,
}


def main():
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for set_id, make in SETS.items():
        if only and set_id not in only:
            continue
        for name, rgb in make().items():
            path = os.path.join(TEXTURES, set_id, f'{set_id}_{name}_{TAG[rgb.shape[0]]}.jpg')
            save(rgb, path, QUALITY[name])
            print(f'{os.path.relpath(path, ROOT)}  {os.path.getsize(path)} bytes')


if __name__ == '__main__':
    main()
