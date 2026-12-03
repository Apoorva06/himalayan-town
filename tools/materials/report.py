"""Download size and GPU memory of the material library, per texture set and per venue (ML1). Standard library only.

    python tools/materials/report.py            # prints Markdown tables (pasted into docs/materials/CATALOGUE.md)
    python tools/materials/report.py --json     # the same numbers as JSON

Per venue = the unique maps its library materials need (shared maps counted once, plus the 256 px macro-variation map when any
of its materials uses anti-tiling): the same rule as src/materials/catalogue.ts texturesFor(). Download = the KTX2 files the
town loads. GPU = after transcoding to BC7/ASTC (1 byte per pixel) with mipmaps (x 4/3); the gallery measures the real value.
"""
import json
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
CAT = PROJECT / 'src' / 'world' / 'config' / 'materials' / 'catalogue'
TEXTURES = PROJECT / 'public' / 'assets' / 'textures'


def tag(size):
    return '1k' if size == 1024 else str(size)


def load():
    sets = json.loads((CAT / 'textures.json').read_text(encoding='utf-8'))['sets']
    materials = json.loads((CAT / 'materials.json').read_text(encoding='utf-8'))['materials']
    materials += json.loads((CAT / 'textiles.json').read_text(encoding='utf-8'))['textiles']  # ML2
    venues = json.loads((CAT / 'venues.json').read_text(encoding='utf-8'))['venues']
    return sets, materials, venues


def map_bytes(sets, set_id, role):
    size = sets[set_id]['size']
    file = TEXTURES / set_id / f'{set_id}_{role}_{tag(size)}.ktx2'
    return file.stat().st_size, round(size * size * 4 / 3)


def maps_for(materials, ids):
    seen, macro = set(), False
    for m in materials:
        if m['id'] in ids:
            seen.update((s, r) for r, s in m['maps'].items())
            macro = macro or bool(m.get('antiTiling'))
    if macro:
        seen.add(('macro-variation', 'orm'))
    return sorted(seen)


def venue_ids(materials, venue):
    if venue['materials'] == 'all':
        return {m['id'] for m in materials}
    return {x['library'] for x in venue['materials']}


def report():
    sets, materials, venues = load()
    per_set = {}
    for set_id, s in sets.items():
        down = gpu = 0
        for role in s['maps']:
            d, g = map_bytes(sets, set_id, role)
            down, gpu = down + d, gpu + g
        per_set[set_id] = {'size': s['size'], 'maps': len(s['maps']), 'downloadBytes': down, 'gpuBytes': gpu}
    per_venue = {}
    for name, v in venues.items():
        ids = venue_ids(materials, v)
        maps = maps_for(materials, ids)
        down = sum(map_bytes(sets, s, r)[0] for s, r in maps)
        gpu = sum(map_bytes(sets, s, r)[1] for s, r in maps)
        per_venue[name] = {'materials': len(ids), 'maps': len(maps), 'downloadBytes': down, 'gpuBytes': gpu}
    return {'sets': per_set, 'venues': per_venue}


def mb(n):
    return f'{n / 1048576:.2f}'


def main():
    r = report()
    if '--json' in sys.argv:
        print(json.dumps(r, indent=2))
        return 0
    print('| Set | Size | Maps | Download (KTX2) MB | GPU MB |\n|---|---|---|---|---|')
    for k, v in r['sets'].items():
        print(f'| {k} | {v["size"]} | {v["maps"]} | {mb(v["downloadBytes"])} | {mb(v["gpuBytes"])} |')
    total_d = sum(v['downloadBytes'] for v in r['sets'].values())
    total_g = sum(v['gpuBytes'] for v in r['sets'].values())
    print(f'| **all library sets** | | {sum(v["maps"] for v in r["sets"].values())} | **{mb(total_d)}** | **{mb(total_g)}** |')
    print('\n| Venue | Library materials | Maps loaded | Download MB | GPU MB |\n|---|---|---|---|---|')
    for k, v in r['venues'].items():
        print(f'| {k} | {v["materials"]} | {v["maps"]} | {mb(v["downloadBytes"])} | {mb(v["gpuBytes"])} |')
    return 0


if __name__ == '__main__':
    sys.exit(main())
