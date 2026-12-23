"""Builds the Elaris Magic Shop, Lyra's: a crooked tower in a bent witch's hat of violet
shingles, growing through a roof whose corners curl, with round windows of every size,
a crystal turning in brass rings on the tip, and runes alight in the foundation stones.
The tower is open underneath, so from the rune circle you look up past its books. Parts as in market.py.

    blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/magic-shop.py -- tmp/magic-shop
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *

bpy.ops.wm.read_factory_settings(use_empty=True)
W, D, H = 6.1, 4.9, 3.188          # shell width and depth, wall height
X, Z = W / 2, D / 2
DOOR = -.5                         # the doorway's centre
PLINTH, SKIN = FOOT + .83, .045    # top of the stone, and how far the plaster stands out from the shell line
EX, EZ, EAVE = X + .46, Z + .46, H - .16  # the great roof's edge
TX, TZ, TR = .20, -.25, 1.04       # the tower's middle and half width
SHAFT, SPRING, TOP, TIP = .86, 4.1, 6.95, 9.85  # its open inside, where it leaves the roof, its head, the hat's tip
GX, GOUT, GW, GF, GE, GP = DOOR, .40, 1.05, 2.98, 3.95, 5.75  # the moon gable: middle, overhang, half width, foot, eave, peak
MOON_Y, MOON = 4.13, .60
CX, CZ, CR = X + .09, Z + .09, .50 # the corner turret
CEIL = H - .015
VIOLET, SHINGLE, INDIGO, GILT = tint(0xa58be0), tint(0xb394f0), tint(0xbda6f2), tint(0xe8c987)
LILAC, WASH, NIGHT, CARVED = tint(0xfff1ec), tint(0xe9e0ee), tint(0x8272c8), tint(0xd5d0e4)
CYAN, TEAL, MAUVE, ROSE, AMBER, DEEP, PEARL = tint(0x7ff0f5), tint(0x3fc3c0), tint(0xa678ef), tint(0xe07ac8), tint(0xffc95f), tint(0x5a45c8), tint(0xfff0c4)
BRASS_, BLACK = tint(0xe0ba78), tint(0x2a2623)
FAR_WALL = tint(0xd2bfc8)            # plaster and timber together, from across town
SHOW, SNUG = (1.70, 1.70, .74), (-2.20, 1.66, .50)  # the round windows on the street: middle, height, radius
def square(c, y, r): return (c, r * 2, y - r, y + r)
FRONT = [square(*SNUG), (DOOR, HALF * 2, 0, TALL), square(*SHOW)]
BACK = [square(1.75, 1.80, .46), square(-1.35, 1.62, .62)]
EAST = [square(-1.05, 1.78, .44)]  # bookcases take the middle of both side walls
WEST = [square(1.30, 1.70, .52)]
WALLS = [((0, 0, Z), 0, W, FRONT), ((0, 0, -Z), math.pi, W, BACK), ((X, 0, 0), math.pi / 2, D, EAST), ((-X, 0, 0), -math.pi / 2, D, WEST)]

def rise(d): return EAVE + .42 * d + .20 * d * d  # the roof's height by how far in from its edge
def curl(along, half, d): return .34 * (max(0, abs(along) - (half - 1.25)) / 1.25) ** 2 * max(0, 1 - d / 1.5)
def gable_y(x): return GE + (GP - GE) * max(0, 1 - abs(x) / (GW + .30)) ** 1.6

def bend(piece, k=1., foot=4.3, head=TOP, at=(TX, TZ)):
    """Lean the tower one way and curl its hat back the other."""
    for i, (pts, uvs, c, s) in enumerate(piece.faces): piece.faces[i] = ([lean(p, k, foot, head) for p in pts], uvs, c, s)
def lean(p, k=1., foot=4.3, head=TOP):
    t, s = max(0, min(p.y, head) - foot), max(0, p.y - head); return Vector((p.x + k * (.13 * t + .18 * s - .44 * max(0, s - 1.15) ** 2), p.y - k * .10 * max(0, s - 1.7) ** 2, p.z + k * .05 * s * s))

# --- Glass and light -----------------------------------------------------------
def pane(b, pts, z, colour, way):
    """Coloured glass, cut from the clear stretch of the leaded strip."""
    u0, tall = PANES[0] + .02, (STRIPS['glass'][1] - 5) / PER_TILE; lo, foot = min(p[0] for p in pts), min(p[1] for p in pts); high = max(p[1] for p in pts) - foot; k = min(1.5, .98 * tall / max(high, .01)); shift = b.rng.uniform(0, max(0, PANES[1] - PANES[0] - .06 - (max(p[0] for p in pts) - lo) * k))
    b.face([(x, y, z) for x, y in pts], [b.uv('glass', u0 + shift + (x - lo) * k, .01 + (y - foot) * k / tall) for x, y in pts], colour, out=(0, 0, way))

def lit(b, pts, colour, out, smooth=False):
    """A face that shines in its own colour: the middle of one clear pane, between the leads."""
    n = len(pts); b.face(pts, [b.uv('glass', 4.094 + .020 * math.cos(math.tau * i / n), .61 + .045 * math.sin(math.tau * i / n)) for i in range(n)], colour, smooth, out)

def crystal(b, at, r, h, colour, turn=(0, 0, 0), sides=6, glow=True, base=.0):
    """A cut stone standing on `at`: pointed above, and below too if `base` is its depth."""
    with b.frame(at, turn):
        waist = h * .62; ring = lambda y, q: [(math.cos(math.tau * i / sides) * q, y, math.sin(math.tau * i / sides) * q) for i in range(sides)]; low, mid = ring(0, r * .78), ring(waist, r)
        for i in range(sides):
            j = (i + 1) % sides; k = (.72, 1., .86)[i % 3]; paint = tuple(v * k for v in colour); a = math.tau * (i + .5) / sides; out = (math.cos(a), .2, math.sin(a))
            for pts in ([low[i], low[j], mid[j], mid[i]], [mid[i], mid[j], (0, h, 0)]) + (([low[i], low[j], (0, -base, 0)],) if base else ()):
                if len(pts) == 3 and pts[2][1] == h: paint = tuple(min(1, v * k * 1.25) for v in colour)
                if glow: lit(b, pts, paint, out if pts[-1][1] >= 0 else (out[0], -.3, out[2]))
                else: b.face(pts, [b.uv('skin', .3 + p[0], .5 + p[1] * .2) for p in pts], paint, out=out if pts[-1][1] >= 0 else (out[0], -.3, out[2]))

def hoop(b, at, r, w, turn, sides=12, colour=BRASS_, strip='brass'):
    with b.frame(at, turn): b.turned((0, -w / 2, 0), [(r - w * .5, 0), (r, 0), (r, w), (r - w * .5, w), (r - w * .5, 0)], strip, sides, colour, smooth=False, caps=False)

RUNES = [((-.5, -1), (-.5, 1), (.5, .3), (-.5, -.1)), ((0, -1), (0, 1), (.6, .4)), ((-.6, -.9), (0, .9), (.6, -.9)), ((.5, .9), (-.5, .3), (.5, -.3), (-.5, -.9)), ((-.6, .9), (0, .1), (.6, .9), (0, .1), (0, -.95)), ((-.5, -.9), (.5, .9), (-.5, .9), (.5, -.9))]
def runestone(b, x, n, glow=True, y=.26, z=.075):
    """A foundation stone with a rune cut in it."""
    b.stone((x, y, z + .025), (.42, .42, .09), colour=CARVED, rough=.006, course=n % 3); mark = RUNES[n % len(RUNES)]; f = z + .076
    for p, q in zip(mark, mark[1:]):
        p, q = Vector((x + p[0] * .15, y + p[1] * .14, f)), Vector((x + q[0] * .15, y + q[1] * .14, f)); m = (q - p).normalized(); s = Vector((-m.y, m.x, 0)) * .017; pts = [p - s - m * .012, q - s + m * .012, q + s + m * .012, p + s - m * .012]
        if glow: lit(b, pts, CYAN, (0, 0, 1))
        else: b.face(pts, [b.uv('iron', .1, .5)] * 4, BLACK, out=(0, 0, 1))

# --- Round windows ---------------------------------------------------------------
def rim(c, y, r, n, turn=0.): return [(c + math.cos(math.tau * i / n + turn) * r, y + math.sin(math.tau * i / n + turn) * r) for i in range(n)]

def round_fill(b, c, y, r, z, way, colour, n=16, only=None):
    """The wall left between a round window and the square cut for it."""
    for i in range(n):
        a0, a1 = math.tau * i / n, math.tau * (i + 1) / n
        if only and not only((a0 + a1) / 2): continue
        far = lambda a: r / max(abs(math.cos(a)), abs(math.sin(a))); q = [(c + math.cos(a) * k, y + math.sin(a) * k) for a, k in ((a0, r), (a1, r), (a1, far(a1)), (a0, far(a0)))]
        b.face([(px, py, z) for px, py in q], [b.uv('plaster', px + 3, max(0, min(1, (py - y + r) / 1.09))) for px, py in q], colour, out=(0, 0, way))

def round_frame(b, c, y, r, z, n=16, w=.10, proud=.075, back=None, colour=INDIGO, strip='oak', only=None):
    """A turned timber ring; `back` runs the reveal through the wall to there."""
    for i in range(n):
        a0, a1 = math.tau * i / n, math.tau * (i + 1) / n; mid = (a0 + a1) / 2; u = i * .3
        if only and not only(mid): continue
        p = lambda a, q, d: (c + math.cos(a) * q, y + math.sin(a) * q, d); way = (math.cos(mid), math.sin(mid), 0); f = z + proud
        for q0, d0, q1, d1, out, k in ((r + w, z, r + w, f, way, .85), (r + w, f, r, f, (0, 0, 1), 1.), (r, f, r, back if back is not None else z, tuple(-v for v in way), .8)):
            b.face([p(a0, q0, d0), p(a1, q0, d0), p(a1, q1, d1), p(a0, q1, d1)], [b.uv(strip, u + v, h) for v, h in ((0, .1), (.3, .1), (.3, .9), (0, .9))], tuple(v * k for v in colour), out=out)

def swirl(b, c, y, r, z, paints, arms=6, twist=.9, ways=(1, -1), hub=AMBER):
    """Glass that turns like stirred water about a bright middle."""
    one, two = paints[:2]; n = arms * 2
    for way in ways:
        for i in range(n):
            a = math.tau * i / n; p = lambda k, a: (c + math.cos(a) * k, y + math.sin(a) * k); s = math.tau / n; paint = (one, two)[i % 2]
            pane(b, [p(r * .22, a), p(r * .22, a + s), p(r * .60, a + s + twist * .5), p(r * .60, a + twist * .5)], z, paint, way); pane(b, [p(r * .60, a + twist * .5), p(r * .60, a + s + twist * .5), p(r, a + s + twist), p(r, a + twist)], z, paints[(i // 2) % len(paints)] if i % 2 else one, way)
        pane(b, rim(c, y, r * .22, 8), z + way * .004, hub, way)

def bars(b, c, y, r, z, count=3, turn=.26, w=.05):
    for i in range(count): a = turn + math.pi * i / count; b.beam((c - math.cos(a) * r, y - math.sin(a) * r, z), (c + math.cos(a) * r, y + math.sin(a) * r, z), w, w, 'oak', INDIGO, chamfer=0, ends=False, up=(0, 0, 1))

def crescent(b, z, m=9):
    at = lambda a, k: (math.cos(a) * k - .03, MOON_Y + math.sin(a) * k, z); arc = [math.radians(48 + 264 * i / m) for i in range(m + 1)]; thick = [.30 * math.sin(math.pi * i / m) ** .8 for i in range(m + 1)]
    for i in range(m): lit(b, [at(arc[i], .47), at(arc[i + 1], .47), at(arc[i + 1], .47 - thick[i + 1]), at(arc[i], .47 - thick[i])], PEARL, (0, 0, 1))

def moonlight(b, z):
    """The window over the door: a crescent moon and three stars on a night sky."""
    n = 16; at = lambda a, k: (math.cos(a) * k, MOON_Y + math.sin(a) * k)
    for i in range(n): a0, a1 = math.tau * i / n, math.tau * (i + 1) / n; pane(b, [at(a0, .30), at(a1, .30), at(a1, MOON), at(a0, MOON)], z, (DEEP, MAUVE)[i % 2], 1)
    pane(b, [at(math.tau * i / 8, .30) for i in range(8)], z, DEEP, 1)
    crescent(b, z + .012)
    for x, y, r in ((.16, .06, .15), (.30, .28, .075), (.33, -.20, .085)):
        for turn in (0, math.pi / 2): pts = [(r, 0), (0, r * .24), (-r, 0), (0, -r * .24)]; lit(b, [(x + u * math.cos(turn) - v * math.sin(turn), MOON_Y + y + u * math.sin(turn) + v * math.cos(turn), z + .013 + turn * .002) for u, v in pts], AMBER if turn else PEARL, (0, 0, 1))

# --- Walls -------------------------------------------------------------------------
def wall(b, length, openings, plain=False):
    half = length / 2; edges = sorted({-half, half} | {v for c, w, _, _ in openings for v in (c - w / 2, c + w / 2)}); cell = .95 if not plain else 4
    for a, c in zip(edges, edges[1:]):
        hole = next((o for o in openings if abs((a + c) / 2 - o[0]) < o[1] / 2), None)
        for low, high in (((PLINTH, H),) if not hole else ((PLINTH, hole[2]), (hole[3], H))):
            if high - low > .02: b.panel((a, low, SKIN), (c - a, 0, 0), (0, high - low, 0), 'plaster', LILAC, cell=cell)
        for low, high in (((0, H),) if not hole else ((0, hole[2]), (hole[3], H))):
            if high - low > .02 and not plain: b.panel((c, low, -IN), (a - c, 0, 0), (0, high - low, 0), 'plaster', WASH, cell=1.1)
        if not (hole and hole[2] == 0): masonry(b, a - (OUT if a == -half else 0), c + (OUT if c == half else 0), FOOT, PLINTH, OUT, length, 1.1 if not plain else 4); b.panel((a, PLINTH, OUT), (c - a, 0, 0), (0, 0, -.05), 'ashlar', CARVED, (0, 1, 0), cell=2)
    for c, w, foot, head in openings:
        if foot: continue
        for s in (-1, 1): b.panel((c + s * w / 2, foot, -IN), (0, 0, IN + SKIN), (0, head - foot, 0), 'plank', DARK, (-s, 0, 0), cell=1)
        b.panel((c - w / 2, head, -IN), (w, 0, 0), (0, 0, IN + SKIN), 'plank', DARK, (0, -1, 0), cell=2)

def timbers(b, length, openings, studs, front=False):
    """Violet-stained oak, none of it quite upright. `studs` are (foot, head) positions along the wall."""
    half = length / 2; f = SKIN + .02
    for a, c in ([(-half, DOOR - HALF - .1), (DOOR + HALF + .1, half)] if front else [(-half, half)]): b.beam((a, PLINTH + .07, f), (c, PLINTH + .07, f), .15, .15, 'oak', INDIGO, skip=('-w',), ends=False)
    b.beam((-half, H - .10, f), (half, H - .10, f), .15, .20, 'oak2', INDIGO, chamfer=0, skip=('-w',), ends=False)
    for lo, hi in studs:
        mid = (lo + hi) / 2 + (.05 if hi > lo else -.05); y = (PLINTH + H) / 2
        for p, q in (((lo, PLINTH + .12), (mid, y)), ((mid, y), (hi, H - .18))): b.beam((*p, f - .02), (*q, f - .02), .13, .12, 'oak', INDIGO, up=(0, 0, 1), chamfer=0, skip=('-u',), ends=False)
    for c, w, foot, head in openings:
        if foot:
            y, r = (foot + head) / 2, w / 2; round_fill(b, c, y, r, SKIN, 1, LILAC); round_fill(b, c, y, r, -IN, -1, WASH); round_frame(b, c, y, r, SKIN, w=.10 if r < .7 else .13, back=-IN)
        else:
            for s in (-1, 1): b.beam((c + s * (HALF + .10), FOOT, .08), (c + s * (HALF + .10), TALL + .04, .08), .20, .26, 'oak', INDIGO, up=(0, 0, 1), chamfer=.03, skip=('-u',), ends=False)
            b.beam((c - HALF - .34, TALL + .12, .09), (c + HALF + .34, TALL + .15, .09), .30, .20, 'oak2', INDIGO, chamfer=.035); b.box((c, -.03, .22), (HALF * 2 + .1, .19, .54), 'ashlar', CARVED, skip=('-y', '-z'))

# --- The great roof -----------------------------------------------------------------
def dist(x, z, at): return math.hypot(x - at[0], z - at[1])

def great_roof(b, plain=False):
    """Four slopes, shallow at the edge and steep at the heart, their corners curling up."""
    deep = EZ; n = 9 if not plain else 2
    for side in range(4):
        h0, o0 = (EX, EZ) if side % 2 == 0 else (EZ, EX); turn = Matrix.Rotation(side * math.pi / 2, 3, 'Y')
        with b.frame((0, 0, 0), (0, side * math.pi / 2, 0)):
            for r in range(n):
                d0, d1 = deep * r / n, min(deep - .001, deep * (r + (1.3 if not plain else 1)) / n); cells = max(1, round(2 * (h0 - d0) / (.66 if not plain else 3.2))); cuts = [-1 + 2 * (i + (.5 if r % 2 and 0 < i < cells and not plain else 0)) / cells for i in range(cells + 1)]; shift = b.rng.uniform(0, 4)
                for f0, f1 in zip(cuts, cuts[1:]):
                    mid = turn @ Vector(((f0 + f1) / 2 * (h0 - d0), 0, o0 - d0 - .1))
                    if side == 0 and abs(mid.x - GX) < GW - .30 and d0 < 1.2: continue  # inside the moon gable
                    if side in (0, 1) and dist(mid.x, mid.z, (CX, CZ)) < .60 and not plain: continue  # the turret stands here
                    pts, uvs, inside = [], [], 0
                    for f, d, v in ((f0, d0, 0), (f1, d0, 0), (f1, d1, 1), (f0, d1, 1)):
                        half = h0 - d; p = Vector((f * half, 0, o0 - d)); w = turn @ p; away = Vector((w.x - TX, 0, w.z - TZ))
                        if away.length < TR - .07: inside += 1; w = Vector((TX, 0, TZ)) + away.normalized() * (TR - .07); p = turn.inverted() @ w; d = min(EX - abs(w.x), EZ - abs(w.z))
                        p.y = rise(d) + curl(p.x, half, d) + (.05 + b.j(.012) if v == 0 else .006); pts.append(p); uvs.append(b.uv('slate', shift + p.x, v if not plain else .2 + .6 * v))
                    if inside == 4: continue
                    k = 1 + b.j(.11); paint = tuple(min(1, v * k) for v in VIOLET); b.face(pts, uvs, paint, out=(0, 1, .3))
                    if not plain: low = Vector((0, .055 if r else .11, 0)); b.face([pts[0] - low, pts[1] - low, pts[1], pts[0]], [b.uv('slate', shift + v, .1) for v in (0, .5, .5, 0)], tuple(v * .5 for v in paint), out=(0, 0, 1))
            q = lambda f, d: Vector((f * (h0 - d), rise(d) + curl(f * (h0 - d), h0 - d, d) + .02, o0 - d)); m = [-1, -.92, -.82, -.66, 0, .66, .82, .92, 1] if not plain else [-1, 0, 1]
            for f0, f1 in zip(m, m[1:]):  # boards under the eaves
                half = h0 - .46; b.face([q(f0, .02), q(f1, .02), (f1 * half, H, o0 - .47), (f0 * half, H, o0 - .47)], [b.uv('plank', f * half, v) for f, v in ((f0, 0), (f1, 0), (f1, .7), (f0, .7))], DARK, out=(0, -1, 0))
    for sx, sz in ((-1, 1), (-1, -1), (1, -1), (1, 1)):  # lead over the hips, ending in a curled horn
        at = lambda d: Vector((sx * (EX - d), rise(d) + .34 * max(0, 1 - d / 1.5) + .05, sz * (EZ - d))); first = 0 if (sx, sz) != (1, 1) else .75; last = 1.95; m = 5 if not plain else 2
        for i in range(m): b.beam(at(first + (last - first) * i / m), at(first + (last - first) * (i + 1.06) / m), .20, .10, 'sheet', INDIGO, chamfer=0, ends=False, skip=('-u',))
        if first == 0 and not plain:
            tip = at(0); out = Vector((sx, 0, sz)).normalized(); b.beam(tip - out * .05, tip + out * .16 + Vector((0, .10, 0)), .13, .09, 'brass', BRASS_, chamfer=0, taper=.75, ends=False); b.beam(tip + out * .15 + Vector((0, .09, 0)), tip + out * .19 + Vector((0, .30, 0)), .10, .08, 'brass', BRASS_, chamfer=0, taper=.35)

def chimney(b, plain=False):
    """Three goes at a straight chimney."""
    x, z = -1.95, -1.30
    for i, (dx, dz, y0, y1, w) in enumerate(((0, 0, 3.7, 4.72, .62), (.13, -.03, 4.72, 5.44, .54), (-.06, .04, 5.44, 6.10, .48))):
        b.box((x + dx, (y0 + y1) / 2, z + dz), (w, y1 - y0, w), 'stone', skip=('-y',)); b.box((x + dx, y1, z + dz), (w + .12, .09, w + .12), 'ashlar', CARVED) if not plain else None
    if plain: return
    for dx, h, lean_ in ((-.17, .42, .10), (.06, .56, -.12)): b.turned((x + dx, 6.12, z + .04), [(.105, 0), (.08, h * .8), (.11, h * .85), (.10, h)], 'tile', 7, HONEY, (0, 0, lean_), caps=False)

# --- The tower ----------------------------------------------------------------------
def hat(b, brim, crown, y0, y1, sides, rows, paint=SHINGLE, plain=False, band=True, inside=None, gone=()):
    """A witch's hat of shingles about the y axis; bend() gives it its crook."""
    r_at = lambda t: crown * (1 - t) ** 1.12 + (brim - crown) * max(0, 1 - t / .17) ** 1.7; cuts = [((i / rows) ** 1.18) for i in range(rows + 1)]; y = lambda t: y0 + (y1 - y0) * t; c = math.cos(math.pi / sides)
    for r, (t0, t1) in enumerate(zip(cuts, cuts[1:])):
        r0, r1 = r_at(t0), r_at(t1); lap = .035 * min(1, r0 / .4) if not plain else 0; shift = b.rng.uniform(0, 4); off = (.5 if r % 2 and not plain else 0)
        for i in range(sides):
            if (r, i) in gone: continue
            a0, a1 = math.tau * (i - .5) / sides, math.tau * (i + .5) / sides; p = lambda q, a, h: (math.cos(a) * q / c, h, math.sin(a) * q / c); k = 1 + b.j(.10); hue = tuple(min(1, v * k) for v in paint); w = max(.12, r0 * math.tau / sides); m = (r0 - r1) * math.pi / sides
            pts, uvs = [p(r0 + lap, a0, y(t0)), p(r0 + lap, a1, y(t0)), p(r1, a1, y(t1)), p(r1, a0, y(t1))], [b.uv('shingle' if not plain else 'slate', shift + i * w + v, h if not plain else .2 + .6 * h) for v, h in ((0, 0), (w, 0), (w - m, 1), (m, 1))]
            if r1 < .01: pts, uvs = pts[:3], uvs[:3]
            out = (math.cos((a0 + a1) / 2), .6, math.sin((a0 + a1) / 2)); b.face(pts, uvs, hue, out=out)
            if not plain and r0 > .15: b.face([p(r0 - .02, a0, y(t0) - .025), p(r0 - .02, a1, y(t0) - .025), pts[1], pts[0]], [b.uv('shingle', shift + v, .06) for v in (0, w, w, 0)], tuple(v * .5 for v in hue), out=(out[0], -.5, out[2]))
            if inside: b.face([Vector(q) - Vector(out) * .03 for q in pts], uvs, inside, out=tuple(-v for v in out))
    if band:
        t0, t1 = .175, .245; g = [(r_at(t0) / c + .03, y(t0)), (r_at(t1) / c + .035, y(t1))]; b.turned((0, 0, 0), g, 'cloth', sides, GILT, caps=False, start=math.pi / sides)
    return r_at

