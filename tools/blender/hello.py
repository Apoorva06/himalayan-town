"""Smoke test: export a 1 m cube standing on the ground as GLB."""
import argparse
import os
import sys

import bpy

parser = argparse.ArgumentParser()
parser.add_argument('--out', required=True)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.5))
bpy.context.object.name = 'hello_cube'
material = bpy.data.materials.new('timber')
bpy.context.object.data.materials.append(material)

out = os.path.abspath(args.out)
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB')
print('exported', out)
