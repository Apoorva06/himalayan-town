"""Bakes the International café's interior lamp and fire light into light maps (v5 visual pass, 2 Dec 2026).

    python tools/blender/run.py tools/blender/bake_cafe_light.py -- --samples 128

Builds the room from src/world/config/internationalCafe.json: floor, ceiling boards, the four plastered walls, and simple
stand-ins for the furniture (so tables, chairs, the counter and the piano cast soft shadows). Lights: the seven pendant lamps
(warm white, about 3500 K, pointing down, a little light up onto the ceiling) and the bukhari fire (orange, low).
Only the café's own lamps and fire are baked, never the sky: they are lit the same way at dusk, twilight and night, so the
baked part always matches; the sky part stays live in the app and follows the town's lighting.

Writes public/assets/textures/cafe-international/cafe-{floor,walls,ceiling}_light.jpg (sRGB, one shared scale, so the three
surfaces match) and cafe-light.json (the scale and settings). The texture coordinates are the same formulas as
addLightMapUv() in src/world/buildings/internationalCafe/build.ts: floor and ceiling from above, walls unrolled N, E, S, W.
Coordinates: café-local x east, z south, y up (Blender X = x, Y = -z, Z = y).
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CONFIG = os.path.join(ROOT, 'src', 'world', 'config', 'internationalCafe.json')
OUT = os.path.join(ROOT, 'public', 'assets', 'textures', 'cafe-international')

ap = argparse.ArgumentParser()
ap.add_argument('--samples', type=int, default=128)
ap.add_argument('--floor', type=int, default=1024)
ap.add_argument('--walls', type=int, default=2048)
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

D = json.load(open(CONFIG, encoding='utf-8'))
IW, ID, WH = D['interior']['w'], D['interior']['d'], D['heights']['wall']
XI, ZI, P = IW / 2, ID / 2, 2 * (IW + ID)
place = lambda u, v: (u - XI, v - ZI)


def B(x, y, z):
    """café-local (x east, y up, z south) -> Blender (X, Y, Z)."""
    return (x, -z, y)


def material(name, rgb):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = 0.9
    return m


def mesh(name, verts, faces, mat, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([B(*v) for v in verts], [], faces)
    if uvs is not None:
        layer = me.uv_layers.new(name='UVMap')
        for poly in me.polygons:
            for li in poly.loop_indices:
                layer.data[li].uv = uvs[me.loops[li].vertex_index]
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def box(name, x0, y0, z0, x1, y1, z1, mat, ry=0.0, cx=0.0, cz=0.0):
    """Axis box in café-local coordinates, optionally turned by ry about (cx, cz) the way the app's k.at() turns pieces."""
    c, s = math.cos(ry), math.sin(ry)
    def t(x, z):
        return (cx + x * c + z * s, cz - x * s + z * c)
    pts = []
    for y in (y0, y1):
        for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1)):
            tx, tz = t(x, z)
            pts.append((tx, y, tz))
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return mesh(name, pts, faces, mat)


def cylinder(name, x, y0, z, r, h, mat, n=16):
    pts = [(x + r * math.cos(2 * math.pi * i / n), y, z + r * math.sin(2 * math.pi * i / n)) for y in (y0, y0 + h) for i in range(n)]
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return mesh(name, pts, faces, mat)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
world = bpy.data.worlds.new('dark')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0  # no sky: only the café's own light
scene.world = world

floor_m = material('floor', (0.22, 0.17, 0.13))
wall_m = material('plaster', (0.78, 0.74, 0.66))
ceil_m = material('ceiling', (0.72, 0.68, 0.6))
wood_m = material('wood', (0.32, 0.24, 0.18))
fabric_m = material('fabric', (0.45, 0.43, 0.38))
iron_m = material('iron', (0.05, 0.05, 0.05))

