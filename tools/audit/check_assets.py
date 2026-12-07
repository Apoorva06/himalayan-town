"""Audit public/assets: provenance, licences, budgets and attribution (ASSET-01..05, PERF-05).

Standard library only.

    python tools/audit/check_assets.py                      # audit the project
    python tools/audit/check_assets.py --write-attribution  # regenerate ATTRIBUTION.md first

Exit code 0 means no problems; 1 means problems were found.
"""
import argparse
import datetime
import json
import struct
import sys
from pathlib import Path, PurePosixPath

PROJECT = Path(__file__).resolve().parents[2]
MANIFEST = 'assets.manifest.json'
ATTRIBUTION = 'ATTRIBUTION.md'
GENERATED = {MANIFEST, ATTRIBUTION, '.gitkeep'}

KINDS = {'model', 'texture', 'audio', 'font', 'hdri', 'data'}  # data: a venue's venue.json (nav, lights, placements)
# Anything not listed here is blocked, which covers NC, ND, editorial, personal-use and unknown.
# CC-BY-2.0 approved by the user on 6 Dec 2026 (attribution required, handled like CC-BY-4.0)
LICENSES = {'CC0-1.0', 'CC-BY-4.0', 'CC-BY-2.0', 'OFL-1.1', 'own-work', 'mixamo-adobe-terms', 'pixabay-content-license', 'public-domain'}
# public-domain (House of Fortune, 4 Dec 2026): works whose copyright has expired (the 1909 Rider-Waite-Smith tarot); the
# entry must say why in "modifications" (the per-file record, e.g. docs/fortune/tarot_sources.json)
REQUIRED = ('id', 'file', 'kind', 'source', 'author', 'license', 'addedOn')
OPTIONAL = ('attributionText', 'modifications', 'budget')
TRANSMISSION = 'KHR_materials_transmission'


def check_entry(entry, index):
    """Schema and licence problems for one manifest entry."""
    if not isinstance(entry, dict):
        return [f'entry {index}: not an object']
    name = entry.get('id') or f'entry {index}'
    errors = [f'{name}: missing "{k}"' for k in REQUIRED
              if not isinstance(entry.get(k), str) or not entry[k].strip()]
    errors += [f'{name}: unknown field "{k}"' for k in entry if k not in REQUIRED + OPTIONAL]
    errors += [f'{name}: "{k}" must be text' for k in OPTIONAL if k in entry and not isinstance(entry[k], str)]
    if errors:
        return errors
    if entry['kind'] not in KINDS:
        errors.append(f'{name}: unknown kind "{entry["kind"]}"')
    if entry['license'] not in LICENSES:
        errors.append(f'{name}: licence "{entry["license"]}" is not allowed')
    if entry['license'] in ('CC-BY-4.0', 'CC-BY-2.0') and not entry.get('attributionText', '').strip():
        errors.append(f'{name}: {entry["license"]} needs "attributionText"')
    if entry['license'] == 'mixamo-adobe-terms' and entry['kind'] != 'model':
        errors.append(f'{name}: Mixamo content is only allowed embedded in a model')
    if entry['license'] == 'OFL-1.1' and entry['kind'] != 'font':
        errors.append(f'{name}: OFL-1.1 is only for fonts')
    if entry['license'] == 'public-domain' and 'public domain' not in entry.get('modifications', '').lower():
        errors.append(f'{name}: public-domain entries must record the basis in "modifications"')
    if entry['license'] == 'own-work' and entry['source'] != 'own-work':
        errors.append(f'{name}: own-work entries must have source "own-work"')
    if entry['license'] != 'own-work' and not entry['source'].startswith('https://'):
        errors.append(f'{name}: "source" must be an https:// URL')
    try:
        datetime.date.fromisoformat(entry['addedOn'])
    except ValueError:
        errors.append(f'{name}: "addedOn" must be YYYY-MM-DD')
    path = PurePosixPath(entry['file'])
    if path.is_absolute() or '..' in path.parts or '\\' in entry['file'] or ':' in entry['file']:
        errors.append(f'{name}: "file" must be a relative path inside public/assets using /')
    return errors


