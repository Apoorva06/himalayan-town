"""Kashmiri santoor: trapezoid walnut box zither, 25 courses of 4 steel strings (100 strings), struck with two
light walnut mallets (mezrab). Built light for the browser: fine detail lives in two textures.

References: docs/visual-references/shared-assets #1-#4 (player seated on the floor, walnut body and bridges,
mallets, top-view layout). Approximate real size: 0.60 m long side (nearest the player, bass strings),
0.34 m short side, 0.30 m deep, 7.5 cm tall; usually on a low stand or the lap.

Local frame: +Y towards the player, Z up, origin on the floor under the middle of the instrument.
About 1,000 triangles with the stand and mallets.
"""
import math

import numpy as np

from props.common import block, image_mat, mesh, place, prism, rgb, sweep

FRONT_HW, BACK_HW, DEPTH = 0.17, 0.30, 0.30  # half-widths at the audience side (-Y) and player side (+Y)
BODY = 0.075
STAND = 0.09
COURSES = 25
BRIDGE = 0.011  # bridge height: the strings float this far above the soundboard


def half_width(y):
    return FRONT_HW + (y + DEPTH / 2) / DEPTH * (BACK_HW - FRONT_HW)


def course_y(i):
    return -0.125 + i * 0.25 / (COURSES - 1)


def bridge_x(i):
    return (-0.38 if i % 2 else 0.38) * half_width(course_y(i))


def _grid(w, h):
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    x = (xx + 0.5) / w * 2 * BACK_HW - BACK_HW  # metres, rows bottom-up as Blender images expect
    y = (yy + 0.5) / h * DEPTH - DEPTH / 2
    return x, y


def top_image(w=1024, h=512):
    """Soundboard: oiled walnut grain, inlaid border, two carved rosettes, hitch pins (left) and tuning pins (right)."""
    x, y = _grid(w, h)
    rng = np.random.default_rng(11)
    grain = 0.86 + 0.08 * np.sin(y * 420 + 3 * np.sin(x * 9)) + 0.06 * np.sin(y * 1300 + x * 5)
    img = rgb('8a5a33')[None, None, :] * grain[..., None] * (0.94 + 0.06 * rng.random((h, w)))[..., None]
    hw = half_width(y)
    inside = hw - np.abs(x)  # distance to the slanted sides (approximately)
    edge = np.minimum(inside, np.minimum(y + DEPTH / 2, DEPTH / 2 - y))
    img[edge < 0.006] = rgb('33190d')
    img[(edge > 0.009) & (edge < 0.012)] = rgb('b08a3e')  # gold inlay line
    img[(edge > 0.012) & (edge < 0.014)] = rgb('33190d')
    for cx in (-0.115, 0.115):  # carved rosettes between the bridge rows
        r = np.hypot(x - cx, y)
        th = np.arctan2(y, x - cx)
        petal = r < 0.02 * (0.75 + 0.25 * np.cos(8 * th))
        img[petal] = rgb('5a3620')
        img[np.abs(r - 0.024) < 0.0012] = rgb('b08a3e')
        img[r < 0.007] = rgb('1a0d06')
    for i in range(COURSES):  # pins: 4 per course, hitch pins left, tuning pins right
        cy = course_y(i)
        for k in range(4):
            py = cy + (k - 1.5) * 0.0022
            for px, size, col in ((-half_width(py) + 0.012, 0.0011, 'b9b4aa'), (half_width(py) - 0.018 - 0.004 * (k % 2), 0.0016, 'd8d2c4')):
                d = np.hypot(x - px, y - py)
                img[d < size + 0.0006] = rgb('1a0d06')
                img[d < size] = rgb(col)
    return np.dstack([img, np.ones((h, w))])


