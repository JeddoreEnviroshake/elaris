"""Shapes, shading and export for the Elaris buildings. See README.md.

Game axes: x right, y up, +z toward the street, one unit per tile, the origin at
the middle of the footprint. Everything maps onto the shared sheet painted by
town-sheet.py; paint, soot and baked shade are vertex colours, so a whole
building is one mesh, one material and one draw.
"""
import bpy, json, math, os, random, subprocess, sys, tempfile
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
WORK = os.path.abspath(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else None
SHEET = 1024
PER_TILE = 222.  # sheet pixels per tile, about five times a phone screen's need at two tiles
STRIPS, _row = {}, 0  # name: (first pixel row from the top, rows)
for _name, _rows in (('plaster', 244), ('stone', 180), ('tile', 122), ('oak', 56), ('oak2', 56), ('plank', 148), ('cloth', 54), ('iron', 34), ('brass', 32), ('skin', 34), ('end', 34), ('lamp', 30)):
    STRIPS[_name] = (_row, _rows); _row += _rows
assert _row == SHEET

def B(p): return Vector((p[0], -p[2], p[1]))
def tint(hex_, k=1.): return tuple(min(1, ((hex_ >> s & 255) / 255) ** 2.2 * k) for s in (16, 8, 0))
WHITE = (1., 1., 1.)

class Piece:
    """Faces that stay together: (points, uvs, colour, smooth)."""
    def __init__(self, name='piece'): self.name, self.faces, self.at = name, [], Matrix.Identity(4)
    def move(self, m): self.at = m @ self.at; return self

class Build:
    def __init__(self, seed=1):
        self.pieces, self.stack, self.rng, self.soot = [Piece('body')], [Matrix.Identity(4)], random.Random(seed), None
    # --- placing -----------------------------------------------------------
    def piece(self, name): self.pieces.append(Piece(name)); return self.pieces[-1]
    def body(self): self.pieces.append(self.pieces.pop(next(i for i, p in enumerate(self.pieces) if p.name == 'body')))
    def frame(self, at=(0, 0, 0), turn=(0, 0, 0)):
        build = self
        class Frame:
            def __enter__(self): build.stack.append(build.stack[-1] @ Matrix.Translation(at) @ Euler(turn, 'YXZ').to_matrix().to_4x4())
            def __exit__(self, *_): build.stack.pop()
        return Frame()
    def j(self, k): return self.rng.uniform(-k, k)
    # --- faces -------------------------------------------------------------
    def face(self, pts, uvs, colour=WHITE, smooth=False, out=None):
        """`out` is the way it must face, or a point it must face away from as ('from', p)."""
        pts = [Vector(p) for p in pts]
        if out is not None:
            n = Vector((0, 0, 0))
            for a, b in zip(pts, pts[1:] + pts[:1]): n += a.cross(b)
            way = sum(pts, Vector()) / len(pts) - Vector(out[1]) if out[0] == 'from' else Vector(out)
            if n.dot(way) < 0: pts, uvs = pts[::-1], list(uvs)[::-1]
        m = self.stack[-1]; self.pieces[-1].faces.append(([m @ p for p in pts], list(uvs), colour, smooth))
    def uv(self, strip, u, v):
        """`u` in tiles along the strip, `v` 0 at its foot to 1 at its head."""
        top, rows = STRIPS[strip]; return (u * PER_TILE / SHEET, 1 - (top + 2.5 + (1 - v) * (rows - 5)) / SHEET)
    def panel(self, corner, right, up, strip, colour=WHITE, out=None, cell=.62, fit=True, u=None):
        """A flat rectangle cut into cells so baked shade can fall across it."""
        corner, right, up = Vector(corner), Vector(right), Vector(up); w, h = right.length, up.length
        if w < .01 or h < .01: return
        nx, ny = max(1, round(w / cell)), max(1, round(h / cell)); u = self.rng.uniform(0, 4) if u is None else u
        tall = (STRIPS[strip][1] - 5) / PER_TILE; span = min(1, h / tall) if fit else 1; low = self.rng.uniform(0, 1 - span)
        for i in range(nx):
            for k in range(ny):
                q = [(i / nx, k / ny), ((i + 1) / nx, k / ny), ((i + 1) / nx, (k + 1) / ny), (i / nx, (k + 1) / ny)]
                self.face([corner + right * a + up * b for a, b in q], [self.uv(strip, u + a * w, low + b * span) for a, b in q], colour, out=out or right.cross(up))
    # --- solids ------------------------------------------------------------
    def beam(self, a, b, w, d, strip=None, colour=WHITE, chamfer=.018, up=(0, 1, 0), ends=True, taper=1., skip=(), segments=1):
        """Timber from a to b: `w` across, `d` along `up`. `skip` drops hidden sides ('-u', '+u', '-w', '+w')."""
        strip = strip or self.rng.choice(('oak', 'oak2')); a, b = Vector(a), Vector(b); along = (b - a); length = along.length; along.normalize()
        up = Vector(up); side = along.cross(up)
        if side.length < .05: side = along.cross(Vector((0, 0, 1)))
        side.normalize(); up = side.cross(along).normalized(); c = min(chamfer, w * .3, d * .3); x, y = w / 2, d / 2
        if c: ring = [(-x + c, -y, 0), (x - c, -y, 1), (x, -y + c, 0), (x, y - c, 1), (x - c, y, 0), (-x + c, y, 1), (-x, y - c, 0), (-x, -y + c, 1)]
        else: ring = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)]
        n = len(ring); u = self.rng.uniform(0, 4); names = ('-u', '+w', '+u', '-w'); mid = (a + b) / 2
        def at(p, end, k): return end + (side * p[0] + up * p[1]) * k
        for s in range(segments):
            t0, t1 = s / segments, (s + 1) / segments; p, q = a.lerp(b, t0), a.lerp(b, t1); k0, k1 = 1 + (taper - 1) * t0, 1 + (taper - 1) * t1
            for i in range(n):
                r0, r1 = ring[i], ring[(i + 1) % n]; flat = not c or i % 2 == 0; name = names[i // 2 if c else i]
                if flat and name in skip: continue
                v0, v1 = (0, 1) if flat else (.0, .05)
                self.face([at(r0, p, k0), at(r1, p, k0), at(r1, q, k1), at(r0, q, k1)], [self.uv(strip, u + t0 * length, v0), self.uv(strip, u + t0 * length, v1), self.uv(strip, u + t1 * length, v1), self.uv(strip, u + t1 * length, v0)], colour, True, ('from', mid + (p - a) * 0 + along * ((p + q) / 2 - mid).dot(along)))
        if ends:
            e = STRIPS['end'][1] / PER_TILE
            for end, way, k in ((a, -along, 1), (b, along, taper)): self.face([at(r, end, k) for r in ring], [self.uv('end', e * (.5 + r[0] / max(w, .01) * .9), .5 + r[1] / max(d, .01) * .9) for r in ring], colour, out=way)
    def box(self, at, size, strip='plank', colour=WHITE, turn=(0, 0, 0), chamfer=0., skip=()):
        """A box whose grain runs along its longest side."""
        with self.frame(at, turn):
            axis = max(range(3), key=lambda i: size[i]); other = [i for i in range(3) if i != axis]; a = Vector(); a[axis] = -size[axis] / 2; b = -a; up = Vector(); up[1 if axis != 1 else 2] = 1; k = 1 if axis != 1 else 2; o = next(i for i in other if i != k)
            if strip in ('oak', 'oak2', None): self.beam(a, b, size[o], size[k], strip, colour, chamfer, up); return
            s = [v / 2 for v in size]
            for i in range(3):
                for sign in (-1, 1):
                    key = ('-' if sign < 0 else '+') + 'xyz'[i]
                    if key in skip: continue
                    p, q = [n for n in range(3) if n != i]
                    if size[p] < size[q]: p, q = q, p
                    corner = Vector(); corner[i] = sign * s[i]; corner[p] = -s[p]; corner[q] = -s[q]; right = Vector(); right[p] = size[p]; rise = Vector(); rise[q] = size[q]; out = Vector(); out[i] = sign
                    self.panel(corner, right, rise, strip, colour, out, cell=1.4)
    def stone(self, at, size, turn=(0, 0, 0), colour=WHITE, rough=.02, course=None):
        """One dressed block, its corners knocked about; `course` picks which third of the strip it shows."""
        s = [v / 2 for v in size]; course = self.rng.randrange(3) if course is None else course; u = self.rng.uniform(0, 4)
        with self.frame(at, turn):
            c = {(i, k, l): Vector((i * s[0] + self.j(rough), k * s[1] + self.j(rough), l * s[2] + self.j(rough))) for i in (-1, 1) for k in (-1, 1) for l in (-1, 1)}
            for q in (((-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)), ((1, -1, -1), (-1, -1, -1), (-1, 1, -1), (1, 1, -1)), ((1, -1, 1), (1, -1, -1), (1, 1, -1), (1, 1, 1)), ((-1, -1, -1), (-1, -1, 1), (-1, 1, 1), (-1, 1, -1)), ((-1, 1, 1), (1, 1, 1), (1, 1, -1), (-1, 1, -1)), ((-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1))):
                w = (c[q[1]] - c[q[0]]).length; v0, v1 = .04 + course / 3, .28 + course / 3
                self.face([c[k] for k in q], [self.uv('stone', u + .05, v0), self.uv('stone', u + .05 + min(w, .5), v0), self.uv('stone', u + .05 + min(w, .5), v1), self.uv('stone', u + .05, v1)], colour, out=('from', (0, 0, 0)))
    def turned(self, at, profile, strip, sides=8, colour=WHITE, turn=(0, 0, 0), smooth=True, caps=True, arc=math.tau, start=0.):
        """A lathe shape about y through (radius, height) pairs."""
        with self.frame(at, turn):
            u = self.rng.uniform(0, 4); closed = arc >= math.tau - 1e-6; run = 0.; count = sides
            total = sum(math.dist(a, b) for a, b in zip(profile, profile[1:])) or 1
            for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
                step = math.dist((r0, y0), (r1, y1))
                for i in range(count):
                    a0, a1 = start + arc * i / count, start + arc * (i + 1) / count; ring = max(r for r, _ in profile)
                    def p(r, y, a): return Vector((math.cos(a) * r, y, math.sin(a) * r))
                    pts, uvs = [p(r0, y0, a0), p(r0, y0, a1), p(r1, y1, a1), p(r1, y1, a0)], [self.uv(strip, u + a0 * ring, run / total), self.uv(strip, u + a1 * ring, run / total), self.uv(strip, u + a1 * ring, (run + step) / total), self.uv(strip, u + a0 * ring, (run + step) / total)]
                    if strip == 'plank': uvs = [self.uv(strip, u + h, ((i + k) % 4 + .06 + .88 * e) / 4) for h, e, k in ((run, 0, 0), (run, 1, 0), (run + step, 1, 0), (run + step, 0, 0))]  # staves stand upright
                    if r0 < 1e-4: pts, uvs = pts[1:], uvs[1:]
                    elif r1 < 1e-4: pts, uvs = pts[:3], uvs[:3]
                    out = Vector((math.cos((a0 + a1) / 2) * (y1 - y0), -(r1 - r0), math.sin((a0 + a1) / 2) * (y1 - y0)))
                    self.face(pts, uvs, colour, smooth, out)
                run += step
            if caps and closed:
                for (r, y), way in ((profile[0], -1), (profile[-1], 1)):
                    if r > 1e-4: self.face([(math.cos(math.tau * i / count) * r, y, math.sin(math.tau * i / count) * r) for i in range(count)], [self.uv(strip, u + .1 * math.cos(math.tau * i / count), .5 + .4 * math.sin(math.tau * i / count)) for i in range(count)], colour, out=(0, way, 0))
    def fruit(self, at, r, colour):
        """Twenty triangles, rounded by its normals."""
        g = (1 + 5 ** .5) / 2; pts = [Vector(p).normalized() * r for p in ((-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1))]
        with self.frame(at, (self.j(3), self.j(3), 0)):
            for t in ((0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)):
                self.face([pts[i] for i in t], [self.uv('skin', 1 + pts[i].x * 2, .5 + pts[i].y / r * .45) for i in t], colour, True, ('from', (0, 0, 0)))
    def cloth(self, rows, colours, strip='cloth', both=True):
        """Cloth through rows of points; `colours` is one per column of cells."""
        grid = [[Vector(p) for p in row] for row in rows]; n = len(grid[0]); acc = 0.; vs = [0.]
        for a, b in zip(grid, grid[1:]): acc += (b[0] - a[0]).length; vs.append(acc)
        for r in range(len(grid) - 1):
            for c in range(n - 1):
                q = [(r, c), (r, c + 1), (r + 1, c + 1), (r + 1, c)]; pts = [grid[i][k] for i, k in q]; uvs = [self.uv(strip, k * .23, 1 - vs[i] / max(acc, .01)) for i, k in q]; paint = colours[c % len(colours)]
                self.face(pts, uvs, paint, True)
                if both: m = (pts[1] - pts[0]).cross(pts[3] - pts[0]).normalized() * -.012; self.face([p + m for p in pts[::-1]], uvs[::-1], tuple(v * .72 for v in paint), True)

# --- Loose pieces settle by falling, the way a real collapse would ----------
def settle(loose, solid, soil, keep_out, frames=170):
    """Drop `loose` pieces onto `solid` ones and the ground at height `soil`; `keep_out` boxes stay clear.
    Runs in a Blender of its own: 5.3 crashes saving a file that has held rigid bodies."""
    points = lambda piece: [[tuple(B(p)) for p in f[0]] for f in piece.faces]
    with tempfile.TemporaryDirectory() as folder:
        job, done = os.path.join(folder, 'job.json'), os.path.join(folder, 'done.json')
        with open(job, 'w') as f: json.dump({'loose': [points(p) for p in loose], 'solid': [points(p) for p in solid], 'keep': [(tuple(B(at)), (size[0], size[2], size[1])) for at, size in keep_out], 'soil': soil, 'frames': frames}, f)
        subprocess.run([bpy.app.binary_path, '--background', '--factory-startup', '--python', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'town_fall.py'), '--', job, done], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        with open(done) as f: landed = json.load(f)
    flip = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))  # Blender to game axes
    for piece, rows in zip(loose, landed, strict=True):
        m = flip @ Matrix(rows) @ flip.inverted(); piece.faces = [([m @ p for p in pts], uvs, c, s) for pts, uvs, c, s in piece.faces]

