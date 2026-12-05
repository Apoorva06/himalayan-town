"""Download only the Whispering Garden's Poly Haven models (CC0) listed in tools/models/models.json, then process them:

    python tools/garden/fetch_models.py
    node tools/models/process.mjs rock-scan-07 rock-scan-09 pot-terracotta

Reuses tools/models/fetch.py (download with MD5 check); writes assets-src/models/polyhaven/sources-garden.json.
"""
import datetime
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'models'))
import fetch as f  # noqa: E402

IDS = ['rock-scan-07', 'rock-scan-09', 'pot-terracotta']

if __name__ == '__main__':
    cfg = json.loads(f.CONFIG.read_text(encoding='utf-8'))
    today = datetime.date.today().isoformat()
    sources = {}
    for e in [m for m in cfg['models'] if m['id'] in IDS]:
        ph = e['polyhaven']
        info, files = f.get_json(f'{f.API}/info/{ph}'), f.get_json(f'{f.API}/files/{ph}')
        g = files['gltf']['1k']['gltf']
        out = f.RAW / e['id']
        f.download(g['url'], out / f'{ph}.gltf', g['md5'])
        for rel, item in g['include'].items():
            f.download(item['url'], out / rel, item['md5'])
        sources[e['id']] = {'polyhaven': ph, 'page': f'https://polyhaven.com/a/{ph}', 'name': info['name'], 'authors': info['authors'],
                            'sizeMm': info['dimensions'], 'downloadedOn': today}
        print(e['id'], ph, sorted(info['authors']), info['dimensions'])
        snap = f.LICENCES / f'{today}_{e["id"]}.pdf'
        try:
            if not snap.exists():
                f.snapshot(f'https://polyhaven.com/a/{ph}', snap)
        except Exception as err:  # noqa: BLE001 - the licence page snapshot is a record, not a blocker
            print('  snapshot failed:', err)
    (f.RAW / 'sources-garden.json').write_text(json.dumps(sources, indent=2) + '\n', encoding='utf-8')
