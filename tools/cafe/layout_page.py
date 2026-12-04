"""Builds docs/cafe/v7/index.html: the circulation pass (4 Dec 2026), before and after.

    python tools/cafe/layout_page.py

Uses docs/cafe/v7/plan-{before,after}[-occupied].png (tools/cafe/circulation.py + scripts/svg-to-png.mjs),
circulation-{before,after}.json, and shots-{before,after}/<shot>.png (scripts/shoot-international-cafe.mjs, identical cameras).
"""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'docs' / 'cafe' / 'v7'
SHOTS = [('ic-top', 'From above (roof hidden)'), ('icv-entrance', 'Entrance view, eye level'), ('icv-piano', 'Piano corner, eye level'),
         ('icv-communal', 'Communal seating, eye level'), ('icv-fireplace', 'Fireplace lounge, eye level'), ('ic-glass', 'Towards the tall glass'),
         ('ic-counter', 'Towards the chai counter')]


def main():
    b = json.loads((ROOT / 'circulation-before.json').read_text(encoding='utf-8'))
    a = json.loads((ROOT / 'circulation-after.json').read_text(encoding='utf-8'))
    rows = []
    for name, kind in a['kinds'].items():
        if name not in a['occupied']:
            continue
        need = 1.2 if kind == 'main' else 0.9
        bo, ao = b['occupied'].get(name), a['occupied'][name]
        ok = 'ok' if ao >= need else ('close' if ao >= need - 0.05 else 'short')
        rows.append(f'<tr class="{ok}"><td>{html.escape(name)}</td><td>{"main" if kind == "main" else "seat" if kind == "seat" else "secondary"}</td>'
                    f'<td>{need:.1f}</td><td>{b["empty"].get(name, 0):.2f} / {bo:.2f}</td><td>{a["empty"][name]:.2f} / {ao:.2f}</td></tr>')
    pairs = ''.join(f'<h3>{html.escape(t)}</h3><div class="pair"><figure><img src="shots-before/{s}.png"><figcaption>Before</figcaption></figure>'
                    f'<figure><img src="shots-after/{s}.png"><figcaption>After</figcaption></figure></div>'
                    for s, t in SHOTS if (ROOT / 'shots-before' / f'{s}.png').exists() and (ROOT / 'shots-after' / f'{s}.png').exists())
    page = f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>International Café: circulation pass</title><style>
body{{font:15px/1.5 "Segoe UI",system-ui,sans-serif;margin:0 auto;max-width:1400px;padding:24px;color:#2a2018;background:#fbf8f3}}
h1{{font-size:24px}} h2{{margin-top:36px}} .pair{{display:grid;grid-template-columns:1fr 1fr;gap:12px}} figure{{margin:0}}
img{{width:100%;border-radius:6px;border:1px solid #ddd2c4}} figcaption{{font-size:13px;color:#6b5a48}}
table{{border-collapse:collapse;margin:12px 0}} td,th{{padding:4px 10px;border-bottom:1px solid #e6dccf;text-align:left}}
tr.ok td:last-child{{color:#2c7a2c}} tr.close td:last-child{{color:#b8721c}} tr.short td:last-child{{color:#b03a2e;font-weight:600}}
</style></head><body>
<h1>International Café: circulation pass (4 December 2026)</h1>
<p>Approved small furniture moves: each table moves with its chairs, its pendant lamp and the props on it; the lamp light is re-baked.
Nothing is removed: 19 seats inside, the piano, the fireside armchairs, the counter and the window seats stay.</p>
<ul><li>East window table 0.4 m east: the chair that stood 0.4 m inside the front door is clear of it.</li>
<li>Lower glass table 0.5 m north: opens the piano corner.</li>
<li>Upper glass table 0.3 m east and 0.15 m north: opens the way to the rear door past the armchairs.</li>
<li>West window table 0.3 m east: its west chair is no longer pressed against the wall.</li></ul>
<h2>Floor plans: width of the free floor</h2>
<p>Colour = how wide the free floor is at each spot for a 1.75 m adult; brown = furniture and walls. "Occupied" = every chair pushed back
0.2 m with a person on it.</p>
<div class="pair"><figure><img src="plan-before.png"><figcaption>Before, chairs empty</figcaption></figure><figure><img src="plan-after.png"><figcaption>After, chairs empty</figcaption></figure></div>
<div class="pair" style="margin-top:12px"><figure><img src="plan-before-occupied.png"><figcaption>Before, every chair occupied</figcaption></figure><figure><img src="plan-after-occupied.png"><figcaption>After, every chair occupied</figcaption></figure></div>
<h2>Route widths from the front door (metres, chairs empty / occupied)</h2>
<table><tr><th>Destination</th><th>Kind</th><th>Target</th><th>Before</th><th>After</th></tr>{"".join(rows)}</table>
<p>Walkable floor: before {b["walkable"][0]:.1f} m² empty / {b["walkable"][1]:.1f} m² occupied; after {a["walkable"][0]:.1f} / {a["walkable"][1]:.1f} m² (of {a["walkable"][2]:.1f} m²).</p>
<h2>Visitor-level views from identical cameras</h2>{pairs}
</body></html>'''
    (ROOT / 'index.html').write_text(page, encoding='utf-8')
    print(f'wrote {ROOT / "index.html"}')


if __name__ == '__main__':
    main()
