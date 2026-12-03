"""Kath-Kuni two-storey gallery house (type "house", the approved V02/V03 house). Blender axes: X width, -Y front, Z up.

lod 0: individual stones, slates, balusters, cross-ties and carved pendants.
lod 1: same silhouette; fine detail is merged or dropped.
The shared parts live in parts.py; this module only says where they go.
"""
from .geometry import Builder
from .params import HouseParams
from .parts import Building


class House(Building):
    SECTIONS = ('plinth', 'kath_kuni_walls', 'lower_openings', 'upper_storey', 'gallery', 'roof', 'stair', 'details')

    def __init__(self, p: HouseParams, lod: int):
        super().__init__(p, lod)
        self.hw, self.hd = p.width / 2, p.depth / 2
        self.floor = p.plinth + p.lower_height   # gallery floor level
        self.eave = self.floor + p.upper_height  # top of upper walls

    def plinth(self):
        p, out = self.p, self.p.plinth_projection
        self.stone_base(self.hw + out, self.hd + out, p.plinth)

    def kath_kuni_walls(self):
        self.kath_kuni(self.hw, self.hd, self.course_list(self.p.plinth, self.floor))

    def lower_openings(self):
        p = self.p
        front, right, back, left = self.faces(self.hw, self.hd)
        door_u = p.width * p.door_position
        z = p.plinth + 0.15
        self.carved_door(front, door_u, z, 1.0, 1.55)
        self.anchors['DOOR_01'] = (-self.hw + door_u, -self.hd - 0.15, p.plinth)
        self.anchors['SIGN_ANCHOR'] = (-self.hw + door_u, -self.hd - 0.24, p.plinth + 2.28)
        # the lower floor keeps cattle and stores: only small vents
        for face, u in ((front, p.width * 0.58), (back, p.width * 0.3), (back, p.width * 0.7), (left, p.depth * 0.5), (right, p.depth * 0.5)):
            self.framed_opening(face, u, p.plinth + 1.25, 0.34, 0.4, layers=2, shutter=False)
        self.front_steps(-self.hw + door_u, -self.hd - p.plinth_projection, p.plinth)

    def upper_storey(self):
        p = self.p
        hw, hd = self.hw - 0.04, self.hd - 0.04
        self.plank_walls(hw, hd, self.floor, self.eave)
        front, right, back, left = self.faces(hw, hd)
        for u in (0.17, 0.39, 0.83):
            self.framed_opening(front, p.width * u, self.floor + 0.72, 0.9, 1.05, glow=True, carved=True)
        self.framed_opening(front, p.width * 0.62, self.floor + 0.14, 0.85, 1.75, layers=2, carved=True)
        for u in (0.28, 0.72):
            self.framed_opening(back, p.width * u, self.floor + 0.78, 0.78, 0.95, glow=True, carved=True)
        for face in (left, right):
            self.framed_opening(face, p.depth * 0.5, self.floor + 0.72, 0.9, 1.05, glow=True, carved=True)

    def gallery_open_bay(self, name):
        return self.stair_bay()[1] if name == 'front' else None

    def gallery(self):
        """The shared wraparound gallery (parts.Building.gallery_parts).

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
        self.gallery_parts()
        self.rng.setstate(after)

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

    def roof(self):
        """Gable roof covering the galleries, with a stone chimney on the rear slope."""
        p = self.p
        reach = p.gallery_reach
        self.gable_roof(self.hw + reach + p.roof_gable_overhang, self.hd + reach + p.roof_eave_overhang, self.hd + reach * 0.35,
                        self.eave - 0.04, self.hw - 0.04, self.hd, self.eave, chimney=(self.hw * 0.45, 1.0), covering=p.roof_covering)

    def stair(self):
        _, _, x = self.stair_bay()
        self.timber_stair(x, -self.hd - self.p.gallery_reach, self.floor)

    def details(self):
        p = self.p
        self.bench(-self.hw + p.width * p.door_position + 1.6, -self.hd - p.plinth_projection - 0.28)
        self.lantern(-self.hw + p.width * p.door_position - 0.98, -self.hd - 0.36, p.plinth + 1.72, -self.hd)
        self.firewood(-self.hw - p.plinth_projection - 0.5, -1.0)
