"""Kashmiri copper samovar: footed urn with an engraved belly, central chimney with a vented crown, brass rings,
side handles and a front tap, standing on an engraved drip tray.

References: docs/visual-references/shared-assets #5-#8 and #52 (engraved Kashmiri samovars). Own work, built in
place of the Sketchfab model (its download needs a signed-in account). The engraving is drawn into textures
(naqashi: bright motifs on a darker matted ground), so the shape stays light (about 2k triangles). Instanced,
lit live by lamps and the room reflection; never baked.

Local frame: Z up, origin at the surface it stands on, tap facing -Y (towards the guests).
"""
import math

import numpy as np

from props.common import image_mat, lathe, noise2, place, rgb, shared, sweep
from props.kahwa import GROOVE, SHINE, _chinar_leaf, _copper_base, tray

BRASS = rgb('c9a24a')
SCALE = 0.82

# belly profile (radius, height): the engraved part, from the foot to the shoulder
BELLY = [(0.1, 0.13), (0.17, 0.155), (0.225, 0.2), (0.255, 0.26), (0.268, 0.33), (0.262, 0.4), (0.24, 0.47),
         (0.2, 0.535), (0.155, 0.575)]


def _profile_length(profile):
    return sum(math.hypot(r1 - r0, z1 - z0) for (r0, z0), (r1, z1) in zip(profile, profile[1:]))


def belly_image(w=2048, h=1024):
    """u around, v up the belly profile. Zones (by profile length): fluted gadroons, six arched cartouches with a
    chinar leaf each on a matted ground and a rosette between them, then a leaf-scroll band under the shoulder."""
    img = _copper_base(h, w, 11)
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    u, v = (xx + 0.5) / w, (yy + 0.5) / h
    circ, length = 2 * math.pi * 0.25, _profile_length(BELLY)  # metres around (at the widest) and along the profile
    groove = np.zeros((h, w), bool)

    # gadroons: 32 rounded flutes, shaded so they read as relief, each with a rounded top
    fl = (u * 32) % 1.0
    flutes = v < 0.2
    img[flutes] *= (0.82 + 0.28 * np.sin(fl * math.pi))[flutes][:, None]
    top = 0.2 - 0.025 * (1 - np.sin(fl * math.pi))
    groove |= (np.abs(fl - 0.5) > 0.47) & (v < top)
    groove |= np.abs(v - top) < 0.004
    for line in (0.225, 0.24, 0.76, 0.775, 0.965):
        groove |= np.abs(v - line) < 0.0035

    # six cartouches: pointed arches in metres, so shapes keep their proportions on the curved belly
    a, b = 0.255, 0.745
    zone = (v > a) & (v < b)
    hw, y0, y1 = 0.085, 0.012, (b - a) * length * 0.6
    ht = (b - a) * length * 0.93 - y1
    for k in range(6):
        cu = (k + 0.5) / 6
        du = (u - cu + 0.5) % 1.0 - 0.5
        lx, ly = du * circ, (v - a) * length

        def inside(e):
            t = np.clip(np.abs(lx) / (hw + e), 0, 1)
            return (np.abs(lx) < hw + e) & (ly > y0 - e) & (ly < y1 + (ht + e) * np.sqrt(1 - t) ** 1.2)
        outer, inner = inside(0.004), inside(-0.004)
        groove |= zone & outer & ~inner
        groove |= zone & inside(-0.011) & ~inside(-0.016)  # second, inner line
        leaf = _chinar_leaf(lx, ly - (y1 * 0.62), 0.058)
        ground = zone & inside(-0.016) & (leaf > 0.06)
        img[ground] *= 0.55  # matted ground: darker, with punched dots
        dots = (((xx * 0.25).astype(int) + (yy * 0.25).astype(int) * 7) % 5 == 0)
        groove |= ground & dots
        body = zone & (leaf < 0)
        img[body] = SHINE * 0.92
        groove |= zone & (np.abs(leaf) < 0.05)
        rho, phi = np.hypot(lx, ly - y1 * 0.62), np.arctan2(lx, ly - y1 * 0.62)
        for ang in (0.0, 1.25, -1.25):  # midrib and two side veins
            groove |= body & (np.abs(phi - ang) < 0.06) & (rho < 0.045)
        # rosette between this cartouche and the next
        rx, ry = ((u - k / 6 + 0.5) % 1.0 - 0.5) * circ, (v - a) * length - y1 * 0.55
        rr, rth = np.hypot(rx, ry), np.arctan2(ry, rx)
        petals = 0.022 * (0.65 + 0.35 * np.abs(np.cos(3 * rth)))
        groove |= zone & (np.abs(rr - petals) < 0.0022)
        groove |= zone & (rr < 0.005)

    # leaf scroll under the shoulder
    sc = (v > 0.785) & (v < 0.955)
    curve = 0.87 + 0.05 * np.sin(u * 2 * math.pi * 10)
    groove |= sc & (np.abs(v - curve) < 0.005)
    for k in range(20):
        cu = (k + 0.25) / 20
        cv = 0.87 + 0.05 * math.sin(cu * 2 * math.pi * 10) + (0.04 if k % 2 else -0.04)
        d = np.hypot(((u - cu + 0.5) % 1.0 - 0.5) * 9.0, (v - cv) * 2.0)
        groove |= sc & (np.abs(d - 0.05) < 0.007)
    img[groove] = GROOVE
    return np.dstack([np.clip(img, 0, 1), np.ones((h, w))])


