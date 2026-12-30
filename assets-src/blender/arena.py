"""Builds the Elaris Arena, Kael's ring: a low rampart of stone and boards round an oval of sand, a
tournament tent on benches at each corner (red to one side, blue to the other), and a gate under
the skull of the first beast ever beaten here. It has no walls or roof, so it brings its own floor.

    blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/arena.py -- tmp/arena
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *

bpy.ops.wm.read_factory_settings(use_empty=True)
RX, RZ = 6.0, 3.7                  # the oval the game collides with; everything outside it is solid ground
X, Z, CX, CZ = 6.42, 3.86, 4.95, 2.62  # the rampart's outside: a rectangle whose corners are cut from (CX, Z) to (X, CZ)
DOOR, SAND = .5, .08               # the gate's middle, the floor's height
FOOTING, CROWN, RAIL = .52, 1.02, 1.36
SKULL_AT = (DOOR, 3.62, Z - .02)
STONE, TRIM = tint(0xe9e4d8), tint(0xe6ebf0)
RED, BLUE, CREAM, GOLD = tint(0xd8503c), tint(0x4f86b8), tint(0xfff2d8), tint(0xffd98a)
GRIT, PITCH = tint(0xf0c890), tint(0x24262a)
BONE, HORN, TIP = tint(0xfff1d2), tint(0xb59a78), tint(0x4a3c34)

def out_at(t):
    """Where a line from the middle leaves the rampart."""
    c, s = abs(math.cos(t)), abs(math.sin(t)); k = min(X / max(c, 1e-6), Z / max(s, 1e-6)); a, d = Z - CZ, X - CX
    return min(k, (a * CX + d * Z) / (a * c + d * s))
def in_at(t): return 1 / math.hypot(math.cos(t) / RX, math.sin(t) / RZ)
def spot(t, r, y): return Vector((math.cos(t) * r, y, math.sin(t) * r))
GATE = [math.atan2(Z, DOOR + s * .98) for s in (1, -1)]  # the ring runs from the second right round to the first
def cuts(n):
    start, end = GATE[1], GATE[0] + math.tau; corners = [math.atan2(sz * v, sx * u) for sx in (1, -1) for sz in (1, -1) for u, v in ((CX, Z), (X, CZ))]
    marks = sorted([start + (end - start) * i / n for i in range(n + 1)] + [t + math.tau * k for t in corners for k in (0, 1, 2) if start < t + math.tau * k < end]); keep = [marks[0]]
    for t in marks[1:]:
        if t - keep[-1] > .06: keep.append(t)
        elif any(abs((t - c + math.pi) % math.tau - math.pi) < 1e-6 for c in corners): keep[-1] = t
    keep[-1] = end; return keep

# --- The ring ------------------------------------------------------------------
def scuffed(p, n):
    """Paint for `mesh_of`: sand trodden dark round the trial ring, and along the way in from the gate."""
    if n.y < .9 or abs(p.y - SAND) > .004: return 1.
    ring = math.exp(-((math.hypot(p.x / 2.5, p.z / 1.75) - 1) / .28) ** 2); way = math.exp(-((p.x - DOOR) / .8) ** 2) * max(0, min(1, p.z / 2)); return 1 - .30 * max(ring, way) - .05 * math.sin(p.x * 5.1 + p.z * 3.7)

def floor(b, rows=10, cols=12, plain=False, ruined=False):
    """Raked sand; `scuffed` treads it."""
    rx, rz = RX + .06, RZ + .06
    paint = tuple(v * (.62 if ruined else 1) for v in GRIT)
    for r in range(rows):
        z0, z1 = -rz + 2 * rz * r / rows, -rz + 2 * rz * (r + 1) / rows; w0, w1 = (rx * math.sqrt(max(0, 1 - (z / rz) ** 2)) for z in (z0, z1))
        for c in range(cols):
            u, v = c / cols * 2 - 1, (c + 1) / cols * 2 - 1; q = [(u * w0, z0), (v * w0, z0), (v * w1, z1), (u * w1, z1)]; flip = r % 2
            b.face([(x, SAND, z) for x, z in q], [b.uv('plaster', x * .9, abs(flip - (z - z0) / (z1 - z0))) for x, z in q], paint, True, (0, 1, 0))
    if plain: return
    dark = lambda c: tuple(v * (.55 if ruined else 1) for v in c); n = 28
    for i in range(n):  # the trial ring: dressed stone let into the sand, a brass line round it
        a, c = math.tau * i / n, math.tau * (i + 1) / n
        for r0, r1, strip, colour, y in ((1.42, 1.66, 'ashlar', dark(STONE), .010), (1.52, 1.56, 'brass', dark(WHITE), .016)):
            quad(b, [(math.cos(p) * r, SAND + y, math.sin(p) * r) for p, r in ((a, r0), (c, r0), (c, r1), (a, r1))], strip, colour, (0, 1, 0), ((i * .35, .1), (i * .35 + .35, .1), (i * .35 + .35, .9), (i * .35, .9)))
    for s, colour in ((1, RED), (-1, BLUE)):  # where each side starts
        x = s * 2.45; quad(b, [(x - .16, SAND + .012, -.62), (x + .16, SAND + .012, -.62), (x + .16, SAND + .012, .62), (x - .16, SAND + .012, .62)], 'ashlar', dark(STONE), (0, 1, 0), ((0, .1), (0, .9), (1.2, .9), (1.2, .1)))
        quad(b, [(x - .07, SAND + .018, -.52), (x + .07, SAND + .018, -.52), (x + .07, SAND + .018, .52), (x - .07, SAND + .018, .52)], 'cloth', dark(colour), (0, 1, 0), ((0, .1), (0, .9), (1, .9), (1, .1)))

def boards(b, p, q, y0, y1, out, colour, seed):
    """Upright boards between two points on the ground plan."""
    if y1 - y0 < .03: return
    quad(b, [(p.x, y0, p.z), (q.x, y0, q.z), (q.x, y1, q.z), (p.x, y1, p.z)], 'plank', colour, out, ((seed, .02), (seed, .98), (seed + y1 - y0, .98), (seed + y1 - y0, .02)))

def edges(b, colour, plain=False, top=None):
    """A block and a post where the outside turns a corner."""
    for i, (x, z) in enumerate((sx * u, sz * v) for sx in (1, -1) for sz in (1, -1) for u, v in ((CX, Z), (X, CZ))):
        with b.frame((x, 0, z), (0, math.atan2(x, z * 2.4), 0)):
            b.box((0, (FOOT + FOOTING) / 2 + .01, 0), (.34, FOOTING - FOOT + .05, .30), 'ashlar', colour, skip=('-y', '-z') if not plain else ('-y', '-z', '+y'))
            if not plain and top: b.box((0, (FOOTING + top) / 2, -.02), (.17, top - FOOTING + .06, .20), 'oak2', PALE, skip=('-y', '-z'))

def rampart(b, n=34, plain=False):
    """A stone footing, a boarded wall on it, and a deck wide enough at the corners for benches."""
    marks = cuts(n); run = 0.
    for i, (a, c) in enumerate(zip(marks, marks[1:])):
        mid = (a + c) / 2; way = spot(mid, 1, 0); (p0, p1), (q0, q1) = ([spot(t, r(t), 0) for t in (a, c)] for r in (in_at, out_at)); long = (q1 - q0).length; board = tuple(v * (1 + b.j(.10)) for v in HONEY)
        for u, v, foot, face, k in ((p0, p1, SAND, -way, (p1 - p0).length), (q0, q1, FOOT, way, long)):
            out = Vector((v.z - u.z, 0, u.x - v.x)); out = out if out.dot(face) > 0 else -out; out.normalize(); lip = out * .07
            quad(b, [(e.x + lip.x, y, e.z + lip.z) for e, y in ((u, foot), (v, foot), (v, FOOTING), (u, FOOTING))], 'stone', STONE, out, ((run, .03), (run + k, .03), (run + k, .78), (run, .78)))
            boards(b, u, v, FOOTING, CROWN - .06, out, board, i * .37)
            if not plain:
                quad(b, [(u.x, FOOTING, u.z), (v.x, FOOTING, v.z), (v.x + lip.x, FOOTING, v.z + lip.z), (u.x + lip.x, FOOTING, u.z + lip.z)], 'ashlar', STONE, (0, 1, 0), ((0, .4), (k, .4), (k, .6), (0, .6)))
                e = out * .06; quad(b, [(u.x + e.x, CROWN - .10, u.z + e.z), (v.x + e.x, CROWN - .10, v.z + e.z), (v.x + e.x, CROWN + .02, v.z + e.z), (u.x + e.x, CROWN + .02, u.z + e.z)], 'oak', PALE, out, ((run, .1), (run + k, .1), (run + k, .9), (run, .9)))
        e = .06 if not plain else 0; pts = [spot(a, in_at(a) - e, CROWN + .02), spot(c, in_at(c) - e, CROWN + .02), spot(c, out_at(c) + e, CROWN + .02), spot(a, out_at(a) + e, CROWN + .02)]
        b.face(pts, [b.uv('plank', p.x * .9 + (p.z if abs(p.x) > 6 else 0), max(0, min(1, (p.z - min(k.z for k in pts)) / .9))) for p in pts], tuple(v * .9 for v in PALE), out=(0, 1, 0)); run += long
    for t in (marks[0], marks[-1]): p, q = spot(t, in_at(t), 0), spot(t, out_at(t), 0); quad(b, [(p.x, SOIL, p.z), (q.x, SOIL, q.z), (q.x, CROWN, q.z), (p.x, CROWN, p.z)], 'stone', STONE, (DOOR - p.x, 0, 0), ((0, 0), (.4, 0), (.4, 1), (0, 1)))
    edges(b, STONE, plain, CROWN + .02)
    if plain: return
    for i, (a, c) in enumerate(zip(marks, marks[1:])):  # the rail the crowd leans on
        p, q = spot(a, in_at(a) + .05, RAIL), spot(c, in_at(c) + .05, RAIL); b.beam(p, q, .075, .085, 'oak', HONEY, chamfer=0, ends=False)
        if i % 2 == 0 and 0 < i: b.beam(p - Vector((0, RAIL - .56, 0)), p + Vector((0, .10, 0)), .13, .13, 'oak2', PALE, chamfer=0, up=(math.cos(a), 0, math.sin(a)), skip=()); b.turned((p.x, RAIL + .10, p.z), [(.10, 0), (0, .09)], 'iron', 4, caps=False)

# --- Corners -------------------------------------------------------------------
def corner(b, sx, sz):
    """A frame on the deck with +z facing out through the cut corner, its middle at the outer edge."""
    mx, mz = (CX + X) / 2, (CZ + Z) / 2; return b.frame((sx * mx, CROWN + .02, sz * mz), (0, math.atan2(sx * (Z - CZ), sz * (X - CX)), 0))

def canopy(b, paints, half=(1.02, .80), eave=2.02, top=3.42, at=(0, 0, -.72), stripes=4, plain=False, dull=1.):
    """A striped tent top, hollow-cheeked, with a scalloped edge."""
    hx, hz = half; ring = []; corners = [(-hx, hz), (hx, hz), (hx, -hz), (-hx, -hz)]
    for (x0, z0), (x1, z1) in zip(corners, corners[1:] + corners[:1]): ring += [(x0 + (x1 - x0) * i / stripes, z0 + (z1 - z0) * i / stripes) for i in range(stripes)]
    n = len(ring)
    with b.frame(at):
        for i in range(n):
            p, q = ring[i], ring[(i + 1) % n]; paint = tuple(v * dull for v in paints[i % 2]); mid = ((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2); out = (mid[0], .8, mid[2]); m, h = .40, eave + (top - eave) * .42
            low, high = [(p[0], eave, p[1]), (q[0], eave, q[1])], [(q[0] * m, h, q[1] * m), (p[0] * m, h, p[1] * m)]; tip = (0, top, 0)
            shapes = [(low + high, ((0, .05), (.25, .05), (.18, .6), (.07, .6))), ([high[1], high[0], tip], ((.07, .6), (.18, .6), (.12, .95)))] if not plain else [(low + [tip], ((0, .05), (.25, .05), (.12, .95)))]
            for pts, uvs in shapes:
                b.face(pts, [b.uv('cloth', u + i * .25, v) for u, v in uvs], paint, True, out)
                if not plain: b.face([(v[0] * .985, v[1] - .012, v[2] * .985) for v in pts], [b.uv('cloth', u + i * .25, v) for u, v in uvs], tuple(v * .66 for v in paint), True, tuple(-v for v in out))
            face = (mid[0] / hx if abs(abs(mid[0]) - hx) < .01 else 0, 0, mid[2] / hz if abs(abs(mid[2]) - hz) < .01 else 0); drop = [(p[0], eave, p[1]), (p[0], eave - .16, p[1]), (mid[0], eave - .30, mid[2]), (q[0], eave - .16, q[1]), (q[0], eave, q[1])]
            if plain: drop = [drop[0], drop[1], drop[3], drop[4]]
            other = tuple(v * dull for v in paints[(i + 1) % 2])
            for way in (1, -1): b.face([(v[0] + face[0] * .006 * way, v[1], v[2] + face[2] * .006 * way) for v in drop], [b.uv('cloth', v[0] + v[2], .5 + v[1] - eave) for v in drop], tuple(v * (1 if way > 0 else .7) for v in other), out=tuple(v * way for v in face))

def streamer(b, x, y, z, colour, long=.78, tall=.34, plain=False):
    """A swallowtail flying from a pole, seen from both sides."""
    rows = 1 if plain else 3; wave = lambda t: math.sin(t * 4.6 + x) * .10 * (.3 + t); at = lambda t, h: (x + .03 + long * t, y - h * tall * (1 - .35 * t) - .10 * t * t, z + wave(t))
    for i in range(rows):
        t, u = i / rows, (i + 1) / rows; pts = [at(t, 0), at(u, 0), at(u, 1), at(t, 1)]
        for way in (1, -1): quad(b, [(p[0], p[1], p[2] + way * .006) for p in pts], 'cloth', tuple(v * (1 if way > 0 else .8) for v in colour), (0, 0, way), ((t, .9), (u, .9), (u, .1), (t, .1)), True)

def stand(b, sx, sz, plain=False):
    """Two rows of benches under a tent, their backs to the street."""
    mine = RED if sx > 0 else BLUE
    with corner(b, sx, sz):
        if plain:
            b.panel((-.90, 0, .0), (1.8, 0, 0), (0, 1.25, 0), 'plank', HONEY, (0, 0, 1), cell=9); b.panel((.90, 0, -.03), (-1.8, 0, 0), (0, 1.25, 0), 'plank', PALE, (0, 0, -1), cell=9)
            for x in (-.92, .92): b.panel((x - .055, 1.2, -.02), (.11, 0, 0), (0, .85, 0), 'oak', PALE, (0, 0, 1), cell=9); b.panel((x - .055, 1.2, -.02), (.11, 0, 0), (0, .85, 0), 'oak', PALE, (0, 0, -1), cell=9)
            canopy(b, (mine, CREAM), stripes=2, plain=True); return
        for w, front, back, y in ((1.92, -1.08, -.72, .20), (1.80, -.72, -.05, .46)):  # stepped floor, then a bench on each step
            b.box((0, y / 2, (front + back) / 2), (w, y, back - front), 'plank', DARK, skip=('-y', '+z')); z = (front + back) / 2 + .04
            b.box((0, y + .34, z), (w - .10, .06, .26), 'plank', tuple(v * (1 + b.j(.08)) for v in HONEY), skip=())
            for x in (-w / 2 + .18, w / 2 - .18): b.box((x, y + .16, z), (.07, .32, .20), 'plank', DARK, skip=('-y', '+y'))
        for i in range(6): x = -.90 + 1.8 * (i + .5) / 6; b.box((x, .68 + b.j(.02), -.015), (.285, 1.36, .05), 'plank', tuple(v * (1 + b.j(.14)) for v in HONEY), skip=('-y', '-x', '+x') if 0 < i < 5 else ('-y',))
        b.beam((-.96, 1.28, .03), (.96, 1.28, .03), .07, .11, 'oak', PALE, chamfer=0)
        for x in (-.94, .94):
            for z, foot in ((-.03, -.98), (-1.42, 0)): b.beam((x, foot if z > -.1 else -.02, z), (x, 2.08, z), .10, .10, 'oak2', PALE, chamfer=0, ends=False)
        canopy(b, (mine, CREAM)); b.beam((0, 3.32, -.72), (0, 4.14, -.72), .05, .05, 'oak', HONEY, chamfer=0, ends=False); b.turned((0, 4.12, -.72), [(.055, 0), (.055, .07), (0, .13)], 'brass', 6, caps=False)
    m = b.stack[-1]; mx, mz = (CX + X) / 2, (CZ + Z) / 2; a = math.atan2(sx * (Z - CZ), sz * (X - CX)); streamer(b, sx * mx - math.sin(a) * .72, CROWN + 4.08, sz * mz - math.cos(a) * .72, mine)

# --- The gate --------------------------------------------------------------------
def skull(b, at, turn=(0, 0, 0), k=1., plain=False, bone=BONE, horns=(1, 1), sides=6, steps=8):
    """The long face of some great horned thing, looking down +z."""
    with b.frame(at, turn):
        b.stack[-1] = b.stack[-1] @ Matrix.Scale(k, 4)
        # (height, half width, how far forward the face stands, how far back the side goes)
        rows = [(.62, .22, .10, -.18), (.52, .40, .26, -.24), (.30, .47, .36, -.26), (.10, .43, .40, -.24), (-.16, .27, .44, -.16), (-.44, .21, .47, -.10), (-.62, .23, .46, -.06), (-.74, .15, .38, -.02)]
        if plain: rows = [rows[i] for i in (0, 2, 4, 7)]
        shape = lambda r: [(-r[1], r[0], r[3]), (-r[1] * .96, r[0], r[2] * .55), (-r[1] * .42, r[0], r[2]), (r[1] * .42, r[0], r[2]), (r[1] * .96, r[0], r[2] * .55), (r[1], r[0], r[3])]
        for i, (hi, lo) in enumerate(zip(rows, rows[1:])):
            p, q = shape(hi), shape(lo)
            for j in range(5):
                if plain and j in (0, 4): continue
                pts = [q[j], q[j + 1], p[j + 1], p[j]]; mid = sum((Vector(v) for v in pts), Vector()) / 4; b.face(pts, [b.uv('plaster', 5 + v[0] * .6, .5 + v[1] * .5) for v in pts], tuple(v * (1 if j in (1, 2, 3) else .86) for v in bone), True, (mid.x * 1.4, 0, mid.z + .3))
        top = shape(rows[0]); b.face(top, [b.uv('plaster', 5 + v[0], .5 + v[2]) for v in top], bone, out=(0, 1, 0)); low = shape(rows[-1]); b.face(low, [b.uv('plaster', 5 + v[0], .5 + v[2]) for v in low], tuple(v * .6 for v in bone), out=(0, -1, 0))
        back = [shape(r)[0] for r in rows] + [shape(r)[5] for r in rows[::-1]]; b.face(back, [b.uv('plaster', 5 + v[0], .5 + v[1] * .5) for v in back], tuple(v * .5 for v in bone), out=(0, 0, -1))
        for s in (-1, 1):
            eye = [(.13, .20), (.24, .32), (.38, .28), (.41, .13), (.30, .02), (.17, .07)]; deep = lambda x, y: .385 - max(0, x - .18) * .50 + (.012 if not plain else .02); b.face([(s * x, y, deep(x, y)) for x, y in eye], [b.uv('iron', x, .5) for x, _ in eye], PITCH, out=(s * .3, 0, 1))
            if plain: pass
            else:
                brow = [(.08, .27), (.24, .40), (.46, .32)]
                for (x0, y0), (x1, y1) in zip(brow, brow[1:]): b.beam((s * x0, y0, deep(x0, y0) + .01), (s * x1, y1, deep(x1, y1) + .01), .09, .10, 'plaster', bone, chamfer=.03, ends=False)
                nose = [(.03, -.36), (.10, -.42), (.11, -.56), (.04, -.60)]; b.face([(s * x, y, .482) for x, y in nose], [b.uv('iron', x, .5) for x, _ in nose], PITCH, out=(0, 0, 1))
                for i in range(3): b.box((s * (.05 + i * .085), -.76, .37 - i * .06), (.06, .10, .06), 'plaster', tuple(v * .9 for v in bone), skip=('+y', '-z'))
            if not horns[0 if s < 0 else 1]: b.turned((s * .40, .42, -.04), [(.17, 0), (.16, .12)], 'thatch', sides, HORN, (0, 0, s * -1.5)); continue
            path = [Vector((s * v[0], v[1], v[2])) for v in ((.34, .44, -.04), (.64, .47, -.02), (.98, .44, .06), (1.30, .50, .17), (1.52, .70, .27), (1.62, .98, .32), (1.60, 1.28, .29), (1.50, 1.54, .20))]; size = [.185, .175, .155, .135, .110, .082, .050, .008]
            if horns[0 if s < 0 else 1] < 1: path, size = path[:4], size[:4]
            if plain: path, size = path[::2] + path[-1:], size[::2] + size[-1:]
            rings = []; m = 3 if plain else sides
            for i, p in enumerate(path):
                along = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized(); u = along.cross(Vector((0, 0, 1))).normalized(); v = along.cross(u); rings.append([p + (u * math.cos(math.tau * j / m) + v * math.sin(math.tau * j / m)) * size[i] for j in range(m)])
            for i, (r0, r1) in enumerate(zip(rings, rings[1:])):
                t = i / (len(rings) - 1); paint = tuple(a + (c - a) * t ** 1.4 for a, c in zip(HORN, TIP)); centre = (path[i] + path[i + 1]) / 2
                for j in range(m): h = (j + 1) % m; b.face([r0[j], r0[h], r1[h], r1[j]], [b.uv('thatch', j * .1, .1 + .8 * t), b.uv('thatch', j * .1 + .1, .1 + .8 * t), b.uv('thatch', j * .1 + .1, .1 + .8 * (t + .14)), b.uv('thatch', j * .1, .1 + .8 * (t + .14))], paint, True, ('from', centre))
            if horns[0 if s < 0 else 1] < 1: b.face(rings[-1], [b.uv('end', .1 + .05 * j, .5) for j in range(m)], BONE, out=path[-1] - path[-2])

def pylon(b, s, top=3.02, plain=False, stone=STONE, wood=PALE, crowned=True):
    """One side of the gate: squared stone to the waist, a banded timber above."""
    x, z = DOOR + s * 1.18, Z - .06
    if plain: b.box((x, (SOIL + 1.2) / 2, z), (.56, 1.2 - SOIL, .60), 'skin', tuple(v * .5 for v in stone), skip=('-y', '+y')); b.box((x, (top + 1.2) / 2, z), (.36, top - 1.2, .36), 'oak', wood, chamfer=0); return
    y = SOIL
    for i in range(4): h = .32; b.stone((x + b.j(.012), y + h / 2, z + b.j(.012)), (.62 - i * .03, h - .012, .64 - i * .03), course=i % 3, rough=.010, colour=stone); y += h
    b.box((x, y + .04, z), (.62, .09, .64), 'ashlar', TRIM, skip=('-y',)); b.beam((x, y + .08, z), (x, top, z), .36, .36, 'oak2', wood, chamfer=.04, up=(0, 0, 1), skip=(), ends=not crowned)
    for h in (y + .30, top - .22):
        if h < top - .05: b.box((x, h, z), (.40, .10, .40), 'iron', skip=('-y', '+y'))
    if crowned: b.box((x, top + .03, z), (.54, .09, .54), 'ashlar', TRIM)

def step(b, colour): b.box((DOOR, SAND - .10, Z - .12), (1.86, .21, .52), 'stone', colour, skip=('-y', '-z'))

def gate(b, plain=False):
    step(b, STONE)
    for s in (-1, 1): pylon(b, s, plain=plain)
    z = Z - .06; y = 2.62
    b.box((DOOR, y, z), (2.36, .78, .16), 'plank', DARK, skip=()) if plain else b.beam((DOOR - 1.05, 2.98, z), (DOOR + 1.05, 2.98, z), .24, .28, 'oak', PALE, chamfer=.03, ends=False)
    if plain: skull(b, SKULL_AT, k=1.04, plain=True); return
    for i in range(4): b.box((DOOR, 2.36 + i * .165, z), (2.0, .155, .07), 'plank', tuple(v * (1 + b.j(.10)) for v in DARK), skip=('-x', '+x'))
    b.beam((DOOR - 1.05, 2.27, z), (DOOR + 1.05, 2.27, z), .16, .12, 'oak', PALE, chamfer=0, ends=False)
    skull(b, SKULL_AT, k=1.04)
    for s in (-1, 1):
        with b.frame((DOOR + s * 1.18, 3.10, z)): basket(b)

def banner(b, x, z, colour, plain=False, base=CROWN, y0=1.72, y1=3.72, w=.72, turn=0.):
    """A long house banner off a crossbar, crossed blades in gold on it."""
    with b.frame((x, 0, z), (0, turn, 0)):
        b.beam((0, base - .3, 0), (0, y1 + .22, 0), .085, .085, 'oak', HONEY, chamfer=0, ends=False)
        if not plain: b.turned((0, y1 + .20, 0), [(.05, 0), (.085, .08), (0, .22)], 'brass', 6, caps=False); b.beam((-w / 2 - .08, y1, .07), (w / 2 + .08, y1, .07), .05, .05, 'oak', HONEY, chamfer=0)
        rows = [(y1 - .02, .09), (y1 - .7, .13), (y0 + .5, .07), (y0 + .22, .12)]; rows = rows if not plain else [rows[0], rows[-1]]
        for (a, d0), (c, d1) in zip(rows, rows[1:]):
            for way in (1, -1): quad(b, [(-w / 2, c, d1 + way * .006), (w / 2, c, d1 + way * .006), (w / 2, a, d0 + way * .006), (-w / 2, a, d0 + way * .006)], 'cloth', tuple(v * (1 if way > 0 else .72) for v in colour), (0, 0, way), ((0, .1), (w, .1), (w, .9), (0, .9)), True)
        a, d = rows[-1]
        for way in (1, -1):
            for x0, x1, tip in ((-w / 2, 0, -w / 4), (0, w / 2, w / 4)): b.face([(x0, a, d + way * .006), (x1, a, d + way * .006), (tip, y0, d + way * .006)], [b.uv('cloth', x0, .9), b.uv('cloth', x1, .9), b.uv('cloth', tip, .1)], tuple(v * (1 if way > 0 else .72) for v in colour), out=(0, 0, way))
        if plain: return
        mid = (y0 + y1) / 2 + .26
        for s in (-1, 1):  # two blades, each a long diamond with a short guard
            with b.frame((0, mid, .150 + s * .004), (0, 0, s * .68)):
                b.face([(-.035, -.20, 0), (.035, -.20, 0), (.035, .26, 0), (0, .40, 0), (-.035, .26, 0)], [b.uv('cloth', .1, .5)] * 5, CREAM, out=(0, 0, 1)); b.face([(-.12, -.24, .002), (.12, -.24, .002), (.12, -.18, .002), (-.12, -.18, .002)], [b.uv('cloth', .1, .5)] * 4, GOLD, out=(0, 0, 1)); b.face([(-.025, -.38, .002), (.025, -.38, .002), (.025, -.24, .002), (-.025, -.24, .002)], [b.uv('cloth', .1, .5)] * 4, GOLD, out=(0, 0, 1))

def gong(b, at, turn=0.):
    """Struck to open a trial."""
    with b.frame(at, (0, turn, 0)):
        for s in (-1, 1): b.beam((s * .52, SOIL, 0), (s * .46, 1.66, 0), .09, .10, 'oak2', PALE, chamfer=0); b.beam((s * .54, SOIL + .04, -.24), (s * .54, SOIL + .04, .24), .10, .09, 'oak', PALE, chamfer=0)
        b.beam((-.60, 1.62, 0), (.60, 1.62, 0), .10, .11, 'oak', PALE, chamfer=0)
        for s in (-1, 1): b.beam((s * .20, 1.60, 0), (s * .20, 1.24, 0), .016, .016, 'iron', chamfer=0, ends=False)
        b.turned((0, .92, 0), [(.40, -.035), (.42, .02), (.36, .045), (.16, .035), (.12, .075), (0, .085)], 'skin', 14, tint(0xe0a94a), (math.pi / 2, 0, 0)); b.turned((0, .92, 0), [(0, -.034), (.40, -.035)], 'skin', 10, tint(0xa67c38), (math.pi / 2, 0, 0), caps=False)

def tally(b, x, z):
    """The season's wins, chalked up for both sides."""
    with b.frame((x, 0, z)):
        for s in (-1, 1): b.beam((s * .48, SOIL, 0), (s * .48, 1.86, 0), .09, .09, 'oak2', PALE, chamfer=0)
        b.box((0, 1.28, .02), (1.02, .96, .06), 'plank', tint(0x4e5a52)); b.box((0, 1.82, .03), (1.20, .08, .16), 'oak', PALE)
        for s, colour, wins in ((-1, RED, 7), (1, BLUE, 5)):
            quad(b, [(s * .24 - .16, 1.55, .056), (s * .24 + .16, 1.55, .056), (s * .24 + .16, 1.66, .056), (s * .24 - .16, 1.66, .056)], 'cloth', colour, (0, 0, 1))
            for i in range(wins): row, col = divmod(i, 5); u = s * .24 - .15 + col * .075; y = 1.24 - row * .30; quad(b, [(u, y, .056), (u + .022, y, .056), (u + .030, y + .20, .056), (u + .008, y + .20, .056)], 'plaster', WHITE, (0, 0, 1))

