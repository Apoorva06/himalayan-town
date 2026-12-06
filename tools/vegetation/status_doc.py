"""Write the review-status and measurements part of docs/assets/VEGETATION.md from the catalogue, review.json and the
review runs (docs/renders/trees/round<N>/review.json). Standard library only.

    python tools/vegetation/status_doc.py

The text between the BEGIN/END markers is replaced; everything else in the document is hand-written and kept.
"""
import json
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
DOC = PROJECT / 'docs' / 'assets' / 'VEGETATION.md'
CAT = PROJECT / 'src' / 'world' / 'config' / 'vegetation' / 'catalogue.json'
REVIEW = PROJECT / 'src' / 'world' / 'config' / 'vegetation' / 'review.json'
RUNS = PROJECT / 'docs' / 'renders' / 'trees'
BEGIN, END = '<!-- BEGIN generated: status_doc.py -->', '<!-- END generated -->'
URL = 'http://localhost:5192/?vegetation=1'


def table(cat, review):
    lines = []
    for rnd in sorted({s['round'] for s in cat['species'].values()}):
        lines += [f'### Round {rnd}  ·  [{URL}&round={rnd}]({URL}&round={rnd})', '',
                  '| Item | Species | Age / form | Height m | Triangles close / medium / far | Draw calls (close) | Status |', '|---|---|---|---|---|---|---|']
        for sid, sp in cat['species'].items():
            if sp['round'] != rnd:
                continue
            for it in sp['items']:
                far = '2 (billboard)' if sp['impostor'] and it['archetype'] != 'ground' else 'not drawn'
                lines.append(f'| [`{it["id"]}`]({URL}&round={rnd}&view=single&item={it["id"]}) | {sp["label"]} | {it["age"]} | {it["height"]} | '
                             f'{it["triangles"][0]:,} / {it["triangles"][1]:,} / {far} | {it["drawCalls"][0]} | {review.get(it["id"], "READY_FOR_REVIEW")} |')
        lines.append('')
        files = [(sid, sp) for sid, sp in cat['species'].items() if sp['round'] == rnd]
        lines.append('Files: ' + ', '.join(f'`{sp["file"]}` {sp["bytes"] / 1024:.0f} KB' for _, sp in files if sp['bytes']) + '.')
        lines.append('')
        run = RUNS / f'round{rnd}' / 'review.json'
        if run.exists():
            r = json.loads(run.read_text(encoding='utf-8'))
            lines += [f'Measured {r["date"][:10]} on {r["gpu"].split("(")[0].strip()} ({r["viewport"]}, headless Chrome, frame cap off):', '',
                      '| Scene | FPS (min) | Draw calls | Triangles drawn | Vegetation tris | Close/medium/far | Overdraw (layers per covered px, max) | GPU MB geo / atlas / billboards / bark |',
                      '|---|---|---|---|---|---|---|---|']
            for p in r['perf']:
                od = p['overdraw'] or {}
                g = p['gpuMB']
                lines.append(f'| {p["label"]} | {p["fps"]} ({p["fpsMin"]}) | {p["calls"]} | {p["triangles"]:,} | {p["vegTriangles"]:,} | {"/".join(map(str, p["lods"]))} | '
                             f'{od.get("meanCovered", "-")} ({od.get("max", "-")}) | {g["geometry"]} / {g["atlas"]} / {g["billboards"]} / {g["bark"]} |')
            lines.append('')
    return '\n'.join(lines)


def main():
    cat = json.loads(CAT.read_text(encoding='utf-8'))
    review = json.loads(REVIEW.read_text(encoding='utf-8'))['items']
    text = DOC.read_text(encoding='utf-8')
    a, b = text.index(BEGIN) + len(BEGIN), text.index(END)
    DOC.write_text(text[:a] + '\n' + table(cat, review) + '\n' + text[b:], encoding='utf-8', newline='\n')
    print('updated', DOC.relative_to(PROJECT))
    return 0


if __name__ == '__main__':
    sys.exit(main())
