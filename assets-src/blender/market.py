"""Builds the Elaris Market: `whole`, its plain `far` copy, the `ruin` left by the
fall with its own `ruin-far`, and `mended`, what the town adds when it rebuilds.

    blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/market.py -- tmp/market

The walls, doorway and height match townBuildingShell() and settlementWallHeight()
in the game; the door leaf, the lettered sign and the room are the game's own.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *

bpy.ops.wm.read_factory_settings(use_empty=True)
W, D, H = 8.1, 4.9, 3.188          # shell width and depth, wall height
X, Z = W / 2, D / 2
DOOR, HALF, TALL = .5, .75, 2.2    # doorway centre, half width, height
IN, OUT = .17, .0                  # wall faces, in and out from the shell line
PLINTH, RAIL = .74, .92            # top of the stone, top of the rail the windows stand on
PEAK, EAVE_X, EAVE_Z = 2.22, .46, .44
SOIL, FOOT = -.08, -.14            # the street lies below the room's floor; footings go under it
GLAZE, GREEN, CREAM, RED = tint(0x4f9276), tint(0x58a688), tint(0xfff3d8), tint(0xc4604a)
LIME, PALE, DARK, HONEY = tint(0xfff0da), tint(0xe2c79c), tint(0x8c6b4e), tint(0xd9b27e)
# Openings per wall: (centre along it, width, foot, head). The front has two shop windows.
FRONT = [(-2.42, 2.05, RAIL, 2.36), (DOOR, HALF * 2, 0, TALL), (2.80, 1.55, RAIL, 2.36)]
BACK = [(-2.55, 1.0, RAIL + .04, 2.24), (0, 1.0, RAIL + .04, 2.24), (2.55, 1.0, RAIL + .04, 2.24)]
SIDE = [(-1.12, 1.0, RAIL + .04, 2.24), (1.12, 1.0, RAIL + .04, 2.24)]
WALLS = [  # place, turn, length, openings: each is built facing +z about its own middle
    ((0, 0, Z), 0, W, FRONT), ((0, 0, -Z), math.pi, W, BACK), ((X, 0, 0), math.pi / 2, D, SIDE), ((-X, 0, 0), -math.pi / 2, D, SIDE)]

def roof_y(x):
    """The roof's line: steep at the ridge, easing out over the eaves."""
    t = min(1.2, abs(x) / (X + EAVE_X)); return H + PEAK * (1 - t) + .30 * t * t - .30 * t + .02

# --- Whole -------------------------------------------------------------------
def wall(b, length, openings, plain=False, soot=1.):
    """One side: limed panels between openings, seen from both sides, in an oak frame."""
    half = length / 2; edges = sorted({-half, half} | {v for c, w, _, _ in openings for v in (c - w / 2, c + w / 2)})
    for a, c in zip(edges, edges[1:]):
        hole = next((o for o in openings if abs((a + c) / 2 - o[0]) < o[1] / 2), None)
        for low, high in (((PLINTH, H),) if not hole else ((PLINTH, hole[2]), (hole[3], H))):
            if high - low > .02: b.panel((a, low, OUT), (c - a, 0, 0), (0, high - low, 0), 'plaster', LIME, cell=.62 if not plain else 3)
        for low, high in (((0, H),) if not hole else ((0, hole[2]), (hole[3], H))):
            if high - low > .02 and not plain: b.panel((c, low, -IN), (a - c, 0, 0), (0, high - low, 0), 'plaster', LIME, cell=.8)
        if not (hole and hole[2] == 0): b.panel((a, FOOT, .075), (c - a, 0, 0), (0, PLINTH - FOOT, 0), 'stone', cell=.62 if not plain else 3); b.panel((a, PLINTH, .075), (c - a, 0, 0), (0, 0, -.075), 'stone', out=(0, 1, 0), cell=2)
    for c, w, foot, head in openings:  # reveals
        for s in (-1, 1): b.panel((c + s * w / 2, foot, -IN), (0, 0, IN + OUT), (0, head - foot, 0), 'plaster' if foot else 'stone', LIME if foot else WHITE, (-s, 0, 0), cell=1)
        b.panel((c - w / 2, head, -IN), (w, 0, 0), (0, 0, IN + OUT), 'plank', DARK, (0, -1, 0), cell=2)
        if foot: b.panel((c - w / 2, foot, -IN), (w, 0, 0), (0, 0, IN + OUT), 'plank', PALE, (0, 1, 0), cell=2)

def frame(b, length, openings, front=False):
    half = length / 2; f = .045  # how far the timber stands proud
    def post(x, low, high, w=.17): b.beam((x, low, f - .03), (x, high, f - .03), w, .15, up=(0, 0, 1), skip=('-u',), ends=False)
    def rail(x0, x1, y, w=.16, d=.17, z=f - .02): b.beam((x0, y, z), (x1, y, z), d, w, skip=('-w',) if z < .1 else (), ends=False)
    doors = [o for o in openings if o[2] == 0]; spans = [(-half, half)] if not doors else [(-half, doors[0][0] - HALF - .1), (doors[0][0] + HALF + .1, half)]
    for a, c in spans: rail(a, c, RAIL - .07, .17)
    rail(-half, half, H - .10, .22, .20)
    blocked = sorted([(c - w / 2, c + w / 2) for c, w, _, _ in openings])
    for c, w, foot, head in openings:
        if foot:
            for s in (-1, 1): post(c + s * (w / 2 + .065), RAIL, H - .2, .13)
            b.beam((c - w / 2 - .15, head + .07, .05), (c + w / 2 + .15, head + .07, .05), .22, .15)
            b.beam((c - w / 2 - .20, foot + .015, .07), (c + w / 2 + .20, foot + .015, .07), .30, .07, 'oak', HONEY)
            b.beam((c, foot + .04, -.05), (c, head, -.05), .05, .05, chamfer=0, ends=False) if w < 1.8 else [b.beam((c + k * w / 6, foot + .04, -.05), (c + k * w / 6, head, -.05), .055, .055, chamfer=0, ends=False) for k in (-1, 1)]
            b.beam((c - w / 2, head - .38, -.05), (c + w / 2, head - .38, -.05), .05, .05, chamfer=0, ends=False)
        else:
            for s in (-1, 1): b.beam((c + s * (HALF + .10), FOOT, .06), (c + s * (HALF + .10), TALL + .04, .06), .20, .26, up=(0, 0, 1), chamfer=.03, skip=('-u',), ends=False)
            b.beam((c - HALF - .30, TALL + .13, .07), (c + HALF + .30, TALL + .13, .07), .30, .20, chamfer=.03)
            b.box((c, -.03, .16), (HALF * 2 + .1, .19, .42), 'stone', skip=('-y', '-z'))
    # Curved braces in the clear bays, struck from the posts to the plate.
    gaps = []; at = -half
    for a, c in blocked + [(half, half)]: gaps.append((at, a)); at = c
    for a, c in gaps:
        if c - a < .42: continue
        lo, hi = a + .10, c - .10
        if c - a > .85: post((a + c) / 2, RAIL, H - .2, .13)
        for s, x0 in ((1, lo), (-1, hi)):
            reach = min(.42, (hi - lo) * .44); pts = [(x0, H - .92), (x0 + s * reach * .30, H - .56), (x0 + s * reach, H - .22)]
            for p, q in zip(pts, pts[1:]): b.beam((*p, f - .035), (*q, f - .035), .11, .10, up=(0, 0, 1), skip=('-u',), ends=False)

