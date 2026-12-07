"""The generative café crowd: many short voice / murmur fragments instead of one looped murmur bed.

    python tools/audio/crowd.py            # fetch (licence-checked), cut, normalise, encode, catalogue
    python tools/audio/crowd.py --dry-run  # only list what would be fetched

Sources: CC0 Freesound recordings of cafés and restaurants (different rooms, different speakers). Each source gives a
pool of 2-5 s fragments cut from its busiest stretches with soft 0.25 s / 0.45 s fades, normalised to the same
momentary loudness and encoded Opus/WebM + MP3 (mono). The town engine plays them at random from a few spots around
the tables (src/anim/town/crowd.ts). Licences are verified on each sound's page (only CC0 accepted here) and the page
is saved as a snapshot in assets-src/licences/. Appends its own catalogue and manifest entries; touches nothing else.
"""
import argparse
import datetime
import json
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import audiolib as A  # noqa: E402
import fetch as F  # noqa: E402

PROJECT = Path(__file__).resolve().parents[2]
RAW = PROJECT / 'assets-src' / 'audio' / 'raw'
LIC = PROJECT / 'assets-src' / 'licences'
WORK = PROJECT / 'assets-src' / 'audio' / 'work'
PUBLIC = PROJECT / 'public' / 'assets'
CATALOGUE = PROJECT / 'src' / 'audio' / 'catalogue.json'
MANIFEST = PUBLIC / 'assets.manifest.json'
COLS = ['cafe', 'intl_cafe', 'mountain_table', 'kashmiri']

# (catalogue id, Freesound id, fragments, description)
POOLS = [
    ('crowd.voices.restaurant', 162676, 6, 'Indian restaurant atmosphere'),
    ('crowd.voices.cafe', 509950, 5, 'bustling café'),
    ('crowd.voices.coffeeshop', 457895, 5, 'coffee-shop chatter'),
    ('crowd.voices.bakery', 455567, 5, 'crowded bakery'),
    ('crowd.voices.walla', 757318, 4, 'indistinct interior walla'),
]
ONESHOTS = [('cafe.chair.creak', 556763, 'Chair creak (wooden)', '[a chair creaks]')]
LUFS_FRAGMENT, LUFS_CREAK, PEAK = -30, -32, -1.5


def fetch(fs_id):
    target = RAW / f'fs{fs_id}.ogg'
    meta_path = RAW / 'crowd_sources.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8')) if meta_path.exists() else {}
    if target.exists() and str(fs_id) in meta:
        return meta[str(fs_id)]
    page, info = F.page_info(fs_id)
    if info['licence'] != 'CC0-1.0':
        raise SystemExit(f'fs{fs_id}: licence {info["licenceLinks"]} is not CC0: rejected')
    today = datetime.date.today().isoformat()
    LIC.mkdir(parents=True, exist_ok=True); RAW.mkdir(parents=True, exist_ok=True)
    (LIC / f'{today}_fs{fs_id}.html').write_text(page, encoding='utf-8')
    time.sleep(2)
    target.write_bytes(F.get(info['preview'], binary=True))
    info['downloaded'] = today
    meta[str(fs_id)] = info
    meta_path.write_text(json.dumps(meta, indent=1, ensure_ascii=False), encoding='utf-8')
    time.sleep(3)
    return info


def fragments(x, count, seed, lo=2.0, hi=5.0):
    """`count` windows of 2-5 s from the busiest, steadiest parts, spread across the recording (different voices)."""
    rng = np.random.default_rng(seed)
    e = A.env_db(x)  # 10 ms hops
    n = len(x) / A.SR
    out, used = [], []
    for k in range(count * 6):
        if len(out) >= count:
            break
        length = float(rng.uniform(lo, hi))
        start = float(rng.uniform(0.5, max(0.6, n - length - 0.5)))
        if any(abs(start - u) < 3.5 for u in used):
            continue
        seg_e = e[int(start / 0.01):int((start + length) / 0.01)]
        if len(seg_e) == 0 or np.median(seg_e) < e.max() - 22:  # skip quiet gaps
            continue
        used.append(start)
        seg = x[int(start * A.SR):int((start + length) * A.SR)]
        out.append(A.fade(seg, 0.25, 0.45))
    return out


