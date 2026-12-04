"""Build the town sound library from tools/audio/sounds.json.

    python tools/audio/process.py                 # everything (sources must be fetched first: fetch.py)
    python tools/audio/process.py amb.wind        # only ids starting with these prefixes
    python tools/audio/process.py --manifest-only # just rewrite catalogue + manifest from the last report

Per sound: decode at 48 kHz -> high/low-pass -> pick the segment (steadiest window for beds, loudest for long
one-shots, onset slicing for pools) -> seamless loop (2 s equal-power crossfade, 0.25 s wrap-padding) ->
fades -> loudness normalise (loops: integrated LUFS; one-shots: max momentary LUFS; sample peak <= -1.5 dBFS) ->
encode Opus/WebM + MP3 -> seam check of both encodings (AUD-07).
Writes public/assets/audio/<category>/*, src/audio/catalogue.json, assets-src/audio/report.json and the
audio entries of public/assets/assets.manifest.json.
"""
import argparse
import datetime
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import audiolib as A  # noqa: E402
import synth  # noqa: E402

PROJECT = Path(__file__).resolve().parents[2]
CONFIG = Path(__file__).with_name('sounds.json')
RAW = PROJECT / 'assets-src' / 'audio' / 'raw'
WORK = PROJECT / 'assets-src' / 'audio' / 'work'
REPORT = PROJECT / 'assets-src' / 'audio' / 'report.json'
PUBLIC = PROJECT / 'public' / 'assets'
CATALOGUE = PROJECT / 'src' / 'audio' / 'catalogue.json'
MANIFEST = PUBLIC / 'assets.manifest.json'
CAT_DIR = {'ambient': 'ambient', 'nature': 'nature', 'footsteps': 'footsteps', 'fire': 'fire', 'bells': 'bells',
           'water': 'water', 'cafe': 'cafe', 'games': 'games', 'fortune': 'fortune', 'letters': 'letters',
           'ritual': 'ritual', 'ui': 'ui'}
PEAK_CEILING_DB = -1.5


def file_stem(sid):
    return sid.split('.', 1)[1].replace('.', '-') if '.' in sid else sid


def source_audio(s, sources):
    if 'synth' in s:
        n = s.get('variants', 1)
        return [synth.render(s['synth'], v) for v in range(n)]
    meta = sources.get(str(s['fs']))
    if not meta:
        raise RuntimeError(f'{s["id"]}: source fs{s["fs"]} not fetched or licence rejected')
    return A.decode(RAW / f'fs{s["fs"]}.ogg', s.get('ch', 1), s.get('hp'), s.get('lp'))


def shape(s, x):
    """Return a list of (samples, loopStart, loopEnd) clips."""
    kind = s['kind']
    if kind == 'loop':
        dur = s.get('dur', 30)
        xfade = min(2.0, dur / 6)
        avail = len(x) / A.SR - xfade - 0.1
        if avail < dur:
            dur = round(avail, 2)
        start = s['start'] if 'start' in s else A.calm_window(x, dur + xfade)
        start = min(start, len(x) / A.SR - dur - xfade - 0.01)
        y, ls, le = A.make_loop(x, dur, max(0.0, start), xfade)
        return [(y, ls, le)]
    if kind == 'pool':
        p = s['pool']
        return [(c, None, None) for c in A.slices(x, p['count'], p['len'])]
    # one-shot
    if 'dur' in s:
        start = s['start'] if 'start' in s else A.loud_window(x, s['dur'])
        x = x[int(start * A.SR):int((start + s['dur']) * A.SR)]
        return [(A.fade(x, 0.02, min(0.8, s['dur'] / 5)), None, None)]
    y = A.trim(x)[:int(10 * A.SR)]
    return [(A.fade(y, 0.004, min(0.15, len(y) / A.SR / 4)), None, None)]


def normalise(s, y, tmp):
    m = A.loudness_np(y)
    measured = m['integrated'] if s['kind'] == 'loop' else m['momentaryMax']
    gain_db = s['lufs'] - measured
    peak_db = m['truePeak'] + gain_db
    if peak_db > PEAK_CEILING_DB:
        gain_db -= peak_db - PEAK_CEILING_DB
    y = y * 10 ** (gain_db / 20)
    A.write_wav(tmp, y)
    return y, {'target': s['lufs'], 'integrated': round(m['integrated'] + gain_db, 1),
               'momentaryMax': round(m['momentaryMax'] + gain_db, 1), 'truePeak': round(m['truePeak'] + gain_db, 1),
               'gainDb': round(gain_db, 1), 'limitedByPeak': bool(peak_db > PEAK_CEILING_DB)}


def build(s, sources, report):
    xs = source_audio(s, sources)
    clips = []
    for x in (xs if isinstance(xs, list) else [xs]):
        if x.shape[1] != s.get('ch', 1):
            x = x.mean(axis=1, keepdims=True) if s.get('ch', 1) == 1 else np.repeat(x, 2, axis=1)
        clips += shape(s, x)
    if not clips:
        raise RuntimeError(f'{s["id"]}: no usable clips')
    folder = PUBLIC / 'audio' / CAT_DIR[s['cat']]
    WORK.mkdir(parents=True, exist_ok=True)
    variants = []
    for i, (y, ls, le) in enumerate(clips):
        stem = file_stem(s['id']) + (f'-{i + 1:02d}' if len(clips) > 1 else '')
        tmp = WORK / f'{stem}.wav'
        y, lv = normalise(s, y, tmp)
        enc = A.encode(tmp, folder / stem, y.shape[1])
        v = {'file': f'audio/{CAT_DIR[s["cat"]]}/{stem}', 'dur': round(len(y) / A.SR, 3),
             'bytes': {k: A.file_size(p) for k, p in enc.items()}, 'loudness': lv}
        if ls is not None:
            v['loopStart'], v['loopEnd'] = round(ls, 6), round(le, 6)
            v['seam'] = {k: A.seam_check(p, y, ls, le) for k, p in enc.items()}
        if s['cat'] == 'cafe' and s['id'].startswith('cafe.adrak'):
            v['bands'] = A.band_energy(y)
        variants.append(v)
    report[s['id']] = variants
    print(f'  {s["id"]}: {len(variants)} file(s), {sum(v["bytes"]["webm"] for v in variants) // 1024} KB webm')