def octagon(b, r, y0, y1, strip, colour, k, inward=False, cell=9, u=None):
    """One of eight upright faces; k = 0 faces the street and they run on toward +x."""
    w = r * math.tan(math.pi / 8)
    with b.frame((0, 0, 0), (0, k * math.pi / 4, 0)): b.panel((-w, y0, r), (w * 2, 0, 0), (0, y1 - y0, 0), strip, colour, (0, 0, -1 if inward else 1), cell=cell, u=u)

LIGHTS = {0: (MAUVE, TEAL, ROSE), 2: (TEAL, DEEP, AMBER), 4: (ROSE, MAUVE, TEAL), 6: (DEEP, CYAN, MAUVE)}  # the tower's windows, by face
SPY, EYE = 7, 6.10                 # the face with the telescope, and the windows' height
def tower(b, plain=False):
    w = TR * math.tan(math.pi / 8); post = w / math.sin(math.pi / 8)
    b.piece('tower')
    with b.frame((TX, 0, TZ)):
        for k in range(8):
            if plain: octagon(b, TR, SPRING, TOP, 'plaster', FAR_WALL, k); continue
            with b.frame((0, 0, 0), (0, k * math.pi / 4, 0)):
                r = .285; hole = k in LIGHTS or k == SPY
                for y0, y1 in (((SPRING, EYE - r), (EYE + r, TOP)) if hole else ((SPRING, TOP),)): b.panel((-w, y0, TR), (w * 2, 0, 0), (0, y1 - y0, 0), 'plaster', LILAC, cell=.9)
                if hole:
                    for s in (-1, 1): b.panel((s * r if s > 0 else -w, EYE - r, TR), (w - r, 0, 0), (0, r * 2, 0), 'plaster', LILAC, (0, 0, 1), cell=2)
                    round_fill(b, 0, EYE, r, TR, 1, LILAC, 8); round_frame(b, 0, EYE, r, TR, 16 if k == 0 else 8, .085, .06, TR - .06)
                    if k == SPY: b.face([(x, y, TR - .05) for x, y in rim(0, EYE, r, 8)], [b.uv('iron', x, .5) for x, _ in rim(0, EYE, r, 8)], BLACK, out=(0, 0, 1))
                    else: swirl(b, 0, EYE, r, TR - .04, LIGHTS[k], 4, .8, (1,))
                else:
                    for s in (-1, 1): b.beam((s * (w - .08), 5.60, TR + .01), (s * -.02, TOP - .2, TR + .01), .09, .09, 'oak', INDIGO, up=(0, 0, 1), skip=('-u',), chamfer=0, ends=False)
                b.beam((-w, 5.54, TR + .02), (w, 5.54, TR + .02), .12, .13, 'oak', INDIGO, skip=('-w',), chamfer=0, ends=False); b.beam((-w, TOP - .10, TR + .02), (w, TOP - .10, TR + .02), .12, .17, 'oak2', INDIGO, skip=('-w',), chamfer=0, ends=False)
                with b.frame((w, 0, TR), (0, math.pi / 8, 0)):
                    b.beam((0, SPRING, 0), (0, TOP, 0), .15, .13, 'oak', INDIGO, up=(0, 0, 1), skip=('-u',), chamfer=0, ends=False)
                    for p, q in (((TOP - .62, .05), (TOP - .30, .16)), ((TOP - .30, .16), (TOP - .03, .44))): b.beam((0, *p), (0, *q), .09, .10, 'oak2', INDIGO, up=(1, 0, 0), chamfer=0, ends=False)
        if not plain:  # under the brim, and the inside of the hat for whoever looks up
            b.turned((0, TOP - .02, 0), [(TR, 0), (1.62 / math.cos(math.pi / 12), -.075)], 'plank', 12, DARK, caps=False, smooth=False, start=math.pi / 12)
        else: b.turned((0, TOP - .10, 0), [(TR * .9, 0), (1.62 / math.cos(math.pi / 8), .02)], 'plank', 8, DARK, caps=False, smooth=False, start=math.pi / 8)
        with b.frame((0, 0, 0)): hat(b, 1.62, 1.16, TOP - .06, TIP, 12 if not plain else 8, 10 if not plain else 4, plain=plain)
    if not plain: shaft(b); telescope(b)
    bend(b.pieces[-1])
    b.body()
    p = lean(Vector((TX, TIP, TZ))); finial(b, (p.x, p.y - .10, p.z), 1., plain)

