"""Fetch free-licence Himalayan stream reference photos from Wikimedia Commons (stdlib only).

python tools/stream/fetch_references.py            # search, download 1280 px copies, write sources.csv
Photos land in docs/visual-references/stream/<section>/ (git-ignored JPGs); sources.csv, REFERENCES.md and index.html are tracked.
Only CC0, public domain, CC BY and CC BY-SA files are kept (references, never shipped as app assets).
"""
import csv, hashlib, json, re, sys, time, urllib.parse, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'docs' / 'visual-references' / 'stream'
API = 'https://commons.wikimedia.org/w/api.php'
UA = {'User-Agent': 'HimalayanTownReferenceStudy/1.0 (educational reference fetch; python urllib)'}
OK = re.compile(r'^(cc0|public domain|pd|cc by(-sa)? [0-9.]+)', re.I)

SECTIONS = {
    '1-waterfall': ['Jogini falls Vashisht', 'Rahala falls Manali', 'waterfall Kullu valley', 'waterfall Kashmir mountain'],
    '2-rocky-upstream': ['Parvati River Kasol', 'Parvati River Manikaran', 'Solang Nala', 'Beas River Manali boulders', 'Manalsu River'],
    '3-spring-pool': ['Verinag spring', 'Kokernag spring', 'Chashme Shahi spring', 'spring pool Himachal'],
    '4-cafe-side': ['Old Manali', 'Manali Manalsu river houses', 'Kasol riverside', 'Tosh village river', 'wooden house river Himachal'],
    '5-village-stretch': ['stream village Kashmir', 'Naggar stream', 'Pahalgam Lidder stream', 'village stream Himachal'],
    '6-bridge-steps': ['wooden footbridge Himachal', 'wooden bridge stream Kashmir', 'log bridge Himalaya stream', 'stone steps deodar forest'],
    '7-cascade': ['Jogini Falls', 'Jogini waterfall Vashisht', 'Rahala Falls', 'cascade stream Himachal Pradesh', 'Jana waterfall Naggar'],
    '8-ice-snow-edges': ['Beas River winter snow', 'Lidder River winter Pahalgam', 'Sonamarg winter river', 'Solang valley snow stream', 'frozen stream Himachal'],
    '9-night-lantern': ['Manali evening lights', 'Mussoorie night', 'Srinagar night', 'Diwali diya night', 'Old Manali night', 'Landour night', 'Manali night snow', 'lantern night village India'],
}
PER_SECTION = 4


def get(params):
    url = API + '?' + urllib.parse.urlencode({**params, 'format': 'json'})
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
        return json.load(r)


def strip(html):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html or '')).strip()


def search(query):
    data = get({'action': 'query', 'generator': 'search', 'gsrsearch': f'{query} filetype:bitmap', 'gsrnamespace': 6, 'gsrlimit': 8,
                'prop': 'imageinfo', 'iiprop': 'url|extmetadata|size|mime', 'iiurlwidth': 1280})
    pages = sorted(data.get('query', {}).get('pages', {}).values(), key=lambda p: p.get('index', 99))
    return pages


def main():
    only = set(sys.argv[1:])
    rows, seen = [], set()
    old = ROOT / 'sources.csv'
    if only and old.exists():  # top up: keep the earlier rows and their files
        rows = [r for r in csv.DictReader(open(old, encoding='utf-8'))]
        seen = {f"File:{r['title']}" for r in rows}
    for section, queries in SECTIONS.items():
        if only and section not in only:
            continue
        folder = ROOT / section
        folder.mkdir(parents=True, exist_ok=True)
        kept = sum(r['section'] == section for r in rows)
        for q in queries:
            if kept >= PER_SECTION:
                break
            try:
                pages = search(q)
            except Exception as e:  # network hiccup: carry on with the next query
                print('search failed', q, e, file=sys.stderr)
                continue
            for p in pages:
                if kept >= PER_SECTION or p['title'] in seen:
                    continue
                ii = (p.get('imageinfo') or [{}])[0]
                meta = ii.get('extmetadata', {})
                lic = strip(meta.get('LicenseShortName', {}).get('value', ''))
                # wildlife close-ups and street scenes are not stream references
                if re.search(r'dipper|redstart|forktail|car|traffic|Old Manali 2\.|temple|unsplash|solarisgirl', p['title'], re.I):
                    continue
                if not OK.match(lic) or ii.get('mime') != 'image/jpeg':
                    continue
                seen.add(p['title'])
                name = re.sub(r'[^a-z0-9]+', '-', p['title'][5:].rsplit('.', 1)[0].lower()).strip('-')[:60]
                path = folder / f'{kept + 1:02d}_{name}.jpg'
                while path.exists():
                    kept += 1
                    path = folder / f'{kept + 1:02d}_{name}.jpg'
                try:
                    req = urllib.request.Request(ii['thumburl'], headers=UA)
                    with urllib.request.urlopen(req, timeout=60) as r:
                        blob = r.read()
                except Exception as e:
                    print('download failed', p['title'], e, file=sys.stderr)
                    continue
                path.write_bytes(blob)
                kept += 1
                rows.append({'section': section, 'file': f'{section}/{path.name}', 'query': q, 'title': p['title'][5:],
                             'author': strip(meta.get('Artist', {}).get('value', ''))[:120], 'license': lic,
                             'license_url': meta.get('LicenseUrl', {}).get('value', ''), 'source_page': ii.get('descriptionurl', ''),
                             'description': strip(meta.get('ImageDescription', {}).get('value', ''))[:200],
                             'original_px': f"{ii.get('width')}x{ii.get('height')}", 'sha1': hashlib.sha1(blob).hexdigest(),
                             'accessed': date.today().isoformat()})
                print(section, '|', lic, '|', p['title'][5:])
                time.sleep(0.4)
    with open(ROOT / 'sources.csv', 'w', newline='', encoding='utf-8') as f:
        rows.sort(key=lambda r: r['file'])
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print(len(rows), 'photos')


if __name__ == '__main__':
    main()