def corners(b):
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.beam((sx * (X - .06), PLINTH - .05, sz * (Z - .06)), (sx * (X - .06), H, sz * (Z - .06)), .27, .27, up=(0, 0, 1), chamfer=.03, ends=False)
            for i, (h, k) in enumerate(((.39, .42), (.24, .36), (.25, .40))): b.stone((sx * (X - .07), .055 if i == 0 else .125 + i * .247, sz * (Z - .07)), (k, h, .78 - k), course=i, rough=.008)

def shutter(b, x, foot, head, w, s, swing):
    """A painted board leaf hung open on the wall."""
    with b.frame((x, 0, .085), (0, s * -swing, 0)):
        b.box((s * w / 2, (foot + head) / 2, .01), (w, head - foot, .035), 'plank', GREEN, skip=()); 
        for y in (foot + .20, head - .20): b.box((s * w / 2, y, .040), (w * .94, .075, .025), 'iron', skip=('-z',))

def gable(b, z, s, front):
    """The fan of timbers under the roof's end, with boards between them."""
    n = 6; xs = [-X + W * i / (n * 2) for i in range(n * 2 + 1)]
    with b.frame((0, 0, z), (0, 0 if s > 0 else math.pi, 0)):
        for i, (a, c) in enumerate(zip(xs, xs[1:])):
            ya, yc = roof_y(a) - .06, roof_y(c) - .06; paint = GREEN if (i // 2) % 2 == (0 if front else 1) else CREAM
            pts = [(a, H - .02, 0), (c, H - .02, 0), (c, yc, 0), (a, ya, 0)]
            b.face(pts, [b.uv('plank', y - H + i * .37, .02 + (x - a) / (c - a) * .96) for x, y, _ in pts], paint, out=(0, 0, 1))
        b.beam((-X - .28, H + .03, .07), (X + .28, H + .03, .07), .24, .23, chamfer=.03)
        b.beam((0, H + .1, .05), (0, roof_y(0) - .1, .05), .20, .16, up=(0, 0, 1), ends=False, skip=('-u',))
        for k in (-1, 1):
            b.beam((k * 2.7, H + .1, .05), (k * .55, roof_y(.55) - .16, .05), .15, .14, up=(0, 0, 1), ends=False, skip=('-u',))
            b.beam((k * 1.35, H + .1, .055), (k * 1.35, roof_y(1.35) - .1, .055), .13, .13, up=(0, 0, 1), ends=False, skip=('-u',))
            for i in range(-4, 5): pass
        for i in range(11): x = -X + .1 + i * (W - .2) / 10; b.box((x, H - .16, .11), (.12, .15, .20), 'oak', skip=())
        if not front: return
        # The loft door, its hoist and the sack that is always on its way up.
        b.box((0, H + .86, .115), (.92, 1.12, .05), 'plank', HONEY, skip=('-z',)); b.box((0, H + .86, .15), (.055, 1.12, .03), 'oak2', DARK, skip=('-z',))
        for x in (-.50, .50): b.beam((x, H + .28, .12), (x, H + 1.45, .12), .10, .11, up=(0, 0, 1), ends=False)
        b.beam((-.62, H + 1.47, .12), (.62, H + 1.47, .12), .14, .11)
        for y in (H + .56, H + 1.17):
            for k in (-1, 1): b.box((k * .27, y, .150), (.32, .055, .02), 'iron', skip=('-z',))
        b.beam((0, H + 1.78, -.1), (0, H + 1.78, .86), .13, .15, chamfer=.025); b.beam((0, H + 1.50, .1), (0, H + 1.74, .50), .08, .08, ends=False)
        b.turned((0, H + 1.60, .74), [(.0, -.03), (.085, -.03), (.06, 0), (.085, .03), (0, .03)], 'iron', 8, turn=(0, 0, math.pi / 2))
        b.beam((0, H + .93, .83), (0, H + 1.60, .83), .022, .022, 'cloth', HONEY, chamfer=0, ends=False)
        b.turned((0, H + .45, .83), [(.0, 0), (.13, .02), (.185, .16), (.16, .33), (.05, .43), (.085, .50)], 'cloth', 8, tint(0xc9a468), caps=False)

def tiles(b, x0, x1, z0, z1, s, courses, bays, loose=.012, colour=GLAZE, y=roof_y, gone=()):
    """Overlapping courses from eave to ridge on the slope toward `s`."""
    for r in range(courses):
        a, c = x1 + (x0 - x1) * r / courses, x1 + (x0 - x1) * (r + 1.32) / courses; c = max(c, 0.0)
        cuts = [z0 + (z1 - z0) * (i + (.5 if r % 2 and 0 < i < bays else 0)) / bays for i in range(bays + 1)]; shift = b.rng.uniform(0, 4)
        for i, (p, q) in enumerate(zip(cuts, cuts[1:])):
            if (r, i) in gone: continue
            lift = .052 + b.j(loose); k = 1 + b.j(.10); paint = tuple(min(1, v * k) for v in colour); low, high = y(a) + lift, y(c) + .006
            pts = [(s * a, low, p), (s * a, low, q), (s * c, high, q), (s * c, high, p)]
            b.face(pts, [b.uv('tile', shift + p, 0), b.uv('tile', shift + q, 0), b.uv('tile', shift + q, 1), b.uv('tile', shift + p, 1)], paint, out=(s * .3, 1, 0))
            b.face([(s * a, low - .055, p), (s * a, low - .055, q), (s * a, low, q), (s * a, low, p)], [b.uv('tile', shift + v, .10 + h) for v, h in ((p, 0), (q, 0), (q, .1), (p, .1))], tuple(v * .55 for v in paint), out=(s, 0, 0))

def ridge(b, z0, z1, count, y, r=.13, colour=GLAZE):
    for i in range(count):
        a, c = z0 + (z1 - z0) * i / count, z0 + (z1 - z0) * (i + 1.12) / count; k = 1 + b.j(.1)
        with b.frame((0, y + b.j(.008), (a + c) / 2), (math.pi / 2, 0, 0)): b.turned((0, 0, 0), [(r * 1.10, -(c - a) / 2), (r * .94, (c - a) / 2)], 'tile', 5, tuple(min(1, v * k * .92) for v in colour), arc=math.pi * 1.1, start=math.pi * .95, caps=False)

def roof(b):
    ez = Z + EAVE_Z; ex = X + EAVE_X
    for s in (-1, 1):
        tiles(b, 0, ex, -ez, ez, s, 10, 5)
        for z0, z1, out in ((-ez, ez, (0, -1, 0)),):  # boards under the eaves
            b.panel((s * (X - .05), roof_y(X) - .10, z0), (0, 0, z1 - z0), (s * (EAVE_X + .02), roof_y(ex) - roof_y(X) + .06, 0), 'plank', DARK, out, cell=1.2)
        for i in range(8): z = -Z + .12 + i * (D - .24) / 7; b.beam((s * (X - .05), roof_y(X) - .15, z), (s * (ex - .03), roof_y(ex) - .08, z), .10, .12, chamfer=0, skip=('+u',))
        for sz in (-1, 1):  # barge boards and the soffit over each gable
            pts = [(0, roof_y(0) - .10), (s * ex * .34, roof_y(ex * .34) - .10), (s * ex * .68, roof_y(ex * .68) - .10), (s * (ex + .02), roof_y(ex) - .06)]
            for p, q in zip(pts, pts[1:]):
                b.beam((*p, sz * (ez - .02)), (*q, sz * (ez - .02)), .075, .25, 'oak', HONEY, chamfer=.014, up=(0, 1, 0), ends=False)
                b.panel((p[0], p[1] + .02, sz * (Z - .05)), (0, 0, sz * (EAVE_Z + .02)), (q[0] - p[0], q[1] - p[1], 0), 'plank', DARK, (0, -1, 0), cell=3)
    for sz in (-1, 1): b.beam((0, roof_y(0) - .36, sz * (ez + .035)), (0, roof_y(0) + .30, sz * (ez + .035)), .15, .07, chamfer=.02, up=(0, 0, 1)); b.turned((0, roof_y(0) + .30, sz * (ez + .035)), [(0, 0), (.055, .06), (.03, .13), (0, .19)], 'brass', 6, caps=False)
    ridge(b, -ez + .02, ez - .02, 9, roof_y(0) + .02)

def ceiling(b):
    b.panel((-X, H - .06, -Z), (W, 0, 0), (0, 0, D), 'plank', tint(0xbb9468), (0, -1, 0), cell=1.1, fit=False) if False else None
    for i in range(7): z = -Z + D * i / 7; b.panel((-X, H - .06, z), (W, 0, 0), (0, 0, D / 7), 'plank', tint(0xc9a274), (0, -1, 0), cell=1.35)
    for i in range(5): x = -X + W * (i + .5) / 5; b.beam((x, H - .15, -Z), (x, H - .15, Z), .18, .18, chamfer=.025, skip=('+u',), ends=False)

def lantern_roof(b, y):
    """The slatted cupola that lets the market's heat out, under its brass scales."""
    b.box((0, y + .06, 0), (1.02, .50, 1.62), 'plank', DARK, skip=('-y', '+y'))
    for sx in (-1, 1):
        for sz in (-1, 1): b.beam((sx * .48, y - .2, sz * .78), (sx * .48, y + .78, sz * .78), .12, .12, up=(0, 0, 1), ends=False)
        for i in range(4): b.box((sx * .47, y + .38 + i * .10, 0), (.028, .085, 1.46), 'plank', CREAM, turn=(0, 0, sx * -.6))
        for i in range(4): b.box((0, y + .38 + i * .10, sx * .77), (.86, .085, .028), 'plank', CREAM, turn=(sx * .6, 0, 0))
    b.box((0, y + .54, 0), (.80, .46, 1.40), 'plank', tint(0x33281d), skip=('-y', '+y')); b.box((0, y + .80, 0), (1.12, .08, 1.74), 'oak')
    cap = lambda x: y + 1.30 - abs(x) * .62
    for s in (-1, 1):
        tiles(b, 0, .74, -1.0, 1.0, s, 3, 2, .006, y=cap)
        b.panel((0, cap(0) - .04, -.98), (0, 0, 1.96), (s * .73, cap(.73) - cap(0), 0), 'plank', DARK, (0, -1, 0), cell=3)
    for sz in (-1, 1): b.face([(-.62, y + .84, sz * .84), (.62, y + .84, sz * .84), (0, cap(0) - .03, sz * .84)], [b.uv('plank', 0, 0), b.uv('plank', 1.2, 0), b.uv('plank', .6, 1)], GREEN, out=(0, 0, sz))
    ridge(b, -1.0, 1.0, 3, cap(0) + .01, .085)
    b.beam((0, y + 1.3, 0), (0, y + 2.02, 0), .045, .045, 'brass', chamfer=0); b.beam((0, y + 1.90, -.42), (0, y + 1.90, .42), .035, .045, 'brass', chamfer=0); b.turned((0, y + 2.0, 0), [(0, 0), (.06, .05), (0, .13)], 'brass', 6, caps=False)
    for s in (-1, 1):
        for k in (-1, 1): b.beam((0, y + 1.88, s * .40), (0, y + 1.60, s * .40 + k * .13), .012, .012, 'brass', chamfer=0, ends=False)
        b.turned((0, y + 1.55, s * .40), [(0, 0), (.10, .012), (.155, .05)], 'brass', 8, caps=False); b.turned((0, y + 1.60, s * .40), [(.150, 0), (0, -.03)], 'brass', 8, caps=False)

def awning(b, x, w, colours, torn=False):
    """Striped cloth over a shop window, sagging between its poles, with a scalloped hem."""
    n = 8; rows = []; top, out = 2.72, 1.02; zs = (0, .28, .58, .84, 1.0)
    for r, t in enumerate(zs): rows.append([(x - w / 2 + w * i / n, top - .46 * t - .075 * math.sin(math.pi * t) * (1 + .3 * math.sin(i * 1.9)) + .012 * math.sin(i * 2.6), .10 + out * t) for i in range(n + 1)])
    b.cloth(rows, colours); hem = rows[-1]
    for i in range(n):
        a, c = Vector(hem[i]), Vector(hem[i + 1]); mid = (a + c) / 2; paint = colours[i % len(colours)]; pts = [a, mid + Vector((0, 0, .0)), c, c + Vector((0, -.12, .015)), mid + Vector((0, -.215, .035)), a + Vector((0, -.12, .015))]
        uvs = [b.uv('cloth', p.x, .9 - (a.y - p.y) * 2) for p in pts]
        b.face(pts, uvs, paint, out=(0, 0, 1)); b.face(pts, uvs, tuple(v * .7 for v in paint), out=(0, 0, -1))
    b.beam((x - w / 2 - .05, top - .475, .10 + out - .01), (x + w / 2 + .05, top - .475, .10 + out - .01), .055, .055, 'oak2', chamfer=0)
    b.beam((x - w / 2 - .05, top + .02, .11), (x + w / 2 + .05, top + .02, .11), .08, .09, 'oak2')
    for s in (-1, 1): e = x + s * (w / 2 - .02); b.beam((e, 1.62, .07), (e, top - .50, .10 + out - .03), .05, .05, 'iron', chamfer=0, ends=False)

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

APPLE, PEAR, ORANGE, PLUM, CABBAGE, LOAF = [tint(0xc94a34), tint(0xb8382c), tint(0xd9763c)], [tint(0xb9bf4e), tint(0xa3b144)], [tint(0xe8943a), tint(0xdd8230)], [tint(0x6c3f63), tint(0x7f4a68)], [tint(0x7fa050), tint(0x93b263)], [tint(0xc98f4e), tint(0xb67d42)]

def counter(b, x, w, goods):
    """The board let down from the shop window, on trestles, set out with the day's stock."""
    z, y = .50, .80; b.box((x, y, z), (w, .055, .66), 'plank', PALE, chamfer=0); b.box((x, y - .10, z + .29), (w - .12, .13, .035), 'oak', HONEY)
    for s in (-1, 1):
        for k in (-1, 1): b.beam((x + s * (w / 2 - .16), FOOT, z + k * .27), (x + s * (w / 2 - .20), y - .03, z + k * .17), .075, .075, chamfer=0, ends=False)
        b.beam((x + s * (w / 2 - .17), .26, z - .23), (x + s * (w / 2 - .17), .26, z + .23), .05, .05, chamfer=0, ends=False)
    n = len(goods)
    for i, heap in enumerate(goods): crate(b, (x + (i - (n - 1) / 2) * (w - .06) / n, y + .055, z + .04), ((w - .16) / n, .15, .46), (.24, 0, 0), heap, (3, 3), .068)

def barrel(b, at, r=.24, h=.66, turn=(0, 0, 0), heap=None):
    with b.frame(at, turn):
        b.turned((0, 0, 0), [(r * .84, 0), (r, h * .5), (r * .84, h)], 'plank', 10, HONEY, caps=heap is None)
        for y, k in ((.10, .905), (.90, .905), (.36, 1.0), (.64, 1.0)): b.turned((0, h * y - .02, 0), [(r * k + .010, 0), (r * k + .010, .04)], 'iron', 10, caps=False)
        if heap:
            b.turned((0, h * .9, 0), [(r * .8, 0), (0, .01)], 'end', 10, caps=False)
            for i in range(6): a = i * math.tau / 5; k = 0 if i == 5 else r * .52; b.fruit((math.cos(a) * k, h + (.05 if i == 5 else .0), math.sin(a) * k), .085, b.rng.choice(heap))

def sack(b, at, r=.19, h=.40, turn=(0, 0, 0)): b.turned(at, [(r * .7, 0), (r, h * .22), (r * .92, h * .6), (r * .30, h * .86), (r * .42, h * .96), (r * .2, h)], 'cloth', 8, tint(0xd9bf90), turn, caps=False)

def lamp(b, at):
    x, y, z = at; b.beam((x, y + .30, .02), (x, y + .30, z + .02), .045, .055, 'iron', chamfer=0); b.beam((x, y + .10, .04), (x, y + .27, z - .06), .03, .03, 'iron', chamfer=0, ends=False)
    b.turned((x, y - .10, z), [(.05, -.03), (.095, 0), (.095, .02)], 'iron', 6); b.turned((x, y - .08, z), [(.070, 0), (.085, .20)], 'lamp', 6, caps=False)
    for i in range(3): a = i * math.tau / 3; b.beam((x + math.cos(a) * .08, y - .08, z + math.sin(a) * .08), (x + math.cos(a) * .095, y + .13, z + math.sin(a) * .095), .014, .014, 'iron', chamfer=0, ends=False)
    b.turned((x, y + .12, z), [(.13, 0), (.06, .08), (.02, .10), (.02, .17)], 'iron', 6)

def whole():
    b = Build(11)
    for at, turn, length, openings in WALLS:
        with b.frame(at, (0, turn, 0)): wall(b, length, openings); frame(b, length, openings, turn == 0)
    corners(b); ceiling(b); gable(b, Z + .03, 1, True); gable(b, -Z - .03, -1, False); roof(b); lantern_roof(b, roof_y(0) - .16)
    with b.frame((0, 0, Z)):
        awning(b, -2.42, 2.55, (GREEN, CREAM)); awning(b, 2.80, 2.05, (RED, CREAM)); counter(b, -2.42, 2.1, (APPLE, CABBAGE, ORANGE)); counter(b, 2.80, 1.6, (LOAF, PLUM))
        lamp(b, (-.62, 1.72, .30)); lamp(b, (1.62, 1.72, .30))
        for x, s in ((-3.58, -1), (3.70, 1)): shutter(b, x, RAIL, 2.36, .32, s, .22)
        for x, s in ((-1.27, 1), (1.90, -1)): shutter(b, x, RAIL, 2.36, .30, s, .10)
        barrel(b, (-3.86, SOIL, .30), heap=APPLE); sack(b, (1.62, SOIL, .34)); sack(b, (1.36, SOIL, .62), .15, .30, (0, .4, 0))
    for at, turn, length, openings in WALLS[1:]:
        with b.frame(at, (0, turn, 0)):
            for c, w, foot, head in openings:
                for s in (-1, 1): shutter(b, c + s * (w / 2 + .04), foot, head, .34, s, .16)
    with b.frame((0, 0, -Z), (0, math.pi, 0)): crate(b, (1.35, SOIL, .32), (.52, .36, .42), (0, .15, 0)); crate(b, (1.28, SOIL + .37, .30), (.42, .28, .36), (0, -.3, 0), CABBAGE, (2, 2), .10); barrel(b, (-1.3, SOIL, .30)); sack(b, (-.95, SOIL, .34))
    return b

def far():
    """Seen from past the next shop: the same outline and colours, none of the joinery."""
    b = Build(12); ez, ex = Z + EAVE_Z, X + EAVE_X
    for at, turn, length, openings in WALLS:
        with b.frame(at, (0, turn, 0)):
            wall(b, length, openings, True); half = length / 2
            for x in [-half + .02, half - .02] + [c + s * (w / 2 + .08) for c, w, _, _ in openings for s in (-1, 1)]: b.panel((x - .08, RAIL, .06), (.16, 0, 0), (0, H - RAIL, 0), 'oak', out=(0, 0, 1), cell=9)
            for y in (RAIL - .15, H - .22): b.panel((-half, y, .07), (length, 0, 0), (0, .20, 0), 'oak', out=(0, 0, 1), cell=9)
            for c, w, foot, head in openings:
                if foot:
                    for s in (-1, 1): b.panel((c + s * (w / 2 + .20) - .16, foot, .09), (.32, 0, 0), (0, head - foot, 0), 'plank', GREEN, (0, 0, 1), cell=9)
    for s in (-1, 1):
        for r in range(5):
            a, c = ex * (1 - r / 5), ex * (1 - (r + 1) / 5); pts = [(s * a, roof_y(a) + .05, -ez), (s * a, roof_y(a) + .05, ez), (s * c, roof_y(c) + .05, ez), (s * c, roof_y(c) + .05, -ez)]
            b.face(pts, [b.uv('tile', -ez, 0), b.uv('tile', ez, 0), b.uv('tile', ez, 1), b.uv('tile', -ez, 1)], GLAZE, out=(0, 1, 0))
        b.panel((s * (X - .05), roof_y(X) - .10, -ez), (0, 0, ez * 2), (s * EAVE_X, -.1, 0), 'plank', DARK, (0, -1, 0), cell=9)
    for sz in (-1, 1):
        with b.frame((0, 0, sz * (Z + .04)), (0, 0 if sz > 0 else math.pi, 0)):
            for i in range(6):
                a, c = -X + W * i / 6, -X + W * (i + 1) / 6; pts = [(a, H, 0), (c, H, 0), (c, roof_y(c) - .05, 0), (a, roof_y(a) - .05, 0)]; b.face(pts, [b.uv('plank', y, (x - a) / (c - a)) for x, y, _ in pts], GREEN if i % 2 else CREAM, out=(0, 0, 1))
            for s in (-1, 1): b.beam((0, roof_y(0) - .1, EAVE_Z), (s * ex, roof_y(ex) - .06, EAVE_Z), .07, .26, 'oak', HONEY, chamfer=0, ends=False)
    y = roof_y(0) - .16; b.box((0, y + .4, 0), (1.0, .85, 1.6), 'plank', tint(0xa89878), skip=('-y',))
    for s in (-1, 1): b.face([(s * .74, y + .88, -1), (s * .74, y + .88, 1), (0, y + 1.33, 1), (0, y + 1.33, -1)], [b.uv('tile', 0, 0), b.uv('tile', 2, 0), b.uv('tile', 2, 1), b.uv('tile', 0, 1)], GLAZE, out=(0, 1, 0))
    b.beam((0, y + 1.3, 0), (0, y + 2.1, 0), .05, .05, 'brass', chamfer=0, ends=False); b.box((0, y + 1.88, 0), (.04, .05, .84), 'brass')
    with b.frame((0, 0, Z)):
        for x, w, paint in ((-2.42, 2.55, GREEN), (2.80, 2.05, RED)):
            for i in range(8):
                a, c = x - w / 2 + w * i / 8, x - w / 2 + w * (i + 1) / 8; k = CREAM if i % 2 else paint
                for pts, way in (([(a, 2.72, .1), (c, 2.72, .1), (c, 2.24, 1.12), (a, 2.24, 1.12)], (0, 1, 0)), ([(a, 2.24, 1.12), (c, 2.24, 1.12), (c, 2.06, 1.14), (a, 2.06, 1.14)], (0, 0, 1))): b.face(pts, [b.uv('cloth', p[0], .2 + .6 * (i > 1)) for i, p in enumerate(pts)], k, out=way)
            b.box((x, .80, .50), (w - .45, .08, .66), 'plank', PALE)
            for i, heap in enumerate((APPLE, CABBAGE, ORANGE) if w > 2.3 else (LOAF, PLUM)): n = 3 if w > 2.3 else 2; b.box((x + (i - (n - 1) / 2) * (w - .5) / n, .95, .52), ((w - .6) / n, .20, .48), 'skin', heap[0], skip=('-y',))
    return b

# --- Ruin --------------------------------------------------------------------
CHAR, ASH, SOOT, DULL = tint(0x5a4a40), tint(0xa79f90), tint(0x6f6458), tint(0x5b7f6d)

def broken(b, length, openings, height, skin):
    """A wall after the fall: a rubble core under torn plaster, both cut to ragged heights."""
    half = length / 2; n = max(6, round(length / .27)); xs = sorted({round(-half + length * i / n, 4) for i in range(n + 1)} | {round(v, 4) for c, w, _, _ in openings for v in (c - w / 2, c + w / 2)}); xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > .03]
    top = {x: max(.30, height(x) + b.j(.10)) for x in xs}; peel = {x: max(PLINTH, min(top[x] - .10, skin(x) + b.j(.12))) for x in xs}; core, face = -.03, .035
    def strip(x0, x1, low, h0, h1, z, way, kind, paint=ASH):
        if max(h0, h1) - low < .03: return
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
        for s in (-1, 1): x = c + s * w / 2; h = min(top.get(round(x, 4), 1), 3); b.panel((x, foot, -.24), (0, 0, .30), (0, max(.05, h - foot), 0), 'stone', ASH, (-s, 0, 0), cell=.9)
    for s in (-1, 1): h = top[xs[0] if s < 0 else xs[-1]]; b.panel((s * half, 0, -.24), (0, 0, .30), (0, h, 0), 'stone', ASH, (s, 0, 0), cell=.9)