def shaft(b):
    """The tower from below: Lyra's books going round and up, and a lamp of crystals among them."""
    w = SHAFT * math.tan(math.pi / 8)
    with b.frame((TX, 0, TZ)):
        for k in range(8):
            octagon(b, SHAFT, CEIL, 5.5, 'plank', INDIGO, k, True, 1.2); octagon(b, SHAFT, 5.5, TOP + .2, 'plaster', WASH, k, True, 2)
            with b.frame((0, 0, 0), (0, k * math.pi / 4 + math.pi, 0)):  # facing in
                for row in range(3):
                    y = 3.52 + row * .60 + k * .075
                    if y > 5.3: continue
                    b.box((0, y, -SHAFT + .07), (w * 2 - .06, .04, .14), 'oak', HONEY, skip=('-z', '-x', '+x')); x = -w + .07
                    while x < w - .16:
                        t, h = b.rng.uniform(.10, .17), b.rng.uniform(.24, .36); paint = tint(b.rng.choice((0xc65a4c, 0x4f8fb0, 0xd9b25a, 0x7c5fc0, 0x4f9a78, 0xe0d2b4))); z = -SHAFT + .11
                        b.face([(x, y + .02, z), (x + t, y + .02, z), (x + t, y + h, z), (x, y + h, z)], [b.uv('cloth', x + v, q) for v, q in ((0, 0), (t, 0), (t, 1), (0, 1))], paint, out=(0, 0, 1)); x += t + .012
                if k % 2 == 0: lit(b, [(x, y, -SHAFT + .02) for x, y in rim(0, EYE, .26, 8)], tuple(v * .8 for v in LIGHTS[(k + 4) % 8][0]), (0, 0, 1))
        b.turned((0, TOP + .15, 0), [(SHAFT * 1.08, 0), (0, 1.6)], 'plank', 8, tuple(v * .5 for v in NIGHT), caps=False, smooth=False, start=math.pi / 8)
        for i, f in enumerate(b.pieces[-1].faces[-8:]): b.pieces[-1].faces[len(b.pieces[-1].faces) - 8 + i] = (f[0][::-1], f[1][::-1], f[2], f[3])
        b.beam((0, TOP + 1.2, 0), (0, 4.66, 0), .025, .025, 'brass', BRASS_, chamfer=0, ends=False)
        for k, (r, h, x, z) in enumerate(((.12, .52, 0, 0), (.075, .32, .17, .05), (.07, .28, -.10, .15), (.065, .26, -.07, -.16))): crystal(b, (x, 4.12 + (.52 - h) * .5, z), r, h, (CYAN, MAUVE, CYAN, ROSE)[k], (0, k, 0), 5, base=h * .35)
        hoop(b, (0, 4.42, 0), .30, .035, (.25, 0, .15), 12)

