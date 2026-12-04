"""Chinar (oriental plane, Platanus orientalis) in winter: mostly bare, a few red leaves still hanging.

References: docs/visual-references/shared-assets #23-#28 (bare winter form, massive trunk and spread, peeling bark,
leaf colour and silhouette). Built for the browser:
- trunk and limbs are swept tubes with a drawn bark texture (own work: mottled plane bark with pale patches);
- fine twigs are cut-out cards at the branch ends (a few triangles each instead of thousands of thin tubes);
- leaves are cut-out cards with five-lobed chinar leaves (2 triangles each).
Twig and leaf cards are tagged 'live' (lit in the browser, never baked: far thinner than a lightmap pixel).

Local frame: Z up, origin on the ground at the foot of the trunk.
"""
import math
import random

import numpy as np
from mathutils import Vector

from props.common import image_mat, mesh, noise2, rgb


# ---------------------------------------------------------------- textures (own work)
def value_noise(shape, cells, seed, octaves=4, tile=False):
    """Organic noise 0..1: random values on a coarse grid, smoothly upsampled, several octaves. tile=True wraps the
    grid, so the image repeats without a seam."""
    h, w = shape
    rng = np.random.default_rng(seed)
    out = np.zeros(shape)
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    for o in range(octaves):
        ch, cw = int(cells[0] * 2 ** o), int(cells[1] * 2 ** o)
        g = rng.random((ch + 2, cw + 2))
        if tile:
            g[ch:, :] = g[:2, :]
            g[:, cw:] = g[:, :2]
        fy, fx = yy / h * ch, xx / w * cw
        y0, x0 = fy.astype(int), fx.astype(int)
        ty, tx = fy - y0, fx - x0
        ty, tx = ty * ty * (3 - 2 * ty), tx * tx * (3 - 2 * tx)  # smoothstep
        top = g[y0, x0] * (1 - tx) + g[y0, x0 + 1] * tx
        bot = g[y0 + 1, x0] * (1 - tx) + g[y0 + 1, x0 + 1] * tx
        out += (top * (1 - ty) + bot * ty) / 2 ** o
    out -= out.min()
    return out / (out.max() or 1)


def _smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


BARK_TILE = 2.0  # metres covered by one (seamless) bark image, around and along


def bark_image(px=1024, seed=4):
    """Plane-tree bark, one seamless 2 m tile: grey-brown old bark with irregular plates flaked off to olive and soft
    cream beneath. Colours blend with soft edges (hard thresholds read as camouflage) and the contrast is kept low."""
    plates = value_noise((px, px), (10, 10), seed, tile=True)          # plates of about 20 cm
    detail = value_noise((px, px), (28, 28), seed + 2, octaves=3, tile=True)
    fine = value_noise((px, px), (96, 96), seed + 1, octaves=2, tile=True)
    old, olive, pale = rgb('6e665b'), rgb('878162'), rgb('a9a28a')
    f = 0.75 * plates + 0.25 * detail
    to_olive = _smooth(0.58, 0.64, f)[..., None]
    to_pale = _smooth(0.7, 0.78, f)[..., None]
    img = old * (1 - to_olive) + olive * to_olive
    img = img * (1 - to_pale) + pale * to_pale
    rim = np.exp(-((f - 0.585) / 0.012) ** 2)  # thin, soft darker lip where old bark has lifted
    img *= (1 - 0.14 * rim)[..., None]
    img *= (0.88 + 0.2 * fine)[..., None]
    xx = np.mgrid[0:px, 0:px][1] / px
    fissure = np.exp(-(np.sin(xx * 2 * math.pi * 14 + plates * 8) / 0.08) ** 2) * (1 - to_olive[..., 0])
    img *= (1 - 0.25 * fissure)[..., None]
    return np.dstack([np.clip(img, 0, 1), np.ones((px, px))])


def twig_image(w=256, h=512, seed=6):
    """Cut-out card of fine winter twigs, branching from the bottom centre (alpha = twig)."""
    rng = random.Random(seed)
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    a = np.zeros((h, w))

    def stroke(x0, y0, x1, y1, width):
        dx, dy = x1 - x0, y1 - y0
        L2 = dx * dx + dy * dy or 1
        t = np.clip(((xx - x0) * dx + (yy - y0) * dy) / L2, 0, 1)
        d = np.hypot(xx - (x0 + t * dx), yy - (y0 + t * dy))
        a[d < width] = 1

    def grow(x, y, ang, length, width, depth):
        x1, y1 = x + math.sin(ang) * length, y + math.cos(ang) * length
        stroke(x, y, x1, y1, width)
        if depth == 0:
            return
        for k in range(rng.choice((2, 2, 3))):
            grow(x1 - math.sin(ang) * length * rng.uniform(0, 0.5), y1 - math.cos(ang) * length * rng.uniform(0, 0.5),
                 ang + rng.uniform(-0.75, 0.75), length * rng.uniform(0.6, 0.78), max(1.0, width * 0.68), depth - 1)

    grow(w / 2, 0, 0, h * 0.32, 4.5, 5)
    col = rgb('4a4238')[None, None, :] * np.ones((h, w, 1))
    return np.dstack([col, a])


