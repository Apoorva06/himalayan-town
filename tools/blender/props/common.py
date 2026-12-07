"""Small helpers shared by the prop builders (tools/blender/props/*.py).

Props are built in their own local frame (metres, +Y towards the user/player, Z up) and then placed with
`place(objects, at, rz)`, which bakes the transform into each object so no parenting is needed (venue scripts
move objects around after building, e.g. the Kashmiri hall offset).

Colours follow the venue palette; materials are passed in by the venue so props share its draw calls, and
only image materials that are unique to a prop are created here (named '<prop>_<part>').
"""
import math

import bpy
import numpy as np
from mathutils import Matrix


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def srgb_to_lin(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def rgb(hexcode):
    """RGB 0..1 from a hex colour, as numpy, for drawing textures. Images are stored as sRGB (display colour),
    so these are the plain hex values; do not convert to linear (that darkens everything)."""
    return np.array([int(hexcode[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def image_mat(name, rgba, rough=0.7, alpha=False, metal=0.0):
    """Material from a numpy RGBA array (rows bottom-up, linear values 0..1). Alpha is a hard cut-out (glTF MASK)."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    h, w = rgba.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=True)
    im.pixels.foreach_set(np.ascontiguousarray(rgba, np.float32).ravel())  # much faster than assigning a list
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


def mesh(name, verts, faces, m, uvs=None, smooth=False):
    """Mesh object from vertices and faces; uvs is an optional per-vertex (u, v) list."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.materials.append(m)
    if uvs is not None:
        layer = me.uv_layers.new()
        for loop in me.loops:
            layer.data[loop.index].uv = uvs[loop.vertex_index]
    for p in me.polygons:
        p.use_smooth = smooth
    return link(bpy.data.objects.new(name, me))


def prism(name, outline, z0, z1, m, top=True, bottom=False, top_m=None, top_uv=None):
    """Vertical prism from a counter-clockwise outline [(x, y), ...]; returns [sides, top?]. top_m/top_uv give
    the top its own textured material: top_uv(x, y) -> (u, v)."""
    n = len(outline)
    verts = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if bottom:
        faces.append(tuple(reversed(range(n))))
    out = [mesh(name, verts, faces, m)]
    if top:
        tm = top_m or m
        uvs = [top_uv(x, y) for x, y in outline] if top_uv else None
        out.append(mesh(name + '_top', [(x, y, z1) for x, y in outline], [tuple(range(n))], tm, uvs))
    return out


def block(name, cx, cy, cz, sx, sy, sz, m):
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    v = [(cx + i * hx, cy + j * hy, cz + k * hz) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return mesh(name, v, f, m)


def sweep(name, path, radii, m, sides=6):
    """Tube along a list of 3D points with a radius per point (closed with caps). Light: sides x len(path)."""
    path = [np.array(p, float) for p in path]
    verts, faces = [], []
    for i, p in enumerate(path):
        t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        t /= np.linalg.norm(t)
        a = np.cross(t, [0, 0, 1.0]) if abs(t[2]) < 0.9 else np.cross(t, [1.0, 0, 0])
        a /= np.linalg.norm(a)
        b = np.cross(t, a)
        for k in range(sides):
            ang = 2 * math.pi * k / sides
            verts.append(tuple(p + radii[i] * (math.cos(ang) * a + math.sin(ang) * b)))
    for i in range(len(path) - 1):
        for k in range(sides):
            j = (k + 1) % sides
            faces.append((i * sides + k, i * sides + j, (i + 1) * sides + j, (i + 1) * sides + k))
    faces.append(tuple(reversed(range(sides))))
    last = (len(path) - 1) * sides
    faces.append(tuple(last + k for k in range(sides)))
    return mesh(name, verts, faces, m, smooth=True)


def place(objects, at, rz=0.0):
    """Move objects built in the prop's local frame to `at` (x, y, z), turned by rz radians about Z."""
    m = Matrix.Translation(at) @ Matrix.Rotation(rz, 4, 'Z')
    for o in objects:
        o.matrix_world = m @ o.matrix_basis  # basis is current even before a scene update (matrix_world is not)
    return objects


def lathe(name, profile, m, seg=24, smooth=True, v_repeat=1.0):
    """Turned shape from (radius, height) points about Z, with UVs: u around (0..1, seam duplicated), v along the
    profile (0..v_repeat by length). Rings with radius 0 still get a full row (harmless, keeps UVs simple)."""
    lengths = [0.0]
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        lengths.append(lengths[-1] + math.hypot(r1 - r0, z1 - z0))
    total = lengths[-1] or 1.0
    verts, uvs, faces = [], [], []
    cols = seg + 1
    for j, (r, z) in enumerate(profile):
        for i in range(cols):
            a = 2 * math.pi * i / seg
            verts.append((r * math.cos(a), r * math.sin(a), z))
            uvs.append((i / seg, lengths[j] / total * v_repeat))
    for j in range(len(profile) - 1):
        for i in range(seg):
            faces.append((j * cols + i, j * cols + i + 1, (j + 1) * cols + i + 1, (j + 1) * cols + i))
    o = mesh(name, verts, faces, m, uvs, smooth)
    o.data.validate()  # drops the zero-area faces at radius-0 rings
    return o


def noise2(shape, scale, seed=0):
    """Smooth value noise 0..1 (sum of random sines), for hammered metal, felt and wood variation."""
    h, w = shape
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    rng = np.random.default_rng(seed)
    out = np.zeros(shape)
    for k in range(6):
        f = scale * (1.7 ** k) / max(h, w)
        a, p = rng.uniform(0, 2 * math.pi, 2)
        out += np.sin((xx * math.cos(a) + yy * math.sin(a)) * f * 2 * math.pi + p) / (1.5 ** k)
    out -= out.min()
    return out / (out.max() or 1)


def join(name, objs):
    """Merge objects that share one material into a single mesh object (transforms applied); parts are removed."""
    import bmesh
    bm = bmesh.new()
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_world)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(objs[0].data.materials[0])
    for o in objs:
        bpy.data.objects.remove(o)
    return link(bpy.data.objects.new(name, me))


_protos = {}


def shared(key, build):
    """Instanced prop part: the mesh is built once (build() -> object at the local origin), and every call returns a
    new object using that same mesh, tagged o['inst'] so the exporter draws all copies as one instanced mesh."""
    if key not in _protos:
        first = build()
        _protos[key] = first.data
        first['inst'] = key
        return first
    o = link(bpy.data.objects.new(key, _protos[key]))
    o['inst'] = key
    return o