def telescope(b):
    """Lyra's, pointed at the glass of the sky."""
    with b.frame((TX, 0, TZ), ):
        with b.frame((0, 0, 0), (0, SPY * math.pi / 4, 0)):
            with b.frame((0, EYE - .05, TR - .10), (.96, 0, 0)):
                b.turned((0, 0, 0), [(.075, 0), (.075, .52), (.10, .54), (.10, 1.02), (.135, 1.05), (.135, 1.18), (.115, 1.18)], 'brass', 8, BRASS_, caps=False)
                lit(b, [(math.cos(math.tau * i / 8) * .125, 1.16, math.sin(math.tau * i / 8) * .115) for i in range(8)], CYAN, (0, 1, 0))
                for y in (.30, .78): b.turned((0, y, 0), [(.115, 0), (.115, .05)], 'iron', 7, caps=False)
            b.beam((0, EYE - .55, TR + .02), (0, EYE + .20, TR + .42), .06, .06, 'iron', chamfer=0, ends=False)

def finial(b, at, k=1., plain=False, glow=True):
    """A crystal turning in brass rings on the hat's tip."""
    x, y, z = at; c = y + .72 * k
    b.beam((x, y - .10, z), (x, y + .26 * k, z), .07 * k, .07 * k, 'brass', BRASS_, chamfer=0, ends=False)
    crystal(b, (x, c - .16 * k, z), .19 * k, .56 * k, MAUVE, sides=6 if not plain else 4, base=.24 * k, glow=glow)
    for r, turn in ((.46, (1.35, .4, .1)), (.40, (.45, 0, .30)))[:0 if plain else 2]: hoop(b, (x, c + .02, z), r * k, .05 * k, turn, 14 if not plain else 6)
    if not plain: b.turned((x, y - .12, z), [(.03, 0), (.10, .06), (.10, .13), (.03, .19)], 'brass', 7, BRASS_, caps=False)

