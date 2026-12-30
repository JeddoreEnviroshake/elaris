"""Shapes, shading and export for the Elaris buildings. See README.md.

Game axes: x right, y up, +z toward the street, one unit per tile, the origin at
the middle of the footprint. Everything maps onto the shared sheet painted by
town-sheet.py; paint, soot and baked shade are vertex colours, so a whole
building is one mesh, one material and one draw.
"""
import bpy, json, math, os, random, struct, subprocess, sys, tempfile
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
WORK = os.path.abspath(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else None
SHEET, TALLNESS = 1024, 1536  # sheet width and height in pixels
PER_TILE = 222.  # sheet pixels per tile, about five times a phone screen's need at two tiles
STRIPS, _row = {}, 0  # name: (first pixel row from the top, rows)
for _name, _rows in (('plaster', 244), ('stone', 180), ('tile', 122), ('oak', 56), ('oak2', 56), ('plank', 148), ('cloth', 54), ('iron', 34), ('brass', 32), ('skin', 34), ('end', 34), ('lamp', 30),
                    ('glass', 96), ('shingle', 104), ('thatch', 88), ('slate', 88), ('sheet', 48), ('ashlar', 88)):  # lamp and glass shine: GLOW_ROWS in shopModels.ts
    STRIPS[_name] = (_row, _rows); _row += _rows
assert _row == TALLNESS
PANES = (3.68, 4.59)                # where along 'glass', in tiles, the leaded panes are clear and take any tint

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
        self.shading, self.ambient_floor = {}, .50
    def paint_point(self, point, tint, normal=None):
        """Paint an individual vertex and, optionally, transfer a curved surface normal.

        Only for points fixed in the build. A piece that will be moved needs
        its final transform before using this. Adds no vertex attributes.
        """
        m = self.stack[-1]
        key = tuple(round(v, 4) for v in m @ Vector(point))
        self.shading[key] = (tint, B((m.to_3x3() @ Vector(normal)).normalized()) if normal is not None else None)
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
        top, rows = STRIPS[strip]; return (u * PER_TILE / SHEET, 1 - (top + 2.5 + (1 - v) * (rows - 5)) / TALLNESS)
    def panel(self, corner, right, up, strip, colour=WHITE, out=None, cell=.62, fit=True, u=None):
        """A flat rectangle cut into cells so baked shade can fall across it."""
        corner, right, up = Vector(corner), Vector(right), Vector(up); w, h = right.length, up.length
        if w < .01 or h < .01: return
        nx, ny = max(1, round(w / cell)), max(1, round(h / cell)); u = self.rng.uniform(0, 4) if u is None else u
        if strip == 'glass': u *= max(0, PANES[0] - .05 - w) / 4  # ordinary amber glass keeps out of the clear panes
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
                    if r > 1e-4:
                        angles = [start + math.tau * i / count for i in range(count)]
                        pts = [(math.cos(a)*r, y, math.sin(a)*r) for a in angles]
                        du, dv = (r, min(.48, r * 1.5)) if strip == 'plank' else (.1, .4)
                        self.face(pts, [self.uv(strip, u + du*math.cos(a), .5 + dv*math.sin(a))
                                        for a in angles], colour, out=(0, way, 0))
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

# --- Parts most buildings share ----------------------------------------------
SOIL, FOOT = -.08, -.14            # the street lies below the room's floor; footings go under it
LIME, PALE, DARK, HONEY = tint(0xfff0da), tint(0xe2c79c), tint(0x8c6b4e), tint(0xd9b27e)
CHAR, ASH, SOOT = tint(0x5a4a40), tint(0xa79f90), tint(0x6f6458)
APPLE, PEAR, ORANGE, PLUM, CABBAGE, LOAF = [tint(0xc94a34), tint(0xb8382c), tint(0xd9763c)], [tint(0xb9bf4e), tint(0xa3b144)], [tint(0xe8943a), tint(0xdd8230)], [tint(0x6c3f63), tint(0x7f4a68)], [tint(0x7fa050), tint(0x93b263)], [tint(0xc98f4e), tint(0xb67d42)]

def shutter(b, x, foot, head, w, s, swing, colour):
    """A painted board leaf hung open on the wall."""
    with b.frame((x, 0, .085), (0, s * -swing, 0)):
        b.box((s * w / 2, (foot + head) / 2, .01), (w, head - foot, .035), 'plank', colour)
        for y in (foot + .20, head - .20): b.box((s * w / 2, y, .040), (w * .94, .075, .025), 'iron', skip=('-z',))

def tiles(b, x0, x1, z0, z1, s, courses, bays, loose=.012, colour=WHITE, y=None, gone=(), strip='tile'):
    """Overlapping courses from eave to ridge on the slope toward `s`; `y` is the roof's height at x."""
    for r in range(courses):
        a, c = x1 + (x0 - x1) * r / courses, x1 + (x0 - x1) * (r + 1.32) / courses; c = max(c, 0.0)
        cuts = [z0 + (z1 - z0) * (i + (.5 if r % 2 and 0 < i < bays else 0)) / bays for i in range(bays + 1)]; shift = b.rng.uniform(0, 4)
        for i, (p, q) in enumerate(zip(cuts, cuts[1:])):
            if (r, i) in gone: continue
            lift = .052 + b.j(loose); k = 1 + b.j(.10); paint = tuple(min(1, v * k) for v in colour); low, high = y(a) + lift, y(c) + .006
            pts = [(s * a, low, p), (s * a, low, q), (s * c, high, q), (s * c, high, p)]
            b.face(pts, [b.uv(strip, shift + p, 0), b.uv(strip, shift + q, 0), b.uv(strip, shift + q, 1), b.uv(strip, shift + p, 1)], paint, out=(s * .3, 1, 0))
            b.face([(s * a, low - .055, p), (s * a, low - .055, q), (s * a, low, q), (s * a, low, p)], [b.uv(strip, shift + v, .10 + h) for v, h in ((p, 0), (q, 0), (q, .1), (p, .1))], tuple(v * .55 for v in paint), out=(s, 0, 0))

def ridge(b, z0, z1, count, y, r=.13, colour=WHITE):
    for i in range(count):
        a, c = z0 + (z1 - z0) * i / count, z0 + (z1 - z0) * (i + 1.12) / count; k = 1 + b.j(.1)
        with b.frame((0, y + b.j(.008), (a + c) / 2), (math.pi / 2, 0, 0)): b.turned((0, 0, 0), [(r * 1.10, -(c - a) / 2), (r * .94, (c - a) / 2)], 'tile', 5, tuple(min(1, v * k * .92) for v in colour), arc=math.pi * 1.1, start=math.pi * .95, caps=False)

def crate(b, at, size, turn=(0, 0, 0), heap=None, rows=(3, 2), r=.075):
    """An open box of boards, piled with `heap` (its colours)."""
    w, h, d = size
    with b.frame(at, turn):
        for s in (-1, 1): b.box((0, h / 2, s * d / 2), (w, h, .028), 'plank', PALE, skip=('-y',)); b.box((s * w / 2, h / 2, 0), (.028, h, d), 'plank', PALE, skip=('-y',))
        b.box((0, .05, 0), (w - .02, .03, d - .02), 'plank', DARK, skip=('-y', '-x', '+x', '-z', '+z'))
        for sx in (-1, 1):
            for sz in (-1, 1): b.box((sx * (w / 2 - .02), h / 2 + .01, sz * (d / 2 + .02)), (.05, h + .03, .025), 'oak', HONEY)
        if not heap: return
        for i in range(rows[0]):
            for k in range(rows[1]): b.fruit(((i - (rows[0] - 1) / 2) * (w - .06) / rows[0] + b.j(.012), h - .005 + b.j(.015), (k - (rows[1] - 1) / 2) * (d - .05) / rows[1] + b.j(.012)), r * (1 + b.j(.1)), tuple(v * (1 + b.j(.12)) for v in b.rng.choice(heap)))

def barrel(b, at, r=.24, h=.66, turn=(0, 0, 0), heap=None):
    with b.frame(at, turn):
        b.turned((0, 0, 0), [(r * .84, 0), (r, h * .5), (r * .84, h)], 'plank', 10, HONEY, caps=heap is None)
        for y, k in ((.10, .905), (.90, .905), (.36, 1.0), (.64, 1.0)): b.turned((0, h * y - .02, 0), [(r * k + .010, 0), (r * k + .010, .04)], 'iron', 10, caps=False)
        if heap:
            b.turned((0, h * .9, 0), [(r * .8, 0), (0, .01)], 'end', 10, caps=False)
            for i in range(6): a = i * math.tau / 5; k = 0 if i == 5 else r * .52; b.fruit((math.cos(a) * k, h + (.05 if i == 5 else .0), math.sin(a) * k), .085, b.rng.choice(heap))

def sack(b, at, r=.19, h=.40, turn=(0, 0, 0), sides=8): b.turned(at, [(r * .7, 0), (r, h * .22), (r * .92, h * .6), (r * .30, h * .86), (r * .42, h * .96), (r * .2, h)], 'cloth', sides, tint(0xd9bf90), turn, caps=False)

def quad(b, pts, strip, colour, out, spots=((0, 0), (1, 0), (1, 1), (0, 1)), smooth=False): b.face(pts, [b.uv(strip, u, v) for u, v in spots], colour, smooth, out)

BLUED, FLAME = tint(0x93a2ae), tint(0xffd98a)
def basket(b):
    """An iron fire basket on three legs, burning."""
    for i in range(3): a = math.tau * i / 3; b.beam((math.cos(a) * .15, 0, math.sin(a) * .15), (math.cos(a) * .04, .20, math.sin(a) * .04), .03, .03, 'iron', chamfer=0, ends=False)
    b.turned((0, 0, 0), [(.05, .18), (.19, .26), (.22, .42)], 'iron', 8, BLUED, caps=False); b.turned((0, 0, 0), [(.20, .38), (.15, .52), (.02, .86)], 'lamp', 7, caps=False); [b.turned((x, .40, z), [(.07, 0), (.075, .12), (0, .34)], 'lamp', 5, FLAME, (0, 0, -x * 2), caps=False) for x, z in ((-.12, .08), (.13, .03), (.0, -.13))]
    for i in range(8): a = math.tau * (i + .5) / 8; b.beam((math.cos(a) * .20, .38, math.sin(a) * .20), (math.cos(a) * .23, .54, math.sin(a) * .23), .025, .025, 'iron', chamfer=0, ends=False)

def lamp(b, at):
    x, y, z = at; b.beam((x, y + .30, .02), (x, y + .30, z + .02), .045, .055, 'iron', chamfer=0); b.beam((x, y + .10, .04), (x, y + .27, z - .06), .03, .03, 'iron', chamfer=0, ends=False)
    b.turned((x, y - .10, z), [(.05, -.03), (.095, 0), (.095, .02)], 'iron', 6); b.turned((x, y - .08, z), [(.070, 0), (.085, .20)], 'lamp', 6, caps=False)
    for i in range(3): a = i * math.tau / 3; b.beam((x + math.cos(a) * .08, y - .08, z + math.sin(a) * .08), (x + math.cos(a) * .095, y + .13, z + math.sin(a) * .095), .014, .014, 'iron', chamfer=0, ends=False)
    b.turned((x, y + .12, z), [(.13, 0), (.06, .08), (.02, .10), (.02, .17)], 'iron', 6)

def broken(b, length, openings, height, skin, PLINTH=.74, courses=False):
    """A wall after the fall: a rubble core under torn plaster, both cut to ragged heights."""
    half = length / 2; n = max(6, round(length / .27)); xs = sorted({round(-half + length * i / n, 4) for i in range(n + 1)} | {round(v, 4) for c, w, _, _ in openings for v in (c - w / 2, c + w / 2)}); xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > .03]
    def ends(x, foot, tall, way):
        for k in range(math.ceil(tall / .8) if courses else 1): b.panel((x, foot + k * .8, -.24), (0, 0, .30), (0, min(.8, tall - k * .8) if courses else tall, 0), 'stone', ASH, (way, 0, 0), cell=.9)
    top = {x: max(.30, height(x) + b.j(.10)) for x in xs}; peel = {x: max(PLINTH, min(top[x] - .10, skin(x) + b.j(.12))) for x in xs}; core, face = -.03, .035
    def strip(x0, x1, low, h0, h1, z, way, kind, paint=ASH):
        if max(h0, h1) - low < .03: return
        if courses and kind == 'stone':  # bare masonry keeps its courses level up to the break
            for k in range(math.floor((low - FOOT) / .83 + 1e-6), math.ceil((max(h0, h1) - FOOT) / .83 - 1e-6)):
                base = FOOT + k * .83; y = [max(low, min(h, base + e)) for h in (h0, h1) for e in (0, .83)]; pts = [(x0, y[0], z), (x1, y[2], z), (x1, y[3], z), (x0, y[1], z)]
                b.face(pts, [b.uv(kind, length + (k * 1.7) % 4.6 + p[0], max(0, min(1, (p[1] - base) / .83))) for p in pts], paint, out=(0, 0, way))
            return
        rows = max(1, round((max(h0, h1) - low) / .66)); u = 7.3 if kind == 'plaster' else 2.1
        for r in range(rows):
            y = [low + (max(h, low) - low) * k / rows for h in (h0, h1) for k in (r, r + 1)]; pts = [(x0, y[0], z), (x1, y[2], z), (x1, y[3], z), (x0, y[1], z)]
            tall = (STRIPS[kind][1] - 5) / PER_TILE; base = low + r * tall * .8
            b.face(pts, [b.uv(kind, u + p[0], max(0, min(1, (p[1] - low - (max(h0, h1) - low) * r / rows) / tall))) for p in pts], paint, out=(0, 0, way))
    for a, c in zip(xs, xs[1:]):
        hole = next((o for o in openings if abs((a + c) / 2 - o[0]) < o[1] / 2), None); ha, hc = top[a], top[c]
        if hole and hole[2] == 0: continue
        if hole: ha, hc = min(ha, hole[2] - .02 - b.rng.random() * .12), min(hc, hole[2] - .02 - b.rng.random() * .12)
        bands = [(0, ha, hc)]
        for low, h0, h1 in bands:
            strip(a, c, low, h0, h1, core, 1, 'stone'); strip(a, c, low, h0, h1, -.24, -1, 'stone', tint(0x8d8373))
            q0, q1 = (min(h - .06, 1.15 + .95 * math.sin(v * 1.35 + length)) for h, v in ((h0, a), (h1, c)))
            if min(q0, q1) > .15: strip(a, c, low, q0, q1, -.265, -1, 'plaster', tint(0xa8977c))
            b.face([(a, h0, core), (c, h1, core), (c, h1, -.24), (a, h0, -.24)], [b.uv('stone', a + v[0], v[1]) for v in ((0, .7), (c - a, .7), (c - a, .95), (0, .95))], ASH, out=(0, 1, 0))
        if not hole or low > 0: strip(a, c, max(low, PLINTH), min(h0 - .05, peel[a]), min(h1 - .05, peel[c]), face, 1, 'plaster', tint(0xc4b59b))
        if not hole:
            pa, pc = min(h0 - .05, peel[a]), min(h1 - .05, peel[c])
            if min(pa, pc) > PLINTH: b.face([(a, pa, face), (c, pc, face), (c, pc, core), (a, pa, core)], [b.uv('plaster', a, .1), b.uv('plaster', c, .1), b.uv('plaster', c, .16), b.uv('plaster', a, .16)], tint(0xb9a27c), out=(0, 1, 0))
        strip(a, c, FOOT, min(h0, PLINTH) if low == 0 else PLINTH, min(h1, PLINTH) if low == 0 else PLINTH, .085, 1, 'stone'); foot = min(PLINTH, h0 if low == 0 else PLINTH, h1 if low == 0 else PLINTH); b.panel((a, foot, .085), (c - a, 0, 0), (0, 0, -.12), 'stone', ASH, (0, 1, 0), cell=3)
    for c, w, foot, head in openings:  # what stands at each side of an opening
        for s in (-1, 1):
            x = c + s * w / 2; h = min(top.get(round(x, 4), 1), 3)
            if h - foot > .05: ends(x, foot, h - foot, -s)
            else: b.rng.random(), b.rng.random()  # fallen below the sill: nothing stands here, and the rubble still falls as it did
    for s in (-1, 1): h = top[xs[0] if s < 0 else xs[-1]]; ends(s * half, 0, h, s)

