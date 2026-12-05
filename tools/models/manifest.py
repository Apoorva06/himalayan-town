"""Add or refresh manifest entries for the processed props (standard library only).

    python tools/models/manifest.py
    python tools/audit/check_assets.py --write-attribution

Reads tools/models/models.json, assets-src/models/polyhaven/sources.json (fetch.py) and tools/models/stats.json
(process.mjs). Entries for other assets are left untouched.
"""
import json
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).parent
SOURCES = PROJECT / 'assets-src' / 'models' / 'polyhaven' / 'sources.json'
MANIFEST = PROJECT / 'public' / 'assets' / 'assets.manifest.json'


def entries(config, sources, stats):
    for m in config['models']:
        s = stats[m['id']]
        if m.get('source') == 'sketchfab':
            # downloaded by hand from Sketchfab (CC-BY 4.0): author, page and licence are in models.json, the licence text
            # from the download is kept in assets-src/licences/
            changes = ['Converted from the Sketchfab glTF download to GLB']
            if m.get('simplify'):
                changes.append(f'reduced to about {round(m["simplify"] * 100)}% of the triangles (meshoptimizer)')
            changes.append(f'textures resized to {m["textureSize"]} px and encoded as WebP; geometry meshopt-compressed '
                           f'({s["triangles"]} triangles)')
            yield {
                'id': f'model-{m["id"]}', 'file': f'models/props/{m["id"]}.glb', 'kind': 'model',
                'source': m['sketchfab'], 'author': f'{m["author"]} (Sketchfab)', 'license': m['licence'], 'addedOn': '2026-12-05',
                'attributionText': m['credit'],
                'modifications': '; '.join(changes) + f'. Licence text: assets-src/licences/2026-12-05_sketchfab_{m["id"]}.txt',
                'budget': 'building',
            }
            continue
        source = sources[m['id']]
        changes = ['Converted from the Poly Haven 1K glTF to GLB']
        if not m['normal']:
            changes.append('normal map removed')
        if m.get('simplify'):
            changes.append(f'reduced to about {round(m["simplify"] * 100)}% of the triangles (meshoptimizer)')
        changes.append(f'textures resized to {m["textureSize"]} px and encoded as WebP; parts sharing a material joined; '
                       f'geometry meshopt-compressed with @gltf-transform 4.5.1 ({s["triangles"]} triangles)')
        yield {
            'id': f'model-{m["id"]}', 'file': f'models/props/{m["id"]}.glb', 'kind': 'model',
            'source': source['page'], 'author': ', '.join(sorted(source['authors'])) + ' (Poly Haven)',
            'license': config['licence'], 'addedOn': source['downloadedOn'],
            'modifications': '; '.join(changes) + f'. Licence snapshot: assets-src/licences/{source["downloadedOn"]}_{m["id"]}.pdf',
            'budget': 'building',
        }


def main():
    config = json.loads((HERE / 'models.json').read_text(encoding='utf-8'))
    sources = json.loads(SOURCES.read_text(encoding='utf-8'))
    stats = json.loads((HERE / 'stats.json').read_text(encoding='utf-8'))
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    new = list(entries(config, sources, stats))
    ids = {e['id'] for e in new}
    manifest['assets'] = [e for e in manifest['assets'] if e.get('id') not in ids] + new
    manifest['assets'].sort(key=lambda e: e.get('id', ''))
    MANIFEST.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f'{len(new)} model entries written; manifest has {len(manifest["assets"])}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
