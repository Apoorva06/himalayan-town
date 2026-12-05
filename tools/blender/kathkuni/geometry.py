"""Collects boxes and polygons into one mesh per material (few draw calls, deterministic)."""
import math

from .produce import WHITE_UV

# V03b farm produce: hand-picked colours (own work) carried as vertex colours on the one `produce` material.
PALETTE = {
    'cabbage': '#7d9a6a', 'cabbage_dark': '#4f6e45', 'mustard': '#3f6b2a', 'mustard_flower': '#d9b92e',
    'radish_leaf': '#4e7d34', 'radish_root': '#e9e0d8', 'garlic': '#9fb38a', 'maize': '#e3a92a', 'maize_deep': '#c9831c',
    'chilli': '#b8241c', 'chilli_dark': '#7e1712', 'pumpkin': '#d9731f', 'pumpkin_pale': '#c99a4a', 'stem': '#5b4a2a',
    'apple': '#a8302a', 'apple_green': '#9aa53a', 'string': '#8b7a5a',
    'card': '#ffffff',      # picture cards and soil: the atlas carries the colour, the vertex only varies brightness
    'bed_mix': '#4d5a33',   # medium/distant beds: planted earth seen from afar
}


def palette_rgb(name, shade=1.0):
    """sRGB 0..1 colour of a palette entry, scaled by shade (hand variation)."""
    hex_colour = PALETTE[name]
    return tuple(min(1.0, int(hex_colour[i:i + 2], 16) / 255 * shade) for i in (1, 3, 5))


class Builder:
    def __init__(self):
        self.parts = {}  # material -> (vertices, faces)
        self.colours = {}  # material -> one sRGB colour per vertex (only the vertex-coloured `produce`)
        self.vertex_uvs = {}  # material -> one atlas UV per vertex (only `produce`, which uses the produce atlas)

    def poly(self, material, points, faces):
        verts, out = self.parts.setdefault(material, ([], []))
        base = len(verts)
        verts.extend(tuple(round(c, 5) for c in p) for p in points)
        out.extend(tuple(base + i for i in f) for f in faces)

    def coloured(self, material, points, faces, name, shade=1.0, uvs=None):
        """Polygons that carry a palette colour per vertex (farm produce) and an atlas UV per vertex: a picture in
        kathkuni/produce.py's atlas, or its plain white cell (then the vertex colour is the whole colour)."""
        self.poly(material, points, faces)
        self.colours.setdefault(material, []).extend([palette_rgb(name, shade)] * len(points))
        self.vertex_uvs.setdefault(material, []).extend(list(uvs) if uvs else [WHITE_UV] * len(points))

    def box(self, material, x0, y0, z0, x1, y1, z1, skip=()):
        """Axis-aligned box. skip names hidden faces: bottom top front back left right."""
        x0, x1 = sorted((x0, x1))
        y0, y1 = sorted((y0, y1))
        z0, z1 = sorted((z0, z1))
        p = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
             (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        faces = dict(bottom=(0, 3, 2, 1), top=(4, 5, 6, 7), front=(0, 1, 5, 4),
                     back=(2, 3, 7, 6), left=(3, 0, 4, 7), right=(1, 2, 6, 5))
        self.poly(material, p, [f for name, f in faces.items() if name not in skip])

    def beam(self, material, a, b, width, height):
        """A square-section timber from point a to point b (any direction)."""
        ax, ay, az = a
        dx, dy, dz = b[0] - ax, b[1] - ay, b[2] - az
        length = math.sqrt(dx * dx + dy * dy + dz * dz)
        d = (dx / length, dy / length, dz / length)
        ref = (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0)
        u = _unit(_cross(d, ref))
        v = _cross(u, d)
        pts = []
        for end in (a, b):
            for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                pts.append(tuple(end[i] + u[i] * su * width / 2 + v[i] * sv * height / 2 for i in range(3)))
        self.poly(material, pts, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])

    def slab(self, material, quad, thickness, hidden=False):
        """A flat four-cornered slab (counter-clockwise seen from above), extruded downwards."""
        pts = list(quad) + [(x, y, z - thickness) for x, y, z in quad]
        faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        if hidden:  # a slate's underside and upper edge are covered by boarding and the next row
            faces = [faces[0], faces[2], faces[3], faces[5]]
        self.poly(material, pts, faces)


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _unit(a):
    n = math.sqrt(sum(c * c for c in a))
    return tuple(c / n for c in a)
