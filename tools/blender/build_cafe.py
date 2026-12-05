"""Builds the International café shell (kathkuni/cafe.py) and exports it as one GLB with one object per part and material.

    python tools/blender/run.py tools/blender/build_cafe.py -- --out assets-src/models/buildings

Objects are named <group>_<material> (wallS_stone, roof_slate ...). Materials are plain colours whose names match the shared
material library, as for the houses; the app attaches the shared tiling textures by name.
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

import bpy  # noqa: E402
from kathkuni import export as kexport  # noqa: E402
from kathkuni.cafe import Cafe  # noqa: E402
from kathkuni.params import from_dict  # noqa: E402
from kathkuni.uv import mesh_uvs  # noqa: E402

# the café's own material keys, next to the six shared ones
kexport.MATERIALS.update({
    'glass': ('window_pane', '#ffd9a0', 0.1, 0),
    'glow_dim': ('WINDOW_GLOW_DIM', '#d88a3a', 0.6, 0.9),
})

PARAMS = {
    'seed': 11, 'width': 12.0, 'depth': 9.0, 'plinth': 0.3, 'lower_height': 2.6, 'upper_height': 1.7,
    'gallery_sides': ['front'], 'gallery_reach': 0.85, 'bay_width': 1.5, 'pitch': 32.0, 'roof_gable_overhang': 0.55,
    'roof_eave_overhang': 0.55, 'door_position': 0.36,
}

parser = argparse.ArgumentParser()
parser.add_argument('--out', required=True)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])

groups, anchors = Cafe(from_dict(PARAMS), 0).build()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
root = bpy.data.objects.new('cafe_international', None)
scene.collection.objects.link(root)
materials = {}
triangles = 0
for group in sorted(groups):
    for key in sorted(groups[group].parts):
        verts, faces = groups[group].parts[key]
        mesh = bpy.data.meshes.new(f'{group}_{key}')
        mesh.from_pydata(verts, [], faces)
        if len(mesh.polygons) != len(faces):
            raise RuntimeError(f'{group}/{key}: polygon count changed')
        if key not in materials:
            materials[key] = kexport._material(key)
        mesh.materials.append(materials[key])
        layer = mesh.uv_layers.new(name='UVMap')
        for polygon, uvs in zip(mesh.polygons, mesh_uvs(verts, faces, key)):
            for loop, uv in zip(polygon.loop_indices, uvs):
                layer.uv[loop].vector = uv
        mesh.update()
        triangles += sum(len(f) - 2 for f in faces)
        obj = bpy.data.objects.new(f'{group}_{key}', mesh)
        obj.parent = root
        scene.collection.objects.link(obj)
for name, position in sorted(anchors.items()):
    empty = bpy.data.objects.new(name, None)
    empty.location = position
    empty.parent = root
    scene.collection.objects.link(empty)
os.makedirs(os.path.abspath(args.out), exist_ok=True)
path = os.path.join(os.path.abspath(args.out), 'cafe_international_lod0.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_texcoords=True)
print('built', path, f'{triangles} triangles', f'{len(anchors)} anchors')
