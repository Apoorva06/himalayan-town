"""Compare two folders of same-camera screenshots (scripts/diag/tex-ab.mjs) and write side-by-side pictures.

    python tools/textures/ab_diff.py <before> <after> <out> [crops.json]
        crops.json: [["view", left, top, right, bottom], ...] close-ups, saved enlarged as <view>-closeup<n>.png

Prints one line per view: PSNR and the share of pixels that differ clearly (animation and flicker count too).
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parent))
from glb_ktx2 import compare  # noqa: E402


def pair(a, b, path, scale=1.0):
    w, h = int(a.width * scale), int(a.height * scale)
    sheet = Image.new('RGB', (w * 2 + 8, h), (255, 0, 255))
    sheet.paste(a.resize((w, h), Image.LANCZOS), (0, 0))
    sheet.paste(b.resize((w, h), Image.LANCZOS), (w + 8, 0))
    draw = ImageDraw.Draw(sheet)
    for x, label in ((6, 'before'), (w + 14, 'after')):
        draw.rectangle((x - 3, 3, x + 46, 18), fill=(0, 0, 0))
        draw.text((x, 5), label, fill=(255, 255, 255))
    sheet.save(path)


def main(before, after, out, crops=None):
    before, after, out = Path(before), Path(after), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    for file in sorted(before.glob('*.png')):
        if not (after / file.name).exists():
            continue
        a, b = (Image.open(f / file.name).convert('RGB') for f in (before, after))
        psnr, far = compare(a, b)
        rows.append((psnr, far, file.stem))
        pair(a, b, out / file.name, 0.5)
    for psnr, far, name in sorted(rows):
        print(f'{name}: {psnr:.1f} dB, {far * 100:.2f} % clearly different')
    for n, (view, *box) in enumerate(json.loads(Path(crops).read_text()) if crops else []):
        a, b = (Image.open(f / f'{view}.png').convert('RGB').crop(box) for f in (before, after))
        pair(a, b, out / f'{view}-closeup{n}.png', 2.0)


if __name__ == '__main__':
    main(*sys.argv[1:])