def bump(x, *hills):
    """Wall heights as hills: (centre, half width, height) over a low ruin."""
    return max([.62] + [h - max(0, abs(x - c) - w) * 2.6 for c, w, h in hills])

def masonry(b, x0, x1, y0, y1, z=0., u=0., cell=.85, colour=WHITE, band=.83):
    """Squared stone facing +z whose courses run true past corners, openings and joins."""
    first = math.floor((y0 - FOOT) / band + 1e-6); n = max(1, round((x1 - x0) / cell))
    for k in range(first, math.ceil((y1 - FOOT) / band - 1e-6)):
        base = FOOT + k * band; low, high = max(y0, base), min(y1, base + band); shift = u + (k * 1.7) % 4.6
        for i in range(n):
            a, c = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; q = [(a, low), (c, low), (c, high), (a, high)]
            b.face([(x, y, z) for x, y in q], [b.uv('stone', shift + x, (y - base) / band) for x, y in q], colour, out=(0, 0, 1))

HALF, TALL = .75, 2.2              # every doorway's half width and height
IN, OUT = .17, .075                # wall faces, in and out from the shell line
PALE_STONE = tint(0xf2ead8)

def stone_wall(b, length, openings, H, plain=False, colour=WHITE, lining=None):
    """A storey of squared stone outside, limewash within."""
    half = length / 2; u = length * 1.7; edges = sorted({-half, half} | {v for c, w, _, _ in openings for v in (c - w / 2, c + w / 2)}); cell = 3 if plain else .85
    for a, c in zip(edges, edges[1:]):
        hole = next((o for o in openings if abs((a + c) / 2 - o[0]) < o[1] / 2), None)
        for low, high in (((FOOT, H),) if not hole else ((FOOT, hole[2]), (hole[3], H))):
            if high - low > .02 and not (hole and hole[2] == 0 and low < 0): masonry(b, a - (OUT if plain and a == -half else 0), c + (OUT if plain and c == half else 0), low, high, OUT, u, cell, colour)
        for low, high in (((0, H),) if not hole else ((0, hole[2]), (hole[3], H))):
            if high - low > .02 and not plain: b.panel((c, low, -IN), (a - c, 0, 0), (0, high - low, 0), 'plaster', lining or LIME, cell=.8)
    for c, w, foot, head in openings:
        for s in (-1, 1): b.panel((c + s * w / 2, foot, -IN), (0, 0, IN + OUT), (0, head - foot, 0), 'stone', PALE_STONE, (-s, 0, 0), cell=1)
        b.panel((c - w / 2, head, -IN), (w, 0, 0), (0, 0, IN + OUT), 'plank', DARK, (0, -1, 0), cell=2)
        if foot: b.panel((c - w / 2, foot, -IN), (w, 0, 0), (0, 0, IN + OUT), 'plank', PALE, (0, 1, 0), cell=2)

