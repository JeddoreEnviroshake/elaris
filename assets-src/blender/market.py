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
GLAZE, GREEN, CREAM, RED = tint(0x4f9276), tint(0x58a688), tint(0xfff3d8), tint(0xc4604a)
# Openings per wall: (centre along it, width, foot, head). The front has two shop windows.
FRONT = [(-2.42, 2.05, RAIL, 2.36), (DOOR, HALF * 2, 0, TALL), (2.80, 1.55, RAIL, 2.36)]
BACK = [(-2.55, 1.0, RAIL + .04, 2.24), (0, 1.0, RAIL + .04, 2.24), (2.55, 1.0, RAIL + .04, 2.24)]
SIDE = [(-1.12, 1.0, RAIL + .04, 2.24), (1.12, 1.0, RAIL + .04, 2.24)]
WALLS = [  # place, turn, length, openings: each is built facing +z about its own middle
    ((0, 0, Z), 0, W, FRONT), ((0, 0, -Z), math.pi, W, BACK), ((X, 0, 0), math.pi / 2, D, SIDE), ((-X, 0, 0), -math.pi / 2, D, SIDE)]

def roof_y(x):
    """The roof's line: steep at the ridge, easing out over the eaves."""
    t = min(1.2, abs(x) / (X + EAVE_X)); return H + PEAK * (1 - t) + .30 * t * t - .30 * t + .02

kit_tiles, kit_ridge = tiles, ridge
def tiles(*a, **k): kit_tiles(*a, **{'colour': GLAZE, 'y': roof_y, **k})
def ridge(b, z0, z1, count, y, r=.13): kit_ridge(b, z0, z1, count, y, r, GLAZE)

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
    """Hemp canvas drawn taut at the ends and hemmed along the front."""
    n = 8
    top, out = 2.72, 1.02
    def point(i, t):
        slack = math.sin(math.pi * i / n)
        height = top - .46*t - .074 * t * slack
        height -= .082 * math.sin(math.pi*t) * (1 + .30*math.sin(i*1.9))
        return (x - w/2 + w*i/n, height + .017*math.sin(i*2.6), .10 + out*t)
    rows = [[point(i, t) for i in range(n+1)] for t in (0, .28, .58, .84, 1)]
    b.cloth(rows, colours)
    for i in range(n):
        a, c = Vector(rows[-1][i]), Vector(rows[-1][i+1])
        mid = (a+c)/2
        edge = mid + Vector((.008*math.sin(i*3), -.207 + .022*math.sin(i*2.76+x), .043))
        hem = [a, c, c + Vector((0, -.108, .012)), edge, a + Vector((0, -.108, .012))]
        b.paint_point(edge, (1.18, 1.10, .91))
        b.paint_point(a, (.73, .68, .67))
        paint = colours[i % len(colours)]
        for way in (1, -1):
            b.face(hem, [b.uv('cloth', p.x, .91 - (a.y-p.y)*3.4) for p in hem],
                   paint if way > 0 else tuple(v*.67 for v in paint), out=(0, 0, way))
        # A rolled seam along each scallop, thinning in the middle.
        for foot in (hem[2], hem[4]):
            low = Vector((0, -.012, 0))
            pts = [foot, edge, edge + low, foot + low]
            b.face(pts, [b.uv('cloth', p.x, .18) for p in pts],
                   tuple(v * .66 for v in paint), out=(0, 0, 1))
    for i in range(2):
        p, q = rows[-1][i*4], rows[-1][i*4+4]
        b.beam((p[0]-.032, p[1]-.023, p[2]-.027), (q[0]+.032, q[1]-.023, q[2]-.027),
               .05, .052, 'oak2', HONEY, chamfer=0)
    b.beam((x - w / 2 - .05, top + .02, .11), (x + w / 2 + .05, top + .02, .11), .08, .09, 'oak2')
    for s in (-1, 1): e = x + s * (w / 2 - .02); b.beam((e, 1.62, .07), (e, top - .50, .10 + out - .03), .05, .05, 'iron', chamfer=0, ends=False)


