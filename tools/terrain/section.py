"""Cross-section diagram (SVG) of the built terrain with the pad levels: north-south up the street and the town, and
west-east across the square to the café and the valley."""
import math
import os

SECTIONS = [
    ('North-south: arrival, artisan street, square, Whispering Garden, tower knoll (x = -1 m)', [(-1.0, 75.0), (-1.0, 0.0), (-1.6, -34.5), (-6.0, -70.0), (-6.0, -110.0)]),
    ('West-east: Fortune cabin, square, Mountain Table, valley (z = +3 m)', [(-90.0, 3.0), (-26.4, 10.95), (0.0, 3.0), (29.6, 3.0), (95.0, 3.0)]),
    ('West-east: Kashmiri hall, Whispering Garden, café, stream gully, valley (z = -30 m)', [(-90.0, -41.0), (-18.5, -41.0), (-1.6, -34.5), (25.0, -22.0), (36.0, -26.0), (95.0, -26.0)]),
]


def _dense(poly, step=0.5):
    out, s = [], 0.0
    for i in range(len(poly) - 1):
        (ax, az), (bx, bz) = poly[i], poly[i + 1]
        L = math.hypot(bx - ax, bz - az)
        m = max(1, int(L / step))
        for k in range(m):
            out.append((s + L * k / m, ax + (bx - ax) * k / m, az + (bz - az) * k / m))
        s += L
    out.append((s, poly[-1][0], poly[-1][1]))
    return out


def write_sections(path, height_at, pads, inp):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    W, rowH, vx = 1400, 300, 6.0  # px per metre vertical (exaggerated x3 against horizontal)
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{rowH * len(SECTIONS) + 40}" font-family="Georgia, serif" font-size="12">',
             '<rect width="100%" height="100%" fill="#f6f3ee"/>',
             f'<text x="20" y="24" font-size="15" fill="#2b2b3a">W01 terrain cross-sections (vertical x3). Datum: gate = 0 m. Pads in amber, levels in metres.</text>']
    for r, (title, poly) in enumerate(SECTIONS):
        pts = _dense(poly)
        L = pts[-1][0]
        sx = (W - 80) / L
        top = 40 + r * rowH
        hs = [height_at(x, z) for _, x, z in pts]
        lo, hi = min(hs), max(hs)
        vs = min(vx * 3 * sx / 3, (rowH - 70) / max(1, hi - lo))
        base = top + rowH - 30

        def X(s):
            return 50 + s * sx

        def Y(h):
            return base - (h - lo) * vs
        line = ' '.join(f'{X(s):.1f},{Y(h):.1f}' for (s, _, _), h in zip(pts, hs))
        parts.append(f'<text x="20" y="{top + 18}" font-size="13" fill="#2b2b3a">{title}</text>')
        parts.append(f'<polygon points="50,{base} {line} {X(L):.1f},{base}" fill="#dfe5ee" stroke="#4a5378" stroke-width="1.5"/>')
        for lv in range(math.floor(lo), math.ceil(hi) + 1, 2 if hi - lo < 30 else 10):
            parts.append(f'<line x1="50" x2="{W - 30}" y1="{Y(lv):.1f}" y2="{Y(lv):.1f}" stroke="#b9b4ac" stroke-dasharray="3 4" stroke-width="0.6"/>'
                         f'<text x="22" y="{Y(lv) + 4:.1f}" fill="#7a7468" font-size="10">{lv:+d}</text>')
        seen = set()
        for (s, x, z), h in zip(pts, hs):
            for p in pads:
                if p.id in seen or p.kind in ('field', 'step'):
                    continue
                if p.sdf(x, z) < -0.5:
                    seen.add(p.id)
                    parts.append(f'<line x1="{X(s):.1f}" x2="{X(s):.1f}" y1="{Y(p.level):.1f}" y2="{Y(p.level) - 26:.1f}" stroke="#c77a1e"/>'
                                 f'<text x="{X(s) + 3:.1f}" y="{Y(p.level) - 28:.1f}" fill="#8a4f0c" font-size="11">{p.label} {p.level:+.1f}</text>')
    parts.append('</svg>')
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(parts) + '\n')
