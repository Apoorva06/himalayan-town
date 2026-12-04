"""Export the Kashmiri venue's reusable props to the shared town library (public/assets/models/props/).

    python tools/blender/run.py tools/blender/export_props.py
    python tools/blender/run.py tools/blender/export_props.py -- --only santoor,samovar-kashmiri

Each prop is built alone from tools/blender/props/ (the same code the venue uses), exported as GLB with WebP
textures, meshopt-compressed with gltf-transform, and given an own-work entry in public/assets/assets.manifest.json
(other entries are left untouched). Then run: python tools/audit/library_catalogue.py

Plain wood, gold and ivory parts get simple materials named like the venue's (walnut, walnut_dark, walnut_light,
antique_gold, ivory): an app can attach the shared CC0 texture sets by material name. Drawn details (inlay,
engraving, embroidery, bark) are baked into each prop's own textures. Origin: the floor (or table top) under the
prop's centre; Z up in Blender, Y up in the GLB.
"""
import argparse
import datetime
import json
import math
import subprocess
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
from props.common import srgb_to_lin, rgb  # noqa: E402

PROJECT = Path(__file__).resolve().parents[2]
OUT = PROJECT / 'public' / 'assets' / 'models' / 'props'
MANIFEST = PROJECT / 'public' / 'assets' / 'assets.manifest.json'

ap = argparse.ArgumentParser()
ap.add_argument('--only', default='', help='comma-separated prop ids')
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

bpy.ops.wm.read_factory_settings(use_empty=True)


def plain(name, hexcode, rough, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb_to_lin(rgb(hexcode)), 1.0)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


WALNUT, WALNUT_D, WALNUT_L = plain('walnut', '5a3620', 0.5), plain('walnut_dark', '33190d', 0.55), plain('walnut_light', '8a5a33', 0.45)
GOLD, IVORY = plain('antique_gold', 'b08a3e', 0.35, 0.9), plain('ivory', 'e9ddc3', 0.8)

import props.chinar as chinar  # noqa: E402
import props.kahwa as kahwa  # noqa: E402
import props.samovar as samovar  # noqa: E402
import props.santoor as santoor  # noqa: E402
import props.textiles as textiles  # noqa: E402
import props.walnut_table as walnut_table  # noqa: E402

KM = kahwa.materials()
PROPS = {  # id: (source module, what it is, budget, build)
    'santoor': ('santoor.py', 'Kashmiri santoor on its low stand, 100 strings, ivory bridges, two walnut mallets', 'building',
                lambda: santoor.build({'body': WALNUT_D, 'stand': WALNUT, 'inlay': GOLD, 'bone': IVORY, 'mallet': WALNUT_L}, (0, 0, 0), 0.0)),
    'samovar-kashmiri': ('samovar.py', 'engraved copper Kashmiri samovar (chinar-leaf cartouches, brass tap and handles) on its drip tray', 'building',
                         lambda: samovar.build(samovar.materials(KM), (0, 0, 0))),
    'kahwa-service': ('kahwa.py', 'engraved copper tray with a Kashmiri kettle and three cups (khos) of saffron kahwa', 'building',
                      lambda: kahwa.service(KM, (0, 0, 0), cups=3, seed=1)),
    'kahwa-cup': ('kahwa.py', 'single copper cup (khos) of kahwa, 8 cm', 'building', lambda: kahwa.cup(KM, (0, 0, 0))),
    'table-walnut-carved': ('walnut_table.py', 'low carved walnut table: scalloped octagonal top with a chinar medallion, fretwork base', 'building',
                            lambda: walnut_table.build(dict(walnut_table.materials(), edge=WALNUT_D), (0, 0, 0))),
    'bolster-crewel-ivory': ('textiles.py', 'embroidered bolster (crewel on ivory), 0.78 m', 'building',
                             lambda: textiles.bolster('crewel_ivory', (0, 0, 0.13), 0.78, 0.13)),
    'tree-chinar': ('chinar.py', 'winter chinar (plane) tree: buttressed trunk, plane bark, bare crown of twig cards, a few red leaves', 'landmark-detailed',
                    lambda: chinar.build(chinar.materials(), (0, 0, 0), seed=3)[0]),
}
for style in textiles.CUSHION_STYLES:
    PROPS[f'cushion-{style.replace("_", "-")}'] = (
        'textiles.py', f'round embroidered floor cushion ({style.replace("_", " ")}), 0.54 m', 'building',
        lambda style=style: textiles.cushion(style, (0, 0, 0), 0.27))

only = [p for p in args.only.split(',') if p]
OUT.mkdir(parents=True, exist_ok=True)
results = {}
for pid, (module, what, budget, build) in PROPS.items():
    if only and pid not in only:
        continue
    before = set(bpy.context.scene.objects)
    objs = build()
    objs = [o for o in bpy.context.scene.objects if o not in before]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    tris = 0
    for o in objs:
        if o.type == 'MESH':
            me = o.evaluated_get(deps).to_mesh()
            me.calc_loop_triangles()
            tris += len(me.loop_triangles)
            o.evaluated_get(deps).to_mesh_clear()
    raw = OUT / f'{pid}.raw.glb'
    bpy.ops.export_scene.gltf(filepath=str(raw), export_format='GLB', use_selection=True, export_apply=True,
                              export_image_format='WEBP', export_yup=True, export_extras=False)
    glb = OUT / f'{pid}.glb'
    subprocess.run(['npx', 'gltf-transform', 'meshopt', str(raw), str(glb), '--level', 'medium'], check=True,
                   cwd=PROJECT, shell=True, capture_output=True)
    raw.unlink()
    results[pid] = {'triangles': tris, 'bytes': glb.stat().st_size, 'module': module, 'what': what, 'budget': budget}
    print(f'PROP {pid:24s} triangles {tris:6d}  {glb.stat().st_size / 1e6:.2f} MB', flush=True)
    for o in objs:  # meshes stay cached for shared() parts used by the next prop
        bpy.data.objects.remove(o)

manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
today = datetime.date.today().isoformat()
by_id = {a['id']: i for i, a in enumerate(manifest['assets'])}
for pid, r in results.items():
    entry = {
        'id': f'model-{pid}', 'file': f'models/props/{pid}.glb', 'kind': 'model', 'source': 'own-work',
        'author': 'Himalayan Town project', 'license': 'own-work',
        'addedOn': manifest['assets'][by_id[f'model-{pid}']]['addedOn'] if f'model-{pid}' in by_id else today,
        'modifications': (f'Own work: {r["what"]}. Generated by tools/blender/export_props.py from tools/blender/props/{r["module"]} '
                          f'(the Kashmiri venue\'s props) in Blender 5.2; textures drawn in code and saved as WebP; geometry '
                          f'meshopt-compressed with @gltf-transform ({r["triangles"]} triangles). Plain wood/gold/ivory '
                          f'materials are named walnut, walnut_dark, walnut_light, antique_gold, ivory for the shared texture sets.'),
        'budget': r['budget'],
    }
    if entry['id'] in by_id:
        manifest['assets'][by_id[entry['id']]] = entry
    else:
        manifest['assets'].append(entry)
MANIFEST.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')  # the file's own format: no churn
print(f'MANIFEST {len(results)} entries written', flush=True)
