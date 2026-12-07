"""Download the Freesound sources listed in tools/audio/sounds.json (standard library only, no API key).

    python tools/audio/fetch.py            # download missing sources
    python tools/audio/fetch.py --force    # re-check licences and download again

For every source it opens the sound's public page, **verifies the licence** (only CC0 1.0 and CC BY 4.0 are
accepted; NC, Sampling+ and CC BY 3.0 are rejected), saves the page as the licence snapshot
assets-src/licences/<date>_fs<id>.html, and downloads the high-quality preview (Ogg Vorbis, ~192 kbps) to
assets-src/audio/raw/fs<id>.ogg. Metadata (author, title, URL, licence, description) goes to
assets-src/audio/raw/sources.json. Freesound rate-limits, so requests are spaced out.
"""
import argparse
import datetime
import html
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
CONFIG = Path(__file__).with_name('sounds.json')
RAW = PROJECT / 'assets-src' / 'audio' / 'raw'
LICENCES = PROJECT / 'assets-src' / 'licences'
UA = {'User-Agent': 'Mozilla/5.0 (asset-curation script)'}
ALLOWED = {
    'creativecommons.org/publicdomain/zero/1.0': 'CC0-1.0',
    'creativecommons.org/licenses/by/4.0': 'CC-BY-4.0',
}


def get(url, binary=False, tries=5):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                data = r.read()
                return data if binary else data.decode('utf-8', 'replace')
        except Exception as e:  # 429 / transient: back off
            if attempt == tries - 1:
                raise
            print(f'    retry ({e})')
            time.sleep(15 * (attempt + 1))


def page_info(fs_id):
    page = get(f'https://freesound.org/s/{fs_id}/')
    lic_links = set(re.findall(r'href="https?://(creativecommons\.org/[a-z/.0-9-]+?)/?"', page))
    licence = next((ALLOWED[l.rstrip('/')] for l in lic_links if l.rstrip('/') in ALLOWED), None)
    m = lambda pat: (re.search(pat, page) or [None, ''])[1]
    canon = m(r'<link rel="canonical" href="([^"]+)"') or m(r'property="og:url" content="([^"]+)"')
    preview = m(r'(https://cdn\.freesound\.org/previews/\d+/\d+_\d+-hq\.ogg)')
    if not preview:
        lq = m(r'(https://cdn\.freesound\.org/previews/\d+/\d+_\d+)-lq\.(?:mp3|ogg)')
        preview = lq + '-hq.ogg' if lq else ''
    user = m(r'/people/([^/"]+)/sounds/' + str(fs_id))
    return page, {
        'id': fs_id, 'licence': licence, 'licenceLinks': sorted(lic_links), 'user': html.unescape(user),
        'title': html.unescape(m(r'property="og:title" content="([^"]*)"')),
        'description': html.unescape(m(r'name="twitter:description" content="([^"]*)"'))[:400],
        'url': canon or f'https://freesound.org/people/{user}/sounds/{fs_id}/', 'preview': preview,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--only', nargs='*', type=int)
    a = ap.parse_args()
    cfg = json.loads(CONFIG.read_text(encoding='utf-8'))
    ids = sorted({s['fs'] for s in cfg['sounds'] if 'fs' in s})
    if a.only:
        ids = [i for i in ids if i in a.only]
    RAW.mkdir(parents=True, exist_ok=True)
    LICENCES.mkdir(parents=True, exist_ok=True)
    meta_path = RAW / 'sources.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8')) if meta_path.exists() else {}
    today = datetime.date.today().isoformat()
    bad = []
    for fs_id in ids:
        target = RAW / f'fs{fs_id}.ogg'
        if target.exists() and str(fs_id) in meta and not a.force:
            continue
        print('fs', fs_id)
        page, info = page_info(fs_id)
        if not info['licence']:
            print('  REJECTED licence', info['licenceLinks'])
            bad.append((fs_id, info['licenceLinks']))
            meta.pop(str(fs_id), None)
            continue
        (LICENCES / f'{today}_fs{fs_id}.html').write_text(page, encoding='utf-8')
        time.sleep(2)
        target.write_bytes(get(info['preview'], binary=True))
        info['downloaded'] = today
        meta[str(fs_id)] = info
        meta_path.write_text(json.dumps(meta, indent=1, ensure_ascii=False), encoding='utf-8')
        print('  ok', info['licence'], info['user'], '|', info['title'][:60])
        time.sleep(3)
    print(f'{len(ids)} sources, {len(bad)} rejected')
    for b in bad:
        print('  rejected', b)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
