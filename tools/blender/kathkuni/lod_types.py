"""Medium (LOD1) and distant (LOD2) versions for the V03b house types, built the same way as the gallery house's
(lod.py, left unchanged so that house stays byte-identical):

- flat walls, gables and roof slopes wear pictures baked from LOD0 (bake.py), so stones, slates and carving match;
- medium adds the shapes that make the outline (corner beam ends, window frames and bars, gallery, roof supports,
  stair, firewood and other details) rebuilt at lod 1 in plain material colours, repainted by the app's weights atlas;
- distant keeps the main masses, flat window bars, see-through gallery pictures and a stepped stair.

A type says which of its sections hold the Kath-Kuni walls (WALL_SECTIONS) and which are rebuilt for the medium
version (MEDIUM_SECTIONS). Everything else is read from what LOD0 recorded while it was built.
"""
import math

from .bake import Panel
from .lod import NAMES, UvBuilder, copy_part, wall_quad
from .parts import FOOTING


def wall_specs(b):
    """(prefix, hw, hd, z0, z1, offset, sections, front, behind) of each textured wall shell."""
    p = b.p
    out = p.plinth_projection
    specs = [('plinth', b.hw + out, b.hd + out, 0, p.plinth, 0.012, ('plinth',), 0.1, 0.3)]
    for hw, hd, courses in b.lod0_walls:
        specs.append(('lower', hw, hd, courses[0][1], courses[-1][2], 0.02, b.WALL_SECTIONS, 0.3, 0.25))
    if 'upper_storey' in b.SECTIONS:
        specs.append(('upper', b.hw - 0.04, b.hd - 0.04, b.floor, b.eave, 0.015, ('upper_storey',), 0.3, 0.12))
    return specs


def panels(b):
    """The pictures baked from LOD0 for this building (see bake.house_panels for the gallery house)."""
    p = b.p
    b.lod0_walls = list(b.wall_sets)
    result = []
    for prefix, hw, hd, z0, z1, _, sections, front, behind in wall_specs(b):
        for name, ((sx, sy), (ax, ay), (nx, ny), length) in zip(NAMES, b.faces(hw, hd)):
            result.append(Panel(f'{prefix}_{name}', sections, (sx, sy, 0), (ax, ay, 0), (0, 0, 1), (nx, ny, 0), 0, length, z0, z1, front, behind))
    reach = p.gallery_reach
    for name, ((sx, sy), (ax, ay), (nx, ny), length) in zip(NAMES, b.faces(b.hw + reach, b.hd + reach)):
        if name in p.gallery_sides:
            result.append(Panel(f'gallery_{name}', ('gallery',), (sx, sy, 0), (ax, ay, 0), (0, 0, 1), (nx, ny, 0), 0, length,
                                b.floor - 0.45, b.eave + 0.08, 0.3, 0.3, True))
    wall_x, wall_hd, wall_z = b.gable_wall
    result.append(Panel('gable', ('roof',), (-wall_x, 0, 0), (0, -1, 0), (0, 0, 1), (-1, 0, 0), -wall_hd, wall_hd,
                        wall_z - 0.02, b.z_ridge - 0.1, 0.05, 0.1))
    half_x, eave_y, break_y, z_eave = b.roof_shape
    c, s = math.cos(math.radians(p.pitch)), math.sin(math.radians(p.pitch))
    roof = Panel('roof', ('roof',), (0, -break_y, b.z_break), (1, 0, 0), (0, c, s), (0, -s, c), -half_x - 0.02, half_x + 0.02,
                 0, 0, 1.2, 0.25, skip=('snow',))
    roof.v0 = roof.project((0, -(eave_y + 0.3), z_eave + 0.045))[1]
    roof.v1 = roof.project((0, 0, b.z_ridge))[1] + 0.02
    result.append(roof)
    return result


def shell(b, g):
    for prefix, hw, hd, z0, z1, d, _, _, _ in wall_specs(b):
        for name, face in zip(NAMES, b.faces(hw, hd)):
            wall_quad(b, g, face, f'{prefix}_{name}', -d, face[3] + d, z0, z1, d)
    a, c = b.hw + b.p.plinth_projection, b.hd + b.p.plinth_projection
    g.poly('stone', [(-a, -c, b.p.plinth), (a, -c, b.p.plinth), (a, c, b.p.plinth), (-a, c, b.p.plinth)], [(0, 1, 2, 3)])
    g.box('stone', -a, -c, -FOOTING, a, c, 0.0, skip=('top', 'bottom'))  # foundation skirt below the ground line
    wall_x, wall_hd, wall_z = b.gable_wall
    by, zb, zr = b.break_y, b.z_break, b.z_ridge
    for sign in (-1, 1):
        x = sign * wall_x
        points = [(x, -wall_hd, wall_z - 0.02), (x, wall_hd, wall_z - 0.02), (x, by * 0.82, zb - 0.02), (x, 0, zr - 0.12), (x, -by * 0.82, zb - 0.02)]
        if sign < 0:
            points.reverse()
        g.textured('gable', points, mirror=0 if sign > 0 else None)


