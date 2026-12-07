"""Carved Kashmiri walnut table: octagonal top with a scalloped edge and a carved chinar-leaf medallion, on two
crossed fretwork (jaali) panels, as in the c. 1903 'Specimens of Kashmir Carving' photo (shared-assets #11) and the
chinar medallion panel (#12). Carving is drawn into textures (deep grooves darker, raised parts lighter); the
fretwork is a cut-out texture on two crossed panels, so the whole table is about 400 triangles.

Local frame: Z up, origin on the floor under the centre. Default top height 0.36 m (a low floor-seating table).
"""
import math

import numpy as np

from props.common import image_mat, mesh, noise2, place, prism, rgb

WOOD, DEEP, RAISED = rgb('5a3620'), rgb('2a150a'), rgb('7d5030')


def _wood(h, w, seed, stretch=1.0):
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    grain = 0.9 + 0.07 * np.sin(yy / h * 140 * stretch + 4 * noise2((h, w), 3, seed) * 6)
    return WOOD[None, None, :] * (grain * (0.92 + 0.12 * noise2((h, w), 14, seed + 1)))[..., None]


def top_image(px=1024):
    """Octagonal top seen from above, mapped over [-1, 1]: scalloped carved border, vine ring, chinar medallion."""
    img = _wood(px, px, 21)
    yy, xx = np.mgrid[0:px, 0:px].astype(float)
    x, y = (xx + 0.5) / px * 2 - 1, (yy + 0.5) / px * 2 - 1
    r, th = np.hypot(x, y), np.arctan2(y, x)
    # carved border band: deep ground with raised lobes
    band = (r > 0.78) & (r < 0.95)
    lobe = np.abs(((th / (2 * math.pi) * 32) % 1) - 0.5) * 2  # 0 at lobe centre
    raised = band & (np.hypot(lobe * 0.17, r - 0.865) < 0.07)
    img[band] = DEEP
    img[raised] = RAISED
    for ring in (0.76, 0.78, 0.95):
        img[np.abs(r - ring) < 0.005] = DEEP
    # vine ring
    vine = 0.66 + 0.035 * np.sin(th * 12)
    img[(np.abs(r - vine) < 0.008)] = DEEP
    for k in range(24):
        a = k * math.pi / 12 + (math.pi / 24 if k % 2 else 0)
        rr = 0.66 + (0.06 if k % 2 else -0.06)
        d = np.hypot(x - rr * math.cos(a), y - rr * math.sin(a))
        img[np.abs(d - 0.026) < 0.006] = DEEP
    # central chinar medallion: four leaves around a rosette, carved in relief (dark ground, light leaves)
    medallion = r < 0.5
    img[medallion] = img[medallion] * 0.55
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        lx = -(x - 0.22 * math.cos(a)) * math.sin(a) + (y - 0.22 * math.sin(a)) * math.cos(a)
        ly = (x - 0.22 * math.cos(a)) * math.cos(a) + (y - 0.22 * math.sin(a)) * math.sin(a)
        rho, phi = np.hypot(lx, ly) / 0.2, np.arctan2(lx, ly)
        leaf = rho < 0.62 + 0.38 * np.abs(np.cos(2.5 * phi)) ** 0.7
        img[leaf] = RAISED * (0.95 + 0.1 * noise2((px, px), 20, k))[leaf][:, None]
        img[leaf & (np.abs(lx) < 0.006)] = WOOD * 0.8
    img[r < 0.09] = RAISED
    img[np.abs(r - 0.09) < 0.008] = DEEP
    img[np.abs(r - 0.5) < 0.008] = DEEP
    return np.dstack([img, np.ones((px, px))])


def fret_image(w=512, h=512):
    """One base panel (u across, v up) with a cut-out jaali: arch outline, floral roundel, scalloped foot."""
    img = _wood(h, w, 31, 0.6)
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    u, v = (xx + 0.5) / w * 2 - 1, (yy + 0.5) / h  # u -1..1 across, v 0..1 up
    solid = np.ones((h, w), bool)
    # arched opening at the foot between two legs
    solid &= ~((np.abs(u) < 0.55) & (v < 0.18 + 0.12 * np.sqrt(np.clip(1 - (u / 0.55) ** 2, 0, 1))))
    # roundel of eight petals in the middle, cut through
    cx, cy = 0.0, 0.58
    r, th = np.hypot(u - cx, (v - cy) * 2), np.arctan2((v - cy) * 2, u - cx)
    solid &= ~((r < 0.32 * (0.55 + 0.45 * np.abs(np.cos(4 * th)))) & (r > 0.07))
    # leaf cut-outs either side
    for sx in (-1, 1):
        lx, ly = (u - sx * 0.7) / 0.14, (v - 0.55) / 0.2
        solid &= ~((lx ** 2 + ly ** 2 < 1) & (np.abs(lx) > 0.18))
    edge = (~solid)
    border = np.zeros_like(solid)  # darken the cut edges a little (carved depth)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (2, 0), (0, 2)):
        border |= np.roll(edge, (dy, dx), (0, 1))
    img[border & solid] = img[border & solid] * 0.6
    return np.dstack([img, solid.astype(float)])


def materials():
    return {
        'top': image_mat('walnut_carved_top', top_image(), rough=0.5),
        'fret': image_mat('walnut_fretwork', fret_image(), rough=0.55, alpha=True),
    }


def build(mats, at, rz=0.0, radius=0.5, height=0.36, top_t=0.035):
    """mats: {'top', 'fret'} from materials() plus 'edge' (dark walnut for the sides of the top)."""
    objs = []
    # scalloped octagon: 8 sides, each bowed out a little in the middle
    outline = []
    for k in range(8):
        a0, a1 = k * math.pi / 4 + math.pi / 8, (k + 1) * math.pi / 4 + math.pi / 8
        for t in (0.0, 0.25, 0.5, 0.75):
            a = a0 + (a1 - a0) * t
            bulge = 1 + 0.035 * math.sin(math.pi * t)
            rr = radius * math.cos(math.pi / 8) / math.cos(a - (a0 + a1) / 2) * bulge
            outline.append((rr * math.cos(a), rr * math.sin(a)))
    top_uv = lambda px, py: (0.5 + px / radius / 2, 0.5 + py / radius / 2)
    objs += prism('table_top', outline, height - top_t, height, mats['edge'], bottom=True, top_m=mats['top'], top_uv=top_uv)
    # two crossed fretwork panels under the top
    pw, ph = radius * 1.4, height - top_t
    for k in range(2):
        a = k * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        verts = [(-pw / 2 * c, -pw / 2 * s, 0), (pw / 2 * c, pw / 2 * s, 0), (pw / 2 * c, pw / 2 * s, ph), (-pw / 2 * c, -pw / 2 * s, ph)]
        objs.append(mesh('table_panel', verts, [(0, 1, 2, 3)], mats['fret'], [(0, 0), (1, 0), (1, 1), (0, 1)]))
    return place(objs, at, rz)