def fittings(b, openings, bars=None):
    """Lintels, sills and glazing bars, and the door's frame and step."""
    for c, w, foot, head in openings:
        if foot:
            b.beam((c - w / 2 - .20, head + .10, OUT - .02), (c + w / 2 + .20, head + .10, OUT - .02), .16, .22, chamfer=.025)
            b.box((c, foot - .05, OUT + .02), (w + .30, .13, .22), 'ashlar', PALE_STONE, skip=('-z',))
            n = 2 if w < 1.2 else 4
            for i in range(1, n): b.beam((c - w / 2 + w * i / n, foot, -.02), (c - w / 2 + w * i / n, head, -.02), .06, .07, bars, chamfer=0, ends=False)
            b.beam((c - w / 2, head - .42, -.02), (c + w / 2, head - .42, -.02), .05, .06, bars, chamfer=0, ends=False)
        else:
            for s in (-1, 1): b.beam((c + s * (HALF + .10), FOOT, .08), (c + s * (HALF + .10), TALL + .04, .08), .20, .26, up=(0, 0, 1), chamfer=.03, skip=('-u',), ends=False)
            b.beam((c - HALF - .34, TALL + .14, .09), (c + HALF + .34, TALL + .14, .09), .30, .22, chamfer=.035)
            b.box((c, -.03, .20), (HALF * 2 + .1, .19, .50), 'stone', skip=('-y', '-z'))

