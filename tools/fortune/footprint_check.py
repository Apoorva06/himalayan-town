"""Check the House of Fortune's proposed footprint against the approved final layout.

    python tools/fortune/footprint_check.py

Reads the proposal from src/world/config/houseOfFortune.json (site.centre, footprint, rotation), puts it in place of the
layout's fortune_cabin inside tools/layout/final_plan.py (read-only: the layout files are not rewritten), runs every
final-layout check (overlaps with neighbours, paths and the side lane, open areas such as the naula pocket and the
artisans' courtyard, reserved plots, the queue, the street sightlines) and prints the clearances that decided the size.
Exits non-zero if any check fails. Standard library only.
"""
import contextlib
import io
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'tools' / 'layout'))
with contextlib.redirect_stdout(io.StringIO()):
    import final_plan as fp  # noqa: E402  (builds the layout on import)


def gap(poly_a, poly_b):
    """Smallest distance between two convex quads (0 if they overlap)."""
    if fp.rects_overlap(poly_a, poly_b):
        return 0.0

    def seg_pt(p, a, b):
        ax, az = b[0] - a[0], b[1] - a[1]
        t = max(0.0, min(1.0, ((p[0] - a[0]) * ax + (p[1] - a[1]) * az) / (ax * ax + az * az)))
        return math.dist(p, (a[0] + ax * t, a[1] + az * t))
    edges = lambda q: list(zip(q, q[1:] + q[:1]))  # noqa: E731
    return min(min(seg_pt(p, a, b) for p in poly_a for a, b in edges(poly_b)), min(seg_pt(p, a, b) for p in poly_b for a, b in edges(poly_a)))


def main():
    cfg = json.loads((ROOT / 'src' / 'world' / 'config' / 'houseOfFortune.json').read_text(encoding='utf-8'))
    F = fp.FORTUNE
    old = dict(c=F.c, w=F.w, d=F.d)
    rot = math.radians(cfg['site']['rotationYDeg'])
    F.c = tuple(cfg['site']['centre'])
    F.f = (math.sin(rot), math.cos(rot))
    F.w, F.d = cfg['footprint']['width'], cfg['footprint']['depth']
    with contextlib.redirect_stdout(io.StringIO()):
        results = fp.checks()
    ok_all = True
    print(f"House of Fortune: {F.w} x {F.d} m at ({F.c[0]:.2f}, {F.c[1]:.2f}), rotation {math.degrees(math.atan2(F.f[0], F.f[1])):.1f} deg "
          f"(layout: {old['w']} x {old['d']} m at ({old['c'][0]:.2f}, {old['c'][1]:.2f}))")
    for name, ok in results:
        ok_all &= ok
        if not ok or 'Fortune' in name or 'overlap' in name or 'path runs' in name or 'open area' in name or 'reserved' in name:
            print(('PASS ' if ok else 'FAIL ') + name)
    body = F.corners()
    print('\nClearances from the body:')
    for b in fp.BUILDINGS:
        if b is not F and math.dist(b.c, F.c) < 16:
            print(f'  {b.name:28s} {gap(body, b.envelope()):5.2f} m')
    for name in ('Little side lane',):
        lane = fp.CURVE[name]
        print(f"  {name:28s} {min(fp.dist_to_curve(p, lane) for p in body) - fp.WIDTH['secondary'] / 2:5.2f} m from its edge")
    print(f"  {'Artisan street':28s} {min(fp.dist_to_curve(p, fp.STREET) for p in body) - 2.0:5.2f} m from its edge")
    for r in fp.RESERVED:
        d = gap(body, fp.rect_xz(r[1], r[2], r[3]))
        if d < 8:
            print(f"  {'reserved plot at ' + str(r[1]):28s} {d:5.2f} m")
    front = (F.c[0] + F.f[0] * F.d / 2, F.c[1] + F.f[1] * F.d / 2)
    print(f'\nFront centre (door) at ({front[0]:.2f}, {front[1]:.2f}); queue starts at ({fp.QUEUE[0][0]:.2f}, {fp.QUEUE[0][1]:.2f})')
    sys.exit(0 if ok_all else 1)


if __name__ == '__main__':
    main()