def loaf(b, at, k, yaw):
    """An oval country loaf with pale flour breaks cut through the crust."""
    with b.frame(at, (0, yaw, 0)):
        crust = tint(0xd78a3d, 1 + b.j(.10))
        def ring(y, scale, tone, rise):
            result = []
            for i in range(8):
                angle = (i + .5) * math.tau / 8
                c, s = math.cos(angle), math.sin(angle)
                point = (c * scale * .104 * k, y * k, s * scale * .173 * k)
                b.paint_point(point, tuple(v * tone * (1 + .09*c) for v in crust), (c, rise, s * .60))
                result.append(point)
            return result
        bottom, crown = ring(-.046, 1, .47, -.72), ring(.054, .94, 1.18, .55)
        tip = (0, .097 * k, 0)
        b.paint_point(tip, tint(0xe8a053), (0, 1, 0))
        for i in range(8):
            j = (i + 1) % 8
            for points in ([bottom[i], bottom[j], crown[j], crown[i]], [crown[i], crown[j], tip]):
                b.face(points, [b.uv('skin', 1 + p[0], .34 + p[1] * 4) for p in points],
                       smooth=True, out=('from', (0, 0, 0)))
        for z in (-.082, 0, .082):
            y = .101 - abs(z) * .254
            marks = [(-.070, y - .030, z - .022), (0, y, z - .016),
                     (.070, y - .024, z + .025), (.003, y, z + .016)]
            b.face([(a*k, c*k, d*k) for a, c, d in marks],
                   [b.uv('skin', a, .45+d) for a, _, d in marks], tint(0xffdfa0), out=(0, 1, 0))


def preserve(b, at, k, colour):
    """A dark earthenware jam pot with its cover gathered under the rim."""
    with b.frame(at, (0, b.j(.42), 0)):
        b.turned((0, 0, 0), [(.068*k, 0), (.093*k, .112*k), (.070*k, .145*k)],
                 'skin', 7, colour, caps=False)
        b.turned((0, .107*k, 0), [(.099*k, 0), (.077*k, .048*k), (0, .054*k)],
                 'cloth', 7, CREAM, caps=False)
        b.turned((0, .137*k, 0), [(.089*k, 0), (.083*k, .014*k)], 'cloth', 7, RED, caps=False)


def goods_crate(b, at, width, crop):
    """Rest the front board on the table and tilt the back toward the window."""
    from harvest import bulb
    tilt = .19
    with b.frame(at, (tilt, 0, 0)):
        crate(b, (0, 0, 0), (width, .136, .46))
        if crop is LOAF:
            for i in range(3):
                loaf(b, ((i-1)*.209, .114, b.j(.025)), 1 + b.j(.06), b.j(.17))
        elif crop is PLUM:
            for i, colour in enumerate((0x6a3241, 0x873f2f, 0x513145)):
                preserve(b, ((i-1)*.209, .064, -.086 + b.j(.014)), 1 + b.j(.09), tint(colour))
            for i in range(5):
                bulb(b, ((i-2)*.121, .105, .103 + b.j(.026)), .067, b.rng.choice(PLUM), 'plum')
        elif crop is CABBAGE:
            for x, z, k in ((-.139, .062, 1), (.138, .042, 1.04), (.004, -.108, .82)):
                bulb(b, (x, .137, z), .136 * k, b.rng.choice(crop), 'cabbage')
        else:
            for i in range(6):
                k = .090 * (1 + b.j(.08))
                position = ((i % 3 - 1)*.19 + b.j(.015), .065 + .53 * k, .097 * (1 if i<3 else -1) + b.j(.015))
                bulb(b, position, k, b.rng.choice(crop), 'apple' if crop is APPLE else 'orange', i in (0, 4))

def counter(b, x, w, goods):
    """A polished front rail and tilted boxes on cross-braced trestles."""
    z, y = .50, .80
    b.box((x, y, z), (w, .055, .66), 'plank', PALE)
    b.beam((x-w/2+.03, y-.077, z+.291), (x+w/2-.03, y-.077, z+.291),
           .055, .127, 'oak2', HONEY, chamfer=.012, segments=3)
    for s in (-1, 1):
        for k in (-1, 1):
            b.beam((x+s*(w/2-.16), FOOT, z+k*.27), (x+s*(w/2-.20), y-.03, z+k*.17),
                   .075, .075, chamfer=0, ends=False)
        b.beam((x+s*(w/2-.17), .26, z-.23), (x+s*(w/2-.17), .26, z+.23),
               .05, .05, chamfer=0, ends=False)
        b.beam((x+s*(w/2-.17), .45, z+.21), (x+s*(w/2-.42), y-.04, z+.25),
               .048, .063, 'oak', HONEY, chamfer=0, ends=False)
    n = len(goods)
    for i, heap in enumerate(goods):
        cx = x + (i-(n-1)/2)*(w-.06)/n
        goods_crate(b, (cx, y+.069, z+.028), (w-.16)/n, heap)

