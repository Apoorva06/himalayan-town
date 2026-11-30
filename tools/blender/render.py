"""Review renders of one GLB from several sides, in a simple evening light.

    python tools/blender/run.py tools/blender/render.py -- --glb model.glb --out folder
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('--glb', required=True)
parser.add_argument('--out', required=True)
parser.add_argument('--samples', type=int, default=24)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.glb))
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
