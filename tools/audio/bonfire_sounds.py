"""Bonfire sound pools (7 Dec 2026): short CC0 crackles, pops, log-settle knocks and hisses for the generative fire sound.

    python tools/audio/bonfire_sounds.py            # fetch the sources, slice, normalise, encode, merge into the library
    python tools/audio/bonfire_sounds.py --no-fetch # reprocess from assets-src/audio/raw

Uses the library's own pipeline (fetch.py: licence check + licence snapshot + preview download; process.py: onset slicing,
filters, loudness, Opus/WebM + MP3) for the ids below only, then MERGES the results into src/audio/catalogue.json and
public/assets/assets.manifest.json (process.py on its own rewrites both from its full report, which other worktrees own).
The entries are also added to tools/audio/sounds.json, the library's source of truth.
"""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import process as P  # noqa: E402

SOUNDS = [
    {"id": "fire.crackle.a", "cat": "fire", "kind": "pool", "fs": 563766, "pool": {"count": 12, "len": 0.45}, "ch": 1, "hp": 160, "lufs": -30,
     "col": ["bonfire", "spring"], "cap": "[fire crackles]", "title": "Fire crackle one-shots (pool A)"},
    {"id": "fire.crackle.b", "cat": "fire", "kind": "pool", "fs": 680634, "pool": {"count": 12, "len": 0.45}, "ch": 1, "hp": 160, "lufs": -30,
     "col": ["bonfire", "spring"], "cap": "[fire crackles]", "title": "Fire crackle one-shots (pool B)"},
    {"id": "fire.crackle.c", "cat": "fire", "kind": "pool", "fs": 81801, "pool": {"count": 12, "len": 0.4}, "ch": 1, "hp": 160, "lufs": -30,
     "col": ["bonfire", "spring"], "cap": "[fire crackles]", "title": "Fire crackle one-shots (pool C, close)"},
    {"id": "fire.pop", "cat": "fire", "kind": "pool", "fs": 785057, "pool": {"count": 10, "len": 0.6}, "ch": 1, "hp": 120, "lufs": -27,
     "col": ["bonfire", "spring"], "cap": "[a log pops]", "title": "Pinewood pops"},
    {"id": "fire.settle", "cat": "fire", "kind": "pool", "fs": 660298, "pool": {"count": 6, "len": 1.4}, "ch": 1, "hp": 70, "lufs": -31,
     "col": ["bonfire", "spring"], "cap": "[a log settles]", "title": "Log settling (wood knocks in the fire)"},
    {"id": "fire.hiss", "cat": "fire", "kind": "pool", "fs": 563012, "pool": {"count": 5, "len": 2.4}, "ch": 1, "hp": 300, "lufs": -34,
     "col": ["bonfire", "spring"], "cap": "[sap hisses]", "title": "Sap hiss and sizzle"},
]


def save(path, data):
    """The library files' own format: two-space indent, LF line ends."""
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(data, indent=2, ensure_ascii=False) + '\n')


def add_lines(path, entries):
    """sounds.json keeps one sound per line: insert ours after the last sound line."""
    text = path.read_text(encoding='utf-8')
    i = text.index('"sounds": [')
    end = text.index('\n  ]', i)
    out = text[:end] + ''.join(',\n    ' + json.dumps(e, ensure_ascii=False) for e in entries) + text[end:]
    json.loads(out)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--no-fetch', action='store_true')
    a = ap.parse_args()
    cfg = json.loads(P.CONFIG.read_text(encoding='utf-8'))
    known = {s['id'] for s in cfg['sounds']}
    added = [s for s in SOUNDS if s['id'] not in known]
    if added:
        cfg['sounds'].extend(added)
        add_lines(P.CONFIG, added)
    if not a.no_fetch:
        subprocess.run([sys.executable, str(Path(__file__).with_name('fetch.py')), '--only', *[str(s['fs']) for s in SOUNDS]], check=False)
    sources = json.loads((P.RAW / 'sources.json').read_text(encoding='utf-8'))
    report = {}
    for s in SOUNDS:
        if str(s['fs']) not in sources:
            print('  missing source', s['id'], s['fs'])
            continue
        if sources[str(s['fs'])]['licence'] != 'CC0-1.0':
            print('  not CC0, skipped', s['id'])
            continue
        P.build(s, sources, report)
    # the library's own writer, pointed at temporary files, then merged into the real ones
    real_cat, real_man = P.CATALOGUE, P.MANIFEST
    with tempfile.TemporaryDirectory() as tmp:
        tcat, tman = Path(tmp) / 'cat.json', Path(tmp) / 'man.json'
        tman.write_text(json.dumps({'version': 1, 'assets': []}), encoding='utf-8')
        P.CATALOGUE, P.MANIFEST = tcat, tman
        P.write_outputs({'sounds': [s for s in SOUNDS if s['id'] in report], 'slots': [], 'collections': cfg['collections']}, sources, report)
        new_sounds = json.loads(tcat.read_text(encoding='utf-8'))['sounds']
        new_entries = json.loads(tman.read_text(encoding='utf-8'))['assets']
        P.CATALOGUE, P.MANIFEST = real_cat, real_man
    cat = json.loads(real_cat.read_text(encoding='utf-8'))
    ids = {s['id'] for s in new_sounds}
    cat['sounds'] = [s for s in cat['sounds'] if s['id'] not in ids] + new_sounds
    save(real_cat, cat)
    man = json.loads(real_man.read_text(encoding='utf-8'))
    eids = {e['id'] for e in new_entries}
    man['assets'] = [e for e in man['assets'] if e['id'] not in eids] + new_entries
    save(real_man, man)
    print(f'merged {len(new_sounds)} sounds, {len(new_entries)} files')


if __name__ == '__main__':
    main()
