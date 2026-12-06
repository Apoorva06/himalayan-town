"""Bring the stream branch's sounds (public/assets/audio/stream/*.mp3, W08.1) into the shared sound catalogue.

    python tools/audio/catalogue_stream.py

The MP3 files are kept exactly as they are (the stream plays them); each gets the Opus/WebM twin the catalogue requires
(48 kb/s stereo, same audio), measured duration, loudness and true peak, loop points 0.25 s inside each end (the stream
cross-fades its own seam at run time), a catalogue entry in the 'stream' collection and a manifest entry for the WebM
file (the MP3's entry already exists). Idempotent: re-running replaces the same entries.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import audiolib as A  # noqa: E402

PROJECT = Path(__file__).resolve().parents[2]
ASSETS = PROJECT / 'public' / 'assets'
CATALOGUE = PROJECT / 'src' / 'audio' / 'catalogue.json'
MANIFEST = ASSETS / 'assets.manifest.json'

SOUNDS = {  # file stem -> (catalogue id, title, caption)
    'cascade-fall': ('water.stream.cascade_fall', 'Small cascade at the mill (stream)', '[water tumbles over stones]'),
    'rocky-rush': ('water.stream.rocky_rush', 'Strong mountain stream (stream)', '[a mountain stream rushes]'),
    'spring-trickle': ('water.stream.spring_trickle', 'Babbling brook from the spring (stream)', '[a brook babbles]'),
    'village-murmur': ('water.stream.village_murmur', 'Small creek, village stretch (stream)', '[a creek murmurs]'),
}


def duration(path):
    """Decoded length (the MP3 header's estimate is wrong for variable-bitrate files)."""
    return round(len(A.decode(str(path))) / A.SR, 3)


def main():
    cat = json.loads(CATALOGUE.read_text(encoding='utf-8'))
    man = json.loads(MANIFEST.read_text(encoding='utf-8'))
    by_file = {a['file']: a for a in man['assets']}
    for stem, (sid, title, caption) in SOUNDS.items():
        mp3 = ASSETS / 'audio' / 'stream' / f'{stem}.mp3'
        webm = mp3.with_suffix('.webm')
        if not mp3.exists():
            raise SystemExit(f'missing {mp3}')
        A.run(['-y', '-i', str(mp3), '-c:a', 'libopus', '-b:a', '48k', '-ac', '2', '-vbr', 'on', str(webm)])
        dur, lv = duration(mp3), A.loudness(str(mp3))
        src = by_file[f'audio/stream/{stem}.mp3']
        entry = {
            'id': sid, 'category': 'water', 'kind': 'loop', 'title': title, 'caption': caption, 'collections': ['stream'],
            'channels': 2, 'loop': True,
            'source': {'licence': src['license'], 'author': src['author'].replace(' (Freesound)', ''), 'url': src['source'], 'title': title},
            'variants': [{'file': f'audio/stream/{stem}', 'dur': dur, 'loopStart': 0.25, 'loopEnd': round(dur - 0.25, 3),
                          'bytes': {'webm': webm.stat().st_size, 'mp3': mp3.stat().st_size},
                          'lufs': lv['integrated'], 'truePeak': lv['truePeak']}],
        }
        cat['sounds'] = [s for s in cat['sounds'] if s['id'] != sid] + [entry]
        w = dict(src)
        w.update({'id': f'{src["id"]}-webm', 'file': f'audio/stream/{stem}.webm',
                  'modifications': src.get('modifications', '') + ' Opus/WebM twin of the same MP3 for the shared sound catalogue (tools/audio/catalogue_stream.py, 48 kb/s).'})
        man['assets'] = [a for a in man['assets'] if a['id'] != w['id']] + [w]
        print(sid, dur, 's', lv, webm.stat().st_size, 'B webm')
    CATALOGUE.write_text(json.dumps(cat, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    MANIFEST.write_text(json.dumps(man, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