def leaf_atlas(px=512, seed=8):
    """2 x 2 atlas of chinar leaves (crimson, scarlet, orange, ochre): five pointed lobes, deep sinuses, veins."""
    colours = [('8a1420', 'c0392b'), ('b02a1c', 'e0602a'), ('c8561c', 'e89a3a'), ('a8741e', 'd8b048')]
    img = np.zeros((px, px, 3))
    alpha = np.zeros((px, px))
    q = px // 2
    yy, xx = np.mgrid[0:q, 0:q].astype(float)
    x, y = (xx + 0.5) / q * 2 - 1, (yy + 0.5) / q * 2 - 1  # leaf centre in the middle of the cell, stem below
    rho, phi = np.hypot(x, y), np.arctan2(x, y)  # phi = 0 straight up
    # five pointed lobes (every 72 degrees from straight up) with deep sinuses: a triangle wave, not a cosine
    lobe = 1 - 2 * np.abs(((phi * 5 / (2 * math.pi) + 0.5) % 1) - 0.5)
    edge = (0.34 + 0.6 * lobe ** 1.25) * np.where(np.abs(phi) > 2.2, 0.72, 1.0)
    edge = edge * (1 + 0.035 * np.sin(phi * 60))  # small teeth along the margin
    inside = rho < edge * 0.98
    veins = np.zeros_like(inside)
    for ang in (0, 1.26, -1.26, 2.2, -2.2):  # main veins from the stem
        t = (x * math.sin(ang) + y * math.cos(ang))
        n = np.abs(-x * math.cos(ang) + y * math.sin(ang))
        veins |= (t > 0) & (n < 0.012 + 0.01 * (1 - t))
    stem = (np.abs(x) < 0.018) & (y < 0.0) & (y > -0.98)
    for k, (dark, light) in enumerate(colours):
        oy, ox = (k // 2) * q, (k % 2) * q
        grad = np.clip(rho / 0.9, 0, 1)[..., None]
        c = rgb(light)[None, None, :] * (1 - grad) + rgb(dark)[None, None, :] * grad
        c = c * (0.85 + 0.3 * noise2((q, q), 12, seed + k))[..., None]
        c[veins & inside] = c[veins & inside] * 0.7 + rgb('e8b070') * 0.3
        c[stem] = rgb('6a4a2a')
        img[oy:oy + q, ox:ox + q] = c
        alpha[oy:oy + q, ox:ox + q] = (inside | stem).astype(float)
    return np.dstack([img, alpha])


def materials():
    return {
        'bark': image_mat('chinar_bark_tex', bark_image(), rough=0.95),
        'twig': image_mat('chinar_twigs', twig_image(), rough=0.95, alpha=True),
        'leaf': image_mat('leaf_chinar', leaf_atlas(), rough=0.7, alpha=True),  # 'leaf' prefix: never baked
    }


# ---------------------------------------------------------------- geometry
_tubes = 0


def _tube(name, pts, radii, m, sides):
    """Swept tube with UVs: u around (whole repeats of the 2 m bark tile), v along the length in metres / 2 m.
    Each tube starts at its own random offset, so limbs never show the same patch."""
    verts, uvs, faces = [], [], []
    global _tubes
    _tubes += 1
    phase = (_tubes * 0.618034) % 1.0  # golden-ratio steps: well spread, and the same on every build
    cols = sides + 1
    run = 0.0
    for i, p in enumerate(pts):
        if i:
            run += (pts[i] - pts[i - 1]).length
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = t.cross(Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))).normalized()
        b = t.cross(a)
        for k in range(cols):
            ang = 2 * math.pi * k / sides
            verts.append(tuple(p + radii[i] * (math.cos(ang) * a + math.sin(ang) * b)))
            uvs.append((k / sides * max(1, round(radii[0] * 2 * math.pi / BARK_TILE)) + phase, run / BARK_TILE + phase))
    for i in range(len(pts) - 1):
        for k in range(sides):
            faces.append((i * cols + k, i * cols + k + 1, (i + 1) * cols + k + 1, (i + 1) * cols + k))
    return mesh(name, verts, faces, m, uvs, smooth=True)


