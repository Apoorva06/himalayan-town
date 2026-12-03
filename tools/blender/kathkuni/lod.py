"""Medium (LOD1) and distant (LOD2) houses: simpler shapes wearing textures baked from LOD0.

Medium keeps everything that shapes the outline: corner beam ends, brackets, pillars, handrails,
railing lattice, stair and roof edges. Carving, stone joints, slates and arch cusps are textures.
Distant keeps only the main masses; each gallery side is a single see-through picture.
"""
import math

import bpy

from .uv import face_uvs

from .geometry import Builder
from .parts import FOOTING

NAMES = ('front', 'right', 'back', 'left')


class UvBuilder(Builder):
    """Collects polygons with texture coordinates. Plain shapes use a colour swatch in the atlas."""

    def __init__(self, atlas):
        self.atlas = atlas
        self.verts, self.faces, self.uvs = [], [], []
        self.materials = []  # material key per face, or None for atlas pictures (mixed materials)

    def _add(self, points, faces, uv_of, material=None):
        base = len(self.verts)
        self.verts.extend(tuple(round(c, 5) for c in p) for p in points)
        for face in faces:
            self.faces.append(tuple(base + i for i in face))
            self.uvs.append([uv_of(i) for i in face])
            self.materials.append(material)

    def poly(self, material, points, faces):
        uv = self.atlas.swatch_uv(material)
        self._add(points, faces, lambda _: uv, material)

    def coloured(self, material, points, faces, name, shade=1.0, uvs=None):
        """Farm produce: a small swatch of its palette colour in the atlas (the medium version has no vertex colours)."""
        uv = self.atlas.swatch_uv(f'{material}:{name}')
        self._add(points, faces, lambda _: uv, material)

    def textured(self, panel, points, mirror=None):
        """mirror: axis (0 = x, 1 = y) flipped before looking up the picture, to reuse it opposite."""
        def uv_of(i):
            q = list(points[i])
            if mirror is not None:
                q[mirror] = -q[mirror]
            return self.atlas.uv(panel, q)
        self._add(points, [tuple(range(len(points)))], uv_of)


def copy_part(g, tagged, section, materials=None):
    """Reuse LOD0 polygons unchanged where they are already cheap."""
    for key, (verts, faces) in sorted(tagged.sections[section].items()):
        if materials is None or key in materials:
            g.poly(key, verts, faces)


def wall_quad(h, g, face, panel, u0, u1, z0, z1, d):
    g.textured(panel, [h.pt(face, u0, z0, d), h.pt(face, u1, z0, d), h.pt(face, u1, z1, d), h.pt(face, u0, z1, d)])


def shell(h, g):
    """Plinth, both storeys and gable ends."""
    p, hw, hd = h.p, h.hw, h.hd
    out = p.plinth_projection
    for prefix, half_w, half_d, z0, z1, d in (('plinth', hw + out, hd + out, 0, p.plinth, 0.012),
                                              ('lower', hw, hd, p.plinth, h.floor, 0.02),
                                              ('upper', hw - 0.04, hd - 0.04, h.floor, h.eave, 0.015)):
        for name, face in zip(NAMES, h.faces(half_w, half_d)):
            wall_quad(h, g, face, f'{prefix}_{name}', -d, face[3] + d, z0, z1, d)  # meet the next face at the corner
    a, b = hw + out, hd + out
    g.poly('stone', [(-a, -b, p.plinth), (a, -b, p.plinth), (a, b, p.plinth), (-a, b, p.plinth)], [(0, 1, 2, 3)])
    g.box('stone', -a, -b, -FOOTING, a, b, 0.0, skip=('top', 'bottom'))  # foundation skirt below the ground line
    by, zb, zr = h.break_y, h.z_break, h.z_ridge
    for sign in (-1, 1):
        x = sign * (hw - 0.04)
        points = [(x, -hd, h.eave - 0.02), (x, hd, h.eave - 0.02), (x, by * 0.82, zb - 0.02), (x, 0, zr - 0.12), (x, -by * 0.82, zb - 0.02)]
        if sign < 0:
            points.reverse()
        g.textured('gable', points, mirror=0 if sign > 0 else None)


