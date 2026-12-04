"""Writes the per-animation progress table in docs/animation/PROGRESS.md from the library manifest
(src/anim/library/manifest.json) and the review marks (src/anim/review.json). Standard library only.

    python tools/anim/progress_table.py

Everything between the BEGIN/END markers in PROGRESS.md is regenerated; the rest of the file is left alone.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / 'src' / 'anim' / 'library' / 'manifest.json'
REVIEW = ROOT / 'src' / 'anim' / 'review.json'
DOC = ROOT / 'docs' / 'animation' / 'PROGRESS.md'
BEGIN, END = '<!-- BEGIN progress table (tools/anim/progress_table.py) -->', '<!-- END progress table -->'
SECTIONS = {'P1': 'Human avatar', 'P2': 'Environment', 'P3': 'Café and kitchen', 'P4': 'Venue sets'}


def table(manifest, review):
    marks = review.get('animations', {})
    sources = manifest['sources']
    lines = []
    for sec, title in SECTIONS.items():
        rows = [c for c in manifest['clips'] if c['section'] == sec]
        if not rows:
            continue
        lines += [f'### {sec} · {title} ({len(rows)})', '',
                  '| Animation | Id | Kind | Source | Status | Your mark | Quality note | Mixamo replacement |',
                  '|---|---|---|---|---|---|---|---|']
        for c in rows:
            src = sources.get(c['source'], {})
            source = f"{src.get('title', c['source'])} ({src.get('licence', c['source'])})" if src.get('title') else src.get('licence', c['source'])
            mark = marks.get(c['id'], {})
            mark_text = mark.get('status', '—') + (f": {mark['note']}" if mark.get('note') else '')
            cell = lambda s: (s or '').replace('|', '/')
            lines.append(f"| {cell(c['title'])} | `{c['id']}` | {c['kind']} | {cell(source)} | {c['status']} | {cell(mark_text)} | {cell(c.get('quality'))} | {cell(c.get('mixamo'))} |")
        lines.append('')
    counts = {}
    for c in manifest['clips']:
        counts[c['status']] = counts.get(c['status'], 0) + 1
    lines.append('Totals: ' + ', '.join(f'{k} {v}' for k, v in sorted(counts.items())) + f" · {len(manifest['clips'])} items")
    return '\n'.join(lines)


def main():
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    review = json.loads(REVIEW.read_text(encoding='utf-8')) if REVIEW.exists() else {}
    text = DOC.read_text(encoding='utf-8')
    start, end = text.index(BEGIN) + len(BEGIN), text.index(END)
    DOC.write_text(text[:start] + '\n' + table(manifest, review) + '\n' + text[end:], encoding='utf-8')
    print(f"wrote {DOC.relative_to(ROOT)}: {len(manifest['clips'])} items")


if __name__ == '__main__':
    main()
