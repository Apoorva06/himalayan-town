"""Adds or refreshes the manifest entries for the International café's baked light maps (standard library only).

    python tools/blender/run.py tools/blender/bake_cafe_light.py -- --samples 160
    python tools/cafe/cafe_light_manifest.py
    python tools/audit/check_assets.py --write-attribution

The light maps are own work: rendered in Blender from the café's own lamps and fire (tools/blender/bake_cafe_light.py).
Other manifest entries are left untouched.
"""
import datetime
import json
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
MANIFEST = PROJECT / 'public' / 'assets' / 'assets.manifest.json'
FILES = {'floor': 'the floor', 'walls': 'the four plastered walls (unrolled N, E, S, W)', 'ceiling': 'the ceiling boards'}


def main():
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    today = datetime.date.today().isoformat()
    old = {e['id']: e for e in manifest['assets']}
    new = []
    for name, what in FILES.items():
        file = f'textures/cafe-international/cafe-{name}_light.jpg'
        if not (PROJECT / 'public' / 'assets' / file).exists():
            raise SystemExit(f'missing {file}: run the bake first')
        entry_id = f'tex-cafe-{name}-light'
        new.append({
            'id': entry_id, 'file': file, 'kind': 'texture', 'source': 'own-work', 'author': 'Himalayan Town project', 'license': 'own-work',
            'addedOn': old.get(entry_id, {}).get('addedOn', today), 'budget': 'texture',
            'modifications': f'Own work: light from the café\'s pendant lamps and bukhari fire on {what}, baked with Cycles in Blender 5.2 '
                             'by tools/blender/bake_cafe_light.py (no sky), smoothed, sRGB JPEG.',
        })
    ids = {e['id'] for e in new}
    manifest['assets'] = sorted([e for e in manifest['assets'] if e['id'] not in ids] + new, key=lambda e: e.get('id', ''))
    MANIFEST.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f'{len(new)} light-map entries written')


if __name__ == '__main__':
    main()
