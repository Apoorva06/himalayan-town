"""Fetch the wishing-ritual reference images from Wikimedia Commons (reference only, never shipped).

    python tools/references/wishing_ritual_refs.py          # search, download, write sources.csv

Standard library only. Saves 1280 px copies into docs/visual-references/wishing-ritual/<category>/
(JPGs are git-ignored) and records author, licence and URLs in sources.csv.
"""
import csv
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.error
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'docs' / 'visual-references' / 'wishing-ritual'
API = 'https://commons.wikimedia.org/w/api.php'
UA = {'User-Agent': 'himalayan-town-reference-fetcher/1.0 (educational project)'}
OK_LICENCES = re.compile(r'^(cc0|public domain|pd|cc by(-sa)? [1-4]\.0)', re.I)

# category -> (search queries, how many to keep)
CATEGORIES = {
    '01-wishing-trees': (['intitle:threads intitle:tree intitle:wish', 'intitle:"wishing tree" India',
                          'intitle:Hadimba intitle:deodar', 'intitle:"sacred threads"', 'intitle:banyan intitle:threads',
                          'intitle:Hadimba intitle:temple Manali', 'intitle:"wishing tree"'], 7),
    '02-ribbons-threads': (['intitle:"wish ribbons"', 'intitle:"red thread" intitle:tree', 'intitle:"cotton thread"', 'intitle:"handmade paper"',
                            'intitle:"prayer flags" intitle:Himachal'], 5),
    '03-fir-warm-lights': (['intitle:"Christmas tree" intitle:night intitle:lights', 'intitle:"illuminated" intitle:fir'], 3),
    '04-flowering-cherry': (['intitle:"Prunus cerasoides"', 'intitle:"cherry blossom" intitle:night'], 4),
    '05-woodland-clearings': (['intitle:deodar intitle:forest', 'intitle:"forest clearing"', 'intitle:glade intitle:forest'], 4),
    '06-still-water-dusk': (['intitle:"Dal Lake" intitle:evening', 'intitle:lake intitle:reflection intitle:dusk',
                             'intitle:pond intitle:reflection intitle:night'], 4),
    '07-handwriting': (['intitle:Devanagari intitle:handwriting', 'intitle:"handwritten" intitle:Hindi',
                        'intitle:Devanagari intitle:manuscript', 'intitle:calligraphy intitle:Devanagari', 'intitle:"handwritten letter"'], 4),
    '08-blooming-animation': (['intitle:blooming intitle:"time-lapse"', 'intitle:flower intitle:opening intitle:timelapse',
                               'intitle:blooming intitle:timelapse'], 3),
}
SKIP = re.compile(r'hostage|cover page|logo|bmapb|bsignb|mill|moccasin|coup|resignation|motorcycle', re.I)


def fetch(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 5:
                raise
            time.sleep(int(e.headers.get('Retry-After') or 0) or 10 * (attempt + 1))


def get(params):
    return json.loads(fetch(API + '?' + urllib.parse.urlencode({**params, 'format': 'json'})))


def strip(text):
    return html.unescape(re.sub(r'<[^>]+>', '', text or '')).strip()


def search(query, video):
    data = get({'action': 'query', 'generator': 'search', 'gsrsearch': f'{query} filetype:{"video|bitmap" if video else "bitmap"}',
                'gsrnamespace': 6, 'gsrlimit': 12, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata|size|mime',
                'iiurlwidth': 1280})
    pages = sorted(data.get('query', {}).get('pages', {}).values(), key=lambda p: p.get('index', 0))
    for p in pages:
        info = (p.get('imageinfo') or [{}])[0]
        meta = info.get('extmetadata', {})
        lic = strip(meta.get('LicenseShortName', {}).get('value'))
        if not OK_LICENCES.match(lic) or 'NC' in lic or 'ND' in lic or SKIP.search(p['title']):
            continue
        if not video and info.get('mime') != 'image/jpeg':
            continue
        yield {'title': p['title'][5:], 'author': strip(meta.get('Artist', {}).get('value'))[:120] or 'unknown',
               'license': lic, 'license_url': meta.get('LicenseUrl', {}).get('value', ''),
               'source_page': info.get('descriptionurl', ''), 'original_url': info.get('url', ''),
               'thumb': info.get('thumburl', ''), 'mime': info.get('mime', '')}


def main():
    rows, seen = [], set()
    for cat, (queries, keep) in CATEGORIES.items():
        video = cat.startswith('08')
        got = []
        for q in queries:
            for hit in search(q, video):
                if hit['title'] in seen or len(got) >= keep:
                    continue
                seen.add(hit['title'])
                got.append(hit)
            time.sleep(2)
        for i, hit in enumerate(got, 1):
            slug = re.sub(r'[^a-z0-9]+', '-', hit['title'].rsplit('.', 1)[0].lower()).strip('-')[:50]
            file = ''
            if hit['mime'].startswith('image/') and hit['thumb']:
                file = f'{cat}/{i:02d}_{slug}.jpg'
                (OUT / cat).mkdir(parents=True, exist_ok=True)
                (OUT / file).write_bytes(fetch(hit['thumb']))
                time.sleep(2)
            rows.append({'category': cat, 'file': file, **{k: v for k, v in hit.items() if k not in ('thumb',)},
                         'accessed': time.strftime('%Y-%m-%d')})
            print(cat, '|', hit['title'][:60], '|', hit['license'], '|', hit['author'][:30])
    with open(OUT / 'sources.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    print(len(rows), 'references')


if __name__ == '__main__':
    sys.exit(main())
