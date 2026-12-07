"""Build the shared vegetation library: one GLB per species (every variant, close and medium versions as named nodes),
meshopt-compressed, plus the catalogue the app reads. numpy + standard library; gltf-transform (npm devDependency).

    python tools/vegetation/build.py                    # every species
    python tools/vegetation/build.py --round 1          # only round-1 species
    python tools/vegetation/build.py --only deodar      # only these species
    python tools/vegetation/build.py --raw              # skip compression (debugging)

Writes assets-src/models/vegetation/<species>.glb (raw, git-ignored), public/assets/models/vegetation/<species>.glb
(meshopt, shipped) and src/world/config/vegetation/catalogue.json (items, nodes, triangles, sizes, materials, LOD distances).
Nodes are named <species>_<variant>_lod0 / _lod1. The far version (lod2) of trees is a billboard baked in the browser.
"""
import argparse
import json
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from archetypes import ARCHETYPES, shade  # noqa: E402
from glb import Builder  # noqa: E402
from layout import CELLS, GRID, SIZE  # noqa: E402

PROJECT = Path(__file__).resolve().parents[2]
SPECIES = Path(__file__).with_name('species.json')
RAW = PROJECT / 'assets-src' / 'models' / 'vegetation'
SHIP = PROJECT / 'public' / 'assets' / 'models' / 'vegetation'
CATALOGUE = PROJECT / 'src' / 'world' / 'config' / 'vegetation' / 'catalogue.json'
ANCHORS = CATALOGUE.parent / 'anchors'


def resolve(config):
    """A species with "inherits" (e.g. the Christmas fir) starts from another species' defaults: same generator, same look."""
    out = {}
    for sid, sp in config['species'].items():
        base = config['species'].get(sp.get('inherits', ''), {})
        out[sid] = dict(base, **{k: v for k, v in sp.items() if k != 'defaults'},
                        defaults=dict(base.get('defaults', {}), **sp.get('defaults', {})))
    return out


def anchors(plant, p, shell_max=1400):
    """Anchor data for hero trees: bough tips, the outer foliage shell (spray centres near the crown surface) and the
    crown as cone tiers (the wishing ritual's TreeShape). Rounded to cm; deterministic."""
    h = p['height']
    c = np.array(plant.centres)
    r = np.hypot(c[:, 0], c[:, 2])
    band = np.clip((c[:, 1] / 0.5).astype(int), 0, int(h / 0.5) + 1)
    rmax = np.zeros(band.max() + 1)
    np.maximum.at(rmax, band, r)
    rmax = np.maximum.accumulate(rmax[::-1])[::-1]  # crown radius never grows with height (smooths gaps)
    shell = c[r >= 0.78 * rmax[band]] if p['archetype'] == 'conifer' else c  # a broadleaf crown is open: every card counts
    if len(shell) > shell_max:
        shell = shell[np.linspace(0, len(shell) - 1, shell_max).astype(int)]
    tips = [[*np.round(q, 2).tolist(), round(float(o[0]), 3), round(float(o[2]), 3), round(float(ln), 2)] for q, o, ln in plant.tips]
    tiers, n = [], 8
    crown0 = float(min(q[0][1] for q in plant.tips))
    edges = np.linspace(crown0, h, n + 1)
    for i in range(n):
        sel = (c[:, 1] >= edges[i]) & (c[:, 1] < edges[i + 1])
        rad = float(np.percentile(r[sel], 96)) if sel.any() else 0.3
        tiers.append({'y0': round(float(edges[i]) - 0.3, 2), 'height': round(float(edges[i + 1] - edges[i]) * 1.6, 2), 'radius': round(rad, 2)})
    boughs = np.array(plant.boughs) if plant.boughs else np.zeros((0, 3))
    if len(boughs) > shell_max:
        boughs = boughs[np.linspace(0, len(boughs) - 1, shell_max).astype(int)]
    return {'height': round(float(h), 2), 'boughs': np.round(boughs, 2).tolist(), 'trunkRadius': p['trunk_radius'], 'crownBase': round(crown0, 2), 'tiers': tiers,
            'tips': tips, 'shell': np.round(shell, 2).tolist()}


def params(species_id, sp, variant):
    p = dict(sp['defaults'], **sp['variants'][variant])
    p['archetype'] = p.get('archetype', sp['archetype'])
    p['bark'] = f'bark-{species_id}'
    return p


def generate(species_id, sp, variant, lod):
    p = params(species_id, sp, variant)
    rng = np.random.default_rng(p['seed'])  # the medium version reuses the seed so its silhouette matches
    plant = ARCHETYPES[p['archetype']](p, rng, lod)
    shade(plant)
    return p, plant


def bounds(plant):
    pts = np.concatenate([np.concatenate(m.p) for m in plant.meshes.values() if not m.empty()])
    return pts.min(axis=0), pts.max(axis=0)


