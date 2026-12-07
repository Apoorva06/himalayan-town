"""Search Freesound for CC0 sounds without an API key (scrapes the public search page).

Usage: python tools/audio/search_freesound.py "query" [--min 1 --max 300 --n 5 --cc-by]
       python tools/audio/search_freesound.py --batch queries.txt   (lines: key|query|min|max)

Only CC0 (and, with --cc-by, CC-BY 4.0) results are listed; NC and Sampling+ are never requested.
"""
import argparse
import html
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

UA = {'User-Agent': 'Mozilla/5.0 (asset-curation script)'}
LIC = {'cc0': '"Creative Commons 0"', 'ccby': '"Attribution"'}


def search(query, dmin=0.0, dmax=600.0, n=5, cc_by=False, sort='Num downloads desc'):
    lic = LIC['ccby'] if cc_by else LIC['cc0']
    f = f'license:{lic} duration:[{dmin} TO {dmax}]'
    url = 'https://freesound.org/search/?' + urllib.parse.urlencode({'q': query, 'f': f, 's': sort})
    req = urllib.request.Request(url, headers=UA)
    page = urllib.request.urlopen(req, timeout=60).read().decode('utf-8', 'replace')
    out = []
    for block in page.split('data-sound-id="')[1:]:
        sid = block.split('"', 1)[0]
        g = lambda k: (re.search(k + r'="([^"]*)"', block) or [None, ''])[1]
        desc = re.search(r'overflow-hidden v-spacing-1" title="([^"]*)"', block)
        rating = re.search(r'Average rating of ([\d.]+)', block)
        out.append({
            'id': sid, 'user': g('data-username'), 'title': html.unescape(g('data-title')),
            'dur': float(g('data-duration') or 0), 'sr': g('data-samplerate'),
            'dl': int(g('data-num-downloads') or 0), 'rating': rating[1] if rating else '-',
            'desc': html.unescape(desc[1]) if desc else '',
        })
        if len(out) >= n:
            break
    return out


def fmt(r):
    return f"  {r['id']} {r['user'][:16]} | {r['title'][:48]} | {r['dur']:.1f}s {r['sr'][:5]} dl{r['dl']} r{r['rating']} | {r['desc'][:70]}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('query', nargs='?')
    ap.add_argument('--batch')
    ap.add_argument('--min', type=float, default=0)
    ap.add_argument('--max', type=float, default=600)
    ap.add_argument('--n', type=int, default=5)
    ap.add_argument('--cc-by', action='store_true')
    a = ap.parse_args()
    jobs = []
    if a.batch:
        for line in open(a.batch, encoding='utf-8'):
            if line.strip() and not line.startswith('#'):
                k, q, lo, hi = (line.strip().split('|') + ['0', '600'])[:4]
                jobs.append((k, q, float(lo), float(hi)))
    else:
        jobs.append(('q', a.query, a.min, a.max))

    def run(j):
        for attempt in range(5):
            try:
                time.sleep(1.5)
                return j, search(j[1], j[2], j[3], a.n, a.cc_by)
            except Exception as e:  # network errors are reported, not fatal; 429 backs off
                err = str(e)
                time.sleep(10 * (attempt + 1))
        return j, err
    sys.stdout.reconfigure(encoding='utf-8')
    with ThreadPoolExecutor(2) as ex:
        for j, res in ex.map(run, jobs):
            print(f'[{j[0]}] {j[1]}')
            if isinstance(res, str):
                print('  ERROR', res)
            else:
                for r in res:
                    print(fmt(r))
    sys.stdout.flush()


if __name__ == '__main__':
    main()
