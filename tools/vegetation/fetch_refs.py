"""Download reference photos (study only) and flowering data for the vegetation library. Standard library only.

    python tools/vegetation/fetch_refs.py                # photos + REFERENCES.md per folder + phenology.json
    python tools/vegetation/fetch_refs.py --phenology    # only the iNaturalist flowering-month data

Photos: Wikimedia Commons (file search) and iNaturalist (research-grade observations), freely licensed only
(CC0, CC-BY, CC-BY-SA, public domain); Kullu and Himachal observations first. They go to docs/visual-references/<folder>/
(git-ignored *.jpg); each folder's REFERENCES.md records licence, author and source URL. Never shipped.

Phenology: for each plant, iNaturalist observation counts per month in Himachal Pradesh, all observations and those
annotated "Flowering", written to docs/visual-references/flowers/phenology.json (evidence for SEASONS.md).
"""
import argparse
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
CONFIG = Path(__file__).with_name('references.json')
OUT = PROJECT / 'docs' / 'visual-references'
AGENT = {'User-Agent': 'reference-study-fetch/1.0 (educational reference collection; python urllib)'}
COMMONS = 'https://commons.wikimedia.org/w/api.php'
INAT = 'https://api.inaturalist.org/v1'
FREE = re.compile(r'^(cc0|cc[- ]by(-sa)?[- ]?[0-9.]*|cc by(-sa)? [0-9.]+|public domain|pd.*)$', re.I)
LOCAL = re.compile(r'kullu|manali|naggar|himachal|kasol|parvati|shimla|kinnaur|chamba|lahaul|solang|kashmir|uttarakhand', re.I)


def get(url, params=None):
    if params:
        url = f'{url}?{urllib.parse.urlencode(params)}'
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as r:
                return r.read()
        except Exception:  # noqa: BLE001 - network hiccup: retry, then give up on this item
            if attempt == 2:
                raise
            time.sleep(2 + attempt * 3)
    return b''


def strip(text):
    return html.unescape(re.sub(r'<[^>]+>', '', text or '')).strip()


def slug(text):
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')[:60]


