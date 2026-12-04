"""Walking data for the Kashmiri venue, in Blender's ground plane (x right, y from entrance to takht), metres.

Keep this in step with kashmiri_courtyard.py. 'soft' items (floor cushions) do not stop the preview avatar,
but the accessibility check treats them as obstacles, because a wheelchair cannot roll over them.
"""
import math

HALL_Y = 10.3
boxes, circles, soft = [], [], []


camera = []  # blockers for the third-person camera only (the walker never reaches them: lintels, roofs, trunk)

# Every obstacle has a height (z0..z1, metres): the camera may pass over a low table but not through a pillar.


def box(name, x0, x1, y0, y1, z1=3.0, z0=0.0, into=None):
    (boxes if into is None else into).append({'name': name, 'x0': x0, 'x1': x1, 'y0': y0, 'y1': y1,
                                              'z0': z0, 'z1': z1})


def circle(name, x, y, r, z1=3.0, z0=0.0, into=None):
    (circles if into is None else into).append({'name': name, 'x': round(x, 3), 'y': round(y, 3), 'r': r,
                                                'z0': z0, 'z1': z1})


def hall(y):
    return round(y + HALL_Y, 3)


# forecourt boundary
for sx in (-1, 1):
    a, b = sorted((sx * 1.9, sx * 7.2))
    box('front wall', a, b, -5.81, -5.43, 0.85)
    circle('entrance column', sx * 1.78, -5.55, 0.26, 3.4)
    a, b = sorted((sx * 7.0, sx * 7.6))
    box('side wall', a, b, -5.8, 5.6, 2.9)
    # shared wall and doorway
    a, b = sorted((sx * 3.7, sx * 7.4))
    box('shared wall', a, b, 5.33, 5.8, 5.1)
    circle('door column', sx * 3.973, 5.15, 0.19, 3.2)
    x = sx * 4.12 * 12.8 / 14.4
    box('open door leaf', x - 0.05, x + 0.05, 4.21, 5.21, 2.15)
    # back facade plinths and columns
    a, b = sorted((sx * 4.0, sx * 6.4))
    box('plinth', a, b, 5.08, 5.4, 3.5)

circle('chinar seat', -4.95, 2.7, 1.2, 0.4)
for sx in (-1, 1):
    for name, x, y in (('kahwa table', sx * 5.35, 0.22), ('kahwa table', sx * 4.35, -1.08), ('door kahwa table', sx * 2.05, 1.35)):
        circle(name, x, y, 0.52, 0.7)
    circle('lantern', sx * 3.65, 0.7, 0.14, 1.0)
    circle('lantern', sx * 1.25, 3.4, 0.15, 1.05)
box('samovar bench', -5.8, -4.1, -3.6, -2.7, 1.1)
# side arcades: the five columns each side, and the lanterns hanging under the arcade at head height
for sx in (-1, 1):
    for cy in (-5.02, -2.77, -0.52, 1.73, 3.98):
        circle('arcade column', sx * 7.02, cy, 0.16, 2.5)
    for cy in (-2.77, -0.52, 1.73):
        circle('arcade lantern', sx * 6.74, cy, 0.14, 1.6, 1.1)
    a, b = sorted((sx * 6.55, sx * 7.6))
    box('arcade roof', a, b, -5.8, 5.4, 3.0, 2.45, into=camera)
box('door lintel', -3.75, 3.75, 5.33, 5.8, 5.1, 3.04, into=camera)
box('entrance arch top', -2.1, 2.1, -5.8, -5.3, 4.1, 2.95, into=camera)
circle('chinar trunk and limbs', -4.95, 2.7, 0.8, 7.5, into=camera)
circle('lantern', -3.85, -3.3, 0.15, 1.05)
box('sign-up board', 4.2, 5.7, -3.22, -3.08, 1.95)
circle('lantern', 5.9, -3.35, 0.15, 1.05)

# hall
box('hall left wall', -6.6, -6.0, 5.6, 15.2, 4.5)
box('hall right wall', 6.0, 6.6, 5.6, 15.2, 4.5)
box('hall back wall', -6.6, 6.6, hall(4.36), 15.4, 4.5)
for cx, ww in ((-5.05, 1.8), (5.05, 1.8)):
    box('front window sill', cx - ww / 2 - 0.1, cx + ww / 2 + 0.1, 5.7, hall(-4.23), 4.5)
for x in (-3.98, 3.98):
    circle('hall front column', x, hall(-4.34), 0.15, 3.6)
for y in (-4.05, -1.65, 0.75, 3.15):
    for sx in (-1, 1):
        circle('hall side column', sx * 5.84, hall(y), 0.15, 3.6)
for y in (-2.85, -0.45, 1.95):
    box('right window bench', 5.24, 6.0, hall(y - 0.98), hall(y + 0.98), 0.55)