def quoins(b, X, Z, count=9, colour=None):
    """Long and short dressed stones at the four corners."""
    for sx in (-1, 1):
        for sz in (-1, 1):
            y = FOOT
            for i in range(count):
                h = .36 + (.02 if i % 2 else -.02); k = .46 if i % 2 else .25; b.stone((sx * (X - k / 2 + .10), y + h / 2, sz * (Z - (.71 - k) / 2 + .10)), (k, h - .012, .71 - k), course=i % 3, rough=.007, colour=colour or PALE_STONE); y += h

def pennants(b, start, end, n, colours, sag):
    """Little flags on a line, one colour from each household that laid a piece."""
    top, end = Vector(start), Vector(end); line = [top.lerp(end, i / n) - Vector((0, sag * math.sin(math.pi * i / n), 0)) for i in range(n + 1)]
    for i, (p, q) in enumerate(zip(line, line[1:])):
        b.beam(p, q, .014, .014, 'cloth', HONEY, chamfer=0, ends=False)
        u, v = p.lerp(q, .16), p.lerp(q, .84); tip = p.lerp(q, .5) - Vector((0, .27, -.03 - .03 * (i % 2))); paint = colours[i % len(colours)]
        for way in (1, -1): b.face([u, v, tip], [b.uv('cloth', 0, 1), b.uv('cloth', .25, 1), b.uv('cloth', .12, 0)], paint, out=(0, .1, way))