def bump(x, *hills):
    """Wall heights as hills: (centre, half width, height) over a low ruin."""
    return max([.62] + [h - max(0, abs(x - c) - w) * 2.6 for c, w, h in hills])

def ruin():
    b = Build(23)
    profile = [((-3.72, .30, 3.05), (-1.05, .40, 2.62), (1.55, .16, 2.55), (3.95, .22, 2.0)), ((3.4, .75, 3.1), (1.2, .5, 2.75), (-3.75, .2, 1.5), (-1.3, .3, 1.15)), ((-1.95, .55, 1.7), (2.1, .40, 1.2), (0, .2, 1.45)), ((-2.0, .55, 3.0), (.1, .32, 2.2), (2.1, .45, 3.0))]
    for (at, turn, length, openings), hills in zip(WALLS, profile):
        with b.frame(at, (0, turn, 0)): broken(b, length, openings, lambda x, k=hills: bump(x, *k), lambda x, k=hills: bump(x, *k) - .28 - .34 * abs(math.sin(x * 2.3 + turn)))
    # What the fire left standing: posts, the door's frame, one corner of the roof.
    for sx, sz, h in ((-1, 1, 3.1), (-1, -1, H), (1, 1, 1.7), (1, -1, 1.15)): b.beam((sx * (X - .06), .5, sz * (Z - .06)), (sx * (X - .06), h, sz * (Z - .06)), .25, .25, 'oak2', CHAR, up=(0, 0, 1), chamfer=.03)
    with b.frame((0, 0, Z)):
        for s in (-1, 1): b.beam((DOOR + s * (HALF + .10), FOOT, .06), (DOOR + s * (HALF + .10) + .03 * s, TALL + (.10 if s < 0 else -.02), .06), .20, .24, 'oak2', tint(0x7d6250), up=(0, 0, 1), chamfer=.03)
        b.beam((DOOR - HALF - .34, TALL + .22, .07), (DOOR + HALF + .30, TALL + .06, .07), .28, .19, 'oak2', tint(0x7d6250), chamfer=.03); b.box((DOOR, -.03, .16), (HALF * 2 + .1, .19, .42), 'stone', ASH, skip=('-y', '-z'))
    y = H - .10
    b.beam((-X, y, -Z), (-X, y, Z - .5), .20, .22, 'oak2', CHAR); b.beam((-X, y, -Z), (-X + 2.3, y - .02, -Z), .20, .22, 'oak2', CHAR)
    apex = (-1.2, roof_y(1.2) - .15)
    for i, z in enumerate((-Z + .05, -Z + .85, -Z + 1.65, -Z + 2.5)):
        k = (1., .92, .70, .45)[i]; foot = Vector((-X - .32, roof_y(X + .32) - .08, z)); tip = foot.lerp(Vector((apex[0], apex[1], z)), k); b.beam(foot, tip, .11, .14, 'oak2', CHAR, chamfer=0)
    tiles(b, 2.62, X + EAVE_X, -Z - EAVE_Z, -Z + 1.75, -1, 5, 2, .03, DULL, gone={(4, 1), (3, 1)})
    b.panel((-X - EAVE_X + .02, roof_y(X + EAVE_X) - .03, -Z - EAVE_Z), (0, 0, 2.1), (1.35, roof_y(X + EAVE_X - 1.35) - roof_y(X + EAVE_X), 0), 'plank', SOOT, (0, -1, 0), cell=.9)
    # One awning still hangs by a corner over its broken counter.
    with b.frame((0, 0, Z)):
        rag = [[(-3.55 + i * .30, 2.36 - .10 * i + .05 * math.sin(i * 2), .10 + .03 * math.sin(i)) for i in range(6)], [(-3.62 + i * .29, 2.02 - .16 * i + .06 * math.sin(i * 3), .22 + .07 * math.sin(i * 1.7)) for i in range(6)], [(-3.60 + i * .27, 1.60 - .13 * i + (.20 if i % 2 else -.12), .20 + .05 * math.cos(i * 2.2)) for i in range(6)]]
        b.cloth(rag, (tint(0x5d8a72), tint(0xc9bfa6))); b.beam((-3.75, 2.44, .11), (-1.75, 1.80, .14), .08, .09, 'oak2', CHAR)
    solid = [b.pieces[0]]
    # Everything else falls: it is dropped from where it stood and left where it lands.
    def loose(name): p = b.piece(name); return p
    r = b.rng; pieces = []
    def drop(make, name='loose'): pieces.append(loose(name)); make()
    lanes = [(-X + .62, 'z'), (X - .62, 'z')]
    for i in range(30):
        side = i % 4; along = r.uniform(-.8, .8); at = {0: (-X + .55 + r.random() * .3, r.uniform(.7, 1.9), along * (Z - .6)), 1: (X - .55 - r.random() * .3, r.uniform(.7, 1.9), along * (Z - .6)), 2: (along * (X - .7), r.uniform(.6, 1.6), -Z + .5 + r.random() * .25), 3: (r.choice((-1, 1)) * r.uniform(1.9, X - .7), r.uniform(.6, 1.6), Z - .6)}[side]
        drop(lambda: b.stone(at, (r.uniform(.24, .46), r.uniform(.18, .27), r.uniform(.20, .30)), (b.j(1), b.j(3), b.j(1)), ASH, .03))
    for i in range(9):  # outside, against the wall
        side = i % 3; at = {0: (r.choice((r.uniform(-3.7, -2.7), r.uniform(2.1, 3.8))), .9, Z + .42), 1: (X + .36, .9, b.j(2.0)), 2: (b.j(3.4), .9, -Z - .38)}[side]
        drop(lambda: b.stone(at, (r.uniform(.22, .40), r.uniform(.16, .25), r.uniform(.18, .27)), (b.j(1), b.j(3), b.j(1)), ASH, .03))
    for a, c, k in (((-3.3, 1.5, -1.4), (-2.9, 2.5, 1.5), .19), ((3.0, 1.0, -1.7), (3.45, 2.0, 1.2), .20), ((3.3, 2.4, 1.3), (2.6, 2.6, -1.9), .15), ((-1.6, 1.2, -1.95), (1.4, 1.9, -1.75), .19), ((1.0, 2.6, -1.8), (3.6, 2.9, -1.6), .13), ((-3.4, 3.2, .3), (-3.0, 3.4, 2.0), .13), ((2.0, 1.4, 1.75), (3.6, 1.9, 1.85), .13)):
        drop(lambda: b.beam(a, c, k, k * 1.05, 'oak2', CHAR, chamfer=.02, taper=.93), 'beam')
    for at, turn in (((3.05, 1.7, -.5), (.2, .3, -.5)), ((-2.7, 1.9, 1.0), (.1, -.4, .5)), ((2.2, 2.9, -1.75), (-.5, .2, .1))):  # slabs of roof come down in one piece
        def slab():
            with b.frame(at, turn):
                b.box((0, -.05, 0), (.95, .045, 1.05), 'plank', SOOT)
                for q in range(3): 
                    for s in (0, 1):
                        if q == 2 and s: continue
                        x = .50 - q * .31; pts = [(x, .055, -.55 + s * .55), (x, .055, s * .55), (x - .42, .02, s * .55), (x - .42, .02, -.55 + s * .55)]; b.face(pts, [b.uv('tile', p[2], 0 if i < 2 else 1) for i, p in enumerate(pts)], DULL, out=(0, 1, 0)); b.face([(x, .055, -.55 + s * .55), (x, .055, s * .55), (x, 0, s * .55), (x, 0, -.55 + s * .55)], [b.uv('tile', 0, .1)] * 4, tint(0x38493f), out=(1, 0, 0))
        drop(slab, 'slab')
    for i in range(22):
        at = (r.choice((-1, 1)) * r.uniform(2.3, 3.6), r.uniform(1.4, 2.6), b.j(1.9)) if i < 13 else (r.uniform(-3.6, 3.6), 1.2, r.choice((-1, 1)) * (Z + .5))
        def tile():
            with b.frame(at, (b.j(1), b.j(3), b.j(1))):
                k = r.randrange(16) * 64 / PER_TILE; pts = [(-.14, 0, .2), (.14, 0, .2), (.14, 0, -.2), (-.14, 0, -.2)]; uvs = [b.uv('tile', k, .12), b.uv('tile', k + .27, .12), b.uv('tile', k + .27, 1), b.uv('tile', k, 1)]
                b.face([(x, .018, z) for x, _, z in pts], uvs, DULL, out=(0, 1, 0)); b.face([(x, -.018, z) for x, _, z in pts], uvs, tint(0x4d5a50), out=(0, -1, 0))
                for p, q in zip(pts, pts[1:] + pts[:1]): b.face([(p[0], -.018, p[2]), (q[0], -.018, q[2]), (q[0], .018, q[2]), (p[0], .018, p[2])], [b.uv('tile', k, .5)] * 4, DULL, out=((p[0] + q[0]), 0, (p[2] + q[2])))
        drop(tile, 'tile')
    drop(lambda: (b.box((-3.15, .95, Z + .55), (1.25, .055, .60), 'plank', SOOT, (.1, .1, .35)), b.beam((-3.6, .5, Z + .4), (-3.55, .95, Z + .5), .07, .07, 'oak2', CHAR, chamfer=0)), 'counter')
    drop(lambda: crate(b, (3.0, .5, Z + .46), (.50, .24, .42), (.5, .5, .9)), 'crate'); drop(lambda: barrel(b, (-3.75, .7, Z + .45), turn=(.3, 0, 1.4)), 'barrel')
    drop(lambda: (b.box((2.55, 2.5, -1.1), (.95, .60, 1.2), 'plank', SOOT, (.3, .5, .25)), b.beam((2.55, 2.5, -1.1), (2.75, 3.3, -1.0), .05, .05, 'brass', chamfer=0)), 'cupola')
    # The way in and the middle of the room stay clear, as they do in the game's collision.
    settle(pieces, solid, SOIL, [((0, -.1, 0), (W, .2, D)), ((0, 1.5, .15), (4.7, 3, 2.5)), ((DOOR, 1.5, 2.2), (2.0, 3, 2.7)), ((-1.35, .6, Z + .5), (1.95, 1.2, .8))])
    b.pieces = [p for p in b.pieces if p.faces and all(v.y > -.4 and abs(v.x) < 5.4 and abs(v.z) < 4.2 for f in p.faces for v in f[0])]; print('KEPT', len(b.pieces) - 1, 'of', len(pieces), 'fallen pieces')
    return b

