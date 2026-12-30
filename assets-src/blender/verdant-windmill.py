"""Staged Verdant mill. Blender -b -P <script> -- tmp/verdant-mill.
Game axes, +z faces the road. Parent the rotor at HUB, spin about local z.
Use --static for V4's stopped mill, one draw per distance.
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import town_kit as kit
from town_kit import Build, bpy, math, mesh_of, tint, weather, sack

HUB = (0, 8.2, 3.55)
TEAL, LINEN, OXIDE, OAK = map(tint, (0x5aada5, 0xffedbf, 0xc95132, 0xb08a67))


def tower(far):
    b = Build(49)
    sides = 12 if far else 24

    def ring(profile, strip, colour=kit.WHITE, caps=False):
        b.turned((0, 0, 0), profile, strip, sides, colour, smooth=False, caps=caps)

    ring([(2.46, -.24), (2.32, 1.4), (2.21, 1.52)], 'stone', caps=True)
    ring([(2.22, 1.50), (1.51, 7.52)], 'plaster', LINEN)
    ring([(1.64, 7.45), (1.64, 8.74)], 'plank', OXIDE)
    ring([(1.99, 8.71), (1.54, 9.47), (.72, 10.26), (0, 10.55)], 'shingle', TEAL, True)
    ring([(2.95, 4.13), (2.95, 4.34)], 'oak2', caps=True)
    b.turned((0, 8.2, 1.38), [(.33, 0), (.28, 2.1)], 'iron', 8,
             turn=(math.pi / 2, 0, 0))
    b.box((0, 1.08, 2.39), (1.37, 2.2, .15), 'plank', TEAL)
    if far:
        return b

    # Shingle lips, a brass cap and two bands tying the wheelhouse together.
    for r, h in [(1.98, 8.71), (1.57, 9.43), (1.17, 9.83), (.79, 10.21)]:
        ring([(r + .06, h), (r, h + .09), (r - .13, h + .16)], 'shingle', TEAL)
    ring([(.18, 10.41), (.18, 10.65), (0, 10.96)], 'brass')
    for h in (7.46, 8.55):
        ring([(1.67, h), (1.67, h + .13)], 'iron')
    for i in range(12):
        with b.frame(turn=(0, i * math.tau / 12, 0)):
            b.beam((0, 3.01, 2), (0, 4.19, 2.86), .16, .16, 'oak2', OAK)
            b.box((0, 4.81, 2.87), (.12, 1.12, .12), 'oak2')
            for h in (4.65, 5.31):
                b.beam((0, h, 2.87), (1.435, h, 2.486), .10, .12, 'oak2', OAK, chamfer=0)
            if i % 3 == 0:
                with b.frame((0, 5.96, 1.75), (-.116, 0, 0)):
                    b.box((0, 0, 0), (.87, 1.34, .16), 'oak2')
                    b.box((0, 0, .09), (.65, 1.11, .05), 'glass')
                    b.box((0, 0, .14), (.065, 1.12, .06), 'oak')
                    b.box((0, .07, .14), (.66, .07, .06), 'oak')
                    for s in (-1, 1):
                        b.box((s * .62, 0, .01), (.34, 1.27, .10), 'plank', TEAL)
    for s in (-1, 1):
        b.box((s * .76, 1.15, 2.38), (.17, 2.34, .26), 'oak2')
        b.beam((s * .61, .23, 2.5), (0, 1.87, 2.5), .105, .08, 'oak', LINEN)
        for y in (.34, 1.89):
            b.box((s * .52, y, 2.55), (.45, .10, .06), 'iron')
    b.box((0, 2.29, 2.35), (1.94, .2, .42), 'oak2')
    for i, (x, z) in enumerate([(1.54, 2.1), (1.92, 1.92), (1.94, 2.37)]):
        sack(b, (x, 0, z), .24, .63 - .08 * i)
    return b


def sails(far):
    b = Build(50)
    b.turned((0, 0, -.16), [(.45, 0), (.45, .35), (.28, .48), (0, .52)],
             'brass', 8, turn=(math.pi / 2, 0, 0))
    for i in range(4):
        with b.frame(turn=(0, 0, .46 + i * math.pi / 2)):
            b.box((0, 2.84, 0), (.17, 5.66, .16), 'oak2')
            # Pitched canvas with a red identification band near the outer hem.
            with b.frame((0, 0, -.09), (.0, .19, 0)):
                for lo, hi, colour in [(1.47, 4.78, LINEN), (4.78, 5.14, OXIDE), (5.14, 5.54, LINEN)]:
                    b.box((.57, (lo + hi) / 2, 0), (1.09, hi - lo, .034), 'cloth', colour)
                if not far:
                    b.box((1.12, 3.49, 0), (.063, 4.21, .066), 'oak')
                    for j in range(10):
                        b.box((.52, 1.45 + j * .455, .058), (1.36, .052, .067), 'oak', OAK)
    return b


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if not kit.WORK:
        raise SystemExit('Supply a staging directory after --')
    # Keep prototype out of public and the offline manifest until route testing.
    sheet = os.path.join(kit.ROOT, 'public/assets/3d/elaris-town/sheet-colour.webp')
    kit.ROOT = kit.WORK
    objects = []
    for far in (False, True):
        if '--static' in sys.argv:
            # Bake both the join and the shading here, never on the game thread.
            body = tower(far)
            for piece in sails(far).pieces:
                for points, uv, colour, smooth in piece.faces:
                    body.pieces[0].faces.append(([p + kit.Vector(HUB) for p in points], uv, colour, smooth))
            objects.append(mesh_of('mill-far' if far else 'mill', body, 24 if far else 48, 1.4, weather))
            continue
        for name, build in [('tower', tower), ('sails', sails)]:
            objects.append(mesh_of(name + ('-far' if far else ''), build(far),
                                   24 if far else 48, 1.4, None if name == 'sails' else weather))
    kit.export('verdant-windmill', objects)
    # Assemble a viewable source file without baking the pivot into the GLB.
    for obj in objects:
        if obj.name.startswith('sails'):
            obj.location = kit.B(HUB)
        if obj.name.endswith('-far'):
            obj.hide_render = obj.hide_viewport = True
    mat = objects[0].data.materials[0]
    tree = mat.node_tree
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(sheet)
    tex.image.pack()
    paint = tree.nodes.new('ShaderNodeVertexColor')
    paint.layer_name = 'shade'
    mix = tree.nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1
    tree.links.new(tex.outputs[0], mix.inputs[1])
    tree.links.new(paint.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], tree.nodes.get('Principled BSDF').inputs['Base Color'])
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new('Sky')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.64, .81, .97, 1)
    bpy.ops.object.light_add(type='SUN', rotation=(.6, -.5, -.3))
    bpy.context.object.data.energy = 2.6
    bpy.ops.object.camera_add(location=(12, -25, 10))
    scene.camera = cam = bpy.context.object
    cam.rotation_euler = (kit.B((0, 6.85, 2)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 16.6
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 5
    scene.render.resolution_x, scene.render.resolution_y = 600, 800
    scene.render.filepath = os.path.join(kit.WORK, 'preview.png')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(kit.WORK, 'assembled.blend'))
    if '--preview' in sys.argv:
        bpy.ops.render.render(write_still=True)