def roof(b, g, tagged, medium):
    half_x, eave_y, by, z_eave = b.roof_shape
    zb, zr = b.z_break, b.z_ridge
    profile = [(eave_y + 0.3, z_eave + 0.045), (eave_y, z_eave), (by, zb), (0.0, zr)]
    lift = 0.095
    for side in (-1, 1):
        for (y0, z0), (y1, z1) in zip(profile, profile[1:]):
            quad = [(-half_x - 0.02, side * y0, z0 + lift), (half_x + 0.02, side * y0, z0 + lift),
                    (half_x + 0.02, side * y1, z1 + lift), (-half_x - 0.02, side * y1, z1 + lift)]
            if side > 0:
                quad.reverse()
            g.textured('roof', quad, mirror=1 if side > 0 else None)
            g.poly('timber', [(x, y, z - lift - 0.07) for x, y, z in reversed(quad)], [(0, 1, 2, 3)])
        tip_y, tip_z = profile[0]
        g.poly('timber', [(-half_x, side * tip_y, tip_z - 0.07), (half_x, side * tip_y, tip_z - 0.07),
                          (half_x, side * tip_y, tip_z + lift), (-half_x, side * tip_y, tip_z + lift)], [(0, 1, 2, 3)])
    for sx in (-1, 1):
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
    if b.chimney_at is not None:
        cx, cy = b.chimney_at
        base = zr - cy * math.tan(math.radians(b.p.pitch)) - 0.1
        g.box('stone', cx - 0.24, cy - 0.22, base, cx + 0.24, cy + 0.22, zr + 0.45, skip=('bottom',))
        g.box('stone', cx - 0.31, cy - 0.29, zr + 0.45, cx + 0.31, cy + 0.29, zr + 0.55)


