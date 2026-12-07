"""Draped fabric props for the shared town library, made with Blender's cloth simulation (own work).

    python tools/blender/run.py tools/blender/export_fabrics.py
    python tools/blender/run.py tools/blender/export_fabrics.py -- --only shawl-kullu-chair

Not deformed planes: each piece is a cloth simulated under gravity with self-collision, then given real thickness
(solidify, a heavier hem), smooth shading and soft self-shadowing baked into its vertex colours (Cycles AO).
- curtain-linen-tied-{tall,short}-{left,right}: one linen panel hung from brass rings on a rod, drawn aside and
  gathered into a cord tie-back with a tassel; the folds converge to the tie-back and fall softly below it.
  The rings are pinned; the tie-back band is pulled to the outer edge while the cloth settles.
- shawl-kullu-chair: a woollen shawl laid over a chair's top rail, gathered a little, falling over the chair back.

Frames (GLB, Y up): curtains: origin on the rod's axis at the panel's centre, x along the rod, -y down, +z toward
the room; "right" gathers to +x. Shawl: origin on the rail's axis, x along the rail, +z toward the sitter.
Materials by name for the app to replace with shared ones: linen, brass, cord (curtains); shawl (the shawl).
Geometry is meshopt-compressed; each file gets an own-work entry in public/assets/assets.manifest.json.
"""
import argparse
import datetime
import json
import math
import random
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

PROJECT = Path(__file__).resolve().parents[2]
OUT = PROJECT / 'public' / 'assets' / 'models' / 'props'
MANIFEST = PROJECT / 'public' / 'assets' / 'assets.manifest.json'

ap = argparse.ArgumentParser()
ap.add_argument('--only', default='')
ap.add_argument('--frames', type=int, default=110)
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.frame_start, s.frame_end = 1, args.frames
    s.render.fps = 24
    return s


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def material(name, colour=(0.8, 0.8, 0.8)):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*colour, 1)
    return m


def grid_object(name, verts, nx, ny, uvs):
    """A quad grid (nx+1 by ny+1 points, row-major) with UVs in metres of cloth."""
    me = bpy.data.meshes.new(name)
    faces = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            uv.data[li].uv = uvs[me.loops[li].vertex_index]
    return link(bpy.data.objects.new(name, me))


def group(o, name, weights):
    g = o.vertex_groups.new(name=name)
    for i, w in weights.items():
        g.add([i], w, 'REPLACE')
    return g


def hook(o, indices, keys):
    """A hook on `indices`, its empty animated through keys = [(frame, location, scale, rot_z)]."""
    e = link(bpy.data.objects.new(o.name + '_hook', None))
    for f, loc, sc, rz in keys:
        e.location, e.scale, e.rotation_euler = loc, sc, (0, 0, rz)
        for path in ('location', 'scale', 'rotation_euler'):
            e.keyframe_insert(path, frame=f)
    m = o.modifiers.new('hook', 'HOOK')
    m.object = e
    m.vertex_indices_set(indices)
    m.falloff_type = 'NONE'
    return e


def cloth(o, pin, *, mass=0.25, tension=12, bending=0.4, shear=4, self_collide=True, quality=8):
    m = o.modifiers.new('cloth', 'CLOTH')
    st = m.settings
    st.quality, st.mass, st.air_damping = quality, mass, 1.5
    st.tension_stiffness = st.compression_stiffness = tension
    st.shear_stiffness, st.bending_stiffness = shear, bending
    st.vertex_group_mass = pin
    cs = m.collision_settings
    cs.collision_quality, cs.distance_min = 4, 0.003
    cs.use_self_collision = self_collide
    cs.self_distance_min = 0.003
    m.point_cache.frame_start, m.point_cache.frame_end = 1, args.frames
    return m


def collider(o, friction=20):
    o.modifiers.new('collision', 'COLLISION')
    o.collision.cloth_friction = friction
    o.collision.thickness_outer = 0.004
    return o


def simulate():
    s = bpy.context.scene
    for f in range(1, args.frames + 1):
        s.frame_set(f)