def strings_image(w=2048, h=1024):
    """Cut-out plane of 100 steel strings between the hitch and tuning pins (alpha = string)."""
    x, y = _grid(w, h)
    a = np.zeros((h, w))
    for i in range(COURSES):
        for k in range(4):
            py = course_y(i) + (k - 1.5) * 0.0022
            hw = half_width(py)
            a[(np.abs(y - py) < 0.0006) & (x > -hw + 0.012) & (x < hw - 0.018)] = 1  # 1.2 mm: readable at a few metres
    shade = 0.85 + 0.15 * np.sin(x * 60)
    col = rgb('ece6d8')[None, None, :] * shade[..., None]
    return np.dstack([col, a])


def mallet(name, m):
    """Mezrab: a thin walnut stick, 21 cm, its striking end curving gently up."""
    xs = [0.0, 0.05, 0.1, 0.15, 0.185, 0.2, 0.208]
    zs = [0.0, 0.0, 0.0, 0.0, 0.002, 0.008, 0.016]
    radii = [0.0045, 0.004, 0.0035, 0.003, 0.0028, 0.003, 0.0035]
    return sweep(name, [(px, 0, pz) for px, pz in zip(xs, zs)], radii, m, sides=6)


def build(mats, at, rz=0.0, mallets=True):
    """mats: {'body': dark walnut, 'stand': walnut, 'inlay': gold, 'bone': ivory, 'mallet': light walnut}.
    Returns the new objects, placed at `at` (floor point under the instrument) and turned by rz."""
    top_m = image_mat('santoor_top', top_image(), rough=0.45)
    string_m = image_mat('santoor_strings', strings_image(), rough=0.3, alpha=True, metal=1.0)
    objs = []
    # low stand: two trestles
    for sx in (-1, 1):
        objs.append(block('santoor_stand', sx * 0.17, 0, STAND - 0.0125, 0.045, 0.34, 0.025, mats['stand']))
        for sy in (-1, 1):
            objs.append(block('santoor_stand', sx * 0.17, sy * 0.13, (STAND - 0.025) / 2, 0.05, 0.06, STAND - 0.025, mats['stand']))
    outline = [(-FRONT_HW, -DEPTH / 2), (FRONT_HW, -DEPTH / 2), (BACK_HW, DEPTH / 2), (-BACK_HW, DEPTH / 2)]
    uv = lambda px, py: ((px + BACK_HW) / (2 * BACK_HW), (py + DEPTH / 2) / DEPTH)
    objs += prism('santoor_body', outline, STAND, STAND + BODY, mats['body'], bottom=True, top_m=top_m, top_uv=uv)
    # inlaid gold band around the sides
    grow = [(px * 1.012, py * 1.02) for px, py in outline]
    objs += prism('santoor_inlay', grow, STAND + 0.034, STAND + 0.041, mats['inlay'], top=False)
    # bridges (bone) and the floating string plane above them
    zt = STAND + BODY
    for i in range(COURSES):
        bridge = block('santoor_bridge', bridge_x(i), course_y(i), zt + BRIDGE / 2, 0.007, 0.009, BRIDGE, mats['bone'])
        bridge['live'] = True  # far smaller than a lightmap pixel: lit live in the browser, not baked
        objs.append(bridge)
    rect = [(-BACK_HW, -DEPTH / 2), (BACK_HW, -DEPTH / 2), (BACK_HW, DEPTH / 2), (-BACK_HW, DEPTH / 2)]
    objs.append(mesh('santoor_strings', [(px, py, zt + BRIDGE + 0.0004) for px, py in rect], [(0, 1, 2, 3)], string_m,
                     [uv(px, py) for px, py in rect]))
    if mallets:  # resting on the floor at the player's right hand, side by side
        for k, (mx, my, turn) in enumerate(((BACK_HW + 0.05, -0.03, 1.38), (BACK_HW + 0.11, 0.0, 1.74))):
            mm = mallet('santoor_mallet', mats['mallet'])
            mm['live'] = True
            place([mm], (mx, my - 0.1, 0.0045), turn)
            objs.append(mm)
    return place(objs, at, rz)
