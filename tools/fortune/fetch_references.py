"""Curated reference gallery for the House of Fortune (brief §13), from Wikimedia Commons only.

    python tools/fortune/fetch_references.py

Standard library only. For each topic it searches Commons, keeps files whose licence is free (public domain, CC0, CC BY,
CC BY-SA) and downloads a 1280 px copy into docs/visual-references/house-of-fortune/<topic>/ (JPGs are git-ignored).
Writes REFERENCES.md and sources.csv (licence, author, URL per image). Reference only: never app assets.
"""
import csv
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs' / 'visual-references' / 'house-of-fortune'
API = 'https://commons.wikimedia.org/w/api.php'
UA = {'User-Agent': 'himalayan-town-reference-fetch/1.0 (open-source game; reference gallery)'}
FREE = re.compile(r'^(public domain|pd|cc0|cc by(-sa)?( \d\.\d)?)', re.I)
TOPICS = [
    ('01-kath-kuni-naggar', 'Naggar and Kath-Kuni architecture, carved verandas', ['Naggar castle', 'Kath kuni architecture', 'Himachal temple wooden veranda carved', 'Naggar Kullu wooden house']),
    ('02-kashmiri-woodwork', 'Kashmiri walnut furniture and pinjrakari lattice', ['Kashmir walnut wood carving', 'Pinjrakari Srinagar', 'Khatamband ceiling Kashmir']),
    ('03-brass-lanterns', 'Antique Indian brass lanterns and lamps', ['brass lantern India antique', 'Indian brass oil lamp', 'hanging lantern brass']),
    ('04-rose-ringed-parakeet', 'Rose-ringed parakeets (Mithu)', ['Psittacula krameri manillensis', 'Rose-ringed parakeet male', 'Psittacula krameri perched']),
    ('05-fortune-cards', 'Fortune-card displays and parrot astrologers', ['parrot astrologer India', 'parrot fortune teller', 'tarot cards table']),
    ('06-astrologer-study', 'Astrologer studies, kundali manuscripts, brass instruments', ['Indian horoscope manuscript', 'Janam patri', 'armillary sphere brass', 'astrolabe brass Indian']),
    ('07-winter-storefronts', 'Winter market storefronts in the hills', ['Manali market winter', 'Mall Road Shimla snow', 'snow shop front night lanterns']),
]
PER_QUERY = 2


def get(params):
    with urllib.request.urlopen(urllib.request.Request(API + '?' + urllib.parse.urlencode({**params, 'format': 'json'}), headers=UA), timeout=60) as r:
        return json.load(r)


def clean(html):
    return re.sub(r'<[^>]+>', '', html or '').strip()


def main():
    rows, seen = [], set()
    for folder, label, queries in TOPICS:
        (OUT / folder).mkdir(parents=True, exist_ok=True)
        for q in queries:
            res = get({'action': 'query', 'generator': 'search', 'gsrsearch': f'{q} filetype:bitmap', 'gsrnamespace': 6, 'gsrlimit': 12,
                       'prop': 'imageinfo', 'iiprop': 'url|extmetadata|size', 'iiurlwidth': 1280})
            pages = sorted(res.get('query', {}).get('pages', {}).values(), key=lambda p: p.get('index', 99))
            kept = 0
            for p in pages:
                if kept >= PER_QUERY or p['title'] in seen:
                    continue
                ii = p['imageinfo'][0]
                meta = ii.get('extmetadata', {})
                lic = clean(meta.get('LicenseShortName', {}).get('value'))
                if not FREE.match(lic) or ii.get('width', 0) < 800:
                    continue
                seen.add(p['title'])
                name = f"{len(rows) + 1:02d}_{re.sub(r'[^a-z0-9]+', '-', p['title'][5:].rsplit('.', 1)[0].lower())[:50]}.jpg"
                target = OUT / folder / name
                if not target.exists():
                    with urllib.request.urlopen(urllib.request.Request(ii.get('thumburl') or ii['url'], headers=UA), timeout=60) as r:
                        target.write_bytes(r.read())
                    time.sleep(0.3)
                rows.append(dict(number=len(rows) + 1, topic=label, file=f'{folder}/{name}', title=p['title'][5:], author=clean(meta.get('Artist', {}).get('value'))[:120],
                                 license=lic, source_page=ii['descriptionurl'], query=q, accessed=time.strftime('%Y-%m-%d')))
                kept += 1
    with (OUT / 'sources.csv').open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)
    lines = ['# House of Fortune: visual references (brief §13)', '',
             'Reference only, never app assets. All images come from Wikimedia Commons under free licences (public domain, CC0, CC BY,',
             'CC BY-SA); the JPG copies are git-ignored and stay local. Regenerate with `python tools/fortune/fetch_references.py`.',
             'Pinterest is used for mood only, as links: see MOOD.md. Machine-readable list: sources.csv.', '']
    for folder, label, _ in TOPICS:
        lines += [f'## {label}', '', '| # | Image | Author | Licence | Source |', '|---|---|---|---|---|']
        for r in rows:
            if r['file'].startswith(folder):
                lines.append(f"| {r['number']} | `{r['file']}` ({r['title']}) | {r['author'] or 'see source'} | {r['license']} | {r['source_page']} |")
        lines.append('')
    (OUT / 'REFERENCES.md').write_text('\n'.join(lines), encoding='utf-8')
    print(f'{len(rows)} references')


if __name__ == '__main__':
    main()