def practice(b, at):
    """A cask of wooden swords."""
    x, y, z = at; barrel(b, at, .26, .62)
    for dx, dz, lean in ((-.09, .02, .16), (.08, -.05, -.12), (.02, .10, -.02)):
        with b.frame((x + dx, y + .42, z + dz), (.06, 0, lean)): b.beam((0, 0, 0), (0, .62, 0), .035, .07, 'oak', HONEY, chamfer=0); b.box((0, .62, 0), (.20, .05, .05), 'oak2', PALE); b.beam((0, .62, 0), (0, .80, 0), .04, .04, 'oak2', DARK, chamfer=0)

def whole():
    b = Build(131); floor(b); rampart(b); gate(b)
    for sx in (-1, 1):
        for sz in (-1, 1): stand(b, sx, sz)
    banner(b, DOOR - 2.12, Z - .16, BLUE); banner(b, DOOR + 2.12, Z - .16, RED); banner(b, 0, -Z + .10, RED, w=.9, y0=1.55, y1=3.9)
    gong(b, (DOOR + 2.55, 0, Z + .42), -.12); tally(b, DOOR - 2.30, Z + .22); practice(b, (DOOR - 3.35, SOIL, Z + .34))
    return b

def far():
    b = Build(132); floor(b, 4, 3, True); rampart(b, 12, True); gate(b, True)
    for sx in (-1, 1):
        for sz in (-1, 1): stand(b, sx, sz, True)
    banner(b, DOOR - 2.12, Z - .16, BLUE, True); banner(b, DOOR + 2.12, Z - .16, RED, True); banner(b, 0, -Z + .10, RED, True, w=.9, y0=1.55, y1=3.9)
    return b