def normalise(y, lufs):
    m = A.loudness_np(y)
    gain = lufs - m['momentaryMax']
    if m['truePeak'] + gain > PEAK:
        gain -= m['truePeak'] + gain - PEAK
    y = y * 10 ** (gain / 20)
    return y, round(m['integrated'] + gain, 1), round(m['truePeak'] + gain, 1)


def encode(y, stem, folder='cafe'):
    WORK.mkdir(parents=True, exist_ok=True)
    tmp = WORK / f'{stem}.wav'
    A.write_wav(tmp, y)
    enc = A.encode(tmp, PUBLIC / 'audio' / folder / stem, y.shape[1])
    return f'audio/{folder}/{stem}', {k: A.file_size(v) for k, v in enc.items()}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    if a.dry_run:
        for p in POOLS + ONESHOTS:
            print(p)
        return
    cat = json.loads(CATALOGUE.read_text(encoding='utf-8'))
    man = json.loads(MANIFEST.read_text(encoding='utf-8'))
    today = datetime.date.today().isoformat()
    new_sounds, new_assets = [], []

    def add(sid, kind, title, caption, info, variants, extra=''):
        new_sounds.append({'id': sid, 'category': 'cafe', 'kind': kind, 'title': title, 'caption': caption, 'collections': COLS,
                           'channels': 1, 'loop': False,
                           'source': {'licence': 'CC0-1.0', 'author': info['user'], 'url': info['url'], 'title': info['title']},
                           'variants': variants})
        for v in variants:
            for ext in ('webm', 'mp3'):
                new_assets.append({'id': f'audio-{v["file"].split("/")[-1]}-{ext}', 'file': f'{v["file"]}.{ext}', 'kind': 'audio',
                                   'source': info['url'], 'author': f'{info["user"]} (Freesound)', 'license': 'CC0-1.0', 'addedOn': today,
                                   'modifications': f'Freesound HQ preview of "{info["title"]}" (CC0, licence snapshot assets-src/licences/*_fs{info["id"]}.html): {extra} '
                                                    'cut, faded, high/low-passed, normalised and encoded by tools/audio/crowd.py.',
                                   'budget': 'audio-oneshot'})

    for sid, fs_id, count, desc in POOLS:
        info = fetch(fs_id)
        x = A.decode(str(RAW / f'fs{fs_id}.ogg'), channels=1, hp=150, lp=6500)
        clips = fragments(x, count, seed=fs_id)
        variants = []
        for i, c in enumerate(clips):
            y, lufs, tp = normalise(c, LUFS_FRAGMENT)
            f, sizes = encode(y, f'{sid.split(".", 1)[1].replace(".", "-")}-{i + 1:02d}')
            variants.append({'file': f, 'dur': round(len(y) / A.SR, 3), 'bytes': sizes, 'lufs': lufs, 'truePeak': tp})
        add(sid, 'pool', f'Café crowd fragments: {desc}', '[quiet conversation]', info, variants, f'{len(variants)} fragments of 2-5 s from the busiest stretches;')
        print(sid, len(variants), 'fragments', [v['dur'] for v in variants])
    for sid, fs_id, title, caption in ONESHOTS:
        info = fetch(fs_id)
        x = A.trim(A.decode(str(RAW / f'fs{fs_id}.ogg'), channels=1, hp=80))
        start = A.loud_window(x, 1.6)
        y, lufs, tp = normalise(A.fade(x[int(start * A.SR):int((start + 1.6) * A.SR)], 0.01, 0.3), LUFS_CREAK)
        f, sizes = encode(y, sid.split('.', 1)[1].replace('.', '-'))
        add(sid, 'oneshot', title, caption, info, [{'file': f, 'dur': round(len(y) / A.SR, 3), 'bytes': sizes, 'lufs': lufs, 'truePeak': tp}], 'the loudest 1.6 s;')
        print(sid, 'ok')
    ids = {s['id'] for s in new_sounds}
    cat['sounds'] = [s for s in cat['sounds'] if s['id'] not in ids] + new_sounds
    files = {x['file'] for x in new_assets}
    man['assets'] = [x for x in man['assets'] if x['file'] not in files] + new_assets
    CATALOGUE.write_text(json.dumps(cat, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    MANIFEST.write_text(json.dumps(man, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
