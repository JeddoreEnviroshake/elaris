"""Still props on top of raider_kit: each 'bone' is a part the game can show or
hide, exported as its own plain mesh. All parts share one material and map set.
Do not name a part with a trailing R: raider_kit would mirror it.
"""
import raider_kit as kit
from raider_kit import *
import bpy, bmesh

def tilted(base, turn):
    """A place in a leaning frame: returns at(x, y, z) and the turn to give block()."""
    m = Euler(turn).to_matrix(); base = Vector(base)
    return (lambda x, y, z: tuple(base + m @ Vector((x, y, z)))), turn

def wheel(part, wood, iron, base, turn, radius=.34, spokes=8, broken=()):
    """A cart wheel facing its own z axis."""
    at, _ = tilted(base, turn); n = 12; ring = [math.tau * i / n for i in range(n + 1)]
    tube(part, wood, [at(math.cos(a) * (radius - .035), math.sin(a) * (radius - .035), 0) for a in ring], [.036] * (n + 1), 4, smooth=False)
    tube(part, iron, [at(math.cos(a) * radius, math.sin(a) * radius, 0) for a in ring], [.013] * (n + 1), 4, smooth=False)
    tube(part, wood, [at(0, 0, -.065), at(0, 0, .065)], [.062, .062], 8, smooth=False); tube(part, iron, [at(0, 0, -.080), at(0, 0, .080)], [.030, .030], 6, smooth=False)
    for i in range(spokes):
        a = math.tau * i / spokes; end = radius * (.52 if i in broken else .92); tube(part, wood, [at(math.cos(a) * .05, math.sin(a) * .05, 0), at(math.cos(a) * end, math.sin(a) * end, 0)], [.021, .016], 4, smooth=False)

def export_parts(folder='elaris-props'):
    out = os.path.join(kit.ROOT, 'public', 'assets', '3d', folder, kit.NAME + '.glb'); os.makedirs(os.path.dirname(out), exist_ok=True)
    source, made = kit.low, []
    for i, name in enumerate(kit.names):
        data = source.data.copy(); keep = {v.index for v in source.data.vertices if any(g.group == i for g in v.groups)}
        part = bmesh.new(); part.from_mesh(data); part.verts.ensure_lookup_table()
        bmesh.ops.delete(part, geom=[v for v in part.verts if v.index not in keep], context='VERTS'); part.to_mesh(data); part.free()
        o = bpy.data.objects.new(name, data); data.name = name; kit.scene.collection.objects.link(o); made.append(o); print('PART', name, len(data.polygons))
    if kit.WORK: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(kit.WORK, kit.NAME + '.blend'))
    bpy.ops.object.select_all(action='DESELECT')
    for o in made: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_image_format='WEBP', export_image_quality=88, export_animations=False, export_skins=False, export_tangents=False, export_cameras=False, export_lights=False)
    print('WROTE', out, os.path.getsize(out), 'bytes')
