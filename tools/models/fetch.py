"""Download the Poly Haven props listed in models.json into assets-src/models/polyhaven (standard library only).

    python tools/models/fetch.py              # download glTF at 1K (skips files whose MD5 already matches)
    python tools/models/fetch.py --snapshots  # also print the licence and asset pages to PDF (needs Chrome)

Writes assets-src/models/polyhaven/<id>/ (the .gltf, .bin and textures) and sources.json
(author, physical size, URL, MD5 and download date for every file).
"""
import argparse
import datetime
import hashlib
import json
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
CONFIG = Path(__file__).with_name('models.json')
RAW = PROJECT / 'assets-src' / 'models' / 'polyhaven'
LICENCES = PROJECT / 'assets-src' / 'licences'
API = 'https://api.polyhaven.com'
AGENT = {'User-Agent': 'model-fetch/1.0'}
CHROME = [r'C:\Program Files\Google\Chrome\Application\chrome.exe', r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe']


def get_json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as response:
        return json.load(response)


def md5(path):
    digest = hashlib.md5()
    with open(path, 'rb') as handle:
        for block in iter(lambda: handle.read(1 << 20), b''):
            digest.update(block)
    return digest.hexdigest()


def download(url, target, expected):
    if target.exists() and md5(target) == expected:
        return 'cached'
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_suffix(target.suffix + '.part')
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=300) as response, open(partial, 'wb') as out:
        shutil.copyfileobj(response, out)
    if md5(partial) != expected:
        partial.unlink()
        raise RuntimeError(f'MD5 mismatch for {url}')
    partial.replace(target)
    return 'downloaded'


def snapshot(url, target):
    chrome = next((c for c in CHROME if Path(c).is_file()), None)
    if chrome is None:
        print('  Chrome not found: save', url, 'as', target.name, 'by hand')
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([chrome, '--headless=new', '--disable-gpu', '--virtual-time-budget=15000', '--no-pdf-header-footer',
                    f'--print-to-pdf={target}', url], check=True, capture_output=True, timeout=120)
    print('  snapshot', target.name, f'{target.stat().st_size} bytes')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--snapshots', action='store_true')
    args = parser.parse_args(argv)
    config = json.loads(CONFIG.read_text(encoding='utf-8'))
    today = datetime.date.today().isoformat()
    sources = {}
    if args.snapshots:
        snapshot(config['licencePage'], LICENCES / f'{today}_polyhaven-license.pdf')
    for entry in config['models']:
        if entry.get('source') == 'sketchfab':
            continue  # downloaded by hand from Sketchfab (CC-BY); unzipped into assets-src/models/sketchfab/<id>
        ph = entry['polyhaven']
        info, files = get_json(f'{API}/info/{ph}'), get_json(f'{API}/files/{ph}')
        gltf = files['gltf']['1k']['gltf']
        record = {'polyhaven': ph, 'page': f'https://polyhaven.com/a/{ph}', 'name': info['name'], 'authors': info['authors'],
                  'sizeMm': info['dimensions'], 'downloadedOn': today, 'files': {}}
        out = RAW / entry['id']
        status = download(gltf['url'], out / f'{ph}.gltf', gltf['md5'])
        record['files'][f'{ph}.gltf'] = {'url': gltf['url'], 'md5': gltf['md5'], 'bytes': gltf['size']}
        for rel, item in gltf['include'].items():
            status = download(item['url'], out / rel, item['md5'])
            record['files'][rel] = {'url': item['url'], 'md5': item['md5'], 'bytes': item['size']}
        total = sum(f['bytes'] for f in record['files'].values())
        print(f'{entry["id"]:22} {ph:26} {total / 1e6:5.2f} MB  {status}')
        sources[entry['id']] = record
        if args.snapshots:
            snapshot(record['page'], LICENCES / f'{today}_{entry["id"]}.pdf')
    RAW.mkdir(parents=True, exist_ok=True)
    (RAW / 'sources.json').write_text(json.dumps(sources, indent=2) + '\n', encoding='utf-8')
    print('wrote', RAW / 'sources.json')
    return 0


if __name__ == '__main__':
    sys.exit(main())
