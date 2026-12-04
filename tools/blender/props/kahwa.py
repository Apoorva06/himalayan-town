"""Kahwa service: engraved copper tray, Kashmiri copper kettle and small copper cups (khos) of saffron kahwa.

References: docs/visual-references/shared-assets #5-#10 (samovar on a walnut stand with cups, engraved samovars,
kahwa colour with saffron and almonds, naqashi engraving on copper). Engraving is drawn into textures (dark grooves
in polished copper), so the shapes stay simple. Every piece is an instanced mesh (built once, drawn many times), lit in the
browser by lamps and the room reflection; instances are never baked.

Local frame: Z up, origin at the surface the item stands on.
"""
import math

import numpy as np

from props.common import image_mat, join, lathe, noise2, place, rgb, shared, sweep

COPPER, GROOVE, SHINE = rgb('b8693d'), rgb('4a230f'), rgb('e0a070')


def _copper_base(h, w, seed):
    hammer = noise2((h, w), 9, seed)
    return COPPER[None, None, :] * (0.82 + 0.3 * hammer)[..., None]


def band_image(w=512, h=256):
    """Wraps around turned pieces (u around, v up): two ruled borders and a leaf scroll between them."""
    img = _copper_base(h, w, 3)
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    u, v = (xx + 0.5) / w, (yy + 0.5) / h
    groove = np.zeros((h, w), bool)
    for line in (0.3, 0.33, 0.67, 0.7):
        groove |= np.abs(v - line) < 0.004
    curve = 0.5 + 0.1 * np.sin(u * 2 * math.pi * 6)
    groove |= (np.abs(v - curve) < 0.006) & (v > 0.33) & (v < 0.67)
    for k in range(12):  # leaves off the scroll, alternating up and down
        cu = (k + 0.25) / 12
        cv = 0.5 + 0.1 * math.sin(cu * 2 * math.pi * 6) + (0.07 if k % 2 else -0.07)
        d = np.hypot((u - cu) * 4.0, (v - cv) * 1.6)
        groove |= np.abs(d - 0.045) < 0.006
    img[groove] = GROOVE
    return np.dstack([img, np.ones((h, w))])


def _chinar_leaf(lx, ly, size):
    """Distance-like field for a five-lobed leaf pointing +y: < 0 inside."""
    rho = np.hypot(lx, ly) / size
    phi = np.arctan2(lx, ly)
    edge = 0.62 + 0.38 * np.abs(np.cos(2.5 * phi)) ** 0.7
    return rho - edge


def tray_image(px=1024):
    """Round tray top (u, v over the disc): polished rim, leaf-scroll band, ring of eight chinar leaves, rosette."""
    img = _copper_base(px, px, 5)
    yy, xx = np.mgrid[0:px, 0:px].astype(float)
    x, y = (xx + 0.5) / px * 2 - 1, (yy + 0.5) / px * 2 - 1
    r, th = np.hypot(x, y), np.arctan2(y, x)
    groove = np.zeros((px, px), bool)
    for ring in (0.9, 0.87, 0.7, 0.67, 0.3, 0.27):
        groove |= np.abs(r - ring) < 0.0045
    scroll = 0.785 + 0.045 * np.sin(th * 16)
    groove |= (np.abs(r - scroll) < 0.005) & (r > 0.7) & (r < 0.87)
    for k in range(8):  # eight chinar leaves pointing outwards
        a = k * math.pi / 4
        cx, cy = 0.48 * math.cos(a), 0.48 * math.sin(a)
        lx = (x - cx) * math.sin(a) * -1 + (y - cy) * math.cos(a)
        ly = (x - cx) * math.cos(a) + (y - cy) * math.sin(a)
        f = _chinar_leaf(lx, ly, 0.16)
        groove |= np.abs(f) < 0.05
        groove |= (f < 0) & (np.abs(lx) < 0.006)  # midrib
    petal = r < 0.2 * (0.7 + 0.3 * np.abs(np.cos(4 * th)))
    groove |= petal & (np.abs(r - 0.2 * (0.7 + 0.3 * np.abs(np.cos(4 * th)))) < 0.012)
    groove |= r < 0.035
    img[groove] = GROOVE
    img[(r > 0.9) & (r < 1.0)] = SHINE * 0.85  # plain polished rim
    return np.dstack([img, np.ones((px, px))])


def kahwa_image(px=256):
    """Kahwa surface: clear amber with saffron threads and slivers of almond."""
    yy, xx = np.mgrid[0:px, 0:px].astype(float)
    x, y = (xx + 0.5) / px * 2 - 1, (yy + 0.5) / px * 2 - 1
    r = np.hypot(x, y)
    img = rgb('c07a1e')[None, None, :] * (1.05 - 0.35 * r)[..., None]
    rng = np.random.default_rng(9)
    for _ in range(7):  # saffron threads
        x0, y0, a = rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), rng.uniform(0, math.pi)
        t = (x - x0) * math.cos(a) + (y - y0) * math.sin(a)
        n = -(x - x0) * math.sin(a) + (y - y0) * math.cos(a) - 0.05 * np.sin(t * 9)
        img[(np.abs(n) < 0.012) & (np.abs(t) < 0.16)] = rgb('b8330f')
    for _ in range(6):  # almond slivers
        x0, y0, a = rng.uniform(-0.55, 0.55), rng.uniform(-0.55, 0.55), rng.uniform(0, math.pi)
        t = (x - x0) * math.cos(a) + (y - y0) * math.sin(a)
        n = -(x - x0) * math.sin(a) + (y - y0) * math.cos(a)
        img[(t / 0.13) ** 2 + (n / 0.045) ** 2 < 1] = rgb('eadcc0')
    return np.dstack([img, np.ones((px, px))])


