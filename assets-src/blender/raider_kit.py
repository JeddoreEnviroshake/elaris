"""Shared by every raider built in Blender. See README.md beside this file.

Order of use: begin(), shapes, bake_model(), clip() per motion, export().

Everything is in game axes: x right, y up, +z the way it faces, one unit per
tile. `B()` turns that into Blender's z-up space.
"""
import bpy, bmesh, math, os, sys
from pathlib import Path
from actor_packing import pack_actor
from mathutils import Vector, Quaternion, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
WORK = os.path.abspath(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else None
REUSE = WORK is not None and '--reuse-maps' in sys.argv
BAKE, FPS = 1024, 30

def B(x, y, z): return Vector((x, -z, y))

def begin(name, bones):
    """`bones` is {name: (parent, pivot)}, root first. Names ending in R are the
    right side: build only that side, and bake_model() mirrors it onto L."""
    global NAME, BONES, names, scene, bm, bone_layer
    NAME, BONES, names = name, bones, list(bones)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene; scene.render.fps = FPS
    bm = bmesh.new(); bone_layer = bm.verts.layers.int.new('bone')
    bm.verts.layers.int.new('flesh'); SKIN.clear(); CLOTH.clear(); SPLAY.clear(); SWELLS.clear()

SPLAY = {}  # bone -> (pivot, turn): built away from the body, posed as if it were not

def splay(bones, pivot, turn):
    """Build these right-side bones turned outward about `pivot`, so a soft limb does
    not melt into the body. Write shapes and clips as if the limb hung straight;
    returns the same turn for the points given to flesh()."""
    m = Euler(turn).to_matrix(); pivot = Vector(pivot); q = m.to_quaternion()
    move = lambda p: tuple(m @ (Vector(p) - pivot) + pivot)
    for bone in bones:
        left = bone[:-1] + 'L'; at = move(BONES[bone][1])
        BONES[bone] = (BONES[bone][0], at); BONES[left] = (BONES[left][0], (-at[0], at[1], at[2]))
        SPLAY[bone] = (move, q); SPLAY[left] = (None, Quaternion((q.w, q.x, -q.y, -q.z)))
    return move

SKIN = {}  # bone -> (from, to, radius): what soft flesh follows
CLOTH = {}  # the same for supple() sheets

# --- Shapes: each belongs to one bone and one surface (an index) ------------
def commit(part, bone, material, smooth=False, recalc=True):
    """Move a finished part (built in game axes) into the shared mesh."""
    if recalc: bmesh.ops.recalc_face_normals(part, faces=part.faces)
    made = {}
    if bone in SPLAY:
        for v in part.verts: v.co = SPLAY[bone][0](v.co)
    for v in part.verts:
        n = bm.verts.new(B(*v.co)); n[bone_layer] = names.index(bone); made[v] = n
    for f in part.faces:
        n = bm.faces.new([made[v] for v in f.verts]); n.material_index = material; n.smooth = smooth
    part.free()

def block(bone, material, at, size, top=(1, 1), bevel=.04, edges='all', turn=(0, 0, 0), shift=(0, 0)):
    """A cut stone: `top` tapers the upper face, `shift` slides it (x, z)."""
    part = bmesh.new()
    w, h, d = (v / 2 for v in size)
    v = []
    for y, tx, tz, sx, sz in ((-h, 1, 1, 0, 0), (h, top[0], top[1], *shift)):
        v += [part.verts.new((x * w * tx + sx, y, z * d * tz + sz)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for f in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)): part.faces.new([v[i] for i in f])
    if bevel:
        part.edges.ensure_lookup_table()
        pick = [e for e in part.edges if edges == 'all'
            or (edges == 'upright' and (e.verts[0].co.y < 0) != (e.verts[1].co.y < 0))
            or (edges == 'top' and all(p.co.y > 0 for p in e.verts))]
        bmesh.ops.bevel(part, geom=pick, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
    m = Euler(turn).to_matrix()
    for p in part.verts: p.co = m @ p.co + Vector(at)
    commit(part, bone, material)

def drum(bone, material, at, radius, length, sides, axis='x', radius2=None):
    part = bmesh.new()
    rings = []
    for end, r in ((-length / 2, radius), (length / 2, radius if radius2 is None else radius2)):
        ring = []
        for i in range(sides):
            a = (i + .5) / sides * math.tau; u, w = math.cos(a) * r, math.sin(a) * r
            ring.append(part.verts.new(Vector({'x': (end, u, w), 'y': (u, end, w), 'z': (u, w, end)}[axis]) + Vector(at)))
        rings.append(ring)
    for i in range(sides):
        j = (i + 1) % sides
        part.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))
    part.faces.new(rings[0]); part.faces.new(rings[1])
    commit(part, bone, material)