def attribution(meta):
    return (f'"{meta["title"].rsplit(" by ", 1)[0]}" by {meta["user"]} ({meta["url"]}), licensed CC BY 4.0. '
            'Trimmed, filtered, loudness-normalised and re-encoded for the Himalayan Virtual Town.')


def write_outputs(cfg, sources, report):
    today = datetime.date.today().isoformat()
    sounds, entries = [], []
    for s in cfg['sounds']:
        if s['id'] not in report:
            continue
        variants = report[s['id']]
        if 'fs' in s:
            meta = sources[str(s['fs'])]
            src = {'licence': meta['licence'], 'author': meta['user'], 'url': meta['url'],
                   'title': meta['title'].rsplit(' by ', 1)[0]}
            if meta['licence'] == 'CC-BY-4.0':
                src['attribution'] = attribution(meta)
        else:
            src = {'licence': 'own-work', 'author': 'Himalayan Town project (own work)', 'url': 'own-work',
                   'title': f'synth.py: {s["synth"]}'}
        sounds.append({
            'id': s['id'], 'category': s['cat'], 'kind': s['kind'], 'title': s['title'],
            'caption': s.get('cap'), 'collections': s['col'], 'channels': s.get('ch', 1),
            'loop': s['kind'] == 'loop', 'source': src,
            'variants': [{k: v[k] for k in ('file', 'dur', 'loopStart', 'loopEnd', 'bytes') if k in v} |
                         {'lufs': v['loudness']['integrated'] if s['kind'] == 'loop' else v['loudness']['momentaryMax'],
                          'truePeak': v['loudness']['truePeak']} for v in variants],
        })
        for v in variants:
            for ext in ('webm', 'mp3'):
                long_clip = s['kind'] == 'loop' or v['dur'] > 6 or (s.get('ch', 1) == 2 and v['dur'] > 4)
                e = {'id': f'audio-{v["file"].split("/", 2)[2]}-{ext}', 'file': f'{v["file"]}.{ext}', 'kind': 'audio',
                     'source': src['url'], 'author': src['author'], 'license': src['licence'], 'addedOn': today,
                     'budget': 'audio-bed' if long_clip else 'audio-oneshot'}
                if 'fs' in s:
                    e['modifications'] = ('From the Freesound high-quality preview; trimmed/sliced, filtered, '
                                          + ('looped with a crossfade, ' if s['kind'] == 'loop' else '')
                                          + f'loudness-normalised, encoded to {"Opus/WebM" if ext == "webm" else "MP3"} '
                                          'by tools/audio/process.py.')
                    if src['licence'] == 'CC-BY-4.0':
                        e['attributionText'] = src['attribution']
                else:
                    e['modifications'] = f'Synthesised with numpy by tools/audio/synth.py ({s["synth"]}), own design.'
                entries.append(e)
    for slot in cfg['slots']:
        sounds.append({'id': slot['id'], 'category': slot['cat'], 'kind': 'slot', 'title': slot['title'],
                       'caption': None, 'collections': slot['col'], 'channels': 2, 'loop': False,
                       'source': {'licence': 'none', 'author': '', 'url': '', 'title': 'Empty placeholder slot'},
                       'variants': []})
    catalogue = {'_doc': 'Generated by tools/audio/process.py from tools/audio/sounds.json. Do not edit by hand.',
                 'formats': ['webm', 'mp3'], 'collections': cfg['collections'], 'sounds': sounds}
    CATALOGUE.write_text(json.dumps(catalogue, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    keep = [a for a in manifest['assets'] if not a['file'].startswith('audio/')]
    old = {a['id']: a for a in manifest['assets'] if a['file'].startswith('audio/')}
    for e in entries:  # keep the original addedOn date for files that already existed
        if e['id'] in old:
            e['addedOn'] = old[e['id']]['addedOn']
    manifest['assets'] = keep + sorted(entries, key=lambda e: e['file'])
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'catalogue: {len(sounds)} sounds; manifest: {len(entries)} audio entries')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('prefixes', nargs='*')
    ap.add_argument('--manifest-only', action='store_true')
    a = ap.parse_args()
    cfg = json.loads(CONFIG.read_text(encoding='utf-8'))
    sources = json.loads((RAW / 'sources.json').read_text(encoding='utf-8')) if (RAW / 'sources.json').exists() else {}
    report = json.loads(REPORT.read_text(encoding='utf-8')) if REPORT.exists() else {}
    failed = []
    if not a.manifest_only:
        for s in cfg['sounds']:
            if a.prefixes and not any(s['id'].startswith(p) for p in a.prefixes):
                continue
            try:
                for old in report.get(s['id'], []):  # remove stale variant files
                    for ext in ('webm', 'mp3'):
                        (PUBLIC / f'{old["file"]}.{ext}').unlink(missing_ok=True)
                build(s, sources, report)
            except Exception as e:  # keep going; report at the end
                print(f'  FAILED {s["id"]}: {e}')
                failed.append(s['id'])
                report.pop(s['id'], None)
        REPORT.write_text(json.dumps(report, indent=1), encoding='utf-8')
    write_outputs(cfg, sources, report)
    if failed:
        print('failed:', failed)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