def brass_image(px=128):
    hammer = noise2((px, px), 6, 21)
    img = BRASS[None, None, :] * (0.85 + 0.25 * hammer)[..., None]
    return np.dstack([np.clip(img, 0, 1), np.ones((px, px))])


def materials(kahwa_mats):
    """Reuses the kahwa set's engraved copper ('band') and tray, and adds the belly and brass."""
    return dict(kahwa_mats,
                belly=image_mat('samovar_belly', belly_image(), rough=0.3, metal=1.0),
                brass=image_mat('brass_hammered', brass_image(), rough=0.28, metal=1.0))


def _ring(name, r, z, m, t=0.012):
    return lathe(name, [(r - 0.004, z - t), (r + t, z), (r - 0.004, z + t)], m, seg=32)


def _parts(mats):
    band, brass = mats['band'], mats['brass']
    parts = [
        # flared foot
        lathe('samovar_foot', [(0.0, 0.006), (0.16, 0.006), (0.175, 0.02), (0.165, 0.04), (0.12, 0.07), (0.1, 0.1),
                               (0.1, 0.13)], band, seg=32, v_repeat=0.6),
        lathe('samovar_belly', BELLY, mats['belly'], seg=40),
        # shoulder and lid, then the chimney with its vented crown
        lathe('samovar_lid', [(0.155, 0.575), (0.15, 0.6), (0.165, 0.615), (0.13, 0.65), (0.085, 0.675), (0.07, 0.69),
                              (0.06, 0.7), (0.055, 0.8), (0.072, 0.81), (0.055, 0.82), (0.09, 0.845), (0.095, 0.86),
                              (0.06, 0.875), (0.035, 0.9), (0.02, 0.93), (0.028, 0.945), (0.0, 0.97)], band, seg=32,
              v_repeat=1.5),
        _ring('samovar_ring_foot', 0.1, 0.13, brass),
        _ring('samovar_ring_shoulder', 0.157, 0.578, brass),
        _ring('samovar_ring_chimney', 0.058, 0.7, brass, 0.009),
        lathe('samovar_finial', [(0.0, 0.965), (0.016, 0.975), (0.01, 0.995), (0.0, 1.01)], brass, seg=12),
    ]
    for sx in (-1, 1):  # side handles, each with a hanging ring
        ctrl = [(0.15, 0.6), (0.36, 0.66), (0.33, 0.42), (0.245, 0.44)]  # cubic Bezier: a smooth loop handle
        path = []
        for t in np.linspace(0, 1, 14):
            c = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3]
            path.append((sx * sum(w * q[0] for w, q in zip(c, ctrl)), 0.0, sum(w * q[1] for w, q in zip(c, ctrl))))
        parts.append(sweep(f'samovar_handle{sx}', path, [0.011] * len(path), brass, sides=8))
        parts.append(sweep(f'samovar_handle_ring{sx}', [(sx * 0.31 + 0.026 * math.cos(t), 0.0,
                                                         0.49 + 0.03 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 11)],
                           [0.005] * 11, brass, sides=6))
    # tap: a spout out of the lower belly, a turning key on top and a leaf-shaped backplate
    parts.append(sweep('samovar_tap', [(0, -0.2, 0.2), (0, -0.27, 0.205), (0, -0.315, 0.195), (0, -0.33, 0.165),
                                       (0, -0.332, 0.15)], [0.016, 0.014, 0.012, 0.01, 0.011], brass, sides=10))
    parts.append(sweep('samovar_tap_key', [(-0.035, -0.29, 0.232), (0.035, -0.29, 0.232)], [0.007, 0.007], brass, sides=6))
    parts.append(sweep('samovar_tap_stem', [(0, -0.29, 0.2), (0, -0.29, 0.232)], [0.006, 0.006], brass, sides=6))
    parts.append(lathe('samovar_tap_plate', [(0.0, 0.0), (0.045, 0.0), (0.04, 0.006), (0.0, 0.008)], brass, seg=16))
    plate = parts[-1]
    plate.rotation_euler = (math.pi / 2, 0, 0)
    plate.location = (0, -0.225, 0.2)
    return parts


def build(mats, at, rz=0.0, tray_radius=0.3):
    """Samovar on its drip tray. `at` is the point on the bench under the tray centre. The parts are merged per
    material into a few instanced meshes, built once however many samovars the town uses."""
    import bpy
    from mathutils import Matrix
    from props.common import join
    x, y, z = at
    objs = tray(mats, at, tray_radius)
    merged = {}
    if not _keys:
        parts = _parts(mats)
        bpy.context.view_layer.update()  # join() reads matrix_world (the tap plate is rotated)
        groups = {}
        for p in parts:
            groups.setdefault(p.data.materials[0].name, []).append(p)
        merged = {f'samovar_{n}': join(f'samovar_{n}', g) for n, g in groups.items()}
        for o in merged.values():  # modelled at gathering size; a household samovar is about 0.8 m with its tray
            o.data.transform(Matrix.Scale(SCALE, 4))
        _keys.extend(merged)
    pieces = [shared(k, lambda k=k: merged[k]) for k in _keys]
    return objs + place(pieces, (x, y, z + 0.022), rz)


_keys = []