def corner_ends(b):
    p = b.p
    for hw, hd, courses in b.lod0_walls:
        for index, (kind, z0, z1) in enumerate(courses):
            if kind != 'timber':
                continue
            for side, face in enumerate(b.faces(hw, hd)):
                high = (index // 2 + side) % 2
                mid = (z0 + z1) / 2
                low, top = (mid - 0.02, z1 + 0.035) if high else (z0 - 0.035, mid + 0.02)
                for a, c in ((-p.corner_protrusion, 0.24), (face[3] - 0.24, face[3] + p.corner_protrusion)):
                    b.on_face(face, 'timber', a, c, low, top, -0.02, 0.085, skip=('back',))


def window_frames(b, g, flat):
    """Real frames and bars for each glowing window (as texture alone the bars blur away)."""
    for face, u, z, width, height in b.lod0_glows:
        half, t = width / 2, 0.14
        ring = [(u - half - t, u - half, z - t, z + height + t), (u + half, u + half + t, z - t, z + height + t),
                (u - half, u + half, z + height, z + height + t), (u - half, u + half, z - t, z)]
        bars = [(u + off - 0.018, u + off + 0.018, z, z + height) for off in (-width / 6, width / 6)]
        bars.append((u - half, u + half, z + height * 0.6, z + height * 0.6 + 0.035))
        for u0, u1, z0, z1 in ring:
            if flat:
                g.poly('timber', [b.pt(face, u0, z0, 0.03), b.pt(face, u1, z0, 0.03), b.pt(face, u1, z1, 0.03), b.pt(face, u0, z1, 0.03)], [(0, 1, 2, 3)])
            else:
                b.on_face(face, 'timber', u0, u1, z0, z1, 0.015, 0.13, skip=('back',))
        for u0, u1, z0, z1 in bars:
            if flat:
                g.poly('timber', [b.pt(face, u0, z0, 0.04), b.pt(face, u1, z0, 0.04), b.pt(face, u1, z1, 0.04), b.pt(face, u0, z1, 0.04)], [(0, 1, 2, 3)])
            else:
                b.on_face(face, 'timber', u0, u1, z0, z1, 0.015, 0.072, skip=('back',))


def remember(b):
    """Keep LOD0's records: rebuilding parts at lod 1 appends to the same lists."""
    if not hasattr(b, 'lod0_walls'):
        b.lod0_walls = list(b.wall_sets)
    if not hasattr(b, 'lod0_glows'):
        b.lod0_glows = list(b.glows)
    b.support_lod0 = getattr(b, 'support_lod0', b.support_args)


def build_medium(b, tagged, atlas):
    remember(b)
    g = UvBuilder(atlas)
    b.g, b.lod = g, 1
    shell(b, g)
    corner_ends(b)
    window_frames(b, g, flat=False)
    if b.p.gallery_sides and 'gallery' in b.SECTIONS:
        b.gallery_parts()
    roof(b, g, tagged, medium=True)
    b.roof_supports(*b.support_lod0)
    if 'stair' in tagged.sections:
        copy_part(g, tagged, 'stair')  # already cheap, and part of the outline
    for section in b.MEDIUM_SECTIONS:
        getattr(b, section)()
    b.lod = 0
    return g


def gallery_fronts(b, g):
    """Flat pillars and rails in front of the see-through gallery pictures (they fade out at a distance otherwise)."""
    p, reach, z = b.p, b.p.gallery_reach, b.floor
    outer = dict(zip(NAMES, b.faces(b.hw + reach, b.hd + reach)))
    head, rail = b.eave - 0.12, z + 0.92

    def flat(face, material, u0, u1, z0, z1, d):
        g.poly(material, [b.pt(face, u0, z0, d), b.pt(face, u1, z0, d), b.pt(face, u1, z1, d), b.pt(face, u0, z1, d)], [(0, 1, 2, 3)])

    for name in p.gallery_sides:
        face = outer[name]
        u0, u1 = b.gallery_span(name)
        length = u1 - u0
        bays = max(2, round(length / p.bay_width))
        posts = [u0 + 0.07 + (length - 0.14) * k / bays for k in range(bays + 1)]
        for u in posts:
            flat(face, 'carved', u - 0.08, u + 0.08, z + 0.06, head, -0.04)
        flat(face, 'timber', u0, u1, head, head + 0.17, -0.03)
        open_bay = b.gallery_open_bay(name)
        for k in range(bays):
            if k != open_bay:
                flat(face, 'timber', posts[k] + 0.06, posts[k + 1] - 0.06, rail, rail + 0.095, -0.03)
        wall_quad(b, g, face, f'gallery_{name}', u0, u1, z - 0.45, b.eave + 0.08, -0.06)
        b.on_face(face, 'carved', u0, u1, z - 0.08, z + 0.06, -reach, -0.08, skip=('back',))
    for end, wall_first in b.gallery_ends():
        post = (0.0, 0.11) if wall_first else (reach - 0.11, reach)
        flat(end, 'carved', post[0], post[1], z + 0.06, head, -0.04)
        flat(end, 'timber', 0, reach, head, head + 0.17, -0.03)
        flat(end, 'carved', 0, reach, z + 0.26, rail, -0.06)
        flat(end, 'timber', 0, reach, rail, rail + 0.095, -0.03)


def stair_distant(b, g):
    """Four stepped stone blocks in place of the stair (each stands on the ground)."""
    spec = getattr(b, 'stair_spec', None)
    for i in range(4 if spec else 0):
        axis, a0, a1, c0, c1, top = spec
        s0, s1 = sorted((a0 + (a1 - a0) * i / 4, a0 + (a1 - a0) * (i + 1) / 4))
        h = top * (i + 1) / 4
        box = (s0, c0, s1, c1) if axis == 'x' else (c0, s0, c1, s1)
        g.box('stone', box[0], box[1], -FOOTING, box[2], box[3], h, skip=('bottom',))
    for x0, y0, x1, y1, h in getattr(b, 'landings', ()):
        g.box('stone', x0, y0, -FOOTING, x1, y1, h, skip=('bottom',))


def build_distant(b, tagged, atlas):
    remember(b)
    g = UvBuilder(atlas)
    b.g, b.lod = g, 1
    shell(b, g)
    window_frames(b, g, flat=True)
    if b.p.gallery_sides and 'gallery' in b.SECTIONS:
        gallery_fronts(b, g)
    roof(b, g, tagged, medium=False)
    stair_distant(b, g)
    if hasattr(b, 'distant_parts'):  # big type-specific masses (farmhouse terraces)
        b.distant_parts(g)
    b.lod = 0
    return g