def roof(h, g, tagged, medium):
    p = h.p
    half_x = h.hw + p.gallery_reach + p.roof_gable_overhang
    eave_y = h.hd + p.gallery_reach + p.roof_eave_overhang
    z_eave = h.eave - 0.04
    by, zb, zr = h.break_y, h.z_break, h.z_ridge
    profile = [(eave_y + 0.3, z_eave + 0.045), (eave_y, z_eave), (by, zb), (0.0, zr)]
    lift = 0.095
    for side in (-1, 1):
        for (y0, z0), (y1, z1) in zip(profile, profile[1:]):
            quad = [(-half_x - 0.02, side * y0, z0 + lift), (half_x + 0.02, side * y0, z0 + lift),
                    (half_x + 0.02, side * y1, z1 + lift), (-half_x - 0.02, side * y1, z1 + lift)]
            if side > 0:
                quad.reverse()
            g.textured('roof', quad, mirror=1 if side > 0 else None)
            under = [(x, y, z - lift - 0.07) for x, y, z in reversed(quad)]
            g.poly('timber', under, [(0, 1, 2, 3)])
        tip_y, tip_z = profile[0]
        g.poly('timber', [(-half_x, side * tip_y, tip_z - 0.07), (half_x, side * tip_y, tip_z - 0.07),
                          (half_x, side * tip_y, tip_z + lift), (-half_x, side * tip_y, tip_z + lift)], [(0, 1, 2, 3)])
    for sx in (-1, 1):  # barge boards close the roof ends
        bx = sx * (half_x - 0.03)
        for sy in (-1, 1):
            if medium:
                g.beam('timber', (bx, sy * (eave_y + 0.3), z_eave + 0.005), (bx, sy * eave_y, z_eave - 0.04), 0.07, 0.18)
            g.beam('timber', (bx, sy * eave_y, z_eave - 0.04), (bx, sy * by, zb - 0.03), 0.07, 0.18)
            g.beam('timber', (bx, sy * by, zb - 0.03), (bx, 0, zr - 0.03), 0.07, 0.18)
        if medium:
            g.beam('carved', (bx, 0, zr - 0.05), (bx + sx * 0.2, 0, zr + 0.42), 0.09, 0.09)
    g.box('timber', -half_x - 0.05, -0.11, zr + 0.04, half_x + 0.05, 0.11, zr + 0.2)
    if medium:
        copy_part(g, tagged, 'roof', materials=('snow',))
    else:
        g.box('snow', -half_x + 0.1, -0.17, zr + 0.19, half_x - 0.1, 0.17, zr + 0.3, skip=('bottom',))
    cx, cy = h.hw * 0.45, 1.0
    base = zr - cy * math.tan(math.radians(p.pitch)) - 0.1
    g.box('stone', cx - 0.24, cy - 0.22, base, cx + 0.24, cy + 0.22, zr + 0.45, skip=('bottom',))
    g.box('stone', cx - 0.31, cy - 0.29, zr + 0.45, cx + 0.31, cy + 0.29, zr + 0.55)


def courses(p, floor):
    """The same course heights as House.kath_kuni_walls."""
    out, z = [], p.plinth
    while z < floor - 0.01:
        for kind, height in (('timber', p.timber_course), ('stone', p.stone_course)):
            if z >= floor - 0.01:
                break
            top = min(z + height, floor)
            if floor - top < p.timber_course:
                top = floor
            out.append((kind, z, top))
            z = top
    return out