# --- Ruin ------------------------------------------------------------------------
COLD, CHARRED = tint(0xa9a49a), tint(0x7a5f4e)
LAID = ((DOOR - 2.05, .98, Z + .10), (-.62, .30, .42))  # where the skull came down, across the broken rampart
def height(t):
    """How much of the rampart is left, going round."""
    k = .5 + .5 * math.sin(t * 3.1 + .7) * math.cos(t * 1.7 - .4); return .34 + .74 * k

def broken_ring(b, n=34, plain=False):
    marks = cuts(n)
    tops = [height(t) + (0 if plain else b.j(.07)) for t in marks]
    for i, (a, c) in enumerate(zip(marks, marks[1:])):
        mid = (a + c) / 2; way = spot(mid, 1, 0); (p0, p1), (q0, q1) = ([spot(t, r(t), 0) for t in (a, c)] for r in (in_at, out_at)); h0, h1 = tops[i], tops[i + 1]; low0, low1 = min(h0, FOOTING), min(h1, FOOTING)
        for u, v, foot, face in ((p0, p1, SAND, -way), (q0, q1, FOOT, way)):
            out = Vector((v.z - u.z, 0, u.x - v.x)); out = out if out.dot(face) > 0 else -out; out.normalize(); lip = out * .07; k = (v - u).length
            quad(b, [(u.x + lip.x, foot, u.z + lip.z), (v.x + lip.x, foot, v.z + lip.z), (v.x + lip.x, low1, v.z + lip.z), (u.x + lip.x, low0, u.z + lip.z)], 'stone', COLD, out, ((a * 4, .03), (a * 4 + k, .03), (a * 4 + k, .78), (a * 4, .78)))
            if plain: continue
            if max(h0, h1) > FOOTING:
                m = max(1, round(k / .21))
                for j in range(m):  # what boards are left, each snapped at its own height
                    top = FOOTING + max(0, (h0 + (h1 - h0) * (j + .5) / m) - FOOTING) * b.rng.uniform(.55, 1.25)
                    if top - FOOTING < .08 or b.rng.random() < .16: continue
                    e, f = u.lerp(v, (j + .04) / m), u.lerp(v, (j + .96) / m); s = j % 4 / 4; tip = b.j(.07)
                    for way2 in (1, -1): pts = [(e.x, FOOTING, e.z), (f.x, FOOTING, f.z), (f.x, top + tip, f.z), (e.x, top - tip, e.z)]; pts = [(p[0] + out.x * .014 * way2, p[1], p[2] + out.z * .014 * way2) for p in pts]; quad(b, pts, 'plank', CHARRED, out * way2, ((i * .4, s + .02), (i * .4, s + .23), (i * .4 + top - FOOTING, s + .23), (i * .4 + top - FOOTING, s + .02)))
        pts = [spot(a, in_at(a) - .07, low0), spot(c, in_at(c) - .07, low1), spot(c, out_at(c) + .07, low1), spot(a, out_at(a) + .07, low0)]
        b.face(pts, [b.uv('stone', p.x, .1 + max(0, min(.8, (p.z - min(k.z for k in pts)) * .5))) for p in pts], ASH, out=(0, 1, 0))
    edges(b, COLD, plain)
    for t, h in ((marks[0], tops[0]), (marks[-1], tops[-1])): p, q = spot(t, in_at(t), 0), spot(t, out_at(t), 0); h = min(h, FOOTING); quad(b, [(p.x, SOIL, p.z), (q.x, SOIL, q.z), (q.x, h, q.z), (p.x, h, p.z)], 'stone', COLD, (DOOR - p.x, 0, 0), ((0, 0), (.4, 0), (.4, .6), (0, .6)))