def slab(b, at, turn, colour, edge, strip='tile'):
    """A piece of roof that came down whole, boards and all."""
    with b.frame(at, turn):
        b.box((0, -.05, 0), (.95, .045, 1.05), 'plank', SOOT)
        for q in range(3):
            for s in (0, 1):
                if q == 2 and s: continue
                x = .50 - q * .31; pts = [(x, .055, -.55 + s * .55), (x, .055, s * .55), (x - .42, .02, s * .55), (x - .42, .02, -.55 + s * .55)]; b.face(pts, [b.uv(strip, p[2], 0 if i < 2 else 1) for i, p in enumerate(pts)], colour, out=(0, 1, 0)); b.face([(x, .055, -.55 + s * .55), (x, .055, s * .55), (x, 0, s * .55), (x, 0, -.55 + s * .55)], [b.uv(strip, 0, .1)] * 4, edge, out=(1, 0, 0))

def lost_tile(b, at, colour, under):
    with b.frame(at, (b.j(1), b.j(3), b.j(1))):
        k = b.rng.randrange(16) * 64 / PER_TILE; pts = [(-.14, 0, .2), (.14, 0, .2), (.14, 0, -.2), (-.14, 0, -.2)]; uvs = [b.uv('tile', k, .12), b.uv('tile', k + .27, .12), b.uv('tile', k + .27, 1), b.uv('tile', k, 1)]
        b.face([(x, .018, z) for x, _, z in pts], uvs, colour, out=(0, 1, 0)); b.face([(x, -.018, z) for x, _, z in pts], uvs, under, out=(0, -1, 0))
        for p, q in zip(pts, pts[1:] + pts[:1]): b.face([(p[0], -.018, p[2]), (q[0], -.018, q[2]), (q[0], .018, q[2]), (p[0], .018, p[2])], [b.uv('tile', k, .5)] * 4, colour, out=((p[0] + q[0]), 0, (p[2] + q[2])))

