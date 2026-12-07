"""Fetch CC0 scanned rock models from Poly Haven (geometry only: .gltf + .bin at 1k) into assets-src/rocks/ (git-ignored).

python tools/stream/fetch_rocks.py      then   node tools/stream/build_rocks.mjs
Poly Haven assets are CC0 (https://polyhaven.com/license). Textures are not downloaded: the stream draws the rocks with the
shared library's stone material plus the stream surface layer (wet line, moss, snow).
"""
import json, urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'assets-src' / 'rocks'
UA = {'User-Agent': 'HimalayanTownAssetFetch/1.0'}
IDS = ['rock_moss_set_01', 'rock_moss_set_02', 'boulder_01', 'rock_07', 'rock_09', 'stone_01']


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    info = {}
    for aid in IDS:
        meta = json.loads(get(f'https://api.polyhaven.com/info/{aid}'))
        files = json.loads(get(f'https://api.polyhaven.com/files/{aid}'))
        g = files['gltf']['1k']['gltf']
        folder = OUT / aid
        folder.mkdir(exist_ok=True)
        (folder / f'{aid}.gltf').write_bytes(get(g['url']))
        for rel, inc in g.get('include', {}).items():
            if rel.endswith('.bin'):
                (folder / rel).parent.mkdir(parents=True, exist_ok=True)
                (folder / rel).write_bytes(get(inc['url']))
        info[aid] = {'name': meta.get('name'), 'authors': list(meta.get('authors', {}).keys()), 'source': f'https://polyhaven.com/a/{aid}', 'licence': 'CC0-1.0'}
        print(aid, meta.get('polycount'), info[aid]['authors'])
    (OUT / 'sources.json').write_text(json.dumps(info, indent=2), encoding='utf-8')
    (Path(__file__).parent / 'rocks_sources.json').write_text(json.dumps(info, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
