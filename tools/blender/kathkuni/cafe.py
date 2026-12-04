"""The International café shell, built with the approved Kath-Kuni house craftsmanship (house.py, ornament.py).

Blender axes as in house.py: X east, -Y front (south), Z up, metres, building centre at the origin. The café differs from the
house where the brief requires it: real openings (glass you can see the interior through), large ground-floor windows, a
1.6 x 2.45 m carved entrance at ground level (step-free, no outside stair), a tall glass gable on the east end, a gallery on the
south only (decorative: benches and lanterns, no stair), and varied upper windows (not uniformly lit).

The interior, the balcony over the stream and the stream itself are built in the app; this file makes only the shell. Every part
goes into a named group (wallS, wallN, wallE, wallW, upper, roof, gallery, entrance) so the app can hide the roof and drop the
wall between the camera and the room when the player is inside.
"""
import math

from .geometry import Builder
from .house import House

# Openings in face coordinates (u along the face from its start corner, z up). Faces as House.faces(): front (south) runs
# west to east, right (east) runs south to north, back (north) runs east to west, left (west) runs north to south.
# These match src/world/config/internationalCafe.json (interior u = face u - 0.4 on the south and west faces).
DOOR = ('front', 3.5, 5.1, 0.0, 2.45)            # 2.45 m: 0.55 m clear above a tall (1.90 m) adult; the frame fits under the gallery
WINDOWS = [
    ('front', 0.6, 3.0, 0.6, 2.4), ('front', 5.6, 7.6, 0.6, 2.4), ('front', 10.0, 11.4, 0.6, 2.4),
    ('left', 0.9, 2.4, 0.9, 2.2),
    ('right', 5.75, 8.45, 0.45, 2.2),            # the stream-bay window
]
TALL = ('right', 1.25, 5.6, 0.1)                 # the glass gable: from just above the floor to the roof
BALCONY_DOOR = ('right', 1.6, 3.0, 0.0, 2.2)     # inside the tall glass
REAR_DOOR = ('back', 3.1, 4.4, 0.0, 2.2)
GROUPS = {'front': 'wallS', 'right': 'wallE', 'back': 'wallN', 'left': 'wallW'}
NAMES = ('front', 'right', 'back', 'left')
WALL = 0.4                                        # wall thickness in the app (the reveals line it)


