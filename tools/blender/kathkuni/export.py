"""Turns builder output into Blender objects and exports a GLB.

The GLB carries world-scale UVs (kathkuni/uv.py, 1 unit = 1 m) and plain-colour materials whose names match the shared
material library (src/world/config/materials/library.json). Textures are not embedded: the app and render.py attach the
shared tiling textures by material name, so every building uses the same few textures.
"""
import os

import bpy

from .uv import mesh_uvs

# key: (material name, sRGB hex, roughness, emission strength). Six shared materials plus WINDOW_GLOW.
MATERIALS = {
    'stone': ('stone', '#8f8a80', 0.95, 0),
    'timber': ('deodar_dark', '#4a2c18', 0.8, 0),
    'carved': ('deodar_warm', '#80522f', 0.75, 0),
    'slate': ('slate', '#545b63', 0.7, 0),
    'snow': ('snow', '#eef2f7', 0.9, 0),
    'shadow': ('shadow_gap', '#1b140f', 1.0, 0),
    'glow': ('WINDOW_GLOW', '#ffb648', 0.6, 2.2),
}


def _linear(hex_colour):
    def channel(v):
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(channel(int(hex_colour[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1.0,)


def _material(key):
    name, colour, roughness, emission = MATERIALS[key]
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = _linear(colour)
    shader.inputs['Roughness'].default_value = roughness
    if emission:
        shader.inputs['Emission Color'].default_value = _linear(colour)
        shader.inputs['Emission Strength'].default_value = emission
    return material


def export_glb(builder, anchors, name, path, **options):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    root = bpy.data.objects.new(name, None)
    scene.collection.objects.link(root)
    for key in sorted(builder.parts):
        verts, faces = builder.parts[key]
        mesh = bpy.data.meshes.new(f'{name}_{key}')
        mesh.from_pydata(verts, [], faces)
        if len(mesh.polygons) != len(faces):
            raise RuntimeError(f'{key}: polygon count changed, texture coordinates would not line up')
        mesh.materials.append(_material(key))
        layer = mesh.uv_layers.new(name='UVMap')
        for polygon, uvs in zip(mesh.polygons, mesh_uvs(verts, faces, key)):
            for loop, uv in zip(polygon.loop_indices, uvs):
                layer.uv[loop].vector = uv
        mesh.update()
        obj = bpy.data.objects.new(f'{name}_{key}', mesh)
        obj.parent = root
        scene.collection.objects.link(obj)
    for anchor, position in sorted(anchors.items()):
        empty = bpy.data.objects.new(anchor, None)
        empty.location = position
        empty.parent = root
        scene.collection.objects.link(empty)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_texcoords=True, **options)
