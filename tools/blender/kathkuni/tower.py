"""Koti-banal / Kath-Kuni tower (V03b.6): one landmark. A high dry-stone base, 2-3 storeys of stone-and-timber courses
whose stone courses get thinner towards the top, floor-beam ends at every storey, a raised entrance reached by a solid
stone stair along the front, a timber top storey with a gallery on cantilevered joists, and a steep roof.
An approved exception to the one/two-storey rule (1 Dec 2026). References: docs/references/houses/types.md section 4."""
from .parts import Building


class Tower(Building):
    SECTIONS = ('plinth', 'walls', 'openings', 'upper_storey', 'gallery', 'roof', 'stair')
    WALL_SECTIONS = ('walls', 'openings')
    MEDIUM_SECTIONS = ()

    def __init__(self, p, lod):
        super().__init__(p, lod)
        if p.storeys not in (3, 4):
            raise ValueError('tower: storeys must be 3 or 4')
        self.width = self.jitter(p.width, 0.2)
        self.depth = self.jitter(p.depth, 0.2)
        self.hw, self.hd = self.width / 2, self.depth / 2
        self.lower = p.storeys - 1
        self.storey = self.jitter(p.lower_height, 0.06)
        self.floor = p.plinth + self.lower * self.storey   # gallery floor
        self.eave = self.floor + p.upper_height
        self.door_u = self.width * self.jitter(0.62, 0.04)

    def plinth(self):
        p = self.p
        self.stone_base(self.hw + p.plinth_projection, self.hd + p.plinth_projection, p.plinth, courses=4)

    def walls(self):
        p = self.p
        bottom, top = p.plinth, self.floor

        def stone(z):  # stone courses get thinner as the wall rises (and the timber share grows)
            return p.stone_course * (1 - 0.38 * (z - bottom) / (top - bottom))
        self.kath_kuni(self.hw, self.hd, self.course_list(bottom, top, stone))
        for k in range(1, self.lower):  # the floor beams of each inner storey show through the wall
            self.floor_beams(self.hw, self.hd, p.plinth + k * self.storey + 0.06)

    def entrance_z(self):
        return self.p.plinth + self.storey + 0.08

    def openings(self):
        p = self.p
        front, right, back, left = self.faces(self.hw, self.hd)
        z = self.entrance_z()
        self.carved_door(front, self.door_u, z, 0.9, 1.5)
        self.anchors['DOOR_01'] = (-self.hw + self.door_u, -self.hd - 0.6, z)
        self.anchors['SIGN_ANCHOR'] = (-self.hw + self.door_u, -self.hd - 0.24, z + 2.05)
        # ground storey: no windows, only narrow slits; above: small windows growing larger with height
        for face, length in ((left, self.depth), (right, self.depth), (back, self.width)):
            self.framed_opening(face, length * 0.5, p.plinth + 1.0, 0.16, 0.5, layers=1, shutter=False)
        for k in range(1, self.lower):
            sill = p.plinth + k * self.storey + 0.85
            for i, (face, length) in enumerate(((front, self.width), (right, self.depth), (back, self.width), (left, self.depth))):
                if face is front and k == 1:
                    u = self.width * 0.25
                else:
                    u = length * (0.5 + (0.12 if (i + k) % 2 else -0.12))
                if k == self.lower - 1:
                    self.framed_opening(face, u, sill, 0.5, 0.62, layers=2, glow=True)
                else:
                    self.framed_opening(face, u, sill, 0.3, 0.45, layers=2, shutter=False)

    def upper_storey(self):
        hw, hd = self.hw - 0.04, self.hd - 0.04
        self.plank_walls(hw, hd, self.floor, self.eave)
        for face in self.faces(hw, hd):
            self.framed_opening(face, face[3] * 0.5, self.floor + 0.72, 0.8, 1.0, glow=True, carved=True)
        self.anchors['LANTERN_01'] = (0.0, -self.hd - self.p.gallery_reach + 0.25, self.eave - 0.35)

    def gallery(self):
        self.gallery_parts()

    def roof(self):
        p, reach = self.p, self.p.gallery_reach
        sides = p.gallery_sides
        side_reach = reach if 'left' in sides or 'right' in sides else 0
        self.gable_roof(self.hw + side_reach + p.roof_gable_overhang, self.hd + reach + p.roof_eave_overhang, self.hd + reach * 0.35,
                        self.eave - 0.04, self.hw - 0.04, self.hd, self.eave, chimney=None, covering=p.roof_covering)
        self.roof_supports(self.hw - 0.04, self.hd - 0.04, self.eave)

    def stair(self):
        """A solid stone stair rising along the front wall to a landing at the raised door."""
        p = self.p
        top = self.entrance_z() - 0.02
        door_x = -self.hw + self.door_u
        landing = (door_x - 0.6, door_x + 0.6)
        wall = -self.hd + 0.05        # the blocks reach into the wall, so no gap shows above the plinth
        out = -self.hd - p.plinth_projection - 1.05
        run = top / 0.68              # about 34 degrees
        self.stone_stair('x', landing[0] - run, landing[0], out, wall, top, rail_side=out)
        self.g.box('stone', landing[0] - 0.01, out, 0, landing[1], wall, top - 0.05, skip=('bottom',))
        self.landings.append((landing[0] - 0.01, out, landing[1], wall, top))
        self.g.box('stone', landing[0] - 0.03, out - 0.03, top - 0.06, landing[1] + 0.03, wall, top)
        self.anchors['STAIR_TOP'] = (door_x, (out + wall) / 2, top)
