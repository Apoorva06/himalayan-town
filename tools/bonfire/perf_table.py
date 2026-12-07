"""Collects the bonfire performance runs into one Markdown table (docs/renders/bonfire/PERF.md).

    python tools/bonfire/perf_table.py
Reads docs/renders/bonfire/perf/<fire>_<quality>_fx<0|1>/shots.json (previews) and docs/renders/bonfire/town/town_<q>.json
(integrated town, bonfire layer on and off).
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'docs' / 'renders' / 'bonfire'


def row(cells):
    return '| ' + ' | '.join(str(c) for c in cells) + ' |'


def main():
    out = ['# Bonfire performance', '',
           'Laptop (Intel Iris Xe, Direct3D 11 via ANGLE), Chrome headless, 1600×900, dev server; frame times from the page '
           '(requestAnimationFrame), so the laptop\'s 30/60 Hz pacing and other running sessions show in the numbers. '
           'Night, standing still, 3-5 s per view.', '',
           '## Previews (isolated, effects on and off, high and low quality)', '',
           row(['Fire', 'Quality', 'Effects', 'View', 'FPS', 'p50 ms', 'p95 ms', 'Draw calls', 'Triangles']),
           row(['---'] * 9)]
    for fire in ('main', 'spring'):
        for q in ('high', 'low'):
            for fx in ('1', '0'):
                p = ROOT / 'perf' / f'{fire}_{q}_fx{fx}' / 'shots.json'
                if not p.exists():
                    continue
                for view, r in json.loads(p.read_text(encoding='utf-8'))['results'].items():
                    out.append(row([fire, q, 'on' if fx == '1' else 'off', view.split('_')[0], round(r['fps'], 1), round(r['p50'], 1),
                                    round(r['p95'], 1), r['calls'], f"{r['triangles']:,}"]))
    for q in ('high', 'low'):
        p = ROOT / 'town' / f'town_{q}.json'
        if not p.exists():
            continue
        res = json.loads(p.read_text(encoding='utf-8'))['results']
        out += ['', f'## Integrated town ({q} quality; bonfire layer on vs off at the same cameras)', '',
                row(['View', 'FPS on/off', 'p95 ms on/off', 'Draw calls on/off', 'Triangles on/off', 'Textures on/off', 'Programs on/off', 'Point lights', 'Shadow maps']),
                row(['---'] * 9)]
        for k in res:
            if not k.endswith('_on') or k.startswith('errors'):
                continue
            v = k[:-3]
            a, b = res[k], res.get(v + '_off', {})
            out.append(row([v, f"{a['fps']} / {b.get('fps')}", f"{a['p95']} / {b.get('p95')}", f"{a['calls']} / {b.get('calls')}",
                            f"{a['triangles']:,} / {b.get('triangles', 0):,}", f"{a['textures']} / {b.get('textures')}", f"{a['programs']} / {b.get('programs')}",
                            f"{a['pointLights']} / {b.get('pointLights')}", 'none' if not a['shadowMap'] else 'yes']))
    (ROOT / 'PERF.md').write_text('\n'.join(out) + '\n', encoding='utf-8')
    print('\n'.join(out))


if __name__ == '__main__':
    main()