def materials():
    return {
        'band': image_mat('copper_engraved', band_image(), rough=0.32, metal=1.0),
        'tray': image_mat('tray_engraved', tray_image(), rough=0.3, metal=1.0),
        'kahwa': image_mat('kahwa_surface', kahwa_image(), rough=0.08),
    }


def _disc(name, radius, z, m, seg=24):
    """Flat disc with planar UVs over [0, 1]: for the tray top and the kahwa surface."""
    from props.common import mesh
    verts = [(0, 0, z)] + [(radius * math.cos(2 * math.pi * i / seg), radius * math.sin(2 * math.pi * i / seg), z) for i in range(seg)]
    faces = [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)]
    uvs = [(0.5 + px / radius / 2, 0.5 + py / radius / 2) for px, py, _ in verts]
    return mesh(name, verts, faces, m, uvs, smooth=False)


def cup(mats, at):
    """Khos: a small footed copper cup, 8 cm across, filled with kahwa. Instanced (one mesh drawn many times)."""
    objs = [shared('khos', lambda: lathe('khos', [(0.0, 0.0), (0.024, 0.0), (0.026, 0.008), (0.022, 0.012), (0.034, 0.02),
                                                    (0.04, 0.045), (0.041, 0.052), (0.037, 0.05), (0.033, 0.02), (0.0, 0.016)],
                                           mats['band'], seg=16)),
            shared('khos_kahwa', lambda: _disc('kahwa', 0.0345, 0.04, mats['kahwa'], seg=14))]
    return place(objs, at)


def _kettle_mesh(mats):
    m = mats['band']
    parts = [lathe('kettle', [(0.0, 0.0), (0.055, 0.0), (0.058, 0.012), (0.05, 0.02), (0.085, 0.06), (0.095, 0.1),
                              (0.08, 0.15), (0.048, 0.185), (0.042, 0.2), (0.05, 0.205), (0.046, 0.215),
                              (0.03, 0.235), (0.012, 0.245), (0.014, 0.26), (0.0, 0.275)], m, seg=20, v_repeat=2.0)]
    parts.append(sweep('kettle_spout', [(0.075, 0, 0.07), (0.12, 0, 0.11), (0.15, 0, 0.17), (0.165, 0, 0.21), (0.185, 0, 0.225)],
                       [0.016, 0.011, 0.008, 0.007, 0.008], m, sides=8))
    parts.append(sweep('kettle_handle', [(-0.07, 0, 0.17), (-0.13, 0, 0.19), (-0.15, 0, 0.13), (-0.12, 0, 0.07), (-0.085, 0, 0.06)],
                       [0.008, 0.008, 0.008, 0.008, 0.008], m, sides=6))
    return join('kettle', parts)


def kettle(mats, at, rz=0.0):
    """Kashmiri copper kettle: pear body on a short foot, domed lid with a finial, swan-neck spout, loop handle."""
    return place([shared('kettle', lambda: _kettle_mesh(mats))], at, rz)


def tray(mats, at, radius=0.3):
    """Engraved round copper tray with a raised rolled rim (2 cm)."""
    key = f'tray_{int(radius * 100)}'
    objs = [shared(key + '_top', lambda: _disc('tray_top', radius * 0.94, 0.004, mats['tray'], seg=32)),
            shared(key + '_rim', lambda: lathe('tray_rim', [(radius * 0.94, 0.004), (radius, 0.012), (radius * 1.02, 0.02),
                                                             (radius * 0.99, 0.022), (radius * 0.95, 0.008), (radius * 0.9, 0.0),
                                                             (0.0, 0.0)], mats['band'], seg=32, v_repeat=0.25))]
    return place(objs, at)


def service(mats, at, rz=0.0, cups=3, radius=0.3, seed=0):
    """Tray with the kettle and `cups` cups arranged around it. `at` is the table-top point under the tray centre."""
    rng = np.random.default_rng(seed)
    objs = tray(mats, at, radius)
    x, y, z = at
    objs += kettle(mats, (x - 0.06 * math.cos(rz), y - 0.06 * math.sin(rz), z + 0.006), rz + 0.4)
    for k in range(cups):
        a = rz + 0.9 + k * 2 * math.pi / (cups + 1) + rng.uniform(-0.15, 0.15)
        objs += cup(mats, (x + 0.19 * math.cos(a), y + 0.19 * math.sin(a), z + 0.006))
    return objs
