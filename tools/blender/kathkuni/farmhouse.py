"""Kullu farmhouse with a cattle byre (V03b.4): a stone-and-timber byre below (wide doorway with a plank half-gate,
hay, carrying baskets), the timber living storey above with a balcony on the sunny front, reached by a solid stone
outside stair. References: docs/references/houses/types.md section 2."""
import math

from .farm import FarmMixin
from .parts import Building


class Farmhouse(FarmMixin, Building):
    SECTIONS = ('plinth', 'byre_walls', 'byre_openings', 'upper_storey', 'gallery', 'roof', 'stair', 'details', 'farm')
    WALL_SECTIONS = ('byre_walls', 'byre_openings')
    MEDIUM_SECTIONS = ('details', 'farm')

    def __init__(self, p, lod):
        super().__init__(p, lod)
        if 'front' not in p.gallery_sides:
            raise ValueError('farmhouse: the stair arrives at the front balcony, so gallery_sides must include "front"')
        self.width = self.jitter(p.width, 0.5)
        self.depth = self.jitter(p.depth, 0.25)
        self.hw, self.hd = self.width / 2, self.depth / 2
        self.floor = p.plinth + self.jitter(p.lower_height, 0.08)
        self.eave = self.floor + p.upper_height
        self.door_u = self.width * self.jitter(p.door_position, 0.05)

    def plinth(self):
        p = self.p
        self.stone_base(self.hw + p.plinth_projection, self.hd + p.plinth_projection, p.plinth, courses=2)

    def byre_walls(self):
        self.kath_kuni(self.hw, self.hd, self.course_list(self.p.plinth, self.floor))

    def byre_openings(self):
        """Wide low byre doorway with a plank half-gate; only small vents elsewhere (cattle and fodder below)."""
        p = self.p
        front, right, back, left = self.faces(self.hw, self.hd)
        u, z, width, height = self.door_u, p.plinth + 0.02, 1.45, 1.75
        self.framed_opening(front, u, z, width, height, layers=2, shutter=False)
        self.gate(front, u, z, width)
        self.anchors['DOOR_01'] = (-self.hw + u, -self.hd - 0.2, p.plinth)
        self.anchors['SIGN_ANCHOR'] = (-self.hw + u, -self.hd - 0.24, z + height + 0.5)
        for face, f in ((back, 0.3), (back, 0.7), (left, 0.5), (right, 0.5)):
            self.framed_opening(face, (self.width if face is back else self.depth) * f, p.plinth + 1.3, 0.36, 0.38, layers=2, shutter=False)

    def gate(self, face, u, z, width):
        """A half-height gate of vertical planks on two rails with a diagonal brace, standing in the doorway."""
        half, top = width / 2, z + 1.05
        count = 6 if self.lod == 0 else 1
        for k in range(count):
            a = u - half + width * k / count
            b = u - half + width * (k + 1) / count
            self.on_face(face, 'carved', a + 0.008, b - 0.008, z + 0.05, top - (0.02 * (k % 2) if self.lod == 0 else 0), 0.03, 0.07, skip=('back',))
        for rz in (z + 0.22, top - 0.2):
            self.hewn(face, 'timber', u - half, u + half, rz, rz + 0.1, 0.07, 0.11)
        if self.lod == 0:
            self.strip(face, 'timber', (u - half + 0.1, z + 0.32), (u + half - 0.1, top - 0.2), 0.09, 0.07, 0.1)

    def upper_storey(self):
        p = self.p
        hw, hd = self.hw - 0.04, self.hd - 0.04
        self.plank_walls(hw, hd, self.floor, self.eave)
        front, right, back, left = self.faces(hw, hd)
        stair = self.stair_x() + hw
        self.framed_opening(front, stair, self.floor + 0.14, 0.85, 1.75, layers=2, carved=True)  # door onto the balcony
        for f in (0.12, 0.34, 0.56):
            if abs(self.width * f - stair) > 1.0:
                self.framed_opening(front, self.width * f, self.floor + 0.72, 0.85, 1.0, glow=True, carved=True)
        for f in (0.3, 0.7):
            self.framed_opening(back, self.width * f, self.floor + 0.8, 0.7, 0.85, glow=True)
        for face in (left, right):
            self.framed_opening(face, self.depth * 0.5, self.floor + 0.75, 0.75, 0.9, glow=True)

    # the stair arrives at the second-last bay of the front balcony
    def front_posts(self):
        p = self.p
        u0, u1 = self.gallery_span('front')
        length = u1 - u0
        bays = max(2, round(length / p.bay_width))
        return [u0 + 0.07 + (length - 0.14) * k / bays for k in range(bays + 1)]

    def gallery_open_bay(self, name):
        return len(self.front_posts()) - 3 if name == 'front' else None

    def stair_x(self):
        posts, i = self.front_posts(), len(self.front_posts()) - 3
        return -(self.hw + self.p.gallery_reach) + (posts[i] + posts[i + 1]) / 2

    def gallery(self):
        self.gallery_parts()

    def roof(self):
        p, reach = self.p, self.p.gallery_reach
        sides = p.gallery_sides
        half_x = self.hw + (reach if 'left' in sides or 'right' in sides else 0) + p.roof_gable_overhang
        eave_y = self.hd + reach + p.roof_eave_overhang
        self.gable_roof(half_x, eave_y, self.hd + reach * 0.35, self.eave - 0.04, self.hw - 0.04, self.hd, self.eave,
                        chimney=(-self.hw * 0.5, 1.0), covering=p.roof_covering)
        self.roof_supports(self.hw - 0.04, self.hd - 0.04, self.eave)

    def stair(self):
        """A solid stone stair straight up to the open balcony bay, a level stone landing at the top."""
        p = self.p
        x, half = self.stair_x(), p.stair_width / 2
        edge = -self.hd - p.gallery_reach
        top = self.floor + 0.06
        run = top / math.tan(math.radians(p.stair_angle - 8))
        landing = edge - 0.6
        self.stone_stair('y', landing - run, landing, x - half, x + half, top, rail_side=x + half)
        # landing block up to the balcony edge, resting on the ground like the steps
        self.g.box('stone', x - half, landing - 0.01, 0, x + half, edge + 0.02, top - 0.05, skip=('bottom',))
        self.landings.append((x - half, landing - 0.01, x + half, edge + 0.02, top))
        self.g.box('carved', x - half - 0.03, landing - 0.02, top - 0.06, x + half + 0.03, edge + 0.04, top)
        self.anchors['STAIR_TOP'] = (x, edge, top)

    def details(self):
        p = self.p
        front_y = -self.hd - p.plinth_projection
        u = self.door_u
        # hay: bundles stacked against the front wall beside the byre door, under the balcony
        side = 1 if u < self.width * 0.5 else -1
        hx = -self.hw + u + side * 1.8
        self.hay(hx, front_y, side)
        # conical carrying baskets (kilta) by the gate
        for k, (dx, dy) in enumerate(((-side * 1.05, -0.45), (-side * 1.55, -0.3))):
            self.basket(-self.hw + u + dx, front_y + dy, 0.62 if k else 0.7)
        self.lantern(-self.hw + u - side * 1.05, -self.hd - 0.36, p.plinth + 2.0, -self.hd)
        if p.farm == 'garden':  # keep the way to the terrace path clear: a shorter stack at the back
            self.firewood(-self.hw - p.plinth_projection - 0.5, 0.45, length=1.7, height=1.0)
        else:
            self.firewood(-self.hw - p.plinth_projection - 0.5, -1.4, length=2.6, height=1.0)
        # a haystack round a pole beside the house; with a kitchen garden it stands on the other side (right front),
        # clear of the terraces and of the animal space
        if p.farm == 'garden':
            self.hay_mound(self.hw + 1.3, -self.hd - p.gallery_reach - 1.1, 0.95, 1.75)
        else:
            self.hay_mound(-self.hw - 0.9, -self.hd - p.gallery_reach - 0.9, 0.95, 1.75)

    def hay(self, x, wall_y, side):
        """Hay sheaves standing against the byre wall under the balcony, leaning in so they rest on it."""
        count = 7 if self.lod == 0 else 4
        for k in range(count):
            hx = x + side * (k - (count - 1) / 2) * (1.7 / count) + self.rng.uniform(-0.04, 0.04)
            height = self.rng.uniform(0.95, 1.4)
            radius = self.rng.uniform(0.09, 0.13)
            foot = wall_y - 0.42 - self.rng.uniform(0, 0.08)
            self.hay_sheaf(hx, foot, height, radius, lean=(self.rng.uniform(-0.16, 0.16), -self.hd - 0.04 - radius * 0.8 - foot))  # the top rests on the wall
        self.footing(x - 1.0, wall_y - 0.62, x + 1.0, wall_y)

    def basket(self, x, y, height):
        """A conical kilta basket standing on its narrow foot, with a dark rim."""
        sides = 8 if self.lod == 0 else 5
        rings = [(0.0, 0.1), (height, 0.27)]
        pts = []
        for z, radius in rings:
            for s in range(sides):
                a = math.tau * s / sides
                pts.append((x + math.cos(a) * radius, y + math.sin(a) * radius, z))
        faces = [(s, (s + 1) % sides, (s + 1) % sides + sides, s + sides) for s in range(sides)]
        faces.append(tuple(reversed(range(sides))))
        self.g.poly('carved', pts, faces)
        inner = [(px, py, height - 0.06) for px, py, _ in pts[sides:]]
        self.g.poly('shadow', inner, [tuple(range(sides))])  # what is inside: dark
        self.g.box('timber', x - 0.27, y - 0.27, height - 0.05, x + 0.27, y + 0.27, height + 0.01, skip=('bottom', 'top'))
        self.footing(x - 0.1, y - 0.1, x + 0.1, y + 0.1)