def cog(bone, at, inner, outer, teeth, depth, material, back=False, turn=(0, 0, 0)):
    """A toothed ring facing +z. Leave `back` off when it is buried in the body."""
    part = bmesh.new(); n = teeth * 2; rows = []
    for i in range(n):
        a = (i + .5) / n * math.tau; r = outer if i % 2 else outer * .84
        c, s = math.cos(a), math.sin(a)
        rows.append([part.verts.new(Vector(at) + Vector(p)) for p in
            ((c * r, s * r, 0), (c * r, s * r, depth), (c * inner, s * inner, depth), (c * inner * .92, s * inner * .92, 0))])
    for i in range(n):
        p, q = rows[i], rows[(i + 1) % n]
        for k in range(4 if back else 3): part.faces.new((p[k], q[k], q[(k + 1) % 4], p[(k + 1) % 4]))
    m = Euler(turn).to_matrix()
    for v in part.verts: v.co = m @ (v.co - Vector(at)) + Vector(at)
    commit(part, bone, material)

def dome(bone, material, at, radius, sides, bulge):
    part = bmesh.new()
    rims = []
    for r, z in ((radius, 0), (radius * .68, bulge * .72)):
        rims.append([part.verts.new(Vector(at) + Vector((math.cos(i / sides * math.tau) * r, math.sin(i / sides * math.tau) * r, z))) for i in range(sides)])
    tip = part.verts.new(Vector(at) + Vector((0, 0, bulge)))
    for i in range(sides):
        j = (i + 1) % sides
        part.faces.new((rims[0][i], rims[0][j], rims[1][j], rims[1][i])); part.faces.new((rims[1][i], rims[1][j], tip))
    commit(part, bone, material, True)

def tube(bone, material, points, radii, sides=6, smooth=True, steps=1):
    """A round limb, claw or horn through `points`; a zero end radius makes a tip."""
    part = bmesh.new(); commit_ = lambda: commit(part, bone, material, smooth)
    _tube(part, points, radii, sides, steps); commit_()

def _tube(part, points, radii, sides, steps=1):
    pts = [Vector(p) for p in points]; path = []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(steps):
            t = k / steps
            path.append((.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3), radii[i] + (radii[i + 1] - radii[i]) * t))
    path.append((pts[-1], radii[-1]))
    up, rows = Vector((0, 0, 1)), []
    for i, (p, r) in enumerate(path):
        along = (path[min(i + 1, len(path) - 1)][0] - path[max(i - 1, 0)][0]).normalized()
        u = along.cross(up)
        if u.length < .2: u = along.cross(Vector((1, 0, 0)))
        u.normalize(); up = u.cross(along).normalized()
        rows.append([part.verts.new(p)] if r <= 1e-5 else [part.verts.new(p + r * (math.cos(k / sides * math.tau) * u + math.sin(k / sides * math.tau) * up)) for k in range(sides)])
    for a, b in zip(rows, rows[1:]):
        for k in range(sides):
            j = (k + 1) % sides
            if len(a) == 1: part.faces.new((a[0], b[k], b[j]))
            elif len(b) == 1: part.faces.new((a[k], a[j], b[0]))
            else: part.faces.new((a[k], a[j], b[j], b[k]))
    for row in (rows[0], rows[-1]):
        if len(row) > 1: part.faces.new(row)

def blade(bone, material, sections):
    """A pointed blade: (centre, across, width, thickness) per section, then a tip."""
    part = bmesh.new(); rows = []
    for at, across, w, t in sections[:-1]:
        at, across = Vector(at), Vector(across).normalized()
        rows.append([part.verts.new(at + o) for o in (across * w, Vector((t, 0, 0)), -across * w * .55, Vector((-t, 0, 0)))])
    tip = part.verts.new(Vector(sections[-1]))
    for u, v in zip(rows, rows[1:]):
        for i in range(4): part.faces.new((u[i], u[(i + 1) % 4], v[(i + 1) % 4], v[i]))
    for i in range(4): part.faces.new((rows[-1][i], rows[-1][(i + 1) % 4], tip))
    part.faces.new(rows[0])
    commit(part, bone, material)

