"""Review renders of one GLB from several sides, in a simple evening light.

    python tools/blender/run.py tools/blender/render.py -- --glb model.glb --out folder [--textured]

--textured attaches the shared tiling textures from src/world/config/materials/library.json by material name,
the same way the app does, using the 1K files in public/assets/textures.
"""
import argparse
import json
import math
import os
import sys

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('--glb', required=True)
parser.add_argument('--out', required=True)
parser.add_argument('--samples', type=int, default=24)
parser.add_argument('--textured', action='store_true')
parser.add_argument('--slope', type=float, default=0.0, help='test ground falling at this gradient (0.18 = 18 %%)')
parser.add_argument('--downhill', choices=('front', 'back', 'left', 'right'), default='front')
parser.add_argument('--flat', type=float, help='ground stays level up to this distance from the centre, then falls')
parser.add_argument('--views', choices=('house', 'review', 'demo'), default='house',
                    help='review: front and back three-quarter, above, both sides and under the eaves, framed to the model')
parser.add_argument('--only-object', help='render only meshes whose name contains this (LOD1 or LOD2 in a _far file)')
parser.add_argument('--width', type=int, default=1200)
parser.add_argument('--camera', help='extra view: "name:x,y,z:tx,ty,tz:lens" (Blender axes, front is -Y)', action='append', default=[])
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _linear(hex_colour):
    def channel(v):
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(channel(int(hex_colour[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1.0,)


def attach_textures():
    """Rebuild each library material with its colour, normal and ORM textures (ORM green = roughness)."""
    library = json.load(open(os.path.join(ROOT, 'src', 'world', 'config', 'materials', 'library.json'), encoding='utf-8'))
    folder = os.path.join(ROOT, 'public', library['textureRoot'])
    size = library['textureSize']
    for spec in library['shared'].values():
        material = bpy.data.materials.get(spec['gltfName'])
        if material is None or not spec['texture']:
            continue
        nodes, links = material.node_tree.nodes, material.node_tree.links
        nodes.clear()
        out = nodes.new('ShaderNodeOutputMaterial')
        bsdf = nodes.new('ShaderNodeBsdfPrincipled')
        links.new(bsdf.outputs[0], out.inputs['Surface'])
        coords = nodes.new('ShaderNodeUVMap')
        mapping = nodes.new('ShaderNodeMapping')
        mapping.inputs['Scale'].default_value = (1 / spec['tileMetres'],) * 3
        links.new(coords.outputs['UV'], mapping.inputs['Vector'])

        def image(kind, colour_space):
            node = nodes.new('ShaderNodeTexImage')
            node.image = bpy.data.images.load(os.path.join(folder, spec['texture'], f'{spec["texture"]}_{kind}_{size}.jpg'), check_existing=True)
            node.image.colorspace_settings.name = colour_space
            links.new(mapping.outputs['Vector'], node.inputs['Vector'])
            return node

        tint = nodes.new('ShaderNodeMix')
        tint.data_type, tint.blend_type = 'RGBA', 'MULTIPLY'
        tint.inputs['Factor'].default_value = 1.0
        links.new(image('color', 'sRGB').outputs['Color'], tint.inputs['A'])
        tint.inputs['B'].default_value = tuple(c * spec.get('brightness', 1.0) for c in _linear(spec['tint'])[:3]) + (1.0,)
        links.new(tint.outputs['Result'], bsdf.inputs['Base Color'])
        split = nodes.new('ShaderNodeSeparateColor')
        links.new(image('orm', 'Non-Color').outputs['Color'], split.inputs['Color'])
        rough = nodes.new('ShaderNodeMath')
        rough.operation = 'MULTIPLY'
        rough.inputs[1].default_value = spec['roughness']
        links.new(split.outputs['Green'], rough.inputs[0])
        links.new(rough.outputs[0], bsdf.inputs['Roughness'])
        normal = nodes.new('ShaderNodeNormalMap')
        normal.inputs['Strength'].default_value = spec['normalScale']
        links.new(image('normal', 'Non-Color').outputs['Color'], normal.inputs['Color'])
        links.new(normal.outputs['Normal'], bsdf.inputs['Normal'])


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.glb))
if args.textured:
    attach_textures()
produce = bpy.data.materials.get('produce')
if produce is not None and produce.use_nodes:  # V03b: atlas x vertex colour, as in the app
    nodes, links = produce.node_tree.nodes, produce.node_tree.links
    bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    source = bsdf.inputs['Base Color'].links[0].from_socket if bsdf.inputs['Base Color'].links else None
    attribute = nodes.new('ShaderNodeVertexColor')
    attribute.layer_name = ''  # the mesh's default colour attribute (COLOR_0)
    if source is not None:
        mix = nodes.new('ShaderNodeMix')
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        links.new(source, mix.inputs['A'])
        links.new(attribute.outputs['Color'], mix.inputs['B'])
        links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
if args.only_object:
    for obj in list(bpy.context.scene.objects):
        if obj.type == 'MESH' and args.only_object not in obj.name:
            bpy.data.objects.remove(obj)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
scene.cycles.transparent_max_bounces = 64  # many overlapping cut-out cards (V03b garden) need more than the default 8
scene.render.resolution_x, scene.render.resolution_y = args.width, args.width * 3 // 4

world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
background = world.node_tree.nodes['Background']
background.inputs['Color'].default_value = (0.42, 0.5, 0.66, 1)
background.inputs['Strength'].default_value = 0.85
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.data.color, sun.data.angle = 3.6, (1.0, 0.8, 0.6), math.radians(3)
sun.rotation_euler = (math.radians(58), 0, math.radians(35))
scene.collection.objects.link(sun)

mesh = bpy.data.meshes.new('ground')
DIRECTION = {'front': (0, -1), 'back': (0, 1), 'left': (-1, 0), 'right': (1, 0)}[args.downhill]


def ground_z(x, y):
    d = x * DIRECTION[0] + y * DIRECTION[1]  # distance along the downhill direction
    if args.flat is not None:
        d = max(0.0, d - args.flat)
    return -args.slope * d - 0.01


cells = 120 if args.slope else 1
coords = [-60 + 120 * i / cells for i in range(cells + 1)]
if args.flat is not None:  # put a grid line exactly on the kink
    for sign in (-1, 1):
        coords.append(sign * args.flat)
    coords = sorted(set(round(c, 4) for c in coords))
n = len(coords)
mesh.from_pydata([(x, y, ground_z(x, y)) for y in coords for x in coords], [],
                 [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(n - 1) for i in range(n - 1)])
ground_material = bpy.data.materials.new('ground')
ground_material.use_nodes = True
ground_material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.55, 0.56, 0.6, 1)
mesh.materials.append(ground_material)
scene.collection.objects.link(bpy.data.objects.new('ground', mesh))

camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera)
scene.camera = camera

# name: (camera position, look-at point, lens mm). The front of the house faces -Y.
VIEWS = {
    '1_front_three_quarter': ((13.5, -18.2, 6.0), (0, 0, 3.3), 45),
    '2_front': ((0, -24, 3.8), (0, 0, 3.4), 52),
    '3_left_side': ((-22, -5, 5.2), (0, 0, 3.4), 48),
    '4_rear_three_quarter': ((-14, 17.5, 6.6), (0, 0, 3.3), 45),
    '5_corner_detail': ((8.0, -7.4, 2.4), (3.0, -2.4, 2.6), 50),
    '6_visitor_eye_level': ((-7.0, -13.0, 1.6), (0, -1, 3.0), 30),
}
if args.views == 'review':
    # framed to the model's bounding box (Blender Z up; the front faces -Y)
    corners = [obj.matrix_world @ Vector(c) for obj in scene.objects if obj.type == 'MESH' and obj.name != 'ground' for c in obj.bound_box]
    lo = Vector([min(c[i] for c in corners) for i in range(3)])
    hi = Vector([max(c[i] for c in corners) for i in range(3)])
    centre, size = (lo + hi) / 2, max(hi - lo)
    d = size * 1.7
    VIEWS = {
        '1_front_three_quarter': ((d * 0.62, -d * 0.82, centre.z + d * 0.28), centre, 40),
        '2_back_three_quarter': ((-d * 0.62, d * 0.82, centre.z + d * 0.3), centre, 40),
        '3_above': ((d * 0.35, -d * 0.45, hi.z + d * 0.95), centre, 40),
        '4_left': ((-d * 1.05, -d * 0.12, centre.z * 0.8), centre, 40),
        '5_right': ((d * 1.05, d * 0.12, centre.z * 0.8), centre, 40),
        '6_under_eaves': ((d * 0.32, -d * 0.48, 1.4), (centre.x, centre.y, centre.z * 1.25), 28),
    }
if args.views == 'demo':  # slope demos: framed on the part above the ground line
    corners = [obj.matrix_world @ Vector(c) for obj in scene.objects if obj.type == 'MESH' and obj.name != 'ground' for c in obj.bound_box]
    lo = Vector([min(c[i] for c in corners) for i in range(3)])
    hi = Vector([max(c[i] for c in corners) for i in range(3)])
    lo.z = 0.0
    centre, size = (lo + hi) / 2, max(hi - lo)
    d = size * 1.7
    VIEWS = {
        '1_front_three_quarter': ((centre.x + d * 0.62, centre.y - d * 0.82, centre.z + d * 0.22), centre, 40),
        '2_side': ((centre.x + (-d * 1.05 if args.downhill in ('left', 'right') else d * 1.05) * (0 if args.downhill in ('left', 'right') else 1),
                    centre.y - (d * 1.05 if args.downhill in ('left', 'right') else 0), centre.z * 0.7), centre, 40),
    }
for extra in args.camera:
    name, position, target, lens = extra.split(':')
    VIEWS[name] = (tuple(map(float, position.split(','))), tuple(map(float, target.split(','))), float(lens))
os.makedirs(args.out, exist_ok=True)
for name, (position, target, lens) in VIEWS.items():
    camera.location = position
    camera.rotation_euler = (Vector(target) - Vector(position)).to_track_quat('-Z', 'Y').to_euler()
    camera.data.lens = lens
    scene.render.filepath = os.path.abspath(os.path.join(args.out, name + '.png'))
    bpy.ops.render.render(write_still=True)
    print('rendered', name)