def commons_hits(query, want, seen):
    data = json.loads(get(COMMONS, {
        'action': 'query', 'format': 'json', 'generator': 'search', 'gsrsearch': f'{query} filetype:bitmap', 'gsrnamespace': 6,
        'gsrlimit': 30, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata|size', 'iiurlwidth': 1280}))
    pages = sorted(data.get('query', {}).get('pages', {}).values(), key=lambda p: p.get('index', 99))
    out = []
    for p in pages:
        info = (p.get('imageinfo') or [{}])[0]
        meta = info.get('extmetadata', {})
        lic = strip(meta.get('LicenseShortName', {}).get('value'))
        if not FREE.match(lic) or p['title'] in seen or info.get('width', 0) < 800:
            continue
        desc = strip(meta.get('ImageDescription', {}).get('value'))[:200]
        out.append({'title': p['title'], 'url': info['descriptionurl'], 'image': info.get('thumburl') or info['url'], 'licence': lic,
                    'author': strip(meta.get('Artist', {}).get('value'))[:80] or 'unknown', 'note': desc,
                    'local': bool(LOCAL.search(p['title'] + ' ' + desc)), 'source': 'Wikimedia Commons', 'query': query})
    out.sort(key=lambda h: not h['local'])  # local photos first, search order otherwise
    for h in out[:want]:
        seen.add(h['title'])
    return out[:want]


def inat_hits(taxon, want, places, licences):
    out, seen = [], set()
    for place in [places['kullu'], places['himachal'], None]:
        params = {'taxon_name': taxon, 'quality_grade': 'research', 'photo_license': ','.join(licences), 'per_page': 30,
                  'order_by': 'votes'}
        if place:
            params['place_id'] = place
        for obs in json.loads(get(f'{INAT}/observations', params)).get('results', []):
            photo = next((ph for ph in obs.get('photos', []) if (ph.get('license_code') or '') in licences), None)
            if not photo or obs['id'] in seen:
                continue
            seen.add(obs['id'])
            out.append({'title': f'iNaturalist observation {obs["id"]} ({obs.get("place_guess") or "?"}, {obs.get("observed_on") or "?"})',
                        'url': f'https://www.inaturalist.org/observations/{obs["id"]}', 'image': photo['url'].replace('/square.', '/large.'),
                        'licence': photo['license_code'].upper(), 'author': strip(photo.get('attribution'))[:120], 'note': '',
                        'local': place is not None, 'source': 'iNaturalist', 'query': taxon})
            if len(out) >= want:
                return out
    return out


def fetch_topic(topic, cfg):
    folder = OUT / topic['folder']
    folder.mkdir(parents=True, exist_ok=True)
    seen, hits = set(), []
    for query, want in topic.get('commons', []):
        try:
            hits += [dict(h, aspect=query) for h in commons_hits(query, want, seen)]
        except Exception as e:  # noqa: BLE001
            print('  commons failed:', query, e)
    if topic.get('taxon') and topic.get('inat'):
        try:
            hits += [dict(h, aspect='field observation') for h in inat_hits(topic['taxon'], topic['inat'], cfg['places'], cfg['licences'])]
        except Exception as e:  # noqa: BLE001
            print('  inat failed:', topic['taxon'], e)
    rows = []
    for i, h in enumerate(hits, 1):
        name = f'{i:02d}_{slug(h["aspect"])}.jpg'
        try:
            (folder / name).write_bytes(get(h['image']))
        except Exception as e:  # noqa: BLE001
            print('  download failed:', h['url'], e)
            continue
        rows.append((name, h))
        print(f'  {topic["folder"]}/{name}  {h["licence"]}  {h["source"]}')
        time.sleep(0.4)
    lines = [f'# References: {topic["title"]}', '',
             'Study only: these photos are never shipped or traced into production textures. Downloaded by',
             '`python tools/vegetation/fetch_refs.py` (the JPEGs are git-ignored; re-run to restore them).', '',
             '| File | Shows (search) | Local (Himachal/Kashmir) | Licence | Author | Source |', '|---|---|---|---|---|---|']
    for name, h in rows:
        author = h['author'].replace('|', '/')
        lines.append(f'| `{name}` | {h["aspect"]} | {"yes" if h["local"] else "-"} | {h["licence"]} | {author} | [{h["source"]}]({h["url"]}) |')
    (folder / 'REFERENCES.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return len(rows)


def phenology(cfg):
    """Monthly observation counts in Himachal Pradesh: all, and annotated as flowering (iNaturalist term 12, value 13)."""
    result = {}
    for taxon in cfg['phenology']:
        row = {}
        for label, extra in (('all', {}), ('flowering', {'term_id': 12, 'term_value_id': 13})):
            params = {'taxon_name': taxon, 'place_id': cfg['places']['himachal'], 'date_field': 'observed', 'interval': 'month_of_year', **extra}
            try:
                months = json.loads(get(f'{INAT}/observations/histogram', params))['results']['month_of_year']
                row[label] = [months.get(str(m), 0) for m in range(1, 13)]
            except Exception as e:  # noqa: BLE001
                row[label] = f'failed: {e}'
            time.sleep(1.1)  # iNaturalist asks for about one request per second
        result[taxon] = row
        print(f'  {taxon:28} all {row["all"]}  flowering {row["flowering"]}')
    target = OUT / 'flowers' / 'phenology.json'
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps({'source': 'iNaturalist observations/histogram, place Himachal Pradesh (9248), month of year Jan..Dec',
                                  'taxa': result}, indent=1) + '\n', encoding='utf-8')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--phenology', action='store_true', help='only the flowering-month data')
    parser.add_argument('--only', nargs='*', help='only these folders (e.g. trees/deodar)')
    args = parser.parse_args(argv)
    cfg = json.loads(CONFIG.read_text(encoding='utf-8'))
    if not args.phenology:
        for topic in cfg['topics']:
            if args.only and topic['folder'] not in args.only:
                continue
            print(topic['folder'], fetch_topic(topic, cfg), 'photos')
    phenology(cfg)
    return 0


if __name__ == '__main__':
    sys.exit(main())