def sheet(bone, material, rows, thick=.008):
    """Cloth through `rows` of points, given a thin second side so it shows from both."""
    part = bmesh.new(); n = len(rows[0]); grid = [[Vector(p) for p in row] for row in rows]
    def normal(r, c):
        u = grid[r][min(c + 1, n - 1)] - grid[r][max(c - 1, 0)]; v = grid[min(r + 1, len(grid) - 1)][c] - grid[max(r - 1, 0)][c]
        return u.cross(v).normalized() * thick
    front = [[part.verts.new(p) for p in row] for row in grid]
    back = [[part.verts.new(p + normal(r, c)) for c, p in enumerate(row)] for r, row in enumerate(grid)]
    for r in range(len(grid) - 1):
        for c in range(n - 1):
            part.faces.new((front[r][c], front[r][c + 1], front[r + 1][c + 1], front[r + 1][c])); part.faces.new((back[r][c], back[r + 1][c], back[r + 1][c + 1], back[r][c + 1]))
    rim = [(0, c) for c in range(n)] + [(r, n - 1) for r in range(1, len(grid))] + [(len(grid) - 1, c) for c in range(n - 2, -1, -1)] + [(r, 0) for r in range(len(grid) - 2, 0, -1)]
    for (r, c), (p, q) in zip(rim, rim[1:] + rim[:1]): part.faces.new((front[r][c], back[r][c], back[p][q], front[p][q]))
    commit(part, bone, material, True)

def ball(bone, material, at, radii, turn=(0, 0, 0), sides=8, rows=5, cap=1.):
    """An ellipsoid; `cap` below 1 keeps only that share from the top, as a domed plate."""
    part = bmesh.new(); m = Euler(turn).to_matrix(); at = Vector(at)
    def p(a, h): return part.verts.new(at + m @ Vector((radii[0] * math.sin(h) * math.cos(a), radii[1] * math.cos(h), radii[2] * math.sin(h) * math.sin(a))))
    tip = p(0, 0); last = rows if cap < 1 else rows - 1
    rings = [[p(i / sides * math.tau, math.pi * cap * k / rows) for i in range(sides)] for k in range(1, last + 1)]
    for i in range(sides): part.faces.new((tip, rings[0][i], rings[0][(i + 1) % sides]))
    for a, b in zip(rings, rings[1:]):
        for i in range(sides): part.faces.new((a[i], b[i], b[(i + 1) % sides], a[(i + 1) % sides]))
    if cap < 1: part.faces.new(rings[-1])
    else:
        end = p(0, math.pi)
        for i in range(sides): part.faces.new((end, rings[-1][(i + 1) % sides], rings[-1][i]))
    commit(part, bone, material, True)

def flesh(material, balls, tubes, skin, triangles, voxel=.013, soften=5):
    """One continuous skin melted together from overlapping balls (at, radii) and
    tubes (points, radii). Give the middle and the right side; it is symmetric.
    `skin` maps bones to (from, to, radius) capsules, and each point follows the
    nearest ones, so joints bend smoothly."""
    for bone, capsule in skin.items():
        SKIN[bone] = tuple(Vector(p) for p in capsule[:2]) + (capsule[2],)
        if bone.endswith('R'): SKIN[bone[:-1] + 'L'] = tuple(Vector((-p[0], p[1], p[2])) for p in capsule[:2]) + (capsule[2],)
    part = bmesh.new()
    for at, radii in balls:
        for s in ((1, -1) if at[0] else (1,)):
            for v in bmesh.ops.create_icosphere(part, subdivisions=3, radius=1)['verts']:
                v.co = Vector((v.co.x * radii[0] + at[0] * s, v.co.y * radii[1] + at[1], v.co.z * radii[2] + at[2]))
    for points, radii in tubes:
        for s in (1, -1): _tube(part, [(p[0] * s, p[1], p[2]) for p in points], radii, 14, 5)
    for v in part.verts: v.co = B(*v.co)
    bmesh.ops.recalc_face_normals(part, faces=part.faces)
    data = bpy.data.meshes.new('flesh'); part.to_mesh(data); part.free()
    body = bpy.data.objects.new('flesh', data); scene.collection.objects.link(body)
    melt = body.modifiers.new('melt', 'REMESH'); melt.mode = 'VOXEL'; melt.voxel_size = voxel
    smooth = body.modifiers.new('smooth', 'SMOOTH'); smooth.factor = .5; smooth.iterations = soften
    half = body.modifiers.new('half', 'MIRROR'); half.use_bisect_axis[0] = True; half.use_mirror_merge = True
    half.use_axis[0] = True
    graph = bpy.context.evaluated_depsgraph_get(); solid = bmesh.new(); solid.from_object(body, graph)
    bmesh.ops.bisect_plane(solid, geom=solid.verts[:] + solid.edges[:] + solid.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True, dist=1e-5)
    data2 = bpy.data.meshes.new('half'); solid.to_mesh(data2); solid.free(); bpy.data.objects.remove(body)
    side = bpy.data.objects.new('half', data2); scene.collection.objects.link(side)
    cut = side.modifiers.new('cut', 'DECIMATE'); cut.ratio = min(1, triangles / 2 / sum(len(f.vertices) - 2 for f in data2.polygons))
    done = bmesh.new(); done.from_object(side, bpy.context.evaluated_depsgraph_get()); bpy.data.objects.remove(side)
    soft = bm.verts.layers.int['flesh']; made = {}
    for v in done.verts:
        n = bm.verts.new((0 if v.is_boundary else max(v.co.x, 1e-3), v.co.y, v.co.z)); n[soft] = 1; made[v] = n
    for f in done.faces:
        n = bm.faces.new([made[v] for v in f.verts]); n.material_index = material; n.smooth = True
    done.free()

