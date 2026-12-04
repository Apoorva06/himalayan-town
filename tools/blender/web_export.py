"""Reusable browser export for procedural Blender buildings: writes venue.glb, venue.json and lightmap.webp.

Call export() from a building script after the scene is built. It
- turns curves and modifiers into triangles, using lighter bevels than the Blender stills,
- merges everything by (zone, material) so the browser needs few draw calls,
- keeps objects tagged o['inst'] = key as ONE shared mesh plus a list of placements (the viewer instances them),
- keeps only what glTF can carry: flat colours, image textures, metal, roughness and glow
  (Blender's procedural noise and bump do NOT survive, so they are removed on purpose, not silently lost),
- optionally bakes the lighting (lamps, glowing windows, sky, moon, shadows, bounce light) with Cycles into one
  lightmap atlas, so the browser shows it without computing it every frame,
- compresses the GLB with meshopt (gltf-transform, already a project dev dependency),
- writes lights, camera viewpoints, placements and the walking data into venue.json.

Zones come from the object name: 'ceil*' and 'roof*' can be hidden by the viewer, 'ridge*'/'cap*' are far scenery
(never baked); objects tagged o['live'] = True go to 'live' (never baked: parts far smaller than a lightmap pixel,
such as santoor bridges, which would pick up dark gaps); the rest is 'main'. Not baked either: glowing materials
and those whose names start with no_bake.
Coordinates in venue.json use glTF axes: (x, up, -blender_y). Walking data stays in Blender's ground plane (x, y).
"""
import json
import math
import os
import subprocess
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

PROJECT = Path(__file__).resolve().parents[2]
TO_GL = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))  # Blender Z-up -> glTF Y-up


def gl(v):
    return [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]


def web_material(m, cache):
    if m.name in cache:
        return cache[m.name]
    c = m.copy()
    c.name = 'web_' + m.name
    nt = c.node_tree
    bsdf = nt.nodes['Principled BSDF']
    for socket in ('Base Color', 'Normal'):
        for link in list(bsdf.inputs[socket].links):
            if link.from_node.type != 'TEX_IMAGE':
                nt.links.remove(link)
    cache[m.name] = c
    return c


def glows(m):
    return m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value > 0.5


def zone_of(name):
    for prefix, zone in (('ceil', 'ceil'), ('roof', 'roof'), ('ridge', 'far'), ('cap', 'far')):
        if name.startswith(prefix):
            return zone
    return 'main'