def _card(name, origin, direction, width, length, m, uv_rect=(0, 0, 1, 1), twist=0.0):
    """Upright cut-out card from `origin` along `direction`, `width` across (two crossed for twigs)."""
    d = direction.normalized()
    side = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.95 else Vector((1, 0, 0))).normalized()
    side = side * math.cos(twist) + d.cross(side) * math.sin(twist)
    u0, v0, u1, v1 = uv_rect
    p0, p1 = origin - side * width / 2, origin + side * width / 2
    verts = [p0, p1, p1 + d * length, p0 + d * length]
    return mesh(name, [tuple(v) for v in verts], [(0, 1, 2, 3)], m, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def build(mats, at, seed=3, keep=lambda p: True, leaf_clusters=55, fallen=70, ground_seat=0.0):
    """Returns (objects, tips) - tips are twig-end points (for hanging lanterns). keep(p) filters hanging leaves."""
    rng = random.Random(seed)
    ox, oy, oz = at
    O = Vector((ox, oy, oz))
    objs, tips = [], []
    up = Vector((0, 0, 1))

    # trunk: short and massive, flared at the foot, a slight lean and twist
    trunk_pts = [O + Vector((0.06 * math.sin(i * 1.3), 0.05 * math.cos(i * 1.1), h)) for i, h in enumerate((0.0, 0.35, 0.8, 1.4, 1.95, 2.35))]
    trunk_r = [0.66, 0.5, 0.43, 0.4, 0.38, 0.36]
    objs.append(_tube('chinar_trunk', trunk_pts, trunk_r, mats['bark'], 14))
    for k in range(6):  # buttress roots
        a = k * math.pi / 3 + rng.uniform(-0.2, 0.2)
        d = Vector((math.cos(a), math.sin(a), 0))
        objs.append(_tube('chinar_root', [O + up * 0.75 + d * 0.15, O + up * 0.25 + d * 0.5, O + up * 0.02 + d * 0.85],
                          [0.2, 0.13, 0.05], mats['bark'], 7))

    def branch(start, direction, length, radius, depth):
        pts, radii = [start], [radius]
        d = direction.normalized()
        segs = 5 if depth >= 2 else 3
        for i in range(1, segs + 1):
            wander = Vector((rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(-0.12, 0.2)))
            d = (d + wander + up * (0.1 if depth > 1 else -0.03)).normalized()  # limbs rise, fine branches droop
            pts.append(pts[-1] + d * (length / segs))
            radii.append(radius * (1 - 0.55 * i / segs))
        sides = 10 if radius > 0.16 else 7 if radius > 0.06 else 5
        o = _tube('chinar_branch', pts, radii, mats['bark'], sides)
        objs.append(o)
        if depth == 0:
            for k in range(2):  # crossed twig cards at the end
                c = _card('chinar_twig', pts[-2], d + up * 0.2, 0.55, 0.75, mats['twig'], twist=k * math.pi / 2 + rng.uniform(0, 1))
                c['live'] = True
                objs.append(c)
            tips.extend([pts[-1], pts[-2]])
            return
        children = 3 if depth > 1 else 2
        for k in range(children):
            at_i = segs if k == 0 else rng.randint(segs // 2, segs - 1)
            nd = d + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.1, 0.7)))
            branch(pts[at_i], nd, length * rng.uniform(0.62, 0.74), radii[at_i] * 0.62, depth - 1)

    top = trunk_pts[-1]
    for k in range(5):  # five heavy limbs spreading wide
        a = k * 2 * math.pi / 5 + rng.uniform(-0.3, 0.3)
        lean = rng.uniform(0.55, 0.95)
        d = Vector((math.cos(a) * lean, math.sin(a) * lean, 1.0))
        branch(top - up * rng.uniform(0.0, 0.35), d, rng.uniform(2.0, 2.6), 0.26, 3)

    # a few clusters of red leaves still hanging, and fallen leaves on the ground
    def leaf(p, size, flat):
        cell = rng.randrange(4)
        rect = ((cell % 2) * 0.5, (cell // 2) * 0.5, (cell % 2) * 0.5 + 0.5, (cell // 2) * 0.5 + 0.5)
        if flat:
            a = rng.uniform(0, 2 * math.pi)
            d = Vector((math.cos(a), math.sin(a), 0.0))
            side = Vector((-d.y, d.x, 0))
            verts = [p - side * size / 2, p + side * size / 2, p + side * size / 2 + d * size, p - side * size / 2 + d * size]
            o = mesh('leaf_fallen', [tuple(v) for v in verts], [(0, 1, 2, 3)], mats['leaf'],
                     [(rect[0], rect[1]), (rect[2], rect[1]), (rect[2], rect[3]), (rect[0], rect[3])])
        else:  # hanging tip-down from the twig, turned at random
            d = Vector((rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), -1.0))
            o = _card('leaf_hanging', p, d, size, size, mats['leaf'], rect, twist=rng.uniform(0, 3.1))
        o['live'] = True
        objs.append(o)

    hanging = [t for t in tips if keep(t)]
    for p in rng.sample(hanging, min(leaf_clusters, len(hanging))):
        for _ in range(rng.choice((2, 3, 3, 4))):
            leaf(p + Vector((rng.gauss(0, 0.06), rng.gauss(0, 0.06), -0.02)), rng.uniform(0.13, 0.18), False)
    for _ in range(fallen):
        r = abs(rng.gauss(0, 1.1)) + 0.25
        a = rng.uniform(0, 2 * math.pi)
        p = O + Vector((r * math.cos(a), r * math.sin(a), 0))
        if keep(p):
            p.z = oz + (ground_seat if r < 0.95 else 0.05)
            leaf(p, rng.uniform(0.11, 0.16), True)
    return objs, tips
