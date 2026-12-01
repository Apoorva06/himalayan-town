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
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 1200, 900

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
mesh.from_pydata([(-60, -60, -0.01), (60, -60, -0.01), (60, 60, -0.01), (-60, 60, -0.01)], [], [(0, 1, 2, 3)])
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
os.makedirs(args.out, exist_ok=True)
for name, (position, target, lens) in VIEWS.items():
    camera.location = position
    camera.rotation_euler = (Vector(target) - Vector(position)).to_track_quat('-Z', 'Y').to_euler()
    camera.data.lens = lens
    scene.render.filepath = os.path.abspath(os.path.join(args.out, name + '.png'))
    bpy.ops.render.render(write_still=True)
    print('rendered', name)
