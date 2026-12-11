"""Small copies of the GLB models for the Low and Medium picture quality: their pictures as KTX2, so they stay compressed
in graphics memory (a quarter to an eighth of WebP). High keeps the original files (no change in the picture there, and
no extra download); the app swaps in the copies by URL (src/materials/smallModels.ts).

    python tools/textures/glb_ktx2.py

Run it again after tools/models/process.mjs or a Blender export has changed a model. It writes models/props-small/,
venues/kashmiri/venue-small.glb and lightmap-small.ktx2, their manifest entries and smallModels.json (the list the app
reads). Only the pictures change: every geometry byte (meshopt-compressed or not) is copied as it is.

Encoding, per picture, chosen by measurement (decoded back and compared with the source): ETC1S (small download, as the
texture library) unless it strays too far, then UASTC with zstd (near-lossless). The lightmap is always UASTC.
Needs Pillow and KTX-Software 4.4.2 (toktx, ktx), found as in compress.py.
"""
import io
import json
import struct
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageChops

sys.path.insert(0, str(Path(__file__).parent))
from compress import PROJECT, UASTC, tool, toktx_args  # noqa: E402

ASSETS = PROJECT / 'public' / 'assets'
ETC1S = {'encode': 'etc1s', 'etc1sQuality': 255, 'etc1sLevel': 4}
MIN_PSNR = 29.0   # dB (Low/Medium copies: the texture library's ETC1S level; only the worst pictures go UASTC)
FAR_OFF = 20      # levels of 255
MAX_FAR = 0.04    # share of pixels allowed to be further off than FAR_OFF
LIST = PROJECT / 'src' / 'world' / 'config' / 'smallModels.json'


def read_glb(path):
    data = path.read_bytes()
    n = struct.unpack('<I', data[12:16])[0]
    return json.loads(data[20:20 + n]), data[28 + n:]


def write_glb(path, gltf, binary):
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    binary += b'\0' * (-len(binary) % 4)
    total = 12 + 8 + len(text) + 8 + len(binary)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(text), b'JSON') + text
                     + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


