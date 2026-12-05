"""Freestanding granary, kothar / bhandar (V03b.5): a small timber store raised on a solid dry-stone base, a few thin
stone courses low down then interlocking log courses, one carved door up a few stone steps, no windows.
Kept cheap so it can be repeated in clusters (one mesh per shared material, origin at the centre of its base).
References: docs/references/houses/types.md section 3."""
from .parts import Building


class Granary(Building):
    SECTIONS = ('plinth', 'walls', 'openings', 'stair', 'roof')
    WALL_SECTIONS = ('walls', 'openings')
    MEDIUM_SECTIONS = ()
    ATLAS = 512  # small and repeated: half the atlas still gives about 64 px per metre

    def __init__(self, p, lod):
        super().__init__(p, lod)
        self.width = self.jitter(p.width, 0.2)
        self.depth = self.jitter(p.depth, 0.12)
        self.hw, self.hd = self.width / 2, self.depth / 2
        self.eave = self.floor = p.plinth + self.jitter(p.lower_height, 0.12)
        self.door_u = self.width * self.jitter(0.5, 0.08)

    def plinth(self):
        p = self.p
        self.stone_base(self.hw + p.plinth_projection, self.hd + p.plinth_projection, p.plinth)

    def walls(self):
        """Two thin stone courses between the lowest beams, then log courses only (a crib of interlocking deodar)."""
        p = self.p
        courses, z = [], p.plinth
        stone_top = p.plinth + 0.8
        while z < self.eave - 0.01:
            kind = 'stone' if courses and courses[-1][0] == 'timber' and z < stone_top else 'timber'
            height = p.stone_course if kind == 'stone' else p.timber_course
            end = min(z + height, self.eave)
            if self.eave - end < p.timber_course * 0.6:
                end = self.eave
            courses.append((kind, z, end))
            z = end
        self.kath_kuni(self.hw, self.hd, courses, ties=1.2)

    def openings(self):
        p = self.p
        front, right, back, left = self.faces(self.hw, self.hd)
        z = p.plinth + 0.12
        self.carved_door(front, self.door_u, z, 0.72, 1.12)
        self.anchors['DOOR_01'] = (-self.hw + self.door_u, -self.hd - 0.15, p.plinth)
        # a small air vent high in the back wall keeps the grain dry
        self.framed_opening(back, self.width * 0.5, self.eave - 0.62, 0.26, 0.2, layers=1, shutter=False)

    def stair(self):
        p = self.p
        self.front_steps(-self.hw + self.door_u, -self.hd - p.plinth_projection, p.plinth, steps=4, half=0.48, tread=0.27)

    def roof(self):
        p = self.p
        self.gable_roof(self.hw + p.roof_gable_overhang, self.hd + p.roof_eave_overhang, self.hd + 0.08, self.eave - 0.04,
                        self.hw - 0.04, self.hd, self.eave, chimney=None, covering=p.roof_covering)
        self.roof_supports(self.hw, self.hd, self.eave, rafter_step=0.7)
