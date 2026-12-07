"""Add or refresh manifest entries for the library's own-work texture maps (ML1). Standard library only.

    python tools/textures/manifest.py        # Poly Haven sets (floor-boards, leather-brown, ...)
    python tools/materials/manifest.py       # own-work procedural sets (this script)
    python tools/audit/check_assets.py --write-attribution

Reads src/world/config/materials/catalogue/textures.json; entries for other assets are left untouched.
"""
import json
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
CATALOGUE = PROJECT / 'src' / 'world' / 'config' / 'materials' / 'catalogue' / 'textures.json'
MANIFEST = PROJECT / 'public' / 'assets' / 'assets.manifest.json'
ADDED_ON = '2026-12-02'
# sets added after the first ML1 batch (review fix and phase 2 textiles)
ADDED_LATER = {'deodar-weathered': '2026-12-03', 'weave-plain': '2026-12-03', 'weave-twill': '2026-12-03', 'weave-pile': '2026-12-03',
               'pattern-kullu': '2026-12-03', 'pattern-sozni': '2026-12-03', 'rug-dhurrie': '2026-12-03', 'rug-kashmiri': '2026-12-03',
               'pattern-lattice': '2026-12-03', 'pattern-blanket': '2026-12-03',
               'rug-dhurrie-runner': '2026-12-04', 'rug-dhurrie-large': '2026-12-04', 'rug-kashmiri-runner': '2026-12-04', 'rug-kashmiri-large': '2026-12-04',
               'pattern-sozni-charcoal': '2026-12-04', 'pattern-sozni-maroon': '2026-12-04'}
HOW = {
    'plaster-limewash': 'Lime-wash colour map computed from the CC0 Poly Haven clay_plaster colour map (its detail kept as luminance under a '
                    'pale lime coat, worn through in small patches) by tools/materials/procedural.py',
}


def tag(size):
    return '1k' if size == 1024 else str(size)


def entries(sets):
    for set_id, s in sorted(sets.items()):
        if s['licence'] != 'own-work':
            continue
        for role in s['maps']:
            for ext in ('jpg', 'ktx2'):
                file = f'textures/{set_id}/{set_id}_{role}_{tag(s["size"])}.{ext}'
                if not (PROJECT / 'public' / 'assets' / file).exists():
                    continue
                tool = 'textiles.py' if set_id in ADDED_LATER and set_id != 'deodar-weathered' else 'procedural.py'
                how = HOW.get(set_id, f'Procedural {role} map generated with numpy by tools/materials/{tool} (own design, fixed seeds)')
                if ext == 'ktx2':
                    how += '; encoded to KTX2 (ETC1S, mipmaps) with toktx 4.4.2 by tools/textures/compress.py'
                yield {
                    'id': f'tex-{set_id}-{role}-{tag(s["size"])}' + ('-ktx2' if ext == 'ktx2' else ''), 'file': file, 'kind': 'texture',
                    'source': 'own-work', 'author': 'Himalayan Town project (own work)', 'license': 'own-work', 'addedOn': ADDED_LATER.get(set_id, ADDED_ON),
                    'modifications': how + '.', 'budget': 'texture',
                }


def main():
    sets = json.loads(CATALOGUE.read_text(encoding='utf-8'))['sets']
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    new = list(entries(sets))
    ids = {e['id'] for e in new}
    manifest['assets'] = [e for e in manifest['assets'] if e.get('id') not in ids] + new
    manifest['assets'].sort(key=lambda e: e.get('id', ''))
    MANIFEST.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f'{len(new)} own-work texture entries written; manifest has {len(manifest["assets"])}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
