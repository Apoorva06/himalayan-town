"""Minimal glTF 2.0 binary (GLB) writer and PNG writer: numpy + standard library, no Blender needed.

A GLB here holds named nodes, each with one mesh whose primitives share materials by name. Materials are plain
(base colour only, optional alpha mask, double-sided); the app attaches the shared textures by material name, the same
convention as the house kit. Vertex data per primitive: POSITION, NORMAL, TEXCOORD_0 and _VEG, a custom attribute
(unsigned bytes, normalised vec4): r = wind weight, g = snow catch, b = ambient occlusion, a = kind (0 wood, 1 foliage).
"""
import json
import struct
import zlib

import numpy as np

FLOAT, UBYTE, USHORT, UINT = 5126, 5121, 5123, 5125
ARRAY, ELEMENTS = 34962, 34963


class Builder:
    def __init__(self):
        self.bin = bytearray()
        self.gltf = {'asset': {'version': '2.0', 'generator': 'himalayan-town tools/vegetation'}, 'scene': 0, 'scenes': [{'nodes': []}],
                     'nodes': [], 'meshes': [], 'materials': [], 'accessors': [], 'bufferViews': [], 'buffers': []}
        self.material_index = {}

    def _view(self, data, target):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.gltf['bufferViews'].append({'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data), 'target': target})
        self.bin += data
        return len(self.gltf['bufferViews']) - 1

    def _accessor(self, array, kind, component, normalized=False, target=ARRAY, bounds=False):
        view = self._view(array.tobytes(), target)
        acc = {'bufferView': view, 'componentType': component, 'count': int(array.shape[0]), 'type': kind}
        if normalized:
            acc['normalized'] = True
        if bounds:
            acc['min'] = [float(v) for v in array.min(axis=0)]
            acc['max'] = [float(v) for v in array.max(axis=0)]
        self.gltf['accessors'].append(acc)
        return len(self.gltf['accessors']) - 1

    def material(self, name, color=(1, 1, 1, 1), mask=False):
        if name not in self.material_index:
            m = {'name': name, 'pbrMetallicRoughness': {'baseColorFactor': list(color), 'metallicFactor': 0.0, 'roughnessFactor': 0.9},
                 'doubleSided': mask}
            if mask:
                m['alphaMode'] = 'MASK'
                m['alphaCutoff'] = 0.5
            self.gltf['materials'].append(m)
            self.material_index[name] = len(self.gltf['materials']) - 1
        return self.material_index[name]

    def add_node(self, name, primitives, extras=None):
        """primitives: list of (material name, Mesh, mask flag). Empty meshes are skipped."""
        prims = []
        for mat, mesh, mask in primitives:
            if mesh.empty():
                continue
            p, n, uv, veg, idx = mesh.arrays()
            attrs = {'POSITION': self._accessor(p, 'VEC3', FLOAT, bounds=True), 'NORMAL': self._accessor(n, 'VEC3', FLOAT),
                     'TEXCOORD_0': self._accessor(uv, 'VEC2', FLOAT), '_VEG': self._accessor(veg, 'VEC4', UBYTE, normalized=True)}
            comp = USHORT if idx.dtype == np.uint16 else UINT
            prims.append({'attributes': attrs, 'indices': self._accessor(idx, 'SCALAR', comp, target=ELEMENTS), 'material': self.material(mat, mask=mask)})
        if not prims:
            return
        self.gltf['meshes'].append({'name': name, 'primitives': prims})
        node = {'name': name, 'mesh': len(self.gltf['meshes']) - 1}
        if extras:
            node['extras'] = extras
        self.gltf['nodes'].append(node)
        self.gltf['scenes'][0]['nodes'].append(len(self.gltf['nodes']) - 1)

    def write(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.gltf['buffers'] = [{'byteLength': len(self.bin)}]
        js = json.dumps(self.gltf, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.bin))
        out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(out)
        return len(out)


def read_glb_json(path):
    data = path.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + length])


def write_png(path, rgba):
    """rgba: uint8 array (height, width, 4), row 0 at the top."""
    h, w, _ = rgba.shape
    raw = b''.join(b'\x00' + rgba[y].tobytes() for y in range(h))
    chunk = lambda tag, data: struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)  # noqa: E731
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)
    return len(png)