def wreck(b, plain=False):
    """What still stands: one side of the gate, some tent poles, one tent hanging in rags."""
    step(b, COLD); pylon(b, 1, 3.30, plain, COLD, CHARRED, False); pylon(b, -1, 1.55, plain, COLD, CHARRED, False)
    skull(b, *LAID, k=1.0, plain=plain, bone=tint(0xc9bda4), horns=(1, .5), sides=5)
    rags = lambda colour: tuple(v * .62 for v in colour)
    for sx, sz, poles in ((1, 1, (1.9, 1.2, .7)), (1, -1, (2.1, 2.06, 2.0, 2.04)), (-1, -1, (1.3, .8)), (-1, 1, (2.0, .9, 1.5))):
        mine = rags(RED if sx > 0 else BLUE)
        with corner(b, sx, sz):
            for (x, z), h in zip(((-.94, -.05), (.94, -.05), (.94, -1.42), (-.94, -1.42)), poles): lean = b.j(.10); b.beam((x, -.75, z), (x + lean, h, z + b.j(.08)), .10, .10, 'oak2', CHARRED, chamfer=0, ends=not plain)
            if len(poles) == 4:  # rags of the canopy, sagging between its poles
                n = 1 if plain else 4; at = lambda u, v: (-.98 + 1.96 * u, 2.06 - .62 * math.sin(math.pi * u) * (.35 + v) - .55 * v * v, -.04 - 1.40 * v)
                for i in range(n):
                    for j in range(1 if plain else 3):
                        m = 1 if plain else 3
                        if (i, j) == (2, 2): continue
                        pts = [at((i + d) / n, (j + e) / m) for d, e in ((0, 0), (1, 0), (1, 1), (0, 1))]
                        for way in (1, -1): b.face([(p[0], p[1] + .006 * way, p[2]) for p in pts], [b.uv('cloth', p[0], .5 + p[2] * .3) for p in pts], tuple(v * (1 if way > 0 else .6) for v in (mine if i % 2 or plain else rags(CREAM))), True, (0, way, 0))
            elif not plain and len(poles) == 3:  # the bench that did not burn
                b.box((0, -.42, -.40), (1.5, .06, .26), 'plank', CHARRED, (.10, b.j(.12), .06))