def ruin_far():
    b = Build(23); profile = [((-3.72, .30, 3.05), (-1.05, .40, 2.62), (1.55, .16, 2.55), (3.95, .22, 2.0)), ((3.4, .75, 3.1), (1.2, .5, 2.75), (-3.75, .2, 1.5), (-1.3, .3, 1.15)), ((-1.95, .55, 1.7), (2.1, .40, 1.2), (0, .2, 1.45)), ((-2.0, .55, 3.0), (.1, .32, 2.2), (2.1, .45, 3.0))]
    for (at, turn, length, openings), hills in zip(WALLS, profile):
        with b.frame(at, (0, turn, 0)):
            n = 12; xs = [-length / 2 + length * i / n for i in range(n + 1)]
            for a, c in zip(xs, xs[1:]):
                hole = next((o for o in openings if abs((a + c) / 2 - o[0]) < o[1] / 2), None); h0, h1 = bump(a, *hills), bump(c, *hills)
                if hole and hole[2] == 0: continue
                if hole: h0, h1 = min(h0, hole[2]), min(h1, hole[2])
                for z, way in ((.03, 1), (-.24, -1)): b.face([(a, 0, z), (c, 0, z), (c, h1, z), (a, h0, z)], [b.uv('plaster', a, 0), b.uv('plaster', c, 0), b.uv('plaster', c, min(1, h1 / 2)), b.uv('plaster', a, min(1, h0 / 2))], tint(0xb9ae9b), out=(0, 0, way))
                b.face([(a, h0, .03), (c, h1, .03), (c, h1, -.24), (a, h0, -.24)], [b.uv('stone', 0, .5)] * 4, ASH, out=(0, 1, 0))
                b.panel((a, FOOT, .09), (c - a, 0, 0), (0, min(PLINTH, h0, h1) - FOOT, 0), 'stone', out=(0, 0, 1), cell=9)
    for sx, sz, h in ((-1, 1, 3.1), (-1, -1, H), (1, 1, 1.7), (1, -1, 1.15)): b.beam((sx * (X - .06), .5, sz * (Z - .06)), (sx * (X - .06), h, sz * (Z - .06)), .25, .25, 'oak2', CHAR, up=(0, 0, 1), chamfer=0, ends=False)
    for s in (-1, 1): b.beam((DOOR + s * .85, 0, Z + .06), (DOOR + s * .85, TALL + .1, Z + .06), .2, .24, 'oak2', CHAR, up=(0, 0, 1), chamfer=0, ends=False)
    b.beam((DOOR - 1.1, TALL + .2, Z + .07), (DOOR + 1.05, TALL + .06, Z + .07), .28, .19, 'oak2', CHAR, chamfer=0)
    pts = [(-X - EAVE_X, roof_y(X + EAVE_X), -Z - EAVE_Z), (-X - EAVE_X, roof_y(X + EAVE_X), -Z + 1.75), (-3.0, roof_y(3.0), -Z + 1.2), (-2.62, roof_y(2.62), -Z - EAVE_Z)]
    for way in (1, -1): b.face(pts, [b.uv('tile', 0, 0), b.uv('tile', 2, 0), b.uv('tile', 2, 1), b.uv('tile', 0, 1)], DULL, out=(0, way, 0))
    for sx in (-1, 1): b.turned((sx * 3.1, -.02, -.4), [(.9, 0), (.5, .3), (0, .42)], 'stone', 6, SOOT, caps=False)
    return b

