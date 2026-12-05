"""Working-farm dressing for the Kullu farmhouse (V03b, user review 2 Dec 2026): two variants.

- garden:  three dry-stone terrace beds stepping up the slope beside the house, a narrow flagged path with steps
           between them, rows of winter vegetables (cabbage, sarson / mustard greens, radish, garlic), apple crates.
- harvest: maize cobs draped in bunches over the balcony rail and hung in strings from the rafters, strings of red
           chillies, pumpkins drying on the roof skirt and by the byre.
Plants, cobs, chillies and pumpkins are `produce` geometry coloured per vertex from geometry.PALETTE (own work).
Everything is hand-varied from the seed: counts, spacing, size, lean and colour, so no two rows or bunches match.
Each plant or cob is a few dozen triangles merged into one mesh: one draw call, cheap to repeat.
"""
import math

from .parts import FOOTING
from .produce import CARDS, SOIL_ROWS, cell_uv


class FarmMixin:
    """Mixed into Farmhouse (needs hw, hd, floor, eave, rng, g, lod and the shared parts)."""

    def farm(self):
        p = self.p
        if p.animal_spot:  # reserved space for a cow and goats later (W11): kept clear, marked by an anchor
            x0 = self.hw + p.plinth_projection + 0.4
            self.anchors['ANIMALS_01'] = (x0 + 1.5, 0.0, 0.0)  # centre of a clear 3.0 m x 3.6 m area
        if p.farm == 'garden':
            self.garden()
        elif p.farm == 'harvest':
            self.harvest()

    # --- small shapes ---

    def card(self, x, y, z, height, width, angle, lean, cell, shade):
        """One picture card: an upright quad (drawn from both sides) showing an alpha cut-out from the produce atlas."""
        dx, dy = math.cos(angle) * width / 2, math.sin(angle) * width / 2
        pts = [(x - dx, y - dy, z - 0.01), (x + dx, y + dy, z - 0.01),
               (x + dx + lean[0], y + dy + lean[1], z + height), (x - dx + lean[0], y - dy + lean[1], z + height)]
        uvs = [cell_uv(cell, 0, 0), cell_uv(cell, 1, 0), cell_uv(cell, 1, 1), cell_uv(cell, 0, 1)]
        self.g.coloured('produce', pts, [(0, 1, 2, 3)], 'card', shade, uvs)

    def crossed(self, x, y, z, size, cells, quads=2):
        """A plant as 2-3 crossed picture cards with its own turn, size, lean and picture."""
        r = self.rng.uniform
        start = r(0, math.pi)
        lean = (r(-0.04, 0.04) * size, r(-0.04, 0.04) * size)
        cell = cells[int(r(0, len(cells) - 1e-6))]
        shade = r(0.82, 1.08)
        for k in range(quads):
            self.card(x, y, z, size * r(0.92, 1.05), size, start + math.pi * k / quads, lean, cell, shade)

    def dome(self, x, y, z, radius, height, segs, name, shade, lobes=0, squash=1.0, rings=None, cell=None):
        """A low rounded head (cabbage, pumpkin, apple): rings of a squashed sphere, optional lobes.
        cell: a picture in the produce atlas projected from above (the cabbage head); otherwise plain vertex colour."""
        r = self.rng.uniform
        rings = rings or (3 if self.lod == 0 else 2)
        if cell:  # a cabbage head: wide and low, its widest just above the soil, rounded over the top
            profile = [(0.32, 1.0), (0.78, 0.68)][:rings]
        else:
            profile = [((1 - math.cos(math.pi * i / (rings + 1))) / 2, math.sin(math.pi * i / (rings + 1))) for i in range(1, rings + 1)]
        pts, faces = [(x, y, z)], []
        for level, scale in profile:
            for k in range(segs):
                b = math.tau * k / segs
                lobe = 1 + (0.09 * math.cos(b * lobes) if lobes else 0)
                rr = radius * scale * lobe * r(0.95, 1.05)
                pts.append((x + math.cos(b) * rr * squash, y + math.sin(b) * rr, z + height * level))
        pts.append((x, y, z + height))
        top = len(pts) - 1
        faces += [(0, 1 + (k + 1) % segs, 1 + k) for k in range(segs)]
        for i in range(rings - 1):
            for k in range(segs):
                a0, b0 = 1 + i * segs + k, 1 + i * segs + (k + 1) % segs
                faces.append((a0, b0, b0 + segs, a0 + segs))
        last = 1 + (rings - 1) * segs
        faces += [(last + k, last + (k + 1) % segs, top) for k in range(segs)]
        uvs = None
        if cell:
            uvs = [cell_uv(cell, 0.5 + (px - x) / (2.3 * radius), 0.5 + (py - y) / (2.3 * radius)) for px, py, _ in pts]
        self.g.coloured('produce', pts, faces, name, shade, uvs)

    def cob(self, top, direction, length, radius, shade, husk=True):
        """A maize cob hanging from `top` along `direction`: a tapered six-sided body, husk leaves at the top."""
        segs = 5 if self.lod == 0 else 3
        dx, dy, dz = direction
        n = math.sqrt(dx * dx + dy * dy + dz * dz)
        d = (dx / n, dy / n, dz / n)
        ref = (0.0, 0.0, 1.0) if abs(d[2]) < 0.9 else (1.0, 0.0, 0.0)
        u = (d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2], d[0] * ref[1] - d[1] * ref[0])
        un = math.sqrt(sum(c * c for c in u))
        u = tuple(c / un for c in u)
        v = (d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0])
        rings = [(0.0, 0.55), (0.12, 1.0), (0.7, 0.92), (1.0, 0.35)]
        pts = []
        for t, s in rings:
            c = tuple(top[i] + d[i] * length * t for i in range(3))
            for k in range(segs):
                a = math.tau * k / segs
                pts.append(tuple(c[i] + (u[i] * math.cos(a) + v[i] * math.sin(a)) * radius * s for i in range(3)))
        faces = [(r * segs + k, r * segs + (k + 1) % segs, (r + 1) * segs + (k + 1) % segs, (r + 1) * segs + k)
                 for r in range(len(rings) - 1) for k in range(segs)]
        faces.append(tuple(reversed(range(segs))))
        faces.append(tuple((len(rings) - 1) * segs + k for k in range(segs)))
        self.g.coloured('produce', pts, faces, 'maize' if shade > 0.97 else 'maize_deep', shade)
        if husk and self.lod == 0:  # pale husk leaves pulled back above the cob: the cord they hang by
            for k in range(2):
                a = math.tau * (k / 2 + self.rng.uniform(0, 0.25))
                side = tuple((u[i] * math.cos(a) + v[i] * math.sin(a)) * radius * 1.3 for i in range(3))
                tip = tuple(top[i] - d[i] * length * 0.45 + side[i] for i in range(3))
                self.g.poly('hay', [top, tuple(top[i] + side[i] * 0.4 + d[i] * 0.03 for i in range(3)), tip], [(0, 1, 2), (2, 1, 0)])

    def chilli_string(self, x, y, z_top, length):
        """Red chillies tied round a hanging cord, a little spiral of them all the way down."""
        r = self.rng.uniform
        self.g.beam('carved', (x, y, z_top + 0.02), (x, y, z_top - length), 0.012, 0.012)  # the cord
        count = int(length / (0.024 if self.lod == 0 else 0.09))
        for k in range(count):
            z = z_top - 0.06 - (length - 0.08) * k / count
            a = k * 2.3 + r(-0.3, 0.3)
            ox, oy = math.cos(a) * 0.03, math.sin(a) * 0.03
            tip = (x + ox * 3.6, y + oy * 3.6, z - r(0.08, 0.13))
            w = (-oy * 0.6, ox * 0.6)
            pts = [(x + ox + w[0], y + oy + w[1], z), (x + ox - w[0], y + oy - w[1], z), (x + ox, y + oy, z + 0.018), tip]
            self.g.coloured('produce', pts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], 'chilli' if r(0, 1) < 0.7 else 'chilli_dark', r(0.85, 1.1))

    # --- kitchen garden ---

    def stone_face(self, start, along, normal, length, z0, z1):
        """A dry-stone retaining wall face: courses of the shared stone texture, each set a little in or out by hand."""
        face = (start, along, normal, length)
        courses = max(1, round((z1 - z0) / 0.22))
        for i in range(courses):
            a, b = z0 + (z1 - z0) * i / courses, z0 + (z1 - z0) * (i + 1) / courses
            out = self.rng.uniform(-0.006, 0.022) if self.lod == 0 else 0.0
            self.on_face(face, 'stone', 0, length, a, b - 0.008, -0.2, out, skip=('back', 'bottom'))
        return face

    def garden(self):
        """Three terrace beds beside the house (to its left), a flagged path with steps, apple crates.

        garden_slope 0 (default): raised beds stepping up the side of the house, as first approved.
        garden_slope > 0: the hill falls away to the left at that gradient (0.2 = 20 %) from the edge of the house's
        level platform; each bed is a level terrace stepping DOWN the hill, held by a dry-stone retaining wall on its
        downhill side as high as the step. Everything continues below the ground line, so nothing floats.
        """
        s = self.p.garden_slope
        front, back = -self.hd - 0.4, self.hd - 0.2
        path = (-0.32, 0.28)
        crops = [('cabbage', 'radish'), ('mustard', 'garlic'), ('mustard', 'cabbage')]
        x_start = -self.hw - 1.25

        def ground(x):
            return 0.0 if s <= 0 or x >= x_start else s * (x - x_start)

        self.garden_beds = []
        tops = []
        for i in range(3):
            x_house = x_start - i * 2.15      # the side facing the house
            x_far = x_house - 2.1
            top = 0.42 + 0.43 * i if s <= 0 else ground(x_house) + 0.42
            low = ground(x_far)                # lowest ground under the bed
            tops.append(top)
            self.garden_beds.append((x_far, x_house, front, back, top, low - FOOTING))
            self.g.box('shadow', x_far + 0.05, front + 0.05, min(0.0, low), x_house - 0.05, back - 0.05, top - 0.04, skip=('bottom',))
            walls = [((x_far, front), (1, 0), (0, -1), x_house - x_far),        # front end
                     ((x_house, back), (-1, 0), (0, 1), x_house - x_far)]       # back end
            if s <= 0 or i == 0:
                walls.append(((x_house, front), (0, 1), (1, 0), back - front))  # facing the house
            if (s <= 0 and i == 2) or s > 0:
                walls.append(((x_far, back), (0, -1), (-1, 0), back - front))   # the downhill / outer side
            for start, along, normal, length in walls:
                self.stone_face(start, along, normal, length, low, top)
                self.on_face((start, along, normal, length), 'stone', 0, length, low - FOOTING, low, -0.2, 0.0, skip=('back', 'top', 'bottom'))
            coping_x = x_house if s <= 0 else x_far + 0.22
            self.g.box('stone', coping_x - 0.24, front + 0.02, top - 0.04, coping_x + 0.02, back - 0.02, top + 0.03, skip=('bottom',))
            # the path: stone flags at bed level, and two solid steps between levels
            self.g.box('stone', x_far, path[0], top - 0.05, x_house - 0.2, path[1], top + 0.02, skip=('bottom',))
            if s <= 0 or i == 0:  # up from the level on the house side
                below = 0.0 if i == 0 else tops[i - 1]
                for step, out in ((0.5, 0.6), (1.0, 0.3)):
                    h = below + (top - below) * step
                    self.g.box('stone', x_house + out - 0.3, path[0] - 0.02, below - (FOOTING if i == 0 else 0.0), x_house + out, path[1] + 0.02,
                               h + 0.02, skip=('bottom',))
            else:  # down from the bed above: the steps stand on this bed, against the wall of the one above
                upper = tops[i - 1]
                for step, (a, b) in ((0.5, (0.6, 0.3)), (1.0, (0.3, 0.0))):
                    h = top + (upper - top) * step
                    self.g.box('stone', x_house + 0.05 - a, path[0] - 0.02, top - 0.3, x_house + 0.05 - b, path[1] + 0.02, h + 0.02, skip=('bottom',))
            for y in (path[0] - 0.08, path[1]):  # low stone kerbs along both sides of the path
                self.g.box('stone', x_far + 0.1, y, top - 0.04, x_house - 0.25, y + 0.08, top + 0.08, skip=('bottom',))
            for (y0, y1), crop in zip(((front + 0.15, path[0] - 0.12), (path[1] + 0.12, back - 0.15)), crops[i]):
                self.plot(x_far + 0.22, x_house - 0.28, y0, y1, top - 0.025, crop, sparse=(i == 2 and crop == 'cabbage'))
        self.apple_crates(-self.hw - 0.65, -2.3)

    def plot(self, x0, x1, y0, y1, z, crop, sparse=False):
        """A planted plot: a tilled soil card (ridges and seedlings in the picture) and rows of one crop on the ridges.
        Medium and distant versions keep only the earth, in the colour of a planted bed."""
        r = self.rng.uniform
        quad = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
        if self.lod != 0:
            self.g.coloured('produce', quad, [(0, 1, 2, 3)], 'bed_mix')
            return
        uvs = [cell_uv('soil', 0, 0), cell_uv('soil', 1, 0), cell_uv('soil', 1, 1), cell_uv('soil', 0, 1)]
        self.g.coloured('produce', quad, [(0, 1, 2, 3)], 'card', r(0.9, 1.05), uvs)
        spacing = {'cabbage': 0.36, 'mustard': 0.22, 'radish': 0.2, 'garlic': 0.17}[crop]
        for row in range(SOIL_ROWS):  # the same rows as the ridges painted in the soil
            y = y0 + (y1 - y0) * (row + 0.5) / SOIL_ROWS + r(-0.015, 0.015)
            x = x0 + r(0.04, spacing * 0.7)
            while x < x1 - 0.06:
                if r(0, 1) > (0.55 if sparse else 0.07):  # a few gaps: eaten, picked, never came up
                    self.plant(crop, x + r(-0.02, 0.02), y, z, r(0.82, 1.2))
                x += spacing * r(0.85, 1.2)

    def plant(self, crop, x, y, z, s):
        r = self.rng.uniform
        if crop == 'cabbage':  # low-poly head in the cabbage picture, outer leaves as cut-out cards
            for k in range(3):  # big outer leaves cupping the head
                a = math.tau * k / 3 + r(-0.35, 0.35)
                self.leaf_card(x, y, z, a, 0.27 * s, 0.25 * s, r(0.85, 1.1))
            self.dome(x, y, z + 0.01, 0.12 * s, 0.13 * s, 6, 'card', r(0.88, 1.08), rings=2, cell='cabbage_head')
        elif crop == 'mustard':
            flower = r(0, 1) < 0.3
            size = r(0.34, 0.46) * s
            self.crossed(x, y, z, size, ('mustard_flower',) if flower else CARDS['mustard'], quads=3 if size > 0.44 else 2)
        else:
            self.crossed(x, y, z, (0.24 if crop == 'radish' else 0.3) * s, CARDS[crop], quads=2)

    def leaf_card(self, x, y, z, angle, length, width, tilt):
        """A cabbage's outer leaf: the leaf picture on a quad spreading out and up from the head."""
        dx, dy = math.cos(angle), math.sin(angle)
        sx, sy = -dy * width / 2, dx * width / 2
        reach, rise = length * math.sin(tilt), length * math.cos(tilt)
        pts = [(x + sx, y + sy, z), (x - sx, y - sy, z), (x + dx * reach - sx, y + dy * reach - sy, z + rise),
               (x + dx * reach + sx, y + dy * reach + sy, z + rise)]
        uvs = [cell_uv('cabbage_leaf', 0, 0), cell_uv('cabbage_leaf', 1, 0), cell_uv('cabbage_leaf', 1, 1), cell_uv('cabbage_leaf', 0, 1)]
        self.g.coloured('produce', pts, [(0, 1, 2, 3)], 'card', self.rng.uniform(0.85, 1.05), uvs)

    def apple_crates(self, x, y):
        """A few slatted apple crates by the path, two stacked, the top ones full of red and green apples."""
        r = self.rng.uniform
        spots = [(x, y, 0.0), (x + r(-0.04, 0.04), y + 0.46, 0.0), (x + r(-0.03, 0.03), y + 0.23, 0.36), (x + 0.04, y - 0.5, 0.0)]
        for i, (cx, cy, z) in enumerate(spots):
            w, d, h = 0.4, 0.58, 0.34  # long side along the path
            for k in range(2 if self.lod == 0 else 1):  # the slatted long sides and the solid ends
                a, b = z + h * k / 2 + 0.01, z + h * (k + 1) / 2 - 0.03
                for sy in (-1, 1):
                    self.g.box('carved', cx - w / 2, cy + sy * d / 2 - 0.012, a, cx + w / 2, cy + sy * d / 2 + 0.012, b)
            for sx in (-1, 1):
                self.g.box('timber', cx + sx * w / 2 - 0.02, cy - d / 2, z, cx + sx * w / 2 + 0.02, cy + d / 2, z + h, skip=('bottom',))
            self.g.box('carved', cx - w / 2, cy - d / 2, z, cx + w / 2, cy + d / 2, z + 0.02, skip=('bottom',))
            if z == 0.0:
                self.footing(cx - w / 2, cy - d / 2, cx + w / 2, cy + d / 2)
            if i in (1, 2, 3) and self.lod == 0:  # apples heaped in the crates on top
                for k in range(6):
                    ax, ay = cx + r(-0.13, 0.13), cy + r(-0.2, 0.2)
                    self.dome(ax, ay, z + h - 0.07 + r(0, 0.04), 0.05, 0.085, 5, 'apple' if r(0, 1) < 0.7 else 'apple_green', r(0.85, 1.1), rings=2)

    # --- drying harvest ---

    def harvest(self):
        """Maize over the balcony rail and from the rafters, chilli strings, pumpkins on the roof skirt and the ground."""
        r = self.rng.uniform
        p = self.p
        reach = p.gallery_reach
        posts = self.front_posts()
        open_bay = len(posts) - 3
        y_rail = -(self.hd + reach) - 0.06
        rail = self.floor + 0.92
        # bunches draped over the rail, an uneven number per bay, none in the stair's bay
        for k in range(len(posts) - 1):
            if k == open_bay:
                continue
            a, b = posts[k] - self.hw - reach + 0.2, posts[k + 1] - self.hw - reach - 0.2
            for _ in range(int(r(1, 3.4))):
                x = r(a, b)
                count = int(r(8, 15)) if self.lod == 0 else 3
                for c in range(count):
                    fan = (c - count / 2) * 0.07 + r(-0.03, 0.03)
                    top = (x + fan * 0.5, y_rail - r(0, 0.03), rail + 0.08)
                    self.cob(top, (fan, -r(0.05, 0.25), -1.0), r(0.17, 0.24), r(0.028, 0.036), r(0.88, 1.08))
        # strings hung from the rafters outside the balcony (where the roof shelters them), never over the stair
        half_x = self.roof_shape[0]
        count = max(2, round(2 * half_x / 0.62))
        rafters = [-half_x + 0.12 + (2 * half_x - 0.24) * k / count for k in range(count + 1)]
        stair_x = self.stair_x()
        y = -(self.hd + reach + 0.28)
        z_top = self.roof_underside(abs(y)) - 0.06 - 0.055
        chosen = [x for x in rafters if abs(x - stair_x) > 0.9 and abs(x) < self.hw + 0.3]
        for i, x in enumerate(chosen):
            kind = r(0, 1)
            if kind < 0.5:  # a long, dense cluster of cobs tied round a cord (a golden bottlebrush)
                length = r(0.9, 1.6)
                self.g.beam('carved', (x, y, z_top + 0.02), (x, y, z_top - length - 0.05), 0.014, 0.014)
                n = int(length / 0.05) if self.lod == 0 else int(length / 0.2)
                for c in range(n):
                    z = z_top - 0.08 - (length - 0.1) * c / max(n - 1, 1)
                    a = c * 2.4 + r(-0.5, 0.5)
                    self.cob((x + math.cos(a) * 0.02, y + math.sin(a) * 0.02, z), (math.cos(a), math.sin(a), -r(0.25, 0.6)),
                             r(0.16, 0.22), r(0.027, 0.034), r(0.88, 1.08), husk=(c % 3 == 0))
            elif kind < 0.85:
                self.chilli_string(x, y + r(-0.05, 0.05), z_top, r(0.8, 1.3))
        # pumpkins drying on the flared roof skirt (the flatter part), and two by the byre wall
        half_x, eave_y, break_y, z_eave = self.roof_shape
        for _ in range(int(r(4, 6))):
            px = r(-self.hw + 0.6, self.hw - 0.6)
            if abs(px - stair_x) < 0.6:
                px += 1.2
            py = -r(break_y + 0.15, eave_y - 0.25)
            base = self.roof_underside(abs(py)) + 0.07 + 0.11
            self.pumpkin(px, py, base, r(0.19, 0.27))
        for dx in (-r(2.0, 2.4), -r(2.6, 3.0)):
            self.pumpkin(-self.hw + self.door_u + dx, -self.hd - p.plinth_projection - r(0.3, 0.45), 0.0, r(0.22, 0.3))

    def pumpkin(self, x, y, z, radius):
        r = self.rng.uniform
        if z == 0.0:  # on the ground: a hidden footing for slopes
            self.footing(x - radius * 0.6, y - radius * 0.6, x + radius * 0.6, y + radius * 0.6)
        self.dome(x, y, z, radius, radius * r(1.1, 1.35), 12 if self.lod == 0 else 6, 'pumpkin' if r(0, 1) < 0.75 else 'pumpkin_pale',
                  r(0.88, 1.1), lobes=6, squash=r(0.92, 1.08))
        if self.lod == 0:
            h = radius * 1.25
            self.g.beam('carved', (x, y, z + h * 0.95), (x + r(-0.03, 0.03), y + r(-0.03, 0.03), z + h + 0.06), 0.03, 0.03)

    def distant_parts(self, g):
        """The distant version keeps the terrace beds as plain blocks (stone sides, planted-earth tops)."""
        for x_far, x_house, front, back, top, bottom in getattr(self, 'garden_beds', ()):
            g.box('stone', x_far, front, bottom, x_house, back, top - 0.04, skip=('bottom', 'top'))
            g.coloured('produce', [(x_far, front, top - 0.04), (x_house, front, top - 0.04), (x_house, back, top - 0.04), (x_far, back, top - 0.04)],
                       [(0, 1, 2, 3)], 'bed_mix')