def check_clearances(groups, volumes):
    """Fail if any real triangle enters a volume that must stay clear (doorways, ramps, routes).

    The walking data is written by hand, so this is what ties it to the actual model.
    """
    from mathutils.bvhtree import BVHTree
    quads = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    failures = []
    for v in volumes:
        lo = np.array([v['x0'], v['y0'], v['z0']])
        hi = np.array([v['x1'], v['y1'], v['z1']])
        corners = [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
        volume = BVHTree.FromPolygons(corners, quads)
        for (_, material), parts in groups.items():
            tris = np.vstack([p[0] for p in parts]).reshape(-1, 3, 3)
            tris = tris[((tris.max(1) > lo) & (tris.min(1) < hi)).all(1)]
            if not len(tris):
                continue
            inside = ((tris > lo) & (tris < hi)).all(2).any(1).sum()
            tree = BVHTree.FromPolygons(tris.reshape(-1, 3).tolist(), np.arange(len(tris) * 3).reshape(-1, 3).tolist())
            if inside or tree.overlap(volume):
                failures.append(f"{v['name']}: {material}")
        print(f"CLEARANCE {v['name']}: {'BLOCKED' if any(f.startswith(v['name'] + ':') for f in failures) else 'clear'}")
    if failures:
        raise RuntimeError('geometry blocks a required space -> ' + '; '.join(failures))


def triangles_of(o, deps):
    """World-space triangle corners (positions, normals, first UV) of one object, or None."""
    ev = o.evaluated_get(deps)
    me = ev.to_mesh()
    if me is None:
        return None
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if not n or not o.material_slots:
        ev.to_mesh_clear()
        return None
    loops = np.empty(n * 3, np.int32)
    me.loop_triangles.foreach_get('loops', loops)
    vidx = np.empty(n * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', vidx)
    tri_mat = np.empty(n, np.int32)
    me.loop_triangles.foreach_get('material_index', tri_mat)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    mw = np.array(ev.matrix_world, np.float64)
    pos = co.reshape(-1, 3)[vidx] @ mw[:3, :3].T + mw[:3, 3]
    normals = np.empty(len(me.loops) * 3, np.float32)
    me.corner_normals.foreach_get('vector', normals)
    nrm = normals.reshape(-1, 3)[loops] @ np.linalg.inv(mw[:3, :3])
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
    uv = np.zeros((n * 3, 2), np.float32)
    if me.uv_layers:
        raw = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers[0].uv.foreach_get('vector', raw)
        uv = raw.reshape(-1, 2)[loops]
    if np.linalg.det(mw[:3, :3]) < 0:  # mirrored object: keep faces pointing outwards
        order = np.arange(n * 3).reshape(-1, 3)[:, ::-1].ravel()
        pos, nrm, uv = pos[order], nrm[order], uv[order]
    mats = [s.material.name for s in o.material_slots]
    ev.to_mesh_clear()
    out = []
    for i, name in enumerate(mats):
        keep = np.repeat(tri_mat == i, 3)
        if keep.any():
            out.append((name, pos[keep].astype(np.float32), nrm[keep].astype(np.float32), uv[keep]))
    return out


def merged_mesh(name, parts, material, textured):
    data = np.hstack([np.vstack([p[i] for p in parts]) for i in range(3)])
    unique, index = np.unique(np.round(data, 4), axis=0, return_inverse=True)
    faces = index.reshape(-1, 3)
    # drop zero-area triangles (tips of turned shapes) and duplicates: Blender crashes on them
    faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]
    faces = faces[np.sort(np.unique(np.sort(faces, axis=1), axis=0, return_index=True)[1])]
    me = bpy.data.meshes.new(name)
    me.from_pydata(unique[:, :3].tolist(), [], faces.tolist())
    me.materials.append(material)
    if me.validate() or len(me.polygons) != len(faces):
        raise RuntimeError(f'invalid geometry while merging {name}')
    me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    me.normals_split_custom_set_from_vertices(unique[:, 3:6].tolist())
    layer = me.uv_layers.new(name='uv0')
    if textured:
        corner_vert = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', corner_vert)
        layer.uv.foreach_set('vector', unique[corner_vert, 6:8].astype(np.float32).ravel())
    return me, len(faces)


def weight_of(name, weights):
    """Share of the lightmap for a merged mesh, from the first matching name fragment (1 = even density)."""
    return next((w for key, w in weights.items() if key in name), 1.0)


def smooth_lightmap(light, covered, sigma=1.0):
    """Light noise removal: a small Gaussian average over baked texels only (normalised convolution),
    so empty atlas space never darkens island edges. Islands are packed apart, so they barely mix."""
    radius = int(math.ceil(2 * sigma))
    k = np.exp(-np.arange(-radius, radius + 1) ** 2 / (2 * sigma * sigma))

    def blur(a):
        for axis in (0, 1):
            a = sum(np.roll(a, s, axis=axis) * w for s, w in zip(range(-radius, radius + 1), k))
        return a
    weight = covered.astype(np.float32)
    total = blur(light * weight[..., None])
    norm = blur(weight[..., None])
    return np.where(covered[..., None], total / np.maximum(norm, 1e-6), light)


def bake_lightmap(targets, hide, size, samples, out, weights=None):
    """Cycles bake of diffuse light (direct + indirect, without surface colour) into one shared atlas.
    weights: {name fragment: factor} gives some meshes more (>1) or less (<1) lightmap detail per metre."""
    scene = bpy.context.scene
    started = time.time()
    hidden = [(o, o.hide_render) for o in hide]
    for o, _ in hidden:
        o.hide_render = True
    # one lightmap UV space for every target object
    for o in targets:
        o.data.uv_layers.active = o.data.uv_layers.new(name='lightmap')
    bpy.ops.object.select_all(action='DESELECT')
    for o in targets:
        o.select_set(True)
    bpy.context.view_layer.objects.active = targets[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()  # same texel density everywhere first ...
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in targets:  # ... then more for close-up surfaces, less for big plain ones (snow fields)
        w = weight_of(o.name, weights or {})
        if w != 1.0:
            layer = o.data.uv_layers['lightmap']
            uv = np.empty(len(layer.uv) * 2, np.float32)
            layer.uv.foreach_get('vector', uv)
            layer.uv.foreach_set('vector', uv * w)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    # margin as an exact fraction of the atlas: the default ('SCALED') multiplies it by the island scale, and with
    # thousands of small trim pieces the gaps then swallowed most of the atlas
    bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=3.0 / size, rotate=True, scale=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    # run headless, pack_islands may leave the layout in a small corner: stretch it (uniformly) to fill the atlas
    layers = [o.data.uv_layers['lightmap'] for o in targets]
    arrays = []
    for layer in layers:
        a = np.empty(len(layer.uv) * 2, np.float32)
        layer.uv.foreach_get('vector', a)
        arrays.append(a.reshape(-1, 2))
    lo = np.min([a.min(0) for a in arrays], axis=0)
    extent = float(np.max([a.max(0) for a in arrays], axis=0).__sub__(lo).max())
    fill = (1 - 2.0 / size) / extent
    print(f'LIGHTMAP packed extent={extent:.3f} -> stretched x{fill:.2f}', flush=True)
    for layer, a in zip(layers, arrays):
        layer.uv.foreach_set('vector', ((a - lo) * fill + 1.0 / size).ravel())
    density = []  # lightmap pixels per metre, to report
    for o in targets:
        me = o.data
        me.calc_loop_triangles()
        uvs = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers['lightmap'].uv.foreach_get('vector', uvs)
        uvs = uvs.reshape(-1, 2)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        loops = np.empty(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get('loops', loops)
        verts = np.empty(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get('vertices', verts)
        p, t = co[verts].reshape(-1, 3, 3), uvs[loops].reshape(-1, 3, 2)
        area = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1).sum() / 2
        e1, e2 = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
        uv_area = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2
        density.append((size * math.sqrt(uv_area / max(area, 1e-9)), area, o.name, uv_area))
    print(f'LIGHTMAP atlas used by surfaces={sum(d[3] for d in density):.2f}', flush=True)
    if os.environ.get('LIGHTMAP_DEBUG'):
        for o in targets:
            a = np.empty(len(o.data.uv_layers['lightmap'].uv) * 2, np.float32)
            o.data.uv_layers['lightmap'].uv.foreach_get('vector', a)
            a = a.reshape(-1, 2)
            print(f'LMDEBUG {o.name} uv_bbox={np.ptp(a, 0).round(3)} verts={len(a)}', flush=True)
    print('LIGHTMAP px/m ' + ', '.join(f'{n} {d:.0f}' for d, a, n, _ in sorted(density, key=lambda x: -x[1])[:16]), flush=True)
    image = bpy.data.images.new('lightmap', size, size, alpha=True, float_buffer=True)
    image.generated_color = (0, 0, 0, 0)  # unbaked texels keep alpha 0, so smoothing can skip them
    nodes = []
    for m in {s.material for o in targets for s in o.material_slots}:
        node = m.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        m.node_tree.nodes.active = node
        nodes.append((m, node))
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 4
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, use_clear=True)
    baked = np.array(image.pixels[:], np.float32).reshape(size, size, 4)
    covered = baked[..., 3] > 0.5
    if covered.mean() > 0.995:  # alpha not written by this Blender version: fall back to "received any light"
        covered = baked[..., :3].sum(-1) > 0
    print(f'LIGHTMAP covered={covered.mean():.2f}', flush=True)
    light = smooth_lightmap(baked[..., :3], covered)
    # 8-bit storage: divide by a scale, then a gamma curve so dark corners keep detail; the viewer undoes both
    lit = light[light.sum(-1) > 0]
    scale = (float(np.percentile(lit, 99.7)) if lit.size else 0.0) or 1.0
    enc = np.clip(light / scale, 0, 1) ** (1 / 2.2)
    out_img = bpy.data.images.new('lightmap_8bit', size, size, alpha=False)
    out_img.colorspace_settings.name = 'Non-Color'
    out_img.pixels = np.dstack([enc, np.ones((size, size))]).astype(np.float32).ravel()
    out_img.filepath_raw = str(out / 'lightmap.webp')
    out_img.file_format = 'WEBP'
    scene.render.image_settings.quality = 90
    out_img.save()
    for m, node in nodes:
        m.node_tree.nodes.remove(node)
    for o, before in hidden:
        o.hide_render = before
    print(f'BAKE {size}px samples={samples} {time.time() - started:.0f}s scale={scale:.3f}', flush=True)
    return {'file': 'lightmap.webp', 'scale': round(scale, 4), 'gamma': 2.2}


def box_uv(pos, nrm, tile):
    """World-space box projection: each triangle takes its texture from the axis its face points along, scaled to
    metres / tile, so wood grain and stone keep their real size and never stretch. Per triangle (no seams inside)."""
    face_n = nrm.reshape(-1, 3, 3).mean(1)
    axis = np.abs(face_n).argmax(1).repeat(3)
    u = np.where(axis == 0, pos[:, 1], pos[:, 0])
    v = np.where(axis == 2, pos[:, 1], pos[:, 2])
    return (np.stack([u, v], 1) / tile).astype(np.float32)


def export(out, nav, cameras, skip=(), bake=None, no_bake=(), textures=None, extra=None):
    """textures: {material name: (library texture set, tile metres)}. Those materials get box-projected UVs and the
    mapping is written to venue.json, so the viewer loads the shared set by path (public/assets/textures/<set>/)."""
    textures = textures or {}
    out.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    objects = [o for o in scene.collection.objects if o.type in {'MESH', 'CURVE', 'FONT'} and not o.name.startswith(skip)]
    for o in objects:  # lighter geometry for the browser
        if o.type == 'CURVE':
            o.data.bevel_resolution = min(o.data.bevel_resolution, 1) if o.data.bevel_depth > 0.1 else 0
        if o.type == 'FONT':
            o.data.resolution_u = 2
        for md in o.modifiers:
            if md.type == 'BEVEL':
                md.segments = 1
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()

    groups, everything, instances = {}, {}, {}
    for o in objects:
        parts = triangles_of(o, deps)
        if not parts:
            continue
        for name, pos, nrm, uv in parts:
            everything.setdefault(('all', name), []).append((pos, nrm, uv))
            if 'inst' not in o:
                groups.setdefault(('live' if o.get('live') else zone_of(o.name), name), []).append((pos, nrm, uv))
        if 'inst' in o:
            instances.setdefault(o['inst'], []).append(o)
    check_clearances(everything, nav.get('clear', []))

    cache, merged, bake_targets, triangles, counts = {}, [], [], 0, []
    for (zone, mat_name), parts in sorted(groups.items()):
        source = bpy.data.materials[mat_name]
        textured = any(n.type == 'TEX_IMAGE' for n in source.node_tree.nodes)
        base = mat_name.split('.')[0]
        if base in textures:
            parts = [(pos, nrm, box_uv(pos, nrm, textures[base][1])) for pos, nrm, _ in parts]
            textured = True
        me, n = merged_mesh(f'{zone}__{mat_name}', parts, web_material(source, cache), textured)
        o = bpy.data.objects.new(me.name, me)
        scene.collection.objects.link(o)
        merged.append(o)
        triangles += n
        counts.append((n, me.name))
        if bake and zone not in ('far', 'live') and not glows(source) and not mat_name.startswith(no_bake):
            bake_targets.append(o)

    placements, protos = {}, []
    for key, objs in sorted(instances.items()):  # one shared mesh per key, placed by matrix in the viewer
        me = objs[0].data.copy()
        me.name = f'inst__{key}'
        for i, m in enumerate(me.materials):
            me.materials[i] = web_material(m, cache)
        proto = bpy.data.objects.new(me.name, me)
        scene.collection.objects.link(proto)
        protos.append(proto)
        me.calc_loop_triangles()
        triangles += len(me.loop_triangles)
        placements[key] = [[round(x, 4) for col in (TO_GL @ o.matrix_world @ TO_GL.inverted()).transposed() for x in col] for o in objs]

    print('HEAVIEST ' + ', '.join(f'{name} {n}' for n, name in sorted(counts, reverse=True)[:14]), flush=True)
    lightmap = None
    if bake_targets:
        lightmap = bake_lightmap(bake_targets, [o for o in objects if 'inst' not in o] + [o for o in scene.collection.objects if o.name.startswith(skip)],
                                 bake['size'], bake['samples'], out, bake.get('weights'))

    bpy.ops.object.select_all(action='DESELECT')
    for o in merged + protos:
        o.select_set(True)
    raw = out / 'venue_raw.glb'
    bpy.ops.export_scene.gltf(filepath=str(raw), export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=False, export_lights=False, export_cameras=False, export_animations=False,
                              export_image_format='WEBP', export_image_quality=85)
    glb = out / 'venue.glb'
    subprocess.run(['npx', 'gltf-transform', 'meshopt', str(raw), str(glb), '--level', 'medium', '--quantize-texcoord', '14'],
                   check=True, cwd=PROJECT, shell=os.name == 'nt', capture_output=True)
    raw_mb = raw.stat().st_size / 1e6
    raw.unlink()

    lights = [{'p': gl(o.location), 'color': [round(c, 3) for c in o.data.color], 'power': round(o.data.energy, 1)}
              for o in scene.collection.objects if o.type == 'LIGHT' and o.data.type == 'POINT']
    views = {}
    for name, (cam, res) in cameras.items():
        if cam.data.type != 'PERSP':
            continue
        forward = cam.rotation_euler.to_matrix() @ Vector((0, 0, -1))
        views[name] = {'p': gl(cam.location), 'target': gl(cam.location + forward * 6), 'lens': cam.data.lens, 'aspect': res[0] / res[1]}
    size = glb.stat().st_size + ((out / 'lightmap.webp').stat().st_size if lightmap else 0)
    meta = {'triangles': triangles, 'meshes': len(merged) + len(protos), 'bytes': size, 'lights': lights, 'views': views,
            'nav': nav, 'instances': placements, 'lightmap': lightmap,
            'textures': {name: {'set': s, 'tile': tile} for name, (s, tile) in textures.items()}}
    meta.update(extra or {})  # venue-specific keys, e.g. ownTrees (switchable background trees)
    (out / 'venue.json').write_text(json.dumps(meta), encoding='utf-8')
    print(f'WEBEXPORT triangles={triangles} meshes={len(merged) + len(protos)} instanced={sum(map(len, placements.values()))} '
          f'raw_MB={raw_mb:.1f} download_MB={size / 1e6:.1f} lights={len(lights)} baked={len(bake_targets)}', flush=True)

    for o in merged + protos:  # leave the Blender scene as it was
        bpy.data.objects.remove(o)