def roles(gltf):
    """Image index -> (is colour (sRGB), is normal map), from the materials that use it."""
    out = {}

    def use(info, colour=False, normal=False):
        if info is None:
            return
        texture = gltf['textures'][info['index']]
        source = texture.get('source', texture.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
        was = out.get(source, (False, False))
        out[source] = (was[0] or colour, was[1] or normal)

    def walk(node, key=''):
        if isinstance(node, dict):
            if 'index' in node and key.endswith('Texture'):
                use(node, colour=key in ('baseColorTexture', 'emissiveTexture', 'diffuseTexture', 'sheenColorTexture', 'specularColorTexture'),
                    normal=key.endswith(('normalTexture', 'NormalTexture')))
            for k, v in node.items():
                walk(v, k)
        elif isinstance(node, list):
            for v in node:
                walk(v, key)

    walk(gltf.get('materials', []))
    return out


def compare(a, b):
    """PSNR (dB) and the share of pixels more than FAR_OFF levels away."""
    diff = ImageChops.difference(a, b)
    bands = diff.split()
    count = a.width * a.height
    squares = sum(v * v * c for band in bands for v, c in enumerate(band.histogram()))
    mse = squares / (count * len(bands))
    worst = bands[0]
    for band in bands[1:]:
        worst = ImageChops.lighter(worst, band)
    far = sum(worst.histogram()[FAR_OFF + 1:]) / count
    return (99.0 if mse == 0 else 10 * __import__('math').log10(255 * 255 / mse)), far


def encode(picture, colour, work, name):
    image = Image.open(io.BytesIO(picture))
    image = image.convert('RGBA' if image.mode in ('RGBA', 'LA', 'P') else 'RGB')
    if image.mode == 'RGBA' and image.getchannel('A').getextrema()[0] == 255:
        image = image.convert('RGB')
    size = tuple((v + 3) // 4 * 4 for v in image.size)  # block formats need multiples of four
    if size != image.size:
        image = image.resize(size, Image.LANCZOS)
    source, target, back = work / f'{name}.png', work / f'{name}.ktx2', work / f'{name}.back.png'
    image.save(source)

    def run(setting):
        target.unlink(missing_ok=True)
        subprocess.run([tool('toktx'), *toktx_args(setting, colour, flip=False), str(target), str(source)], check=True, capture_output=True)

    run(ETC1S)
    back.unlink(missing_ok=True)
    subprocess.run([tool('ktx'), 'extract', '--transcode', 'rgba8', str(target), str(back)], check=True, capture_output=True)
    psnr, far = compare(image, Image.open(back).convert(image.mode))
    if psnr >= MIN_PSNR and far <= MAX_FAR:
        return target.read_bytes(), f'ETC1S {psnr:.1f} dB'
    run(dict(UASTC, rdo=3.0))
    return target.read_bytes(), 'UASTC'


def convert(path, target, work):
    gltf, binary = read_glb(path)
    use = roles(gltf)
    todo = [(i, im) for i, im in enumerate(gltf.get('images', [])) if 'bufferView' in im and im.get('mimeType') != 'image/ktx2']
    if not todo:
        return None
    views = gltf['bufferViews']

    def slice_of(view):
        return binary[view.get('byteOffset', 0):view.get('byteOffset', 0) + view['byteLength']]

    def job(item):
        i, im = item
        return encode(slice_of(views[im['bufferView']]), use.get(i, (True, False))[0], work, f'{path.stem}-{i}')

    with ThreadPoolExecutor(max_workers=6) as pool:
        done = list(pool.map(job, todo))
    replaced = {im['bufferView']: data for (_, im), (data, _) in zip(todo, done)}

    # the binary chunk again, view by view: pictures swapped, everything else byte for byte (buffer 0 only; a meshopt
    # fallback buffer has no bytes of its own)
    out = bytearray()
    for n, view in enumerate(views):
        packed = view.get('extensions', {}).get('EXT_meshopt_compression')
        for holder in (packed, view):
            if holder is None or holder.get('buffer', 0) != 0:
                continue
            data = replaced.get(n, slice_of(holder))
            out += b'\0' * (-len(out) % 8)
            holder['byteOffset'] = len(out)
            holder['byteLength'] = len(data)
            out += data
    out += b'\0' * (-len(out) % 4)
    gltf['buffers'][0]['byteLength'] = len(out)
    for _, im in todo:
        im['mimeType'] = 'image/ktx2'
    for texture in gltf['textures']:
        extensions = texture.get('extensions', {})
        webp = extensions.pop('EXT_texture_webp', {})
        source = texture.pop('source', webp.get('source'))
        if source is not None:
            extensions['KHR_texture_basisu'] = {'source': source}
            texture['extensions'] = extensions
    for key in ('extensionsUsed', 'extensionsRequired'):
        names = [e for e in gltf.get(key, []) if e != 'EXT_texture_webp']
        gltf[key] = sorted(set(names) | {'KHR_texture_basisu'})
    target.parent.mkdir(parents=True, exist_ok=True)
    write_glb(target, gltf, bytes(out))
    return path.stat().st_size, target.stat().st_size, [how for _, how in done]


def convert_lightmap(source, target, work):
    """The venue's baked lightmap as UASTC (rate-distortion 6: inside the 2 MB texture budget), not flipped, as the glTF's second UV set expects."""
    png = work / 'lightmap.png'
    Image.open(source).convert('RGB').save(png)
    target.unlink(missing_ok=True)
    subprocess.run([tool('toktx'), *toktx_args(dict(UASTC, rdo=6.0), True, flip=False), str(target), str(png)], check=True, capture_output=True)
    return source.stat().st_size, target.stat().st_size


def write_manifest(copies):
    """One entry per copy, made from its original's (same source, author and licence)."""
    manifest = ASSETS / 'assets.manifest.json'
    text = manifest.read_bytes().decode('utf-8')
    data = json.loads(text)
    made = {new for new in copies.values()}
    entries = [e for e in data['assets'] if e['file'] not in made]
    by_file = {e['file']: e for e in entries}
    for old, new in sorted(copies.items()):
        entry = dict(by_file[old], file=new)
        entry['id'] += '-small'
        entry['modifications'] = (entry.get('modifications', '').rstrip()
                                  + ' Copy for Low/Medium quality with the pictures as KTX2, by tools/textures/glb_ktx2.py.')
        if new.endswith('.ktx2'):
            entry['budget'] = by_file[old].get('budget')
        entries.insert(entries.index(by_file[old]) + 1, entry)
    data['assets'] = entries
    newline = '\r\n' if '\r\n' in text else '\n'
    manifest.write_bytes((json.dumps(data, indent=2, ensure_ascii=False) + '\n').replace('\n', newline).encode('utf-8'))


def main():
    hall = ASSETS / 'venues' / 'kashmiri'
    jobs = [(p, ASSETS / 'models' / 'props-small' / p.name) for p in sorted((ASSETS / 'models' / 'props').glob('*.glb'))]
    jobs.append((hall / 'venue.glb', hall / 'venue-small.glb'))
    total = [0, 0]
    copies = {}

    def rel(p):
        return p.relative_to(ASSETS).as_posix()

    with tempfile.TemporaryDirectory() as folder:
        for path, target in jobs:
            result = convert(path, target, Path(folder))
            if not result:
                continue
            before, after, how = result
            total = [total[0] + before, total[1] + after]
            copies[rel(path)] = rel(target)
            print(f'{path.name}: {before} -> {after} bytes, {sum(h.startswith("ETC1S") for h in how)} ETC1S, {how.count("UASTC")} UASTC')
        before, after = convert_lightmap(hall / 'lightmap.webp', hall / 'lightmap-small.ktx2', Path(folder))
        copies[rel(hall / 'lightmap.webp')] = rel(hall / 'lightmap-small.ktx2')
        print(f'lightmap: {before} -> {after} bytes (UASTC)')
    write_manifest(copies)
    LIST.write_text(json.dumps(copies, indent=2) + '\n', encoding='utf-8')
    print(f'{len(copies)} copies; models {total[0]} -> {total[1]} bytes')


if __name__ == '__main__':
    main()
