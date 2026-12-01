"""Hand-crafted detail: irregular stones, chamfered timber, turned pillars, cusped arches, carved railings.

Face coordinates: u runs along a wall face, z is up, d points outward. See House.faces().
Polygons listed anticlockwise in (u, z) face outward.
"""
import math


class Ornament:
    """Mixed into House, which provides self.g, self.rng and self.lod."""

    def pt(self, face, u, z, d):
        (sx, sy), (ax, ay), (nx, ny), _ = face
        return (sx + ax * u + nx * d, sy + ay * u + ny * d, z)

    def natural_stone(self, face, u0, u1, z0, z1, depth, bulge):
        """An uneven six-sided stone with a bevelled face."""
        r = self.rng.uniform
        w, h = u1 - u0, z1 - z0
        cut = min(w, h) * 0.22
        back = [(u0 + r(0, 0.02), z0 + r(0, 0.012)), (u0 + w * r(0.35, 0.65), z0 + r(0, 0.02)), (u1 - r(0, 0.02), z0 + r(0, 0.014)),
                (u1 - r(0, 0.025), z1 - r(0, 0.03)), (u0 + w * r(0.35, 0.65), z1 - r(0, 0.012)), (u0 + r(0, 0.025), z1 - r(0, 0.035))]
        cu, cz = (u0 + u1) / 2, (z0 + z1) / 2
        front = [(u + (cu - u) * min(0.4, cut * r(0.6, 1.5) / (w / 2)), z + (cz - z) * r(0.14, 0.34)) for u, z in back]
        pts = [self.pt(face, u, z, -depth if depth < 0.05 else -0.05) for u, z in back]
        pts += [self.pt(face, u, z, bulge + r(-0.012, 0.012)) for u, z in front]
        faces = [(6, 7, 8, 9, 10, 11)] + [(i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6) for i in range(6)]
        self.g.poly('stone', pts, faces)

    def stones(self, face, z0, z1, u0, u1, depth, size=0.55):
        """A dry-stone course: mixed lengths, and now and then two thin stones stacked."""
        u = u0
        while u < u1 - 0.02:
            width = size * self.rng.uniform(0.45, 1.5)
            if u1 - (u + width) < size * 0.4:
                width = u1 - u
            end = min(u + width, u1)
            bulge = self.rng.uniform(-0.01, 0.04)
            if width < size * 0.95 and self.rng.random() < 0.45:
                mid = z0 + (z1 - z0) * self.rng.uniform(0.35, 0.65)
                self.natural_stone(face, u + 0.008, end - 0.008, z0 + 0.004, mid - 0.004, depth, bulge)
                self.natural_stone(face, u + 0.012, end - 0.006, mid + 0.004, z1 - 0.004, depth, bulge - 0.012)
            else:
                self.natural_stone(face, u + 0.008, end - 0.008, z0 + 0.004, z1 - 0.004, depth, bulge)
            u = end

    def hewn(self, face, material, u0, u1, z0, z1, d0, d1):
        """A hand-squared timber: chamfered outer edges and slightly uneven ends."""
        c = min(z1 - z0, d1 - d0) * 0.22
        wobble = self.rng.uniform(-0.007, 0.007)
        profile = [(z0, d0), (z0, d1 - c), (z0 + c, d1), (z1 - c, d1), (z1, d1 - c), (z1, d0)]
        pts = [self.pt(face, u0, z + wobble, d) for z, d in profile]
        pts += [self.pt(face, u1, z - wobble, d) for z, d in profile]
        faces = [(i, i + 6, i + 7, i + 1) for i in range(5)] + [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6)]
        self.g.poly(material, pts, faces)

    def stud(self, face, u, z, d, size, height=0.025, material='carved'):
        """A four-sided carved boss: only four triangles."""
        pts = [self.pt(face, u - size, z, d), self.pt(face, u, z - size, d), self.pt(face, u + size, z, d),
               self.pt(face, u, z + size, d), self.pt(face, u, z, d + height)]
        self.g.poly(material, pts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])

    def strip(self, face, material, a, b, width, d0, d1):
        """A flat carved slat from (u, z) point a to b, with its front and two edges."""
        du, dz = b[0] - a[0], b[1] - a[1]
        length = math.hypot(du, dz)
        ou, oz = -dz / length * width / 2, du / length * width / 2
        corners = [(a[0] - ou, a[1] - oz), (b[0] - ou, b[1] - oz), (b[0] + ou, b[1] + oz), (a[0] + ou, a[1] + oz)]
        pts = [self.pt(face, u, z, d1) for u, z in corners] + [self.pt(face, u, z, d0) for u, z in corners]
        self.g.poly(material, pts, [(0, 1, 2, 3), (4, 5, 1, 0), (3, 2, 6, 7)])

    def turned_pillar(self, face, u, z0, z1, d, capital=(0.2, 0.2)):
        """Square plinth block, waisted octagonal shaft with a pot-shaped swelling, bracket capital."""
        h = z1 - z0
        self.hewn(face, 'timber', u - 0.085, u + 0.085, z0, z0 + 0.2, d - 0.085, d + 0.085)
        self.hewn(face, 'timber', u - 0.085, u + 0.085, z0 + 0.92, z0 + 1.07, d - 0.085, d + 0.085)
        sides = 8 if self.lod == 0 else 4
        rings = [(0.2, 0.055), (0.92, 0.06), (1.07, 0.06), (1.2, 0.092), (1.31, 0.048), (h - 0.42, 0.058), (h - 0.3, 0.095), (h - 0.2, 0.062)]
        if self.lod != 0:
            rings = [rings[0], rings[3], rings[-1]]
        (_, (ax, ay), (nx, ny), _) = face
        cx, cy, _ = self.pt(face, u, 0, d)
        pts = []
        for height, radius in rings:
            for s in range(sides):
                angle = math.tau * (s + 0.5) / sides
                c, sn = math.cos(angle) * radius, math.sin(angle) * radius
                pts.append((cx + ax * c + nx * sn, cy + ay * c + ny * sn, z0 + height))
        faces = []
        for ring in range(len(rings) - 1):
            for s in range(sides):
                a, b = ring * sides + s, ring * sides + (s + 1) % sides
                faces.append((a, b, b + sides, a + sides))
        self.g.poly('carved', pts, faces)
        self.hewn(face, 'timber', u - 0.09, u + 0.09, z1 - 0.2, z1 - 0.11, d - 0.09, d + 0.09)
        # spreading capital; capital = reach before/after the post (shortened where a gallery ends at a wall)
        self.hewn(face, 'carved', u - capital[0], u + capital[1], z1 - 0.11, z1, d - 0.075, d + 0.085)

    def cusped_arch(self, face, a, b, head, spring, d0, d1):
        """A carved scalloped arch filling the top of a bay between u=a and u=b."""
        segments = 20 if self.lod == 0 else 6
        outline = []
        for i in range(segments + 1):
            t = i / segments
            x = 2 * t - 1
            rise = (1 - abs(x) ** 2.2) ** 0.62          # rounded, slightly pointed
            z = head - spring + (spring - 0.09) * rise
            if self.lod == 0 and 0 < i < segments:      # five cusps on each side
                z -= 0.055 * (1 - abs(math.sin(t * math.pi * 5)))
            outline.append((a + (b - a) * t, z))
        pts = []
        for u, z in outline:
            pts += [self.pt(face, u, z, d1), self.pt(face, u, head, d1), self.pt(face, u, z, d0)]
        faces = []
        for i in range(segments):
            p, q = i * 3, (i + 1) * 3
            faces += [(p, q, q + 1, p + 1), (p + 2, q + 2, q, p)]
        self.g.poly('carved', pts, faces)
        if self.lod == 0:
            for u in (a + 0.13, b - 0.13):
                self.stud(face, u, head - 0.13, d1, 0.06)
            self.stud(face, (a + b) / 2, head - 0.045, d1, 0.04)

    def railing_panel(self, face, a, b, z0, z1, pattern):
        """Carved wooden railing between two posts. Two patterns alternate around the gallery."""
        d0, d1 = -0.085, -0.045
        mid_u, mid_z = (a + b) / 2, (z0 + z1) / 2
        if self.lod != 0:
            self.on_face(face, 'carved', a, b, z0 + 0.08, z1 - 0.08, d0, d1, skip=('back',))
            return
        for u in (a + 0.035, b - 0.035, mid_u):
            self.strip(face, 'carved', (u, z0), (u, z1), 0.045, d0, d1)
        for left, right in ((a + 0.055, mid_u - 0.02), (mid_u + 0.02, b - 0.055)):
            cu = (left + right) / 2
            if pattern == 0:  # crossed lattice with a flower boss
                self.strip(face, 'carved', (left, z0), (right, z1), 0.035, d0, d1)
                self.strip(face, 'carved', (left, z1), (right, z0), 0.035, d0, d1 - 0.006)
                self.stud(face, cu, mid_z, d1, 0.065, 0.03)
            else:             # diamond within the panel
                corners = [(left, mid_z), (cu, z0), (right, mid_z), (cu, z1)]
                for i in range(4):
                    self.strip(face, 'carved', corners[i], corners[(i + 1) % 4], 0.035, d0, d1)
                self.stud(face, cu, mid_z, d1 - 0.02, 0.085, 0.045, 'timber')