# --- Shade, paint and export --------------------------------------------------
def mesh_of(name, build, rays=56, reach=1.5, grime=None):
    """Weld one build into a mesh, with soft shade and dirt baked into its colours."""
    faces = [f for p in build.pieces for f in p.faces]; tree = BVHTree.FromPolygons([tuple(p) for f in faces for p in f[0]] + [(-30, -.02, -30), (30, -.02, -30), (30, -.02, 30), (-30, -.02, 30)],
        [list(range(s, s + len(f[0]))) for s, f in zip(_starts(faces), faces)] + [[_starts(faces)[-1] + len(faces[-1][0]) + k for k in range(4)]])
    golden = math.pi * (3 - 5 ** .5); dome = [(math.cos(golden * i) * math.sqrt((i + .5) / rays), math.sin(golden * i) * math.sqrt((i + .5) / rays), math.sqrt(1 - (i + .5) / rays)) for i in range(rays)]
    verts, index, polys, corner_uv, corner_colour, shade_at, seen = [], {}, [], [], [], {}, set()
    for pts, uvs, colour, soft in faces:
        n = Vector((0, 0, 0))
        for a, b in zip(pts, pts[1:] + pts[:1]): n += a.cross(b)
        if n.length < 1e-9: continue
        n.normalize(); mid = sum(pts, Vector()) / len(pts); keys = [tuple(round(v, 4) for v in p) for p in pts]; keep = [i for i, k in enumerate(keys) if k != keys[i - 1]]
        pts, uvs = [pts[i] for i in keep], [uvs[i] for i in keep]
        if len({keys[i] for i in keep}) < len(keep) or len(keep) < 3: continue
        back = frozenset(keys) in seen; seen.add(frozenset(keys)); side = n.orthogonal().normalized(); other = n.cross(side); poly = []
        for p, uv in zip(pts, uvs):
            key = tuple(round(v, 4) for v in p); key_n = 'round' if soft else tuple(round(v, 1) for v in n)
            slot = (key, back)  # the far side of cloth needs points of its own
            if slot not in index: index[slot] = len(verts); verts.append(B(p))
            poly.append(index[slot])
            if (key, key_n) not in shade_at:
                origin = p.lerp(mid, min(.22, .05 / max((mid - p).length, .01))) + n * .012; hidden = 0.
                for x, y, z in dome:
                    hit = tree.ray_cast(origin, side * x + other * y + n * z, reach)
                    if hit[0] is not None: hidden += (1 - hit[3] / reach) ** .6
                shade_at[(key, key_n)] = max(0, 1 - hidden / rays)
            s = shade_at[(key, key_n)]; s = .50 + .50 * min(1, s * 1.22) ** 1.1
            tone = Vector((s ** .92, s, s ** 1.06))  # shade falls warm, as light bounced off lime and oak does
            if grime: tone = Vector(a * b for a, b in zip(tone, grime(p, n)))
            corner_colour.append(tuple(max(0, min(1, a * b)) for a, b in zip(colour, tone)) + (1,)); corner_uv.append(uv)
        polys.append(poly)
    data = bpy.data.meshes.new(name); data.from_pydata(verts, [], polys); data.polygons.foreach_set('use_smooth', [True] * len(polys))
    layer = data.uv_layers.new(name='uv'); layer.uv.foreach_set('vector', [v for uv in corner_uv for v in uv])
    paint = data.color_attributes.new('shade', 'BYTE_COLOR', 'CORNER'); paint.data.foreach_set('color', [v for c in corner_colour for v in c]); data.color_attributes.active_color = paint
    if data.validate(): raise RuntimeError(f'{name} has broken faces')  # exporting them crashes Blender
    data.set_sharp_from_angle(angle=math.radians(52)); o = bpy.data.objects.new(name, data); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; weigh = o.modifiers.new('weigh', 'WEIGHTED_NORMAL'); weigh.keep_sharp = True; weigh.weight = 80
    print('PART', name, 'triangles', sum(len(p) - 2 for p in polys), 'points', len(verts)); return o

def _starts(faces):
    out, n = [], 0
    for f in faces: out.append(n); n += len(f[0])
    return out

def export(name, objects):
    material = bpy.data.materials.new('elaris-town'); material.use_nodes = True
    for o in objects: o.data.materials.clear(); o.data.materials.append(material)
    out = os.path.join(ROOT, 'public', 'assets', '3d', 'elaris-town', name + '.glb'); os.makedirs(os.path.dirname(out), exist_ok=True)
    if WORK: os.makedirs(WORK, exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, name + '.blend'))
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_animations=False, export_skins=False, export_tangents=False, export_cameras=False, export_lights=False,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT')
    print('WROTE', out, os.path.getsize(out), 'bytes')