def broken_far(b, length, openings, height, plinth=.74, skin=('plaster', tint(0xb9ae9b))):
    """The same ruined wall from across town."""
    n = 12; xs = [-length / 2 + length * i / n for i in range(n + 1)]
    for a, c in zip(xs, xs[1:]):
        hole = next((o for o in openings if abs((a + c) / 2 - o[0]) < o[1] / 2), None); h0, h1 = height(a), height(c)
        if hole and hole[2] == 0: continue
        if hole: h0, h1 = min(h0, hole[2]), min(h1, hole[2])
        for z, way in ((.03, 1), (-.24, -1)): b.face([(a, 0, z), (c, 0, z), (c, h1, z), (a, h0, z)], [b.uv(skin[0], a, 0), b.uv(skin[0], c, 0), b.uv(skin[0], c, min(1, h1 / 2)), b.uv(skin[0], a, min(1, h0 / 2))], skin[1], out=(0, 0, way))
        b.face([(a, h0, .03), (c, h1, .03), (c, h1, -.24), (a, h0, -.24)], [b.uv('stone', 0, .5)] * 4, ASH, out=(0, 1, 0))
        b.panel((a, FOOT, .09), (c - a, 0, 0), (0, min(plinth, h0, h1) - FOOT, 0), 'stone', out=(0, 0, 1), cell=9)

def weather(p, n):
    """Splash and moss at the foot, damp under the eaves."""
    foot = max(0, 1 - max(0, p.y) / .55); wash = .5 + .5 * math.sin(p.x * 2.3 + p.z * 3.1) * math.sin(p.z * 1.7 - p.x * 1.1 + p.y)
    k = 1 - .34 * foot * foot; return (k * (1 - .05 * wash), k * (1 - .02 * wash), k * (1 - .10 * wash - .10 * foot))

def burnt(p, n, low=1.0, high=3.0):
    k = weather(p, n); up = max(0, min(1, (p.y - low) / (high - low))); lick = .5 + .5 * math.sin(p.x * 3.7 + p.z * 2.9 + math.sin(p.x * 1.3) * 2); s = 1 - .58 * up * lick; ash = 1.06 if n.y > .7 else 1.
    return tuple(min(1, v * s * ash) for v in k)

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

def grounded(piece, keep_out):
    """Whether a fallen piece lies on something the player will see, not on a box that only kept the way clear."""
    points = [v for f in piece.faces for v in f[0]]; mid = sum(points, Vector()) / len(points); low = min(v.y for v in points)
    return not any(abs(mid.x - at[0]) < size[0] / 2 + .2 and abs(mid.z - at[2]) < size[2] / 2 + .2 and low > at[1] + size[1] / 2 - .12 for at, size in keep_out if size[1] > .5)

