"""Kath-Kuni two-storey house. Blender axes: X width, -Y front, Z up. Metres.

lod 0: individual stones, slates, balusters, cross-ties and carved pendants.
lod 1: same silhouette; fine detail is merged or dropped.
"""
import math
import random

from .geometry import Builder
from .ornament import Ornament
from .params import HouseParams


class House(Ornament):
    def __init__(self, p: HouseParams, lod: int):
        self.p, self.lod = p, lod
        self.g = Builder()
        self.anchors = {}
        self.rng = random.Random(p.seed)
        self.hw, self.hd = p.width / 2, p.depth / 2
        self.floor = p.plinth + p.lower_height   # gallery floor level
        self.eave = self.floor + p.upper_height  # top of upper walls

    def build(self):
        self.plinth()
        self.kath_kuni_walls()
        self.lower_openings()
        self.upper_storey()
        self.gallery()
        self.roof()
        self.stair()
        self.details()
        return self.g, self.anchors

    # four wall faces: (start corner, direction along the wall, outward normal, length)
    def faces(self, hw, hd):
        return [((-hw, -hd), (1, 0), (0, -1), 2 * hw), ((hw, -hd), (0, 1), (1, 0), 2 * hd),
                ((hw, hd), (-1, 0), (0, 1), 2 * hw), ((-hw, hd), (0, -1), (-1, 0), 2 * hd)]

    def on_face(self, face, material, u0, u1, z0, z1, d0, d1, skip=()):
        """Box placed on a wall face: u along the wall, d outward from the wall plane.

        In skip, "back" means the side against the wall, whichever way that wall faces.
        """
        (sx, sy), (ax, ay), (nx, ny), _ = face
        inward = {(0, -1): 'back', (1, 0): 'left', (0, 1): 'front', (-1, 0): 'right'}[(nx, ny)]
        skip = tuple(inward if name == 'back' else name for name in skip)
        xs = (sx + ax * u0 + nx * d0, sx + ax * u1 + nx * d1)
        ys = (sy + ay * u0 + ny * d0, sy + ay * u1 + ny * d1)
        self.g.box(material, xs[0], ys[0], z0, xs[1], ys[1], z1, skip)

    def plinth(self):
        p, out = self.p, self.p.plinth_projection
        hw, hd = self.hw + out, self.hd + out
        self.g.box('shadow', -hw + 0.14, -hd + 0.14, 0, hw - 0.14, hd - 0.14, p.plinth)
        courses = 3
        for i in range(courses):
            z0, z1 = i * p.plinth / courses, (i + 1) * p.plinth / courses
            for face in self.faces(hw, hd):
                if self.lod == 0:
                    self.stones(face, z0, z1, 0, face[3], 0.22, size=0.85)
                else:
                    # stop short of the far corner: the next face covers it, so no two surfaces coincide
                    self.on_face(face, 'stone', 0, face[3] - 0.22, z0, z1 - 0.012, -0.22, 0)
        # flat stone coping
        self.g.box('stone', -hw, -hd, p.plinth - 0.04, hw, hd, p.plinth + 0.005, skip=('bottom',))

    def kath_kuni_walls(self):
        """Alternating dry-stone and deodar courses. Beams run past both corners (the 'kuni' joint)."""
        p, z = self.p, self.p.plinth
        self.g.box('shadow', -self.hw + 0.17, -self.hd + 0.17, p.plinth, self.hw - 0.17, self.hd - 0.17, self.floor)
        courses = []
        while z < self.floor - 0.01:
            for kind, height in (('timber', p.timber_course), ('stone', p.stone_course)):
                if z >= self.floor - 0.01:
                    break
                top = min(z + height, self.floor)
                if self.floor - top < p.timber_course:  # absorb a thin leftover
                    top = self.floor
                courses.append((kind, z, top))
                z = top
        for index, (kind, z0, z1) in enumerate(courses):
            for side, face in enumerate(self.faces(self.hw, self.hd)):
                length = face[3]
                if kind == 'stone':
                    if self.lod == 0:
                        self.stones(face, z0, z1, 0.30, length - 0.30, 0.2, size=0.66)
                    else:
                        self.on_face(face, 'stone', 0.30, length - 0.30, z0, z1, -0.2, -0.008)
                    # large shaped corner stone, alternating long side course by course
                    long = 0.42 if (index // 2 + side) % 2 else 0.30
                    self.on_face(face, 'stone', 0.0, long, z0 + 0.008, z1 - 0.008, -0.24, 0.018, skip=('bottom', 'back'))
                    self.on_face(face, 'stone', length - 0.30, length - 0.02, z0 + 0.008, z1 - 0.008, -0.2, 0.006, skip=('bottom', 'back'))
                else:
                    # outer beam, protruding past the corner; a 1.5 cm lift on two sides reads as interlocking
                    lift = 0.012 if side % 2 else 0.0
                    over = p.corner_protrusion
                    self.hewn(face, 'timber', 0.02, length - 0.02, z0 + lift, z1 + lift - 0.012, -0.17, 0.035)
                    # corner ends: one direction rides high and the other low, swapping every course
                    high = (index // 2 + side) % 2
                    mid = (z0 + z1) / 2
                    lo, hi = (mid - 0.02, z1 + 0.035) if high else (z0 - 0.035, mid + 0.02)
                    for a, b in ((-over, 0.24), (length - 0.24, length + over)):
                        self.hewn(face, 'timber', a, b, lo, hi, -0.13, 0.085)
                        if self.lod == 0:
                            self.stud(face, 0.07 if a < 0 else length - 0.07, (lo + hi) / 2, 0.085, 0.04, 0.035)
                    if self.lod == 0:  # cross-tie ends that lock the two parallel beams together
                        count = max(2, int(length / 1.7))
                        for k in range(1, count):
                            u = length * k / count + self.rng.uniform(-0.15, 0.15)
                            self.on_face(face, 'carved', u - 0.07, u + 0.07, z0 + lift + 0.015, z1 + lift - 0.028, -0.05, 0.07, skip=('back', 'bottom'))

    def framed_opening(self, face, u, z, width, height, layers=2, glow=False, shutter=True, carved=False):
        """A deep wooden reveal: nested frames round a recessed panel, optionally richly carved."""
        layers = layers if self.lod == 0 else 1
        panel = 'glow' if glow else ('carved' if shutter else 'shadow')
        self.on_face(face, panel, u - width / 2, u + width / 2, z, z + height, 0.0, 0.045, skip=('back',))
        for k in range(layers):
            t = 0.07
            hw, top, bottom = width / 2 + k * t, z + height + k * t, z - k * t
            depth = 0.14 - k * 0.028
            material = 'carved' if k % 2 else 'timber'
            self.on_face(face, material, u - hw - t, u - hw, bottom - t, top + t, 0.0, depth, skip=('back',))
            self.on_face(face, material, u + hw, u + hw + t, bottom - t, top + t, 0.0, depth, skip=('back',))
            self.on_face(face, material, u - hw, u + hw, top, top + t, 0.0, depth, skip=('back',))
            self.on_face(face, material, u - hw, u + hw, bottom - t, bottom, 0.0, depth, skip=('back',))
        extra = layers * 0.07
        lintel = z + height + extra
        self.hewn(face, 'timber', u - width / 2 - extra - 0.12, u + width / 2 + extra + 0.12, lintel, lintel + 0.11, 0.0, 0.18)
        if glow:
            for off in (-width / 6, width / 6):
                self.on_face(face, 'timber', u + off - 0.018, u + off + 0.018, z, z + height, 0.045, 0.072, skip=('back',))
            self.on_face(face, 'timber', u - width / 2, u + width / 2, z + height * 0.6, z + height * 0.6 + 0.035, 0.045, 0.072, skip=('back',))
        if not (carved and self.lod == 0):
            return
        # little carved arch inside the top of the opening
        self.cusped_arch(face, u - width / 2, u + width / 2, z + height, min(0.3, height * 0.3), 0.05, 0.09)
        # bead carving down both jambs and along the lintel
        jamb = width / 2 + 0.035
        count = int(height / 0.12)
        for k in range(count):
            for side in (-1, 1):
                self.stud(face, u + side * jamb, z + height * (k + 0.5) / count, 0.14, 0.032)
        span = width / 2 + extra + 0.06
        count = int(2 * span / 0.12)
        for k in range(count):
            self.stud(face, u - span + 2 * span * (k + 0.5) / count, lintel + 0.055, 0.18, 0.036)
        # carved pediment above the lintel
        base, half = lintel + 0.11, width / 2 + 0.1
        pts = [self.pt(face, u + du, base + dz, 0.09) for du, dz in ((-half, 0), (half, 0), (half * 0.45, 0.09), (0, 0.2), (-half * 0.45, 0.09))]
        self.g.poly('carved', pts, [(0, 1, 2, 3, 4)])
        self.stud(face, u, base + 0.075, 0.09, 0.06, 0.035, 'timber')

    def lower_openings(self):
        p = self.p
        front, right, back, left = self.faces(self.hw, self.hd)
        door_u = p.width * p.door_position
        z = p.plinth + 0.15
        self.framed_opening(front, door_u, z, 1.0, 1.55, layers=3, carved=True)
        if self.lod == 0:  # two carved leaves with panels, studs and a ring handle
            self.on_face(front, 'shadow', door_u - 0.012, door_u + 0.012, z, z + 1.55, 0.045, 0.058, skip=('back',))
            for leaf in (-0.25, 0.25):
                for pz in (0.28, 0.72, 1.12):
                    c = door_u + leaf
                    ring = [(c - 0.15, z + pz), (c, z + pz - 0.17), (c + 0.15, z + pz), (c, z + pz + 0.17)]
                    for i in range(4):
                        self.strip(front, 'timber', ring[i], ring[(i + 1) % 4], 0.03, 0.045, 0.068)
                    self.stud(front, c, z + pz, 0.045, 0.07, 0.04)
            self.stud(front, door_u + 0.09, z + 0.9, 0.07, 0.045, 0.05, 'timber')
        self.anchors['DOOR_01'] = (-self.hw + door_u, -self.hd - 0.15, p.plinth)
        self.anchors['SIGN_ANCHOR'] = (-self.hw + door_u, -self.hd - 0.24, p.plinth + 2.28)
        # the lower floor keeps cattle and stores: only small vents
        for face, u in ((front, p.width * 0.58), (back, p.width * 0.3), (back, p.width * 0.7), (left, p.depth * 0.5), (right, p.depth * 0.5)):
            self.framed_opening(face, u, p.plinth + 1.25, 0.34, 0.4, layers=2, shutter=False)
        x = -self.hw + door_u
        steps = 4
        for i in range(steps):
            top = p.plinth * (steps - i) / steps
            y0 = -self.hd - p.plinth_projection - 0.3 * (i + 1)
            self.g.box('stone', x - 0.75, y0, 0, x + 0.75, y0 + 0.31, top, skip=('bottom',))

    def upper_storey(self):
        p = self.p
        hw, hd = self.hw - 0.04, self.hd - 0.04
        self.g.box('shadow', -hw + 0.05, -hd + 0.05, self.floor, hw - 0.05, hd - 0.05, self.eave)
        for face in self.faces(hw, hd):
            length = face[3]
            if self.lod == 0:  # vertical deodar planks
                count = int(length / 0.31)
                for k in range(count):
                    u0, u1 = length * k / count, length * (k + 1) / count
                    self.on_face(face, 'carved', u0 + 0.006, u1 - 0.006, self.floor, self.eave, -0.05, self.rng.uniform(-0.008, 0.006), skip=('back', 'bottom', 'top'))
            else:
                self.on_face(face, 'carved', 0, length, self.floor, self.eave, -0.05, 0, skip=('back',))
            for z in (self.floor + 0.05, self.eave - 0.2):
                self.on_face(face, 'timber', -0.06, length + 0.06, z, z + 0.11, -0.02, 0.05, skip=('back',))
        front, right, back, left = self.faces(hw, hd)
        for u in (0.17, 0.39, 0.83):
            self.framed_opening(front, p.width * u, self.floor + 0.72, 0.9, 1.05, glow=True, carved=True)
        self.framed_opening(front, p.width * 0.62, self.floor + 0.14, 0.85, 1.75, layers=2, carved=True)
        for u in (0.28, 0.72):
            self.framed_opening(back, p.width * u, self.floor + 0.78, 0.78, 0.95, glow=True, carved=True)
        for face in (left, right):
            self.framed_opening(face, p.depth * 0.5, self.floor + 0.72, 0.9, 1.05, glow=True, carved=True)

    def stair_bay(self):
        """The front gallery bay the stair arrives at: returns (bay count, bay index, centre x)."""
        p = self.p
        length = 2 * (self.hw + p.gallery_reach)
        bays = max(2, round(length / p.bay_width))
        index = bays - 2
        step = (length - 0.14) / bays
        return bays, index, -length / 2 + 0.07 + step * (index + 0.5)

    # --- gallery layout (shared by every detail level) ---
    ORDER = ('front', 'right', 'back', 'left')

    def gallery_span(self, name):
        """(u0, u1) of a gallery side along its outer face. A side stops at the plane of a neighbouring
        wall that has no gallery, so nothing projects into the air (V02 fix found in the V03 review)."""
        sides, reach = self.p.gallery_sides, self.p.gallery_reach
        i = self.ORDER.index(name)
        length = self.faces(self.hw + reach, self.hd + reach)[i][3]
        u0 = 0.0 if self.ORDER[i - 1] in sides else reach
        u1 = length if self.ORDER[(i + 1) % 4] in sides else length - reach
        return u0, u1

    def gallery_ends(self):
        """Faces closing a gallery where it stops at a wall without a gallery.

        Each is (face, wall_at_start): a face in that wall's plane, reach long, between the gallery's
        outer corner and the wall; wall_at_start says which end touches the wall.
        """
        sides, reach = self.p.gallery_sides, self.p.gallery_reach
        walls = self.faces(self.hw, self.hd)
        ends = []
        for i, name in enumerate(self.ORDER):
            if name not in sides:
                continue
            for j, after in (((i + 1) % 4, True), ((i - 1) % 4, False)):
                if self.ORDER[j] in sides:
                    continue
                (sx, sy), (ax, ay), normal, length = walls[j]
                if after:   # the gallery ends where wall j begins: the end lies just before its start
                    ends.append((((sx - ax * reach, sy - ay * reach), (ax, ay), normal, reach), False))
                else:       # the gallery starts where wall j ends: the end lies just past its end
                    ends.append((((sx + ax * length, sy + ay * length), (ax, ay), normal, reach), True))
        return ends

    def capital_reach(self, name, u):
        """How far a pillar's capital spreads before/after the post: up to the head beam's end where the side stops."""
        reach, (u0, u1) = self.p.gallery_reach, self.gallery_span(name)
        length = self.faces(self.hw + reach, self.hd + reach)[self.ORDER.index(name)][3]
        before = min(0.2, u - u0 + 0.045) if u0 > 0 else 0.2
        after = min(0.2, u1 - u + 0.045) if u1 < length else 0.2
        return before, after

    def gallery_corners(self):
        """Outer corners where two galleries meet: (x sign, y sign). They get a diagonal joist."""
        sides = self.p.gallery_sides
        signs = {('front', 'right'): (1, -1), ('right', 'back'): (1, 1), ('back', 'left'): (-1, 1), ('left', 'front'): (-1, -1)}
        return [sign for (a, b), sign in signs.items() if a in sides and b in sides]

    def corner_joist(self, sx, sy, material_strut='carved'):
        """A diagonal joist under the deck corner plus a strut down to the wall corner."""
        reach, z = self.p.gallery_reach, self.floor
        cx, cy = sx * self.hw, sy * self.hd
        ox, oy = sx * (self.hw + reach + 0.08), sy * (self.hd + reach + 0.08)
        self.g.beam('timber', (cx, cy, z - 0.095), (ox, oy, z - 0.095), 0.16, 0.15)
        mx, my = cx + (ox - cx) * 0.55, cy + (oy - cy) * 0.55
        self.g.beam(material_strut, (cx, cy, z - 0.5), (mx, my, z - 0.18), 0.1, 0.1)

    def gallery(self):
        """Wraparound gallery: joists, deck, carved railing, turned pillars, cusped arches.

        The random numbers the rest of the house uses (roof slates, stair, details) must not shift when the
        gallery changes, or the approved V02 house would change too. So the V02 gallery's draws are replayed
        on a throwaway builder first, and the house continues from that same random state afterwards.
        """
        start = self.rng.getstate()
        builder, self.g = self.g, Builder()
        self._v02_gallery()
        self.g = builder
        after = self.rng.getstate()
        self.rng.setstate(start)
        self._gallery()
        self.rng.setstate(after)

    def _gallery(self):
        p, reach = self.p, self.p.gallery_reach
        hw, hd = self.hw + reach, self.hd + reach
        z = self.floor
        rail = z + 0.92
        head = self.eave - 0.12
        faces = dict(zip(self.ORDER, self.faces(hw, hd)))
        walls = dict(zip(self.ORDER, self.faces(self.hw, self.hd)))
        for number, name in enumerate(p.gallery_sides):
            face, wall = faces[name], walls[name]
            u0, u1 = self.gallery_span(name)
            length = u1 - u0
            count = max(3, round(wall[3] / (1.15 if self.lod == 0 else 2.2)))
            for k in range(count + 1):
                u = 0.08 + (wall[3] - 0.16) * k / count
                self.hewn(wall, 'timber', u - 0.08, u + 0.08, z - 0.17, z - 0.02, -0.05, reach + 0.1)
                self.on_face(wall, 'carved', u - 0.065, u + 0.065, z - 0.31, z - 0.17, 0.0, reach * 0.58, skip=('back',))
                self.on_face(wall, 'carved', u - 0.052, u + 0.052, z - 0.43, z - 0.31, 0.0, reach * 0.3, skip=('back',))
            self.on_face(face, 'carved', u0, u1, z - 0.02, z + 0.06, -reach - 0.02, 0)
            self.hewn(face, 'timber', u0, u1, z - 0.11, z + 0.08, -0.11, 0.045)
            self.hewn(face, 'timber', u0, u1, head, head + 0.17, -0.17, 0.045)
            bays = max(2, round(length / p.bay_width))
            posts = [u0 + 0.07 + (length - 0.14) * k / bays for k in range(bays + 1)]
            for u in posts:
                self.turned_pillar(face, u, z + 0.06, head, -0.075, self.capital_reach(name, u))
            open_bay = self.stair_bay()[1] if name == 'front' else None
            for k in range(bays):
                a, b = posts[k] + 0.065, posts[k + 1] - 0.065
                self.cusped_arch(face, a, b, head, 0.52, -0.1, -0.045)
                if k == open_bay:  # the way in from the stair
                    continue
                self.hewn(face, 'timber', a - 0.02, b + 0.02, rail, rail + 0.095, -0.13, 0.02)
                self.hewn(face, 'timber', a - 0.02, b + 0.02, z + 0.19, z + 0.26, -0.1, -0.025)
                self.railing_panel(face, a + 0.01, b - 0.01, z + 0.26, rail, (k + number) % 2)
            if self.lod == 0:  # hanging carved valance below the gallery edge
                self.valance(face, u0, u1)
        for number, (end, wall_first) in enumerate(self.gallery_ends()):
            # closing end: deck edge and head beam run to the wall, a post stands against the wall,
            # and a railing bay fills the gap between it and the gallery's corner pillar
            self.hewn(end, 'timber', 0, reach, z - 0.11, z + 0.08, -0.11, 0.045)
            self.hewn(end, 'timber', 0, reach, head, head + 0.17, -0.17, 0.045)
            post = (0.0, 0.11) if wall_first else (reach - 0.11, reach)
            self.hewn(end, 'timber', post[0], post[1], z + 0.06, head, -0.14, 0.0)
            a, b = (post[1] + 0.01, reach - 0.14) if wall_first else (0.14, post[0] - 0.01)
            self.cusped_arch(end, a, b, head, 0.52, -0.1, -0.045)
            self.hewn(end, 'timber', a - 0.02, b + 0.02, rail, rail + 0.095, -0.13, 0.02)
            self.hewn(end, 'timber', a - 0.02, b + 0.02, z + 0.19, z + 0.26, -0.1, -0.025)
            self.railing_panel(end, a + 0.01, b - 0.01, z + 0.26, rail, number % 2)
            if self.lod == 0:
                self.valance(end, 0, reach)
        for sx, sy in self.gallery_corners():
            self.corner_joist(sx, sy)

    def _v02_gallery(self):
        """The V02 gallery, kept only to replay its random numbers (see gallery()). Its geometry is thrown away."""
        p, reach = self.p, self.p.gallery_reach
        hw, hd = self.hw + reach, self.hd + reach
        z = self.floor
        faces = dict(zip(('front', 'right', 'back', 'left'), self.faces(hw, hd)))
        walls = dict(zip(('front', 'right', 'back', 'left'), self.faces(self.hw, self.hd)))
        for number, name in enumerate(p.gallery_sides):
            face, wall = faces[name], walls[name]
            length = face[3]
            count = max(3, round(wall[3] / (1.15 if self.lod == 0 else 2.2)))
            for k in range(count + 1):
                u = 0.08 + (wall[3] - 0.16) * k / count
                self.hewn(wall, 'timber', u - 0.08, u + 0.08, z - 0.17, z - 0.02, -0.05, reach + 0.1)
                self.on_face(wall, 'carved', u - 0.065, u + 0.065, z - 0.31, z - 0.17, 0.0, reach * 0.58, skip=('back',))
                self.on_face(wall, 'carved', u - 0.052, u + 0.052, z - 0.43, z - 0.31, 0.0, reach * 0.3, skip=('back',))
            self.on_face(face, 'carved', 0, length, z - 0.02, z + 0.06, -reach - 0.02, 0)
            self.hewn(face, 'timber', 0, length, z - 0.11, z + 0.08, -0.11, 0.045)
            rail = z + 0.92
            head = self.eave - 0.12
            self.hewn(face, 'timber', 0, length, head, head + 0.17, -0.17, 0.045)
            bays = max(2, round(length / p.bay_width))
            posts = [0.07 + (length - 0.14) * k / bays for k in range(bays + 1)]
            for u in posts:
                self.turned_pillar(face, u, z + 0.06, head, -0.075)
            open_bay = self.stair_bay()[1] if name == 'front' else None
            for k in range(bays):
                a, b = posts[k] + 0.065, posts[k + 1] - 0.065
                self.cusped_arch(face, a, b, head, 0.52, -0.1, -0.045)
                if k == open_bay:  # the way in from the stair
                    continue
                self.hewn(face, 'timber', a - 0.02, b + 0.02, rail, rail + 0.095, -0.13, 0.02)
                self.hewn(face, 'timber', a - 0.02, b + 0.02, z + 0.19, z + 0.26, -0.1, -0.025)
                self.railing_panel(face, a + 0.01, b - 0.01, z + 0.26, rail, (k + number) % 2)
            if self.lod == 0:  # hanging carved valance below the gallery edge
                count = int(length / 0.24)
                for k in range(count):
                    u = length * (k + 0.5) / count
                    drop = 0.13 + 0.05 * (k % 2) + self.rng.uniform(-0.012, 0.012)
                    shape = [(-0.1, 0), (-0.092, -drop * 0.6), (-0.05, -drop * 0.92), (0, -drop), (0.05, -drop * 0.92), (0.092, -drop * 0.6), (0.1, 0)]
                    pts = [self.pt(face, u + du, z - 0.1 + dz, 0.04) for du, dz in shape]
                    self.g.poly('timber' if k % 2 else 'carved', pts, [tuple(range(len(shape)))])

    def valance(self, face, u0, u1):
        """Hanging carved valance below the gallery edge."""
        z, length = self.floor, u1 - u0
        count = max(2, int(length / 0.24))
        for k in range(count):
            u = u0 + length * (k + 0.5) / count
            drop = 0.13 + 0.05 * (k % 2) + self.rng.uniform(-0.012, 0.012)
            shape = [(-0.1, 0), (-0.092, -drop * 0.6), (-0.05, -drop * 0.92), (0, -drop), (0.05, -drop * 0.92), (0.092, -drop * 0.6), (0.1, 0)]
            pts = [self.pt(face, u + du, z - 0.1 + dz, 0.04) for du, dz in shape]
            self.g.poly('timber' if k % 2 else 'carved', pts, [tuple(range(len(shape)))])

    def roof(self):
        """Gable roof of overlapping slates, ridge along X, flatter flared skirt at the eaves."""
        p = self.p
        reach = p.gallery_reach
        half_x = self.hw + reach + p.roof_gable_overhang
        eave_y = self.hd + reach + p.roof_eave_overhang
        break_y = self.hd + reach * 0.35
        z_eave = self.eave - 0.04
        z_break = z_eave + (eave_y - break_y) * math.tan(math.radians(p.flare_pitch))
        z_ridge = z_break + break_y * math.tan(math.radians(p.pitch))
        self.z_ridge, self.break_y, self.z_break = z_ridge, break_y, z_break
        for sign in (-1, 1):
            tip_y, z_tip = eave_y + 0.3, z_eave + 0.045
            segments = (((sign * tip_y, z_tip), (sign * eave_y, z_eave), 1), ((sign * eave_y, z_eave), (sign * break_y, z_break), 3), ((sign * break_y, z_break), (0.0, z_ridge), 6))
            for (y0, z0), (y1, z1), rows in segments:
                def quad(x0, x1, t0, t1, lift):
                    a = (x0, y0 + (y1 - y0) * t0, z0 + (z1 - z0) * t0 + lift)
                    b = (x1, a[1], a[2])
                    c = (x1, y0 + (y1 - y0) * t1, z0 + (z1 - z0) * t1 + lift * 0.25)
                    d = (x0, c[1], c[2])
                    return (a, b, c, d) if sign < 0 else (d, c, b, a)
                self.g.slab('timber', quad(-half_x, half_x, 0, 1, 0.0), 0.07)  # roof boarding
                if self.lod != 0:
                    self.g.slab('slate', quad(-half_x - 0.02, half_x + 0.02, 0, 1, 0.07), 0.05)
                    continue
                for row in range(rows):
                    x = -half_x - 0.02 - (0.2 if row % 2 else 0)
                    while x < half_x:
                        width = self.rng.uniform(0.52, 0.84)
                        a, b = max(x, -half_x - 0.02), min(x + width, half_x + 0.02)
                        if b - a > 0.08:
                            drop = self.rng.uniform(-0.04, 0.03)
                            self.g.slab('slate', quad(a + 0.008, b - 0.008, row / rows + drop / 3, min(1.0, (row + 1.18) / rows), 0.085 + self.rng.uniform(0, 0.012)), 0.035, hidden=True)
                        x += width
        # gable end walls and barge boards
        for sx in (-1, 1):
            x = sx * (self.hw - 0.04)
            pts = [(x, -self.hd, self.eave - 0.02), (x, self.hd, self.eave - 0.02), (x, break_y * 0.82, z_break - 0.02), (x, 0, z_ridge - 0.12), (x, -break_y * 0.82, z_break - 0.02)]
            inner = [(px - sx * 0.08, py, pz) for px, py, pz in pts]
            n = len(pts)
            faces = [tuple(range(n)) if sx > 0 else tuple(reversed(range(n))), tuple(range(2 * n - 1, n - 1, -1)) if sx > 0 else tuple(range(n, 2 * n))]
            faces += [(i, i + n, (i + 1) % n + n, (i + 1) % n) if sx > 0 else (i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
            self.g.poly('carved', pts + inner, faces)
            if self.lod == 0:
                for k in range(-6, 7):  # gable plank joints
                    y = k * 0.38
                    if abs(y) < self.hd - 0.1:
                        top = z_ridge - 0.2 - abs(y) * math.tan(math.radians(p.pitch))
                        self.g.box('timber', x, y - 0.015, self.eave, x + sx * 0.02, y + 0.015, max(top, self.eave + 0.05))
            bx = sx * (half_x - 0.03)
            for sy in (-1, 1):
                self.g.beam('timber', (bx, sy * (eave_y + 0.3), z_eave + 0.005), (bx, sy * eave_y, z_eave - 0.04), 0.07, 0.18)
                self.g.beam('timber', (bx, sy * eave_y, z_eave - 0.04), (bx, sy * break_y, z_break - 0.03), 0.07, 0.18)
                self.g.beam('timber', (bx, sy * break_y, z_break - 0.03), (bx, 0, z_ridge - 0.03), 0.07, 0.18)
            self.g.beam('carved', (bx, 0, z_ridge - 0.05), (bx + sx * 0.2, 0, z_ridge + 0.42), 0.09, 0.09)  # upturned ridge horn
        # wooden ridge beam with a broken line of snow
        self.g.box('timber', -half_x - 0.05, -0.11, z_ridge + 0.04, half_x + 0.05, 0.11, z_ridge + 0.2)
        x = -half_x
        while x < half_x - 0.3:
            length = self.rng.uniform(0.7, 1.7)
            end = min(x + length, half_x)
            self.g.box('snow', x, -self.rng.uniform(0.14, 0.23), z_ridge + 0.17, end, self.rng.uniform(0.14, 0.23), z_ridge + 0.17 + self.rng.uniform(0.1, 0.16))
            x = end + self.rng.uniform(0.0, 0.12)
        # stone chimney on the rear slope
        cx, cy = self.hw * 0.45, 1.0
        base = z_ridge - cy * math.tan(math.radians(p.pitch)) - 0.1
        self.g.box('stone', cx - 0.24, cy - 0.22, base, cx + 0.24, cy + 0.22, z_ridge + 0.45)
        self.g.box('stone', cx - 0.31, cy - 0.29, z_ridge + 0.45, cx + 0.31, cy + 0.29, z_ridge + 0.55)
        self.g.box('snow', cx - 0.27, cy - 0.25, z_ridge + 0.55, cx + 0.27, cy + 0.25, z_ridge + 0.6)
        self.anchors['SMOKE_01'] = (cx, cy, z_ridge + 0.65)

    def stair(self):
        """A wide stair with side boards, handrails and a landing at the open gallery bay."""
        p = self.p
        _, _, x = self.stair_bay()
        edge_y = -self.hd - p.gallery_reach
        top_y = edge_y - p.landing_depth
        half = p.stair_width / 2
        rise = self.floor + 0.06
        run = rise / math.tan(math.radians(p.stair_angle))
        bottom_y = top_y - run
        # landing deck on two posts with stone feet
        self.g.box('carved', x - half - 0.06, top_y - 0.05, self.floor - 0.03, x + half + 0.06, edge_y + 0.06, self.floor + 0.06)
        for side in (-1, 1):
            px = x + side * (half + 0.02)
            self.g.beam('timber', (px, top_y + 0.04, 0.1), (px, top_y + 0.04, self.floor - 0.02), 0.13, 0.13)
            self.g.box('stone', px - 0.17, top_y - 0.13, 0, px + 0.17, top_y + 0.21, 0.12, skip=('bottom',))
            self.g.beam('timber', (px, bottom_y, 0.08), (px, top_y, self.floor), 0.09, 0.26)  # side board
            # handrail posts, sloping rail, then a level rail along the landing
            for t in (0.03, 0.34, 0.67, 1.0):
                y, h = bottom_y + run * t, rise * t
                self.g.beam('timber', (px, y, h), (px, y, h + 0.95), 0.08, 0.08)
                if self.lod == 0:
                    self.g.box('carved', px - 0.065, y - 0.065, h + 0.95, px + 0.065, y + 0.065, h + 1.04)
            self.g.beam('carved', (px, bottom_y + run * 0.03, rise * 0.03 + 0.9), (px, top_y, rise + 0.9), 0.09, 0.07)
            self.g.beam('carved', (px, top_y, rise + 0.9), (px, edge_y + 0.04, rise + 0.9), 0.09, 0.07)
        steps = 15 if self.lod == 0 else 7
        for i in range(1, steps + 1):
            t = i / (steps + 1)
            y, h = bottom_y + run * t, rise * t
            self.g.box('carved', x - half, y - 0.17, h - 0.035, x + half, y + 0.17, h + 0.035)
        self.g.box('stone', x - half - 0.22, bottom_y - 0.35, 0, x + half + 0.22, bottom_y + 0.18, 0.12, skip=('bottom',))
        self.anchors['STAIR_TOP'] = (x, edge_y, self.floor + 0.06)

    def details(self):
        p = self.p
        # stone bench beside the door, a place to sit
        bx = -self.hw + p.width * p.door_position + 1.6
        by = -self.hd - p.plinth_projection - 0.28
        self.g.box('carved', bx - 0.65, by - 0.2, 0.4, bx + 0.65, by + 0.2, 0.47)
        for off in (-0.5, 0.5):
            self.g.box('stone', bx + off - 0.11, by - 0.17, 0, bx + off + 0.11, by + 0.17, 0.4, skip=('bottom',))
        self.anchors['SEAT_01'] = (bx - 0.3, by, 0.47)
        self.anchors['SEAT_02'] = (bx + 0.3, by, 0.47)
        # lantern on a bracket beside the door
        lx = -self.hw + p.width * p.door_position - 0.98
        ly = -self.hd - 0.36
        lz = p.plinth + 1.72
        self.g.box('timber', lx - 0.025, ly, lz + 0.18, lx + 0.025, -self.hd, lz + 0.23)
        self.g.box('glow', lx - 0.08, ly - 0.08, lz - 0.14, lx + 0.08, ly + 0.08, lz + 0.08)
        self.g.box('timber', lx - 0.11, ly - 0.11, lz + 0.08, lx + 0.11, ly + 0.11, lz + 0.13)
        self.g.box('timber', lx - 0.1, ly - 0.1, lz - 0.18, lx + 0.1, ly + 0.1, lz - 0.14)
        self.anchors['LANTERN_01'] = (lx, ly, lz)
        # stacked firewood against the left wall
        radius = 0.1
        columns, rows = (7, 4) if self.lod == 0 else (3, 2)
        step_y, step_z = 2.0 / columns, 0.76 / rows
        x0 = -self.hw - p.plinth_projection - 0.5
        for row in range(rows):
            for col in range(columns):
                y = -1.0 + step_y * (col + 0.5) + (0.04 if row % 2 else 0)
                z = step_z * (row + 0.5)
                size = min(step_y, step_z, 2 * radius + 0.1) * self.rng.uniform(0.78, 0.96) / 2
                self.g.box('carved', x0 + self.rng.uniform(-0.06, 0.04), y - size, z - size, x0 + 0.48, y + size, z + size)