# --- The moon gable and the corner turret ---------------------------------------------
def gable(b, plain=False):
    f = Z + GOUT
    with b.frame((GX, 0, f)):
        out = lambda a: next((k for k in (i * .01 for i in range(1, 260)) if abs(math.cos(a) * k) > GW or MOON_Y + math.sin(a) * k < GF or MOON_Y + math.sin(a) * k > gable_y(math.cos(a) * k) - .02), 2.6)
        corners = [math.atan2(GF - MOON_Y, s * GW) for s in (-1, 1)] + [math.atan2(gable_y(GW) - MOON_Y, s * GW) for s in (-1, 1)] + [math.pi / 2]; angles = sorted({round(a % math.tau, 5) for a in [math.tau * i / 16 for i in range(16)] + corners}); r = MOON if not plain else .02
        for a0, a1 in zip(angles, angles[1:] + [angles[0] + math.tau]):
            q = [(math.cos(a) * k, MOON_Y + math.sin(a) * k) for a, k in ((a0, r), (a1, r), (a1, out(a1)), (a0, out(a0)))]; b.face([(x, y, 0) for x, y in q], [b.uv('plaster', x + 2, (y - GF) / 2.85) for x, y in q], LILAC, out=(0, 0, 1))
        for s in (-1, 1):  # cheeks, running back into the roof
            y1 = gable_y(GW); pts = [(s * GW, GF, 0), (s * GW, y1, 0), (s * GW, y1, -1.75), (s * GW, GF + .3, -.5)]; b.face(pts, [b.uv('plaster', p[2] + 3, (p[1] - GF) / 1.4) for p in pts], LILAC, out=(s, 0, 0))
        b.panel((-GW, GF, 0), (GW * 2, 0, 0), (0, 0, -GOUT), 'plank', DARK, (0, -1, 0), cell=1.1)
        back = -2.75
        for s in (-1, 1):
            if plain:
                for x0, x1 in ((0, .55), (.55, GW + .30)): b.face([(s * x1, gable_y(x1) + .04, .24), (s * x1, gable_y(x1) + .04, back), (s * x0, gable_y(x0) + .04, back), (s * x0, gable_y(x0) + .04, .24)], [b.uv('slate', v, h) for v, h in ((0, .2), (2.6, .2), (2.6, .8), (0, .8))], VIOLET, out=(s * .4, 1, 0))
                continue
            tiles(b, 0, GW + .30, back, .24, s, 7, 5, .008, VIOLET, gable_y, strip='slate')
            for x0, x1 in ((GW - .02, GW + .14), (GW + .14, GW + .32)): b.panel((s * x0, gable_y(x0) - .07, -1.5), (0, 0, 1.72), (s * (x1 - x0), gable_y(x1) - gable_y(x0), 0), 'plank', DARK, (-s * .3, -1, 0), cell=3)
            xs = [0, .22, .48, .80, GW + .33]
            for p, q in zip(xs, xs[1:]): b.face([(s * p, gable_y(p) - .03, -.03), (s * q, gable_y(q) - .03, -.03), (s * q, gable_y(q) - .03, .22), (s * p, gable_y(p) - .03, .22)], [b.uv('plank', p + v, h) for v, h in ((0, 0), (.4, 0), (.4, .4), (0, .4))], DARK, out=(-s * .6, -1, 0)); b.beam((s * p, gable_y(p) - .05, .22), (s * q, gable_y(q) - .05, .22), .08, .19, 'oak', GILT, chamfer=0, ends=q == xs[-1])
        if plain: pane(b, rim(0, MOON_Y, MOON, 8), .02, DEEP, 1); crescent(b, .04, 4); return
        ridge(b, back, .22, 6, GP + .02, .10, INDIGO)
        b.beam((-GW - .06, GF + .10, .03), (GW + .06, GF + .10, .03), .16, .22, 'oak2', INDIGO, chamfer=.03)
        for s in (-1, 1):
            b.beam((s * (GW - .05), GF + .2, .01), (s * (GW - .05), gable_y(GW) - .02, .01), .15, .13, 'oak', INDIGO, up=(0, 0, 1), ends=False, chamfer=0, skip=('-u',)); b.beam((s * (GW - .12), GF + .24, .0), (s * .50, MOON_Y - .52, .0), .10, .10, 'oak', INDIGO, up=(0, 0, 1), ends=False, chamfer=0, skip=('-u',))
            for p, q in (((2.42, -GOUT + .10), (2.74, -.24)), ((2.74, -.24), (GF + .02, .02))): b.beam((s * (GW - .10), *p), (s * (GW - .10), *q), .14, .14, 'oak', INDIGO, up=(1, 0, 0), chamfer=.02, ends=False)
        b.beam((0, MOON_Y + MOON + .08, .005), (0, GP - .25, .005), .10, .10, 'oak', INDIGO, up=(0, 0, 1), ends=False, chamfer=0, skip=('-u',))
        round_frame(b, 0, MOON_Y, MOON, 0, 16, .12, .10, -.05, GILT); moonlight(b, -.035)
        b.turned((0, GP - .02, .20), [(.05, 0), (.03, .14), (.08, .20), (0, .40)], 'brass', 6, BRASS_, caps=False)

def turret(b, plain=False):
    """A window seat hung on the corner under a small hat of its own."""
    b.piece('turret'); w = CR * math.tan(math.pi / 8)
    with b.frame((CX, 0, CZ)):
        b.turned((0, 0, 0), [(.05, 1.86), (.16, 2.02), (.24, 2.24), (.44, 2.52), (CR / math.cos(math.pi / 8) + .05, 2.66), (CR / math.cos(math.pi / 8) + .05, 2.78)] if not plain else [(.05, 1.86), (.54, 2.7)], 'ashlar', 7, CARVED, caps=False, start=-math.pi * .625, arc=math.pi * 1.75, smooth=False)  # the eighth side would show inside the room
        for k in range(8):
            if k == 5 and not plain: octagon(b, CR, 3.4, 4.36, 'plaster', LILAC, k); continue
            octagon(b, CR, 2.76, 4.36, 'plaster', LILAC if not plain else FAR_WALL, k)
            if plain: continue
            with b.frame((0, 0, 0), (0, k * math.pi / 4, 0)):
                if k in (0, 1, 2): pane(b, rim(0, 3.62, .135, 8), CR + .02, (AMBER, TEAL, AMBER)[k], 1); round_frame(b, 0, 3.62, .135, CR, 8, .05, .05)
                b.beam((-w, 3.18, CR + .01), (w, 3.18, CR + .01), .07, .08, 'oak', INDIGO, chamfer=0, skip=('-w',), ends=False)
                with b.frame((w, 0, CR), (0, math.pi / 8, 0)): b.beam((0, 2.76, 0), (0, 4.36, 0), .09, .08, 'oak', INDIGO, up=(0, 0, 1), chamfer=0, skip=('-u',), ends=False)
        n = 10 if not plain else 6; b.turned((0, 4.33, 0), [(CR * .9, 0), (.80 / math.cos(math.pi / n), -.065 if not plain else -.04)], 'plank', n, DARK, caps=False, smooth=False, start=math.pi / n)
        hat(b, .80, .56, 4.30, 5.95, 10 if not plain else 6, 7 if not plain else 3, plain=plain)
        if not plain:
            for i in range(4): a = i * math.pi / 4; b.beam((-math.cos(a) * .15, 6.10 - math.sin(a) * .15, 0), (math.cos(a) * .15, 6.10 + math.sin(a) * .15, 0), .03, .03, 'brass', BRASS_, chamfer=0)
    bend(b.pieces[-1], -.45, 3.3, 4.36); b.body()

# --- Indoors, and what stands about ------------------------------------------------------
def ceiling(b):
    """Painted boards spreading from the foot of the tower, with the winter stars on them."""
    x1, z1 = X - IN, Z - IN; hits = lambda a: min((k for k in ((x1 - TX) / math.cos(a) if math.cos(a) > 1e-6 else (-x1 - TX) / math.cos(a) if math.cos(a) < -1e-6 else 99, (z1 - TZ) / math.sin(a) if math.sin(a) > 1e-6 else (-z1 - TZ) / math.sin(a) if math.sin(a) < -1e-6 else 99)))
    corner = [math.atan2(sz * z1 - TZ, sx * x1 - TX) % math.tau for sx in (-1, 1) for sz in (-1, 1)]; cuts = sorted(corner + [math.pi / 8 + math.pi / 4 * i for i in range(8)] + [math.pi / 4 * i for i in range(8)]); cuts = [a for i, a in enumerate(cuts) if a - cuts[i - 1] > .06 or i == 0 or a in corner]
    inner = lambda a: SHAFT / math.cos((a + math.pi / 8) % (math.pi / 4) - math.pi / 8); at = lambda a, t: (TX + math.cos(a) * (inner(a) + (hits(a) - inner(a)) * t), CEIL, TZ + math.sin(a) * (inner(a) + (hits(a) - inner(a)) * t))
    for i, (a0, a1) in enumerate(zip(cuts, cuts[1:] + [cuts[0] + math.tau])):
        far_ = (hits(a0) + hits(a1)) / 2 - SHAFT; u = b.rng.uniform(0, 4); n = max(1, round(far_ / .9))
        for r in range(n): t0, t1 = r / n, (r + 1) / n; b.face([at(a0, t0), at(a1, t0), at(a1, t1), at(a0, t1)], [b.uv('plank', u + t * far_, v) for t, v in ((t0, .01), (t0, .99), (t1, .99), (t1, .01))], tuple(v * (1 + b.j(.10)) for v in NIGHT), out=(0, -1, 0))
    b.turned((TX, CEIL - .11, TZ), [(SHAFT / math.cos(math.pi / 8) - .02, .12), (SHAFT / math.cos(math.pi / 8) - .02, 0), (SHAFT / math.cos(math.pi / 8) + .14, 0), (SHAFT / math.cos(math.pi / 8) + .14, .12)], 'oak', 8, GILT, caps=False, smooth=False, start=math.pi / 8)
    for s in (-1, 1): b.beam((s * (x1 - .05), CEIL - .06, -z1), (s * (x1 - .05), CEIL - .06, z1), .12, .13, 'oak', GILT, chamfer=0, ends=False); b.beam((-x1, CEIL - .06, s * (z1 - .05)), (x1, CEIL - .06, s * (z1 - .05)), .12, .13, 'oak', GILT, chamfer=0, ends=False)
    for sky in (((-2.5, 1.7), (-2.0, 1.2), (-1.5, 1.35), (-1.25, .75), (-1.8, .45), (-2.0, 1.2)), ((1.4, 1.75), (1.75, 1.1), (2.4, 1.3), (2.45, .5)), ((-2.4, -.6), (-1.75, -1.0), (-1.5, -1.7), (-2.3, -1.85)), ((1.5, -1.6), (2.1, -1.2), (2.5, -1.8), (2.2, -.4))):
        for (x0, w0), (x2, w2) in zip(sky, sky[1:]): m = Vector((x2 - x0, 0, w2 - w0)).normalized(); s = Vector((-m.z, 0, m.x)) * .009; p, q = Vector((x0, CEIL - .006, w0)), Vector((x2, CEIL - .006, w2)); b.face([p - s, q - s, q + s, p + s], [b.uv('brass', .1 + v, .5) for v in (0, .2, .2, 0)], BRASS_, out=(0, -1, 0))
        for x, w in sky[:5]:
            r = b.rng.uniform(.08, .13)
            for q, star in enumerate((((r, 0), (0, r * .28), (-r, 0), (0, -r * .28)), ((0, r), (r * .28, 0), (0, -r), (-r * .28, 0)))): lit(b, [(x + u, CEIL - .011 - q * .003, w + v) for u, v in star], PEARL, (0, -1, 0))