def image_size(data):
    """(width, height) of PNG, JPEG, KTX2 or WebP bytes, or None."""
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP' and len(data) >= 30:
        chunk = data[12:16]
        if chunk == b'VP8 ':  # lossy: 14-bit sizes after the frame tag and start code
            w, h = struct.unpack('<HH', data[26:30])
            return w & 0x3FFF, h & 0x3FFF
        if chunk == b'VP8L':  # lossless: 14-bit sizes minus one, packed after the signature byte
            bits = int.from_bytes(data[21:25], 'little')
            return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
        if chunk == b'VP8X':  # extended: 24-bit sizes minus one
            return int.from_bytes(data[24:27], 'little') + 1, int.from_bytes(data[27:30], 'little') + 1
    if data[:8] == b'\x89PNG\r\n\x1a\n' and len(data) >= 24:
        return struct.unpack('>II', data[16:24])
    if data[:12] == b'\xabKTX 20\xbb\r\n\x1a\n' and len(data) >= 28:
        return struct.unpack('<II', data[20:28])
    if data[:2] == b'\xff\xd8':
        i = 2
        while i + 9 < len(data) and data[i] == 0xFF:
            marker = data[i + 1]
            if marker == 0xFF:
                i += 1
                continue
            if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                height, width = struct.unpack('>HH', data[i + 5:i + 9])
                return width, height
            i += 2 + struct.unpack('>H', data[i + 2:i + 4])[0]
    return None


def read_glb_json(data):
    """The JSON chunk of a binary glTF 2.0 file."""
    if len(data) < 20 or data[:4] != b'glTF':
        raise ValueError('not a GLB file')
    _, version, length = struct.unpack('<4sII', data[:12])
    chunk_length, chunk_type = struct.unpack('<I4s', data[12:20])
    if version != 2 or length != len(data) or chunk_type != b'JSON':
        raise ValueError('not a complete glTF 2.0 binary')
    return json.loads(data[20:20 + chunk_length])


def count_triangles(gltf):
    accessors = gltf.get('accessors', [])
    per_mesh = []
    for mesh in gltf.get('meshes', []):
        total = 0
        for prim in mesh.get('primitives', []):
            mode = prim.get('mode', 4)
            if mode not in (4, 5, 6):
                continue
            count = accessors[prim['indices'] if 'indices' in prim else prim['attributes']['POSITION']]['count']
            total += count // 3 if mode == 4 else max(count - 2, 0)
        per_mesh.append(total)
    # a mesh used by several nodes is drawn several times
    used = [n['mesh'] for n in gltf.get('nodes', []) if 'mesh' in n]
    return sum(per_mesh[i] for i in used) if used else sum(per_mesh)


def check_budget(entry, data, budgets):
    name, kind = entry['id'], entry['kind']
    key = entry.get('budget') or (kind if kind in budgets['assets'] else None)
    if key not in budgets['assets'] or budgets['assets'][key].get('kind') != kind:
        choices = sorted(k for k, v in budgets['assets'].items() if v['kind'] == kind)
        return [f'{name}: "budget" must be one of {choices} for kind "{kind}"']
    limit, errors = budgets['assets'][key], []
    if len(data) > limit['maxBytes']:
        errors.append(f'{name}: {len(data)} bytes is over the {key} budget of {limit["maxBytes"]}')
    if kind == 'texture':
        size = image_size(data)
        if size is None:
            errors.append(f'{name}: cannot read image size (use PNG, JPEG, KTX2 or WebP)')
        else:
            if max(size) > limit['maxDimension']:
                errors.append(f'{name}: {size[0]}x{size[1]} is over {limit["maxDimension"]} px')
            if any(v < 1 or v & (v - 1) for v in size):
                errors.append(f'{name}: {size[0]}x{size[1]} is not power-of-two')
    if kind == 'model':
        try:
            gltf = read_glb_json(data)
            triangles = count_triangles(gltf)
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            return errors + [f'{name}: unreadable GLB ({exc})']
        if triangles > limit['maxTriangles']:
            errors.append(f'{name}: {triangles} triangles is over {limit["maxTriangles"]}')
        # town rule (4 Dec 2026, from the material library, 8b2e878): no transmission. three.js renders the whole scene a second
        # time for it (measured: draw calls 565 -> 1,063 and multi-second shader stalls from one lantern); glass uses plain transparency
        if TRANSMISSION in gltf.get('extensionsUsed', []) or any(TRANSMISSION in (m.get('extensions') or {}) for m in gltf.get('materials', [])):
            errors.append(f'{name}: uses {TRANSMISSION}, which is not allowed in town assets (use plain transparency; see docs/assets/LIBRARY.md)')
        if 'maxMaterials' in limit and len(gltf.get('materials', [])) > limit['maxMaterials']:
            errors.append(f'{name}: more than {limit["maxMaterials"]} materials')
        for part in gltf.get('images', []) + gltf.get('buffers', []):
            uri = part.get('uri')
            if uri and not uri.startswith('data:'):
                errors.append(f'{name}: refers to an external file "{uri}" that the manifest cannot track')
        for image in gltf.get('images', []):
            if image.get('mimeType') in ('image/png', 'image/jpeg') or str(image.get('uri', '')).startswith('data:'):
                errors.append(f'{name}: has an embedded uncompressed texture (use KTX2)')
                break
    return errors