def corner_ends(h):
    p = h.p
    for index, (kind, z0, z1) in enumerate(courses(p, h.floor)):
        if kind != 'timber':
            continue
        for side, face in enumerate(h.faces(h.hw, h.hd)):
            high = (index // 2 + side) % 2
            mid = (z0 + z1) / 2
            low, top = (mid - 0.02, z1 + 0.035) if high else (z0 - 0.035, mid + 0.02)
            for a, b in ((-p.corner_protrusion, 0.24), (face[3] - 0.24, face[3] + p.corner_protrusion)):
                h.on_face(face, 'timber', a, b, low, top, -0.02, 0.085, skip=('back',))


def entrance(h, g):
    p = h.p
    front = h.faces(h.hw, h.hd)[0]
    u = p.width * p.door_position
    lintel = p.plinth + 0.15 + 1.55 + 0.21
    h.on_face(front, 'timber', u - 0.83, u + 0.83, lintel, lintel + 0.11, 0.0, 0.18, skip=('back',))
    points = [h.pt(front, u + du, lintel + 0.11 + dz, 0.09) for du, dz in ((-0.6, 0), (0.6, 0), (0.27, 0.09), (0, 0.2), (-0.27, 0.09))]
    g.poly('carved', points, [(0, 1, 2, 3, 4)])
    x = -h.hw + u
    for i in range(4):
        top = p.plinth * (4 - i) / 4
        y0 = -h.hd - p.plinth_projection - 0.3 * (i + 1)
        g.box('stone', x - 0.75, y0, -FOOTING, x + 0.75, y0 + 0.31, top, skip=('bottom',))


def window_lintels(h):
    p = h.p
    front, right, back, left = h.faces(h.hw - 0.04, h.hd - 0.04)
    openings = [(front, p.width * f, 0.72, 0.9, 1.05) for f in (0.17, 0.39, 0.83)]
    openings.append((front, p.width * 0.62, 0.14, 0.85, 1.75))
    openings += [(back, p.width * f, 0.78, 0.78, 0.95) for f in (0.28, 0.72)]
    openings += [(face, p.depth * 0.5, 0.72, 0.9, 1.05) for face in (left, right)]
    for face, u, z, width, height in openings:
        lintel = h.floor + z + height + 0.14
        h.on_face(face, 'timber', u - width / 2 - 0.26, u + width / 2 + 0.26, lintel, lintel + 0.11, 0.0, 0.18, skip=('back',))


INWARD = {(0, -1): 'back', (1, 0): 'left', (0, 1): 'front', (-1, 0): 'right'}
OUTWARD = {(0, -1): 'front', (1, 0): 'right', (0, 1): 'back', (-1, 0): 'left'}


def glow_windows(h):
    """The glowing upper windows of LOD0: (face, picture, u, bottom z, width, height)."""
    p = h.p
    faces = dict(zip(NAMES, h.faces(h.hw - 0.04, h.hd - 0.04)))
    spec = [('front', p.width * f, 0.72, 0.9, 1.05) for f in (0.17, 0.39, 0.83)]
    spec += [('back', p.width * f, 0.78, 0.78, 0.95) for f in (0.28, 0.72)]
    spec += [(n, p.depth * 0.5, 0.72, 0.9, 1.05) for n in ('left', 'right')]
    return [(faces[n], f'upper_{n}', u, h.floor + z, w, ht) for n, u, z, w, ht in spec]


def window_depth(h, g):
    """Real bars and a deep frame for each glowing window.

    As texture alone the bars were under two texels wide and blurred away, so the windows read as
    one big bright pane, unlike LOD0. Bars and frame sides are geometry again; the frame front keeps
    its baked carving.
    """
    def solid(face, material, u0, u1, z0, z1, d0, d1, front=True):
        (sx, sy), (ax, ay), (nx, ny), _ = face
        skip = (INWARD[(nx, ny)],) if front else (INWARD[(nx, ny)], OUTWARD[(nx, ny)])
        g.box(material, sx + ax * u0 + nx * d0, sy + ay * u0 + ny * d0, z0, sx + ax * u1 + nx * d1, sy + ay * u1 + ny * d1, z1, skip)

    for face, panel, u, z, width, height in glow_windows(h):
        half, t = width / 2, 0.14  # the two nested LOD0 frames together
        ring = [(u - half - t, u - half, z - t, z + height + t), (u + half, u + half + t, z - t, z + height + t),
                (u - half, u + half, z + height, z + height + t), (u - half, u + half, z - t, z)]
        for u0, u1, z0, z1 in ring:
            solid(face, 'timber', u0, u1, z0, z1, 0.015, 0.13, front=False)
            wall_quad(h, g, face, panel, u0, u1, z0, z1, 0.13)
        for off in (-width / 6, width / 6):  # the same bars as LOD0
            solid(face, 'timber', u + off - 0.018, u + off + 0.018, z, z + height, 0.015, 0.072)
        bar = z + height * 0.6
        solid(face, 'timber', u - half, u + half, bar, bar + 0.035, 0.015, 0.072)


def window_fronts(h, g):
    """Distant version: flat bars and a dark flat frame in front of each glowing window.

    Only front faces (sides are invisible beyond 55 m). The frame uses the plain timber colour,
    not the baked picture, so the texture's soft glow cannot bleed onto it.
    """
    def flat(face, u0, u1, z0, z1, d):
        g.poly('timber', [h.pt(face, u0, z0, d), h.pt(face, u1, z0, d), h.pt(face, u1, z1, d), h.pt(face, u0, z1, d)], [(0, 1, 2, 3)])

    for face, _, u, z, width, height in glow_windows(h):
        half, t = width / 2, 0.14
        flat(face, u - half - t, u - half, z - t, z + height + t, 0.03)
        flat(face, u + half, u + half + t, z - t, z + height + t, 0.03)
        flat(face, u - half, u + half, z + height, z + height + t, 0.03)
        flat(face, u - half, u + half, z - t, z, 0.03)
        for off in (-width / 6, width / 6):
            flat(face, u + off - 0.018, u + off + 0.018, z, z + height, 0.04)
        bar = z + height * 0.6
        flat(face, u - half, u + half, bar, bar + 0.035, 0.04)


def gallery_fronts(h, g):
    """Distant version: flat pillars and rails in front of the see-through gallery picture.

    Thin see-through parts of a texture fade out at a distance (smaller mip levels average the
    cut-out away), which left the windows behind them looking uncovered. Flat shapes keep them.
    """
    p, reach, z = h.p, h.p.gallery_reach, h.floor
    outer = dict(zip(NAMES, h.faces(h.hw + reach, h.hd + reach)))
    head, rail = h.eave - 0.12, z + 0.92

    def flat(face, material, u0, u1, z0, z1, d):
        g.poly(material, [h.pt(face, u0, z0, d), h.pt(face, u1, z0, d), h.pt(face, u1, z1, d), h.pt(face, u0, z1, d)], [(0, 1, 2, 3)])

    for name in p.gallery_sides:
        face = outer[name]
        u0, u1 = h.gallery_span(name)
        length = u1 - u0
        bays = max(2, round(length / p.bay_width))
        posts = [u0 + 0.07 + (length - 0.14) * k / bays for k in range(bays + 1)]
        for u in posts:
            flat(face, 'carved', u - 0.08, u + 0.08, z + 0.06, head, -0.04)
        flat(face, 'timber', u0, u1, head, head + 0.17, -0.03)
        open_bay = h.stair_bay()[1] if name == 'front' else None
        for k in range(bays):
            if k != open_bay:
                flat(face, 'timber', posts[k] + 0.06, posts[k + 1] - 0.06, rail, rail + 0.095, -0.03)
    for end, wall_first in h.gallery_ends():  # the closed ends against the back wall
        post = (0.0, 0.11) if wall_first else (reach - 0.11, reach)
        flat(end, 'carved', post[0], post[1], z + 0.06, head, -0.04)
        flat(end, 'timber', 0, reach, head, head + 0.17, -0.03)
        flat(end, 'carved', 0, reach, z + 0.26, rail, -0.06)
        flat(end, 'timber', 0, reach, rail, rail + 0.095, -0.03)


def pillar(h, g, face, u, z0, z1, d, capital=(0.2, 0.2)):
    """A four-sided version of the turned pillar with the same outline."""
    height = z1 - z0
    h.on_face(face, 'timber', u - 0.085, u + 0.085, z0, z0 + 0.2, d - 0.085, d + 0.085, skip=('bottom',))
    rings = [(0.2, 0.062), (1.2, 0.105), (1.31, 0.055), (height - 0.3, 0.108), (height - 0.2, 0.07)]
    (_, (ax, ay), (nx, ny), _) = face
    cx, cy, _ = h.pt(face, u, 0, d)
    points = []
    for level, radius in rings:
        for s in range(4):
            angle = math.tau * (s + 0.5) / 4
            c, sn = math.cos(angle) * radius, math.sin(angle) * radius
            points.append((cx + ax * c + nx * sn, cy + ay * c + ny * sn, z0 + level))
    faces = []
    for ring in range(len(rings) - 1):
        for s in range(4):
            a, b = ring * 4 + s, ring * 4 + (s + 1) % 4
            faces.append((a, b, b + 4, a + 4))
    g.poly('carved', points, faces)
    h.on_face(face, 'timber', u - 0.09, u + 0.09, z1 - 0.2, z1 - 0.11, d - 0.09, d + 0.09)
    h.on_face(face, 'carved', u - capital[0], u + capital[1], z1 - 0.11, z1, d - 0.075, d + 0.085, skip=('top',))


def lattice(h, g, face, a, b, z0, z1, pattern):
    """The LOD0 railing pattern as flat strips (two triangles each). As a texture it faded away."""
    def flat(start, end, width, d):
        du, dz = end[0] - start[0], end[1] - start[1]
        length = math.hypot(du, dz)
        ou, oz = -dz / length * width / 2, du / length * width / 2
        corners = [(start[0] - ou, start[1] - oz), (end[0] - ou, end[1] - oz), (end[0] + ou, end[1] + oz), (start[0] + ou, start[1] + oz)]
        g.poly('carved', [h.pt(face, u, z, d) for u, z in corners], [(0, 1, 2, 3)])

    d = -0.045
    mid_u, mid_z = (a + b) / 2, (z0 + z1) / 2
    for u in (a + 0.035, b - 0.035, mid_u):
        flat((u, z0), (u, z1), 0.045, d)
    for left, right in ((a + 0.055, mid_u - 0.02), (mid_u + 0.02, b - 0.055)):
        cu = (left + right) / 2
        if pattern == 0:
            flat((left, z0), (right, z1), 0.035, d)
            flat((left, z1), (right, z0), 0.035, d - 0.006)
            h.stud(face, cu, mid_z, d, 0.065, 0.03)
        else:
            corners = [(left, mid_z), (cu, z0), (right, mid_z), (cu, z1)]
            for i in range(4):
                flat(corners[i], corners[(i + 1) % 4], 0.035, d)
            h.stud(face, cu, mid_z, d - 0.02, 0.085, 0.045, 'timber')


def gallery_medium(h, g):
    p, reach, z = h.p, h.p.gallery_reach, h.floor
    outer = dict(zip(NAMES, h.faces(h.hw + reach, h.hd + reach)))
    walls = dict(zip(NAMES, h.faces(h.hw, h.hd)))
    head, rail = h.eave - 0.12, z + 0.92
    for number, name in enumerate(p.gallery_sides):
        face, wall, panel = outer[name], walls[name], f'gallery_{name}'
        u0, u1 = h.gallery_span(name)
        length = u1 - u0
        count = max(3, round(wall[3] / 1.15))
        for k in range(count + 1):  # joist ends and their brackets
            u = 0.08 + (wall[3] - 0.16) * k / count
            h.on_face(wall, 'timber', u - 0.08, u + 0.08, z - 0.17, z - 0.02, reach - 0.15, reach + 0.1, skip=('back',))
            points = [h.pt(wall, u + du, zz, dd) for du in (-0.065, 0.065) for zz, dd in ((z - 0.17, 0), (z - 0.43, 0), (z - 0.17, reach * 0.6))]
            g.poly('carved', points, [(0, 1, 2), (3, 5, 4), (1, 4, 5, 2)])
        h.on_face(face, 'carved', u0, u1, z - 0.02, z + 0.06, -reach - 0.02, 0, skip=('back',))
        h.on_face(face, 'timber', u0, u1, z - 0.11, z + 0.08, -0.11, 0.045, skip=('back',))
        h.on_face(face, 'timber', u0, u1, head, head + 0.17, -0.17, 0.045)
        bays = max(2, round(length / p.bay_width))
        posts = [u0 + 0.07 + (length - 0.14) * k / bays for k in range(bays + 1)]
        for u in posts:
            pillar(h, g, face, u, z + 0.06, head, -0.075, h.capital_reach(name, u))
        open_bay = h.stair_bay()[1] if name == 'front' else None
        for k in range(bays):
            a, b = posts[k] + 0.065, posts[k + 1] - 0.065
            wall_quad(h, g, face, panel, a, b, head - 0.52, head, -0.06)
            if k == open_bay:
                continue
            h.on_face(face, 'timber', a - 0.02, b + 0.02, rail, rail + 0.095, -0.13, 0.02, skip=('back',))
            h.on_face(face, 'timber', a - 0.02, b + 0.02, z + 0.19, z + 0.26, -0.1, -0.025, skip=('back',))
            lattice(h, g, face, a + 0.01, b - 0.01, z + 0.26, rail, (k + number) % 2)
        wall_quad(h, g, face, panel, u0, u1, z - 0.3, z - 0.095, 0.045)  # fringe
    for number, (end, wall_first) in enumerate(h.gallery_ends()):  # the closed ends against the back wall
        h.on_face(end, 'timber', 0, reach, z - 0.11, z + 0.08, -0.11, 0.045, skip=('back',))
        h.on_face(end, 'timber', 0, reach, head, head + 0.17, -0.17, 0.045)
        post = (0.0, 0.11) if wall_first else (reach - 0.11, reach)
        h.on_face(end, 'timber', post[0], post[1], z + 0.06, head, -0.14, 0.0)
        a, b = (post[1] + 0.01, reach - 0.14) if wall_first else (0.14, post[0] - 0.01)
        h.on_face(end, 'timber', a - 0.02, b + 0.02, rail, rail + 0.095, -0.13, 0.02, skip=('back',))
        h.on_face(end, 'timber', a - 0.02, b + 0.02, z + 0.19, z + 0.26, -0.1, -0.025, skip=('back',))
        lattice(h, g, end, a + 0.01, b - 0.01, z + 0.26, rail, number % 2)
    for sx, sy in h.gallery_corners():
        h.corner_joist(sx, sy)


def details_medium(h, g):
    p = h.p
    bx = -h.hw + p.width * p.door_position + 1.6
    by = -h.hd - p.plinth_projection - 0.28
    g.box('carved', bx - 0.65, by - 0.2, 0.4, bx + 0.65, by + 0.2, 0.47)
    for off in (-0.5, 0.5):
        g.box('stone', bx + off - 0.11, by - 0.17, -FOOTING, bx + off + 0.11, by + 0.17, 0.4, skip=('bottom', 'top'))
    lx, ly, lz = -h.hw + p.width * p.door_position - 0.98, -h.hd - 0.36, p.plinth + 1.72
    g.box('timber', lx - 0.025, ly, lz + 0.18, lx + 0.025, -h.hd, lz + 0.23)
    g.box('glow', lx - 0.08, ly - 0.08, lz - 0.14, lx + 0.08, ly + 0.08, lz + 0.08)
    g.box('timber', lx - 0.11, ly - 0.11, lz + 0.08, lx + 0.11, ly + 0.11, lz + 0.13)
    x0 = -h.hw - p.plinth_projection - 0.5
    for row in range(2):
        for col in range(3):
            y, z = -1.0 + 2.0 / 3 * (col + 0.5), 0.38 * (row + 0.5)
            g.box('carved', x0, y - 0.28, z - 0.17, x0 + 0.48, y + 0.28, z + 0.17, skip=('bottom',))
    g.box('stone', x0, -1.0, -FOOTING, x0 + 0.48, 1.0, 0.0, skip=('top', 'bottom'))  # the woodpile's footing


def build_medium(h, tagged, atlas):
    g = UvBuilder(atlas)
    h.g = g
    shell(h, g)
    corner_ends(h)
    entrance(h, g)
    window_lintels(h)
    window_depth(h, g)
    gallery_medium(h, g)
    roof(h, g, tagged, medium=True)
    copy_part(g, tagged, 'stair')  # the stair is part of the silhouette and already cheap
    details_medium(h, g)
    return g


def build_distant(h, tagged, atlas):
    g = UvBuilder(atlas)
    h.g = g
    p, reach, z = h.p, h.p.gallery_reach, h.floor
    shell(h, g)
    window_fronts(h, g)
    gallery_fronts(h, g)
    outer = dict(zip(NAMES, h.faces(h.hw + reach, h.hd + reach)))
    for name in p.gallery_sides:
        face = outer[name]
        u0, u1 = h.gallery_span(name)
        wall_quad(h, g, face, f'gallery_{name}', u0, u1, z - 0.45, h.eave + 0.08, -0.06)
        h.on_face(face, 'carved', u0, u1, z - 0.08, z + 0.06, -reach, -0.08, skip=('back',))
    roof(h, g, tagged, medium=False)
    _, _, x = h.stair_bay()
    edge_y = -h.hd - reach
    top_y = edge_y - p.landing_depth
    half, rise = p.stair_width / 2, z + 0.06
    bottom_y = top_y - rise / math.tan(math.radians(p.stair_angle))
    g.box('carved', x - half - 0.06, top_y - 0.05, z - 0.03, x + half + 0.06, edge_y + 0.06, z + 0.06)
    for i in range(1, 9):  # fewer, deeper treads keep the look of a stair
        t = i / 9
        y, level = bottom_y + (top_y - bottom_y) * t, rise * t
        g.box('carved', x - half, y - 0.19, level - 0.05, x + half, y + 0.19, level + 0.05, skip=('bottom', 'back'))
    for side in (-1, 1):
        px = x + side * (half + 0.02)
        g.beam('timber', (px, top_y + 0.04, -FOOTING), (px, top_y + 0.04, z), 0.13, 0.13)
        g.beam('timber', (px, bottom_y, 0.08), (px, top_y, z), 0.09, 0.2)  # side board
        g.beam('carved', (px, bottom_y, 0.95), (px, top_y, rise + 0.9), 0.09, 0.07)
    lx, ly, lz = -h.hw + p.width * p.door_position - 0.98, -h.hd - 0.36, p.plinth + 1.72
    g.box('glow', lx - 0.08, ly - 0.08, lz - 0.14, lx + 0.08, ly + 0.08, lz + 0.08)
    return g


def _atlas_material(colour_path, glow_path):
    material = bpy.data.materials.new('house_atlas')
    material.use_nodes = True
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    colour = tree.nodes.new('ShaderNodeTexImage')
    colour.image = bpy.data.images.load(colour_path)
    tree.links.new(colour.outputs['Color'], shader.inputs['Base Color'])
    clip = tree.nodes.new('ShaderNodeMath')  # rounding the alpha exports as a glTF cut-out (MASK)
    clip.operation = 'ROUND'
    tree.links.new(colour.outputs['Alpha'], clip.inputs[0])
    tree.links.new(clip.outputs[0], shader.inputs['Alpha'])
    glow = tree.nodes.new('ShaderNodeTexImage')
    glow.image = bpy.data.images.load(glow_path)
    tree.links.new(glow.outputs['Color'], shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value = 2.2
    shader.inputs['Roughness'].default_value = 0.85
    return material


def export_far(meshes, colour_path, glow_path, path, **options):
    """One GLB holding both distant versions, so their texture is downloaded and stored once."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    material = _atlas_material(colour_path, glow_path)
    for name, g in meshes.items():
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(g.verts, [], g.faces)
        if len(mesh.polygons) != len(g.faces):
            raise RuntimeError(f'{name}: polygon count changed, texture coordinates would not line up')
        mesh.materials.append(material)
        layer = mesh.uv_layers.new(name='UVMap')
        for polygon, uvs in zip(mesh.polygons, g.uvs):
            for loop, uv in zip(polygon.loop_indices, uvs):
                layer.uv[loop].vector = uv
        # V03: world-scale UVs in metres (TEXCOORD_1) and a grain flag (TEXCOORD_2, u = 1 where the
        # detailed house turns timber grain to run along the face), so the app can repaint the distant
        # house with the same shared textures as the detailed one
        world = mesh.uv_layers.new(name='WorldUV')
        grain = mesh.uv_layers.new(name='Grain')
        for polygon, face, key in zip(mesh.polygons, g.faces, g.materials):
            points = [g.verts[i] for i in face]
            plain = face_uvs(points)
            turned = face_uvs(points, 'timber')
            flag = 1.0 if turned != plain else 0.0
            for loop, uv in zip(polygon.loop_indices, plain):
                world.uv[loop].vector = uv
                grain.uv[loop].vector = (flag, 0.0)
        mesh.update()
        scene.collection.objects.link(bpy.data.objects.new(name, mesh))
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_texcoords=True, **options)
