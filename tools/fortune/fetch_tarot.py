"""Fetch the 78 Rider-Waite-Smith (1909) card scans from Wikimedia Commons and record their public-domain status.

    python tools/fortune/fetch_tarot.py

Standard library only. Source: Category:Rider-Waite tarot deck (Roses & Lilies) (scans of the 1909 deck; art by Pamela
Colman Smith, d. 1951; published 1909). For each file the Commons licence template is read through the API (extmetadata)
and the run fails unless every file is marked public domain. Thumbnails (340 px wide) go to assets-src/fortune/tarot/
(git-ignored); the per-file record goes to docs/fortune/tarot_sources.json (committed). tools/fortune/tarot_atlas.py
packs them into the shipped KTX2 atlas.
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
OUT = PROJECT / 'assets-src' / 'fortune' / 'tarot'
RECORD = PROJECT / 'docs' / 'fortune' / 'tarot_sources.json'
API = 'https://commons.wikimedia.org/w/api.php'
CATEGORY = 'Category:Rider-Waite tarot deck (Roses & Lilies)'
UA = {'User-Agent': 'himalayan-town-asset-fetch/1.0 (open-source game; asset provenance check)'}
WIDTH = 340


def get(params):
    url = API + '?' + urllib.parse.urlencode({**params, 'format': 'json'})
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.load(r)


def card_id(title):
    """'File:RWS1909 - 00 Fool.jpeg' -> 'major-00'; 'File:RWS1909 - Cups 01.jpeg' -> 'cups-01'."""
    stem = title.split(' - ', 1)[1].rsplit('.', 1)[0]
    head, *rest = stem.split(' ')
    return f'major-{head}' if head.isdigit() else f'{head.lower()}-{rest[0]}'


def main():
    members = get({'action': 'query', 'list': 'categorymembers', 'cmtitle': CATEGORY, 'cmtype': 'file', 'cmlimit': 200})
    titles = sorted(m['title'] for m in members['query']['categorymembers'] if m['title'].startswith('File:RWS1909 - '))
    if len(titles) != 78:
        sys.exit(f'expected 78 cards, found {len(titles)}')
    OUT.mkdir(parents=True, exist_ok=True)
    records = []
    for i in range(0, len(titles), 25):
        info = get({'action': 'query', 'titles': '|'.join(titles[i:i + 25]), 'prop': 'imageinfo',
                    'iiprop': 'url|extmetadata|size', 'iiurlwidth': WIDTH})
        for page in info['query']['pages'].values():
            ii = page['imageinfo'][0]
            meta = ii.get('extmetadata', {})
            val = lambda k: meta.get(k, {}).get('value', '')  # noqa: E731
            licence = val('LicenseShortName')
            pd = 'public domain' in licence.lower() or val('License').lower().startswith('pd')
            cid = card_id(page['title'])
            target = OUT / f'{cid}.jpg'
            if not target.exists():
                with urllib.request.urlopen(urllib.request.Request(ii['thumburl'], headers=UA), timeout=60) as r:
                    target.write_bytes(r.read())
                time.sleep(0.2)
            records.append({'id': cid, 'title': page['title'], 'page': ii['descriptionurl'], 'original': ii['url'],
                            'originalSize': [ii['width'], ii['height']], 'licence': licence, 'licenceCode': val('License'),
                            'publicDomain': pd, 'artist': 'Pamela Colman Smith (1878-1951); published by William Rider & Son, 1909',
                            'checkedOn': time.strftime('%Y-%m-%d')})
    records.sort(key=lambda r: r['id'])
    RECORD.parent.mkdir(parents=True, exist_ok=True)
    RECORD.write_text(json.dumps({'source': 'https://commons.wikimedia.org/wiki/' + CATEGORY.replace(' ', '_'), 'basis':
        'First published 1909 (public domain in the US: published before 1930); artist Pamela Colman Smith died 1951, so '
        'public domain in life+70 countries since 1 Jan 2022, including India (life+60). Each file below is tagged public '
        'domain on Commons.', 'cards': records}, indent=1), encoding='utf-8')
    bad = [r['id'] for r in records if not r['publicDomain']]
    print(f'{len(records)} cards, {len(records) - len(bad)} public domain' + (f'; NOT PD: {bad}' if bad else ''))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
