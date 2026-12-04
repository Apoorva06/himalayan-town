"""Vintage world map texture for The Mountain Table's traveller's table and globe (own work, standard library only).

    python tools/cafe/world_map.py

Draws assets-src/maps/world-vintage.svg from Natural Earth 1:110m land outlines (public domain,
assets-src/maps/ne_110m_land.geojson from github.com/nvkelso/natural-earth-vector), then renders
public/assets/textures/maps/world-vintage.jpg (2:1, equirectangular, so it also wraps a globe) with tools/cafe/render_svg.mjs.
"""
import json
import math
import random
import subprocess
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
SRC = PROJECT / 'assets-src' / 'maps' / 'ne_110m_land.geojson'
SVG = PROJECT / 'assets-src' / 'maps' / 'world-vintage.svg'
OUT = PROJECT / 'public' / 'assets' / 'textures' / 'maps' / 'world-vintage.jpg'
W, H = 2048, 1024


def xy(lon, lat):
    return (lon + 180) / 360 * W, (90 - lat) / 180 * H


def main():
    land = json.loads(SRC.read_text(encoding='utf-8'))
    rnd = random.Random(7)
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
             '<defs><radialGradient id="v" cx="50%" cy="50%" r="75%"><stop offset="55%" stop-color="#000" stop-opacity="0"/>'
             '<stop offset="100%" stop-color="#3b2410" stop-opacity="0.45"/></radialGradient>'
             '<filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3"/>'
             '<feColorMatrix values="0 0 0 0 0.35 0 0 0 0 0.25 0 0 0 0 0.12 0 0 0 0.16 0"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>',
             f'<rect width="{W}" height="{H}" fill="#e3d3ad"/>', f'<rect width="{W}" height="{H}" fill="#fff" filter="url(#rough)"/>']
    # faint graticule and sea lines
    for lon in range(-180, 181, 30):
        x, _ = xy(lon, 0)
        parts.append(f'<line x1="{x:.0f}" y1="0" x2="{x:.0f}" y2="{H}" stroke="#8b6a43" stroke-opacity="0.25" stroke-width="1.5"/>')
    for lat in range(-60, 61, 30):
        _, y = xy(0, lat)
        parts.append(f'<line x1="0" y1="{y:.0f}" x2="{W}" y2="{y:.0f}" stroke="#8b6a43" stroke-opacity="{0.45 if lat == 0 else 0.25}" stroke-width="{2.5 if lat == 0 else 1.5}"/>')
    # land, with a soft coastal halo like old engraved maps
    paths = []
    for f in land['features']:
        g = f['geometry']
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for poly in polys:
            for ring in poly:
                pts = ' '.join(f'{x:.1f},{y:.1f}' for x, y in (xy(lon, lat) for lon, lat in ring))
                paths.append(f'M{pts}Z')
    d = ' '.join(paths)
    parts.append(f'<path d="{d}" fill="none" stroke="#7a9aa0" stroke-opacity="0.35" stroke-width="14" stroke-linejoin="round"/>')
    parts.append(f'<path d="{d}" fill="#cdb380" stroke="#6b4a2a" stroke-width="2.2" stroke-linejoin="round"/>')
    # a few hand-drawn hill marks across the Himalaya, and a small star for the town
    for _ in range(26):
        lon, lat = 72 + rnd.random() * 24, 28 + rnd.random() * 7
        x, y = xy(lon, lat)
        parts.append(f'<path d="M{x - 7:.1f},{y + 4:.1f} L{x:.1f},{y - 6:.1f} L{x + 7:.1f},{y + 4:.1f}" fill="none" stroke="#5a3a20" stroke-width="1.6"/>')
    sx, sy = xy(77.2, 32.2)
    parts.append(f'<circle cx="{sx:.0f}" cy="{sy:.0f}" r="9" fill="#a8382f" stroke="#5a1a14" stroke-width="2"/>')
    # compass rose in the Indian Ocean
    cx, cy = xy(70, -40)
    for a in range(0, 360, 45):
        r = 70 if a % 90 == 0 else 40
        x1, y1 = cx + r * math.sin(math.radians(a)), cy - r * math.cos(math.radians(a))
        xl, yl = cx + 12 * math.sin(math.radians(a - 90)), cy - 12 * math.cos(math.radians(a - 90))
        xr, yr = cx + 12 * math.sin(math.radians(a + 90)), cy - 12 * math.cos(math.radians(a + 90))
        parts.append(f'<path d="M{x1:.1f},{y1:.1f} L{xl:.1f},{yl:.1f} L{xr:.1f},{yr:.1f}Z" fill="{"#6b4a2a" if a % 90 == 0 else "#a88a5c"}" stroke="#4a3018" stroke-width="1"/>')
    parts.append(f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="88" fill="none" stroke="#6b4a2a" stroke-width="2"/>')
    parts.append(f'<text x="{cx:.0f}" y="{cy - 96:.0f}" font-family="Georgia, serif" font-size="34" text-anchor="middle" fill="#4a3018">N</text>')
    # double border and a title cartouche
    parts.append(f'<rect x="10" y="10" width="{W - 20}" height="{H - 20}" fill="none" stroke="#4a3018" stroke-width="8"/>')
    parts.append(f'<rect x="26" y="26" width="{W - 52}" height="{H - 52}" fill="none" stroke="#4a3018" stroke-width="2"/>')
    tx, ty = xy(-128, -38)
    parts.append(f'<rect x="{tx - 260:.0f}" y="{ty - 50:.0f}" width="520" height="84" rx="6" fill="#e9dbb8" stroke="#4a3018" stroke-width="3"/>')
    parts.append(f'<text x="{tx:.0f}" y="{ty + 8:.0f}" font-family="Georgia, serif" font-style="italic" font-size="44" text-anchor="middle" fill="#4a3018">Postcards from Somewhere</text>')
    parts.append(f'<rect width="{W}" height="{H}" fill="url(#v)"/>')
    parts.append('</svg>')
    SVG.write_text('\n'.join(parts), encoding='utf-8')
    OUT.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['node', str(Path(__file__).with_name('render_svg.mjs')), str(SVG), str(OUT), '1024', '512'], check=True)
    print('wrote', OUT, OUT.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