# --- Shade, paint and export --------------------------------------------------
def mesh_of(name, build, rays=56, reach=1.5, grime=None):
    """Weld one build into a mesh, with soft shade and dirt baked into its colours."""
    faces = [f for p in build.pieces for f in p.faces]; tree = BVHTree.FromPolygons([tuple(p) for f in faces for p in f[0]] + [(-30, -.02, -30), (30, -.02, -30), (30, -.02, 30), (-30, -.02, 30)],
        [list(range(s, s + len(f[0]))) for s, f in zip(_starts(faces), faces)] + [[_starts(faces)[-1] + len(faces[-1][0]) + k for k in range(4)]])
    golden = math.pi * (3 - 5 ** .5); dome = [(math.cos(golden * i) * math.sqrt((i + .5) / rays), math.sin(golden * i) * math.sqrt((i + .5) / rays), math.sqrt(1 - (i + .5) / rays)) for i in range(rays)]
    verts, index, polys, corner_uv, corner_colour, shade_at, seen = [], {}, [], [], [], {}, set()
    normals = {}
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
            s = shade_at[(key, key_n)]; s = build.ambient_floor + (1 - build.ambient_floor) * min(1, s * 1.22) ** 1.1
            tone = Vector((s ** .92, s, s ** 1.06))  # shade falls warm, as light bounced off lime and oak does
            if grime: tone = Vector(a * b for a, b in zip(tone, grime(p, n)))
            if key in build.shading:
                paint, normal = build.shading[key]
                tone = Vector(a * b for a, b in zip(tone, paint))
                if normal is not None: normals[index[slot]] = normal
            corner_colour.append(tuple(max(0, min(1, a * b)) for a, b in zip(colour, tone)) + (1,)); corner_uv.append(uv)
        polys.append(poly)
    data = bpy.data.meshes.new(name); data.from_pydata(verts, [], polys); data.polygons.foreach_set('use_smooth', [True] * len(polys))
    layer = data.uv_layers.new(name='uv'); layer.uv.foreach_set('vector', [v for uv in corner_uv for v in uv])
    paint = data.color_attributes.new('shade', 'BYTE_COLOR', 'CORNER'); paint.data.foreach_set('color', [v for c in corner_colour for v in c]); data.color_attributes.active_color = paint
    if data.validate(): raise RuntimeError(f'{name} has broken faces')  # exporting them crashes Blender
    data.set_sharp_from_angle(angle=math.radians(52)); o = bpy.data.objects.new(name, data); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; weigh = o.modifiers.new('weigh', 'WEIGHTED_NORMAL'); weigh.keep_sharp = True; weigh.weight = 80
    if normals:
        bpy.ops.object.modifier_apply(modifier=weigh.name)
        data.normals_split_custom_set([normals.get(loop.vertex_index, cn.vector.copy())
                                       for loop, cn in zip(data.loops, data.corner_normals)])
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
    # Never serve an intermediate, unpacked GLB if validation fails.
    # Stage beside the destination so the file inherits the same Windows
    # access rules as the other public assets, even under another account.
    fd, staged = tempfile.mkstemp(dir=os.path.dirname(out), prefix='.' + name + '-', suffix='.glb')
    os.close(fd)
    try:
        bpy.ops.export_scene.gltf(filepath=staged, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_animations=False, export_skins=False, export_tangents=False, export_cameras=False, export_lights=False,
            export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT')
        pack(staged)
        os.replace(staged, out)
    finally:
        if os.path.exists(staged):
            os.unlink(staged)
    print('WROTE', out, os.path.getsize(out), 'bytes')

def _pack_repeat_uv(j, prim, views):
    """Move UV islands by whole repeats of the sheet. If a strip runs too
    far, allow a seam at an existing edge. Each triangle moves as one unit.
    The worst error is under .024 texel (1536 / (2 * 32767)).
    """
    import numpy as np
    uv = j['accessors'][prim['attributes']['TEXCOORD_0']]
    index = j['accessors'][prim['indices']]
    points = np.frombuffer(views[uv['bufferView']], '<f4').reshape(-1, 2).copy()
    faces = np.frombuffer(views[index['bufferView']], {5123: '<u2', 5125: '<u4'}[index['componentType']])
    parent = list(range(len(points)))
    def root(i):
        while i != parent[i]:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for a, b, c in faces.reshape(-1, 3).tolist():
        parent[root(a)] = parent[root(b)] = root(c)
    islands = {}
    for i in range(len(points)):
        islands.setdefault(root(i), []).append(i)
    long = np.zeros(len(points), dtype=bool)
    for ids in islands.values():
        u = points[ids, 0]
        step = round(float((u.min() + u.max()) * .5))
        if u.min() - step < -1 or u.max() - step > 1:
            long[ids] = True
        else:
            points[ids, 0] -= step
    if long.any():
        # Only split shared points that actually require two different shifts.
        updated, shifts, copies = faces.copy(), {}, []
        for t in np.flatnonzero(long[faces[::3]]):
            tri = faces[t*3:t*3+3]
            u = points[tri, 0]
            step = round(float((u.min() + u.max()) * .5))
            if u.min() - step < -1 or u.max() - step > 1:
                return
            for k, i in enumerate(tri.tolist()):
                shifts.setdefault(i, {})
                if step not in shifts[i]:
                    if shifts[i]:
                        shifts[i][step] = len(points) + len(copies)
                        copies.append(i)
                    else:
                        shifts[i][step] = i
                target = shifts[i][step]
                if target >= np.iinfo(faces.dtype).max:
                    return
                updated[t*3+k] = target
        # An extra packed vertex costs at most 24 bytes. Keep most of the
        # four-byte saving even on a mesh with many long strips.
        if len(copies) * 12 > len(points):
            return
        source = np.r_[np.arange(len(points)), np.array(copies, dtype=int)]
        points = points[source]
        for choices in shifts.values():
            for step, target in choices.items():
                points[target, 0] -= step
        if np.abs(points).max() > 1:
            return
        assert np.array_equal(source[updated], faces)
        for a in prim['attributes'].values():
            attr = j['accessors'][a]
            slot = attr['bufferView']
            columns = np.frombuffer(views[slot], 'u1').reshape(attr['count'], -1)
            views[slot] = columns[source].tobytes()
            attr['count'] = len(source)
        views[index['bufferView']] = updated.tobytes()
    if np.abs(points).max() > 1:
        return
    packed = np.rint(points * 32767).astype('<i2')
    assert np.abs(packed / 32767. - points).max() * TALLNESS < .024
    views[uv['bufferView']] = packed.tobytes()
    uv.update(componentType=5122, normalized=True)


def _compact_paint(j, prim, views):
    """Save four bytes per point for long beams that need full UVs. Keep
    Blender's linear 16-bit paint if dark tones would lose too much detail."""
    import numpy as np
    attr = j['accessors'][prim['attributes']['COLOR_0']]
    if attr['componentType'] != 5123 or attr['type'] != 'VEC4' or not attr.get('normalized'):
        return
    linear = np.frombuffer(views[attr['bufferView']], '<u2').reshape(-1, 4) / 65535.
    small = np.rint(linear * 255).astype('u1')
    def srgb(x):
        return np.where(x < .0031308, 12.92*x, 1.055*x**(1/2.4) - .055)
    error = 255 * np.abs(srgb(linear[:, :3]) - srgb(small[:, :3] / 255.))
    if error.max() > 5 or np.percentile(error, 99) > 2 or np.any(linear[:, 3] != 1):
        return
    views[attr['bufferView']] = small.tobytes()
    attr.update(componentType=5121)


def _weld(j, prim, views):
    """Blender splits points along hard normals. After packing, some corners
    match again. Share them only when every byte of every attribute matches."""
    import numpy as np
    attrs = [j['accessors'][a] for a in prim['attributes'].values()]
    count = attrs[0]['count']
    columns = [np.frombuffer(views[a['bufferView']], 'u1').reshape(count, -1) for a in attrs]
    rows = np.column_stack(columns)
    _, first, remap = np.unique(rows.view('V' + str(rows.shape[1])).flatten(), return_index=True, return_inverse=True)
    if len(first) == count:
        return
    order = np.argsort(first)
    index = j['accessors'][prim['indices']]
    indices = np.frombuffer(views[index['bufferView']], {5123: '<u2', 5125: '<u4'}[index['componentType']])
    compact = np.argsort(order)[remap[indices]].astype(indices.dtype)
    assert np.array_equal(first[order][compact], first[remap[indices]])
    views[index['bufferView']] = compact.tobytes()
    for attr, data in zip(attrs, columns):
        views[attr['bufferView']] = data[first[order]].tobytes()
        attr['count'] = len(first)


def pack(path):
    """Positions and repeatable UVs to 16 bits and normals to 8. Three.js reads them as they are."""
    import numpy as np
    with open(path, 'rb') as f: raw = f.read()
    n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + n]); data = raw[28 + n:]; views = [data[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in j['bufferViews']]
    for node in j['nodes']:
        for prim in j['meshes'][node['mesh']]['primitives']:
            _pack_repeat_uv(j, prim, views)
            if j['accessors'][prim['attributes']['TEXCOORD_0']]['componentType'] == 5126:
                _compact_paint(j, prim, views)
            at, way = (j['accessors'][prim['attributes'][key]] for key in ('POSITION', 'NORMAL')); p, q = (np.frombuffer(views[a['bufferView']], '<f4').reshape(-1, 3) for a in (at, way))
            size = float(np.abs(p).max()); whole = np.zeros((len(p), 4), '<i2'); whole[:, :3] = np.round(p / size * 32767); small = np.zeros((len(q), 4), 'i1'); small[:, :3] = np.round(q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-6) * 127)
            node['scale'] = [size] * 3; views[at['bufferView']], views[way['bufferView']] = whole.tobytes(), small.tobytes(); j['bufferViews'][at['bufferView']]['byteStride'], j['bufferViews'][way['bufferView']]['byteStride'] = 8, 4
            at.update(componentType=5122, normalized=True, min=whole[:, :3].min(0).tolist(), max=whole[:, :3].max(0).tolist()); way.update(componentType=5120, normalized=True)
            _weld(j, prim, views)
    out = b''
    for view, piece in zip(j['bufferViews'], views): view['byteOffset'], view['byteLength'] = len(out), len(piece); out += piece + b'\0' * (-len(piece) % 4)
    j['buffers'] = [{'byteLength': len(out)}]; j['extensionsUsed'] = j['extensionsRequired'] = ['KHR_mesh_quantization']; text = json.dumps(j, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(out)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(out), 0x004E4942) + out)