def freeze(o, name):
    """The object as evaluated now (simulated), as a new plain mesh object."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    n = link(bpy.data.objects.new(name, me))
    n.matrix_world = o.matrix_world.copy()
    return n


def thicken(o, thick, hem_group=None, hem_factor=2.6, keep=0.3):
    """Fewer triangles first (collapse decimation keeps the folds' shape and the UVs), then real thickness. Even offset
    is off: at sharp creases it pushes the back face out into spikes."""
    d = o.modifiers.new('fewer', 'DECIMATE')
    d.decimate_type, d.ratio = 'COLLAPSE', keep
    m = o.modifiers.new('solid', 'SOLIDIFY')
    m.thickness, m.offset, m.use_even_offset, m.use_rim = thick * (hem_factor if hem_group else 1), 0, False, True
    m.use_quality_normals = True
    if hem_group:
        m.vertex_group, m.thickness_vertex_group = hem_group, 1 / hem_factor
    n = freeze(o, o.name + '_solid')
    bpy.data.objects.remove(o)
    for p in n.data.polygons:
        p.use_smooth = True
    return n


def bake_ao(objs, distance=0.12, lift=0.5):
    """Soft self-shadowing into a colour attribute: 1 in the open, darker deep in folds (remapped to lift..1)."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device, s.cycles.samples = 'CPU', 48
    s.world = s.world or bpy.data.worlds.new('w')
    s.world.light_settings.distance = distance
    s.render.bake.target = 'VERTEX_COLORS'
    for o in objs:
        attr = o.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
        o.data.color_attributes.active_color = attr
        if not o.data.materials:
            o.data.materials.append(material('bake'))
    for o in objs:
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO')
        a = o.data.color_attributes['ao']
        for d in a.data:
            v = lift + (1 - lift) * d.color[0]
            d.color = (v, v, v, 1)


def tube(name, pts, radius, mat):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', radius, 2
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for k, p in enumerate(pts):
        sp.points[k].co = (*p, 1)
    sp.use_cyclic_u, sp.order_u = True, 3
    o = link(bpy.data.objects.new(name + '_curve', cu))
    n = freeze(o, name)
    bpy.data.objects.remove(o)
    n.data.materials.clear()
    n.data.materials.append(mat)
    for p in n.data.polygons:
        p.use_smooth = True
    return n


def mesh_from_bmesh(name, bm, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    return link(bpy.data.objects.new(name, me))


# ---------------------------------------------------------------- curtain

def pleat_amplitude(width_rod, width_cloth, pleats):
    """Amplitude of a sine heading whose length along the rod equals the flat cloth's width."""
    lo, hi = 0.0, 0.3
    for _ in range(40):
        a = (lo + hi) / 2
        n = 400
        length = sum(math.hypot(width_rod / n, a * (math.sin(2 * math.pi * pleats * (k + 1) / n) - math.sin(2 * math.pi * pleats * k / n))) for k in range(n))
        lo, hi = (a, hi) if length < width_cloth else (lo, a)
    return (lo + hi) / 2


def curtain(height, seed):
    """Blender frame: x along the rod, -y toward the room, z up; rod axis at the origin."""
    rnd = random.Random(seed)
    W_CLOTH, W_ROD, PLEATS, TIE, GATHER = 1.0, 0.56, 7, 0.6, 0.36
    top = -0.021
    nx, ny = 44, max(30, round(height / 0.026))
    amp = pleat_amplitude(W_ROD, W_CLOTH, PLEATS)
    verts, uvs = [], []
    for j in range(ny + 1):
        t = j / ny
        for i in range(nx + 1):
            u = i / nx
            verts.append(((u - 0.5) * W_ROD, -amp * math.sin(2 * math.pi * PLEATS * u) + rnd.uniform(-0.002, 0.002) * t, top - t * height))
            uvs.append((u * W_CLOTH, (1 - t) * height))
    o = grid_object('fabric', verts, nx, ny, uvs)
    row = lambda j: [j * (nx + 1) + i for i in range(nx + 1)]
    j_tie = round(TIE * ny)
    band = row(j_tie - 1) + row(j_tie) + row(j_tie + 1)  # a band the width of the cord, not a single pinched line
    pin = {i: 1.0 for i in row(0) + band}
    group(o, 'pin', pin)
    hem = {i: 1.0 for j in range(ny - 2, ny + 1) for i in row(j)}
    hem.update({j * (nx + 1) + i: 1.0 for j in range(ny + 1) for i in (0, 1, nx - 1, nx)})
    group(o, 'hem', hem)
    # draw the tie-back band to the outer edge (+x), bunching it deeper toward the room, while the cloth settles
    zt = top - TIE * height
    P = Vector((W_ROD / 2 - 0.02, -0.01, zt))
    def key(f, s):  # s: how much of the width is kept; the band also rises a little, so the cloth above it blouses
        S = Vector((s, 1 + (1 - s) * 1.1, 1))
        lift = Vector((0, -0.01 * (1 - s) / (1 - GATHER), 0.03 * (1 - s) / (1 - GATHER)))
        return (f, P - Vector((P.x * S.x, P.y * S.y, P.z * S.z)) + lift, S, 0)
    hook(o, band, [key(1, 1.0), key(45, GATHER), key(args.frames, GATHER)])
    cloth(o, 'pin', mass=0.22, tension=14, bending=2.4, shear=5, quality=10)
    wall = link(bpy.data.objects.new('wall', bpy.data.meshes.new('wall')))
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.to_mesh(wall.data); bm.free()
    wall.scale, wall.location = (3, 0.02, 4), (0, 0.1, -1.5)
    collider(wall, 5)
    simulate()
    fab = freeze(o, 'curtain')
    bpy.data.objects.remove(o)
    fab.vertex_groups.clear()
    # smooth the cloth around the tie-back only (the simulation leaves small crumples where it is gathered)
    zone = {j * (nx + 1) + i: math.exp(-((j - j_tie) / 6) ** 2) for j in range(max(0, j_tie - 14), min(ny, j_tie + 14) + 1) for i in range(nx + 1)}
    group(fab, 'tiezone', zone)
    sm = fab.modifiers.new('soften', 'SMOOTH')
    sm.factor, sm.iterations, sm.vertex_group = 0.7, 8, 'tiezone'
    soft_ = freeze(fab, 'curtain_soft')
    bpy.data.objects.remove(fab)
    fab = soft_
    fab.vertex_groups.clear()
    group(fab, 'hem', hem)
    fab = thicken(fab, 0.0026, 'hem')
    fab.name = 'curtain'
    fab.data.materials.clear(); fab.data.materials.append(material('linen', (0.85, 0.8, 0.7)))
    # rings on the rod and a cord tie-back with a tassel, fitted to the simulated bunch
    brass, cord = material('brass', (0.7, 0.5, 0.2)), material('cord', (0.45, 0.2, 0.15))
    parts = []
    for k in range(PLEATS + 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.021, minor_radius=0.0032, major_segments=14, minor_segments=6,
                                         location=((k / PLEATS - 0.5) * (W_ROD - 0.02), 0, 0), rotation=(0, math.pi / 2, 0))
        r = bpy.context.object
        r.name = f'ring{k}'
        r.data.materials.append(brass)
        parts.append(r)
    zt += 0.03  # the band was lifted
    near = [fab.matrix_world @ v.co for v in fab.data.vertices if abs(v.co.z - zt) < 0.03]
    x0, x1 = min(v.x for v in near), max(v.x for v in near)
    y0, y1 = min(v.y for v in near), max(v.y for v in near)
    cx, cy, rx, ry = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 + 0.008, (y1 - y0) / 2 + 0.008
    pts = [(cx + math.cos(a) * rx, cy + math.sin(a) * ry, zt + 0.006 * math.sin(2 * a)) for a in [2 * math.pi * k / 16 for k in range(16)]]
    parts.append(tube('tieback', pts, 0.0065, cord))
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.02, radius2=0.007, depth=0.09)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x1 + 0.006, cy, zt - 0.055))
    knot = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=7, radius=0.014)
    bmesh.ops.translate(bm, verts=knot['verts'], vec=(x1 + 0.006, cy, zt - 0.006))
    parts.append(mesh_from_bmesh('tassel', bm, cord))
    bake_ao([fab], distance=0.1, lift=0.45)
    bpy.data.objects.remove(wall)
    return [fab, *parts]


