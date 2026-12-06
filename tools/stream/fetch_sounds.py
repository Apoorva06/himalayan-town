"""Fetch the stream's CC0 water loops from Freesound (stdlib only) and trim them to whole MP3 frames.

python tools/stream/fetch_sounds.py
Each sound page is checked for the CC0 licence before its HQ preview (128 kbit/s MP3) is saved to
public/assets/audio/stream/<role>.mp3. The loop seam is smoothed at run time (src/world/stream/audio.ts crossfades the ends).
Writes tools/stream/sounds.json (credits) for the asset manifest.
"""
import json, re, sys, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'assets' / 'audio' / 'stream'
UA = {'User-Agent': 'Mozilla/5.0 (asset fetch for a CC0 credit list)'}
# role: (sound id, user, seconds to keep, why)
SOUNDS = {
    'spring-trickle': (691616, 'KEPPLER1332', 20, 'gentle babbling brook: the trickle where the spring pool spills out'),
    'rocky-rush': (572463, 'frnk_cnt', 20, 'strong mountain stream over boulders: the rocky upstream'),
    'village-murmur': (728092, 'andrew1280', 22, 'small creek loop: the calm village stretch and the cafe reach'),
    'cascade-fall': (188295, 'willstepp', 20, 'small waterfall at a mill: the 1.3 m cascade'),
}
BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
RATES = {0: 44100, 1: 48000, 2: 32000}


def fetch(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def trim_mp3(blob, seconds):
    """Keep the ID3-free MPEG-1 Layer III frames covering the first `seconds`."""
    i = 0
    if blob[:3] == b'ID3':
        i = 10 + ((blob[6] & 0x7f) << 21 | (blob[7] & 0x7f) << 14 | (blob[8] & 0x7f) << 7 | (blob[9] & 0x7f))
    out, t = bytearray(), 0.0
    while i + 4 <= len(blob) and t < seconds:
        h = blob[i:i + 4]
        if h[0] != 0xff or (h[1] & 0xe0) != 0xe0:
            i += 1
            continue
        version, layer = (h[1] >> 3) & 3, (h[1] >> 1) & 3
        br, sr, pad = BITRATES[(h[2] >> 4) & 15], (h[2] >> 2) & 3, (h[2] >> 1) & 1
        if version != 3 or layer != 1 or not br or sr not in RATES:
            i += 1
            continue
        size = 144000 * br // RATES[sr] + pad
        out += blob[i:i + size]
        t += 1152 / RATES[sr]
        i += size
    return bytes(out), t


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    credits = []
    for role, (sid, user, keep, why) in SOUNDS.items():
        page_url = f'https://freesound.org/people/{user}/sounds/{sid}/'
        page = fetch(page_url).decode('utf-8', 'replace')
        if 'creativecommons.org/publicdomain/zero' not in page:
            sys.exit(f'{role}: {page_url} is not CC0, stopping')
        title = re.search(r'<title>([^<]*)</title>', page).group(1).split(' by ')[0].replace('Freesound - ', '').strip()
        mp3 = re.search(r'https://cdn\.freesound\.org/previews/[0-9]+/[0-9_]+-hq\.mp3', page)
        url = mp3.group(0) if mp3 else re.search(r'https://cdn\.freesound\.org/previews/[0-9]+/[0-9_]+-lq\.mp3', page).group(0).replace('-lq', '-hq')
        blob, seconds = trim_mp3(fetch(url), keep)
        (OUT / f'{role}.mp3').write_bytes(blob)
        credits.append({'role': role, 'file': f'audio/stream/{role}.mp3', 'title': title, 'author': user, 'licence': 'CC0-1.0',
                        'source': page_url, 'preview': url, 'seconds': round(seconds, 2), 'bytes': len(blob), 'why': why,
                        'accessed': date.today().isoformat()})
        print(role, title, user, f'{seconds:.1f}s', len(blob))
    (Path(__file__).parent / 'sounds.json').write_text(json.dumps(credits, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
