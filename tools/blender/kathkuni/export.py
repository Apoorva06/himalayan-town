"""Turns builder output into Blender objects and exports a GLB.

The GLB carries world-scale UVs (kathkuni/uv.py, 1 unit = 1 m) and plain-colour materials whose names match the shared
material library (src/world/config/materials/library.json). Textures are not embedded: the app and render.py attach the
shared tiling textures by material name, so every building uses the same few textures.
"""
import os

import bpy

from .uv import mesh_uvs

# key: (material name, sRGB hex, roughness, emission strength). Six shared materials plus WINDOW_GLOW, and hay
# (approved 7th shared material, 2 Dec 2026). Hay is listed last so the atlas swatches of the other materials keep
# their places.
MATERIALS = {
    'stone': ('stone', '#8f8a80', 0.95, 0),
    'timber': ('deodar_dark', '#4a2c18', 0.8, 0),
    'carved': ('deodar_warm', '#80522f', 0.75, 0),
    'slate': ('slate', '#545b63', 0.7, 0),
    'snow': ('snow', '#eef2f7', 0.9, 0),
    'shadow': ('shadow_gap', '#1b140f', 1.0, 0),
    'glow': ('WINDOW_GLOW', '#ffb648', 0.6, 2.2),
    'hay': ('hay', '#987139', 0.95, 0),  # the tinted straw texture's average, so distant hay matches close hay
    'produce': ('produce', '#ffffff', 0.8, 0),  # V03b farm produce: colour from vertex colours (own palette)
}


def _linear(hex_colour):
    def channel(v):
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(channel(int(hex_colour[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1.0,)


PRODUCE_ATLAS = None  # set by build_all.py: the painted produce atlas (kathkuni/produce_paint.py)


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
    if key == 'produce':  # atlas x vertex colour; alpha cut-out (MASK), drawn from both sides (picture cards)
        tree = material.node_tree
        attribute = tree.nodes.new('ShaderNodeVertexColor')
        attribute.layer_name = 'Col'
        if PRODUCE_ATLAS:
            image = tree.nodes.new('ShaderNodeTexImage')
            image.image = bpy.data.images.load(PRODUCE_ATLAS, check_existing=True)
            mix = tree.nodes.new('ShaderNodeMix')
            mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
            mix.inputs['Factor'].default_value = 1.0
            tree.links.new(image.outputs['Color'], mix.inputs['A'])
            tree.links.new(attribute.outputs['Color'], mix.inputs['B'])
            tree.links.new(mix.outputs['Result'], shader.inputs['Base Color'])
            clip = tree.nodes.new('ShaderNodeMath')  # rounding the alpha exports as a glTF cut-out (MASK)
            clip.operation = 'ROUND'
            tree.links.new(image.outputs['Alpha'], clip.inputs[0])
            tree.links.new(clip.outputs[0], shader.inputs['Alpha'])
            material.use_backface_culling = False
        else:
            tree.links.new(attribute.outputs['Color'], shader.inputs['Base Color'])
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
        if key in builder.colours:
            layer = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            for i, rgb in enumerate(builder.colours[key]):
                layer.data[i].color = _linear('#%02x%02x%02x' % tuple(round(c * 255) for c in rgb))
        if key == 'hay':  # soft, rounded hay: smooth normals (every other material keeps its crisp hand-cut faces)
            mesh.shade_smooth()
        layer = mesh.uv_layers.new(name='UVMap')
        if key in getattr(builder, 'vertex_uvs', {}):  # atlas UVs given per vertex (produce)
            per_vertex = builder.vertex_uvs[key]
            for polygon in mesh.polygons:
                for loop, vertex in zip(polygon.loop_indices, polygon.vertices):
                    layer.uv[loop].vector = per_vertex[vertex]
        else:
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
