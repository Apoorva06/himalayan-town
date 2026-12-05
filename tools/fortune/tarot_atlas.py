"""Pack the 78 Rider-Waite-Smith cards (plus an own-work card back) into one atlas and encode it to KTX2.

    python tools/fortune/tarot_atlas.py          # finds Blender 5.x, runs itself inside it, then calls toktx

Run tools/fortune/fetch_tarot.py first. Blender is used only as an image library (bpy + numpy are bundled with it), so
no Python packages are needed. Layout: 12 columns x 7 rows of 170 x 292 px cells in a 2048 x 2048 image; the cell order is
the card order in src/world/config/tarotCards.json, then the back (index 78). The cells are listed in
src/world/config/houseOfFortune.json ("tarotAtlas"). Output: public/assets/textures/fortune/tarot-rws-atlas.ktx2 (ETC1S,
mipmaps), plus a JPEG preview in assets-src/fortune/.
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
SRC = PROJECT / 'assets-src' / 'fortune' / 'tarot'
PNG = PROJECT / 'assets-src' / 'fortune' / 'tarot-rws-atlas.png'
OUT = PROJECT / 'public' / 'assets' / 'textures' / 'fortune' / 'tarot-rws-atlas.ktx2'
SIZE, COLS, ROWS, CW, CH = 2048, 12, 7, 170, 292
PAD_X, PAD_Y = (SIZE - COLS * CW) // 2, (SIZE - ROWS * CH) // 2


def blender():
    for root in (Path('C:/Program Files/Blender Foundation'),):
        for exe in sorted(root.glob('Blender*/blender.exe'), reverse=True):
            return str(exe)
    return shutil.which('blender') or sys.exit('Blender not found')


def toktx():
    exe = os.environ.get('TOKTX') or shutil.which('toktx') or str(Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'KTX-Software' / '4.4.2' / 'bin' / 'toktx.exe')
    return exe if Path(exe).is_file() else sys.exit('toktx not found (KTX-Software 4.4.2)')


def compose():
    import bpy  # noqa: F401  (inside Blender)
    import numpy as np
    ids = [c['id'] for c in json.loads((PROJECT / 'src' / 'world' / 'config' / 'tarotCards.json').read_text(encoding='utf-8'))['cards']]
    atlas = np.zeros((SIZE, SIZE, 4), dtype=np.float32)
    atlas[..., :3] = (0.16, 0.22, 0.29)  # midnight indigo between cells
    atlas[..., 3] = 1

    def put(index, pix):
        col, row = index % COLS, index // COLS
        x0, y0 = PAD_X + col * CW, SIZE - (PAD_Y + (row + 1) * CH)   # Blender images are bottom-up
        atlas[y0:y0 + CH, x0:x0 + CW] = pix

    for i, cid in enumerate(ids):
        img = bpy.data.images.load(str(SRC / f'{cid}.jpg'))
        img.scale(CW, CH)
        put(i, np.array(img.pixels[:], dtype=np.float32).reshape(CH, CW, 4))
        bpy.data.images.remove(img)
    # own-work card back: indigo field, brass double border, a crescent moon and stars
    yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float32)
    back = np.zeros((CH, CW, 4), dtype=np.float32); back[..., 3] = 1
    back[..., :3] = (0.11, 0.15, 0.24)
    brass = np.array((0.78, 0.65, 0.39), dtype=np.float32)
    edge = np.minimum(np.minimum(xx, CW - 1 - xx), np.minimum(yy, CH - 1 - yy))
    for lo, hi in ((6, 9), (13, 14.5)):
        m = (edge >= lo) & (edge < hi)
        back[m, :3] = brass
    cx, cy = CW / 2, CH / 2
    moon = (np.hypot(xx - cx, yy - cy) < 30) & (np.hypot(xx - cx - 12, yy - cy - 8) >= 26)
    back[moon, :3] = brass * 1.1
    rng = np.random.default_rng(7)
    for _ in range(26):
        sx, sy = rng.uniform(20, CW - 20), rng.uniform(20, CH - 20)
        if np.hypot(sx - cx, sy - cy) < 40:
            continue
        r = rng.uniform(1.0, 2.2)
        back[np.hypot(xx - sx, yy - sy) < r, :3] = (0.93, 0.86, 0.68)
    put(len(ids), back)
    out = bpy.data.images.new('atlas', SIZE, SIZE, alpha=False)
    out.pixels[:] = atlas.ravel()
    out.filepath_raw = str(PNG)
    out.file_format = 'PNG'
    out.save()
    print('composed', len(ids), 'cards')


if __name__ == '__main__':
    if 'bpy' in sys.modules or '--inside' in sys.argv:
        compose()
    else:
        PNG.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([blender(), '--background', '--factory-startup', '--python', __file__, '--', '--inside'], check=True)
        OUT.parent.mkdir(parents=True, exist_ok=True)
        OUT.unlink(missing_ok=True)
        subprocess.run([toktx(), '--t2', '--genmipmap', '--assign_oetf', 'srgb', '--lower_left_maps_to_s0t0', '--encode', 'etc1s',
                        '--clevel', '4', '--qlevel', '255', str(OUT), str(PNG)], check=True)
        print(f'wrote {OUT} ({OUT.stat().st_size / 1024:.0f} KB)')
