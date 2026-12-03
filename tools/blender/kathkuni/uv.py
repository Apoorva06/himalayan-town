"""World-scale texture coordinates (V03.3). Pure Python, no bpy, so it can be unit-tested with the system Python.

Every face is projected onto its own plane in world metres, so one texture unit is one metre everywhere:
- walls: u runs along the wall, v straight up;
- floors and roofs: u along the horizontal edge of the slope, v up the slope (no stretching on a 40 degree roof,
  which a plain three-axis box projection would stretch by about 30%);
- timber (grain materials): u and v are swapped where needed so the grain (v) runs along the longer side of the face,
  i.e. along the beam.
The material decides how many metres one texture tile covers (1K over 2 m = 512 px per metre).
"""
import math

GRAIN = frozenset({'timber', 'carved'})
# lumpy organic shapes (V03b hay): one world box projection, so the texture runs on across neighbouring faces instead
# of turning with every small triangle; the straw's fibres hide the slight stretch on slanted faces
BOX = frozenset({'hay'})


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _unit(a):
    n = math.sqrt(_dot(a, a))
    return (a[0] / n, a[1] / n, a[2] / n) if n > 1e-12 else (0.0, 0.0, 0.0)


def face_normal(points):
    """Newell's method: robust for any planar polygon, including slightly uneven ones."""
    n = [0.0, 0.0, 0.0]
    for i, p in enumerate(points):
        q = points[(i + 1) % len(points)]
        n[0] += (p[1] - q[1]) * (p[2] + q[2])
        n[1] += (p[2] - q[2]) * (p[0] + q[0])
        n[2] += (p[0] - q[0]) * (p[1] + q[1])
    return _unit(n)


def face_axes(normal):
    """(u axis, v axis) in the face plane: u horizontal, v pointing up the face (or +Y on flat faces)."""
    if abs(normal[2]) > 0.999:  # flat: floors, tops of beams
        return (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)
    u = _unit(_cross((0.0, 0.0, 1.0), normal))
    v = _cross(normal, u)
    return u, v


def face_uvs(points, material=''):
    """UV for each corner of one face, in metres."""
    normal = face_normal(points)
    if material in BOX:
        axis = max(range(3), key=lambda i: abs(normal[i]))
        if axis == 2:
            return [(round(p[0], 5), round(p[1], 5)) for p in points]
        return [(round(p[1 - axis], 5), round(p[2], 5)) for p in points]  # x or y along, z up: fibres run vertically
    u_axis, v_axis = face_axes(normal)
    uvs = [(round(_dot(p, u_axis), 5), round(_dot(p, v_axis), 5)) for p in points]
    if material in GRAIN:
        us, vs = [uv[0] for uv in uvs], [uv[1] for uv in uvs]
        if max(us) - min(us) > (max(vs) - min(vs)) * 1.0001:  # longer across than up: turn the grain
            uvs = [(v, u) for u, v in uvs]
    return uvs


def mesh_uvs(verts, faces, material=''):
    return [face_uvs([verts[i] for i in face], material) for face in faces]


def stretch(points, uvs):
    """Ratio of UV edge length to world edge length for each edge; 1.0 everywhere means no stretching."""
    out = []
    for i in range(len(points)):
        j = (i + 1) % len(points)
        world = math.sqrt(_dot(_sub(points[j], points[i]), _sub(points[j], points[i])))
        if world > 1e-9:
            out.append(math.hypot(uvs[j][0] - uvs[i][0], uvs[j][1] - uvs[i][1]) / world)
    return out
