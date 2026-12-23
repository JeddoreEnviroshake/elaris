"""The collapse itself, run by town_kit.settle() in a separate Blender: reads the
pieces, lets them fall, writes where each one came to rest."""
import bpy, json, os, sys
from mathutils import Vector, Matrix
job, done = sys.argv[sys.argv.index('--') + 1:]
with open(job) as f: work = json.load(f)
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; scene.frame_start, scene.frame_end = 1, work['frames']
bpy.ops.rigidbody.world_add(); world = scene.rigidbody_world; world.point_cache.frame_end = work['frames']; world.substeps_per_frame = 12

def body(faces, kind, shape, name):
    pts = [Vector(p) for f in faces for p in f]; mid = sum(pts, Vector()) / len(pts); polys, n = [], 0
    for f in faces: polys.append(list(range(n, n + len(f)))); n += len(f)
    data = bpy.data.meshes.new(name); data.from_pydata([p - mid for p in pts], [], polys); o = bpy.data.objects.new(name, data); scene.collection.objects.link(o); o.location = mid
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.rigidbody.object_add(type=kind)
    b = o.rigid_body; b.collision_shape = shape; b.friction = .9; b.restitution = .02; b.use_margin = True; b.collision_margin = .004
    if kind == 'ACTIVE':
        size = [max(p[i] for p in pts) - min(p[i] for p in pts) + .05 for i in range(3)]; b.mass = max(.4, size[0] * size[1] * size[2] * 40); b.angular_damping = .55; b.linear_damping = .2
    return o, mid

def cube(at, size): x, y, z = (v / 2 for v in size); c = [Vector(at) + Vector((i * x, j * y, k * z)) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]; return [[c[i] for i in f] for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]
body(cube((0, 0, work['soil'] - .5), (40, 40, 1)), 'PASSIVE', 'BOX', 'ground')
for i, faces in enumerate(work['solid']): body(faces, 'PASSIVE', 'MESH', f'solid{i}')
for i, (at, size) in enumerate(work['keep']): body(cube(at, size), 'PASSIVE', 'BOX', f'keep{i}')
loose = [body(faces, 'ACTIVE', 'CONVEX_HULL', f'loose{i}') for i, faces in enumerate(work['loose'])]
for f in range(1, work['frames'] + 1): scene.frame_set(f)
graph = bpy.context.evaluated_depsgraph_get()
landed = [[list(row) for row in o.evaluated_get(graph).matrix_world @ Matrix.Translation(-mid)] for o, mid in loose]
with open(done, 'w') as f: json.dump(landed, f)
os._exit(0)  # skip the tidy-up that crashes