for y in (-2.85, -0.45):
    box('left window bench', -6.0, -5.24, hall(y - 0.98), hall(y + 0.98), 0.55)
box('left short bench', -6.0, -5.24, hall(0.8), hall(1.8), 0.55)
for x in (-3.9, -3.05, 3.05, 3.9):
    box('chair', x - 0.25, x + 0.25, hall(-3.22), hall(-2.71), 1.0)
circle('bukhari stove', -4.9, hall(3.9), 0.32, 3.6)
circle('host lectern', 3.55, hall(2.75), 0.3, 1.2)
circle('lantern', 5.1, hall(2.6), 0.16, 1.1)
for x, y in ((-2.95, -1.9), (2.95, 1.05), (-0.78, 1.38), (2.55, -2.05)):
    circle('floor lantern', x, hall(y), 0.12, 0.6)

# performer's takht: a raised floor with furniture on it
TY, H = 2.95, 0.20
box('takht bolsters', -1.01, 2.1, hall(TY + 0.35), hall(TY + 0.78), 0.75)
# santoor station (audience's left): instrument on its stand turned 10 degrees, mallets at its right, player's cushion
SA_X, SA_Y, SA_RZ = -1.45, TY + 0.24, math.radians(10)
corners = [(-0.30, 0.15), (0.30, 0.15), (0.17, -0.15), (-0.17, -0.15), (0.40, -0.12), (0.40, 0.10)]  # incl. mallets
xs = [SA_X + cx * math.cos(SA_RZ) - cy * math.sin(SA_RZ) for cx, cy in corners]
ys = [SA_Y + cx * math.sin(SA_RZ) + cy * math.cos(SA_RZ) for cx, cy in corners]
box('santoor', min(xs), max(xs), hall(min(ys)), hall(max(ys)), 0.55)
box('santoor player cushion', SA_X - 0.25, SA_X + 0.18, hall(SA_Y + 0.15), hall(TY + 0.78), 0.4)
circle('mic stand', 0.4, hall(TY - 0.45), 0.17, 1.6)
for x, ly in ((-2.22, TY + 0.6), (2.15, TY - 0.55)):
    circle('takht lantern', x, hall(ly), 0.14, 1.2)
surfaces = [
    {'name': 'ramp', 'x0': -4.83, 'x1': -2.41, 'y0': hall(TY - 0.55), 'y1': hall(TY + 0.40), 'z0': 0.0, 'z1': H},
    {'name': 'takht', 'x0': -2.41, 'x1': 2.41, 'y0': hall(TY - 0.78), 'y1': hall(TY + 0.78), 'z0': H, 'z1': H},
]

# floor cushions: soft obstacles
for row, y in enumerate((0.75, -0.25, -1.25)):
    for side in (-1, 1):
        for k in range(3):
            soft.append({'name': 'floor cushion', 'x': side * (0.9 + k * 0.78), 'y': hall(y - 0.07 * k * k), 'r': 0.33})

NAV = {
    'spawn': {'x': 0.0, 'y': -7.2},
    'bounds': {'x0': -7.5, 'x1': 7.5, 'y0': -8.0, 'y1': 15.0},
    'doorY': 5.6,
    'boxes': boxes, 'circles': circles, 'soft': soft, 'surfaces': surfaces, 'camera': camera,
    # spaces that must hold no geometry at all (checked against the real model at export)
    'clear': [
        {'name': 'hall doorway', 'x0': -3.3, 'x1': 3.3, 'y0': 4.3, 'y1': 6.1, 'z0': 0.12, 'z1': 2.1},
        {'name': 'forecourt path', 'x0': -0.8, 'x1': 0.8, 'y0': -6.2, 'y1': 4.3, 'z0': 0.12, 'z1': 1.9},
        {'name': 'hall aisle', 'x0': -0.42, 'x1': 0.42, 'y0': 6.1, 'y1': hall(1.0), 'z0': 0.12, 'z1': 1.9},
        {'name': 'above ramp', 'x0': -4.7, 'x1': -2.5, 'y0': hall(TY - 0.45), 'y1': hall(TY + 0.30), 'z0': 0.26, 'z1': 1.9},
    ],
    # places the existing activities happen; the check proves each can be reached from outside the entrance arch
    'targets': {
        'entrance arch': [0, -5.5], 'samovar': [-4.3, -4.2], 'sign-up board': [4.9, -3.9],
        'kahwa tables (left)': [-3.55, -0.2], 'kahwa tables (right)': [3.55, -0.2], 'chinar seat': [-3.1, 2.7],
        'hall doorway': [0, 5.6], 'cushion aisle': [0, hall(0.0)], 'back chairs': [3.45, hall(-2.2)],
        'window bench': [4.6, hall(-0.45)], 'performer takht (via ramp)': [-0.35, hall(TY - 0.08)],
        'host spot': [3.9, hall(2.05)],
    },
}