def build_species(species_id, sp, raw_only=False):
    b = Builder()
    items = []
    for variant in sp['variants']:
        entry = {'id': f'{species_id}_{variant}', 'variant': variant, 'nodes': [], 'triangles': [], 'drawCalls': []}
        for lod in (0, 1):
            p, plant = generate(species_id, sp, variant, lod)
            name = f'{species_id}_{variant}_lod{lod}'
            prims = [(mat, mesh, mat in plant.masked) for mat, mesh in sorted(plant.meshes.items())]
            lo, hi = bounds(plant)
            b.add_node(name, prims, extras={'height': float(hi[1]), 'radius': float(max(np.abs(lo[[0, 2]]).max(), np.abs(hi[[0, 2]]).max()))})
            entry['nodes'].append(name)
            entry['triangles'].append(int(sum(m.triangles() for m in plant.meshes.values())))
            entry['drawCalls'].append(sum(1 for m in plant.meshes.values() if not m.empty()))
            if lod == 0 and sp.get('anchors'):
                ANCHORS.mkdir(parents=True, exist_ok=True)
                (ANCHORS / f'{species_id}_{variant}.json').write_text(json.dumps(anchors(plant, p), separators=(',', ':')) + '\n', encoding='utf-8')
            if lod == 0:
                entry.update(height=round(float(hi[1]), 2), radius=round(float(max(np.abs(lo[[0, 2]]).max(), np.abs(hi[[0, 2]]).max())), 2),
                             age=p.get('age', variant), archetype=p['archetype'], cards=len(plant.centres))
        items.append(entry)
    raw = RAW / f'{species_id}.glb'
    raw_bytes = b.write(raw)
    shipped = SHIP / f'{species_id}.glb'
    if not raw_only:
        SHIP.mkdir(parents=True, exist_ok=True)
        subprocess.run(['npx', 'gltf-transform', 'meshopt', str(raw), str(shipped), '--level', 'high'], check=True, cwd=PROJECT,
                       shell=os.name == 'nt', capture_output=True)
    materials = {f'bark-{species_id}': {'set': sp['defaults'].get('bark_set'), 'tint': sp['defaults'].get('bark_tint', '#ffffff')}}
    if any(v.get('bark_set') for v in sp['variants'].values()):
        materials[f'bark-{species_id}']['set'] = next(v['bark_set'] for v in sp['variants'].values() if v.get('bark_set'))
    return {'round': sp['round'], 'label': sp['label'], 'latin': sp['latin'], 'note': sp['note'], 'archetype': sp['archetype'],
            'impostor': sp['impostor'], 'lod': sp['lod'], 'file': f'models/vegetation/{species_id}.glb', 'rawBytes': raw_bytes,
            'bytes': shipped.stat().st_size if shipped.exists() else None, 'materials': materials, 'items': items}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--round', type=int)
    parser.add_argument('--only', nargs='*')
    parser.add_argument('--raw', action='store_true')
    args = parser.parse_args(argv)
    config = json.loads(SPECIES.read_text(encoding='utf-8'))
    catalogue = json.loads(CATALOGUE.read_text(encoding='utf-8')) if CATALOGUE.exists() else {}
    catalogue.update({'comment': 'Generated by tools/vegetation/build.py from tools/vegetation/species.json. Do not edit by hand.',
                      'atlas': {'size': SIZE, 'grid': GRID, 'cells': CELLS, 'file': 'textures/vegetation-atlas/vegetation-atlas_color_2048'}})
    catalogue.setdefault('species', {})
    wanted = [(sid, sp) for sid, sp in resolve(config).items()
              if not ((args.round and sp['round'] != args.round) or (args.only and sid not in args.only))]
    with ProcessPoolExecutor(max_workers=max(1, min(len(wanted), os.cpu_count() or 2))) as pool:  # one process per species
        results = list(pool.map(build_species, [w[0] for w in wanted], [w[1] for w in wanted], [args.raw] * len(wanted)))
    for (sid, _), result in zip(wanted, results):
        catalogue['species'][sid] = result
        s = catalogue['species'][sid]
        tris = ', '.join(f'{i["variant"]} {i["triangles"][0]}/{i["triangles"][1]}' for i in s['items'])
        print(f'{sid:12} raw {s["rawBytes"] / 1024:7.0f} KB  shipped {(s["bytes"] or 0) / 1024:6.0f} KB  tris lod0/lod1: {tris}')
    order = list(config['species'])
    catalogue['species'] = {k: catalogue['species'][k] for k in order if k in catalogue['species']}
    CATALOGUE.parent.mkdir(parents=True, exist_ok=True)
    CATALOGUE.write_text(json.dumps(catalogue, indent=1) + '\n', encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main())