def ruin():
    b = Build(143); floor(b, 8, 10, ruined=True); broken_ring(b); wreck(b); solid = [b.pieces[0]]; r = b.rng; pieces = []
    def drop(make, name='loose'): pieces.append(b.piece(name)); make()
    for i in range(20):
        t = r.uniform(0, math.tau); inside = i % 3 == 0; k = in_at(t) - .42 if inside else out_at(t) + .34
        drop(lambda: b.stone(spot(t, k, r.uniform(.6, 1.2)), (r.uniform(.24, .46), r.uniform(.18, .28), r.uniform(.22, .32)), (b.j(1), b.j(3), b.j(1)), COLD, .03))
    for i in range(12):
        t = r.uniform(0, math.tau); inside = i % 2 == 0; k = in_at(t) - .55 if inside else out_at(t) + .30; p = spot(t, k, r.uniform(.5, 1.)); a = r.uniform(0, 3)
        drop(lambda: b.box(p, (r.uniform(.6, 1.1), .045, .19), 'plank', CHARRED, (b.j(.4), a, b.j(.4))), 'board')
    for a, c, k in (((DOOR - 3.0, 1.2, Z + .75), (DOOR - 4.9, 1.2, Z + .5), .22), ((-4.9, 1.6, 1.9), (-3.2, 1.7, 2.8), .11), ((4.6, 1.6, -1.9), (3.2, 1.7, -2.75), .11), ((-5.2, 1.7, -1.4), (-4.2, 1.6, -2.3), .11)): drop(lambda: b.beam(a, c, k, k, 'oak2', CHAR, chamfer=.02 if k > .2 else 0), 'beam')
    drop(lambda: b.turned((DOOR + 3.6, 1.2, Z + .75), [(.40, -.035), (.42, .02), (.36, .045), (.16, .035), (.12, .075), (0, .085)], 'skin', 12, tint(0x9a7a44), (math.pi / 2 - .3, .2, 0)), 'gong')
    drop(lambda: barrel(b, (DOOR + 4.4, .5, Z + .5), .25, .62, (.3, .4, 1.4)), 'cask')
    clear = [((0, .95, 0), (7.6, 2.0, 4.4)), ((DOOR, 1.5, 3.0), (1.9, 3, 4.0)), ((DOOR + 2.0, .7, Z + .42), (2.0, 1.4, .9))]
    settle(pieces, solid, SOIL, clear)
    b.pieces = [p for p in b.pieces if p.faces and (p is solid[0] or grounded(p, clear)) and min(v.y for f in p.faces for v in f[0]) < .7 and all(v.y > -.4 and abs(v.x) < 7.3 and abs(v.z) < 5.0 for f in p.faces for v in f[0])]; print('KEPT', len(b.pieces) - 1, 'of', len(pieces), 'fallen pieces:', ' '.join(p.name for p in b.pieces[1:] if p.name != 'loose'))
    return b

