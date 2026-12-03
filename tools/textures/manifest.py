"""Add or refresh manifest entries for the processed texture set (standard library only).

    python tools/textures/manifest.py
    python tools/audit/check_assets.py --write-attribution

Reads tools/textures/textures.json and assets-src/textures/raw/sources.json (written by fetch.py).
Entries for other assets are left untouched.
"""
import json
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
CONFIG = Path(__file__).with_name('textures.json')
SOURCES = PROJECT / 'assets-src' / 'textures' / 'raw' / 'sources.json'
MANIFEST = PROJECT / 'public' / 'assets' / 'assets.manifest.json'
CHANGES = {
    'color': 'Resized from the 2K JPEG to 1024x1024 (2x2 average), re-encoded as JPEG',
    'normal': 'Resized from the 2K OpenGL normal map to 1024x1024, vectors renormalised, re-encoded as JPEG',
    'orm': 'Packed from the 2K AO (red) and roughness (green) maps, metalness 0 (blue), resized to 1024x1024',
}


COMPRESSION = PROJECT / 'src' / 'world' / 'config' / 'compression.json'


def entries(config, sources):
    textures = json.loads(COMPRESSION.read_text(encoding='utf-8'))['textures']
    for entry in config['sets']:
        source = sources[entry['id']]
        for name in ('color', 'normal', 'orm'):
            for ext in ('jpg', 'ktx2'):
                size = entry.get('ship', 1024)  # ML1: per-set shipped size
                tag = '1k' if size == 1024 else str(size)
                file = f'textures/{entry["id"]}/{entry["id"]}_{name}_{tag}.{ext}'
                if ext == 'ktx2' and not (PROJECT / 'public' / 'assets' / file).exists():
                    continue
                change = CHANGES[name].replace('1024x1024', f'{size}x{size}')
                if ext == 'ktx2':
                    encode = textures['colour' if name == 'color' else name]['encode'].upper()
                    change += f'; then encoded to KTX2 ({encode}, mipmaps) with toktx 4.4.2'
                yield {
                    'id': f'tex-{entry["id"]}-{name}-{tag}' + ('-ktx2' if ext == 'ktx2' else ''), 'file': file, 'kind': 'texture',
                    'source': source['page'], 'author': ', '.join(sorted(source['authors'])) + ' (Poly Haven)',
                    'license': config['licence'], 'addedOn': source['downloadedOn'],
                    'modifications': f'{change}. Licence snapshot: assets-src/licences/{source["downloadedOn"]}_{entry["id"]}.pdf',
                    'budget': 'texture',
                }


def main():
    config = json.loads(CONFIG.read_text(encoding='utf-8'))
    sources = json.loads(SOURCES.read_text(encoding='utf-8'))
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    new = list(entries(config, sources))
    ids = {e['id'] for e in new}
    manifest['assets'] = [e for e in manifest['assets'] if e.get('id') not in ids] + new
    manifest['assets'].sort(key=lambda e: e.get('id', ''))
    MANIFEST.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f'{len(new)} texture entries written; manifest has {len(manifest["assets"])}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