def supple(make, **capsules):
    """What `make()` adds bends between these capsules alone, so a wing flexes as one sheet."""
    before = set(bm.verts); make(); soft = bm.verts.layers.int['flesh']
    for v in set(bm.verts) - before: v[soft] = 2
    for bone, (a, b, r) in capsules.items():
        CLOTH[bone] = (Vector(a), Vector(b), r); CLOTH[bone[:-1] + 'L'] = (Vector((-a[0], *a[1:])), Vector((-b[0], *b[1:])), r)

def follow(co, keep=3, capsules=None):
    """Bone weights for a skin point, in Blender space."""
    p = Vector((co.x, co.z, -co.y)); near = []
    for bone, (a, b, r) in (SKIN if capsules is None else capsules).items():
        d = b - a; t = max(0, min(1, (p - a).dot(d) / max(d.length_squared, 1e-9)))
        near.append(((p - a - d * t).length / r + .02, bone))
    near = [(1 / d ** 5, bone) for d, bone in sorted(near)[:keep]]; total = sum(w for w, _ in near)
    near = [(w / total, bone) for w, bone in near if w / total > .04]; total = sum(w for w, _ in near)
    return [(bone, w / total) for w, bone in near]

# --- Surfaces ---------------------------------------------------------------
def rgb(hex_): return tuple(((hex_ >> s & 255) / 255) ** 2.2 for s in (16, 8, 0)) + (1,)

