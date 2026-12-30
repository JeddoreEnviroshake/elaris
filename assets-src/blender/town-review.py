"""Pictures of a building's parts under plain daylight, to judge a change before opening the game.

    blender --background --factory-startup --python assets-src/blender/town-review.py -- tmp/market market whole ruin
"""
import bpy, math, os, sys
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]; out, name, parts = os.path.abspath(args[0]), args[1], args[2:]
base = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', '3d', 'elaris-town')
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(base, name + '.glb')); s = bpy.context.scene
m = bpy.data.materials.new('review'); m.use_nodes = True; t = m.node_tree; N, L = t.nodes.new, t.links.new; shade = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); shade.inputs['Roughness'].default_value = .88
def image(file, data): n = N('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(base, file)); n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return n.outputs[0]
paint = N('ShaderNodeVertexColor'); mix = N('ShaderNodeVectorMath'); mix.operation = 'MULTIPLY'; L(image('sheet-colour.webp', False), mix.inputs[0]); L(paint.outputs[0], mix.inputs[1]); L(mix.outputs[0], shade.inputs['Base Color'])
at, row, lit = N('ShaderNodeUVMap'), N('ShaderNodeSeparateXYZ'), N('ShaderNodeMath'); L(at.outputs[0], row.inputs[0]); L(row.outputs[1], lit.inputs[0]); lit.operation = 'COMPARE'; lit.inputs[1].default_value, lit.inputs[2].default_value = 1 - 1057 / 1536, 63 / 1536; L(mix.outputs[0], shade.inputs['Emission Color']); L(lit.outputs[0], shade.inputs['Emission Strength'])
bump = N('ShaderNodeNormalMap'); L(image('sheet-normal.webp', True), bump.inputs['Color']); L(bump.outputs[0], shade.inputs['Normal'])
for o in s.objects:
    if o.type == 'MESH': o.data.materials.clear(); o.data.materials.append(m)
bpy.ops.mesh.primitive_plane_add(size=60); g = bpy.data.materials.new('g'); g.use_nodes = True; next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.12, .16, .06, 1); ground = bpy.context.object; ground.data.materials.append(g)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.4; sun.data.angle = .02; sun.rotation_euler = (math.radians(48), 0, math.radians(38)); s.collection.objects.link(sun)
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.50, .60, .74, 1); next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = .75
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.lens_unit = 'FOV'; cam.data.angle = math.radians(66)
s.render.engine = 'CYCLES'; s.cycles.samples = 20; s.cycles.use_denoising = True; s.cycles.max_bounces = 3; s.render.resolution_x, s.render.resolution_y = 960, 600; s.view_settings.view_transform = 'AgX'
views = {'front': ((.6, 1.7, 8.6), (.2, 2.3, 0)), 'corner': ((-7.2, 1.7, 6.4), (0, 2.1, 0)), 'close': ((-1.0, 1.6, 4.7), (-3.0, 1.4, 2.4)), 'back': ((6.8, 3.4, -6.2), (0, 1.9, 0)), 'inside': ((2.6, 1.6, -1.7), (-1.2, 1.5, 2.0)), 'above': ((-5.5, 8.5, 7.5), (0, 1.2, 0)), 'square': ((-7.6, 1.7, 9.6), (0, 3.1, 0)), 'west': ((8.2, 1.7, 5.4), (0, 3.2, 0)),
         'tall': ((-5.5, 1.7, 12.5), (.3, 4.6, 0)), 'tallback': ((9.5, 2.5, -10), (0, 4.4, 0)), 'wide': ((3.4, 1.8, 11.4), (0, 1.9, 0)), 'wideback': ((-8.5, 3.6, -9.0), (0, 1.4, 0)), 'over': ((-8, 9, 10), (0, .6, 0)), 'sand': ((.5, 1.7, 3.2), (-.6, 1.5, -3)), 'sandgate': ((-1.0, 1.7, -3.0), (.6, 2.2, 4)), 'lot': ((-2.6, 1.7, 5.6), (0, 1.7, 0)), 'lotside': ((4.6, 1.9, 3.6), (0, 1.7, 0)), 'lotback': ((-4.4, 2.6, -4.6), (0, 1.5, 0)), 'stall': ((-1.7, 1.7, 3.6), (0, 1.3, 0)), 'stallside': ((3.0, 1.8, 2.8), (0, 1.3, 0)), 'stallback': ((-2.4, 2.0, -3.4), (0, 1.2, 0)), 'gate': ((1.6, 1.7, 7.6), (.4, 2.4, 3.8)), 'up': ((1.2, 1.6, 1.4), (.1, 4.6, -.4)), 'tower': ((5.2, 6.2, 8.2), (1.8, 6.2, 0))}
views.update(bench=((.55, .84, 1.68), (0, .52, 0)), tools=((-1, 1.74, .83), (-.04, .73, 0)),
             horn=((1.38, 1.21, -.68), (0, .53, 0)))
spot = [float(v) for v in os.environ['SPOT'].split(',')] if 'SPOT' in os.environ else None  # one lot of a shared model, x and z from its middle, facing north
for part in parts:
    for o in s.objects:
        if o.type == 'MESH' and o is not ground: o.hide_render = not (o.name == part or (part == 'mended' and o.name == 'whole'))
    for key in os.environ.get('VIEWS', 'front,corner,close,back,inside,above').split(','):
        at, to = (Vector((p[0], -p[2], p[1])) if not spot else Vector((spot[0] - p[0], p[2] - spot[1], p[1])) for p in views[key]); cam.location = at; cam.rotation_euler = (to - at).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = os.path.join(out, f"{part}-{os.environ.get('TAG', '')}{key}.png"); bpy.ops.render.render(write_still=True)