def render_attribution(entries):
    lines = ['# Asset attribution', '',
             'Generated from `assets.manifest.json` by `tools/audit/check_assets.py --write-attribution`. Do not edit by hand.', '']
    if not entries:
        lines.append('No third-party or recorded assets yet: everything is generated by code.')
    for e in sorted(entries, key=lambda e: e['id']):
        lines += [f'## {e["id"]}', '', f'- File: `{e["file"]}`', f'- Author: {e["author"]}',
                  f'- Licence: {e["license"]}', f'- Source: {e["source"]}']
        if e.get('attributionText'):
            lines.append(f'- Credit: {e["attributionText"]}')
        if e.get('modifications'):
            lines.append(f'- Changes: {e["modifications"]}')
        lines.append('')
    return '\n'.join(lines).rstrip() + '\n'


def load_manifest(root):
    data = json.loads((root / MANIFEST).read_text(encoding='utf-8'))
    if not isinstance(data, dict) or data.get('version') != 1 or not isinstance(data.get('assets'), list):
        raise ValueError('expected {"version": 1, "assets": [...]}')
    return data['assets']


def audit(root, budgets, write_attribution=False):
    """All problems found under an assets folder."""
    try:
        entries = load_manifest(root)
    except (OSError, ValueError) as exc:
        return [f'{MANIFEST}: {exc}']
    errors, valid, ids, files = [], [], set(), set()
    for index, entry in enumerate(entries):
        problems = check_entry(entry, index)
        errors += problems
        if problems:
            if isinstance(entry, dict) and isinstance(entry.get('file'), str):
                files.add(entry['file'])
            continue
        if entry['id'] in ids:
            errors.append(f'{entry["id"]}: duplicate id')
        if entry['file'] in files:
            errors.append(f'{entry["id"]}: file listed twice')
        ids.add(entry['id'])
        files.add(entry['file'])
        valid.append(entry)

    # exact, case-sensitive names: web servers are case-sensitive even when Windows is not
    on_disk = {p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file()}
    on_disk = {f for f in on_disk if PurePosixPath(f).name not in GENERATED}
    errors += [f'unlisted file: {f}' for f in sorted(on_disk - files)]
    total = sum((root / f).stat().st_size for f in on_disk)
    if total > budgets['totalBytes']:
        errors.append(f'all assets: {total} bytes is over the total budget of {budgets["totalBytes"]}')
    for entry in valid:
        if entry['file'] not in on_disk:
            errors.append(f'{entry["id"]}: file is missing: {entry["file"]}')
        else:
            errors += check_budget(entry, (root / entry['file']).read_bytes(), budgets)

    if not errors:
        expected, target = render_attribution(valid), root / ATTRIBUTION
        if write_attribution:
            target.write_text(expected, encoding='utf-8', newline='\n')
        elif not target.exists() or target.read_text(encoding='utf-8') != expected:
            errors.append(f'{ATTRIBUTION} is missing or out of date: run with --write-attribution')
    return errors


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--root', type=Path, default=PROJECT / 'public' / 'assets')
    parser.add_argument('--budgets', type=Path, default=Path(__file__).with_name('budgets.json'))
    parser.add_argument('--write-attribution', action='store_true')
    args = parser.parse_args(argv)
    budgets = json.loads(args.budgets.read_text(encoding='utf-8'))
    errors = audit(args.root, budgets, args.write_attribution)
    for error in errors:
        print('FAIL', error)
    print(f'asset audit: {len(errors)} problem(s)')
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