def surface(name, base, light, dirt, wear, bump, masonry=0., glow=False, scale=1., under=None, scales=0., fur=0., legs=0., marks=()):
    """`scale` shrinks the grain for small bodies, `under` lightens what faces down,
    and `scales` cracks the skin into plates. `glow` True is a flat light; a share
    such as .3 is lit skin that keeps its markings. `fur` combs the coat from nose
    to tail, and downward below the height `legs`. `marks` are coat patches:
    (colour, centre, radii, softness), each a blob with a ragged furry edge."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    def math_(op, a, b=0., clamp=False):
        n = N('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L(v, n.inputs[i])
        return n.outputs[0]
    def ramp(v, lo, hi):
        n = N('ShaderNodeMapRange'); n.inputs[1].default_value = lo; n.inputs[2].default_value = hi; L(v, n.inputs[0]); return n.outputs[0]
    def mix(f, a, b):
        n = N('ShaderNodeMix'); n.data_type = 'RGBA'
        for key, v in (('Factor_Float', f), ('A_Color', a), ('B_Color', b)):
            sock = next(s for s in n.inputs if s.identifier == key)
            if isinstance(v, (int, float, tuple)): sock.default_value = v
            else: L(v, sock)
        return next(s for s in n.outputs if s.identifier == 'Result_Color')
    def noise(size, detail):
        n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = size * scale; n.inputs['Detail'].default_value = detail
        L(co, n.inputs['Vector']); return next(o for o in n.outputs if o.name in ('Fac', 'Factor'))
    co = N('ShaderNodeTexCoord').outputs['Object']
    out = N('ShaderNodeOutputMaterial'); out.name = 'out'
    emit = N('ShaderNodeEmission'); emit.name = 'colour'
    lit = N('ShaderNodeBsdfPrincipled'); lit.name = 'lit'
    mask = N('ShaderNodeEmission'); mask.name = 'glow'; mask.inputs[0].default_value = (float(glow),) * 3 + (1,)
    bevel = N('ShaderNodeBevel'); bevel.samples = 12; bevel.inputs['Radius'].default_value = .028 / scale
    geo = N('ShaderNodeNewGeometry')
    dot = N('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
    L(bevel.outputs[0], dot.inputs[0]); L(geo.outputs['Normal'], dot.inputs[1])
    big, mid, fine = noise(3.1, 3), noise(11, 4), noise(46, 3)
    height = math_('ADD', math_('MULTIPLY', mid, .6), math_('MULTIPLY', fine, .22))
    # Pits only bite where the broad noise is low, so faces are not evenly speckled.
    pits = ramp(math_('ADD', fine, math_('MULTIPLY', big, .5)), .70, .58)
    height = math_('SUBTRACT', height, math_('MULTIPLY', pits, .5))
    tone = math_('ADD', math_('MULTIPLY', big, .7), math_('MULTIPLY', mid, .45))
    colour = mix(ramp(tone, .38, .8), rgb(base), rgb(light))
    if under is not None:
        facing = N('ShaderNodeSeparateXYZ'); L(geo.outputs['Normal'], facing.inputs[0])
        colour = mix(ramp(math_('ADD', facing.outputs[2], math_('MULTIPLY', big, .5)), .35, -.55), colour, rgb(under))
    if scales:
        cells = N('ShaderNodeTexVoronoi'); cells.feature = 'DISTANCE_TO_EDGE'; cells.inputs['Scale'].default_value = 13 * scale
        L(co, cells.inputs['Vector']); crack = ramp(cells.outputs['Distance'], .10, .0)
        height = math_('SUBTRACT', height, math_('MULTIPLY', crack, scales)); colour = mix(math_('MULTIPLY', crack, .5), colour, rgb(dirt))
    for shade_, at, radii, soft in marks:
        ragged = N('ShaderNodeVectorMath'); ragged.operation = 'MULTIPLY_ADD'
        wild = N('ShaderNodeTexNoise'); wild.inputs['Scale'].default_value = 17 * scale; L(co, wild.inputs['Vector'])
        L(next(o for o in wild.outputs if o.name == 'Color'), ragged.inputs[0]); ragged.inputs[1].default_value = (.07 / scale,) * 3; L(co, ragged.inputs[2])
        place = N('ShaderNodeVectorMath'); place.operation = 'SUBTRACT'; L(ragged.outputs[0], place.inputs[0]); place.inputs[1].default_value = B(*at) + Vector((.035 / scale,) * 3)
        fit = N('ShaderNodeVectorMath'); fit.operation = 'DIVIDE'; L(place.outputs[0], fit.inputs[0]); fit.inputs[1].default_value = (radii[0], radii[2], radii[1])
        far_ = N('ShaderNodeVectorMath'); far_.operation = 'LENGTH'; L(fit.outputs[0], far_.inputs[0])
        colour = mix(ramp(next(o for o in far_.outputs if o.name == 'Value'), 1 + soft, 1 - soft), colour, rgb(shade_))
    if fur:
        def combed(stretch):
            m_ = N('ShaderNodeVectorMath'); m_.operation = 'MULTIPLY'; L(co, m_.inputs[0]); m_.inputs[1].default_value = stretch
            n_ = N('ShaderNodeTexNoise'); n_.inputs['Scale'].default_value = 9 * scale; n_.inputs['Detail'].default_value = 3; L(m_.outputs[0], n_.inputs['Vector'])
            return next(o for o in n_.outputs if o.name in ('Fac', 'Factor'))
        hair = combed((7, 1.3, 7))
        if legs:
            tall = N('ShaderNodeSeparateXYZ'); L(co, tall.inputs[0]); low_ = ramp(tall.outputs[2], legs * 1.1, legs * .8)
            hair = math_('ADD', math_('MULTIPLY', combed((7, 7, 1.3)), low_), math_('MULTIPLY', hair, math_('SUBTRACT', 1., low_)))
        colour = mix(math_('MULTIPLY', ramp(hair, .52, .34), fur), colour, mix(.62, colour, rgb(dirt)))
        colour = mix(math_('MULTIPLY', ramp(hair, .52, .70), fur * .8), colour, mix(.5, colour, rgb(wear)))
        height = math_('ADD', math_('MULTIPLY', height, .3), math_('MULTIPLY', hair, 1.1))
    if masonry:
        split = N('ShaderNodeSeparateXYZ'); L(co, split.inputs[0])
        flat = N('ShaderNodeCombineXYZ'); L(math_('ADD', split.outputs[0], split.outputs[1]), flat.inputs[0]); L(split.outputs[2], flat.inputs[1])
        brick = N('ShaderNodeTexBrick'); L(flat.outputs[0], brick.inputs['Vector'])
        for key, v in (('Scale', 1.), ('Mortar Size', .011), ('Mortar Smooth', .35), ('Brick Width', .37), ('Row Height', .205)): brick.inputs[key].default_value = v
        brick.inputs['Color1'].default_value = (.36, .36, .36, 1); brick.inputs['Color2'].default_value = (.64, .64, .64, 1)
        seam = next(o for o in brick.outputs if o.name in ('Fac', 'Factor'))
        height = math_('SUBTRACT', height, math_('MULTIPLY', seam, masonry))
        colour = mix(.35, colour, mix(brick.outputs['Color'], rgb(base), rgb(light)))
        colour = mix(math_('MULTIPLY', seam, .85), colour, rgb(dirt))
    colour = mix(math_('MULTIPLY', pits, .4), colour, rgb(dirt))
    edge = math_('MULTIPLY', ramp(dot.outputs['Value'], .995, .90), ramp(mid, .36, .56), True)
    colour = mix(math_('MULTIPLY', edge, .85), colour, rgb(wear))
    ao = N('ShaderNodeAmbientOcclusion'); ao.samples = 24; ao.inputs['Distance'].default_value = .42 / scale
    shade = ramp(ao.outputs['AO'], .15, .92)
    colour = mix(shade, mix(.72, colour, rgb(0x17151a)), colour)
    if glow is True: colour = rgb(base)
    if isinstance(colour, tuple): emit.inputs[0].default_value = colour
    else: L(colour, emit.inputs[0])
    b = N('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .02 / scale
    L(height, b.inputs['Height']); L(bevel.outputs[0], b.inputs['Normal']); L(b.outputs[0], lit.inputs['Normal'])
    return m

def bake(label, node, kind, size, colour):
    if REUSE:
        image = bpy.data.images.load(os.path.join(WORK, label + '.png')); image.name = NAME + '-' + label
        image.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; image.pack()
        return image
    image = bpy.data.images.new(NAME + '-' + label, BAKE, BAKE, alpha=False)
    image.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    for m in mesh.materials[:]:
        t = m.node_tree
        t.links.new(t.nodes[node].outputs[0], t.nodes['out'].inputs['Surface'])
        target = t.nodes.new('ShaderNodeTexImage'); target.image = image; t.nodes.active = target
    bpy.ops.object.bake(type=kind)
    image.scale(size, size)
    if WORK: image.filepath_raw = os.path.join(WORK, label + '.png'); image.file_format = 'PNG'; image.save()
    image.pack()
    return image

def image_node(t, image): n = t.nodes.new('ShaderNodeTexImage'); n.image = image; return n.outputs[0]

def bake_model(surfaces, near_budget, far_budget, map_size=512, roughness=.74, ground=(), uv_angle=50):
    """Bake every surface to one map set, mirror, weight, cut the distant copy and add the skeleton."""
    global mesh, low, far, rig, SOLES
    mesh = bpy.data.meshes.new(NAME); bm.to_mesh(mesh); bm.free()
    low = bpy.data.objects.new(NAME, mesh); scene.collection.objects.link(low)
    for m in surfaces: mesh.materials.append(m)
    bpy.context.view_layer.objects.active = low; low.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(uv_angle), island_margin=.008, area_weight=0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')

    scene.render.engine = 'CYCLES'; scene.cycles.samples = 24; scene.cycles.use_denoising = False
    scene.render.bake.margin = 10
    colour = bake('colour', 'colour', 'EMIT', map_size, True)
    normal = bake('normal', 'lit', 'NORMAL', map_size, False)
    glow = bake('glow', 'glow', 'EMIT', 128, True)
    final = bpy.data.materials.new(NAME); final.use_nodes = True
    t = final.node_tree; bsdf = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    t.links.new(image_node(t, colour), bsdf.inputs['Base Color'])
    nm = t.nodes.new('ShaderNodeNormalMap'); t.links.new(image_node(t, normal), nm.inputs['Color']); t.links.new(nm.outputs[0], bsdf.inputs['Normal'])
    t.links.new(image_node(t, glow), bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 1
    bsdf.inputs['Roughness'].default_value = roughness; bsdf.inputs['Metallic'].default_value = 0
    whole = bmesh.new(); whole.from_mesh(mesh)
    layer = whole.verts.layers.int['bone']; soft = whole.verts.layers.int['flesh']
    sided = [f for f in whole.faces if f.verts[0][soft] or names[f.verts[0][layer]].endswith('R')]
    new = bmesh.ops.duplicate(whole, geom=sided + list({e for f in sided for e in f.edges}) + list({v for f in sided for v in f.verts}))['geom']
    for v in (g for g in new if isinstance(g, bmesh.types.BMVert)):
        v.co.x *= -1
        if not v[soft]: v[layer] = names.index(names[v[layer]][:-1] + 'L')
    bmesh.ops.reverse_faces(whole, faces=[g for g in new if isinstance(g, bmesh.types.BMFace)])
    bmesh.ops.remove_doubles(whole, verts=[v for v in whole.verts if v[soft] and abs(v.co.x) < 1e-5], dist=1e-5)
    for f in whole.faces: f.material_index = 0
    bmesh.ops.triangulate(whole, faces=whole.faces)
    whole.to_mesh(mesh); whole.free()
    mesh.materials.clear(); mesh.materials.append(final)
    owner = [d.value for d in mesh.attributes['bone'].data]
    skin = [d.value for d in mesh.attributes['flesh'].data]
    for i, name in enumerate(names): low.vertex_groups.new(name=name).add([v for v, o in enumerate(owner) if o == i and not skin[v]], 1, 'REPLACE')
    for v in mesh.vertices:
        if skin[v.index]:
            for bone, w in follow(v.co, capsules=CLOTH if skin[v.index] == 2 else None): low.vertex_groups[bone].add([v.index], w, 'REPLACE')
    for name in ('bone', 'flesh'): mesh.attributes.remove(mesh.attributes[name])

    far = low.copy(); far.data = mesh.copy(); far.name = far.data.name = NAME + '-far'; scene.collection.objects.link(far)
    cut = far.modifiers.new('cut', 'DECIMATE'); cut.ratio = far_budget / len(mesh.polygons) * .97
    bpy.ops.object.select_all(action='DESELECT'); far.select_set(True); bpy.context.view_layer.objects.active = far
    bpy.ops.object.modifier_apply(modifier='cut'); far.data.validate()
    print('BUILT', NAME, 'near', len(mesh.polygons), 'far', len(far.data.polygons), 'verts', len(mesh.vertices))
    assert len(mesh.polygons) <= near_budget and len(far.data.polygons) <= far_budget

    arm_data = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm_data); scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, at) in BONES.items():
        b = arm_data.edit_bones.new(name); b.head = B(*at); b.tail = b.head + Vector((0, .2, 0)); b.roll = 0
        if parent: b.parent = arm_data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in (low, far):
        o.parent = rig; o.modifiers.new('rig', 'ARMATURE').object = rig
    for b in rig.pose.bones: b.rotation_mode = 'QUATERNION'
    SOLES = {}
    for v in mesh.vertices:
        bone = low.vertex_groups[main(v)].name
        if bone in ground and v.co.z < .02: SOLES.setdefault(bone, []).append(v.co.copy())
    if SOLES: print('SOLES', {b: round(min(co.z for co in cos), 4) for b, cos in SOLES.items()})

def main(v): return max(v.groups, key=lambda g: g.weight).group

# --- Motion -----------------------------------------------------------------
def clip(name, frames, pose):
    """`pose(t)` returns {bone: (rx, ry, rz)} in game axes; 'move' shifts the root bone and 'hop' lifts it off the ground.
    With `ground` bones, it then settles until the lowest sole stands on the ground."""
    rig.animation_data_create(); action = bpy.data.actions.new(name); action.use_fake_user = True
    rig.animation_data.action = action
    for f in range(frames + 1):
        p = pose(f / frames)
        for b in rig.pose.bones:
            q = Euler(p.get(b.name, (0, 0, 0)), 'YXZ').to_quaternion()
            parent = BONES[b.name][0]
            if parent in SPLAY: q = SPLAY[parent][1] @ q
            if b.name in SPLAY: q = q @ SPLAY[b.name][1].inverted()
            b.rotation_quaternion = Quaternion((q.w, q.x, -q.z, q.y)); b.keyframe_insert('rotation_quaternion', frame=f)
            if b.name in SWELLS: b.scale = (p.get(b.name + '~', (1,))[0],) * 3; b.keyframe_insert('scale', frame=f)
        root = rig.pose.bones[names[0]]; root.location = B(*p.get('move', (0, 0, 0)))
        bpy.context.view_layer.update()
        if SOLES: root.location.z -= min((rig.pose.bones[b].matrix @ rig.data.bones[b].matrix_local.inverted() @ co).z for b, cos in SOLES.items() for co in cos) - p.get('hop', (0,))[0]
        root.keyframe_insert('location', frame=f)

SWELLS = set()  # bones whose size clips change, through a 'bone~': (size,) key

def ease(t): t = max(0, min(1, t)); return t * t * (3 - 2 * t)
def keys(t, *track):
    """Eased interpolation through (time, pose) keys; missing bones rest at zero."""
    for (a, p), (b, q) in zip(track, track[1:]):
        if t <= b:
            k = ease((t - a) / (b - a)); out = {}
            for bone in set(p) | set(q):
                zero = (0,) * len(p.get(bone) or q.get(bone))
                out[bone] = tuple(x + (y - x) * k for x, y in zip(p.get(bone, zero), q.get(bone, zero)))
            return out
    return track[-1][1]

def both(**parts):
    """The same turn on both sides, given for the right."""
    return {bone + side: turn if side == 'R' else (turn[0], -turn[1], -turn[2]) for bone, turn in parts.items() for side in 'LR'}

def reach(upper, lower, foot, forward=0., up=0., tilt=0.):
    """Turns for a right-side leg (`upper`, `lower`, `foot` bone names) that put its
    ankle `forward` and `up` from where it was built; the foot keeps its own angle
    plus `tilt`. Lower the body by lifting every ankle by the same amount."""
    h, k, a = (BONES[b][1][1:] for b in (upper + 'R', lower + 'R', foot + 'R'))
    ang = lambda v: math.atan2(v[1], v[0]); sub = lambda p, q: (p[0] - q[0], p[1] - q[1])
    u, l, was = sub(k, h), sub(a, k), sub(a, h); to = (was[0] + up, was[1] + forward)
    lu, ll = math.hypot(*u), math.hypot(*l); d = max(abs(lu - ll) + 1e-4, min(lu + ll - 1e-4, math.hypot(*to)))
    side = 1 if was[0] * u[1] - was[1] * u[0] > 0 else -1
    knee = math.acos(max(-1, min(1, (lu * lu + d * d - ll * ll) / (2 * lu * d))))
    hip = ang(to) + side * knee - ang(u); at = (lu * math.cos(hip + ang(u)), lu * math.sin(hip + ang(u)))
    aim = (to[0] * d / math.hypot(*to), to[1] * d / math.hypot(*to)); low_ = ang(sub(aim, at)) - ang(l)
    wrap = lambda x: math.atan2(math.sin(x), math.cos(x))
    return {upper: (wrap(hip), 0, 0), lower: (wrap(low_ - hip), 0, 0), foot: (wrap(-low_) + tilt, 0, 0)}

def step(t, contact, stride, lift):
    """A foot through one cycle: planted and carried back at a steady rate, then swung
    forward. `stride` is the ground covered per cycle. Returns (forward, up, tilt)."""
    t %= 1; half = stride * contact / 2
    if t < contact: return half - 2 * half * t / contact, 0, 0
    k = (t - contact) / (1 - contact); return -half + 2 * half * ease(k), math.sin(math.pi * k) * lift, .55 * math.sin(math.pi * k)

def lowest(name, frame, bone):
    """Lowest skinned point of one bone's vertices, for checking contacts."""
    rig.animation_data.action = bpy.data.actions[name]
    scene.frame_set(frame); shape = low.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    i = low.vertex_groups[bone].index
    return round(min(shape.vertices[v.index].co.z for v in mesh.vertices if main(v) == i), 3)

def export(folder='elaris-constructs'):
    out = os.path.join(ROOT, 'public', 'assets', '3d', folder, NAME + '.glb')
    rig.animation_data.action = None
    for b in rig.pose.bones: b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0); b.scale = (1, 1, 1)

    if WORK: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, NAME + '.blend'))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (rig, low, far): o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_image_format='WEBP',
        export_image_quality=88, export_animation_mode='ACTIONS', export_force_sampling=True, export_optimize_animation_size=True,
        export_skins=True, export_influence_nb=4, export_tangents=False, export_cameras=False, export_lights=False)
    path = Path(out)
    path.write_bytes(pack_actor(path.read_bytes()))
    print('WROTE', out, os.path.getsize(out), 'bytes')
