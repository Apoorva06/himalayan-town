"""Catalogue of the town-wide shared asset library (standard library only).

    python tools/audit/library_catalogue.py          # writes docs/assets/LIBRARY.md and docs/assets/library.json

The library is public/assets/: reusable models in models/props/, reusable texture sets in textures/<set>/, venue-only files in
their own folders (models/buildings/, textures/cafe-international/ ...). Each venue loads the shared files by path, so no venue
copies or re-downloads them. This script only READS: assets.manifest.json (source, author, licence, credit) and the files
themselves (triangles, texture sizes, bytes), and searches src/ for each file or texture set to list the venues that use it.

GPU memory is an estimate: textures as the GPU holds them (JPEG, PNG and WebP decoded to 4 bytes a pixel; KTX2 transcoded to
about 1 byte a pixel), plus a third for mipmaps; geometry at 32 bytes a vertex plus its indices.
"""
import json
import re
import struct
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from check_assets import count_triangles, image_size, read_glb_json  # noqa: E402

PROJECT = Path(__file__).resolve().parents[2]
ASSETS = PROJECT / 'public' / 'assets'
OUT = PROJECT / 'docs' / 'assets'
SRC = PROJECT / 'src'


def webp_size(data):
    if data[:4] != b'RIFF' or data[8:12] != b'WEBP':
        return None
    kind = data[12:16]
    if kind == b'VP8 ':
        w, h = struct.unpack('<HH', data[26:30])
        return w & 0x3FFF, h & 0x3FFF
    if kind == b'VP8L':
        b = data[21:25]
        return 1 + (((b[1] & 0x3F) << 8) | b[0]), 1 + (((b[3] & 0xF) << 10) | (b[2] << 2) | ((b[1] & 0xC0) >> 6))
    if kind == b'VP8X':
        return 1 + int.from_bytes(data[24:27], 'little'), 1 + int.from_bytes(data[27:30], 'little')
    return None


def picture_size(data):
    return image_size(data) or webp_size(data)


def gpu_bytes_texture(size, ktx2):
    w, h = size
    return int(w * h * (1 if ktx2 else 4) * 4 / 3)


def glb_stats(data):
    """triangles, texture sizes, estimated GPU bytes of a GLB."""
    gltf = read_glb_json(data)
    json_len = struct.unpack('<I', data[12:16])[0]
    bin_start = 20 + json_len + 8
    views = gltf.get('bufferViews', [])
    sizes, gpu = [], 0
    for image in gltf.get('images', []):
        if 'bufferView' not in image:
            continue
        v = views[image['bufferView']]
        blob = data[bin_start + v.get('byteOffset', 0): bin_start + v.get('byteOffset', 0) + v['byteLength']]
        size = picture_size(blob)
        if size:
            sizes.append(size)
            gpu += gpu_bytes_texture(size, image.get('mimeType') == 'image/ktx2')
    accessors = gltf.get('accessors', [])
    for mesh in gltf.get('meshes', []):
        for prim in mesh.get('primitives', []):
            gpu += accessors[prim['attributes']['POSITION']]['count'] * 32
            if 'indices' in prim:
                gpu += accessors[prim['indices']]['count'] * 4
    return count_triangles(gltf), sizes, gpu


def venue_of(path):
    parts = path.relative_to(SRC).parts
    if parts[:2] == ('world', 'buildings') and len(parts) > 2:
        return parts[2]
    if parts[0] == 'playground':
        return 'material playground (tool)'
    return 'town (shared code)'