def mended():
    """Laid over the whole shop once the town has raised it again: fresh boards, new tiles, flags."""
    b = Build(31); new, bright = tint(0xffe6b8), tint(0x8fd0ae)
    for s, r, z, w in ((1, 2, .9, .58), (1, 5, -1.3, .87), (-1, 3, 1.5, .58), (-1, 6, -.4, .87), (1, 7, 1.7, .58), (-1, 1, -2.0, .87)):
        ex = X + EAVE_X; a, c = ex * (1 - r / 10), ex * (1 - (r + 1.3) / 10); y0, y1 = roof_y(a) + .085, roof_y(c) + .032; pts = [(s * a, y0, z), (s * a, y0, z + w), (s * c, y1, z + w), (s * c, y1, z)]
        b.face(pts, [b.uv('tile', .0, 0), b.uv('tile', w, 0), b.uv('tile', w, 1), b.uv('tile', .0, 1)], bright, out=(0, 1, 0))
    for (at, turn), spots in (((WALLS[0][0], 0), ((-3.72, 1.6, .5, .95),)), ((WALLS[2][0], WALLS[2][1]), ((0, 1.65, .8, .6),)), ((WALLS[3][0], WALLS[3][1]), ((0, 1.45, .8, .75),)), ((WALLS[1][0], WALLS[1][1]), ((1.28, 1.7, .9, .6),))):
        with b.frame(at, (0, turn, 0)):
            for x, y, w, h in spots:
                n = max(2, round(h / .19))
                for i in range(n): b.box((x + b.j(.03), y + (i - (n - 1) / 2) * .195, .045), (w + b.j(.08), .18, .035), 'plank', new, (0, 0, b.j(.03)), skip=('-z',))
    # Flags from the hoist to the eaves, one colour from each household that laid a piece.
    flags = [tint(v) for v in (0xd2573f, 0xf2c14e, 0x4f9276, 0x5b86b5, 0xf4ead0, 0x9a5c93)]; top = Vector((0, H + 1.72, Z + .62))
    for s in (-1, 1):
        end = Vector((s * (X + .30), H - .02, Z + .50)); n = 11; line = [top.lerp(end, i / n) - Vector((0, .42 * math.sin(math.pi * i / n), 0)) for i in range(n + 1)]
        for i, (p, q) in enumerate(zip(line, line[1:])):
            b.beam(p, q, .014, .014, 'cloth', HONEY, chamfer=0, ends=False)
            u, v = p.lerp(q, .16), p.lerp(q, .84); tip = p.lerp(q, .5) - Vector((0, .27, -.03 - .03 * (i % 2))); paint = flags[(i + (s > 0) * 3) % 6]
            for way in (1, -1): b.face([u, v, tip], [b.uv('cloth', 0, 1), b.uv('cloth', .25, 1), b.uv('cloth', .12, 0)], paint, out=(0, .1, way))
    return b

