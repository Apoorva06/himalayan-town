"""Own-work procedural texture maps for the shared material library (ML1). Runs inside Blender for its JPEG I/O and numpy.

    python tools/blender/run.py tools/materials/procedural.py                 # every set
    python tools/blender/run.py tools/materials/procedural.py -- metal-worn   # only these sets

Writes public/assets/textures/<set>/<set>_<map>_<size>.jpg (then compress with tools/textures/compress.py --textures-only).
Every map tiles seamlessly: the noise is filtered white noise in the frequency domain (periodic by construction) and the
cellular noise wraps around the edges.

Map rules (the same as the Poly Haven sets): color is sRGB-encoded; normal is OpenGL (+Y up), linear; orm is linear with
red = ambient occlusion, green = roughness, blue = metalness. Arrays are in Blender pixel order (row 0 = bottom).
Seeds are fixed, so the output is reproducible.
"""
import os
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TEXTURES = os.path.join(ROOT, 'public', 'assets', 'textures')
QUALITY = {'color': 90, 'normal': 92, 'orm': 90}
TAG = {1024: '1k', 512: '512', 256: '256'}


# ---------------------------------------------------------------- tileable noise

def fft_noise(n, beta, seed, aniso=(1.0, 1.0), low=1.0):
    """Tileable fractal noise, 0..1. beta: spectral slope (higher = smoother). aniso stretches features (x, y)."""
    rng = np.random.default_rng(seed)
    white = rng.standard_normal((n, n))
    # multiplying a direction's frequencies attenuates change along it, so features stretch along that axis
    # (fixed 3 Dec 2026: this divided, which stretched features across the intended axis)
    fy = np.fft.fftfreq(n)[:, None] * n * aniso[1]
    fx = np.fft.fftfreq(n)[None, :] * n * aniso[0]
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1.0
    amp = 1.0 / np.maximum(f, low) ** beta
    amp[0, 0] = 0.0
    out = np.real(np.fft.ifft2(np.fft.fft2(white) * amp))
    out -= out.min()
    return out / max(out.max(), 1e-9)


def worley(n, cells, seed):
    """Tileable cellular noise: distance to the nearest feature point (F1) and second nearest (F2), in cell units."""
    rng = np.random.default_rng(seed)
    pts = rng.random((cells, cells, 2))
    y, x = np.mgrid[0:n, 0:n] * (cells / n)
    cx, cy = np.floor(x).astype(int), np.floor(y).astype(int)
    f1 = np.full((n, n), 9.0)
    f2 = np.full((n, n), 9.0)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            gx, gy = cx + dx, cy + dy
            p = pts[gy % cells, gx % cells]
            d = np.hypot(gx + p[..., 0] - x, gy + p[..., 1] - y)
            f2 = np.where(d < f1, f1, np.minimum(f2, d))
            f1 = np.minimum(f1, d)
    return f1, f2


def normal_from_height(h, strength):
    """OpenGL normal map (+Y up) from a tileable height field; strength = height units per pixel step."""
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    v = np.stack([-dx, -dy, np.ones_like(h)], axis=2)
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    return v * 0.5 + 0.5