class Cafe(House):
    def __init__(self, p, lod=0):
        super().__init__(p, lod)
        self.groups = {name: Builder() for name in ('wallS', 'wallE', 'wallN', 'wallW', 'upper', 'roof', 'gallery', 'entrance')}

    def use(self, group):
        self.g = self.groups[group]

    def build(self):
        self.plinth()
        self.kath_kuni_walls()
        self.openings()
        self.upper_storey()
        self.use('gallery')
        self.gallery()
        self.gallery_life()
        self.use('roof')
        self.roof()
        self.use('entrance')
        self.details()
        return self.groups, self.anchors

    # ---------- openings ----------
    def holes(self, name, z0, z1, pad=0.0):
        """Spans (u0, u1) of every opening on a face that overlaps the height band [z0, z1]."""
        spans = []
        for face, u0, u1, a, b in [DOOR, REAR_DOOR, *WINDOWS]:
            if face == name and a < z1 and b > z0:
                spans.append((u0 - pad, u1 + pad))
        if name == TALL[0] and z1 > TALL[3]:
            spans.append((TALL[1] - pad, TALL[2] + pad))
        if name == BALCONY_DOOR[0] and z0 < BALCONY_DOOR[4]:
            spans.append((BALCONY_DOOR[1] - pad, BALCONY_DOOR[2] + pad))
        return sorted(spans)

    @staticmethod
    def free(u0, u1, spans):
        out, at = [], u0
        for a, b in spans:
            if b <= at or a >= u1:
                continue
            if a > at:
                out.append((at, a))
            at = max(at, b)
        if at < u1:
            out.append((at, u1))
        return out

    def plinth(self):
        """A low dry-stone base course round the walls, broken at the doors and the glass, so every entrance is step-free."""
        p = self.p
        for name, face in zip(NAMES, self.faces(self.hw + p.plinth_projection, self.hd + p.plinth_projection)):
            self.use(GROUPS[name])
            for a, b in self.free(0, face[3], self.holes(name, 0, p.plinth, pad=0.05)):
                if b - a < 0.1:
                    continue
                if self.lod == 0:
                    self.stones(face, 0.0, p.plinth, a, b, 0.22, size=0.85)
                else:
                    self.on_face(face, 'stone', a, b, 0.0, p.plinth - 0.012, -0.22, 0)

    def kath_kuni_walls(self):
        """Alternating dry-stone and deodar courses, with the openings cut out. Beams run past the corners (the kuni joint)."""
        p, z = self.p, self.p.plinth
        courses = []
        while z < self.floor - 0.01:
            for kind, height in (('timber', p.timber_course), ('stone', p.stone_course)):
                if z >= self.floor - 0.01:
                    break
                top = min(z + height, self.floor)
                if self.floor - top < p.timber_course:
                    top = self.floor
                courses.append((kind, z, top))
                z = top
        for index, (kind, z0, z1) in enumerate(courses):
            for side, (name, face) in enumerate(zip(NAMES, self.faces(self.hw, self.hd))):
                self.use(GROUPS[name])
                length = face[3]
                spans = self.holes(name, z0, z1, pad=0.12)
                if kind == 'stone':
                    for a, b in self.free(0.30, length - 0.30, spans):
                        if b - a < 0.12:
                            continue
                        if self.lod == 0:
                            self.stones(face, z0, z1, a, b, 0.2, size=0.62)
                        else:
                            self.on_face(face, 'stone', a, b, z0, z1, -0.2, -0.008)
                    long = 0.42 if (index // 2 + side) % 2 else 0.30
                    self.on_face(face, 'stone', 0.0, long, z0 + 0.008, z1 - 0.008, -0.24, 0.018, skip=('bottom', 'back'))
                    self.on_face(face, 'stone', length - 0.30, length - 0.02, z0 + 0.008, z1 - 0.008, -0.2, 0.006, skip=('bottom', 'back'))
                else:
                    lift = 0.012 if side % 2 else 0.0
                    over = p.corner_protrusion
                    for a, b in self.free(0.02, length - 0.02, spans):
                        if b - a > 0.1:
                            self.hewn(face, 'timber', a, b, z0 + lift, z1 + lift - 0.012, -0.17, 0.035)
                    high = (index // 2 + side) % 2
                    mid = (z0 + z1) / 2
                    lo, hi = (mid - 0.02, z1 + 0.035) if high else (z0 - 0.035, mid + 0.02)
                    for a, b in ((-over, 0.24), (length - 0.24, length + over)):
                        self.hewn(face, 'timber', a, b, lo, hi, -0.13, 0.085)
                        if self.lod == 0:
                            self.stud(face, 0.07 if a < 0 else length - 0.07, (lo + hi) / 2, 0.085, 0.04, 0.035)
                    if self.lod == 0:
                        count = max(2, int(length / 1.7))
                        for k in range(1, count):
                            u = length * k / count + self.rng.uniform(-0.15, 0.15)
                            if any(a - 0.1 < u < b + 0.1 for a, b in spans):
                                continue
                            self.on_face(face, 'carved', u - 0.07, u + 0.07, z0 + lift + 0.015, z1 + lift - 0.028, -0.05, 0.07, skip=('back', 'bottom'))

    def reveal(self, face, u0, u1, z0, z1, sill=True, top=True):
        """Timber lining through the wall's thickness, so an opening reads as a real hole in a thick wall.

        The lining and the sill stay inside the wall (depth -WALL..0): the carved frame (frame()) is the part in front of the
        wall face. When both reached past the face their faces lay in the same planes, and the jambs and sills flickered
        (tools/audit/zfight_scan.py, 2 Dec 2026). top=False leaves out the head piece where another part already forms it."""
        self.on_face(face, 'carved', u0 - 0.06, u0, z0, z1, -WALL, 0.0, skip=())
        self.on_face(face, 'carved', u1, u1 + 0.06, z0, z1, -WALL, 0.0, skip=())
        if top:
            self.on_face(face, 'carved', u0 - 0.06, u1 + 0.06, z1, z1 + 0.08, -WALL, 0.0, skip=())
        if sill:
            self.on_face(face, 'stone', u0 - 0.1, u1 + 0.1, z0 - 0.07, z0, -WALL, 0.0, skip=('bottom',))

    def frame(self, face, u0, u1, z0, z1, carved=True, layers=2):
        """Nested carved frames, a hewn lintel, bead studs and, over the grand openings, a carved pediment."""
        for k in range(layers if self.lod == 0 else 1):
            t = 0.07
            a, b, top, bottom = u0 - k * t, u1 + k * t, z1 + k * t, z0 - k * t
            depth = 0.12 - k * 0.025
            material = 'carved' if k % 2 else 'timber'
            self.on_face(face, material, a - t, a, bottom - (t if z0 > 0 else 0), top + t, 0.0, depth, skip=('back',))
            self.on_face(face, material, b, b + t, bottom - (t if z0 > 0 else 0), top + t, 0.0, depth, skip=('back',))
            self.on_face(face, material, a, b, top, top + t, 0.0, depth, skip=('back',))
            if z0 > 0:
                self.on_face(face, material, a, b, bottom - t, bottom, 0.0, depth, skip=('back',))
        extra = (layers if self.lod == 0 else 1) * 0.07
        lintel = z1 + extra
        self.hewn(face, 'timber', u0 - extra - 0.14, u1 + extra + 0.14, lintel, lintel + 0.12, 0.0, 0.18)
        if not (carved and self.lod == 0):
            return
        count = int((z1 - z0) / 0.14)
        for k in range(count):
            for u in (u0 - extra + 0.03, u1 + extra - 0.03):
                self.stud(face, u, z0 + (z1 - z0) * (k + 0.5) / count, 0.13, 0.028)
        span = (u1 - u0) / 2 + extra + 0.06
        mid = (u0 + u1) / 2
        n = int(2 * span / 0.12)
        for k in range(n):
            self.stud(face, mid - span + 2 * span * (k + 0.5) / n, lintel + 0.06, 0.18, 0.034)

    def pediment(self, face, u0, u1, base, top=None):
        """A carved crest over a grand opening, 0.32 m tall, or lower so it stays under `top` (the gallery floor)."""
        mid, half = (u0 + u1) / 2, (u1 - u0) / 2 + 0.2
        s = 1.0 if top is None else max(0.4, min(1.0, (top - base) / 0.32))
        pts = [self.pt(face, mid + du, base + dz * s, 0.1) for du, dz in ((-half, 0), (half, 0), (half * 0.5, 0.12), (0, 0.32), (-half * 0.5, 0.12))]
        self.g.poly('carved', pts, [(0, 1, 2, 3, 4)])
        self.stud(face, mid, base + 0.13 * s, 0.11, 0.08 * s, 0.04, 'timber')
        for du in (-half * 0.62, half * 0.62):
            self.stud(face, mid + du, base + 0.05 * s, 0.1, 0.045 * s, 0.03)

    def glazing(self, face, u0, u1, z0, z1, cols, rows, skip=None):
        """A glass pane set back in the wall, with slim timber glazing bars (skip: a door's span to leave open)."""
        self.on_face(face, 'glass', u0, u1, z0, z1, -0.2, -0.19, skip=())
        for c in range(1, cols):
            u = u0 + (u1 - u0) * c / cols
            bottom = skip[3] if skip and skip[0] - 0.02 < u < skip[1] + 0.02 else z0
            self.on_face(face, 'timber', u - 0.03, u + 0.03, bottom, z1, -0.22, -0.15)
        for r in range(1, rows):
            z = z0 + (z1 - z0) * r / rows
            for a, b in ([(u0, u1)] if not skip or z > skip[3] else self.free(u0, u1, [(skip[0], skip[1])])):
                self.on_face(face, 'timber', a, b, z - 0.028, z + 0.028, -0.22, -0.15)

    def backing(self):
        """A dark backing behind the stones and beams, so no light shows through the joints; cut at every opening."""
        for name, face in zip(NAMES, self.faces(self.hw, self.hd)):
            self.use(GROUPS[name])
            cuts = sorted({0.0, self.floor} | {z for f, u0, u1, a, b in [DOOR, REAR_DOOR, *WINDOWS] if f == name for z in (a, b)}
                          | ({TALL[3]} if name == TALL[0] else set()) | ({BALCONY_DOOR[4]} if name == BALCONY_DOOR[0] else set()))
            cuts = [z for z in cuts if 0.0 <= z <= self.floor]
            for z0, z1 in zip(cuts, cuts[1:]):
                if z1 - z0 < 0.01:
                    continue
                # 2 cm short of every opening: ending exactly at it put the backing's end in the same plane as the timber reveal
                # lining (z-fighting: the reveals shimmered as visitors moved, found by tools/audit/zfight_scan.py)
                for a, b in self.free(0.0, face[3], self.holes(name, z0 + 0.001, z1 - 0.001, pad=0.02)):
                    self.on_face(face, 'shadow', a, b, z0, z1, -0.38, -0.2, skip=('top', 'bottom'))

    def openings(self):
        self.backing()
        faces = dict(zip(NAMES, self.faces(self.hw, self.hd)))
        p = self.p
        # the windows: big panes you can see the room through, framed in carved deodar
        for name, u0, u1, z0, z1 in WINDOWS:
            self.use(GROUPS[name])
            f = faces[name]
            self.reveal(f, u0, u1, z0, z1)
            self.frame(f, u0, u1, z0, z1, carved=True, layers=2)
            self.glazing(f, u0, u1, z0, z1, max(2, round((u1 - u0) / 0.8)), 3)
            if name in ('front', 'left'):   # a timber planter box under the window (the app adds the winter greens)
                self.on_face(f, 'timber', u0 - 0.05, u1 + 0.05, z0 - 0.34, z0 - 0.12, 0.08, 0.34)
                self.on_face(f, 'carved', u0 - 0.07, u1 + 0.07, z0 - 0.14, z0 - 0.1, 0.06, 0.36)
                for u in (u0 + 0.08, u1 - 0.08):
                    self.hewn(f, 'carved', u - 0.04, u + 0.04, z0 - 0.48, z0 - 0.34, 0.02, 0.26)
        # the main entrance: a grand carved frame and pediment; the leaves stand open (the app's collision has the gap)
        self.use('wallS')
        f = faces['front']
        _, u0, u1, z0, z1 = DOOR
        self.reveal(f, u0, u1, z0, z1, sill=False)
        self.frame(f, u0, u1, z0, z1, carved=True, layers=2)
        self.pediment(f, u0, u1, z1 + 0.14 + 0.12, top=self.floor - 0.03)
        self.door_leaves(f, u0, u1, z1, double=True)
        self.on_face(f, 'stone', u0 - 0.3, u1 + 0.3, -0.02, 0.03, 0.0, 0.9, skip=('bottom',))   # worn threshold stone, flush
        self.anchors['DOOR_MAIN'] = self.pt(f, (u0 + u1) / 2, 0, 0.2)
        # the rear door to the stream path
        self.use('wallN')
        f = faces['back']
        _, u0, u1, z0, z1 = REAR_DOOR
        self.reveal(f, u0, u1, z0, z1, sill=False)
        self.frame(f, u0, u1, z0, z1, carved=False, layers=1)
        self.door_leaves(f, u0, u1, z1, double=False)
        # the east end: the tall glass from the floor to the eave, the balcony door inside it
        self.use('wallE')
        f = faces['right']
        _, u0, u1, z0 = TALL
        self.reveal(f, u0, u1, z0, self.floor, sill=True, top=False)   # the upper storey's sill strip is the head
        door = (BALCONY_DOOR[1], BALCONY_DOOR[2], 0.0, BALCONY_DOOR[4])
        for a, b in self.free(u0, u1, [(door[0], door[1])]):
            self.glazing(f, a, b, z0, door[3], max(1, round((b - a) / 0.9)), 2)
        self.glazing(f, u0, u1, door[3], self.floor, max(2, round((u1 - u0) / 0.9)), 1)
        for u in (door[0], door[1]):
            self.on_face(f, 'carved', u - 0.05, u + 0.05, 0, door[3], -0.24, -0.12)
        self.on_face(f, 'carved', door[0] - 0.05, door[1] + 0.05, door[3] - 0.04, door[3] + 0.06, -0.24, -0.12)
        self.anchors['DOOR_BALCONY'] = self.pt(f, (door[0] + door[1]) / 2, 0, -0.2)

    def door_leaves(self, face, u0, u1, top, double):
        """Leaves swung open INWARDS and folded almost flat against the inside wall, panelled and studded.

        Café access audit (2 Dec 2026): leaves open outwards stood in the way of anyone coming to the door at an angle, whatever the
        angle. Opened inwards to 170 degrees they lie along the inside wall, clear of the window tables, the cup wall and the bukhari;
        src/world/config/internationalCafe.ts gives them collision with the same angle (DOOR_LEAF_OPEN_DEG)."""
        width = u1 - u0
        leaves = [(u0, 1), (u1, -1)] if double else [(u1, -1)]
        leaf = width / 2 if double else width
        angle = math.radians(170)
        for hinge, sign in leaves:
            hx, hy, _ = self.pt(face, hinge, 0, -(WALL + 0.03))   # hinged at the inside face of the wall
            (_, (ax, ay), (nx, ny), _) = face
            # direction of the open leaf: back along the inside wall, away from the opening, 10 degrees off the wall (into the room)
            dx, dy = ax * sign * math.cos(angle) - nx * math.sin(angle), ay * sign * math.cos(angle) - ny * math.sin(angle)
            ox, oy = -dy * 0.03, dx * 0.03
            corners = [(hx, hy), (hx + dx * leaf, hy + dy * leaf)]
            pts = [(cx + sx * ox, cy + sx * oy, z) for z in (0.02, top - 0.02) for sx in (-1, 1) for cx, cy in corners]
            # 8 points: z0 side-, z0 side+, ... build as a slab: (a-,b-,a+,b+) bottom then top
            bottom = [(corners[0][0] - ox, corners[0][1] - oy, 0.02), (corners[1][0] - ox, corners[1][1] - oy, 0.02),
                      (corners[1][0] + ox, corners[1][1] + oy, 0.02), (corners[0][0] + ox, corners[0][1] + oy, 0.02)]
            topq = [(x, y, top - 0.02) for x, y, _ in bottom]
            self.g.poly('carved' if double else 'timber', bottom + topq, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
            del pts
            if self.lod == 0 and double:   # raised panels and studs on the outer face of each leaf
                for zc in (top * 0.2, top * 0.5, top * 0.8):
                    for t in (0.3, 0.7):
                        cx, cy = hx + dx * leaf * t, hy + dy * leaf * t
                        s = 0.05
                        q = [(cx - dx * leaf * 0.17 + ox * 1.6, cy - dy * leaf * 0.17 + oy * 1.6, zc - 0.25), (cx + dx * leaf * 0.17 + ox * 1.6, cy + dy * leaf * 0.17 + oy * 1.6, zc - 0.25),
                             (cx + dx * leaf * 0.17 + ox * 1.6, cy + dy * leaf * 0.17 + oy * 1.6, zc + 0.25), (cx - dx * leaf * 0.17 + ox * 1.6, cy - dy * leaf * 0.17 + oy * 1.6, zc + 0.25)]
                        self.g.poly('timber', q, [(0, 1, 2, 3)])
                        self.g.poly('carved', [(cx + ox * 2.2, cy + oy * 2.2, zc), (cx + ox * 1.6 - dx * s, cy + oy * 1.6 - dy * s, zc), (cx + ox * 1.6, cy + oy * 1.6, zc + s),
                                               (cx + ox * 1.6 + dx * s, cy + oy * 1.6 + dy * s, zc), (cx + ox * 1.6, cy + oy * 1.6, zc - s)],
                                    [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1)])

    # ---------- upper storey ----------
    def upper_storey(self):
        """Vertical deodar planks, carved windows with varied light (bright, dim, shuttered), the glass gable on the east."""
        p = self.p
        hw, hd = self.hw - 0.04, self.hd - 0.04
        self.use('upper')
        for name, face in zip(NAMES, self.faces(hw, hd)):
            length = face[3]
            gap = [(TALL[1] - 0.04, TALL[2] + 0.04)] if name == TALL[0] else []
            for a, b in self.free(0, length, gap):
                if self.lod == 0:
                    count = max(1, int((b - a) / 0.31))
                    for k in range(count):
                        u0, u1 = a + (b - a) * k / count, a + (b - a) * (k + 1) / count
                        self.on_face(face, 'carved', u0 + 0.006, u1 - 0.006, self.floor, self.eave, -0.05, self.rng.uniform(-0.008, 0.006), skip=('back', 'bottom', 'top'))
                else:
                    self.on_face(face, 'carved', a, b, self.floor, self.eave, -0.05, 0, skip=('back',))
                for z in (self.floor + 0.05, self.eave - 0.2):
                    self.on_face(face, 'timber', a - (0.06 if a == 0 else 0), b + (0.06 if b == length else 0), z, z + 0.11, -0.02, 0.05, skip=('back',))
        front, right, back, left = self.faces(hw, hd)
        # front: five arched windows; two warmly lit, two dimmer, one shuttered, so the house does not glow like a lantern
        lights = ['glow', 'glow_dim', 'glow', 'shutter', 'glow_dim']
        for k, light in enumerate(lights):
            u = p.width * (0.12 + 0.19 * k)
            self.upper_window(front, u, self.floor + 0.45, 0.82, 1.0, light)
        for u, light in ((p.width * 0.3, 'shutter'), (p.width * 0.68, 'glow_dim')):
            self.upper_window(back, u, self.floor + 0.5, 0.72, 0.9, light)
        self.upper_window(left, p.depth * 0.5, self.floor + 0.45, 0.82, 1.0, 'glow')
        # glass in the upper storey of the east end, continuing the tall glass
        f = right
        self.glazing(f, TALL[1], TALL[2], self.floor, self.eave, max(2, round((TALL[2] - TALL[1]) / 0.9)), 1)
        self.on_face(f, 'carved', TALL[1] - 0.08, TALL[2] + 0.08, self.floor - 0.02, self.floor + 0.08, -0.22, 0.03)

    def upper_window(self, face, u, z, width, height, light):
        panel = {'glow': 'glow', 'glow_dim': 'glow_dim', 'shutter': 'carved'}[light]
        self.on_face(face, panel, u - width / 2, u + width / 2, z, z + height, 0.0, 0.045, skip=('back',))
        if light == 'shutter':   # closed plank shutters
            for k in range(1, 4):
                uu = u - width / 2 + width * k / 4
                self.on_face(face, 'timber', uu - 0.012, uu + 0.012, z, z + height, 0.045, 0.06, skip=('back',))
        else:
            for off in (-width / 6, width / 6):
                self.on_face(face, 'timber', u + off - 0.018, u + off + 0.018, z, z + height, 0.045, 0.072, skip=('back',))
        self.frame(face, u - width / 2, u + width / 2, z, z + height, carved=True, layers=2)
        if self.lod == 0:
            self.cusped_arch(face, u - width / 2, u + width / 2, z + height, min(0.3, height * 0.3), 0.05, 0.09)

    # ---------- the gallery: benches and warm lanterns (decorative: it has no stair, the town is step-free) ----------
    def stair_bay(self):
        bays, _, x = super().stair_bay()
        return bays, None, x                       # no open bay: every bay has its railing

    def gallery_life(self):
        if self.lod != 0:
            return
        p = self.p
        z = self.floor
        y = -self.hd - 0.22
        for x0, x1 in ((-5.4, -3.2), (-0.6, 1.4), (3.2, 5.4)):
            self.g.box('carved', x0, y - 0.18, z + 0.42, x1, y + 0.18, z + 0.48)              # bench seat
            self.g.box('timber', x0, y + 0.13, z + 0.48, x1, y + 0.18, z + 0.86)              # backrest against the wall
            for x in (x0 + 0.1, x1 - 0.1):
                self.g.box('timber', x - 0.04, y - 0.15, z + 0.06, x + 0.04, y + 0.15, z + 0.42)
            self.g.box('glow_dim', (x0 + x1) / 2 - 0.25, y - 0.12, z + 0.49, (x0 + x1) / 2 + 0.25, y + 0.1, z + 0.55)   # a folded blanket, warm-lit
        # lanterns hanging under the head beam in alternate bays
        bays = max(2, round((2 * self.hw) / p.bay_width))
        head = self.eave - 0.12
        for k in range(1, bays, 2):
            x = -self.hw + 2 * self.hw * (k + 0.5) / bays
            ly = -self.hd - p.gallery_reach * 0.55
            self.g.box('timber', x - 0.01, ly - 0.01, head - 0.5, x + 0.01, ly + 0.01, head)
            self.g.box('timber', x - 0.09, ly - 0.09, head - 0.55, x + 0.09, ly + 0.09, head - 0.5)
            self.g.box('glow', x - 0.07, ly - 0.07, head - 0.78, x + 0.07, ly + 0.07, head - 0.55)
            self.g.box('timber', x - 0.08, ly - 0.08, head - 0.82, x + 0.08, ly + 0.08, head - 0.78)
            self.anchors[f'LANTERN_GALLERY_{k}'] = (x, ly, head - 0.66)
        # the signboard is fixed to the front of the gallery railing over the door: well clear of every head at the entrance
        # (hung below the gallery it came down to 1.95 m), and seen from the square above the people at the door
        door_x = -self.hw + (DOOR[1] + DOOR[2]) / 2
        sy, sz = -self.hd - p.gallery_reach - 0.11, z + 0.55
        self.g.box('carved', door_x - 1.45, sy - 0.045, sz - 0.27, door_x + 1.45, sy + 0.045, sz + 0.27)
        self.g.box('timber', door_x - 1.55, sy - 0.06, sz + 0.25, door_x + 1.55, sy + 0.06, sz + 0.33)
        self.g.box('timber', door_x - 1.55, sy - 0.06, sz - 0.33, door_x + 1.55, sy + 0.06, sz - 0.25)
        for dx in (-1.55, 1.55):
            self.g.box('timber', door_x + dx - 0.04, sy - 0.06, sz - 0.33, door_x + dx + 0.04, sy + 0.06, sz + 0.33)
            # two carved brackets tie it back to the railing
            self.g.box('carved', door_x + dx * 0.8 - 0.03, sy + 0.04, sz - 0.12, door_x + dx * 0.8 + 0.03, sy + 0.1, sz + 0.12)
        self.anchors['SIGN_BOARD'] = (door_x, sy - 0.05, sz)

    # ---------- roof: the house's slates, flare and ridge; the east gable is glass ----------
    def roof(self):
        p = self.p
        reach = p.gallery_reach
        half_x = self.hw + p.roof_gable_overhang + 0.4
        eave_y = self.hd + reach + p.roof_eave_overhang
        break_y = self.hd + reach * 0.35
        z_eave = self.eave - 0.04
        z_break = z_eave + (eave_y - break_y) * math.tan(math.radians(p.flare_pitch))
        z_ridge = z_break + break_y * math.tan(math.radians(p.pitch))
        self.z_ridge = z_ridge
        for sign in (-1, 1):
            tip_y, z_tip = eave_y + 0.3, z_eave + 0.045
            segments = (((sign * tip_y, z_tip), (sign * eave_y, z_eave), 1), ((sign * eave_y, z_eave), (sign * break_y, z_break), 3), ((sign * break_y, z_break), (0.0, z_ridge), 7))
            for (y0, z0), (y1, z1), rows in segments:
                def quad(x0, x1, t0, t1, lift):
                    a = (x0, y0 + (y1 - y0) * t0, z0 + (z1 - z0) * t0 + lift)
                    b = (x1, a[1], a[2])
                    c = (x1, y0 + (y1 - y0) * t1, z0 + (z1 - z0) * t1 + lift * 0.25)
                    d = (x0, c[1], c[2])
                    return (a, b, c, d) if sign < 0 else (d, c, b, a)
                self.g.slab('timber', quad(-half_x, half_x, 0, 1, 0.0), 0.07)
                if self.lod != 0:
                    self.g.slab('slate', quad(-half_x - 0.02, half_x + 0.02, 0, 1, 0.07), 0.05)
                    continue
                for row in range(rows):
                    x = -half_x - 0.02 - (0.2 if row % 2 else 0)
                    while x < half_x:
                        width = self.rng.uniform(0.5, 0.86)
                        a, b = max(x, -half_x - 0.02), min(x + width, half_x + 0.02)
                        if b - a > 0.08:
                            drop = self.rng.uniform(-0.04, 0.03)
                            self.g.slab('slate', quad(a + 0.008, b - 0.008, row / rows + drop / 3, min(1.0, (row + 1.18) / rows), 0.085 + self.rng.uniform(0, 0.012)), 0.035, hidden=True)
                        x += width
        # gable ends: the west in deodar planks with a small window; the east is glass between carved timber
        def gable_height(y):
            yy = abs(y)
            if yy >= break_y:
                return z_break - 0.02 - (yy - break_y) / (self.hd - break_y + 1e-6) * 0 if yy < self.hd else self.eave - 0.02
            return z_ridge - 0.12 - (z_ridge - 0.12 - (z_break - 0.02)) * yy / (break_y * 0.82) if yy < break_y * 0.82 else z_break - 0.02
        for sx in (-1, 1):
            x = sx * (self.hw - 0.04)
            outline = [(-self.hd, self.eave - 0.02), (self.hd, self.eave - 0.02), (break_y * 0.82, z_break - 0.02), (0, z_ridge - 0.12), (-break_y * 0.82, z_break - 0.02)]
            if sx < 0:
                pts = [(x, y, z) for y, z in outline]
                inner = [(px + 0.08, py, pz) for px, py, pz in pts]
                n = len(pts)
                faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
                self.g.poly('carved', pts + inner, faces)
                for k in range(-6, 7):
                    y = k * 0.38
                    if abs(y) < self.hd - 0.1:
                        top = z_ridge - 0.2 - abs(y) * math.tan(math.radians(p.pitch))
                        self.g.box('timber', x, y - 0.015, self.eave, x - 0.02, y + 0.015, max(top, self.eave + 0.05))
                self.g.box('glow_dim', x - 0.03, -0.35, z_break + 0.2, x + 0.01, 0.35, z_break + 0.85)
                self.g.box('timber', x - 0.06, -0.42, z_break + 0.12, x - 0.02, 0.42, z_break + 0.2)
            else:
                # the glass sits between Y = -(TALL[2] - hd) and Y = -(TALL[1] - hd) ... in face u: Y = u - hd
                y0, y1 = TALL[1] - self.hd, TALL[2] - self.hd
                def roofline(y):   # the underside of the roof boarding over the east wall
                    yy = abs(y)
                    if yy <= break_y:
                        return z_ridge - 0.16 - (z_ridge - z_break) * yy / break_y
                    return z_break - 0.04 - (z_break - z_eave) * (yy - break_y) / (eave_y - break_y)
                ys = sorted({y0, y1, 0.0, -self.hd, self.hd} | ({-break_y * 0.82, break_y * 0.82} if True else set()))
                # timber either side of the glass, following the roof line
                for a, b in ((-self.hd, y0), (y1, self.hd)):
                    steps = 6
                    pts = []
                    for i in range(steps + 1):
                        y = a + (b - a) * i / steps
                        pts.append((x, y, roofline(y)))
                    base = [(x, b, self.eave - 0.02), (x, a, self.eave - 0.02)]
                    poly = pts + base
                    n = len(poly)
                    inner = [(px - 0.08, py, pz) for px, py, pz in poly]
                    self.g.poly('carved', poly + inner, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)])
                # the glass, its sill and three mullions up to the roof line
                steps = 10
                top = [(x - 0.05, y0 + (y1 - y0) * i / steps, roofline(y0 + (y1 - y0) * i / steps) - 0.05) for i in range(steps + 1)]
                poly = [(x - 0.05, y1, self.eave), (x - 0.05, y0, self.eave)] + top[::-1][::-1]
                poly = [(x - 0.05, y0, self.eave)] + top + [(x - 0.05, y1, self.eave)]
                self.g.poly('glass', poly, [tuple(range(len(poly)))[::-1], tuple(range(len(poly)))])
                for t in (0.0, 0.25, 0.5, 0.75, 1.0):
                    y = y0 + (y1 - y0) * t
                    self.g.box('timber', x - 0.09, y - 0.04, self.eave, x - 0.01, y + 0.04, roofline(y) - 0.02)
                del ys
            bx = sx * (half_x - 0.03)
            for sy in (-1, 1):
                self.g.beam('timber', (bx, sy * (eave_y + 0.3), z_eave + 0.005), (bx, sy * eave_y, z_eave - 0.04), 0.07, 0.18)
                self.g.beam('timber', (bx, sy * eave_y, z_eave - 0.04), (bx, sy * break_y, z_break - 0.03), 0.07, 0.18)
                self.g.beam('timber', (bx, sy * break_y, z_break - 0.03), (bx, 0, z_ridge - 0.03), 0.07, 0.18)
            self.g.beam('carved', (bx, 0, z_ridge - 0.05), (bx + sx * 0.2, 0, z_ridge + 0.42), 0.09, 0.09)
        self.g.box('timber', -half_x - 0.05, -0.11, z_ridge + 0.04, half_x + 0.05, 0.11, z_ridge + 0.2)
        x = -half_x
        while x < half_x - 0.3:
            length = self.rng.uniform(0.7, 1.7)
            end = min(x + length, half_x)
            self.g.box('snow', x, -self.rng.uniform(0.14, 0.23), z_ridge + 0.17, end, self.rng.uniform(0.14, 0.23), z_ridge + 0.17 + self.rng.uniform(0.1, 0.16))
            x = end + self.rng.uniform(0.0, 0.12)
        # the bukhari's stone chimney on the north slope, above the stove (app: x 0.5, z -2.3, so Y = 2.3)
        cx, cy = 0.5, 2.3
        base = z_ridge - cy * math.tan(math.radians(p.pitch)) - 0.1
        self.g.box('stone', cx - 0.28, cy - 0.26, base, cx + 0.28, cy + 0.26, z_ridge + 0.55)
        self.g.box('stone', cx - 0.35, cy - 0.33, z_ridge + 0.55, cx + 0.35, cy + 0.33, z_ridge + 0.65)
        self.g.box('snow', cx - 0.31, cy - 0.29, z_ridge + 0.65, cx + 0.31, cy + 0.29, z_ridge + 0.72)
        self.anchors['SMOKE_01'] = (cx, cy, z_ridge + 0.75)
        del gable_height

    # ---------- the entrance: lanterns, a stone bench, firewood ----------
    def details(self):
        door_x = -self.hw + (DOOR[1] + DOOR[2]) / 2
        y = -self.hd - 0.3
        for dx in (-1.35, 1.35):           # bracket lanterns either side of the door, at 2.1 m (above a tall adult's head)
            lx = door_x + dx
            self.g.box('timber', lx - 0.025, y, 2.33, lx + 0.025, -self.hd, 2.39)
            self.g.box('timber', lx - 0.11, y - 0.11, 2.23, lx + 0.11, y + 0.11, 2.28)
            self.g.box('glow', lx - 0.08, y - 0.08, 1.97, lx + 0.08, y + 0.08, 2.23)
            self.g.box('timber', lx - 0.1, y - 0.1, 1.93, lx + 0.1, y + 0.1, 1.97)
            self.anchors[f'LANTERN_DOOR_{0 if dx < 0 else 1}'] = (lx, y, 2.1)
        # a carved bench under the west window, for waiting and photographs
        bx, by = -self.hw + 1.8, -self.hd - 0.55
        self.g.box('carved', bx - 0.8, by - 0.22, 0.42, bx + 0.8, by + 0.22, 0.48)
        for off in (-0.62, 0.62):
            self.g.box('stone', bx + off - 0.12, by - 0.18, 0, bx + off + 0.12, by + 0.18, 0.42, skip=('bottom',))
        # stacked firewood against the west wall, south end
        columns, rows = (8, 5) if self.lod == 0 else (3, 2)
        step_y, step_z = 2.2 / columns, 0.95 / rows
        x0 = -self.hw - 0.55
        for row in range(rows):
            for col in range(columns):
                yy = -self.hd + 0.4 + step_y * (col + 0.5) + (0.04 if row % 2 else 0)
                z = step_z * (row + 0.5)
                size = min(step_y, step_z, 0.3) * self.rng.uniform(0.78, 0.96) / 2
                self.g.box('carved', x0 + self.rng.uniform(-0.06, 0.04), yy - size, z - size, x0 + 0.5, yy + size, z + size)
        self.g.box('slate', x0 - 0.1, -self.hd + 0.3, 1.0, x0 + 0.62, -self.hd + 2.7, 1.06)   # a little slate roof over the woodpile
