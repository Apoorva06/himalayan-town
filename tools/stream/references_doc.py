"""Write docs/visual-references/stream/REFERENCES.md and index.html from sources.csv (stdlib only)."""
import csv, html
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'docs' / 'visual-references' / 'stream'
NOTES = {
    '1-waterfall': 'Distant falls read as a thin bright thread in a dark rock cleft, half lost in haze; the foot disappears into trees.',
    '2-rocky-upstream': 'Rounded, smooth, wet boulders with green-grey moss; white water breaks around them, never through them.',
    '3-spring-pool': 'Verinag: still, very clear, deep green-blue spring water; stone edges; perfect mirror of the surroundings.',
    '4-cafe-side': 'Old Manali / Kasol: cafes perched over a rocky stream, warm windows, timber balconies above the water.',
    '5-village-stretch': 'Gentle stream along a village edge, low banks, snow on the banks and stones, dry grass.',
    '6-bridge-steps': 'Katagla: weathered timber footbridge on stone footings, plain rails; a trail climbing into forest.',
    '7-cascade': 'Short white cascades between dark stones in winter; ice at the edges; Jogini falls area.',
    '8-ice-snow-edges': 'Thin shelf ice only along calm edges, snow caps on boulders, dark open water between.',
    '9-night-lantern': 'Hill-town lights at night (Mussoorie/Landour): warm points in blue darkness, haze over the valley.',
}

rows = list(csv.DictReader(open(ROOT / 'sources.csv', encoding='utf-8')))
out = ['# Stream visual references (W08.1)', '',
       'Real photos from Wikimedia Commons, free licences only (CC0 / public domain / CC BY / CC BY-SA). **Reference only: never app assets.**',
       'The JPG files are git-ignored (like the Kath-Kuni set); `sources.csv`, this file and `index.html` are tracked.',
       'Fetch again with `python tools/stream/fetch_references.py` (downloads 1280 px copies). iNaturalist was searched on 4 Dec 2026',
       '(API: Himachal Pradesh, CC0/CC BY photos, "river" and "stream"): it only returned species close-ups (redstarts, forktail,',
       'riverside trees), so none are used. Bird close-ups and street scenes are filtered out of the Commons search.', '',
       'Mood boards from Pinterest are kept separately: see `MOOD.md` (links only; images in the git-ignored `_mood/` folder).', '']
for section in sorted({r['section'] for r in rows}):
    out += [f'## {section}', '', f'What to take from it: {NOTES.get(section, "")}', '', '| File | Title | Author | Licence | Source |', '|---|---|---|---|---|']
    for r in [r for r in rows if r['section'] == section]:
        out.append(f"| `{r['file']}` | {r['title']} | {r['author'][:60]} | [{r['license']}]({r['license_url']}) | [Commons]({r['source_page']}) |")
    out.append('')
out += ['## Gaps', '',
        '- No good free photo of a café balcony directly over a small stream in winter; Old Manali and Kasol stand in.',
        '- Shelf ice on a calm Himalayan stream edge: only the frozen-river and Sonamarg photos show it, from a distance.',
        '- Night lantern light on water: none found with a free licence; Mussoorie night views give the mood of warm points in blue haze.',
        '- Several photos repeat one photographer (Brown Dipper series) because it is the clearest free winter-stream set.', '']
(ROOT / 'REFERENCES.md').write_text('\n'.join(out), encoding='utf-8')

cards = ''.join(f'<figure><img src="{html.escape(r["file"])}" loading="lazy"><figcaption><b>{html.escape(r["section"])}</b> {html.escape(r["title"])}<br>'
                f'{html.escape(r["author"][:50])} · {html.escape(r["license"])}</figcaption></figure>' for r in rows)
(ROOT / 'index.html').write_text('<!doctype html><meta charset="utf-8"><title>Stream references</title><style>body{font:13px system-ui;background:#1b1c22;color:#ddd;'
                                 'display:flex;flex-wrap:wrap;gap:10px;padding:12px}figure{margin:0;width:300px}img{width:300px;height:200px;object-fit:cover}</style>' + cards,
                                 encoding='utf-8')
print(len(rows), 'rows')
