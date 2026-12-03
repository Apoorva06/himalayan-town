"""Download the V03 texture set from Poly Haven into assets-src/textures/raw (standard library only).

    python tools/textures/fetch.py              # download (skips files whose MD5 already matches)
    python tools/textures/fetch.py --snapshots  # also print the licence and asset pages to PDF (needs Chrome)

Writes assets-src/textures/raw/<set>/<map>.jpg and assets-src/textures/raw/sources.json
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
CONFIG = Path(__file__).with_name('textures.json')
RAW = PROJECT / 'assets-src' / 'textures' / 'raw'
LICENCES = PROJECT / 'assets-src' / 'licences'
API = 'https://api.polyhaven.com'
AGENT = {'User-Agent': 'texture-fetch/1.0'}
# Poly Haven map name -> our file name. AO and Rough are packed into ORM later; arm is the fallback.
MAPS = {'Diffuse': 'color', 'nor_gl': 'normal', 'AO': 'ao', 'Rough': 'rough'}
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
    partial = target.with_suffix('.part')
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
    try:
        subprocess.run([chrome, '--headless=new', '--disable-gpu', '--virtual-time-budget=15000', '--no-pdf-header-footer',
                        f'--print-to-pdf={target}', url], check=True, capture_output=True, timeout=120)
    except subprocess.TimeoutExpired:  # ML1: a hung page must not lose the downloads; retry the snapshot later
        print('  snapshot timed out: retry, or save', url, 'as', target.name, 'by hand')
        return
    print('  snapshot', target.name, f'{target.stat().st_size} bytes')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--size', default='2k', help='Poly Haven resolution to download (default 2k)')
    parser.add_argument('--snapshots', action='store_true')
    parser.add_argument('--only', nargs='*', help='fetch only these set ids (sources.json keeps the other sets)')
    args = parser.parse_args(argv)
    config = json.loads(CONFIG.read_text(encoding='utf-8'))
    today = datetime.date.today().isoformat()
    sources = json.loads((RAW / 'sources.json').read_text(encoding='utf-8')) if args.only and (RAW / 'sources.json').exists() else {}
    if args.snapshots and not args.only:
        snapshot(config['licencePage'], LICENCES / f'{today}_polyhaven-license.pdf')
    for entry in config['sets']:
        if args.only and entry['id'] not in args.only:
            continue
        ph = entry['polyhaven']
        info, files = get_json(f'{API}/info/{ph}'), get_json(f'{API}/files/{ph}')
        record = {'polyhaven': ph, 'page': f'https://polyhaven.com/a/{ph}', 'name': info['name'],
                  'authors': info['authors'], 'sizeMm': info['dimensions'], 'downloadedOn': today, 'files': {}}
        wanted = dict(MAPS)
        if 'AO' not in files or 'Rough' not in files:  # pack from Poly Haven's own AO/rough/metal map instead
            wanted = {'Diffuse': 'color', 'nor_gl': 'normal', 'arm': 'arm'}
        for ph_map, name in wanted.items():
            item = files[ph_map][args.size]['jpg']
            status = download(item['url'], RAW / entry['id'] / f'{name}.jpg', item['md5'])
            record['files'][name] = {'url': item['url'], 'md5': item['md5'], 'bytes': item['size']}
            print(f'{entry["id"]:18} {name:7} {status}')
        sources[entry['id']] = record
        if args.snapshots:
            snapshot(record['page'], LICENCES / f'{today}_{entry["id"]}.pdf')
    (RAW / 'sources.json').write_text(json.dumps(sources, indent=2) + '\n', encoding='utf-8')
    print('wrote', RAW / 'sources.json')
    return 0


if __name__ == '__main__':
    sys.exit(main())