def weather(p, n):
    """Splash and moss at the foot, damp under the eaves."""
    foot = max(0, 1 - max(0, p.y) / .55); wash = .5 + .5 * math.sin(p.x * 2.3 + p.z * 3.1) * math.sin(p.z * 1.7 - p.x * 1.1 + p.y)
    k = 1 - .34 * foot * foot; return (k * (1 - .05 * wash), k * (1 - .02 * wash), k * (1 - .10 * wash - .10 * foot))

def burnt(p, n):
    k = weather(p, n); up = max(0, min(1, (p.y - 1.0) / 2.0)); lick = .5 + .5 * math.sin(p.x * 3.7 + p.z * 2.9 + math.sin(p.x * 1.3) * 2); s = 1 - .58 * up * lick; ash = 1.06 if n.y > .7 else 1.
    return tuple(min(1, v * s * ash) for v in k)

only = os.environ.get('ONLY', 'whole,far,ruin,ruin-far,mended').split(',')
make = {'whole': (whole, 56, 1.5, weather), 'far': (far, 40, 1.8, weather), 'ruin': (ruin, 56, 1.4, burnt), 'ruin-far': (ruin_far, 40, 1.6, burnt), 'mended': (mended, 24, .6, None)}
built = {name: make[name][0]() for name in make if name in only}
export('market', [mesh_of(name, b, *make[name][1:]) for name, b in built.items()])