# ---------------------------------------------------------------- shawl over a chair's top rail

def shawl(seed):
    """Blender frame: x along the rail, -y toward the sitter, z up; rail axis at the origin."""
    rnd = random.Random(seed)
    W, FRONT, BACK, R = 0.5, 0.14, 0.6, 0.026
    step = 0.012
    arc = math.pi * R
    L = FRONT + arc + BACK
    nx, ny = round(W / step), round(L / step)
    verts, uvs = [], []
    for j in range(ny + 1):
        s = j / ny * L
        for i in range(nx + 1):
            x = (i / nx - 0.5) * W
            if s < FRONT:
                y, z = -R, -(FRONT - s)
            elif s < FRONT + arc:
                th = (s - FRONT) / R
                y, z = -R * math.cos(th), R * math.sin(th)
            else:
                d = s - FRONT - arc
                y, z = R + 0.004 + d * 0.12, -d
            verts.append((x, y + rnd.uniform(-0.002, 0.002), z))
            uvs.append((i / nx, j / ny))
    o = grid_object('shawl', verts, nx, ny, uvs)
    on_rail = [j * (nx + 1) + i for j in range(ny + 1) for i in range(nx + 1) if FRONT + arc * 0.25 <= j / ny * L <= FRONT + arc * 0.75]
    group(o, 'pin', {i: 1.0 for i in on_rail})
    hook(o, on_rail, [(1, (0, 0, 0), (1, 1, 1), 0), (30, (0, 0, 0), (0.8, 1, 1), 0.05), (args.frames, (0, 0, 0), (0.8, 1, 1), 0.05)])
    cloth(o, 'pin', mass=0.4, tension=10, bending=1.2, shear=5)
    rail = link(bpy.data.objects.new('rail', bpy.data.meshes.new('rail')))
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=R - 0.004, radius2=R - 0.004, depth=0.6)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y')); bm.to_mesh(rail.data); bm.free()
    back = link(bpy.data.objects.new('back', bpy.data.meshes.new('back')))
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.to_mesh(back.data); bm.free()
    back.scale, back.location = (0.46, 0.03, 0.5), (0, 0, -0.27)
    collider(rail, 40); collider(back, 20)
    simulate()
    fab = freeze(o, 'shawl')
    bpy.data.objects.remove(o)
    fab.vertex_groups.clear()
    fab = thicken(fab, 0.004)
    fab.name = 'shawl'
    fab.data.materials.clear(); fab.data.materials.append(material('shawl', (0.7, 0.65, 0.55)))
    bake_ao([fab], distance=0.08, lift=0.5)
    for c in (rail, back):
        bpy.data.objects.remove(c)
    return [fab]