def ruin_far():
    b = Build(143); floor(b, 4, 3, True, True); broken_ring(b, 16, True); wreck(b, True); return b

def mended():
    """Laid over the whole Arena once the town has raised it again: bunting over the sand and boards still white."""
    b = Build(151); marks = cuts(34); flags = [tint(v) for v in (0xd2573f, 0xf2c14e, 0x4f9276, 0x5b86b5, 0xf4ead0, 0x9a5c93)]; mx, mz, y = CX - .15, CZ + .10, CROWN + 1.98
    for i in range(3, len(marks) - 1, 5):
        a, c = marks[i], marks[i + 1]; p0, p1 = spot(a, in_at(a), 0), spot(c, in_at(c), 0); q0, q1 = spot(a, out_at(a), 0), spot(c, out_at(c), 0)
        for u, v, face in ((p0, p1, -1), (q0, q1, 1)):
            out = Vector((v.z - u.z, 0, u.x - v.x)); out = out if out.dot(spot((a + c) / 2, face, 0)) > 0 else -out; out.normalize(); boards(b, u + out * .015, v + out * .015, FOOTING + .02, CROWN - .10, out, tint(0xf7dfb2), i * .3)
    pennants(b, (-mx, y, mz), (DOOR - 1.4, 3.0, Z - .1), 7, flags, .30); pennants(b, (DOOR + 1.4, 3.0, Z - .1), (mx, y, mz), 6, flags[2:] + flags[:2], .30); pennants(b, (-mx, y, -mz), (-.4, 3.86, -Z + .12), 8, flags[1:] + flags[:1], .34); pennants(b, (.4, 3.86, -Z + .12), (mx, y, -mz), 8, flags[3:] + flags[:3], .34)
    return b

only = os.environ.get('ONLY', 'whole,far,ruin,ruin-far,mended').split(',')
trod = lambda p, n: tuple(v * scuffed(p, n) for v in weather(p, n))
char = lambda p, n: tuple(v * scuffed(p, n) for v in burnt(p, n, 1.2, 5.0))
make = {'whole': (whole, 56, 1.5, trod), 'far': (far, 40, 1.8, trod), 'ruin': (ruin, 56, 1.4, char), 'ruin-far': (ruin_far, 40, 1.6, char), 'mended': (mended, 24, .6, None)}
built = {name: make[name][0]() for name in make if name in only}
export('arena', [mesh_of(name, b, *make[name][1:]) for name, b in built.items()])
