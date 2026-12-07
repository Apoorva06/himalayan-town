"""Compress textures to KTX2 and house models with meshopt (V03.5). Standard library only; calls toktx and gltf-transform.

    python tools/textures/compress.py                    # settings from src/world/config/compression.json
    python tools/textures/compress.py --profile etc1s    # comparison variants into assets-src/compare/
    python tools/textures/compress.py --profile uastc

toktx: KTX-Software 4.4.2, found through the TOKTX variable, PATH, or the per-user folder
%LOCALAPPDATA%\\Programs\\KTX-Software\\4.4.2\\bin (extracted from the signed installer, no admin rights).
gltf-transform: npm devDependency (npx).

Encodings: ETC1S is small to download but blurs fine detail; UASTC keeps detail and is larger to download.
Both are transcoded in the browser to a GPU format (BC7 on the Dell) of 1 byte per pixel, a quarter of a JPEG's memory.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
CONFIG = PROJECT / 'src' / 'world' / 'config' / 'compression.json'
TEXTURES = PROJECT / 'public' / 'assets' / 'textures'
MODELS = PROJECT / 'assets-src' / 'models' / 'buildings'
COMPARE = PROJECT / 'assets-src' / 'compare'
DEFAULT_BIN = Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'KTX-Software' / '4.4.2' / 'bin'
UASTC = {'encode': 'uastc', 'uastcQuality': 2, 'rdo': 1.0, 'zstd': 18}
PROFILES = {
    'etc1s': {k: {'encode': 'etc1s', 'etc1sQuality': 255, 'etc1sLevel': 4} for k in ('colour', 'orm')},
    'uastc': {k: dict(UASTC) for k in ('colour', 'orm')},
}
for profile in PROFILES.values():
    profile['normal'] = dict(UASTC)
    profile['atlas'] = dict(UASTC)
# everything ETC1S, normals too: smallest download, lowest quality
PROFILES['etc1s-all'] = dict(PROFILES['etc1s'], normal={'encode': 'etc1s', 'etc1sQuality': 255, 'etc1sLevel': 4})


def tool(name):
    found = os.environ.get(name.upper()) or shutil.which(name) or (DEFAULT_BIN / f'{name}.exe')
    if not Path(found).is_file():
        sys.exit(f'{name} not found: install KTX-Software 4.4.2 (see tools/README.md) or set {name.upper()}')
    return str(found)


def toktx_args(setting, colour, flip=True):
    # flip: tiling textures are loaded upright like the JPEGs (flipY); glTF atlases are not flipped
    args = ['--t2', '--genmipmap', '--assign_oetf', 'srgb' if colour else 'linear']
    if setting.get('filter'):
        args += ['--filter', setting['filter']]
    if flip:
        args.append('--lower_left_maps_to_s0t0')
    if setting['encode'] == 'etc1s':
        args += ['--encode', 'etc1s', '--clevel', str(setting['etc1sLevel']), '--qlevel', str(setting['etc1sQuality'])]
    else:
        args += ['--encode', 'uastc', '--uastc_quality', str(setting['uastcQuality']), '--zcmp', str(setting['zstd'])]
        if setting.get('rdo'):
            args += ['--uastc_rdo_l', str(setting['rdo'])]  # rate-distortion: small quality cost, much smaller download
    return args


def encode(source, target, setting, colour, flip=True):
    target.parent.mkdir(parents=True, exist_ok=True)
    target.unlink(missing_ok=True)  # ML1: toktx sometimes fails (exit 2) when the output file already exists
    subprocess.run([tool('toktx'), *toktx_args(setting, colour, flip), str(target), str(source)], check=True, capture_output=True)
    return target.stat().st_size


def compress_textures(settings, out_root, only=None):
    # only (--textures-only) or TEXTURE_SETS=a,b limits the run to those sets (new library additions), leaving every other
    # shipped file untouched
    only = only or {s for s in os.environ.get('TEXTURE_SETS', '').split(',') if s}
    jobs = []
    # ML1: the material library adds 512 and 256 sets (small decor, own-work procedural maps)
    for jpg in sorted(j for tag in ('1k', '512', '256') for j in TEXTURES.rglob(f'*_{tag}.jpg')):
        if only and jpg.parent.name not in only:
            continue
        kind = jpg.stem.split('_')[-2]  # color / normal / orm
        role = 'colour' if kind == 'color' else kind
        # per-set overrides (compression.json textures.sets): e.g. stone-grey's normal map as UASTC (6 Dec 2026)
        setting = settings.get('sets', {}).get(jpg.parent.name, {}).get(role) or settings[role]
        jobs.append((jpg, out_root / jpg.parent.name / (jpg.stem + '.ktx2'), setting, kind == 'color'))
    with ThreadPoolExecutor(max_workers=4) as pool:
        return sum(pool.map(lambda job: encode(*job), jobs))


def npx(*args, env=None):
    subprocess.run(['npx', 'gltf-transform', *args], check=True, cwd=PROJECT, shell=os.name == 'nt', capture_output=True, env=env)


def has_images(glb):
    """True when a GLB embeds pictures (its JSON chunk lists images)."""
    data = glb.read_bytes()
    length = int.from_bytes(data[12:16], 'little')
    return bool(json.loads(data[20:20 + length]).get('images'))


def compress_models(settings, out_root, only=None):
    """meshopt geometry for both GLBs; the far GLB's embedded atlas textures become KTX2 UASTC; the weights atlas too."""
    out_root.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ, PATH=str(Path(tool('toktx')).parent) + os.pathsep + os.environ.get('PATH', ''))
    level = settings.get('geometry', {}).get('level', 'medium')
    for glb in sorted(MODELS.glob('*.glb')):
        if only and glb.stem.rsplit('_', 1)[0] not in only:
            continue
        target = out_root / glb.name
        source = glb
        if not glb.stem.endswith('_far') and has_images(glb):  # V03b: the produce atlas embedded in a close-up file
            npx('etc1s', str(glb), str(target), '--quality', '255', env=env)
            source = target
        if glb.stem.endswith('_far'):  # textures first: a later step would drop the meshopt compression
            npx('uastc', str(glb), str(target), '--level', str(settings['textures']['atlas']['uastcQuality']),
                '--zstd', str(settings['textures']['atlas']['zstd']), env=env)
            source = target
        npx('meshopt', str(source), str(target), '--level', level, env=env)
        print(f'{target.relative_to(PROJECT)}  {target.stat().st_size} bytes')
    for weights in sorted(MODELS.glob('textures/*/atlas_weights.png')):
        if only and weights.parent.name not in only:
            continue
        target = out_root / f'{weights.parent.name}_far_weights.ktx2'
        encode(weights, target, settings['textures']['atlas'], False, flip=False)
        print(f'{target.relative_to(PROJECT)}  {target.stat().st_size} bytes')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--profile', choices=sorted(PROFILES))
    parser.add_argument('--models-only', action='store_true')
    parser.add_argument('--model', nargs='+', help='with --models-only: only these building variants (e.g. farmhouse_garden)')
    parser.add_argument('--textures-only', nargs='+', metavar='SET', help='encode only these texture sets, no models')
    args = parser.parse_args(argv)
    config = json.loads(CONFIG.read_text(encoding='utf-8'))
    if not config['enabled'] and not args.profile:
        print('compression is off in compression.json: nothing to do')
        return 0
    if args.profile:
        textures = dict(config['textures'], **PROFILES[args.profile])
        total = compress_textures(textures, COMPARE / args.profile / 'textures')
        print(f'{args.profile}: textures {total} bytes')
        return 0
    if args.textures_only:
        print(f'textures: {compress_textures(config["textures"], TEXTURES, set(args.textures_only))} bytes')
        return 0
    if not args.models_only:
        print(f'textures: {compress_textures(config["textures"], TEXTURES)} bytes')
    if os.environ.get('TEXTURE_SETS'):
        return 0  # a texture-only library addition: the building models are not rebuilt
    compress_models(config, MODELS / 'compressed', set(args.model or []))
    return 0


if __name__ == '__main__':
    sys.exit(main())
