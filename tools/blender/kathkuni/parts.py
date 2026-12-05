"""Shared building parts for every Kath-Kuni type (V03b.2): walls, openings, roof, gallery, stair and small details.

Blender axes: X width, -Y front, Z up. Metres. A type module subclasses Building, lists its SECTIONS (the methods
build() calls, in order) and sets the attributes the shared parts read:

    hw, hd   half width and half depth of the main walls
    floor    floor level of the gallery storey (the top of the Kath-Kuni walls on the gallery house)
    eave     top of the walls under the roof

The arithmetic here is the V02 house's own (moved, not rewritten), so the approved house builds byte-identical.
"""
import math
import random

from .geometry import Builder
from .ornament import Ornament

# V03b (2 Dec 2026): houses will stand on hill slopes. Everything that meets the ground continues this far below
# the ground line (z = 0) in plain stone, so on a slope it runs into the ground and nothing floats. Hidden on flat ground.
FOOTING = 1.5


class Building(Ornament):
    SECTIONS = ()
    ATLAS = 1024  # px, the baked picture atlas of the medium/distant versions
    ORDER = ('front', 'right', 'back', 'left')

    def __init__(self, p, lod: int):
        self.p, self.lod = p, lod
        self.g = Builder()
        self.anchors = {}
        self.rng = random.Random(p.seed)
        # V03b: what the medium and distant versions need to know, recorded while the parts are built
        self.wall_sets = []   # (hw, hd, courses) of every Kath-Kuni wall
        self.glows = []       # (face, u, z, width, height) of every glowing window
        self.landings = []    # (x0, y0, x1, y1, top) solid stone blocks kept as boxes in the distant version
        # seed-based small differences (V03b.7) use their own random numbers, so the geometry draws never shift
        self.var = random.Random(p.seed * 7919 + 101)

    def jitter(self, value, spread):
        """value plus a seed-based difference of up to +-spread when the variant asks for variation."""
        return value + self.var.uniform(-spread, spread) if self.p.vary else value

    def build(self):
        for section in self.SECTIONS:
            getattr(self, section)()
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

    # --- walls ---

    def stone_base(self, hw, hd, height, courses=3):
        """Raised dry-stone plinth in three courses with a flat stone coping."""
        self.g.box('shadow', -hw + 0.14, -hd + 0.14, 0, hw - 0.14, hd - 0.14, height)
        for i in range(courses):
            z0, z1 = i * height / courses, (i + 1) * height / courses
            for face in self.faces(hw, hd):
                if self.lod == 0:
                    self.stones(face, z0, z1, 0, face[3], 0.22, size=0.85)
                else:
                    # stop short of the far corner: the next face covers it, so no two surfaces coincide
                    self.on_face(face, 'stone', 0, face[3] - 0.22, z0, z1 - 0.012, -0.22, 0)
        self.g.box('stone', -hw, -hd, height - 0.04, hw, hd, height + 0.005, skip=('bottom',))
        self.foundation_skirt(hw, hd)

    def foundation_skirt(self, hw, hd, depth=FOOTING):
        """The plinth's dry-stone face continued below the ground line in plain textured courses (no single stones)."""
        # one outward face per wall and course, meeting the next wall edge to edge at the corners (no coplanar end
        # faces, which flickered); the plinth's coping and lowest stones overlap its top edge
        courses = 3 if self.lod == 0 else 1
        for face in self.faces(hw, hd):
            for k in range(courses):
                z0, z1 = -depth + depth * k / courses, -depth + depth * (k + 1) / courses
                pts = [self.pt(face, 0, z0, 0.0), self.pt(face, face[3], z0, 0.0), self.pt(face, face[3], z1, 0.0), self.pt(face, 0, z1, 0.0)]
                self.g.poly('stone', pts, [(0, 1, 2, 3)])

    def footing(self, x0, y0, x1, y1, depth=FOOTING):
        """A hidden stone footing under something standing on the ground (only seen where a slope falls away)."""
        self.g.box('stone', x0, y0, -depth, x1, y1, 0.0, skip=('top', 'bottom'))

    def course_list(self, bottom, top, stone=None):
        """(kind, z0, z1) for alternating timber and stone courses from bottom to top.

        stone: optional function of height giving the stone course height (towers: thinner stone higher up).
        """
        p, z, out = self.p, bottom, []
        while z < top - 0.01:
            for kind, height in (('timber', p.timber_course), ('stone', p.stone_course if stone is None else stone(z))):
                if z >= top - 0.01:
                    break
                end = min(z + height, top)
                if top - end < p.timber_course:  # absorb a thin leftover
                    end = top
                out.append((kind, z, end))
                z = end
        return out

    def kath_kuni(self, hw, hd, courses, ties=1.7):
        """Alternating dry-stone and deodar courses. Beams run past both corners (the 'kuni' joint)."""
        p = self.p
        self.wall_sets.append((hw, hd, courses))
        self.g.box('shadow', -hw + 0.17, -hd + 0.17, courses[0][1], hw - 0.17, hd - 0.17, courses[-1][2])
        for index, (kind, z0, z1) in enumerate(courses):
            for side, face in enumerate(self.faces(hw, hd)):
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
                        count = max(2, int(length / ties))
                        for k in range(1, count):
                            u = length * k / count + self.rng.uniform(-0.15, 0.15)
                            self.on_face(face, 'carved', u - 0.07, u + 0.07, z0 + lift + 0.015, z1 + lift - 0.028, -0.05, 0.07, skip=('back', 'bottom'))

    def plank_walls(self, hw, hd, z0, z1):
        """A timber storey: vertical deodar planks between a sill rail and a head rail."""
        self.g.box('shadow', -hw + 0.05, -hd + 0.05, z0, hw - 0.05, hd - 0.05, z1)
        for face in self.faces(hw, hd):
            length = face[3]
            if self.lod == 0:  # vertical deodar planks
                count = int(length / 0.31)
                for k in range(count):
                    u0, u1 = length * k / count, length * (k + 1) / count
                    self.on_face(face, 'carved', u0 + 0.006, u1 - 0.006, z0, z1, -0.05, self.rng.uniform(-0.008, 0.006), skip=('back', 'bottom', 'top'))
            else:
                self.on_face(face, 'carved', 0, length, z0, z1, -0.05, 0, skip=('back',))
            for z in (z0 + 0.05, z1 - 0.2):
                self.on_face(face, 'timber', -0.06, length + 0.06, z, z + 0.11, -0.02, 0.05, skip=('back',))

    # --- openings ---

    def framed_opening(self, face, u, z, width, height, layers=2, glow=False, shutter=True, carved=False):
        """A deep wooden reveal: nested frames round a recessed panel, optionally richly carved."""
        layers = layers if self.lod == 0 else 1
        if glow:
            self.glows.append((face, u, z, width, height))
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

    def carved_door(self, face, u, z, width=1.0, height=1.55):
        """The V02 entrance: deep carved frame and two carved leaves with ring panels and a handle."""
        self.framed_opening(face, u, z, width, height, layers=3, carved=True)
        if self.lod != 0:
            return
        half = width / 4
        self.on_face(face, 'shadow', u - 0.012, u + 0.012, z, z + height, 0.045, 0.058, skip=('back',))
        for leaf in (-half, half):
            for pz in (0.28, 0.72, 1.12) if height > 1.3 else (0.25, 0.7):
                c = u + leaf
                ring = [(c - 0.15 * width, z + pz), (c, z + pz - 0.17), (c + 0.15 * width, z + pz), (c, z + pz + 0.17)]
                for i in range(4):
                    self.strip(face, 'timber', ring[i], ring[(i + 1) % 4], 0.03, 0.045, 0.068)
                self.stud(face, c, z + pz, 0.045, 0.07, 0.04)
        self.stud(face, u + 0.09, z + (0.9 if height >= 1.5 else height * 0.58), 0.07, 0.045, 0.05, 'timber')

    def front_steps(self, x, y_wall, height, steps=4, half=0.75, tread=0.3):
        """Solid stone steps up to a raised doorway, each block resting on the ground."""
        for i in range(steps):
            top = height * (steps - i) / steps
            y0 = y_wall - tread * (i + 1)
            self.g.box('stone', x - half, y0, -FOOTING, x + half, y0 + tread + 0.01, top, skip=('bottom',))
            self.landings.append((x - half, y0, x + half, y0 + tread + 0.01, top))

    def floor_beams(self, hw, hd, z, out=0.22, spacing=1.1):
        """Ends of the floor beams showing through a wall at storey level, with a stone under each (no gaps)."""
        for face in self.faces(hw, hd):
            count = max(2, round(face[3] / spacing))
            for k in range(1, count):
                u = face[3] * k / count + self.rng.uniform(-0.08, 0.08)
                self.hewn(face, 'timber', u - 0.08, u + 0.08, z - 0.16, z, -0.1, out)

    # --- roof ---

    def gable_roof(self, half_x, eave_y, break_y, z_eave, wall_x, wall_hd, wall_z, chimney=None, covering='slate'):
        """Gable roof of overlapping slates or wooden shingles, ridge along X, flatter flared skirt at the eaves.

        wall_x / wall_hd / wall_z: the gable end walls (planked triangles) sit at x = +-wall_x above wall_z.
        chimney: (x, y) of a stone chimney on the roof, or None.
        """
        p = self.p
        z_break = z_eave + (eave_y - break_y) * math.tan(math.radians(p.flare_pitch))
        z_ridge = z_break + break_y * math.tan(math.radians(p.pitch))
        self.z_ridge, self.break_y, self.z_break = z_ridge, break_y, z_break
        self.roof_shape = (half_x, eave_y, break_y, z_eave)
        self.gable_wall = (wall_x, wall_hd, wall_z)
        self.chimney_at = chimney
        cover = 'slate' if covering == 'slate' else 'timber'
        for sign in (-1, 1):
            tip_y, z_tip = eave_y + 0.3, z_eave + 0.045
            if covering == 'slate':
                rows = (1, 3, 6)
            else:  # shingles are smaller: more rows
                rows = (2, 5, max(6, round(break_y / math.cos(math.radians(p.pitch)) / 0.3)))
            segments = (((sign * tip_y, z_tip), (sign * eave_y, z_eave), rows[0]), ((sign * eave_y, z_eave), (sign * break_y, z_break), rows[1]),
                        ((sign * break_y, z_break), (0.0, z_ridge), rows[2]))
            for (y0, z0), (y1, z1), count in segments:
                def quad(x0, x1, t0, t1, lift):
                    a = (x0, y0 + (y1 - y0) * t0, z0 + (z1 - z0) * t0 + lift)
                    b = (x1, a[1], a[2])
                    c = (x1, y0 + (y1 - y0) * t1, z0 + (z1 - z0) * t1 + lift * 0.25)
                    d = (x0, c[1], c[2])
                    return (a, b, c, d) if sign < 0 else (d, c, b, a)
                self.g.slab('timber', quad(-half_x, half_x, 0, 1, 0.0), 0.07)  # roof boarding
                if self.lod != 0:
                    self.g.slab(cover, quad(-half_x - 0.02, half_x + 0.02, 0, 1, 0.07), 0.05)
                    continue
                for row in range(count):
                    if covering == 'slate':
                        x = -half_x - 0.02 - (0.2 if row % 2 else 0)
                    else:
                        x = -half_x - 0.02 - (0.1 if row % 2 else 0)
                    while x < half_x:
                        width = self.rng.uniform(0.52, 0.84) if covering == 'slate' else self.rng.uniform(0.17, 0.3)
                        a, b = max(x, -half_x - 0.02), min(x + width, half_x + 0.02)
                        if b - a > 0.08 or (covering != 'slate' and b - a > 0.04):
                            drop = self.rng.uniform(-0.04, 0.03)
                            if covering == 'slate':
                                self.g.slab('slate', quad(a + 0.008, b - 0.008, row / count + drop / 3, min(1.0, (row + 1.18) / count), 0.085 + self.rng.uniform(0, 0.012)), 0.035, hidden=True)
                            else:
                                self.g.slab('timber', quad(a + 0.006, b - 0.006, row / count + drop / 4, min(1.0, (row + 1.3) / count), 0.08 + self.rng.uniform(0, 0.015)), 0.025, hidden=True)
                        x += width
        # gable end walls and barge boards
        for sx in (-1, 1):
            x = sx * wall_x
            pts = [(x, -wall_hd, wall_z - 0.02), (x, wall_hd, wall_z - 0.02), (x, break_y * 0.82, z_break - 0.02), (x, 0, z_ridge - 0.12), (x, -break_y * 0.82, z_break - 0.02)]
            inner = [(px - sx * 0.08, py, pz) for px, py, pz in pts]
            n = len(pts)
            faces = [tuple(range(n)) if sx > 0 else tuple(reversed(range(n))), tuple(range(2 * n - 1, n - 1, -1)) if sx > 0 else tuple(range(n, 2 * n))]
            faces += [(i, i + n, (i + 1) % n + n, (i + 1) % n) if sx > 0 else (i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
            self.g.poly('carved', pts + inner, faces)
            if self.lod == 0:
                for k in range(-6, 7):  # gable plank joints
                    y = k * 0.38
                    if abs(y) < wall_hd - 0.1:
                        top = z_ridge - 0.2 - abs(y) * math.tan(math.radians(p.pitch))
                        self.g.box('timber', x, y - 0.015, wall_z, x + sx * 0.02, y + 0.015, max(top, wall_z + 0.05))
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
        if chimney is not None:
            self.chimney(*chimney)

    def roof_underside(self, y):
        """Height of the underside of the roof boarding at distance y from the ridge line."""
        half_x, eave_y, break_y, z_eave = self.roof_shape
        y = abs(y)
        if y <= break_y:
            z = self.z_break + (break_y - y) * math.tan(math.radians(self.p.pitch))
        else:
            z = z_eave + (eave_y - y) * math.tan(math.radians(self.p.flare_pitch))
        return z - 0.07

    def roof_supports(self, wall_hw, wall_hd, wall_z, rafter_step=0.62):
        """What visibly carries the roof: a timber wall plate along the eaves walls closing the gap up to the boarding,
        rafters from the wall plate out to the eave edge, and purlins under the gable overhangs. Call after gable_roof."""
        self.support_args = (wall_hw, wall_hd, wall_z, rafter_step)
        half_x, eave_y, break_y, z_eave = self.roof_shape
        under = self.roof_underside(wall_hd)
        for sy in (-1, 1):
            self.g.box('timber', -wall_hw, sy * (wall_hd - 0.22), wall_z - 0.03, wall_hw, sy * (wall_hd + 0.06), under + 0.02, skip=('bottom',))
            count = max(2, round(2 * half_x / rafter_step))
            for k in range(count + 1):
                x = -half_x + 0.12 + (2 * half_x - 0.24) * k / count
                y0, y1 = wall_hd - 0.18, eave_y + 0.22
                self.g.beam('timber', (x, sy * y0, self.roof_underside(y0) - 0.06), (x, sy * y1, self.roof_underside(y1) - 0.06), 0.09, 0.11)
        for y in (-break_y * 0.55, break_y * 0.55):
            z = self.roof_underside(y) - 0.08
            self.g.beam('timber', (-half_x + 0.04, y, z), (half_x - 0.04, y, z), 0.14, 0.15)

    def roof_height(self, y):
        """Height of the roof's upper (main) slope at distance y from the ridge line."""
        return self.z_ridge - abs(y) * math.tan(math.radians(self.p.pitch))

    def chimney(self, cx, cy):
        """Stone chimney standing on the roof slope; its base runs down inside the roof (no gap)."""
        z_ridge = self.z_ridge
        base = z_ridge - cy * math.tan(math.radians(self.p.pitch)) - 0.1
        self.g.box('stone', cx - 0.24, cy - 0.22, base, cx + 0.24, cy + 0.22, z_ridge + 0.45)
        self.g.box('stone', cx - 0.31, cy - 0.29, z_ridge + 0.45, cx + 0.31, cy + 0.29, z_ridge + 0.55)
        self.g.box('snow', cx - 0.27, cy - 0.25, z_ridge + 0.55, cx + 0.27, cy + 0.25, z_ridge + 0.6)
        self.anchors['SMOKE_01'] = (cx, cy, z_ridge + 0.65)

    # --- gallery (shared by every detail level) ---

    def gallery_open_bay(self, name):
        """Index of the bay left open for a stair on this side, or None."""
        return None

    def stair_bay(self):
        """The front gallery bay the stair arrives at: returns (bay count, bay index, centre x)."""
        p = self.p
        length = 2 * (self.hw + p.gallery_reach)
        bays = max(2, round(length / p.bay_width))
        index = bays - 2
        step = (length - 0.14) / bays
        return bays, index, -length / 2 + 0.07 + step * (index + 0.5)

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

    def gallery_parts(self):
        """Wraparound gallery: joists, deck, carved railing, turned pillars, cusped arches. Every side rests on
        joists that run out of the wall, each with two carved brackets under it; corners get a diagonal joist."""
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
            open_bay = self.gallery_open_bay(name)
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

    # --- stairs ---

    def timber_stair(self, x, edge_y, floor):
        """A wide stair with side boards, handrails and a landing on two posts at the gallery edge."""
        p = self.p
        top_y = edge_y - p.landing_depth
        half = p.stair_width / 2
        rise = floor + 0.06
        run = rise / math.tan(math.radians(p.stair_angle))
        bottom_y = top_y - run
        # landing deck on two posts with stone feet
        self.g.box('carved', x - half - 0.06, top_y - 0.05, floor - 0.03, x + half + 0.06, edge_y + 0.06, floor + 0.06)
        for side in (-1, 1):
            px = x + side * (half + 0.02)
            self.g.beam('timber', (px, top_y + 0.04, 0.1), (px, top_y + 0.04, floor - 0.02), 0.13, 0.13)
            self.g.box('stone', px - 0.17, top_y - 0.13, -FOOTING, px + 0.17, top_y + 0.21, 0.12, skip=('bottom',))
            self.g.beam('timber', (px, bottom_y, 0.08), (px, top_y, floor), 0.09, 0.26)  # side board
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
        self.g.box('stone', x - half - 0.22, bottom_y - 0.35, -FOOTING, x + half + 0.22, bottom_y + 0.18, 0.12, skip=('bottom',))
        self.anchors['STAIR_TOP'] = (x, edge_y, floor + 0.06)

    def stone_stair(self, axis, a0, a1, c0, c1, top, rail_side=None, tread=0.27):
        """A solid dry-stone stair: every step is a block standing on the ground, so nothing hangs in the air.

        It rises along `axis` ('x' or 'y') from a0 (ground) to a1 (top, at height `top`); c0..c1 is its extent across.
        rail_side: c0 or c1 gets a plain timber handrail on posts (None: no rail).
        """
        self.stair_spec = (axis, a0, a1, c0, c1, top)
        steps = max(3, round(abs(a1 - a0) / tread))
        run = (a1 - a0) / steps
        for i in range(steps):
            s0, s1 = sorted((a0 + run * i, a0 + run * (i + 1)))
            h = top * (i + 1) / steps
            box = (s0, c0, s1, c1) if axis == 'x' else (c0, s0, c1, s1)
            if self.lod == 0:
                self.natural_block(axis, *box, h)
            else:
                self.g.box('stone', box[0], box[1], -FOOTING, box[2], box[3], h, skip=('bottom',))
        if rail_side is not None:
            c = rail_side + (0.07 if rail_side == min(c0, c1) else -0.07)
            ends = []
            for t in (0.12, 0.5, 0.92):
                i = min(steps - 1, int(t * steps))
                a = a0 + run * (i + 0.5)
                h = top * (i + 1) / steps
                start = (a, c, h) if axis == 'x' else (c, a, h)
                self.g.beam('timber', start, (start[0], start[1], h + 0.95), 0.08, 0.08)
                ends.append((start[0], start[1], h + 0.9))
            self.g.beam('carved', ends[0], ends[-1], 0.09, 0.07)
        mid = (c0 + c1) / 2
        self.anchors['STAIR_TOP'] = (a1, mid, top) if axis == 'x' else (mid, a1, top)

    def natural_block(self, axis, x0, y0, x1, y1, top):
        """A stair block: a stone box under a slightly uneven slab whose front edge is a little worn."""
        r = self.rng.uniform
        self.g.box('stone', x0 + 0.01, y0 + 0.01, -FOOTING, x1 - 0.01, y1 - 0.01, top - 0.05, skip=('bottom',))
        a, b = top - r(0, 0.015), top - r(0, 0.015)
        if axis == 'x':
            pts = [(x0 - 0.01, y0, a - 0.06), (x1 + 0.01, y0, b - 0.06), (x1 + 0.01, y1, b - 0.06), (x0 - 0.01, y1, a - 0.06),
                   (x0, y0, a), (x1, y0, b), (x1, y1, b), (x0, y1, a)]
        else:
            pts = [(x0, y0 - 0.01, a - 0.06), (x1, y0 - 0.01, a - 0.06), (x1, y1 + 0.01, b - 0.06), (x0, y1 + 0.01, b - 0.06),
                   (x0, y0, a), (x1, y0, a), (x1, y1, b), (x0, y1, b)]
        self.g.poly('stone', pts, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])

    # --- small details ---

    def bench(self, bx, by):
        """Stone bench on two stone legs, a place to sit."""
        self.g.box('carved', bx - 0.65, by - 0.2, 0.4, bx + 0.65, by + 0.2, 0.47)
        for off in (-0.5, 0.5):
            self.g.box('stone', bx + off - 0.11, by - 0.17, -FOOTING, bx + off + 0.11, by + 0.17, 0.4, skip=('bottom',))
        self.anchors['SEAT_01'] = (bx - 0.3, by, 0.47)
        self.anchors['SEAT_02'] = (bx + 0.3, by, 0.47)

    def lantern(self, lx, ly, lz, wall_y):
        """Lantern hanging from a bracket fixed into the front wall (wall_y)."""
        self.g.box('timber', lx - 0.025, ly, lz + 0.18, lx + 0.025, wall_y, lz + 0.23)
        self.g.box('glow', lx - 0.08, ly - 0.08, lz - 0.14, lx + 0.08, ly + 0.08, lz + 0.08)
        self.g.box('timber', lx - 0.11, ly - 0.11, lz + 0.08, lx + 0.11, ly + 0.11, lz + 0.13)
        self.g.box('timber', lx - 0.1, ly - 0.1, lz - 0.18, lx + 0.1, ly + 0.1, lz - 0.14)
        self.anchors['LANTERN_01'] = (lx, ly, lz)

    def firewood(self, x0, y0, length=2.0, height=0.76, depth=0.48, along='y'):
        """Stacked firewood resting on the ground against a wall: log ends facing out."""
        radius = 0.1
        columns, rows = (max(3, round(length * 3.5)), max(2, round(height * 5.3))) if self.lod == 0 else (max(2, round(length * 1.5)), 2)
        step_y, step_z = length / columns, height / rows
        for row in range(rows):
            for col in range(columns):
                y = y0 + step_y * (col + 0.5) + (0.04 if row % 2 else 0)
                z = step_z * (row + 0.5)
                size = min(step_y, step_z, 2 * radius + 0.1) * self.rng.uniform(0.78, 0.96) / 2
                if along == 'y':
                    self.g.box('carved', x0 + self.rng.uniform(-0.06, 0.04), y - size, z - size, x0 + depth, y + size, z + size)
                else:  # along x, against a wall at y = x0 (the stack sits in front of it, towards -y)
                    self.g.box('carved', y - size, x0 - depth, z - size, y + size, x0 - self.rng.uniform(-0.06, 0.04), z + size)
        if along == 'y':
            self.footing(x0, y0, x0 + depth, y0 + length)
        else:
            self.footing(y0, x0 - depth, y0 + length, x0)

    # --- hay (V03b review, 2 Dec 2026: real hay forms in the straw material, not boxes) ---

    def hay_mound(self, cx, cy, radius, height, pole=True):
        """A loose haystack: a lumpy dome whose skirt slumps onto the ground, soft and uneven all round,
        built round a timber pole that sticks out of the top (as Kullu farmers stack hay)."""
        r = self.rng.uniform
        segs, rings = (20, 7) if self.lod == 0 else (8, 3)
        lumps = [r(0.86, 1.12) for _ in range(segs)]
        pts = []
        for i in range(rings):
            t = i / rings                      # 0 at the ground, towards 1 at the top
            ring_r = radius * (1.06 if i == 0 else math.cos(t * math.pi / 2) ** 0.75)
            z = 0.0 if i == 0 else height * math.sin(t * math.pi / 2) ** 1.15
            for k in range(segs):
                a = math.tau * k / segs + r(-0.08, 0.08) / segs
                rr = ring_r * (0.5 * lumps[k] + 0.5 * lumps[(k + i) % segs]) * r(0.94, 1.06)
                pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr, z + (r(-0.04, 0.05) * height if i else 0.0)))
        pts.append((cx + r(-0.05, 0.05), cy + r(-0.05, 0.05), height * r(0.97, 1.03)))
        top = len(pts) - 1
        faces = []
        for i in range(rings - 1):
            for k in range(segs):
                a, b = i * segs + k, i * segs + (k + 1) % segs
                faces += [(a, b, b + segs), (a, b + segs, a + segs)]  # triangles: every face flat, texture unstretched
        last = (rings - 1) * segs
        faces += [(last + k, last + (k + 1) % segs, top) for k in range(segs)]
        self.g.poly('hay', pts, faces)
        # a round dry-stone stand under the stack, below the ground line: on a slope it shows as the stack's platform
        sides = 10
        ring = [(cx + math.cos(math.tau * k / sides) * radius * 0.98, cy + math.sin(math.tau * k / sides) * radius * 0.98) for k in range(sides)]
        stand = [(x, y, 0.02) for x, y in ring] + [(x, y, -FOOTING) for x, y in ring]
        self.g.poly('stone', stand, [(sides + k, sides + (k + 1) % sides, (k + 1) % sides, k) for k in range(sides)])
        if pole:
            self.g.beam('timber', (cx, cy, 0.0), (cx + r(-0.04, 0.04), cy + r(-0.04, 0.04), height + 0.55), 0.08, 0.08)

    def hay_sheaf(self, x, y, height, radius, lean=(0.0, 0.0)):
        """A bound sheaf standing on its splayed foot: tied at the waist, a ragged tufted top.
        lean: (dx, dy) of the top, so a sheaf rests against a wall."""
        r = self.rng.uniform
        segs = 9 if self.lod == 0 else 5
        # splayed stubble foot, waist tie, then the ears fanning out into a wide, ragged head
        profile = [(0.0, 1.35), (0.12, 1.0), (0.4, 0.68), (0.5, 0.62), (0.6, 0.82), (0.78, 1.35), (0.92, 1.6), (1.0, 1.15)]
        pts = []
        for level, scale in profile:
            for k in range(segs):
                a = math.tau * k / segs
                rr = radius * scale * r(0.88, 1.1)
                z = height * level + (r(-0.16, 0.06) * height if level >= 0.9 else 0.0)  # ragged, uneven ears
                pts.append((x + lean[0] * level + math.cos(a) * rr, y + lean[1] * level + math.sin(a) * rr, z))
        n = len(profile)
        faces = []
        for i in range(n - 1):
            for k in range(segs):
                a, b = i * segs + k, i * segs + (k + 1) % segs
                faces += [(a, b, b + segs), (a, b + segs, a + segs)]  # triangles: flat faces, unstretched straw
        centre = (x + lean[0], y + lean[1], height * 0.94)
        pts.append(centre)
        faces += [((n - 1) * segs + k, (n - 1) * segs + (k + 1) % segs, len(pts) - 1) for k in range(segs)]  # tufted top
        self.g.poly('hay', pts, faces)
        if self.lod == 0:  # the twisted straw band round the waist
            band = [(x + lean[0] * 0.5 + math.cos(math.tau * k / segs) * radius * 0.74,
                     y + lean[1] * 0.5 + math.sin(math.tau * k / segs) * radius * 0.74, height * z)
                    for z in (0.47, 0.53) for k in range(segs)]
            self.g.poly('timber', band, [(k, (k + 1) % segs, (k + 1) % segs + segs, k + segs) for k in range(segs)])
