"""Resize the raw texture set to 2K and 1K and pack ORM maps (V03.2). Runs inside Blender for its image I/O and numpy.

    python tools/blender/run.py tools/textures/process.py

Reads  assets-src/textures/raw/<set>/{color,normal,ao,rough | arm}.jpg   (from fetch.py)
Writes assets-src/textures/2k/<set>/<set>_{color,normal,orm}_2k.jpg      (kept for a later high tier)
       public/assets/textures/<set>/<set>_{color,normal,orm}_1k.jpg      (served; listed in the manifest)

ORM is the glTF channel layout: red = ambient occlusion, green = roughness, blue = metalness (0, none of these are metal).
Downsizing averages 2x2 blocks; normal vectors are renormalised afterwards so the lighting stays correct.
"""
import json
import os
import sys

import bpy
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CONFIG = os.path.join(ROOT, 'tools', 'textures', 'textures.json')
RAW = os.path.join(ROOT, 'assets-src', 'textures', 'raw')
OUT = {2048: os.path.join(ROOT, 'assets-src', 'textures', '2k'), 1024: os.path.join(ROOT, 'public', 'assets', 'textures')}
QUALITY = {'color': 88, 'normal': 92, 'orm': 88}


def load(path, size):
    """RGB float array (height, width, 3) at size x size, values 0..1, with no colour conversion."""
    image = bpy.data.images.load(path)
    image.colorspace_settings.name = 'Non-Color'
    if tuple(image.size) != (size, size):
        image.scale(size, size)
    pixels = np.empty(size * size * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return pixels.reshape(size, size, 4)[:, :, :3]


def halve(rgb):
    h, w, c = rgb.shape
    return rgb.reshape(h // 2, 2, w // 2, 2, c).mean(axis=(1, 3))


def renormalise(rgb):
    v = rgb * 2.0 - 1.0
    v /= np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-6)
    return v * 0.5 + 0.5


def save(rgb, path, quality):
    h, w, _ = rgb.shape
    image = bpy.data.images.new(os.path.basename(path), w, h, alpha=False, float_buffer=False)
    image.colorspace_settings.name = 'Non-Color'
    rgba = np.concatenate([np.clip(rgb, 0, 1), np.ones((h, w, 1), dtype=np.float32)], axis=2)
    image.pixels.foreach_set(rgba.astype(np.float32).ravel())
    os.makedirs(os.path.dirname(path), exist_ok=True)
    scene = bpy.context.scene
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.color_management = 'OVERRIDE'
    scene.render.image_settings.view_settings.view_transform = 'Standard'
    scene.render.image_settings.quality = quality
    image.save_render(path, scene=scene)
    bpy.data.images.remove(image)


def process(entry):
    folder = os.path.join(RAW, entry['id'])
    maps = {'color': load(os.path.join(folder, 'color.jpg'), 2048), 'normal': load(os.path.join(folder, 'normal.jpg'), 2048)}
    if os.path.exists(os.path.join(folder, 'arm.jpg')):
        arm = load(os.path.join(folder, 'arm.jpg'), 2048)
        ao, rough = arm[:, :, 0], arm[:, :, 1]
    else:
        ao = load(os.path.join(folder, 'ao.jpg'), 2048)[:, :, 0]
        rough = load(os.path.join(folder, 'rough.jpg'), 2048)[:, :, 0]
    maps['orm'] = np.stack([ao, rough, np.zeros_like(ao)], axis=2)
    ship = entry.get('ship', 1024)  # ML1: small decor sets ship at 512 (served as <set>_<map>_512.jpg)
    for size in (2048, ship):
        while maps['color'].shape[0] > size:
            maps = {k: halve(v) for k, v in maps.items()}
            maps['normal'] = renormalise(maps['normal'])
        tag = {2048: '2k', 1024: '1k'}.get(size, str(size))
        for name, rgb in maps.items():
            path = os.path.join(OUT[2048] if size == 2048 else OUT[1024], entry['id'], f'{entry["id"]}_{name}_{tag}.jpg')
            save(rgb, path, QUALITY[name])
            print(f'{os.path.relpath(path, ROOT)}  {os.path.getsize(path)} bytes')


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    config = json.load(open(CONFIG, encoding='utf-8'))
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for entry in config['sets']:
        if not only or entry['id'] in only:
            process(entry)


main()
