"""Blender: read every Mixamo FBX in a folder and dump its skeleton motion to JSON (the skin mesh is never read out).
    blender -b --factory-startup -P tools/anim/mixamo_dump.py -- <fbxDir> <outDir>
Frame written: y up, z forward, x the character's left (the library's character frame), metres.
Per bone: rest head position, rest world rotation, and per frame the rotation relative to rest (world space)."""
import bpy, sys, os, json, glob
from mathutils import Matrix

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
C = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))  # Blender z-up/-y forward -> y-up/z forward
CQ = C.to_quaternion()

def q4(q): return [round(q.x, 6), round(q.y, 6), round(q.z, 6), round(q.w, 6)]

for path in sorted(glob.glob(os.path.join(src, '*.fbx'))):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    act = arm.animation_data.action
    f0, f1 = (int(round(v)) for v in act.frame_range)
    fps = bpy.context.scene.render.fps
    names = {b.name: b.name.split(':')[-1] for b in arm.data.bones}
    bones = {}
    mw = arm.matrix_world
    rest = {}
    for b in arm.data.bones:
        m = C @ mw @ b.matrix_local
        rest[b.name] = m.to_quaternion()
        bones[names[b.name]] = {'parent': names.get(b.parent.name) if b.parent else None,
                               'head': [round(v, 5) for v in m.translation], 'rest': q4(rest[b.name]), 'd': []}
    hips = []
    hip_name = next(n for n in names if names[n] == 'Hips')
    for f in range(f0, f1 + 1):
        bpy.context.scene.frame_set(f)
        bpy.context.view_layer.update()
        for pb in arm.pose.bones:
            m = C @ mw @ pb.matrix
            bones[names[pb.name]]['d'].append(q4(m.to_quaternion() @ rest[pb.name].inverted()))
            if pb.name == hip_name: hips.append([round(v, 5) for v in m.translation])
    name = os.path.splitext(os.path.basename(path))[0]
    with open(os.path.join(out, name + '.json'), 'w') as fh:
        json.dump({'name': name, 'fps': fps, 'frames': f1 - f0 + 1, 'bones': bones, 'hips': hips}, fh)
    print('DUMP', name, f1 - f0 + 1, fps, len(bones))
