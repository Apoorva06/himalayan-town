"""Tests for world-scale UVs (VIS-05 support for V03.3). System Python, no Blender:

    python -m unittest discover -s tools/blender -p "test_*.py"
"""
import math
import os
import sys
import unittest

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from kathkuni.house import House  # noqa: E402
from kathkuni.params import from_dict  # noqa: E402
from kathkuni.uv import face_normal, face_uvs, mesh_uvs, stretch  # noqa: E402


def off_plane(points):
    """Largest distance of a corner from the face's plane, in metres."""
    n = face_normal(points)
    d = [sum(p[k] * n[k] for k in range(3)) for p in points]
    return max(d) - min(d)


class FaceUvTest(unittest.TestCase):
    def test_wall_is_metres_with_v_up(self):
        wall = [(0, 0, 0), (3, 0, 0), (3, 0, 2), (0, 0, 2)]  # facing -Y
        uvs = face_uvs(wall)
        self.assertAlmostEqual(abs(uvs[1][0] - uvs[0][0]), 3)
        self.assertAlmostEqual(uvs[2][1] - uvs[1][1], 2)

    def test_sloped_roof_is_not_stretched(self):
        a = math.radians(40)
        roof = [(0, 0, 0), (4, 0, 0), (4, 2 * math.cos(a), 2 * math.sin(a)), (0, 2 * math.cos(a), 2 * math.sin(a))]
        for ratio in stretch(roof, face_uvs(roof)):
            self.assertAlmostEqual(ratio, 1.0, places=4)

    def test_grain_runs_along_a_horizontal_beam(self):
        beam_face = [(0, 0, 0), (5, 0, 0), (5, 0, 0.17), (0, 0, 0.17)]
        uvs = face_uvs(beam_face, 'timber')
        vs = [v for _, v in uvs]
        self.assertAlmostEqual(max(vs) - min(vs), 5)  # v (the grain) spans the 5 m length

    def test_stone_is_not_rotated(self):
        face = [(0, 0, 0), (5, 0, 0), (5, 0, 0.34), (0, 0, 0.34)]
        vs = [v for _, v in face_uvs(face, 'stone')]
        self.assertAlmostEqual(max(vs) - min(vs), 0.34)

    def test_neighbouring_coplanar_faces_line_up(self):
        left = face_uvs([(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)])
        right = face_uvs([(1, 0, 0), (2, 0, 0), (2, 0, 1), (1, 0, 1)])
        self.assertEqual(left[1], right[0])
        self.assertEqual(left[2], right[3])


class HouseUvTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.builder, _ = House(from_dict({'seed': 7}), 0).build()

    def test_every_face_of_the_house_is_unstretched(self):
        flat_worst, bumpy_worst, bumpy = 0.0, 0.0, 0
        for material, (verts, faces) in self.builder.parts.items():
            for face, uvs in zip(faces, mesh_uvs(verts, faces, material)):
                points = [verts[i] for i in face]
                worst = max((abs(r - 1.0) for r in stretch(points, uvs)), default=0.0)
                if off_plane(points) <= 0.002:
                    flat_worst = max(flat_worst, worst)
                else:  # deliberately uneven stones: depth along an edge cannot appear in a flat texture
                    bumpy, bumpy_worst = bumpy + 1, max(bumpy_worst, worst)
        print(f'\nflat faces: worst stretch {flat_worst:.2%}; uneven faces: {bumpy}, worst edge shortening {bumpy_worst:.1%}')
        self.assertLess(flat_worst, 0.01)
        self.assertLess(bumpy_worst, 0.15)

    def test_deterministic(self):
        verts, faces = self.builder.parts['stone']
        self.assertEqual(mesh_uvs(verts, faces, 'stone'), mesh_uvs(verts, faces, 'stone'))


if __name__ == '__main__':
    unittest.main()