def mirror_x(objs):
    for o in objs:
        o.matrix_world = Matrix.Scale(-1, 4, (1, 0, 0)) @ o.matrix_world
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(o.data); bm.free()


def join_by_material(objs):
    """One mesh per material (rings together, cord and tassel together): fewer draw calls in the browser."""
    by = {}
    for o in objs:
        by.setdefault(o.data.materials[0].name, []).append(o)
    out = []
    for name, group_ in by.items():
        if len(group_) > 1:
            bpy.ops.object.select_all(action='DESELECT')
            for o in group_:
                o.select_set(True)
            bpy.context.view_layer.objects.active = group_[0]
            bpy.ops.object.join()
        group_[0].name = name
        out.append(group_[0])
    return out


def export(pid, objs, what):
    bpy.ops.object.select_all(action='DESELECT')
    tris = 0
    for o in objs:
        o.select_set(True)
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    raw = OUT / f'{pid}.raw.glb'
    kw = dict(filepath=str(raw), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_extras=False)
    try:
        bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE')
    except TypeError:
        bpy.ops.export_scene.gltf(**kw, export_colors=True)
    glb = OUT / f'{pid}.glb'
    subprocess.run(['npx', 'gltf-transform', 'meshopt', str(raw), str(glb), '--level', 'medium'], check=True, cwd=PROJECT, shell=True, capture_output=True)
    raw.unlink()
    print(f'FABRIC {pid:32s} triangles {tris:6d}  {glb.stat().st_size / 1e3:.0f} kB', flush=True)
    return {'triangles': tris, 'what': what}


PIECES = {
    'curtain-linen-tied-tall': (lambda: curtain(1.9, 3), 'linen curtain panel, 1.9 m drop, hung from brass rings and gathered into a cord tie-back with a tassel'),
    'curtain-linen-tied-short': (lambda: curtain(1.45, 5), 'linen curtain panel, 1.45 m drop, hung from brass rings and gathered into a cord tie-back with a tassel'),
    'shawl-kullu-chair': (lambda: shawl(7), 'woollen shawl draped over a chair\'s top rail (pattern from the app: Kullu border)'),
}
only = [p for p in args.only.split(',') if p]
OUT.mkdir(parents=True, exist_ok=True)
results = {}
for pid, (build, what) in PIECES.items():
    if only and pid not in only:
        continue
    reset()
    objs = join_by_material(build())
    if pid.startswith('curtain'):
        results[pid + '-right'] = export(pid + '-right', objs, what + ' (gathered to +x)')
        mirror_x(objs)
        results[pid + '-left'] = export(pid + '-left', objs, what + ' (gathered to -x)')
    else:
        results[pid] = export(pid, objs, what)

manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
today = datetime.date.today().isoformat()
by_id = {a['id']: i for i, a in enumerate(manifest['assets'])}
for pid, r in results.items():
    entry = {
        'id': f'model-{pid}', 'file': f'models/props/{pid}.glb', 'kind': 'model', 'source': 'own-work',
        'author': 'Himalayan Town project', 'license': 'own-work',
        'addedOn': manifest['assets'][by_id[f'model-{pid}']]['addedOn'] if f'model-{pid}' in by_id else today,
        'modifications': (f'Own work: {r["what"]}. Cloth-simulated in Blender 5.2 by tools/blender/export_fabrics.py (gravity, '
                          f'self-collision, pinned rings or rail), thickened with a heavier hem, soft self-shadowing baked into '
                          f'vertex colours; no textures (the app supplies the shared linen and shawl materials by material name); '
                          f'meshopt-compressed with @gltf-transform ({r["triangles"]} triangles).'),
        'budget': 'building',
    }
    if entry['id'] in by_id:
        manifest['assets'][by_id[entry['id']]] = entry
    else:
        manifest['assets'].append(entry)
MANIFEST.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
print(f'MANIFEST {len(results)} entries written', flush=True)
