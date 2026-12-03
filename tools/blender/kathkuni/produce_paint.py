"""Paints the `produce` atlas (own work, V03b kitchen garden): crop picture cards with alpha, cabbage head and leaf,
tilled soil with seedlings, and a white cell. Deterministic (fixed seed). Runs inside Blender (numpy + image saving).

Each leaf is drawn as a lance shape along a slightly bent midrib, shaded darker at its base and edges, with a pale
midrib, faint veins and grain noise, so the cut-out reads as a real plant at a few metres.
"""
import math
import os

import bpy
import numpy as np

from .produce import CELLS, SIZE, SOIL_ROWS


def _rgb(hex_colour):
    return np.array([int(hex_colour[i:i + 2], 16) / 255 for i in (1, 3, 5)], dtype=np.float32)


class Painter:
    def __init__(self, seed=2026):
        self.img = np.zeros((SIZE, SIZE, 4), dtype=np.float32)
        self.rng = np.random.RandomState(seed)

    def cell(self, name):
        x, y, w, h = CELLS[name]
        return self.img[y:y + h, x:x + w]

    def leaf(self, c, base, angle, length, width, colour, bend=0.0, lobes=0, lobe_depth=0.3, midrib=1.25, tip=1.0, pink_base=None):
        """Draw one leaf into cell array c. base (x, y) px; angle from vertical (radians, + to the right)."""
        h, w = c.shape[:2]
        ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
        dx, dy = math.sin(angle), math.cos(angle)
        px, py = xs - base[0], ys - base[1]
        u = (px * dx + py * dy) / length
        v = px * dy - py * dx
        v = v - bend * length * np.clip(u, 0, 1) ** 2
        shape = np.sin(np.pi * np.clip(u, 0, 1) ** tip) ** 0.65
        if lobes:
            shape = shape * (1 - lobe_depth + lobe_depth * np.abs(np.sin(u * math.pi * lobes)))
        half = width / 2 * shape
        inside = (u > 0.0) & (u < 1.0) & (np.abs(v) < half)
        if not inside.any():
            return
        col = np.broadcast_to(_rgb(colour), (h, w, 3)).copy()
        light = 0.62 + 0.45 * np.clip(u, 0, 1)                               # darker at the base, lit tip
        edge = np.clip(np.abs(v) / np.maximum(half, 1e-3), 0, 1)
        light = light * (1 - 0.22 * edge ** 3)                               # edges roll away from the light
        rib = np.abs(v) < max(1.2, width * 0.035)
        veins = 0.5 + 0.5 * np.sin((u * length * 0.22) - np.abs(v) * 0.55)
        light = light * (0.95 + 0.07 * veins)
        noise = 1 + 0.07 * (self.rng.rand(h, w).astype(np.float32) - 0.5)
        col = col * (light * noise)[..., None]
        col[rib] = np.minimum(col[rib] * midrib + 0.04, 1)
        if pink_base is not None:  # radish: pink-red stalks near the base
            stalk = (u < 0.28) & inside
            col[stalk] = col[stalk] * 0.4 + _rgb(pink_base) * 0.6
        c[inside, :3] = np.clip(col[inside], 0, 1)
        c[inside, 3] = 1.0

    def disc(self, c, centre, radius, colour, shade=True):
        h, w = c.shape[:2]
        x0, x1 = max(0, int(centre[0] - radius) - 1), min(w, int(centre[0] + radius) + 2)
        y0, y1 = max(0, int(centre[1] - radius) - 1), min(h, int(centre[1] + radius) + 2)
        if x0 >= x1 or y0 >= y1:
            return
        sub = c[y0:y1, x0:x1]
        ys, xs = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        d = np.hypot(xs - centre[0], ys - centre[1]) / radius
        inside = d < 1
        light = (1.08 - 0.35 * d) if shade else np.ones_like(d)
        col = _rgb(colour)[None, None, :] * light[..., None]
        sub[inside, :3] = np.clip(col[inside], 0, 1)
        sub[inside, 3] = 1.0

    def fill_transparent(self, c):
        """Give see-through pixels the cell's average leaf colour, so mipmaps do not get dark fringes."""
        mask = c[..., 3] > 0.5
        if mask.any():
            c[~mask, :3] = c[mask, :3].mean(axis=0)

    # --- the crops ---

    def mustard(self, name, flower=False):
        c, r = self.cell(name), self.rng
        size = c.shape[0]
        greens = ('#3f6b2a', '#4a7a30', '#365f24', '#557f35')
        count = 6 if flower else int(r.randint(7, 10))
        angles = sorted(r.uniform(-1.2, 1.2, count), key=abs, reverse=True)  # outer leaves first, centre on top
        for a in angles:
            length = size * (0.42 if flower else 0.55) * (1.15 - 0.35 * abs(a)) * r.uniform(0.9, 1.1)
            self.leaf(c, (size / 2 + r.uniform(-6, 6), 4), a, length, length * r.uniform(0.3, 0.4), greens[r.randint(4)],
                      bend=math.copysign(r.uniform(0.05, 0.2), a), lobes=int(r.randint(0, 3)), lobe_depth=0.15)
        if flower:  # bolted: thin stems with clusters of yellow flowers
            for k in range(4):
                a = r.uniform(-0.35, 0.35)
                length = size * r.uniform(0.75, 0.95)
                self.leaf(c, (size / 2 + r.uniform(-5, 5), 4), a, length, 5, '#5b7d30', midrib=1.0, tip=0.2)
                top = (size / 2 + math.sin(a) * length, 4 + math.cos(a) * length)
                for _ in range(int(r.randint(9, 15))):
                    self.disc(c, (top[0] + r.uniform(-16, 16), top[1] + r.uniform(-20, 6)), r.uniform(3.5, 6.5),
                              ('#e2c22e', '#d8b324', '#ecd04a')[r.randint(3)])
        self.fill_transparent(c)

    def radish(self, name):
        c, r = self.cell(name), self.rng
        size = c.shape[0]
        for a in sorted(r.uniform(-1.0, 1.0, int(r.randint(6, 9))), key=abs, reverse=True):
            length = size * 0.6 * (1.1 - 0.3 * abs(a)) * r.uniform(0.85, 1.1)
            self.leaf(c, (size / 2 + r.uniform(-5, 5), 14), a, length, length * r.uniform(0.26, 0.34),
                      ('#4e7d34', '#44702c', '#5a8a3c')[r.randint(3)], bend=math.copysign(r.uniform(0.05, 0.18), a),
                      lobes=int(r.randint(5, 8)), lobe_depth=0.45, pink_base='#b0505a')
        self.disc(c, (size / 2, 10), 15, '#e8dcd6')       # the white shoulder of the root
        self.disc(c, (size / 2, 15), 11, '#d0858e')       # pink top
        self.fill_transparent(c)

    def garlic(self, name):
        c, r = self.cell(name), self.rng
        size = c.shape[0]
        for a in r.uniform(-0.42, 0.42, int(r.randint(6, 9))):
            length = size * r.uniform(0.7, 0.96)
            self.leaf(c, (size / 2 + r.uniform(-8, 8), 4), a, length, r.uniform(9, 14), ('#8fa87a', '#9fb38a', '#7f9a6c')[r.randint(3)],
                      bend=r.uniform(-0.12, 0.12), midrib=1.12, tip=0.6)
        self.fill_transparent(c)

    def cabbage_leaf(self):
        c, r = self.cell('cabbage_leaf'), self.rng
        size = c.shape[0]
        self.leaf(c, (size / 2, 6), 0.0, size * 0.92, size * 0.86, '#7d9a6a', lobes=3, lobe_depth=0.08, midrib=1.35)
        self.fill_transparent(c)

    def cabbage_head(self):
        c, r = self.cell('cabbage_head'), self.rng
        size = c.shape[0]
        c[..., :3] = _rgb('#8fae7c')
        c[..., 3] = 1.0
        centre = (size / 2, size / 2)
        for ring, (count, radius) in enumerate(((9, 0.62), (7, 0.42), (5, 0.24))):
            for k in range(count):
                a = math.tau * (k + ring * 0.37) / count + r.uniform(-0.1, 0.1)
                base = (centre[0] - math.sin(a) * size * radius * 0.2, centre[1] - math.cos(a) * size * radius * 0.2)
                self.leaf(c, base, a, size * radius, size * radius * 0.95, ('#86a874', '#7d9a6a', '#93b483')[r.randint(3)],
                          bend=0.12, midrib=1.3)
        c[..., 3] = 1.0

    def soil(self):
        c, r = self.cell('soil'), self.rng
        h, w = c.shape[:2]
        ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
        spacing = h / SOIL_ROWS
        d = (ys / spacing) % 1.0                                   # 0.5 is the top of a ridge
        ridge = np.cos((d - 0.5) * math.tau)                         # +1 ridge top, -1 furrow bottom
        clods = r.rand(h, w).astype(np.float32)
        light = 0.72 + 0.22 * ridge + 0.14 * (clods - 0.5) + 0.12 * np.clip(np.cos((d - 0.38) * math.tau), 0, 1)
        base = _rgb('#4a3424')
        c[..., :3] = np.clip(base[None, None, :] * light[..., None], 0, 1)
        c[..., 3] = 1.0
        for row in range(SOIL_ROWS):  # seedlings and young leaves along every ridge, so the rows read as full
            y = (row + 0.5) * spacing
            x = r.uniform(0, 8)
            while x < w:
                tone = ('#5d8a3a', '#4f7a31', '#6c9a44')[r.randint(3)]
                for _ in range(2):
                    self.disc(c, (x + r.uniform(-3, 3), y + r.uniform(-5, 5)), r.uniform(1.8, 3.4), tone)
                x += r.uniform(6, 14)
        for _ in range(140):  # a few weeds and pale stones between the rows
            self.disc(c, (r.uniform(0, w), r.uniform(0, h)), r.uniform(1.2, 2.6), ('#6a7a3a', '#8a7a66')[r.randint(2)])

    def white(self):
        for name in ('white', 'spare'):
            c = self.cell(name)
            c[..., :3] = 0.94 + 0.03 * (self.rng.rand(*c.shape[:2], 1).astype(np.float32) - 0.5)
            c[..., 3] = 1.0


def paint_atlas(path):
    """Paints the atlas and saves it as PNG; returns the path."""
    p = Painter()
    p.mustard('mustard_a')
    p.mustard('mustard_b')
    p.mustard('mustard_c')
    p.mustard('mustard_flower', flower=True)
    p.radish('radish_a')
    p.radish('radish_b')
    p.garlic('garlic_a')
    p.garlic('garlic_b')
    p.cabbage_leaf()
    p.cabbage_head()
    p.soil()
    p.white()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    image = bpy.data.images.new(os.path.basename(path), SIZE, SIZE, alpha=True)
    image.pixels.foreach_set(np.ascontiguousarray(p.img, dtype=np.float32).ravel())
    image.filepath_raw = path
    image.file_format = 'PNG'
    image.save()
    bpy.data.images.remove(image)
    return path
