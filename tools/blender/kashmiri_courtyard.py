"""Kashmiri mehfil hall and kahwa forecourt as one connected venue (concept stage, not used by the app).

    python tools/blender/run.py tools/blender/kashmiri_courtyard.py -- --web assets-src/venues/kashmiri

Layout follows the user's floor plan (1 Dec 2026). +Y runs from the entrance arch, through the forecourt
and the doorway, to the performer's takht. Everything is procedural (shared props from tools/blender/props), so there are no third-party assets.
"""
import argparse
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument('--web', default=None, help='folder for the browser export (venue.glb + venue.json)')
ap.add_argument('--out', default='docs/renders/venue')
ap.add_argument('--blend', default=None)
ap.add_argument('--views', default='', help='optional Blender stills, e.g. doorway,plan')
ap.add_argument('--scale', type=int, default=100)
ap.add_argument('--samples', type=int, default=96)
ap.add_argument('--threads', type=int, default=4)
ap.add_argument('--bake-size', type=int, default=2048, help='lightmap size in pixels; 0 skips the bake')
ap.add_argument('--bake-samples', type=int, default=64)
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

args.blend = args.blend or 'assets-src/models/kashmiri_venue.blend'
sys.path.insert(0, str(Path(__file__).resolve().parent))  # shared props (props/), web_export, kashmiri_nav
import props.textiles as textiles  # noqa: E402  (needs the path above)
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- materials
def lin(hexcode):
    c = [int(hexcode[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1,)


def mat(name, color, rough=0.7, metal=0.0, emit=None, strength=0.0, noise=0.0, noise_scale=8.0, stretch=(1, 1, 1), bump=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = lin(emit)
        b.inputs['Emission Strength'].default_value = strength
    if noise or bump:
        tc = nt.nodes.new('ShaderNodeNewGeometry')
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = stretch
        nz = nt.nodes.new('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = noise_scale
        nz.inputs['Detail'].default_value = 6
        nt.links.new(tc.outputs['Position'], mp.inputs['Vector'])
        nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
        if noise:
            ramp = nt.nodes.new('ShaderNodeValToRGB')
            base = lin(color)
            ramp.color_ramp.elements[0].position = 0.35
            ramp.color_ramp.elements[1].position = 0.68
            ramp.color_ramp.elements[0].color = tuple(v * (1 - noise) for v in base[:3]) + (1,)
            ramp.color_ramp.elements[1].color = tuple(min(1, v * (1 + noise)) for v in base[:3]) + (1,)
            nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
            nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
        if bump:
            bp = nt.nodes.new('ShaderNodeBump')
            bp.inputs['Strength'].default_value = bump
            bp.inputs['Distance'].default_value = 0.03
            nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
            nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


def image_mat(name, rgba, rough=0.7, alpha=False, metal=0.0):
    """Material from a numpy RGBA array (rows bottom-up, values 0..1). Alpha is a hard cut-out, like a fretwork screen."""
    h, w = rgba.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=True)
    im.pixels = np.ascontiguousarray(rgba, np.float32).ravel()
    im.pack()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    tx = nt.nodes.new('ShaderNodeTexImage')
    tx.image = im
    nt.links.new(tx.outputs['Color'], b.inputs['Base Color'])
    if alpha:
        rnd = nt.nodes.new('ShaderNodeMath')
        rnd.operation = 'ROUND'  # the glTF exporter writes this as alphaMode MASK
        nt.links.new(tx.outputs['Alpha'], rnd.inputs[0])
        nt.links.new(rnd.outputs[0], b.inputs['Alpha'])
    return m


def srgb_to_lin(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def hexrgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


# pinjrakari: three families of bars at 0, 60 and 120 degrees, 0.19 m apart, all through the tile origin
LAT_STEP = 0.19
LAT_TW, LAT_TH = LAT_STEP / (math.sqrt(3) / 2), 2 * LAT_STEP


def lattice_image(px=128):
    W, H = px, int(round(px * LAT_TH / LAT_TW))
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    x, z = (xx + 0.5) / W * LAT_TW, (yy + 0.5) / H * LAT_TH
    d = np.full(x.shape, 9.0)
    for ang in (0.0, math.pi / 3, 2 * math.pi / 3):
        s = (-math.sin(ang) * x + math.cos(ang) * z) / LAT_STEP
        d = np.minimum(d, np.abs(s - np.round(s)) * LAT_STEP)
    # 4 Dec 2026 correction: bars were near-black (3b1f10) and hard-edged, harsh against the night sky. Now walnut
    # brown (backlit, so a lighter wood than the frames), a little slimmer, with a softer edge ramp and a gentler highlight along each bar.
    half, pxsize = 0.009, LAT_TW / W
    a = np.clip((half - d) / (1.6 * pxsize) + 0.5, 0, 1)
    shade = 0.88 + 0.27 * np.clip(1 - d / half, 0, 1)
    rgb = srgb_to_lin(hexrgb('734929'))[None, None, :] * shade[..., None]
    return np.dstack([rgb, a])


def ceiling_image(px=256):
    """One 0.8 m panel inspired by khatamband: dark frame, eight-point star, a ring of links and a gold boss."""
    yy, xx = np.mgrid[0:px, 0:px].astype(float)
    u, v = (xx + 0.5) / px * 0.8 - 0.4, (yy + 0.5) / px * 0.8 - 0.4
    rng = np.random.default_rng(5)
    base = srgb_to_lin(hexrgb('5a3620'))[None, None, :] * (0.88 + 0.12 * rng.random((px, px)))[..., None]
    out = base.copy()
    r, th = np.hypot(u, v), np.arctan2(v, u)
    ray = np.abs(((th + math.pi / 8) % (math.pi / 4)) - math.pi / 8) * r  # distance to the nearest of 8 rays
    star = (r < 0.27) & (ray < 0.026 * (1 - r / 0.29) + 0.004)
    out[star] = srgb_to_lin(hexrgb('8a5a33'))
    ring = np.abs(r - 0.19) < 0.007
    out[ring] = srgb_to_lin(hexrgb('33190d'))
    out[r < 0.05] = srgb_to_lin(hexrgb('b08a3e'))
    frame = np.maximum(np.abs(u), np.abs(v)) > 0.4 - 0.024
    out[frame] = srgb_to_lin(hexrgb('2a150a'))
    return np.dstack([out, np.ones((px, px))])


def fringe_image():
    """Carpet fringe: 16 px per thread across, 32 px outwards; ragged ends."""
    W, H = 32, 16
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    thread = np.abs((yy + 0.5) / H - 0.5) < 0.22
    a = (thread & ((xx + 0.5) / W < 0.86)).astype(float)
    rgb = srgb_to_lin(hexrgb('e9ddc3'))[None, None, :] * (0.85 + 0.15 * np.cos((yy + 0.5) / H * math.pi * 2))[..., None]
    return np.dstack([rgb, a])


WALNUT = mat('walnut', '5a3620', 0.5, noise=0.45, noise_scale=5, stretch=(4, 4, 0.7), bump=0.25)
WALNUT_D = mat('walnut_dark', '33190d', 0.55, noise=0.35, noise_scale=6, stretch=(4, 4, 0.8), bump=0.2)
WALNUT_L = mat('walnut_light', '8a5a33', 0.45, noise=0.35, noise_scale=7, stretch=(4, 4, 0.8), bump=0.2)
CRIMSON = mat('crimson', '8f1425', 0.95, noise=0.18, noise_scale=60, bump=0.3)
CRIMSON_D = mat('crimson_dark', '5a0d1b', 0.95, noise=0.2, noise_scale=60, bump=0.3)
GOLD = mat('antique_gold', 'b08a3e', 0.35, metal=0.9, noise=0.2, noise_scale=25)
BRASS = mat('brass', 'c0914a', 0.28, metal=1.0, noise=0.15, noise_scale=18)
COPPER = mat('copper', 'a8603a', 0.32, metal=1.0, noise=0.2, noise_scale=14)
IVORY = mat('ivory', 'e9ddc3', 0.8, noise=0.06, noise_scale=40)
BLUE = mat('winter_blue', '3d5a80', 0.9, noise=0.2, noise_scale=50, bump=0.25)
PLASTER = mat('plaster', '8b7a66', 0.95, noise=0.15, noise_scale=3, bump=0.3)
SNOW = mat('snow', 'dfe8f5', 0.6, noise=0.04, noise_scale=4, bump=0.35)
# drifts and caps: same snow, own material, so they keep normal lightmap detail (the big snow field gets little)
SNOW_DRIFT = mat('snow_drift', 'dfe8f5', 0.6, noise=0.04, noise_scale=4, bump=0.35)
STONES = [mat(f'stone{i}', c, 0.8, noise=0.25, noise_scale=7, bump=0.5) for i, c in enumerate(['6c665f', '777069', '5d5a57', '807567'])]
MORTAR = mat('mortar', '5b554e', 0.95)  # warm grey lime mortar: joints read soft, not as black cracks
BARK = mat('chinar_bark', '8d8374', 0.95, noise=0.45, noise_scale=9, stretch=(2, 2, 0.8), bump=0.7)
LEAVES = [mat(f'leaf{i}', c, 0.7, emit=c, strength=0.03) for i, c in enumerate(['a82618', 'c4521a', '8a1a14', 'd08a22', 'b23a16'])]
PINE = mat('deodar', '10281f', 0.95, noise=0.3, noise_scale=5)
PEAK = mat('peak', '3a4d70', 1.0, emit='2b3c5c', strength=0.25, noise=0.25, noise_scale=0.15)
GLOW_WIN = mat('window_glow', 'ffb45e', 0.9, emit='ff9d3c', strength=2.6, noise=0.35, noise_scale=1.6)
GLOW_LAMP = mat('lamp_glow', 'ffc477', 0.6, emit='ffad4d', strength=7)
GLOW_BULB = mat('bulb', 'ffd9a0', 0.5, emit='ffc069', strength=18)
GLOW_FLAKE = mat('snowflake', 'ffffff', 0.5, emit='cfe0ff', strength=0.8)
LATTICE = image_mat('pinjrakari', lattice_image(), 0.55, alpha=True)
CEILING = image_mat('khatamband_panel', ceiling_image(), 0.6)
FRINGE = image_mat('carpet_fringe', fringe_image(), 0.95, alpha=True)
KAHWA = mat('kahwa', 'b4741f', 0.15)
INK = mat('ink', '24160e', 0.9)
BLACK = mat('black_metal', '15110f', 0.4, metal=0.8)


# ---------------------------------------------------------------- geometry helpers
def link(o):
    scene.collection.objects.link(o)
    return o


def mesh_obj(name, verts, faces, m, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.materials.append(m)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return link(bpy.data.objects.new(name, me))


def box(x, y, z, sx, sy, sz, m, rz=0.0, bevel=0.012, rx=0.0, ry=0.0):
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    v = [(i * hx, j * hy, k * hz) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mesh_obj('box', v, f, m)
    o.location = (x, y, z)
    o.rotation_euler = (rx, ry, rz)
    if bevel and min(sx, sy, sz) > bevel * 2.5:
        md = o.modifiers.new('bevel', 'BEVEL')
        md.width = bevel
        md.segments = 2
    return o


def lathe(profile, m, loc=(0, 0, 0), seg=32, smooth=True, scale=(1, 1, 1), rz=0.0):
    """Revolve a list of (radius, height) points around the Z axis."""
    rmax = max(r for r, _ in profile) * max(scale[0], scale[1])
    if seg > 6:
        seg = min(seg, max(6, math.ceil(2 * math.pi * rmax / 0.11)))
    v, f = [], []
    for r, z in profile:
        for i in range(seg):
            a = 2 * math.pi * i / seg
            v.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(profile) - 1):
        for i in range(seg):
            k = (i + 1) % seg
            f.append((j * seg + i, j * seg + k, (j + 1) * seg + k, (j + 1) * seg + i))
    o = mesh_obj('lathe', v, f, m, smooth)
    o.location, o.scale, o.rotation_euler = loc, scale, (0, 0, rz)
    return o


def tube(points, radius, m, radii=None, res=3):
    cu = bpy.data.curves.new('tube', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = res
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for i, p in enumerate(points):
        sp.points[i].co = (*p, 1)
        sp.points[i].radius = radii[i] if radii else 1
    cu.materials.append(m)
    return link(bpy.data.objects.new('tube', cu))


def light(x, y, z, energy, color=(1.0, 0.55, 0.22), radius=0.08):
    li = bpy.data.lights.new('lamp', 'POINT')
    li.energy, li.color, li.shadow_soft_size = energy, color, radius
    o = link(bpy.data.objects.new('lamp', li))
    o.location = (x, y, z)
    return o


def text(body, loc, size, m, rx=math.pi / 2, rz=0.0, weight=0.0):
    """weight thickens every stroke by that many metres (a bolder letter from the same font)."""
    cu = bpy.data.curves.new('text', 'FONT')
    cu.body, cu.size, cu.align_x, cu.align_y, cu.extrude = body, size, 'CENTER', 'CENTER', 0.004
    cu.offset = weight
    cu.materials.append(m)
    o = link(bpy.data.objects.new('text', cu))
    o.location, o.rotation_euler = loc, (rx, 0, rz)
    return o


def merge_parts(name, objs):
    """Join freshly built parts (at the origin) into one mesh with several materials; the parts are removed."""
    import bmesh
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    bm, mats = bmesh.new(), []
    for o in objs:
        ev = o.evaluated_get(deps)
        me = ev.to_mesh()
        me.transform(o.matrix_world)
        m = o.material_slots[0].material  # the original: the evaluated copy's materials are freed later
        if m not in mats:
            mats.append(m)
        n0 = len(bm.faces)
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        for f in bm.faces[n0:]:
            f.material_index = mats.index(m)
        ev.to_mesh_clear()
    for o in objs:  # unlink rather than delete: deleting here crashes Blender's scene update
        scene.collection.objects.unlink(o)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    return me


SHARED = {}


def shared(key, build):
    """Mesh built once by build() at the origin, then reused."""
    if key not in SHARED:
        before = set(scene.collection.objects)
        build()
        SHARED[key] = merge_parts(key, [o for o in scene.collection.objects if o not in before])
    return SHARED[key]


def place(key, me, loc, s=1.0, rz=0.0):
    o = link(bpy.data.objects.new(key, me))
    o.location, o.scale, o.rotation_euler = loc, (s, s, s), (0, 0, rz)
    o['inst'] = key
    return o


def lantern(x, y, z, s=1.0, energy=22, hang=0.0):
    """Hexagonal brass lantern with its base at z (one shared mesh, scaled)."""
    place('lantern', shared('lantern', lambda: lantern_parts(0, 0, 0, 1.0)), (x, y, z), s)
    if hang:
        tube([(x, y, z + 0.5 * s), (x, y, z + 0.5 * s + hang)], 0.006, BLACK, res=1)
    if energy:
        light(x, y - 0.19 * s, z + 0.17 * s, energy, radius=0.07)


def lantern_parts(x, y, z, s=1.0, energy=0, hang=0.0):
    """Hexagonal brass lantern with its base at z."""
    lathe([(0.0, 0), (0.13 * s, 0), (0.15 * s, 0.04 * s), (0.10 * s, 0.06 * s)], BRASS, (x, y, z), 6, False)
    lathe([(0.09 * s, 0.06 * s), (0.13 * s, 0.30 * s)], GLOW_LAMP, (x, y, z), 6, False)
    lathe([(0.17 * s, 0.30 * s), (0.15 * s, 0.33 * s), (0.07 * s, 0.42 * s), (0.02 * s, 0.50 * s), (0.0, 0.51 * s)], BRASS, (x, y, z), 6, False)
    for i in range(6):
        a = math.pi / 3 * i
        c, d = math.cos(a), math.sin(a)
        tube([(x + 0.097 * s * c, y + 0.097 * s * d, z + 0.055 * s), (x + 0.137 * s * c, y + 0.137 * s * d, z + 0.305 * s)], 0.007 * s, BRASS, res=1)
    if hang:
        tube([(x, y, z + 0.5 * s), (x, y, z + 0.5 * s + hang)], 0.006, BLACK, res=1)
    if energy:
        light(x, y - 0.19 * s, z + 0.17 * s, energy, radius=0.07)


# ---------------------------------------------------------------- carved arches and lattice
GLOW_DIM = [mat(f'window_dim{i}', c, 0.9, emit=e, strength=s, noise=0.45, noise_scale=1.4)
            for i, (c, e, s) in enumerate((('e89a4e', 'e8822c', 1.25), ('b56f38', 'b8601f', 0.6), ('f6b266', 'ff9a38', 1.7)))]


DOORGLOW = mat('hall_doorway', 'f2a552', 0.9, emit='ff9a36', strength=1.5, noise=0.5, noise_scale=1.1)


def arch_points(w, spring, rise, cusps=9, depth=0.075, n=54):
    """Outline of a pointed, cusped arch from left springing to right springing."""
    pts = []
    for i in range(n + 1):
        t = i / n
        u = -1 + 2 * t
        x = u * w / 2
        z = spring + rise * (1 - abs(u) ** 1.7) ** 0.62
        scallop = abs(math.sin(math.pi * cusps * t)) * depth
        pts.append((x * (1 - scallop * 0.45), z - (depth * 0.9 - scallop) * min(1, 6 * min(t, 1 - t))))
    return pts


def arch_bay(cx, y, w, spring, rise, top, glow=True, lattice=True, axis='x', face=-1, pane=None, zb=0.35):
    """One bay: glowing window, lattice, cusped arch, carved spandrel. axis='y' builds it on a side wall."""
    def P(u, off, z):  # off > 0 means out from the wall towards the courtyard
        if axis == 'x':
            return (cx + u, y + face * off, z)
        return (y + face * off, cx + u, z)

    pts = arch_points(w, spring, rise, cusps=9 if w > 1.5 else 5, n=int(min(54, max(20, 22 * w))))
    flip = (axis == 'x' and face > 0) or (axis == 'y' and face < 0)  # make flat faces point at the viewer's side

    def F(face_):
        return tuple(reversed(face_)) if flip else tuple(face_)
    if glow:
        v = [P(-w / 2, 0.0, zb)] + [P(u, 0.0, z) for u, z in pts] + [P(w / 2, 0.0, zb)]
        mesh_obj('pane', v, [F(range(len(v)))], pane or random.choice(GLOW_DIM))
    v, f = [], []
    for u, z in pts:
        v += [P(u, 0.09, z), P(u, 0.09, top)]
    for i in range(len(pts) - 1):
        f.append(F((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1)))
    mesh_obj('spandrel', v, f, WALNUT)
    def band(off, d0, d1, m):  # flat carved band following the arch, from d0 to d1 outside the arch line
        v, f = [], []
        for i, (u, z) in enumerate(pts):
            a, b = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
            du, dz = b[0] - a[0], b[1] - a[1]
            k = math.hypot(du, dz) or 1
            nu, nz = -dz / k, du / k
            v += [P(u + nu * d0, off, z + nz * d0), P(u + nu * d1, off, z + nz * d1)]
        for i in range(len(pts) - 1):
            f.append(F((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1)))
        mesh_obj('band', v, f, m)

    band(0.13, -0.025, 0.065, WALNUT_L)
    band(0.135, 0.075, 0.1, GOLD)
    for side in (-1, 1):  # rosettes in the spandrels
        ru, rz = side * w * 0.37, spring + rise * 0.86
        if rz < top - 0.1:
            for k in range(8):
                a = math.pi / 4 * k
                tube([P(ru, 0.12, rz), P(ru + 0.09 * math.cos(a), 0.12, rz + 0.09 * math.sin(a))], 0.018, GOLD, [1, 0.3], res=1)
    if lattice:
        def inside(u, z):
            if abs(u) > w / 2 - 0.02 or z < zb + 0.03:
                return False
            if z <= spring - 0.06:
                return True
            q = 1 - abs(2 * u / w) ** 1.7
            return z < spring + rise * max(q, 0) ** 0.62 - 0.04

        mid = (zb + spring + rise) / 2
        outline = [(-w / 2 + 0.02, zb + 0.03), (w / 2 - 0.02, zb + 0.03)]
        for i in range(25):
            u = (w / 2 - 0.02) * (1 - 2 * i / 24)
            q = max(1 - abs(2 * u / w) ** 1.7, 0)
            outline.append((u, max(zb + 0.03, spring + rise * q ** 0.62 - 0.04 if abs(u) < w / 2 - 0.021 else spring - 0.06)))
        lat = mesh_obj('lattice', [P(u, 0.035, z) for u, z in outline], [F(range(len(outline)))], LATTICE)
        uvl = lat.data.uv_layers.new()
        for poly in lat.data.polygons:
            for li in poly.loop_indices:
                u, z = outline[lat.data.loops[li].vertex_index]
                uvl.data[li].uv = (u / LAT_TW, (z - mid) / LAT_TH)
        tube([P(0, 0.055, zb), P(0, 0.055, spring + rise - 0.05)], 0.018, WALNUT)  # slimmer cross bars (were 0.025)
        tube([P(-w / 2, 0.06, spring - 0.04), P(w / 2, 0.06, spring - 0.04)], 0.018, WALNUT)


def column(x, y, h, r=0.11, z0=0.0):
    lathe([(r * 1.7, 0), (r * 1.7, 0.18), (r * 1.15, 0.24), (r * 1.35, 0.34), (r * 0.95, 0.42), (r * 0.82, h - 0.42),
           (r * 1.2, h - 0.34), (r * 0.9, h - 0.26), (r * 1.5, h - 0.12), (r * 1.75, h)], WALNUT, (x, y, z0), 8, False)
    for z in (0.5, h - 0.52):
        lathe([(r * 1.08, -0.03), (r * 1.2, 0), (r * 1.08, 0.03)], GOLD, (x, y, z0 + z), 16)


def frieze(x0, x1, y, z):
    box((x0 + x1) / 2, y, z, x1 - x0, 0.24, 0.26, WALNUT_D)
    for dz in (-0.12, 0.12):
        box((x0 + x1) / 2, y - 0.13, z + dz, x1 - x0, 0.05, 0.035, GOLD, bevel=0.008)
    n = int((x1 - x0) / 0.28)
    for i in range(n):
        x = x0 + (i + 0.5) * (x1 - x0) / n
        box(x, y - 0.135, z, 0.085, 0.03, 0.085, WALNUT_L, ry=math.pi / 4, bevel=0.008)
        lathe([(0.0, -0.17), (0.022, -0.13), (0.045, -0.07), (0.02, -0.02), (0.03, 0.0)], WALNUT_L, (x, y - 0.17, z - 0.14), 8)


def snow_cap(x, y, z, sx, sy, th=0.07, settle=True):
    """Snow lying on a top surface. (sx, sy) is the surface it rests on: the snow stops a little short of every edge
    (inset) and is thinner, with well-rounded edges, so it reads as settled snow rather than a slab laid on top.
    z is the old slab centre; the base stays on the surface. (4 Dec 2026 correction: caps overhung their surface.)"""
    if not settle:  # roof ridge snow: unchanged from the approved build
        o = box(x, y, z, sx, sy, th, SNOW_DRIFT, bevel=th * 0.38)
        o.modifiers['bevel'].segments = 4
        return
    inset = min(0.03, 0.12 * min(sx, sy))
    th2 = th * 0.75
    w, d = sx - 2 * inset, sy - 2 * inset
    o = box(x, y, z - (th - th2) / 2, w, d, th2, SNOW_DRIFT, bevel=0.39 * min(th2, w, d))  # box() bevels only below 0.4 x size
    o.modifiers['bevel'].segments = 4


# ---------------------------------------------------------------- ground
def burn_drift(rx, ry):
    """The random numbers the old drift() used. Drifts were removed (4 Dec 2026), but every later random detail
    (lantern picks, tilts, table angles) is drawn from the same sequence, so it is kept as approved."""
    random.uniform(0, 3)
    seg = min(20, max(6, math.ceil(2 * math.pi * max(rx, ry) / 0.11)))
    for _ in range(3 * seg):
        random.uniform(-0.17, 0.17)


JOINTS = random.Random(77)

if True:  # forecourt
    box(0, 0, -0.16, 60, 60, 0.2, SNOW, bevel=0)
    box(0, -0.2, -0.025, 14.4, 11.2, 0.06, MORTAR, bevel=0)  # top at 0.5 cm: joints 1-2.5 cm deep under stone tops
    y = -5.55
    while y < 5.3 - 0.15:  # stop at the hall threshold (y 5.3): stones under it would flicker against it
        d = min(random.uniform(0.42, 0.62), 5.3 - y)
        x = -7.1
        while x < 7.0:
            w = min(random.uniform(0.45, 0.95), 7.1 - x)
            gap = JOINTS.uniform(0.014, 0.024)  # hand-laid: joints vary (own generator: stones stay as approved)
            box(x + w / 2, y + d / 2, random.uniform(-0.012, 0.004), w - gap, d - gap * JOINTS.uniform(0.8, 1.2), 0.05, random.choice(STONES), rz=random.uniform(-0.012, 0.012), bevel=0)
            x += w
        y += d
    # snow banked against the wall bases (shared prop props/snow.py): soft, continuous, with bare gaps; kept off
    # the carpets (they end at x 6.37) and the entrance path, and never overlapping (overlaps bake black)
    for _ in range(90):  # the old drift placement: random numbers only (see burn_drift)
        if random.choice('lrf') == 'f':
            random.choice((-1, 1)), random.uniform(2.3, 6.8), random.uniform(-5.5, -4.85)
        else:
            random.uniform(6.45, 6.9), random.uniform(-5.3, 4.6)
        rx, ry = random.uniform(0.15, 0.5), random.uniform(0.12, 0.35)
        random.uniform(0.04, 0.12)
        burn_drift(rx, ry)
    import props.snow as snow
    WALL_X, WALL_Y = 7.23, -5.43  # inner faces of the side walls and the low front wall
    for sx in (-1, 1):
        snow.wall_banks(SNOW_DRIFT, (sx * WALL_X, WALL_Y + 0.65), (sx * WALL_X, 4.8), (-sx, 0), seed=11 + sx, width=0.5, height=0.15)
        snow.wall_banks(SNOW_DRIFT, (sx * (WALL_X - 0.6), WALL_Y), (sx * 2.45, WALL_Y), (0, 1), seed=23 + sx, width=0.45, height=0.15)

# ---------------------------------------------------------------- back facade: carved walnut arches and lanterns
FK, DOOR_HALF = 12.8 / 14.4, 3.7  # wide doorway, 7.4 m clear, between the two outer windows
if True:  # forecourt
    BY = 5.35
    before_facade = set(scene.collection.objects)
    bays = [-5.74, 0.0, 5.74]  # the wide door, and the two outer windows at their original size
    for cx in bays:
        if cx == 0:
            arch_bay(0, BY, 8.33, 2.15, 0.85, 3.12, glow=False, lattice=False)
            for sx in (-1, 1):  # carved door leaves standing open
                hx, a = sx * 4.12, math.radians(90)  # fully open, clear of the opening
                dx, dy = hx - sx * 0.5 * math.cos(a), BY - 0.14 - 0.5 * math.sin(a)
                rz = sx * a
                box(dx, dy, 1.08, 1.0, 0.08, 2.14, WALNUT, rz=rz, bevel=0.02)
                for z in (0.5, 1.1, 1.7):
                    box(dx - sx * 0.05, dy, z, 0.7, 0.1, 0.46, WALNUT_D, rz=rz)
                    box(dx - sx * 0.07, dy, z, 0.24, 0.12, 0.24, GOLD, rz=rz, ry=math.pi / 4)
            light(0, BY - 0.5, 2.5, 25, (1.0, 0.58, 0.25), 0.35)
            continue
        arch_bay(cx, BY, 2.12, 1.85, 0.8, 3.12)
        box(cx, BY - 0.12, 0.18, 2.4, 0.3, 0.36, STONES[2], bevel=0.04)
    for cx in (-7.0, -4.47, 4.47, 7.0):
        column(cx, BY - 0.2, 3.12)
        if abs(cx) < 6:
            lantern(cx, BY - 0.52, 1.95, 0.95, 26, hang=0.55)
    frieze(-7.15, 7.15, BY - 0.16, 3.26)
    # overhanging upper balcony (dub) with small lit windows
    box(0, BY - 0.28, 3.47, 14.4, 0.75, 0.12, WALNUT_D)
    for i in range(57):
        x = -7.0 + i * 0.25
        lathe([(0.025, 0), (0.045, 0.12), (0.018, 0.25), (0.04, 0.38), (0.022, 0.5)], WALNUT_L, (x, BY - 0.6, 3.53), 8)
    box(0, BY - 0.6, 4.06, 14.3, 0.09, 0.08, WALNUT)
    snow_cap(0, BY - 0.6, 4.125, 14.3, 0.09, 0.055)
    for cx in (-5.9, -4.2, -2.55, -0.9, 0.9, 2.55, 4.2, 5.9):
        arch_bay(cx, BY + 0.03, 1.0, 4.35, 0.38, 4.92, zb=3.56)
        column(cx - 0.68, BY - 0.04, 1.42, 0.055, z0=3.53)
    column(6.58, BY - 0.04, 1.42, 0.055, z0=3.53)
    frieze(-7.15, 7.15, BY - 0.1, 5.04)
    for sgn, ty, tz in ((1, BY - 0.38, 5.38), (-1, BY + 0.42, 5.38)):
        box(0, ty, tz, 14.9, 0.95, 0.09, WALNUT_D, rx=sgn * math.radians(24))
        snow_cap(0, ty + 0.02, tz + 0.085, 14.85, 0.9, 0.11, settle=False)
        bpy.context.scene.collection.objects[-1].rotation_euler.x = sgn * math.radians(24)
    for i in range(90):  # carved eave pendants and icicles
        x = -7.35 + i * 0.165
        lathe([(0.0, -0.15), (0.03, -0.1), (0.012, -0.05), (0.035, 0.0)], WALNUT_L, (x, BY - 0.8, 5.16), 6)
        if random.random() < 0.35:
            lathe([(0.0, -random.uniform(0.12, 0.35)), (0.014, 0.0)], GLOW_FLAKE, (x + 0.07, BY - 0.82, 5.15), 5)

    for o in set(scene.collection.objects) - before_facade:  # 14.4 m facade -> 12.8 m, matching the hall
        o.location.x *= FK
        o.scale.x *= FK
    # shared wall between forecourt and hall, with a real opening
    for sx in (-1, 1):
        box(sx * (DOOR_HALF + 6.4) / 2, 5.6, 2.55, 6.4 - DOOR_HALF, 0.4, 5.1, PLASTER, bevel=0)
        box(sx * (DOOR_HALF + 0.03), 5.58, 1.52, 0.08, 0.46, 3.04, WALNUT, bevel=0.012)  # door jamb
        box(sx * 6.84, 5.4, 1.35, 0.95, 0.38, 2.7, PLASTER, bevel=0.03)  # closes the gap to the forecourt side wall
        snow_cap(sx * 6.84, 5.4, 2.76, 0.95, 0.38, 0.1)
    box(0, 5.6, (3.04 + 5.1) / 2, 2 * DOOR_HALF + 0.02, 0.4, 5.1 - 3.04, PLASTER, bevel=0)
    box(0, 5.575, -0.005, 2 * DOOR_HALF, 0.55, 0.04, STONES[2], bevel=0)  # flush threshold, top at 1.5 cm

# ---------------------------------------------------------------- side walls: lower arcades
if True:  # forecourt
    for sx in (-1, 1):
        wx = sx * 7.2
        box(wx + sx * 0.18, -0.15, 1.35, 0.3, 10.9, 2.7, PLASTER, bevel=0.03)
        for cy in (-3.9, -1.65, 0.6, 2.85):
            arch_bay(cy, wx, 1.7, 1.5, 0.62, 2.45, glow=True, axis='y', face=-sx)
        for cy in (-5.02, -2.77, -0.52, 1.73, 3.98):
            column(wx - sx * 0.18, cy, 2.45, 0.09)
            if -4 < cy < 3:
                lantern(wx - sx * 0.46, cy, 1.55, 0.75, 14, hang=0.4)
        box(wx - sx * 0.1, -0.15, 2.57, 0.28, 10.9, 0.24, WALNUT_D)
        box(wx - sx * 0.12, -0.15, 2.73, 0.75, 11.1, 0.09, WALNUT_D, ry=sx * math.radians(14))
        o = box(wx - sx * 0.12, -0.15, 2.82, 0.72, 11.05, 0.1, SNOW, ry=sx * math.radians(14), bevel=0.038)

# ---------------------------------------------------------------- front wall and entrance arch
if True:  # forecourt
    for sx in (-1, 1):
        box(sx * 4.55, -5.62, 0.33, 5.3, 0.38, 0.66, STONES[1], bevel=0.05)
        snow_cap(sx * 4.55, -5.62, 0.71, 5.3, 0.38, 0.13)
        column(sx * 1.78, -5.55, 2.85, 0.15)
        column(sx * 7.05, -5.55, 1.35, 0.11)
        lantern(sx * 7.05, -5.55, 1.36, 0.8, 12)
        lantern(sx * 1.42, -5.62, 1.85, 0.85, 18, hang=0.45)
    arch_bay(0, -5.55, 3.25, 2.25, 0.85, 3.4, glow=False, lattice=False)
    frieze(-2.05, 2.05, -5.55, 3.52)
    for sgn in (1, -1):
        box(0, -5.55 - sgn * 0.27, 3.82, 4.5, 0.65, 0.08, WALNUT_D, rx=sgn * math.radians(27))
        box(0, -5.55 - sgn * 0.27, 3.9, 4.45, 0.62, 0.09, SNOW, rx=sgn * math.radians(27), bevel=0.035)
    lathe([(0.12, 0), (0.17, 0.1), (0.05, 0.2), (0.09, 0.27), (0.0, 0.48)], BRASS, (0, -5.55, 4.02), 16)

# ---------------------------------------------------------------- textiles
def carpet(cx, cy, w, d, z, field, border, kind='knotted'):
    """Carpet from the shared textile designs (props/textiles.py): 'knotted', 'runner', 'namda' or 'gabba'.
    Patterns are in metres, so long runners repeat rather than stretch. Fringes go on the two short ends."""
    global _carpets
    _carpets = globals().get('_carpets', 0) + 1
    img = textiles.carpet_image(kind, w, d, field, border, seed=_carpets)
    H, W = img.shape[:2]
    bi = bpy.data.images.new('carpet', W, H, alpha=True)
    bi.pixels.foreach_set(img.astype(np.float32).ravel())
    bi.pack()
    m = mat(f'carpet_{kind}', 'ffffff', 1.0)
    tx = m.node_tree.nodes.new('ShaderNodeTexImage')
    tx.image = bi
    m.node_tree.links.new(tx.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    o = mesh_obj('carpet', [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0)], [(0, 1, 2, 3)], m)
    uv = o.data.uv_layers.new()
    for i, c in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
        uv.data[i].uv = c
    o.location = (cx, cy, z)
    if kind in ('namda', 'gabba'):
        return o  # felted and pieced rugs have no fringe
    along_y = d > w  # fringe on the short ends
    ends, span = (d, w) if along_y else (w, d)
    for sgn in (-1, 1):
        if along_y:
            y0, y1 = cy + sgn * d / 2, cy + sgn * (d / 2 + 0.09)
            quad = [(cx + w / 2, y0, z), (cx + w / 2, y1, z - 0.003), (cx - w / 2, y1, z - 0.003), (cx - w / 2, y0, z)]
        else:
            x0, x1 = cx + sgn * w / 2, cx + sgn * (w / 2 + 0.09)
            quad = [(x0, cy - d / 2, z), (x1, cy - d / 2, z - 0.003), (x1, cy + d / 2, z - 0.003), (x0, cy + d / 2, z)]
        if sgn < 0:
            quad = quad[::-1]
        fr = mesh_obj('fringe', quad, [(0, 1, 2, 3)], FRINGE)
        uvf = fr.data.uv_layers.new()
        reps = span / 0.04
        for i, (u, vv) in enumerate([(0, 0), (1, 0), (1, reps), (0, reps)] if sgn > 0 else [(0, reps), (1, reps), (1, 0), (0, 0)]):
            uvf.data[i].uv = (u, vv)
    return o


# embroidered textiles (props/textiles.py): the old flat colours map to an embroidery style on that ground colour
STYLE = {'crimson': 'aari_crimson', 'ivory': 'crewel_ivory', 'winter_blue': 'aari_blue', 'crimson_dark': 'aari_wine'}


def cushion(x, y, z, r, m, trim=GOLD):
    textiles.cushion(STYLE.get(m.name, 'aari_crimson'), (x, y, z), r)
    lathe([(r * 0.995, 0.058), (r * 1.025, 0.07), (r * 0.995, 0.082)], trim, (x, y, z), 28)
    lathe([(0.045, 0.12), (0.03, 0.14), (0, 0.145)], trim, (x, y, z), 12)


def bolster(x, y, z, length, r, m, rz=0.0):
    textiles.bolster(STYLE.get(m.name, 'aari_crimson'), (x, y, z), length, r, rz)
    for off in (-length * 0.36, length * 0.36):
        ring = lathe([(r * 1.0, -0.022), (r * 1.04, 0), (r * 1.0, 0.022)], GOLD, (x + off * math.cos(rz), y + off * math.sin(rz), z), 20)
        ring.rotation_euler = (0, math.pi / 2, rz)


# ---------------------------------------------------------------- kahwa tables
import props.kahwa as kahwa  # noqa: E402
import props.walnut_table as walnut_table

KAHWA_M = kahwa.materials()
TABLE_M = dict(walnut_table.materials(), edge=WALNUT_D)


def kahwa_table(x, y, seat_mats):
    """Carved walnut table (shared prop) with an engraved copper kahwa service, cushions around it."""
    walnut_table.build(TABLE_M, (x, y, 0.045), rz=random.uniform(0, math.pi / 4))
    kahwa.service(KAHWA_M, (x, y, 0.405), rz=random.uniform(0, 2 * math.pi), cups=3, seed=int(abs(x * 100 + y * 10)))
    start = random.uniform(0, 1)
    for i, m in enumerate(seat_mats):
        a = start + 2 * math.pi * i / len(seat_mats)
        cushion(x + 0.82 * math.cos(a), y + 0.7 * math.sin(a), 0.052, 0.27, m)  # just above the 4.5 cm carpets


if True:  # forecourt
    for sx in (-1, 1):
        carpet(sx * 4.92, -0.38, 2.9, 2.75, 0.045, '5a0d1b', '33190d', 'namda' if sx < 0 else 'gabba')
        kahwa_table(sx * 5.35, 0.22, [CRIMSON, IVORY, BLUE])
        kahwa_table(sx * 4.35, -1.08, [BLUE, CRIMSON, IVORY])
        lantern(sx * 3.65, 0.7, 0.04, 0.9, 12)
        kahwa_table(sx * 2.05, 1.35, [CRIMSON, IVORY, BLUE])
        lantern(sx * 1.25, 3.4, 0.01, 1.0, 16)
    carpet(0, -0.25, 1.15, 9.4, 0.045, '5a0d1b', '33190d', 'runner')  # stones reach 2.9 cm: stay 1.6 cm clear


# ---------------------------------------------------------------- samovar (front left)
if True:  # forecourt
    SX, SY = -4.95, -3.15
    box(SX, SY, 0.2, 1.7, 0.9, 0.08, WALNUT_L, bevel=0.02)
    for dx in (-0.72, 0.72):
        for dy in (-0.32, 0.32):
            lathe([(0.07, 0), (0.04, 0.05), (0.065, 0.1), (0.05, 0.17)], WALNUT_D, (SX + dx, SY + dy, 0.02), 10)
    import props.samovar as samovar  # shared prop: engraved copper samovar on its drip tray
    samovar.build(samovar.materials(KAHWA_M), (SX - 0.25, SY, 0.24))
    for i, (dx, dy) in enumerate(((0.3, -0.2), (0.48, -0.2), (0.66, -0.2), (0.39, 0.04), (0.57, 0.04))):
        kahwa.cup(KAHWA_M, (SX + dx, SY + dy, 0.24))
    light(SX - 0.25, SY - 0.75, 0.75, 14)
    lantern(SX + 1.1, SY - 0.15, 0.04, 1.0, 15)

# ---------------------------------------------------------------- sign-up board (front right)
if True:  # forecourt
    BX, BYY = 4.95, -3.15
    for dx in (-0.72, 0.72):
        column(BX + dx, BYY, 1.85, 0.055)
    box(BX, BYY, 1.2, 1.4, 0.09, 1.02, WALNUT, bevel=0.025)
    box(BX, BYY - 0.05, 1.12, 1.2, 0.02, 0.74, WALNUT_D, bevel=0)
    box(BX, BYY, 1.76, 1.62, 0.2, 0.09, WALNUT_L)
    snow_cap(BX, BYY, 1.84, 1.62, 0.2, 0.075)
    # header: gold letters on a dark walnut band between two gold rules (contrast), bolder and slightly larger
    box(BX, BYY - 0.052, 1.6, 1.32, 0.014, 0.175, WALNUT_D, bevel=0.004)
    for dz in (-0.078, 0.078):
        box(BX, BYY - 0.061, 1.6 + dz, 1.26, 0.006, 0.009, GOLD, bevel=0)
    text('OPEN MIC  ·  SIGN UP', (BX, BYY - 0.066, 1.6), 0.116, GOLD, weight=0.0032)
    for i in range(8):
        px, pz = BX - 0.42 + (i % 4) * 0.28, 1.28 - (i // 4) * 0.34
        tilt = random.uniform(-0.09, 0.09)
        box(px, BYY - 0.07, pz, 0.21, 0.008, 0.26, IVORY, ry=tilt, bevel=0)
        for j in range(4):
            box(px, BYY - 0.077, pz + 0.06 - j * 0.042, random.uniform(0.09, 0.16), 0.003, 0.008, INK, ry=tilt, bevel=0)
    lantern(BX + 0.95, BYY - 0.2, 0.04, 1.0, 20)

# ---------------------------------------------------------------- chinar tree (back left)
tips = []


def build_chinar():
    CX, CY = -4.95, 2.7
    lathe([(0.0, 0), (1.12, 0), (1.14, 0.3), (1.0, 0.34), (0.0, 0.34)], STONES[3], (CX, CY, 0), 8, False, rz=math.pi / 8)
    lathe([(1.15, 0.28), (1.2, 0.34), (1.12, 0.39), (0.9, 0.38)], WALNUT, (CX, CY, 0), 8, False, rz=math.pi / 8)
    burn_drift(0.85, 0.85)  # the drift that sat on the seat (removed)


    # the tree itself is the shared prop (props/chinar.py): massive flared trunk, five wandering limbs, drawn
    # plane bark, twig cards for the fine winter crown, a few clusters of red leaves and fallen leaves
    import props.chinar as chinar
    inside = lambda q: q.y < BY - 0.85 and -6.8 < q.x < 6.8 and -5 < q.y < 4.8
    _, tree_tips = chinar.build(chinar.materials(), (CX, CY, 0.0), seed=3, keep=inside, ground_seat=0.37)
    tips.extend(tree_tips)
    hang_from = [t for t in tips if 2.6 < t.z < 5.0 and t.y < 4.4 and -6.6 < t.x < 6.6]
    print(f'CHINAR tips={len(tips)} for lanterns={len(hang_from)} top={max(t.z for t in tips):.2f}', flush=True)
    for p in random.sample(hang_from, min(9, len(hang_from))):  # small lanterns in the branches
        drop = random.uniform(0.2, 0.65)
        lantern(p.x, p.y, p.z - drop - 0.2, 0.42, 5, hang=drop - 0.01)
    for dx, dy in ((-0.85, -0.85), (0.95, -0.7)):
        lantern(CX + dx, CY + dy, 0.02, 0.85, 14)


if True:
    build_chinar()

# ---------------------------------------------------------------- string lights
if True:  # forecourt
    def string_lights(a, b, sag, n):
        a, b = Vector(a), Vector(b)
        pts = []
        for i in range(41):
            t = i / 40
            p = a.lerp(b, t)
            p.z -= sag * 4 * t * (1 - t)
            pts.append(p)
        tube(pts, 0.006, BLACK, res=0)
        for i in range(1, n):
            p = pts[int(i * 40 / n)]
            place('bulb', shared('bulb', lambda: lathe([(0.0, -0.075), (0.022, -0.06), (0.026, -0.038), (0.012, -0.012), (0.0, -0.01)], GLOW_BULB, (0, 0, 0), 8)), tuple(p))
            if i % 3 == 0:
                light(p.x, p.y, p.z - 0.11, 4.5, (1.0, 0.65, 0.32), 0.03)


    string_lights((-7.0, -2.77, 2.75), (-1.8, 4.75, 3.35), 0.42, 26)
    string_lights((7.0, -2.77, 2.75), (1.8, 4.75, 3.35), 0.42, 26)
    string_lights((-7.0, 1.73, 2.75), (7.0, 1.73, 2.75), 0.55, 34)
    string_lights((-7.0, -5.45, 2.2), (-1.8, -5.45, 2.8), 0.28, 14)
    string_lights((7.0, -5.45, 2.2), (1.8, -5.45, 2.8), 0.28, 14)

# ---------------------------------------------------------------- landscape beyond the walls
if True:  # forecourt
    def deodar(x, y, h):
        key = f'deodar{random.randrange(3)}'
        place(key, shared(key, lambda: deodar_parts(0, 0, 6.0)), (x, y, 0), h / 6.0, random.uniform(0, 6.3))

    def deodar_parts(x, y, h):
        lathe([(0.16, 0), (0.07, h * 0.55)], WALNUT_D, (x, y, -0.1), 8)
        tiers = 9
        for i in range(tiers):
            t = i / tiers
            r = h * 0.24 * (1 - t) + 0.18
            z = h * 0.14 + h * 0.84 * t
            o = lathe([(r, 0.0), (r * 0.55, h * 0.065), (0.02, h * 0.17)], PINE, (x, y, z), 18, False, rz=random.uniform(0, 3))
            for k, v in enumerate(o.data.vertices[:18]):
                s = 1.18 if k % 2 else 0.78
                v.co.x, v.co.y, v.co.z = v.co.x * s, v.co.y * s, v.co.z - (0.12 if k % 2 else 0)
            lathe([(r * 0.62, h * 0.062), (r * 0.3, h * 0.1), (0.02, h * 0.175)], SNOW, (x, y, z), 14, False)


    for _ in range(95):
        side = random.choice('bbblr')
        if side == 'b':
            x, y = random.uniform(-19, 19), random.uniform(17.5, 27)
        else:
            x, y = (-1 if side == 'l' else 1) * random.uniform(9.4, 17), random.uniform(-3, 19)
        deodar(x, y, random.uniform(3.5, 8.0))
    for layer, (dist, base_h, m) in enumerate(((38, 10.5, PEAK), (30, 6.0, mat('ridge', '1b2a40', 1.0, noise=0.3, noise_scale=0.3)))):
        xs = [-70 + i * 3.5 for i in range(41)]
        hs = [base_h + random.uniform(-2.6, 3.2) + 2.2 * math.sin(i * 0.5 + layer * 2) for i in range(41)]
        v = []
        for x, h in zip(xs, hs):
            v += [(x, dist, -1), (x, dist + 2.5, h)]
        mesh_obj('ridge', v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(40)], m)
        if layer == 0:
            for i in range(1, 40):
                if hs[i] > hs[i - 1] and hs[i] > hs[i + 1]:
                    mesh_obj('cap', [(xs[i], dist + 2.38, hs[i]), (xs[i] - 2.2, dist + 1.9, hs[i] - 2.4), (xs[i] - 0.5, dist + 1.8, hs[i] - 1.7),
                                     (xs[i] + 0.6, dist + 1.7, hs[i] - 2.8), (xs[i] + 2.1, dist + 1.9, hs[i] - 2.1)], [(0, 1, 2, 3, 4)],
                             mat(f'cap{i}', 'a9bcdc', 1.0, emit='6f86ad', strength=0.35))

# ---------------------------------------------------------------- falling snow and fireflies are kept sparse
if True:  # forecourt
    flake = lathe([(0, -1), (0.8, 0), (0, 1)], GLOW_FLAKE, (0, 0, -50), 6)
    for _ in range(1100):
        o = link(bpy.data.objects.new('flake', flake.data))
        o.location = (random.uniform(-9, 9), random.uniform(-8.5, 8), random.uniform(0.2, 8.5))
        s = random.uniform(0.007, 0.019)
        o.scale = (s, s, s)

# ---------------------------------------------------------------- indoor hall: the mehfil
if True:  # hall (built around its own origin, then moved behind the facade)
    before_hall = set(scene.collection.objects)
    NIGHT = mat('night_glass', '1d2f55', 0.2, emit='35538c', strength=0.75, noise=0.3, noise_scale=1.2)
    PLANK = [mat(f'plank{i}', c, 0.38, noise=0.4, noise_scale=6, stretch=(0.6, 5, 5), bump=0.15) for i, c in enumerate(['5b3a22', '6a4429', '4e311d'])]
    box(0, 0, -0.09, 12.4, 9.0, 0.1, WALNUT_D, bevel=0)
    y = -4.5
    while y < 4.5:
        x = -6.2
        while x < 6.15:
            w = min(random.uniform(1.1, 2.6), 6.2 - x)
            box(x + w / 2, y + 0.13, -0.025, w - 0.012, 0.248, 0.05, random.choice(PLANK), bevel=0)
            x += w
        y += 0.26
    # walls: arched lattice windows with the blue snowy night outside
    box(0, 4.72, 2.1, 12.6, 0.35, 4.3, PLASTER, bevel=0)
    for cx in (-4.8, -2.4, 0.0, 2.4, 4.8):
        arch_bay(cx, 4.5, 1.95, 2.05, 0.8, 3.35, pane=NIGHT, zb=0.7)
        box(cx, 4.36, 0.66, 2.05, 0.3, 0.09, WALNUT_L)
        for _ in range(45):  # snow seen through the glass
            lathe([(0, -0.012), (0.012, 0), (0, 0.012)], GLOW_FLAKE, (cx + random.uniform(-0.85, 0.85), 4.49, random.uniform(0.8, 2.3)), 5)
    for cx in (-6.0, -3.6, -1.2, 1.2, 3.6, 6.0):
        column(cx, 4.3, 3.35, 0.095)
        if abs(cx) < 5:
            lantern(cx, 3.98, 2.15, 0.85, 20, hang=0.55)
    frieze(-6.1, 6.1, 4.34, 3.5)
    for sx in (-1, 1):
        wx = sx * 6.0
        box(wx + sx * 0.22, 0, 2.1, 0.35, 9.4, 4.3, PLASTER, bevel=0)
        for cy in (-2.85, -0.45, 1.95):
            arch_bay(cy, wx, 1.85, 2.0, 0.72, 3.35, pane=NIGHT, zb=0.75, axis='y', face=-sx)
            # low cushioned window bench with bolsters
            short = sx < 0 and cy > 1
            by_, bl = (1.3, 1.0) if short else (cy, 1.95)
            box(sx * 5.58, by_, 0.19, 0.68, bl, 0.34, WALNUT, bevel=0.025)
            box(sx * 5.55, by_, 0.4, 0.62, bl - 0.1, 0.12, CRIMSON_D if cy != -0.45 else BLUE, bevel=0.05)
            for k, off in enumerate((-0.23, 0.23) if short else (-0.48, 0.48)):
                bolster(sx * 5.78, by_ + off, 0.6, 0.38 if short else 0.78, 0.13, IVORY if k else CRIMSON, rz=math.pi / 2)
        for cy in (-4.05, -1.65, 0.75, 3.15):
            column(wx - sx * 0.16, cy, 3.35, 0.085)
            lantern(wx - sx * 0.42, cy, 2.05, 0.7, 13, hang=0.45)
        box(wx - sx * 0.14, 0, 3.5, 0.24, 9.2, 0.26, WALNUT_D)
        box(wx - sx * 0.28, 0, 3.38, 0.04, 9.2, 0.04, GOLD, bevel=0.008)
    # ceiling inspired by khatamband: a lattice of small mouldings around eight-point stars
    box(0, 0, 4.17, 12.5, 9.0, 0.08, WALNUT, bevel=0).name = 'ceil'
    x0, x1, y0, y1 = -6.0, 6.0, -4.4, 4.4
    ce = mesh_obj('ceil_panels', [(x0, y0, 4.1), (x0, y1, 4.1), (x1, y1, 4.1), (x1, y0, 4.1)], [(0, 1, 2, 3)], CEILING)
    uvc = ce.data.uv_layers.new()
    for i, (x, y) in enumerate([(x0, y0), (x0, y1), (x1, y1), (x1, y0)]):
        uvc.data[i].uv = ((x - x0) / 0.8, (y - y0) / 0.8)
    # hanging lanterns over the audience
    for x, y, s in ((0, 0.2, 1.9), (-3.0, 1.4, 1.1), (3.0, 1.4, 1.1), (-3.0, -1.8, 1.1), (3.0, -1.8, 1.1)):
        z = 3.1 if s > 1.5 else 3.05
        lantern(x, y, z, s, 0, hang=max(0.05, 4.1 - z - 0.5 * s))
        light(x, y, z - 0.16, 75 if s > 1.5 else 30, (1.0, 0.62, 0.3), 0.2)

    # cushion seating with a clear centre aisle
    carpet(-1.75, -0.35, 2.4, 3.35, 0.018, '8f1425', '33190d')
    carpet(1.75, -0.35, 2.4, 3.35, 0.018, '8f1425', '33190d')
    carpet(0, -1.85, 1.0, 5.2, 0.016, '2c4262', '5a0d1b', 'runner')
    for row, y in enumerate((0.75, -0.25, -1.25)):
        for side in (-1, 1):
            for k in range(3):
                x = side * (0.9 + k * 0.78) + random.uniform(-0.07, 0.07)
                yy_ = y - 0.07 * k * k + random.uniform(-0.07, 0.07)
                cushion(x, yy_, 0.024, random.uniform(0.27, 0.31), [CRIMSON, IVORY, BLUE, CRIMSON, CRIMSON_D][(row * 2 + k + (side > 0)) % 5])
                if row == 2:
                    bolster(x, yy_ - 0.34, 0.17, 0.6, 0.13, [CRIMSON_D, BLUE, CRIMSON_D][k], rz=random.uniform(-0.1, 0.1))
    for x, y in ((-2.95, -1.9), (2.95, 1.05), (-0.78, 1.38), (2.55, -2.05)):
        lantern(x, y, 0.016, 0.75, 8)
    # a few chairs at the back for guests who would rather not sit on the floor
    for x in (-3.9, -3.05, 3.05, 3.9):
        cy = -2.95
        box(x, cy, 0.45, 0.5, 0.48, 0.07, WALNUT)
        box(x, cy, 0.505, 0.44, 0.42, 0.06, CRIMSON, bevel=0.025)
        for dx in (-0.21, 0.21):
            for dy in (-0.2, 0.2):
                lathe([(0.03, 0), (0.022, 0.12), (0.034, 0.3), (0.028, 0.43)], WALNUT_D, (x + dx, cy + dy, 0), 8)
            tube([(x + dx, cy - 0.2, 0.45), (x + dx, cy - 0.25, 1.0)], 0.028, WALNUT_D)
        box(x, cy - 0.245, 0.93, 0.48, 0.05, 0.17, WALNUT_L, bevel=0.02)

    # performer takht, kept low (0.25 m) so a 3 m ramp meets the 1:12 limit
    TY, H = 2.95, 0.20
    box(0, TY, (H - 0.04) / 2, 4.7, 1.45, H - 0.04, WALNUT, bevel=0.025)
    box(0, TY, H - 0.026, 4.82, 1.56, 0.052, WALNUT_L, bevel=0.018)
    box(0, TY - 0.785, H - 0.055, 4.75, 0.015, 0.018, GOLD, bevel=0)
    for i in range(16):
        x = -2.19 + i * 0.292
        box(x, TY - 0.73, 0.082, 0.245, 0.02, 0.11, WALNUT_D, bevel=0.006)
        for k in range(8):
            a = math.pi / 4 * k
            tube([(x, TY - 0.748, 0.082), (x + 0.045 * math.cos(a), TY - 0.748, 0.082 + 0.045 * math.sin(a))], 0.009, WALNUT_L if k % 2 else GOLD, [1, 0.25], res=1)
    mesh_obj('ramp', [(-2.4, TY - 0.55, H), (-2.4, TY + 0.4, H), (-4.83, TY + 0.4, 0.002), (-4.83, TY - 0.55, 0.002)], [(0, 1, 2, 3)], WALNUT_L)
    carpet(0, TY, 4.25, 1.28, H + 0.014, '8f1425', '2c4262')
    for x, m in ((-0.54, IVORY), (0.54, BLUE), (1.62, CRIMSON_D)):  # the left place is the santoor station
        bolster(x, TY + 0.52, H + 0.19, 0.94, 0.17, m)
    cushion(-0.15, TY + 0.08, H + 0.02, 0.38, CRIMSON)
    lathe([(0.17, 0), (0.15, 0.025), (0.02, 0.04)], BLACK, (0.4, TY - 0.45, H + 0.012))
    tube([(0.4, TY - 0.45, H + 0.03), (0.4, TY - 0.45, 0.94), (0.22, TY - 0.3, 1.07)], 0.013, BLACK)
    tube([(0.22, TY - 0.3, 1.07), (0.15, TY - 0.24, 1.11)], 0.04, BRASS)
    # santoor station, audience's left: the instrument on its low stand, turned 10 degrees towards the centre,
    # the player's cushion behind it and the two mallets at the right hand. The front strip of the takht stays
    # 0.8 m clear from the ramp to the performer's cushion.
    import props.santoor as santoor
    SA_X, SA_Y, SA_RZ = -1.45, TY + 0.24, math.radians(10)
    santoor.build({'body': WALNUT_D, 'stand': WALNUT, 'inlay': GOLD, 'bone': IVORY, 'mallet': WALNUT_L},
                  (SA_X, SA_Y, H + 0.016), SA_RZ)
    cushion(SA_X - 0.36 * math.sin(SA_RZ), SA_Y + 0.36 * math.cos(SA_RZ), H + 0.02, 0.19, CRIMSON_D)
    for x, ly in ((-2.22, TY + 0.6), (2.15, TY - 0.55)):  # left one behind the santoor, clear of the route
        lantern(x, ly, H + 0.012, 1.0, 22)
    light(0, 2.1, 2.5, 55, (1.0, 0.65, 0.35), 0.4)

    # host spot (back right)
    HX, HY = 4.05, 2.95
    carpet(HX, HY, 2.0, 1.3, 0.018, '2c4262', '5a0d1b', 'namda')
    cushion(HX + 0.4, HY + 0.1, 0.024, 0.35, CRIMSON)
    bolster(HX + 0.4, HY + 0.53, 0.19, 0.78, 0.15, IVORY)
    lathe([(0.24, 0), (0.07, 0.1), (0.055, 0.8), (0.12, 0.9)], WALNUT, (HX - 0.5, HY - 0.2, 0.01), 8, False)
    box(HX - 0.5, HY - 0.2, 0.96, 0.6, 0.42, 0.05, WALNUT_L, rx=math.radians(22))
    box(HX - 0.5, HY - 0.21, 0.995, 0.38, 0.28, 0.012, IVORY, rx=math.radians(22), bevel=0)
    lantern(HX + 1.05, HY - 0.35, 0.016, 1.05, 20)

    # bukhari stove (back left, beyond the foot of the ramp)
    SX_, SY_ = -4.9, 3.9
    lathe([(0.3, 0), (0.3, 0.05), (0.2, 0.08), (0.24, 0.18), (0.27, 0.55), (0.24, 0.72), (0.29, 0.76), (0.0, 0.78)], BLACK, (SX_, SY_, 0), 24)
    tube([(SX_, SY_, 0.76), (SX_, SY_, 2.9), (SX_, SY_ + 0.45, 3.2)], 0.07, BLACK)
    box(SX_, SY_ - 0.268, 0.38, 0.2, 0.025, 0.17, GLOW_LAMP, bevel=0.006)
    light(SX_, SY_ - 0.5, 0.45, 22, (1.0, 0.38, 0.12), 0.1)

    # inside face of the shared wall: night windows and the matching doorway arch
    for cx, ww in ((-5.05, 1.8), (5.05, 1.8)):
        arch_bay(cx, -4.49, ww, 2.05, 0.8, 3.35, pane=NIGHT, zb=0.7, face=1)
        box(cx, -4.36, 0.66, ww + 0.1, 0.26, 0.09, WALNUT_L)
    arch_bay(0, -4.49, 7.46, 2.3, 0.95, 3.35, glow=False, lattice=False, face=1)
    for cx in (-3.98, 3.98):
        column(cx, -4.34, 3.35, 0.085)
    HALL_Y = 10.3  # puts the hall's inner front face on the shared wall (y = 5.8)
    bpy.context.view_layer.update()
    for o in set(scene.collection.objects) - before_hall:
        o.location.y += HALL_Y
    for sx in (-1, 1):  # pitched snow roof over the hall
        o = box(sx * 3.25, 10.5, 4.72, 6.75, 9.75, 0.1, SNOW, ry=sx * math.radians(10), bevel=0.03)
        o.name = 'roof'
        o.location.z = 4.82
    for gy in (5.85, 15.0):
        mesh_obj('roof', [(-6.4, gy, 4.2), (6.4, gy, 4.2), (0, gy, 5.35)], [(0, 1, 2)], WALNUT_D)

# ---------------------------------------------------------------- sky, moonlight, cameras
world = bpy.data.worlds.new('blue_hour')
scene.world = world
world.use_nodes = True
nt = world.node_tree
tc = nt.nodes.new('ShaderNodeTexCoord')
sep = nt.nodes.new('ShaderNodeSeparateXYZ')
ramp = nt.nodes.new('ShaderNodeValToRGB')
nt.links.new(tc.outputs['Generated'], sep.inputs[0])
nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
els = ramp.color_ramp.elements
els[0].position, els[0].color = 0.06, lin('c08a86')
els[1].position, els[1].color = 0.2, lin('5d72a4')
els.new(0.65).color = lin('16254a')
bg = nt.nodes['Background']
nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 0.85

sun = bpy.data.lights.new('moon', 'SUN')
sun.energy, sun.color, sun.angle = 0.85, (0.45, 0.6, 1.0), math.radians(6)
so = link(bpy.data.objects.new('moon', sun))
so.rotation_euler = (math.radians(42), math.radians(28), 0)
light(0, 4.2, 2.9, 45, (1.0, 0.62, 0.3), 0.5)   # soft key on the performer
light(0, -1.0, 4.6, 55, (1.0, 0.7, 0.45), 1.2)  # gentle fill over the audience


def camera(name, loc, target, lens, res, ortho=None):
    cam = bpy.data.cameras.new(name)
    cam.lens = lens
    if ortho:
        cam.type, cam.ortho_scale = 'ORTHO', ortho
    o = link(bpy.data.objects.new(name, cam))
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o, res


cams = {
    'hero': camera('hero', (0.0, -8.15, 2.35), (0, 2.0, 1.98), 22.5, (1800, 1125)),
    'overview': camera('overview', (0.0, -14.2, 9.4), (0, 0.1, 1.0), 33, (1800, 1125)),
    'hall_entry': camera('hall_entry', (0.0, 6.0, 2.2), (0, 12.3, 1.5), 19.5, (1800, 1125)),
    'hall_seated': camera('hall_seated', (1.35, 7.8, 1.3), (-0.85, 13.3, 1.35), 21, (1800, 1125)),
    'doorway': camera('doorway', (0.0, 1.6, 1.65), (0, 12.0, 1.25), 28, (1800, 1125)),
    'plan': camera('plan', (0, 4.7, 40), (0, 4.70001, 0), 50, (1180, 1500), ortho=22.5),
    'canopy': camera('canopy', (-1.9, -1.4, 3.3), (-5.0, 2.4, 4.2), 32, (1800, 1125)),
    'chinar': camera('chinar', (0.9, -2.3, 2.05), (-4.7, 2.6, 1.85), 28, (1500, 1125)),
}

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
scene.cycles.use_adaptive_sampling = True
scene.cycles.sample_clamp_indirect = 4
scene.cycles.max_bounces = 5
scene.render.threads_mode = 'FIXED'
scene.render.threads = args.threads
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = 0.3

scene.camera = cams['doorway'][0]
if args.web:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import kashmiri_nav
    import web_export
    web_export.export(Path(args.web).resolve(), kashmiri_nav.NAV, {n: (c, r) for n, (c, r) in cams.items()},
                      skip=('flake',), no_bake=('leaf',),
                      # shared CC0 texture sets from the town library (public/assets/textures/<set>/), loaded by path in
                      # the browser and tinted to this palette: (set, metres per repeat)
                      textures={'walnut': ('carved-wood', 0.8), 'walnut_light': ('carved-wood', 0.8),
                                'walnut_dark': ('timber-dark', 0.8), 'plaster': ('plaster-clay', 1.6),
                                **{f'plank{i}': ('floor-walnut', 1.2) for i in range(3)},
                                **{f'stone{i}': ('rock-surface', 1.0) for i in range(4)}, 'snow': ('snow', 2.5)},
                      # snow_drift (banks, caps) stays plain: the library snow's crack lines streaked the smooth mounds
                      # background trees, switchable so the town can use its shared vegetation instead (4 Dec 2026)
                      extra={'ownTrees': {'instances': ['deodar0', 'deodar1', 'deodar2'],
                                          'note': 'temporary backdrop deodars; the town turns these off and places shared vegetation'}},
                      bake={'size': args.bake_size, 'samples': args.bake_samples,
                            # lightmap detail: little for the big snow fields and roofs, more where people look closely
                            'weights': {'snow_drift': 1.0, 'snow': 0.12, 'roof__': 0.5, 'carpet': 1.6, 'crimson': 1.4, 'ivory': 1.4,
                                        'winter_blue': 1.4, 'plank': 1.2}} if args.bake_size else None)

blend = Path(args.blend).resolve()
blend.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(blend))
out = Path(args.out).resolve()
out.mkdir(parents=True, exist_ok=True)
for name in filter(None, args.views.split(',')):
    cam, (w, h) = cams[name]
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = w, h, args.scale
    for o in scene.collection.objects:  # no falling snow in the plan view
        if o.name.startswith('flake'):
            o.hide_render = name == 'plan'
        if o.name.startswith(('ceil', 'roof')):
            o.hide_render = name == 'plan'
    scene.render.filepath = str(out / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', scene.render.filepath, flush=True)
