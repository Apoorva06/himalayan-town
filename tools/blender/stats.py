"""Prints size, triangles, materials, anchors and a geometry hash for GLB files (system Python)."""
import hashlib
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audit'))
import check_assets as audit  # noqa: E402

for path in sys.argv[1:]:
    data = open(path, 'rb').read()
    doc = audit.read_glb_json(data)
    anchors = sorted(n['name'] for n in doc['nodes'] if 'mesh' not in n and n['name'].split('_')[0] in ('DOOR', 'SIGN', 'SEAT', 'SMOKE', 'LANTERN', 'STAIR', 'ANIMALS'))
    print(f'{os.path.basename(path)}: {len(data) // 1024} KB, {audit.count_triangles(doc)} triangles, '
          f'materials {[m["name"] for m in doc["materials"]]}, anchors {anchors}, sha256 {hashlib.sha256(data).hexdigest()[:16]}')
