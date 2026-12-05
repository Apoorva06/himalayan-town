"""Builds docs/cafe/v5/compare/index.html: before/after pairs from identical cameras, and the lighting presets grid.

    python tools/cafe/compare_page.py

Expects compare/before/<shot>.png and compare/after/<shot>.png (scripts/shoot-international-cafe.mjs), and
compare/lighting/<look>-<light>-<view>.png (scripts/shoot-cafe-lighting.mjs). Measurements, if present, from compare/perf.json.
"""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'docs' / 'cafe' / 'v5' / 'compare'
SHOTS = [('icv-entrance', 'Entrance view (from the doorway)'), ('icv-communal', 'Communal seating area'), ('icv-fireplace', 'Fireplace lounge (bukhari)'),
         ('icv-piano', 'Piano corner'), ('icv-balcony', 'Balcony'), ('icv-terrace', 'Stream-side terrace (from across the stream)'),
         ('icv-exterior', 'Exterior (the town is at golden dusk; twilight and night are in the grid below)')]
LIGHTS = [('dusk', 'Golden dusk'), ('twilight', 'Blue twilight'), ('night', 'Starry night')]
VIEWS = [('exterior', 'Outside'), ('communal', 'Communal area'), ('fireplace', 'Fireplace')]


def main():
    parts = []
    for shot, title in SHOTS:
        b, a = ROOT / 'before' / f'{shot}.png', ROOT / 'after' / f'{shot}.png'
        if not (b.exists() and a.exists()):
            continue
        parts.append(f'<h2>{html.escape(title)}</h2><div class="pair"><figure><img src="before/{shot}.png" alt=""><figcaption>Before (v4)</figcaption></figure>'
                     f'<figure><img src="after/{shot}.png" alt=""><figcaption>After (v5)</figcaption></figure></div>')
    grid = []
    for look in ('v4', 'v5'):
        cells = [f'<figure><img src="lighting/{look}-{l}-{v}.png" alt=""><figcaption>{html.escape(lt)} · {html.escape(vt)}</figcaption></figure>'
                 for l, lt in LIGHTS for v, vt in VIEWS if (ROOT / 'lighting' / f'{look}-{l}-{v}.png').exists()]
        if cells:
            grid.append(f'<h3>{"Before (v4)" if look == "v4" else "After (v5)"}</h3><div class="grid">{"".join(cells)}</div>')
    perf = ''
    if (ROOT / 'perf.json').exists():
        rows = json.loads((ROOT / 'perf.json').read_text(encoding='utf-8'))
        head = '<tr><th>Camera</th><th>Look</th><th>FPS (avg)</th><th>95th pct frame ms</th><th>Draw calls</th><th>Triangles</th><th>Textures</th></tr>'
        body = ''.join(f"<tr><td>{r['shot']}</td><td>{r['look']}</td><td>{r['fps']}</td><td>{r['p95ms']}</td><td>{r['calls']}</td><td>{r['triangles']:,}</td><td>{r['textures']}</td></tr>" for r in rows)
        gpu = html.escape(rows[0].get('gpu', '')) if rows else ''
        perf = f'<h2>Measured performance</h2><p>Real browser (Chromium), {gpu}, 1366×768. Measured after integration, not assumed.</p><table>{head}{body}</table>'
    page = f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>International café: palette and lighting pass, before and after</title>
<style>body{{margin:0;font:15px/1.5 system-ui,sans-serif;background:#f6f2ea;color:#2b2622}} main{{max-width:1500px;margin:auto;padding:24px}}
h2{{margin:32px 0 10px;font-size:19px}} .pair{{display:grid;grid-template-columns:1fr 1fr;gap:10px}} figure{{margin:0}} img{{width:100%;border-radius:6px;display:block}}
figcaption{{font-size:13px;color:#6d6357;margin-top:4px}} .grid{{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}}
table{{border-collapse:collapse;font-size:14px}} td,th{{border-bottom:1px solid #d8cdbb;padding:4px 10px;text-align:left}}</style></head><body><main>
<h1>International café: palette and lighting pass (v5)</h1>
<p>Identical cameras before and after. "Before" is the café as it was (<code>?cafeLook=v4</code>); "after" is the new look. Same production build.</p>
{''.join(parts)}
<h2>Golden dusk, blue twilight and starry night (Material Playground presets)</h2>
<p>The baked lamp and fire light is the same in all three; only the live town light changes, so the interior stays warm while the evening outside deepens.</p>
{''.join(grid)}
{perf}
</main></body></html>'''
    (ROOT / 'index.html').write_text(page, encoding='utf-8')
    print('wrote', ROOT / 'index.html')


if __name__ == '__main__':
    main()
