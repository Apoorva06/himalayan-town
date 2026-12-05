"""Stone cottage (V03b.3): one low, wide storey of Kath-Kuni walls, small deep-set windows, a carved door, firewood
under the eaves, a stone chimney. References: docs/references/houses/types.md section 1."""
from .parts import Building


class Cottage(Building):
    SECTIONS = ('plinth', 'walls', 'openings', 'stair', 'roof', 'details')
    WALL_SECTIONS = ('walls', 'openings')   # baked onto the medium/distant walls
    MEDIUM_SECTIONS = ('details',)          # rebuilt at lod 1 for the medium version

    def __init__(self, p, lod):
        super().__init__(p, lod)
        self.width = self.jitter(p.width, 0.45)
        self.depth = self.jitter(p.depth, 0.25)
        self.hw, self.hd = self.width / 2, self.depth / 2
        self.eave = self.floor = p.plinth + self.jitter(p.lower_height, 0.1)
        self.door_u = self.width * self.jitter(p.door_position, 0.06)

    def plinth(self):
        p = self.p
        self.stone_base(self.hw + p.plinth_projection, self.hd + p.plinth_projection, p.plinth)

    def walls(self):
        """Kath-Kuni all the way up, finishing with a timber wall plate under the roof."""
        p = self.p
        courses = self.course_list(p.plinth, self.eave - p.timber_course)
        if courses[-1][0] == 'timber':  # never two beams on top of each other
            courses[-1] = ('stone', courses[-1][1], courses[-1][2])
        courses.append(('timber', self.eave - p.timber_course, self.eave))
        self.kath_kuni(self.hw, self.hd, courses)

    def window(self, face, u, z, width=0.6, height=0.66):
        """A small window deep in the thick wall: stone sill, timber frame, bars, warm light behind."""
        self.framed_opening(face, u, z, width, height, layers=2, glow=True)
        self.on_face(face, 'stone', u - width / 2 - 0.2, u + width / 2 + 0.2, z - 0.26, z - 0.14, -0.05, 0.13, skip=('back',))

    def openings(self):
        p = self.p
        front, right, back, left = self.faces(self.hw, self.hd)
        z = p.plinth + 0.1
        self.carved_door(front, self.door_u, z, 0.95, 1.5)
        self.anchors['DOOR_01'] = (-self.hw + self.door_u, -self.hd - 0.15, p.plinth)
        self.anchors['SIGN_ANCHOR'] = (-self.hw + self.door_u, -self.hd - 0.24, p.plinth + 2.05)
        sill = p.plinth + 0.85
        free = [u for u in (0.14, 0.62, 0.86) if abs(self.width * u - self.door_u) > 1.15]
        for u in (free[:1] + free[-1:]) if len(free) > 1 else free:
            self.window(front, self.width * u, sill)
        self.window(back, self.width * 0.5, sill + 0.05)
        self.window(left, self.depth * 0.5, sill)
        self.window(right, self.depth * 0.5, sill, 0.5, 0.6)

    def stair(self):
        p = self.p
        self.front_steps(-self.hw + self.door_u, -self.hd - p.plinth_projection, p.plinth, steps=3, half=0.65)

    def roof(self):
        p = self.p
        half_x = self.hw + p.roof_gable_overhang
        eave_y = self.hd + p.roof_eave_overhang
        chimney = (self.hw * 0.5 * (1 if self.door_u < self.width * 0.5 else -1), 0.9)
        self.gable_roof(half_x, eave_y, self.hd + 0.12, self.eave - 0.04, self.hw - 0.04, self.hd, self.eave,
                        chimney=chimney, covering=p.roof_covering)
        self.roof_supports(self.hw, self.hd, self.eave)

    def details(self):
        p = self.p
        front_y = -self.hd - p.plinth_projection
        bench_x = -self.hw + self.door_u + (1.5 if self.door_u < self.width * 0.55 else -1.5)
        self.bench(bench_x, front_y - 0.28)
        self.lantern(-self.hw + self.door_u - 0.85, -self.hd - 0.36, p.plinth + 1.6, -self.hd)
        # firewood stacked against the side wall, under the eaves
        side = -1 if self.var.random() < 0.5 or not p.vary else 1
        x0 = side * (self.hw + p.plinth_projection) - (0.5 if side < 0 else 0.0)
        self.firewood(x0, -self.hd + 0.3, length=self.depth - 0.7, height=0.95, depth=0.5)
        # a second, lower stack along the back wall
        self.firewood(self.hd + p.plinth_projection + 0.5, -self.hw + 0.6, length=1.6, height=0.6, depth=0.48, along='x')