def srgb(hex_colour):
    """Linear RGB of an sRGB hex colour."""
    c = np.array([int(hex_colour[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def encode_srgb(lin):
    lin = np.clip(lin, 0, 1)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)


def mix(a, b, t):
    t = t[..., None] if np.ndim(t) == 2 else t
    return a * (1 - t) + b * t


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- the sets

def deodar(n=1024):
    """Weathered deodar beam face (ML1 fix, 3 Dec 2026): continuous grain along v with no plank joints, raised latewood
    (weathering erodes the soft earlywood), long fibres, drying checks, a few knots, faint adze scallops across the grain and
    patches of silver-grey weathering. Neutral warm brown; the material's tint sets the final colour."""
    x = np.linspace(0, 1, n, endpoint=False)[None, :]  # across the grain
    y = np.linspace(0, 1, n, endpoint=False)[:, None]  # along the grain
    warp = fft_noise(n, 2.2, 81, aniso=(1.0, 6.0))
    warp2 = fft_noise(n, 1.6, 82, aniso=(1.0, 3.0))
    f1, _ = worley(n, 4, 86)
    knot_core = (1 - smooth(0.0, 0.1, f1)) * (fft_noise(n, 1.0, 87) > 0.58)
    knot_field = np.exp(-f1 * 7.0) * (fft_noise(n, 1.0, 87) > 0.58)
    phase = x * 36 + 8.0 * warp + 2.5 * warp2 + 1.5 * knot_field  # irregular ring widths
    ring = phase - np.floor(phase)
    latewood = smooth(0.55, 0.85, ring) * (1 - smooth(0.93, 1.0, ring))
    fibres = fft_noise(n, 0.7, 83, aniso=(1.0, 25.0))
    streaks = fft_noise(n, 1.2, 90, aniso=(1.0, 14.0))  # broad tone changes running along the beam
    ridge = 1 - np.abs(2 * fft_noise(n, 1.7, 84, aniso=(1.0, 30.0)) - 1)
    crack = smooth(0.955, 0.99, ridge) * smooth(0.45, 0.6, fft_noise(n, 2.0, 85, aniso=(1.0, 5.0)))
    scallop = y * 14 + 2.5 * warp2
    adze = (scallop - np.floor(scallop) - 0.5) ** 2 * smooth(0.55, 0.7, fft_noise(n, 2.4, 89))
    silver = smooth(0.5, 0.8, fft_noise(n, 2.0, 88, aniso=(1.0, 5.0)) * 0.8 + fibres * 0.2)
    height = 0.6 * latewood + 0.3 * fibres + 0.25 * streaks - 1.6 * crack - 0.5 * adze + 0.4 * knot_core
    col = mix(srgb('#8a6a50'), srgb('#4a3224'), np.clip(latewood * 0.75 + (fibres - 0.5) * 0.5, 0, 1))
    col *= (0.72 + 0.5 * streaks)[..., None]
    col = mix(col, srgb('#8a867f') * (0.75 + 0.4 * fibres)[..., None], silver * 0.55)
    col *= (1 - 0.85 * crack)[..., None] * (1 - 0.55 * knot_core)[..., None] * (1 - 0.18 * (1 - latewood) * adze * 4)[..., None]
    return {
        'color': encode_srgb(col),
        'normal': normal_from_height(height, 5.0),
        'orm': np.stack([np.clip(1 - 0.7 * crack - 0.15 * (1 - latewood) * 0.5 - 0.3 * knot_core, 0, 1),
                         np.clip(0.78 + 0.18 * silver + 0.08 * fibres - 0.1 * knot_core, 0, 1), np.zeros_like(x + y)], axis=2),
    }


def plaster_lime(n=1024):
    """Lime-wash over mud plaster: the clay plaster's own detail under a pale lime coat, worn through in patches."""
    clay = load(os.path.join(TEXTURES, 'plaster-clay', 'plaster-clay_color_1k.jpg'))
    clay_lin = np.where(clay <= 0.04045, clay / 12.92, ((clay + 0.055) / 1.055) ** 2.4)
    lum = clay_lin @ np.array([0.2126, 0.7152, 0.0722])
    detail = (lum / lum.mean())[..., None] ** 0.8
    lime = srgb('#e4ddcf') * detail
    # brush coats: soft horizontal streaks; worn patches: low-frequency noise thresholded, with a ragged edge
    coats = fft_noise(n, 1.6, 11, aniso=(4.0, 1.0))
    lime *= (0.94 + 0.08 * coats)[..., None]
    # several small worn patches per tile (one large patch would repeat visibly), concentrated where a second field is high
    # ML1 fix (3 Dec 2026): fewer, smaller, softer-edged patches at lower strength, so their repeat is not noticed on wide walls;
    # the large-scale variation comes from the material's macro map instead
    worn = smooth(0.70, 0.80, fft_noise(n, 1.3, 12, low=6.0) * 0.75 + fft_noise(n, 1.0, 13) * 0.25) * smooth(0.55, 0.8, fft_noise(n, 2.4, 15))
    grime = fft_noise(n, 2.6, 14)
    col = mix(lime, mix(lime, clay_lin * 1.05, 0.7), worn * 0.75)  # the mud shows through softly, never as bare clay
    col *= (0.92 + 0.10 * grime)[..., None]
    return {'color': encode_srgb(col)}


def metal(n=512):
    """Shared worn-metal maps (brass, wrought iron) and the aged-copper colour and ORM that share its normal."""
    f1, _ = worley(n, 10, 21)
    dents = np.cos(np.clip(f1 / 0.75, 0, 1) * np.pi / 2) ** 2  # soft round hammer dents, no cell edges
    fine = fft_noise(n, 1.2, 22)
    scratches = smooth(0.66, 0.74, fft_noise(n, 0.9, 23, aniso=(14.0, 1.0)))
    height = -0.35 * dents + 0.3 * fft_noise(n, 2.0, 26) + 0.12 * fine - 0.08 * scratches
    crevice = smooth(0.5, 1.0, dents) * 0.4
    tarnish = np.clip(0.8 * fft_noise(n, 2.2, 24) + 0.35 * crevice - 0.25, 0, 1)
    grey = 0.92 - 0.38 * tarnish - 0.05 * fine + 0.06 * scratches
    out = {
        'metal-worn': {
            'color': encode_srgb(np.repeat(grey[..., None], 3, axis=2)),
            'normal': normal_from_height(height, 4.0),
            'orm': np.stack([1 - 0.35 * crevice, 0.55 + 0.4 * tarnish - 0.1 * scratches, 1 - 0.25 * smooth(0.6, 0.9, tarnish)], axis=2),
        }
    }
    # aged copper: warm metal, darker oxide in the tarnish, a little pale-green verdigris deep in the crevices
    verd = smooth(0.72, 0.9, 0.75 * fft_noise(n, 1.8, 25) + 0.4 * tarnish) * 0.7  # sparse patches where the oxide is heaviest
    copper = mix(srgb('#c27a55') * (0.85 + 0.15 * fine)[..., None], srgb('#5a3428'), tarnish * 0.75)
    copper = mix(copper, srgb('#7ea595'), verd)
    out['copper-aged'] = {
        'color': encode_srgb(copper),
        'orm': np.stack([1 - 0.35 * crevice, 0.45 + 0.35 * tarnish + 0.4 * verd, (1 - verd) * (1 - 0.2 * tarnish)], axis=2),
    }
    return out


def ceramic(n=512):
    """Glazed earthenware: throwing rings, glaze pooling, iron speckles. Neutral colour, tinted per piece."""
    v = np.linspace(0, 1, n, endpoint=False)[:, None]
    wobble = fft_noise(n, 2.0, 31, aniso=(3.0, 1.0))
    rings = np.sin(2 * np.pi * (v * 24 + 0.6 * wobble))  # 24 rings per tile height
    runs = fft_noise(n, 1.8, 32, aniso=(1.0, 5.0))  # glaze runs (vertical)
    f1, _ = worley(n, 40, 33)
    speck = 1 - smooth(0.05, 0.16, f1) * 1.0
    speck *= fft_noise(n, 1.0, 34) > 0.55
    height = 0.25 * rings + 0.35 * runs
    pool = smooth(0.3, 1.0, -rings) * 0.5 + 0.5 * runs
    grey = 0.86 - 0.12 * pool - 0.45 * speck
    col = np.stack([grey * 1.0, grey * 0.985, grey * 0.96], axis=2)
    return {
        'color': encode_srgb(col),
        'normal': normal_from_height(height, 2.5),
        'orm': np.stack([1 - 0.15 * pool, 0.32 + 0.25 * speck + 0.1 * runs, np.zeros_like(grey)], axis=2),
    }


def parchment(n=512):
    """Handmade paper: cream base, cloudy mottling, long fibres, a few foxing spots, soft cockling."""
    mottle = fft_noise(n, 1.6, 41)
    fibres = fft_noise(n, 0.8, 42, aniso=(10.0, 1.0)) * 0.6 + fft_noise(n, 0.8, 43, aniso=(1.0, 8.0)) * 0.4
    f1, _ = worley(n, 9, 44)
    fox = (1 - smooth(0.0, 0.3, f1)) * smooth(0.66, 0.75, fft_noise(n, 1.4, 45)) * 0.7
    col = srgb('#ead9b8') * (0.9 + 0.14 * mottle + 0.06 * fibres)[..., None]
    col = mix(col, srgb('#a77d4c'), fox * 0.45)
    cockle = fft_noise(n, 2.6, 46)
    return {
        'color': encode_srgb(col),
        'normal': normal_from_height(1.5 * cockle + 0.25 * fibres, 3.0),
        'orm': np.stack([np.ones_like(mottle) * 0.98, 0.82 + 0.12 * fibres, np.zeros_like(mottle)], axis=2),
    }


def candle_wax(n=256):
    """Ivory candle wax: vertical drips and soft unevenness."""
    drips = fft_noise(n, 1.2, 51, aniso=(1.0, 12.0))
    soft = fft_noise(n, 2.2, 52)
    col = srgb('#efe4cc') * (0.93 + 0.07 * soft + 0.04 * drips)[..., None]
    return {
        'color': encode_srgb(col),
        'normal': normal_from_height(0.8 * drips + 0.6 * soft, 3.0),
        'orm': np.stack([np.ones_like(soft), 0.42 + 0.15 * soft, np.zeros_like(soft)], axis=2),
    }


def glass_old(n=256):
    """Hand-made window glass: gentle waviness and a few seed bubbles. ORM green scales the material's roughness."""
    wave = fft_noise(n, 2.4, 61, aniso=(1.0, 3.0))
    f1, _ = worley(n, 12, 62)
    seeds = (1 - smooth(0.0, 0.05, f1)) * (fft_noise(n, 1.0, 63) > 0.7)
    rough = 0.7 + 0.3 * fft_noise(n, 1.4, 64)
    return {
        'normal': normal_from_height(2.0 * wave - 0.6 * seeds, 4.0),
        'orm': np.stack([np.ones_like(wave), rough, np.zeros_like(wave)], axis=2),
    }


def macro_variation(n=256):
    """Anti-tiling data (linear, stored in a 'normal'-free 'orm'-style map): R = large blotches, G = medium, B = a second large field."""
    return {'orm': np.stack([fft_noise(n, 2.6, 71), fft_noise(n, 1.8, 72), fft_noise(n, 2.6, 73)], axis=2)}


# ---------------------------------------------------------------- I/O (Blender)

def load(path):
    import bpy
    image = bpy.data.images.load(path)
    image.colorspace_settings.name = 'Non-Color'
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    bpy.data.images.remove(image)
    return px.reshape(h, w, 4)[:, :, :3].astype(np.float64)


def save(rgb, path, quality):
    import bpy
    h, w, _ = rgb.shape
    image = bpy.data.images.new(os.path.basename(path), w, h, alpha=False, float_buffer=False)
    image.colorspace_settings.name = 'Non-Color'
    rgba = np.concatenate([np.clip(rgb, 0, 1), np.ones((h, w, 1))], axis=2)
    image.pixels.foreach_set(rgba.astype(np.float32).ravel())
    os.makedirs(os.path.dirname(path), exist_ok=True)
    scene = bpy.context.scene
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.color_management = 'OVERRIDE'
    scene.render.image_settings.view_settings.view_transform = 'Standard'
    scene.render.image_settings.quality = quality
    image.save_render(path, scene=scene)
    bpy.data.images.remove(image)


SETS = {
    'plaster-limewash': lambda: {'plaster-limewash': plaster_lime()},  # set renamed 4 Dec 2026: plaster-lime is the café's CC0 set
    'deodar-weathered': lambda: {'deodar-weathered': deodar()},
    'metal-worn': metal,  # also writes copper-aged
    'ceramic-glaze': lambda: {'ceramic-glaze': ceramic()},
    'parchment': lambda: {'parchment': parchment()},
    'candle-wax': lambda: {'candle-wax': candle_wax()},
    'glass-old': lambda: {'glass-old': glass_old()},
    'macro-variation': lambda: {'macro-variation': macro_variation()},
}


def main():
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for key, make in SETS.items():
        if only and key not in only:
            continue
        for set_id, maps in make().items():
            for name, rgb in maps.items():
                tag = TAG[rgb.shape[0]]
                path = os.path.join(TEXTURES, set_id, f'{set_id}_{name}_{tag}.jpg')
                save(rgb, path, QUALITY[name])
                print(f'{os.path.relpath(path, ROOT)}  {os.path.getsize(path)} bytes')


if __name__ == '__main__':
    main()