def main():
    manifest = json.loads((ASSETS / 'assets.manifest.json').read_text(encoding='utf-8'))['assets']
    # the Low/Medium copies (tools/textures/glb_ktx2.py) are the same library items: not listed again, and their list is not a "use"
    small = SRC / 'world' / 'config' / 'smallModels.json'
    copies = set(json.loads(small.read_text(encoding='utf-8')).values()) if small.exists() else set()
    sources = {p: p.read_text(encoding='utf-8', errors='ignore') for p in SRC.rglob('*') if p.suffix in ('.ts', '.tsx', '.json') and p != small}

    def users(*needles):
        found = set()
        for path, text in sources.items():
            if any(n in text for n in needles):
                found.add(venue_of(path))
        return sorted(found)

    rows = {}
    for e in manifest:
        file = e['file']
        path = ASSETS / file
        if not path.exists() or file in copies:
            continue
        data = path.read_bytes()
        if file.startswith('textures/') and file.count('/') >= 2:
            key = 'textures/' + file.split('/')[1]
            row = rows.setdefault(key, {'kind': 'texture set', 'files': [], 'bytes': 0, 'bytesKtx2': 0, 'gpuBytes': 0, 'textures': set()})
        else:
            key = file
            row = rows.setdefault(key, {'kind': e['kind'], 'files': [], 'bytes': 0, 'gpuBytes': 0, 'textures': set()})
        row['files'].append(file)
        for k in ('source', 'author', 'license'):
            row.setdefault(k, e[k])
        if e.get('attributionText'):
            row['credit'] = e['attributionText']
        if file.endswith('.ktx2'):
            row['bytesKtx2'] = row.get('bytesKtx2', 0) + len(data)
        else:
            row['bytes'] += len(data)
        if e['kind'] == 'texture':
            size = picture_size(data)
            if size:
                row['textures'].add(f'{size[0]}x{size[1]}')
                # the browser loads one of the two formats; count the GPU memory of the format actually shipped (KTX2 if present)
                if file.endswith('.ktx2'):
                    row['gpuKtx2'] = row.get('gpuKtx2', 0) + gpu_bytes_texture(size, True)
                else:
                    row['gpuBytes'] += gpu_bytes_texture(size, False)
        elif e['kind'] == 'model' and file.endswith('.glb'):
            try:
                tris, sizes, gpu = glb_stats(data)
            except (ValueError, KeyError, IndexError, struct.error):
                tris, sizes, gpu = None, [], 0
            row['triangles'] = tris
            row['textures'].update(f'{w}x{h}' for w, h in sizes)
            row['gpuBytes'] += gpu
    for key, row in rows.items():
        name = key.split('/')[-1]
        stem = name.rsplit('.', 1)[0]
        needles = [name, f"'{stem}'", f'"{stem}"'] if row['kind'] != 'texture set' else [f"'{name}'", f'"{name}"', f'/{name}/']
        row['venues'] = users(*needles)
        row['shared'] = key.startswith(('textures/', 'models/props/')) and not key.startswith('textures/cafe-international')
        row['textures'] = sorted(row['textures'])
        row['attribution'] = 'credit required: ' + row['credit'] if row['license'] == 'CC-BY-4.0' else ('none (CC0)' if row['license'] == 'CC0-1.0' else row['license'])
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'library.json').write_text(json.dumps(rows, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')

    mb = lambda b: f'{b / 1e6:.2f}' if b else '—'
    lines = ['# Shared asset library', '',
             'Generated by `python tools/audit/library_catalogue.py` from `public/assets/assets.manifest.json` and the files. Do not edit by hand.', '',
             '**For every venue:** before downloading or modelling anything, look here. Load shared files by their path; never copy them into',
             'a venue folder. New reusable assets go in `public/assets/models/props/` or `public/assets/textures/<set>/` (textures through',
             '`tools/textures/`), each with a manifest entry and a licence snapshot in `assets-src/licences/`. Then re-run this script.', '',
             'GPU memory is an estimate (see the script). "Download" is the JPEG/PNG/GLB size; "KTX2" the compressed-texture variant.', '']
    for title, shared in (('Shared (any venue)', True), ('Venue-only', False)):
        lines += [f'## {title}', '', '| Asset | Kind | Licence / credit | Triangles | Textures | Download MB | KTX2 MB | GPU MB (est.) | Used by | Source |',
                  '|---|---|---|---|---|---|---|---|---|---|']
        for key, r in sorted(rows.items()):
            if r['shared'] != shared:
                continue
            gpu = r.get('gpuKtx2') or r['gpuBytes']
            lines.append(f"| `{key}` | {r['kind']} | {r['license']}: {r['attribution']} | {r.get('triangles') or '—'} | {', '.join(r['textures']) or '—'} | "
                         f"{mb(r['bytes'])} | {mb(r.get('bytesKtx2', 0))} | {mb(gpu)} | {', '.join(r['venues']) or 'not used yet'} | {r['source']} |")
        lines.append('')
    (OUT / 'LIBRARY.md').write_text('\n'.join(lines), encoding='utf-8')
    print(f'{len(rows)} library items -> {OUT / "LIBRARY.md"}')


if __name__ == '__main__':
    main()
