"""Builds every variant in a config.

Writes <name>_lod0.glb (detailed) and <name>_far.glb (medium LOD1 + distant LOD2, sharing one baked texture).

    python tools/blender/run.py tools/blender/build_all.py -- --config tools/blender/buildings.json --out assets-src/models/buildings

--variants also writes compressed copies under <out>/variants, only to compare file sizes.
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

from kathkuni.bake import bake_atlas, tagged_house  # noqa: E402
from kathkuni.export import export_glb  # noqa: E402
from kathkuni.house import House  # noqa: E402
from kathkuni.lod import build_distant, build_medium, export_far  # noqa: E402
from kathkuni.params import from_dict  # noqa: E402

parser = argparse.ArgumentParser()
parser.add_argument('--config', required=True)
parser.add_argument('--out', required=True)
parser.add_argument('--variants', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])

with open(args.config, encoding='utf-8') as handle:
    variants = json.load(handle)
out = os.path.abspath(args.out)
for name, data in variants.items():
    params = from_dict(data)
    builder, anchors = House(params, 0).build()
    lod0 = os.path.join(out, f'{name}_lod0.glb')
    export_glb(builder, anchors, f'{name}_lod0', lod0)
    print('built', f'{name}_lod0')

    house, tagged = tagged_house(params)
    atlas, colour, glow = bake_atlas(house, tagged, os.path.join(out, 'textures', name))
    meshes = {'LOD1': build_medium(house, tagged, atlas), 'LOD2': build_distant(house, tagged, atlas)}
    export_far(meshes, colour, glow, os.path.join(out, f'{name}_far.glb'))
    print('built', f'{name}_far', f'atlas {atlas.size}px at {atlas.ppm} texels per metre')

    if args.variants:
        folder = os.path.join(out, 'variants')
        os.makedirs(folder, exist_ok=True)
        export_far(meshes, colour, glow, os.path.join(folder, f'{name}_far_webp.glb'), export_image_format='WEBP', export_image_quality=90)
        export_far(meshes, colour, glow, os.path.join(folder, f'{name}_far_webp_draco.glb'), export_image_format='WEBP',
                   export_image_quality=90, export_draco_mesh_compression_enable=True)
        export_glb(builder, anchors, f'{name}_lod0', os.path.join(folder, f'{name}_lod0_draco.glb'),
                   export_draco_mesh_compression_enable=True)
        print('built size variants')