# the three baked surfaces, with the app's uv1 formulas
y_floor = 0.04
floor = mesh('bake_floor', [(-XI, y_floor, -ZI), (XI, y_floor, -ZI), (XI, y_floor, ZI), (-XI, y_floor, ZI)], [(0, 3, 2, 1)], floor_m,
             uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
ceiling = mesh('bake_ceiling', [(-XI, WH, -ZI), (XI, WH, -ZI), (XI, WH, ZI), (-XI, WH, ZI)], [(0, 1, 2, 3)], ceil_m,
               uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
inset = 0.035  # the plaster lining sits just inside the wall face
walls = []
runs = [  # (start, end) along the room perimeter, and the s offset where each wall starts on the strip
    ((-XI, -ZI + inset), (XI, -ZI + inset), 0.0, 'N'),
    ((XI - inset, -ZI), (XI - inset, ZI), IW, 'E'),
    ((XI, ZI - inset), (-XI, ZI - inset), IW + ID, 'S'),
    ((-XI + inset, ZI), (-XI + inset, -ZI), 2 * IW + ID, 'W'),
]
for (ax, az), (bx, bz), s0, name in runs:
    length = math.hypot(bx - ax, bz - az)
    verts = [(ax, 0, az), (bx, 0, bz), (bx, WH, bz), (ax, WH, az)]
    uvs = [(s0 / P, 0), ((s0 + length) / P, 0), ((s0 + length) / P, 1), (s0 / P, 1)]
    walls.append(mesh(f'bake_wall_{name}', verts, [(0, 1, 2, 3)], wall_m, uvs=uvs))

# furniture stand-ins (they shade the floor and walls; they are not baked themselves)
for f in D['fixed']:
    x0, z0 = place(f['x'], f['z'])
    x1, z1 = x0 + f['w'], z0 + f['d']
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    n = f['name']
    if n == 'bukhari':
        cylinder('stove', cx, 0, cz, 0.3, 1.1, iron_m)
        cylinder('flue', cx, 1.1, cz, 0.075, WH - 1.1, iron_m, 8)
    elif n == 'piano':
        box('piano', x0, 0, z0, x1, 1.3, z1, wood_m)
    elif n == 'bookshelves':
        box('books', x0, 0, z0, x1, 2.2, z1, wood_m)
    elif n == 'chai counter':
        box('counter', x0, 0, z0, x1, 1.05, z1, wood_m)
    elif n == 'stove shelves':
        box('shelves', x0, 0, z0, x1, 0.95, z1, wood_m)
        for y in (1.45, 1.95):
            box('shelf', x0, y - 0.02, z0, x1, y + 0.02, z0 + 0.26, wood_m)
    elif n == 'cup wall':
        for y in (1.2, 1.55, 1.9):
            box('cups', x0, y - 0.02, z0, x1, y + 0.1, z1, wood_m)
    elif n == 'stream-bay table':
        box('bay_top', x0, 0.6, z0, x1, 0.65, z1, wood_m)
        for dz in (z0 + 0.2, z1 - 0.2):
            box('bay_leg', cx - 0.19, 0, dz - 0.03, cx + 0.19, 0.6, dz + 0.03, wood_m)
    elif 'table' in n:
        cylinder('top', cx, 0.715, cz, f['w'] / 2, 0.05, wood_m, 20)
        cylinder('stem', cx, 0, cz, 0.05, 0.72, wood_m, 8)
        cylinder('foot', cx, 0, cz, f['w'] * 0.3, 0.05, wood_m, 12)
for s in D['seats']:
    x, z = place(s['x'], s['z'])
    ry = s['facing']
    if s['kind'] == 'armchair':
        box('armchair', -0.37, 0, -0.36, 0.37, 0.85, 0.36, fabric_m, ry, x, z)
    elif s['kind'] == 'stool':
        cylinder('stool', x, 0.42, z, 0.19, 0.05, wood_m, 12)
    else:
        box('seat', -0.21, 0.42, -0.21, 0.21, 0.47, 0.21, wood_m, ry, x, z)
        box('back', -0.21, 0.5, -0.22, 0.21, 0.95, -0.18, wood_m, ry, x, z)

# lights: seven pendants (down, warm white) with a little light up onto the ceiling, and the bukhari fire
WARM_WHITE = (1.0, 0.89, 0.78)  # about 3500 K: warm but natural (not orange)
for i, (u, v) in enumerate(D['pendants']):
    x, z = place(u, v)
    spot = bpy.data.lights.new(f'pendant{i}', 'SPOT')
    spot.energy, spot.color, spot.spot_size, spot.spot_blend, spot.shadow_soft_size = 60, WARM_WHITE, math.radians(130), 0.6, 0.12
    ob = bpy.data.objects.new(f'pendant{i}', spot)
    ob.location = B(x, 2.2, z)  # spot lights point down -Z by default
    scene.collection.objects.link(ob)
    up = bpy.data.lights.new(f'pendant_up{i}', 'POINT')
    up.energy, up.color, up.shadow_soft_size = 6, WARM_WHITE, 0.15
    ob = bpy.data.objects.new(f'pendant_up{i}', up)
    ob.location = B(x, 2.45, z)
    scene.collection.objects.link(ob)
stove = next(f for f in D['fixed'] if f['name'] == 'bukhari')
sx, sz = place(stove['x'] + stove['w'] / 2, stove['z'] + stove['d'] / 2)
fire = bpy.data.lights.new('fire', 'POINT')
fire.energy, fire.color, fire.shadow_soft_size = 35, (1.0, 0.55, 0.25), 0.2
ob = bpy.data.objects.new('fire', fire)
ob.location = B(sx, 0.45, sz + 0.36)  # in front of the stove door (the app's fire glow is on the south face)
scene.collection.objects.link(ob)

scene.render.engine = 'CYCLES'
scene.cycles.samples = args.samples
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 4
scene.render.bake.margin = 6


def bake(objs, w, h, name):
    image = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True)
    image.generated_color = (0, 0, 0, 0)
    mats = {s.material for o in objs for s in o.material_slots}
    nodes = []
    for m in mats:
        node = m.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        m.node_tree.nodes.active = node
        nodes.append((m, node))
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    started = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=True)
    px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)[..., :3]
    for m, node in nodes:
        m.node_tree.nodes.remove(node)
    print(f'BAKE {name} {w}x{h} samples={args.samples} {time.time() - started:.0f}s', flush=True)
    return px