def whole():
    b = Build(11)
    b.ambient_floor = .37
    for at, turn, length, openings in WALLS:
        with b.frame(at, (0, turn, 0)): wall(b, length, openings); frame(b, length, openings, turn == 0)
    corners(b); ceiling(b); gable(b, Z + .03, 1, True); gable(b, -Z - .03, -1, False); roof(b); lantern_roof(b, roof_y(0) - .16)
    with b.frame((0, 0, Z)):
        awning(b, -2.42, 2.55, (GREEN, CREAM)); awning(b, 2.80, 2.05, (RED, CREAM)); counter(b, -2.42, 2.1, (APPLE, CABBAGE, ORANGE)); counter(b, 2.80, 1.6, (LOAF, PLUM))
        lamp(b, (-.62, 1.72, .30)); lamp(b, (1.62, 1.72, .30))
        for x, s in ((-3.58, -1), (3.70, 1)): shutter(b, x, RAIL, 2.36, .32, s, .22, GREEN)
        for x, s in ((-1.27, 1), (1.90, -1)): shutter(b, x, RAIL, 2.36, .30, s, .10, GREEN)
        barrel(b, (-3.86, SOIL, .30), heap=APPLE); sack(b, (1.62, SOIL, .34)); sack(b, (1.36, SOIL, .62), .15, .30, (0, .4, 0))
    for at, turn, length, openings in WALLS[1:]:
        with b.frame(at, (0, turn, 0)):
            for c, w, foot, head in openings:
                for s in (-1, 1): shutter(b, c + s * (w / 2 + .04), foot, head, .34, s, .16, GREEN)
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
DULL = tint(0x5b7f6d)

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
    tiles(b, 2.62, X + EAVE_X, -Z - EAVE_Z, -Z + 1.75, -1, 5, 2, .03, colour=DULL, gone={(4, 1), (3, 1)})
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
        drop(lambda: slab(b, at, turn, DULL, tint(0x38493f)), 'slab')
    for i in range(22):
        at = (r.choice((-1, 1)) * r.uniform(2.3, 3.6), r.uniform(1.4, 2.6), b.j(1.9)) if i < 13 else (r.uniform(-3.6, 3.6), 1.2, r.choice((-1, 1)) * (Z + .5))
        drop(lambda: lost_tile(b, at, DULL, tint(0x4d5a50)), 'tile')
    drop(lambda: (b.box((-3.15, .95, Z + .55), (1.25, .055, .60), 'plank', SOOT, (.1, .1, .35)), b.beam((-3.6, .5, Z + .4), (-3.55, .95, Z + .5), .07, .07, 'oak2', CHAR, chamfer=0)), 'counter')
    drop(lambda: crate(b, (3.0, .5, Z + .46), (.50, .24, .42), (.5, .5, .9)), 'crate'); drop(lambda: barrel(b, (-3.75, .7, Z + .45), turn=(.3, 0, 1.4)), 'barrel')
    drop(lambda: (b.box((2.55, 2.5, -1.1), (.95, .60, 1.2), 'plank', SOOT, (.3, .5, .25)), b.beam((2.55, 2.5, -1.1), (2.75, 3.3, -1.0), .05, .05, 'brass', chamfer=0)), 'cupola')
    # The way in and the middle of the room stay clear, as they do in the game's collision.
    clear = [((0, -.1, 0), (W, .2, D)), ((0, 1.5, .15), (4.7, 3, 2.5)), ((DOOR, 1.5, 2.2), (2.0, 3, 2.7)), ((-1.35, .6, Z + .5), (1.95, 1.2, .8))]
    settle(pieces, solid, SOIL, clear)
    b.pieces = [p for p in b.pieces if p.faces and (p is solid[0] or grounded(p, clear)) and all(v.y > -.4 and abs(v.x) < 5.4 and abs(v.z) < 4.2 for f in p.faces for v in f[0])]; print('KEPT', len(b.pieces) - 1, 'of', len(pieces), 'fallen pieces')
    return b

def ruin_far():
    b = Build(23); profile = [((-3.72, .30, 3.05), (-1.05, .40, 2.62), (1.55, .16, 2.55), (3.95, .22, 2.0)), ((3.4, .75, 3.1), (1.2, .5, 2.75), (-3.75, .2, 1.5), (-1.3, .3, 1.15)), ((-1.95, .55, 1.7), (2.1, .40, 1.2), (0, .2, 1.45)), ((-2.0, .55, 3.0), (.1, .32, 2.2), (2.1, .45, 3.0))]
    for (at, turn, length, openings), hills in zip(WALLS, profile):
        with b.frame(at, (0, turn, 0)):
            broken_far(b, length, openings, lambda x, k=hills: bump(x, *k))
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

only = os.environ.get('ONLY', 'whole,far,ruin,ruin-far,mended').split(',')
make = {'whole': (whole, 56, 1.5, weather), 'far': (far, 40, 1.8, weather), 'ruin': (ruin, 56, 1.4, burnt), 'ruin-far': (ruin_far, 40, 1.6, burnt), 'mended': (mended, 24, .6, None)}
built = {name: make[name][0]() for name in make if name in only}
if 'whole' in built and 'ruin' in built:
    from street_shade import bake_shop_shade
    bake_shop_shade('market', built, north=True)
export('market', [mesh_of(name, b, *make[name][1:]) for name, b in built.items()])