def bottle(b, at, k, colour, shape=0):
    form = [[(.045, 0), (.06, .04), (.055, .11), (.018, .15), (.018, .21)], [(.03, 0), (.035, .19), (.016, .22), (.016, .27)], [(.02, 0), (.065, .06), (.05, .12), (.015, .14), (.015, .22)]][shape]; n = len(b.pieces[-1].faces)
    b.turned(at, [(r * k, y * k) for r, y in form], 'glass', 6, colour, caps=False)
    for i in range(n, len(b.pieces[-1].faces)): pts, uvs, c, s = b.pieces[-1].faces[i]; b.pieces[-1].faces[i] = (pts, [b.uv('glass', 4.094 + .012 * (j % 2), .59 + .02 * (j // 2)) for j in range(len(uvs))], c, s)
    top = form[-1]; b.turned((at[0], at[1] + top[1] * k, at[2]), [(top[0] * k * 1.1, 0), (top[0] * k * 1.1, .03 * k), (0, .035 * k)], 'end', 5, HONEY, caps=False)

def book(b, at, size, colour, turn=(0, 0, 0)):
    w, h, d = size
    with b.frame(at, turn): b.box((0, h / 2, 0), (w - .03, h - .03, d - .03), 'end', PEARL, skip=('-y', '+y')); [b.box((0, y, 0), (w, .02, d), 'cloth', colour) for y in (.01, h - .01)]; b.box((0, h / 2, -d / 2 + .01), (w, h, .02), 'cloth', colour, skip=('+z',))

def cauldron(b, at, k=1., brew=True, turn=(0, 0, 0)):
    with b.frame(at, turn):
        b.turned((0, .10 * k, 0), [(.12 * k, 0), (.27 * k, .10 * k), (.31 * k, .24 * k), (.25 * k, .38 * k), (.29 * k, .42 * k), (.25 * k, .43 * k)], 'iron', 10, WHITE, caps=False)
        for i in range(3): a = math.tau * i / 3 + .4; b.beam((math.cos(a) * .22 * k, .20 * k, math.sin(a) * .22 * k), (math.cos(a) * .27 * k, 0, math.sin(a) * .27 * k), .05 * k, .05 * k, 'iron', chamfer=0)
        if brew:
            lit(b, [(math.cos(math.tau * i / 10) * .25 * k, .47 * k, math.sin(math.tau * i / 10) * .25 * k) for i in range(10)], TEAL, (0, 1, 0))
            for x, z, r in ((.08, .05, .055), (-.10, -.03, .04), (.0, -.12, .03)): crystal(b, (x * k, .46 * k, z * k), r * k, r * k * 1.1, CYAN, sides=5)
        else: b.turned((0, .12 * k, 0), [(0, 0), (.24 * k, .10 * k), (.24 * k, .36 * k)], 'iron', 8, BLACK, caps=False)

def vine(b, path, n, seed):
    """Moonflowers: dark leaves, pale blooms that keep a little light."""
    r = random.Random(seed); pts = [Vector(p) for p in path]; run = lambda t: pts[min(len(pts) - 2, int(t * (len(pts) - 1)))].lerp(pts[min(len(pts) - 1, int(t * (len(pts) - 1)) + 1)], t * (len(pts) - 1) % 1)
    for p, q in zip(pts, pts[1:]): b.beam(p, q, .035, .035, 'oak2', DARK, chamfer=0, ends=False)
    for i in range(n):
        c = run((i + .5) / n) + Vector((r.uniform(-.17, .17), r.uniform(-.10, .10), r.uniform(.02, .09))); a = r.uniform(0, 6.28); s = r.uniform(.07, .12); u, v = Vector((math.cos(a), math.sin(a), r.uniform(-.3, .3))) * s, Vector((-math.sin(a), math.cos(a), r.uniform(.1, .5))) * s * .45
        if i % 5 == 2:
            for m in (0, math.pi / 4): e, f = Vector((math.cos(a + m), math.sin(a + m), 0)) * .052, Vector((-math.sin(a + m), math.cos(a + m), 0)) * .052; lit(b, [c + e + Vector((0, 0, .05)), c + f + Vector((0, 0, .05)), c - e + Vector((0, 0, .05)), c - f + Vector((0, 0, .05))], tint(0xc9b8ff), (0, 0, 1))
        else: b.face([c - u, c - v, c + u, c + v], [b.uv('cloth', .1 + p, q) for p, q in ((0, .5), (.1, .1), (.2, .5), (.1, .9))], tint(r.choice((0x5f8f55, 0x74a062, 0x4f8060))), out=(0, .3, 1))

def crystal_bed(b, at, w, turn=(0, 0, 0), n=6, glow=True):
    with b.frame(at, turn):
        b.box((0, .15, 0), (w, .30, .34), 'ashlar', CARVED, skip=('-y',)); b.panel((-w / 2 + .04, .305, -.13), (w - .08, 0, 0), (0, 0, .26), 'stone', tint(0x54485c), (0, 1, 0), cell=2)
        for i in range(n): x = -w / 2 + .12 + (w - .24) * i / max(1, n - 1); h = b.rng.uniform(.26, .56) * (1.15 - abs(x) / w); crystal(b, (x, .28, b.j(.06)), h * .20, h, (MAUVE, CYAN, ROSE)[i % 3], (b.j(.25), b.j(2), -x / w * .7 + b.j(.15)), 5, glow)

def dressing(b):
    with b.frame((0, 0, Z)):
        lamp(b, (.72, 1.90, .30))
        for i, x in enumerate((-2.86, -2.20, -1.70)): runestone(b, x, i)
        for i, x in enumerate((.72, 1.38, 2.02, 2.66)): runestone(b, x, i + 3)
        crystal_bed(b, (-2.30, SOIL, .32), .95)
        # What is for sale: potions along the ledge of the great round window.
        b.box((SHOW[0], SHOW[1] - .46, -.08), (1.20, .04, .34), 'oak', GILT)
        for i, (x, k, s) in enumerate(((-.46, 1.2, 0), (-.25, 1.4, 1), (-.02, 1.7, 2), (.22, 1.2, 0), (.42, 1.45, 1))): bottle(b, (SHOW[0] + x, SHOW[1] - .44, -.05 + b.j(.05)), k, (MAUVE, TEAL, ROSE, AMBER, CYAN)[i], s)
        cauldron(b, (1.18, SOIL, .46), 1.05)
        # Star charts, rolled, in an old keg.
        barrel(b, (2.02, SOIL, .40), .21, .50); b.turned((2.02, SOIL + .42, .40), [(.17, 0), (0, .01)], 'iron', 8, BLACK, caps=False)
        for i in range(4): a = i * 1.6; b.turned((2.02 + math.cos(a) * .09, SOIL + .30, .40 + math.sin(a) * .09), [(.035, 0), (.035, .52 + .07 * (i % 3))], 'cloth', 5, tint((0xf4e6c4, 0xe9d3a4, 0xd8c8ee)[i % 3]), (math.sin(a) * .22, 0, -math.cos(a) * .22))
        vine(b, [(-X + .02, SOIL, .16), (-X + .08, .9, .17), (-X + .02, 1.8, .17), (-X + .22, 2.6, .17), (-X + .75, 2.98, .22), (-1.75, 3.02, .28)], 36, 5)
        # Books nobody has had time to shelve, and a reading glass.
        for i, (y, t, hue) in enumerate(((0, .1, 0x7c5fc0), (.13, -.15, 0xc65a4c), (.25, .25, 0x4f8fb0))): book(b, (-1.62, SOIL + y, .36), (.36 - i * .03, .12, .28), tint(hue), (0, t, 0))
    with b.frame((-X, 0, 0), (0, -math.pi / 2, 0)):
        for i, x in enumerate((-1.75, -.55, .65, 1.85)): runestone(b, x, i + 1)
        crystal_bed(b, (1.30, SOIL, .30), .90, n=5); vine(b, [(2.42, .5, .12), (2.30, 1.6, .12), (2.36, 2.5, .13), (1.9, 2.95, .2)], 14, 9)
    with b.frame((X, 0, 0), (0, math.pi / 2, 0)):
        for i, x in enumerate((-1.75, -.55, .65, 1.85)): runestone(b, x, i + 2)
        b.beam((.95, SOIL, .42), (1.20, 1.55, .12), .035, .035, 'oak', HONEY, chamfer=0); b.turned((.95, SOIL, .42), [(.05, .46), (.13, .30), (.17, 0)], 'thatch', 7, HONEY, (-.19, 0, -.16), caps=False); b.turned((.988, SOIL + .40, .345), [(.075, 0), (.075, .05)], 'cloth', 7, tint(0xc65a4c), (-.19, 0, -.16), caps=False)
    with b.frame((0, 0, -Z), (0, math.pi, 0)):
        for i, x in enumerate((-2.2, -.7, .8, 2.3)): runestone(b, x, i)

STUDS = [((-1.50, -1.42), (.42, .50), (2.62, 2.58)), ((-2.32, -2.42), (-.42, -.30), (.62, .50), (2.52, 2.62)), ((-1.75, -1.85), (-.30, -.20), (.72, .60), (1.62, 1.72)), ((-1.68, -1.58), (-.62, -.72), (.42, .52), (2.02, 2.08))]
def whole():
    b = Build(71)
    for (at, turn, length, openings), studs in zip(WALLS, STUDS):
        with b.frame(at, (0, turn, 0)):
            wall(b, length, openings); timbers(b, length, openings, studs, turn == 0)
            for n, (c, w, foot, head) in enumerate(openings):
                y = (foot + head) / 2
                if not foot: continue
                if (c, y) == SHOW[:2]: bars(b, c, y, w / 2, -.09, 3)
                else: swirl(b, c, y, w / 2, -.05, [(MAUVE, TEAL, CYAN), (DEEP, ROSE, MAUVE), (TEAL, AMBER, DEEP)][(n + round(turn)) % 3], 5)
    for sx in (-1, 1):
        for sz in (-1, 1): b.beam((sx * (X - .04), PLINTH - .02, sz * (Z - .04)), (sx * (X - .04), H, sz * (Z - .04)), .27, .27, 'oak', INDIGO, up=(0, 0, 1), chamfer=.03, ends=False); b.box((sx * (X - .06), (FOOT + PLINTH) / 2 + .02, sz * (Z - .06)), (.40, PLINTH - FOOT, .40), 'ashlar', CARVED, skip=('-y',))
    for part in (great_roof, chimney, gable, ceiling, dressing, turret, tower): part(b)
    return b

def far():
    b = Build(72)
    for at, turn, length, openings in WALLS:
        with b.frame(at, (0, turn, 0)):
            wall(b, length, [o for o in openings if o[2] == 0], True)
            for c, w, foot, head in openings:
                if foot: y = (foot + head) / 2; b.face([(x, q, SKIN + .02) for x, q in rim(c, y, w / 2 + .1, 8)], [b.uv('oak', x, .5) for x, _ in rim(c, y, w, 8)], INDIGO, out=(0, 0, 1)); pane(b, rim(c, y, w / 2, 8), SKIN + .04, (MAUVE, TEAL)[c > 0], 1) if (c, y) != SHOW[:2] else b.face([(x, q, SKIN + .04) for x, q in rim(c, y, w / 2, 8)], [b.uv('iron', x, .5) for x, _ in rim(c, y, w, 8)], tint(0x6a6478), out=(0, 0, 1))
            for y, d in ((PLINTH + .07, .15), (H - .1, .2)): b.box((0, y, SKIN), (length, d, .10), 'oak', INDIGO, skip=('-z', '-x', '+x')) if turn or y > 2 else None
    for sx in (-1, 1):
        for sz in (-1, 1): b.box((sx * X, H / 2, sz * Z), (.24, H, .24), 'oak', INDIGO, skip=('-y', '+y'))
    great_roof(b, True); chimney(b, True); gable(b, True); turret(b, True); tower(b, True)
    with b.frame((TX, 0, TZ)):
        for k in (0, 2, 4, 6):
            with b.frame((lean(Vector((0, EYE, 0))).x, 0, 0), (0, k * math.pi / 4, 0)): pane(b, rim(0, EYE, .32, 8), TR + .03, LIGHTS[k][0], 1)
    return b

# --- Ruin ------------------------------------------------------------------------------------
GRIEF, DIM, FADED = tint(0xb3abb8), tint(0x7a6c98), tint(0xa99fb4)
HILLS = [((-2.85, .35, 2.5), (-1.42, .10, 1.8), (2.75, .62, 2.2)), ((-2.2, .7, 3.15), (.2, .4, 1.3), (2.6, .45, 2.5)), ((-2.0, .75, 2.2), (.6, .4, 1.2), (2.25, .35, 2.9)), ((-2.2, .55, 2.9), (.2, .3, 1.4), (2.2, .35, 2.4))]

def fallen_hat(b, plain=False):
    """The tower came straight down; its hat has settled on the corner of the walls."""
    b.piece('hat')
    with b.frame((0, 0, 0)): hat(b, 1.28, .90, 0, 2.15, 12 if not plain else 7, 7 if not plain else 3, tint(0x8672b4), plain, inside=None if plain else SOOT, gone=() if plain else ((0, 1), (0, 8), (1, 8), (2, 9), (3, 9), (4, 2)))
    bend(b.pieces[-1], 1.5, 0, -.30)
    m = Matrix.Translation((2.42, 2.16, 1.72)) @ Euler((.20, .9, -.13), 'YXZ').to_matrix().to_4x4(); p = b.pieces[-1]; p.faces = [([m @ v for v in pts], uvs, c, s) for pts, uvs, c, s in p.faces]; b.body()

def standing(b, plain=False):
    fallen_hat(b, plain)
    dark = tint(0x7f7598)
    for sx, sz, h in ((-1, 1, 2.7), (-1, -1, 3.05), (1, -1, 3.3), (1, 1, 2.2)):
        b.beam((sx * (X - .06), .4, sz * (Z - .06)), (sx * (X - .06) + .05 * sx, h, sz * (Z - .06)), .26, .26, 'oak2', dark, up=(0, 0, 1), chamfer=0 if plain else .03)
    if plain: return
    with b.frame((0, 0, Z)):
        under = lambda a: math.sin(a) < .05
        c, y, r = SHOW; round_fill(b, c, y, r, .035, 1, FADED, only=under); round_fill(b, c, y, r, -.24, -1, FADED, only=under); round_frame(b, c, y, r, .035, w=.13, back=-.24, colour=dark, only=lambda a: math.sin(a) < .4)
        for a in (2.75, 3.9, 5.2): b.beam((c + math.cos(a) * r, y + math.sin(a) * r, -.10), (c + math.cos(a + .1) * r * .55, y + math.sin(a + .1) * r * .55, -.10), .05, .05, 'oak', dark, chamfer=0)
        for i, x in enumerate((-2.86, -2.20, -1.70)): runestone(b, x, i, False)
        for i, x in enumerate((.72, 1.38, 2.02, 2.66)): runestone(b, x, i + 3, False)
        for s in (-1, 1): h = (1.95, 1.3)[s > 0]; b.beam((DOOR + s * (HALF + .10), FOOT, .08), (DOOR + s * (HALF + .13), h, .08), .20, .26, 'oak', dark, up=(0, 0, 1), chamfer=.03)
    with b.frame((-X, 0, 0), (0, -math.pi / 2, 0)):
        for i, x in enumerate((-1.75, .65)): runestone(b, x, i + 1, False)

def relics(b, plain=False):
    """The hat's crystal, gone dark, in its bent rings on the cobbles."""
    x, z = 1.55, Z + .95; crystal(b, (x, .08, z), .19, .56, tint(0x8b7fae), (1.25, .7, .2), 6, False, .24)
    if plain: return
    hoop(b, (x + .08, .12, z + .02), .46, .05, (.22, 0, -.16), 14, tint(0xa58f62)); hoop(b, (x - .30, .02, z + .20), .38, .05, (-.10, 0, .12), 12, tint(0xa58f62))
    with b.frame((-X - .55, .10, .7), (1.45, .5, 0)): b.turned((0, 0, 0), [(.075, 0), (.075, .52), (.10, .54), (.10, 1.02), (.135, 1.05), (.135, 1.18), (.09, 1.18), (.09, .9)], 'brass', 8, tint(0xa58f62), caps=False)

def ruin():
    b = Build(83); plaster, lining = tint(0xc4b59b), tint(0xa8977c)
    for (at, turn, length, openings), hills in zip(WALLS, HILLS):
        with b.frame(at, (0, turn, 0)): broken(b, length, [o for o in openings if turn == 0 or o[2] == 0], lambda x, k=hills: bump(x, *k), lambda x, k=hills: bump(x, *k) - .16 - .30 * (.5 + .5 * math.sin(x * 4.1)), PLINTH, courses=True)
    b.pieces[0].faces = [(p, u, FADED if c == plaster else tint(0xa99fae) if c == lining else c, s) for p, u, c, s in b.pieces[0].faces]
    standing(b); relics(b)
    solid = [p for p in b.pieces]; solid = [b.pieces[0]] + [p for p in b.pieces[1:] if p.faces]; r = b.rng; pieces = []
    def drop(make, name='loose'): pieces.append(b.piece(name)); make()
    for i in range(16):
        side = i % 4; along = r.uniform(-.8, .8); at = {0: (-X + .48 + r.random() * .25, r.uniform(.7, 1.9), along * (Z - .6)), 1: (X - .48 - r.random() * .4, r.uniform(.7, 1.4), -.3 - r.random() * 1.5), 2: (along * (X - .6), r.uniform(.6, 1.6), -Z + .46 + r.random() * .25), 3: (r.choice((-2.3, 2.3)) + b.j(.3), r.uniform(.5, 1.2), Z - .60)}[side]
        drop(lambda: b.stone(at, (r.uniform(.24, .44), r.uniform(.18, .27), r.uniform(.20, .30)), (b.j(1), b.j(3), b.j(1)), GRIEF, .03))
    for i in range(9):
        side = i % 3; at = {0: (X + .42, .9, b.j(1.0) - .8), 1: (-X - .5, .9, -1.2 + b.j(.8)), 2: (b.j(2.6), .9, -Z - .45)}[side]
        drop(lambda: b.stone(at, (r.uniform(.22, .42), r.uniform(.16, .26), r.uniform(.18, .28)), (b.j(1), b.j(3), b.j(1)), GRIEF, .03))
    drop(lambda: b.box((-1.6, 1.4, -1.75), (.54, .62, .54), 'stone', ASH, (.3, .4, .5)), 'chimney')
    for a, c, k in (((2.3, 1.4, -1.7), (2.2, 1.9, .1), .16), ((-2.5, 1.5, -1.6), (-2.1, 1.2, .6), .15), ((-1.7, 1.2, -2.0), (1.3, 1.8, -1.8), .17), ((X + .5, 1.0, -1.7), (X + .45, 1.4, .1), .13)): drop(lambda: b.beam(a, c, k, k * 1.05, 'oak2', tint(0x6c6086), chamfer=0, taper=.93), 'beam')
    for at, turn in (((-2.35, 2.3, -.9), (-.3, .2, .2)), ((.7, 2.2, -1.95), (-.2, 1.4, .1)), ((2.35, 2.4, -1.5), (.2, .3, .3)), ((X + .75, 1.6, -.9), (.1, .2, .5))): drop(lambda: slab(b, at, turn, DIM, tint(0x3b3350), 'slate'), 'slab')
    for i in range(9):  # her books
        at = ((-2.3, -.4), (2.35, -.7), (-2.2, .9), (.4, -1.9), (2.2, .2), (-1.0, -1.85), (-2.45, .2), (1.5, -1.8), (2.45, -1.1))[i]; drop(lambda: book(b, (at[0], 1.7 + .1 * (i % 3), at[1]), (.32, .10, .25), tint((0x8c5148, 0x4a6f84, 0x9a8450, 0x6a5890)[i % 4]), (b.j(.6), b.j(3), b.j(.6))), 'book')
    clear = [((0, -.1, 0), (W, .2, D)), ((0, 1.5, .1), (3.5, 3, 2.5)), ((DOOR, 1.5, 2.2), (2.0, 3, 2.7)), ((DOOR - 1.72, .6, Z + .5), (1.95, 1.2, .8))]
    settle(pieces, solid, SOIL, clear)
    b.pieces = [p for p in b.pieces if p.faces and (any(p is q for q in solid) or grounded(p, clear)) and all(v.y > -.4 and abs(v.x) < 4.6 and abs(v.z) < 4.0 for f in p.faces for v in f[0])]; print('KEPT', len(b.pieces) - len(solid), 'of', len(pieces), 'fallen pieces')
    b.piece('shards')  # the windows, all over the street and floor
    for i in range(26):
        x, z = ((SHOW[0] + b.j(.9), Z + .35 + r.random() * .7), (SNUG[0] + b.j(.7), Z - .55 - r.random() * .4), (b.j(2.6), -Z - .3 - r.random() * .5), (-X - .3 - r.random() * .4, 1.3 + b.j(.6)))[i % 4]; indoors = abs(x) < X and abs(z) < Z; a, s = r.uniform(0, 6.28), r.uniform(.05, .12); y = (.045 if indoors else SOIL + .05)
        b.face([(x + math.cos(a + k) * s * q, y + b.j(.02), z + math.sin(a + k) * s * q) for k, q in ((0, 1.2), (2.0, .7), (4.2, .9))], [b.uv('skin', .5, .5)] * 3, tuple(v * .8 for v in (MAUVE, TEAL, CYAN, ROSE)[i // 4 % 4]), out=(0, 1, 0))
    return b

def ruin_far():
    b = Build(83)
    for (at, turn, length, openings), hills in zip(WALLS, HILLS):
        with b.frame(at, (0, turn, 0)): broken_far(b, length, [o for o in openings if turn == 0], lambda x, k=hills: bump(x, *k), PLINTH, ('plaster', tint(0x9c93a6)))
    standing(b, True); relics(b, True)
    for x, z in ((2.2, -1.5), (-2.3, -1.2)): b.turned((x, -.02, z), [(.7, 0), (0, .5)], 'stone', 6, SOOT, caps=False)
    return b

def mended():
    """Laid over the whole shop once the town has raised it again: bright slates, new boards, flags."""
    b = Build(97); bright = tint(0xd9c6ff)
    for side, spots in ((0, ((1.40, .45), (1.0, 1.25), (-2.0, .2))), (1, ((.6, .7), (-.7, .9))), (2, ((-1.6, .7), (.7, 1.2), (1.9, .2))), (3, ((-1.0, .6), (.2, 1.2)))):
        h0, o0 = (EX, EZ) if side % 2 == 0 else (EZ, EX)
        with b.frame((0, 0, 0), (0, side * math.pi / 2, 0)):
            for x, d in spots:
                for q in range(3): d0 = d + q * .27; d1 = d0 + .33; w = .30; s = (q % 2) * .16; p = lambda x, d, k: (x, rise(d) + curl(x, h0 - d, d) + k, o0 - d); assert abs(x + s) + w < h0 - d1, 'a patch hangs off the hip'; b.face([p(x + s - w, d0, .085), p(x + s + w, d0, .085), p(x + s + w, d1, .07), p(x + s - w, d1, .07)], [b.uv('slate', x + v, h) for v, h in ((0, 0), (.6, 0), (.6, 1), (0, 1))], bright, out=(0, 1, .3))
    for at, turn, spots in (((0, 0, Z), 0, ((-2.68, 2.55, .42), (.72, 2.62, .30))), ((0, 0, -Z), math.pi, ((.15, 1.9, .55), (-2.3, 1.2, .40))), ((X, 0, 0), math.pi / 2, ((.18, 1.9, .55),)), ((-X, 0, 0), -math.pi / 2, ((-.1, 2.1, .6),))):
        with b.frame(at, (0, turn, 0)):
            for x, y, w in spots:
                for i in range(3): b.box((x + b.j(.03), y + (i - 1) * .155, SKIN + .03), (w * b.rng.uniform(.85, 1.1), .14, .04), 'plank', tint(0xffe2b0), (0, 0, b.j(.03)), skip=('-z',))
    flags = [tint(v) for v in (0xd2573f, 0xf2c14e, 0x4f9276, 0x5b86b5, 0xf4ead0, 0x9a5c93)]; top = lean(Vector((TX, TOP - .15, TZ)))
    pennants(b, (top.x - 1.2, top.y, top.z + .6), (-EX + .1, EAVE + .42, EZ + .02), 11, flags, .45); pennants(b, (top.x + 1.2, top.y, top.z + .5), (CX - .15, 4.55, CZ - .5), 8, flags[3:] + flags[:3], .35)
    return b

only = os.environ.get('ONLY', 'whole,far,ruin,ruin-far,mended').split(',')
char = lambda p, n: burnt(p, n, 1.4, 5.5)
make = {'whole': (whole, 56, 1.5, weather), 'far': (far, 40, 1.8, weather), 'ruin': (ruin, 56, 1.4, char), 'ruin-far': (ruin_far, 40, 1.6, char), 'mended': (mended, 24, .6, None)}
built = {name: make[name][0]() for name in make if name in only}
export('magic-shop', [mesh_of(name, b, *make[name][1:]) for name, b in built.items()])