def smooth(a, sigma=1.6):
    """A small Gaussian blur against sampling noise (light here varies over tens of centimetres, texels are 1-2 cm)."""
    r = int(math.ceil(2 * sigma))
    k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * sigma * sigma))
    k /= k.sum()
    for axis in (0, 1):
        a = sum(np.roll(a, s, axis=axis) * w for s, w in zip(range(-r, r + 1), k))
    return a


def srgb(v):
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(np.maximum(v, 0), 1 / 2.4) - 0.055)


maps = {
    'floor': smooth(bake([floor], args.floor, args.floor, 'floor')),
    'walls': smooth(bake(walls, args.walls, args.walls // 8, 'walls')),
    'ceiling': smooth(bake([ceiling], args.floor // 2, args.floor // 2, 'ceiling')),
}
lit = np.concatenate([m.reshape(-1, 3) for m in maps.values()])
scale = float(np.percentile(lit[lit.sum(-1) > 0], 99.5)) or 1.0
os.makedirs(OUT, exist_ok=True)
for name, light in maps.items():
    h, w = light.shape[:2]
    enc = srgb(np.clip(light / scale, 0, 1))
    img = bpy.data.images.new(f'{name}_8bit', w, h, alpha=False)
    img.colorspace_settings.name = 'Non-Color'  # values are already sRGB-encoded above; the app decodes them as sRGB
    img.pixels = np.dstack([enc, np.ones((h, w))]).astype(np.float32).ravel()
    img.filepath_raw = os.path.join(OUT, f'cafe-{name}_light.jpg')
    img.file_format = 'JPEG'  # the asset audit reads PNG, JPEG or KTX2; light varies smoothly, so JPEG suits it
    bpy.context.scene.render.image_settings.quality = 92
    img.save()
    print(f'wrote {img.filepath_raw} mean={float(enc.mean()):.3f}', flush=True)
meta = {'scale': round(scale, 5), 'samples': args.samples, 'encoding': 'sRGB, divided by scale',
        'lights': {'pendants': {'count': len(D['pendants']), 'spotW': 60, 'upW': 6, 'colour': WARM_WHITE}, 'fire': {'W': 35, 'colour': [1.0, 0.55, 0.25]}},
        'uv': 'floor/ceiling: ((x + IW/2)/IW, (z + ID/2)/ID); walls: perimeter N, E, S, W / (2(IW+ID)), y / wall height'}
json.dump(meta, open(os.path.join(ROOT, 'assets-src', 'cafe-light.json'), 'w'), indent=1)
print('scale', scale)
