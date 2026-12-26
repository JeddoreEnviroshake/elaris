"""Builds the Elaris street set, the small things between the shops, as two shared models.

`homes` stand or fall with the Tavern: a baker's thatched cottage with its bread oven, a
fisher's house under blue slate, and the Tavern's table under a parasol. `stalls` go with
the Market: a greengrocer's, a trader's wagon, and a table under a vine. Each is one mesh
holding all three of its lots where they stand in town, so a whole row costs one draw.

    blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/street.py -- tmp/street

Nobody goes inside: a lot is solid ground to the game, 4 x 4 for a home and 3 x 2 for the rest.
The middles and lots here match STREET_SETS in src/three/shopModels.ts and ELARIS_LOTS.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *

bpy.ops.wm.read_factory_settings(use_empty=True)
HOMES, STALLS = (82, 98), (95, 89)                       # each model's middle, in town tiles
BAKER, FISHER, TAVERN = (82, 103), (90, 102), (74.5, 91)
GROCER, TRADER, ARBOUR = (90.5, 89), (95.5, 89), (99.5, 89)
OCHRE, CREAM, STRAW, SLATE = tint(0xffdc9c), tint(0xfff3d8), tint(0xffe0a0), tint(0x7fa6d0)
GREEN, BLUE, RED, TEAL, CLAY = tint(0x5f9a6c), tint(0x4f86b0), tint(0xc9483c), tint(0x3f9a98), tint(0xd98a5c)
LEAF, LEAF2, WINE = tint(0x6f9440), tint(0x8fae4c), tint(0x74406c)
BLOOMS = [tint(0xe2584a), tint(0xf6c64c), tint(0xf2ead8)]

def lot(b, middle, place, turn=math.pi):
    """A frame on a lot with +z facing the street, which is north of all six."""
    return b.frame((place[0] - middle[0], 0, place[1] - middle[1]), (0, turn, 0))
def dull(c, k): return tuple(v * k for v in c)
def vary(b, c, k=.10): return dull(c, 1 + b.j(k))

# --- Small parts, cheap enough to use often ------------------------------------
def bar(b, p, q, w=.09, colour=PALE, d=None, strip='oak2', ends=False, skip=()): b.beam(p, q, w, d or w, strip, colour, chamfer=0, ends=ends, skip=skip)

def orb(b, at, r, colour, squash=1.):
    """A fruit without the underside nobody sees."""
    ring = lambda y, k, shift: [(math.cos(math.tau * (i + shift) / 5) * k * r, y * r * squash, math.sin(math.tau * (i + shift) / 5) * k * r) for i in range(5)]
    low, high, top, s = ring(-.45, .89, 0), ring(.45, .89, .5), (0, r * squash, 0), b.j(1.5)
    with b.frame(at, (b.j(.25), s, b.j(.25))):
        put = lambda pts: b.face(pts, [b.uv('skin', 1 + p[0] * 2, .5 + p[1] / r * .45) for p in pts], colour, True, ('from', (0, 0, 0)))
        for i in range(5): k = (i + 1) % 5; put([low[i], low[k], high[i]]); put([low[k], high[k], high[i]]); put([high[i], high[k], top])

def lantern(b, at, hung=.0):
    x, y, z = at
    if hung: bar(b, (x, y + .20, z), (x, y + .20 + hung, z), .018, strip='iron', colour=WHITE)
    b.turned((x, y, z), [(.055, -.13), (.085, .08)], 'lamp', 5, caps=False); b.turned((x, y, z), [(.13, .07), (.02, .20)], 'iron', 5, caps=False); b.turned((x, y, z), [(0, -.17), (.085, -.12)], 'iron', 5, caps=False)

def sconce(b, x, y, z): bar(b, (x, y + .22, z), (x, y + .22, z + .20), .04, strip='iron', colour=WHITE); lantern(b, (x, y, z + .18))

def leaf(b, at, size, colour, turn):
    with b.frame(at, turn):
        pts = [(0, -size, 0), (size * .62, 0, size * .16), (0, size * .9, 0), (-size * .62, 0, size * .16)]
        for way in (1, -1): b.face([(p[0], p[1], p[2] + .004 * way) for p in pts], [b.uv('skin', p[0], .5 + p[1]) for p in pts], dull(colour, 1 if way > 0 else .8), out=(0, 0, way))

def planter(b, x, y, z, w, colour=PALE):
    """A window box, full."""
    b.box((x, y, z), (w, .17, .20), 'plank', colour, skip=('-z',)); n = max(3, round(w / .23))
    for i in range(n):
        u = x - w / 2 + w * (i + .5) / n; b.turned((u, y + .05, z + b.j(.02)), [(.10, 0), (.145, .07), (.10, .15), (0, .19 + b.j(.02))], 'skin', 5, vary(b, LEAF if i % 2 else LEAF2), caps=False)
        for k in range(2): v, h = u + b.j(.09), y + .15 + b.j(.05); b.face([(v + math.sin(a) * .05, h + math.cos(a) * .05, z + .125 - .02 * math.cos(a)) for a in (math.tau * q / 5 for q in range(5))], [b.uv('skin', q * .01, .5) for q in range(5)], BLOOMS[(i + k) % 3], out=(0, .3, 1))

def upright(b, x0, x1, y0, y1, z, colour, strip='plank', out=1):
    """Boards standing on end."""
    n = max(1, round((x1 - x0) / .66))
    for i in range(n):
        a, c = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; u = b.rng.uniform(0, 3); quad(b, [(a, y0, z), (c, y0, z), (c, y1, z), (a, y1, z)], strip, colour, (0, 0, out), ((u, .01), (u, .99), (u + y1 - y0, .99), (u + y1 - y0, .01)))

def window(b, x, foot, w, h, paint, shut=True, box=None):
    """A lit casement on a wall facing +z."""
    b.panel((x - w / 2, foot, .015), (w, 0, 0), (0, h, 0), 'glass', out=(0, 0, 1), cell=9)
    for s in (-1, 1): bar(b, (x + s * (w / 2 + .03), foot, .03), (x + s * (w / 2 + .03), foot + h, .03), .08, skip=('-u',))
    bar(b, (x - w / 2 - .12, foot + h + .05, .045), (x + w / 2 + .12, foot + h + .05, .045), .11, d=.12, ends=True); bar(b, (x, foot, .03), (x, foot + h, .03), .045)
    b.box((x, foot - .04, .07), (w + .24, .07, .16), 'ashlar', PALE_STONE, skip=('-z',))
    if shut:
        for s in (-1, 1):
            c = x + s * (w / 2 + .09 + .16); upright(b, c - .16, c + .16, foot - .02, foot + h + .02, .075, paint); quad(b, [(c + s * .16, foot, .0), (c + s * .16, foot, .075), (c + s * .16, foot + h, .075), (c + s * .16, foot + h, .0)], 'plank', dull(paint, .7), (s, 0, 0))
            for y in (foot + .14, foot + h - .14): quad(b, [(c - .15, y - .025, .082), (c + .15, y - .025, .082), (c + .15, y + .025, .082), (c - .15, y + .025, .082)], 'iron', WHITE, (0, 0, 1))
    if box: planter(b, x, foot - .16, .16, w + .16)

def door(b, x, w, h, paint, arch=True):
    """A boarded door, shut, with its step."""
    top = [(x + math.cos(a) * w / 2, h + math.sin(a) * w / 2) for a in (math.pi * i / 6 for i in range(7))] if arch else [(x + w / 2, h), (x - w / 2, h)]
    pts = [(x - w / 2, 0), (x + w / 2, 0)] + top; b.face([(p, y, .03) for p, y in pts], [b.uv('plank', y, .02 + (p - x + w / 2) / w * .96) for p, y in pts], paint, out=(0, 0, 1))
    if arch:
        for i in range(7): a = math.pi * (i + .5) / 7; b.stone((x + math.cos(a) * (w / 2 + .10), h + math.sin(a) * (w / 2 + .10), .04), (.20, .24, .16), (0, 0, a), PALE_STONE, .008, i % 3)
        for s in (-1, 1):
            for i in range(3): b.box((x + s * (w / 2 + .10), h * (i + .5) / 3, .04), (.20 + .05 * (i % 2), h / 3 - .015, .16), 'ashlar', vary(b, PALE_STONE, .06), skip=('-z', '-y', '+y'))
    else:
        for s in (-1, 1): bar(b, (x + s * (w / 2 + .06), 0, .05), (x + s * (w / 2 + .06), h, .05), .14, skip=('-u',))
        bar(b, (x - w / 2 - .20, h + .08, .07), (x + w / 2 + .20, h + .08, .07), .16, d=.17, ends=True)
    for y in (h * .24, h * .84): quad(b, [(x - w * .44, y - .03, .036), (x + w * .28, y - .03, .036), (x + w * .28, y + .03, .036), (x - w * .44, y + .03, .036)], 'iron', WHITE, (0, 0, 1))
    b.turned((x + w * .34, h * .54, .03), [(.045, 0), (.045, .03), (0, .06)], 'brass', 5, turn=(math.pi / 2, 0, 0), caps=False); b.box((x, -.02, .20), (w + .30, .18, .36), 'stone', skip=('-y', '-z'))

def walls(b, x0, x1, z0, z1, H, paint, foot=.46, cell=1.0):
    """Four limed walls on a stone foot."""
    for at, turn, w in (((x0 + x1) / 2, z1), 0, x1 - x0), (((x0 + x1) / 2, z0), math.pi, x1 - x0), ((x1, (z0 + z1) / 2), math.pi / 2, z1 - z0), ((x0, (z0 + z1) / 2), -math.pi / 2, z1 - z0):
        with b.frame((at[0], 0, at[1]), (0, turn, 0)):
            b.panel((-w / 2, foot, 0), (w, 0, 0), (0, H - foot, 0), 'plaster', paint, cell=cell); quad(b, [(-w / 2 - .06, FOOT, .06), (w / 2 + .06, FOOT, .06), (w / 2 + .06, foot, .06), (-w / 2 - .06, foot, .06)], 'stone', WHITE, (0, 0, 1), ((0, 0), (w, 0), (w, .72), (0, .72)))
            quad(b, [(-w / 2 - .06, foot, .06), (w / 2 + .06, foot, .06), (w / 2, foot + .05, 0), (-w / 2, foot + .05, 0)], 'ashlar', PALE_STONE, (0, 1, 1), ((0, .4), (w, .4), (w, .6), (0, .6)))

def pillar(b, at, w, d, y0, y1, colour=WHITE):
    """A square stack of stone with true courses."""
    for turn, out, wide in ((0, d / 2, w), (math.pi, d / 2, w), (math.pi / 2, w / 2, d), (-math.pi / 2, w / 2, d)):
        with b.frame((at[0], 0, at[1]), (0, turn, 0)): masonry(b, -wide / 2, wide / 2, y0, y1, out, turn, 3, colour)

def slope(z=0.): return dict(at=(0, 0, z), turn=(0, -math.pi / 2, 0))  # tiles() runs its courses along z; here its +x is the street side

# --- The baker's cottage -----------------------------------------------------------
BX0, BX1, BZ, BH = -1.92, 1.40, 1.76, 2.22         # its walls; the oven's stack takes the rest of the lot
BE, BP = 2.34, 2.15                                # half the roof down its slope, and its rise
def thatch_y(d): t = min(1.15, abs(d) / BE); return BH - .16 + BP * (1 - t ** 1.22)
def brow(p):
    """The front eave lifts over the door like an eyebrow, and the old ridge sags."""
    lift = .46 * math.exp(-((p.x + .22) / .62) ** 2) * max(0, min(1, (p.z - .55) / 1.35)); k = max(0, (p.y - 3.2) / 1.2) * max(0, 1 - ((p.x + .26) / 1.9) ** 2); return Vector((p.x, p.y + lift - .13 * k, p.z))
def bend_last(b, at, fn):
    """Bend the faces made since `at`, in the frame they were made in."""
    m = b.stack[-1]; back = m.inverted(); faces = b.pieces[-1].faces
    for i in range(at, len(faces)): pts, *rest = faces[i]; faces[i] = ([m @ fn(back @ p) for p in pts], *rest)

def thatch(b):
    z0, z1, start = -BX1 - .20, -BX0 + .24, len(b.pieces[-1].faces)
    with b.frame(**slope()):
        for s, bays in ((1, 11), (-1, 4)):
            tiles(b, 0, BE, z0, z1, s, 5, bays, .008, STRAW, thatch_y, strip='thatch')
            n = bays; cut = [z0 + (z1 - z0) * i / n for i in range(n + 1)]; y = thatch_y(BE)
            for i, (p, q) in enumerate(zip(cut, cut[1:])):
                quad(b, [(s * (BE + .012), y - .20, p), (s * (BE + .012), y - .20, q), (s * (BE + .012), y + .085, q), (s * (BE + .012), y + .085, p)], 'thatch', dull(STRAW, .72), (s, 0, 0), ((p, .15), (q, .15), (q, .6), (p, .6)))
                quad(b, [(s * BE, y - .20, p), (s * BE, y - .20, q), (s * 1.68, thatch_y(1.68) - .22, q), (s * 1.68, thatch_y(1.68) - .22, p)], 'thatch', dull(STRAW, .42), (0, -1, 0), ((p, .3), (q, .3), (q, .9), (p, .9)))
            for i in range(6):  # the ridge's own coat, pinned down with hazel
                p, q = z0 - .03 + (z1 - z0 + .06) * i / 6, z0 - .03 + (z1 - z0 + .06) * (i + 1) / 6; a = .56 + .10 * (i % 2)
                quad(b, [(s * a, thatch_y(a) + .09, p), (s * a, thatch_y(a) + .09, q), (0, thatch_y(0) + .11, q), (0, thatch_y(0) + .11, p)], 'thatch', dull(STRAW, .84), (s * .4, 1, 0), ((p, 0), (q, 0), (q, 1), (p, 1)))
            for z, way in ((z0, -1), (z1, 1)):  # the cut ends of the thatch
                for r in range(4): a, c = BE * r / 4, BE * (r + 1) / 4; quad(b, [(s * a, thatch_y(a) - .22, z), (s * c, thatch_y(c) - .22, z), (s * c, thatch_y(c) + .05, z), (s * a, thatch_y(a) + .05, z)], 'thatch', dull(STRAW, .78), (0, 0, way), ((a, .2), (c, .2), (c, .8), (a, .8)))
    bend_last(b, start, brow)

def oven(b, colour=WHITE, top=4.92, whole=True):
    """The bread oven: a stone stack on the end wall with the oven's back bulging from its foot."""
    x = BX1 + .25; pillar(b, (x, -.15), .50, 1.30, FOOT, 2.05, colour)
    for s in (-1, 1): quad(b, [(BX1, 2.05, -.15 + s * .65), (BX1 + .50, 2.05, -.15 + s * .65), (BX1 + .50, 2.55, -.15 + s * .27), (BX1, 2.55, -.15 + s * .27)], 'stone', colour, (0, .5, s), ((0, .1), (.5, .1), (.5, .7), (0, .7))); b.face([(BX1 + .50, 2.05, -.15 + s * .65), (BX1 + .50, 2.05, -.15 + s * .27), (BX1 + .50, 2.55, -.15 + s * .27)], [b.uv('stone', u, v) for u, v in ((0, .1), (.38, .1), (.38, .7))], colour, out=(1, 0, 0))
    for s in (-1, 1) if not whole else (): b.face([(BX1, 2.05, -.15 + s * .65), (BX1, 2.05, -.15 + s * .27), (BX1, 2.55, -.15 + s * .27)], [b.uv('stone', u, v) for u, v in ((0, .1), (.38, .1), (.38, .7))], colour, out=(-1, 0, 0))
    pillar(b, (x, -.15), .50, .54, 2.05, top, colour)
    b.turned((BX1 + .44, SOIL, -.15), [(.46, 0), (.46, .42)], 'stone', 8, colour, arc=math.pi, start=-math.pi / 2, caps=False); b.turned((BX1 + .44, .34, -.15), [(.42, 0), (.40, .26), (.26, .50), (0, .60)], 'plaster', 8, colour if not whole else tint(0xffe9c8), arc=math.pi, start=-math.pi / 2, caps=False)
    if not whole: return
    with b.frame((x, .78, .505)):  # its mouth toward the street, still hot
        arch = lambda r, up: [(math.cos(a) * r, max(0, math.sin(a)) * up) for a in (math.pi * i / 6 for i in range(7))]; inner, outer = arch(.155, .27), arch(.235, .37)
        for i in range(6): quad(b, [(*inner[i], .02), (*outer[i], .02), (*outer[i + 1], .02), (*inner[i + 1], .02)], 'ashlar', vary(b, PALE_STONE), (0, 0, 1), ((i * .2, .1), (i * .2, .4), (i * .2 + .18, .4), (i * .2 + .18, .1)))
        b.face([(u, v, .012) for u, v in inner], [b.uv('iron', u, .5) for u, _ in inner], tint(0x2a201c), out=(0, 0, 1)); b.face([(-.14, .0, .016), (.14, .0, .016), (.10, .09, .016), (.02, .12, .016), (-.09, .08, .016)], [b.uv('lamp', u, .5) for u in (0, .3, .25, .15, .05)], tint(0xffa85c), out=(0, 0, 1)); b.box((0, -.05, .07), (.56, .08, .18), 'ashlar', PALE_STONE, skip=('-z',))
    b.beam((BX1 + .10, FOOT, .92), (BX1 + .06, 1.30, .54), .035, .035, 'oak', HONEY, chamfer=0, ends=False); quad(b, [(BX1 - .06, 1.26, .575), (BX1 + .18, 1.26, .575), (BX1 + .18, 1.62, .48), (BX1 - .06, 1.62, .48)], 'plank', HONEY, (0, .3, 1), ((0, .3), (0, .7), (.36, .7), (.36, .3)))
    b.box((x, top + .05, -.15), (.68, .12, .72), 'ashlar', PALE_STONE); [b.turned((x, top + .10, -.15 + s * .15), [(.10, 0), (.08, .26), (.10, .30)], 'skin', 6, CLAY) for s in (-1, 1)]

def baker(b):
    walls(b, BX0, BX1, -BZ, BZ, BH, OCHRE)
    for x, way in ((BX0, -1), (BX1, 1)):  # the gable ends
        pts = [(x, BH - .02, z) for z in (-BZ, BZ)] + [(x, thatch_y(z) - .12, z) for z in (1.6, .9, 0, -.9, -1.6)]; b.face(pts, [b.uv('plaster', p[2] + 3, .1 + (p[1] - BH) * .4) for p in pts], OCHRE, out=(way, 0, 0))
        bar(b, (x + way * .03, BH, -BZ), (x + way * .03, BH, BZ), .13); bar(b, (x + way * .03, BH, 0), (x + way * .03, thatch_y(0) - .2, 0), .13)
        for s in (-1, 1): bar(b, (x + way * .03, BH + .05, s * 1.05), (x + way * .03, thatch_y(.3) - .3, s * .12), .10)
        for s in (-1, 1): bar(b, (x + way * .01, .46, s * (BZ - .02)), (x + way * .01, BH, s * (BZ - .02)), .17)
    with b.frame((0, 0, BZ)):
        bar(b, (BX0, BH - .08, .02), (BX1, BH - .08, .02), .13); door(b, -.22, .84, 1.42, GREEN); window(b, -1.26, .98, .56, .78, GREEN, box=True); window(b, .82, .98, .56, .78, GREEN, box=True)
        # A half-moon light under the eyebrow.
        pts = [(-.22 + math.cos(a) * .62, BH + math.sin(a) * .40) for a in (math.pi * i / 6 for i in range(7))]; b.face([(x, y, .03) for x, y in [(-.92, BH - .02), (.48, BH - .02)] + [(-.22 + math.cos(a) * .70, BH + math.sin(a) * .50) for a in (math.pi * i / 5 for i in range(6))]], [b.uv('plaster', 3 + i * .1, .5) for i in range(8)], OCHRE, out=(0, 0, 1))
        glow = [(-.22 + math.cos(a) * .36, BH + .03 + math.sin(a) * .27) for a in (math.pi * i / 6 for i in range(7))]; b.face([(x, y, .045) for x, y in glow], [b.uv('glass', .6 + x, y - BH + .2) for x, y in glow], out=(0, 0, 1))
        sconce(b, .37, 1.62, .02)
        # The baker's sign: a loaf on a board, hung from the wall by the oven.
        bar(b, (1.22, 2.02, .0), (1.22, 2.02, .52), .05, strip='iron', colour=WHITE); b.box((1.22, 1.70, .30), (.045, .42, .40), 'plank', CREAM); [orb(b, (1.22 + s * .05, 1.70, .30), .15, LOAF[0], .62) for s in (-1, 1)]
    with b.frame((-.26, 0, -BZ), (0, math.pi, 0)): window(b, 0, 1.0, .72, .74, GREEN)
    with b.frame((BX0, 0, 0), (0, -math.pi / 2, 0)):
        window(b, .55, 1.0, .56, .74, GREEN)
        for i in range(5): y = FOOT + .06 + i * .150; quad(b, [(-1.45 + .04 * (i % 2), y, .30), (-.25 - .05 * (i % 2), y, .30), (-.25 - .05 * (i % 2), y + .152, .30), (-1.45 + .04 * (i % 2), y + .152, .30)], 'end', WHITE, (0, 0, 1), ((i * .31, 0), (i * .31 + 1.2, 0), (i * .31 + 1.2, 1), (i * .31, 1)))
        b.panel((-1.45, .67, .06), (1.18, 0, 0), (0, 0, .24), 'oak2', PALE, (0, 1, 0), cell=9); [b.panel((x, FOOT, .06), (0, 0, .24), (0, .81, 0), 'oak2', PALE, (s, 0, 0), cell=9) for x, s in ((-1.45, -1), (-.27, 1))]
    oven(b); thatch(b)

# --- The fisher's house ------------------------------------------------------------
FX, FZ, FH, FJ = 1.80, 1.66, 2.20, .24             # half its walls, their height, and how far the gable leans out
FE, FP = 2.20, 2.62
def slate_y(d): t = min(1.15, abs(d) / FE); return FH - .22 + FP * (1 - t) - .22 * t * (1 - t)
def fish(b, at, size, colour, turn=(0, 0, 0)):
    with b.frame(at, turn):
        pts = [(0, -.5), (.13, -.18), (.11, .10), (.035, .30), (.12, .46), (-.12, .46), (-.035, .30), (-.11, .10), (-.13, -.18)]
        for way in (1, -1): b.face([(x * size, y * size, .004 * way) for x, y in pts], [b.uv('skin', x, .5 + y * .8) for x, y in pts], colour, out=(0, 0, way))

def fisher(b):
    walls(b, -FX, FX, -FZ, FZ, FH, CREAM, .62)
    front = FZ + FJ
    for z, way, paint in ((front, 1, tint(0x9cc3d8)), (-FZ, -1, tint(0x9cc3d8))):
        n = 6; xs = [-FX + 2 * FX * i / n for i in range(n + 1)]
        for i, (a, c) in enumerate(zip(xs, xs[1:])): k = i % 4 / 4; pts = [(a, FH - .04, z), (c, FH - .04, z), (c, slate_y(c) - .06, z), (a, slate_y(a) - .06, z)]; b.face(pts, [b.uv('plank', p[1] + i * .8, v) for p, v in zip(pts, (.01, .99, .99, .01))], vary(b, paint, .06), out=(0, 0, way))
        bar(b, (-FX - .05, FH, z + way * .03), (FX + .05, FH, z + way * .03), .18, ends=True)
        for s in (-1, 1): bar(b, (s * (FE + .02), slate_y(FE) - .05, z + way * .24), (0, slate_y(0) - .02, z + way * .24), .07, d=.20, colour=CREAM, strip='plank')  # barge boards, painted
    b.panel((-FX, FH - .06, FZ), (2 * FX, 0, 0), (0, 0, FJ), 'plank', DARK, (0, -1, 0), cell=9)
    for x in (-1.6, -.14, 1.6): b.beam((x, FH - .55, FZ + .02), (x, FH - .06, front - .03), .09, .10, 'oak', PALE, chamfer=0, ends=False)
    for s in (-1, 1):
        tiles(b, 0, FE, -FZ - .26, front + .26, s, 7, 3, .010, SLATE, slate_y, strip='slate'); b.panel((s * FX, slate_y(FX) - .10, -FZ - .24), (0, 0, FZ + front + .48), (s * (FE - FX), slate_y(FE) - slate_y(FX) + .05, 0), 'plank', DARK, (0, -1, 0), cell=9)
        for z in (-FZ - .25, front + .25): quad(b, [(0, slate_y(0) - .10, z), (s * FE, slate_y(FE) - .10, z), (s * FE, slate_y(FE) - .10, z - math.copysign(.26, z)), (0, slate_y(0) - .10, z - math.copysign(.26, z))], 'plank', DARK, (0, -1, 0))
        for z in (-FZ, FZ): bar(b, (s * (FX - .02), .62, z), (s * (FX - .02), FH, z), .17, d=.17)
    ridge(b, -FZ - .27, front + .27, 5, slate_y(0) + .02, .11, SLATE)
    with b.frame((0, 0, FZ)):
        door(b, .52, .82, 1.72, BLUE, False); window(b, -.80, 1.02, .92, .72, BLUE, box=True); sconce(b, 1.30, 1.50, .0)
    with b.frame((0, 0, front)):  # a ship's round window in the gable
        ring = [(math.cos(math.tau * i / 8) * .30, 3.12 + math.sin(math.tau * i / 8) * .30) for i in range(8)]; b.face([(x, y, .03) for x, y in ring], [b.uv('glass', 1.4 + x, .5 + (y - 3.12)) for x, y in ring], out=(0, 0, 1))
        b.turned((0, 3.12, .0), [(.40, 0), (.40, .07), (.29, .07), (.29, .03)], 'brass', 8, turn=(math.pi / 2, 0, 0), start=0, caps=False)
    with b.frame((0, 0, -FZ), (0, math.pi, 0)): window(b, .1, 1.02, .80, .72, BLUE)
    with b.frame((FX, 0, 0), (0, math.pi / 2, 0)):  # the catch, drying on the wall
        window(b, -.95, 1.04, .56, .70, BLUE, False)
        for y in (1.86,): bar(b, (-.25, y, .16), (1.35, y, .16), .05, ends=True); [bar(b, (x, y, .0), (x, y, .16), .05) for x in (-.12, 1.22)]
        for i in range(6): fish(b, (.02 + i * .215, 1.56 + b.j(.02), .16), .64 + b.j(.05), vary(b, (tint(0xb9c6cc), tint(0xd9a07c))[i % 2]), (0, .35 + b.j(.3), b.j(.08)))
        for x, lean in ((1.18, .10), (1.36, .05)): b.beam((x, FOOT, .30), (x - lean, 1.62, .08), .045, .045, 'oak', HONEY, chamfer=0, ends=False); quad(b, [(x - lean - .07, 1.30, .115), (x - lean + .07, 1.30, .115), (x - lean + .06, 1.80, .085), (x - lean - .06, 1.80, .085)], 'plank', CREAM, (0, 0, 1), ((0, .02), (0, .23), (.5, .23), (.5, .02)))
    with b.frame((-FX, 0, 0), (0, -math.pi / 2, 0)):  # a net hung up to mend
        for i in range(7):
            for s in (-1, 1): x = -1.15 + i * .30 + (0 if s > 0 else .30); quad(b, [(x, 1.80, .05), (x + .02, 1.80, .05), (x + .02 + s * .42, .72 + .12 * math.sin(i), .13), (x + s * .42, .72 + .12 * math.sin(i), .13)], 'cloth', tint(0x9a8a62), (0, 0, 1))
        bar(b, (-1.25, 1.82, .05), (1.15, 1.82, .05), .05, ends=True)
        for i in range(5): b.turned((-1.0 + i * .46, .70 + .08 * math.sin(i * 2), .16), [(0, -.08), (.075, 0), (0, .08)], 'skin', 5, tint(0xe8793a), caps=False)
    pillar(b, (-.95, -.75), .52, .52, 2.9, 4.95); b.box((-.95, 5.0, -.75), (.68, .12, .68), 'ashlar', PALE_STONE); b.turned((-.95, 5.05, -.75), [(.12, 0), (.09, .30)], 'skin', 6, CLAY)
    top = slate_y(0) + .1; bar(b, (0, top, front - .1), (0, top + .55, front - .1), .035, strip='iron', colour=WHITE)  # the weather fish
    fish(b, (0, top + .55, front - .1), .72, tint(0xe0a94a), (0, .5, math.pi / 2))

# --- Tables ------------------------------------------------------------------------
def seat(b, x, z, w, d=.27):
    b.box((x, .40, z), (w, .06, d) if w > d else (w, .06, d), 'plank', vary(b, HONEY)); along = w > d
    for s in (-1, 1): b.box((x + (s * (w / 2 - .12) if along else 0), .15, z + (0 if along else s * (d / 2 - .12))), (.08, .46, d - .06) if along else (w - .06, .46, .08), 'plank', DARK, skip=('-y', '+y'))
def mug(b, x, y, z): b.turned((x, y, z), [(.055, 0), (.050, .14)], 'plank', 6, HONEY, caps=False); b.turned((x, y, z), [(.056, .13), (.05, .17), (0, .18)], 'cloth', 5, WHITE, caps=False); bar(b, (x + .05, y + .03, z), (x + .10, y + .11, z), .025, strip='iron', colour=WHITE)
def disc(b, y, r, sides=10): b.turned((0, y, 0), [(r, 0), (r, .06)], 'plank', sides, HONEY)

def parasol(b, y, r, paints, sides=8, plain=False):
    ring = lambda k, h: [(math.cos(math.tau * (i + .5) / sides) * k, h, math.sin(math.tau * (i + .5) / sides) * k) for i in range(sides)]
    low, mid, tip = ring(r, y), ring(r * .52, y + .36), (0, y + .66, 0)
    for i in range(sides):
        k = (i + 1) % sides; paint = paints[i % 2]
        for pts in ([low[i], low[k], mid[k], mid[i]], [mid[i], mid[k], tip]) if not plain else ([low[i], low[k], tip],):
            out = (sum(p[0] for p in pts), 1.5, sum(p[2] for p in pts)); uvs = [b.uv('cloth', p[0] + p[2], (p[1] - y) / .7) for p in pts]; b.face(pts, uvs, paint, True, out)
            if not plain: b.face([(p[0], p[1] - .012, p[2]) for p in pts], uvs, dull(paint, .62), True, tuple(-v for v in out))
        a, c = Vector(low[i]), Vector(low[k]); m = (a + c) / 2; hang = [a, a - Vector((0, .12, 0)), m - Vector((0, .20, 0)), c - Vector((0, .12, 0)), c]; way = Vector((m.x, 0, m.z)).normalized()
        for s in (1, -1) if not plain else (): b.face([p + way * .005 * s for p in hang], [b.uv('cloth', p.x + p.z, .5) for p in hang], dull(paints[(i + 1) % 2], 1 if s > 0 else .7), out=way * s)

def tavern_table(b):
    """The Tavern's best seat: a cask for a table, under a parasol."""
    b.turned((0, SOIL, 0), [(.26, 0), (.33, .42), (.27, .84)], 'plank', 8, HONEY, caps=False); [b.turned((0, y, 0), [(k, 0), (k, .05)], 'iron', 8, caps=False) for y, k in ((.10, .315), (.56, .325))]
    disc(b, .78, .74); bar(b, (0, .8, 0), (0, 2.98, 0), .06, HONEY); parasol(b, 2.24, 1.46, (RED, CREAM)); b.turned((0, 2.88, 0), [(.05, 0), (.06, .06), (0, .16)], 'brass', 5, caps=False)
    for s in (-1, 1): seat(b, s * 1.12, 0, .30, 1.30)
    mug(b, -.42, .84, .14); mug(b, .36, .84, .26); mug(b, .30, .84, -.34)
    b.box((-.12, .865, -.38), (.42, .04, .26), 'plank', PALE, (0, .3, 0)); orb(b, (-.16, .92, -.38), .12, LOAF[0], .7); b.turned((.03, .885, -.33), [(.085, 0), (.085, .07)], 'skin', 6, tint(0xf0c45a)); lantern(b, (0, 1.92, .16)); bar(b, (0, 2.12, 0), (0, 2.12, .17), .025, strip='iron', colour=WHITE)

def arbour(b, dead=False):
    """A table under a vine: posts and slats, with the grapes hanging through."""
    wood = PALE
    for sx in (-1, 1):
        for sz in (-1, 1): b.beam((sx * 1.26, FOOT, sz * .80), (sx * 1.26, 2.34, sz * .80), .12, .12, 'oak2', wood, chamfer=.02, up=(0, 0, 1), ends=False)
        bar(b, (sx * 1.26, 1.86, -.80), (sx * 1.26, 2.24, -.42), .07); bar(b, (sx * 1.26, 1.86, .80), (sx * 1.26, 2.24, .42), .07)
    for sz in (-1, 1): b.beam((-1.52, 2.36, sz * .80), (1.52, 2.36, sz * .80), .11, .14, 'oak', wood, chamfer=.02)
    for i in range(6): x = -1.30 + i * .52; b.beam((x, 2.47, -1.10), (x, 2.47, 1.10), .07, .10, 'oak2', HONEY, chamfer=0)
    b.box((0, .72, 0), (1.62, .07, .62), 'plank', HONEY, skip=()); [b.box((s * .60, .32, 0), (.09, .80, .46), 'plank', DARK, skip=('-y', '+y')) for s in (-1, 1)]
    for s in (-1, 1): seat(b, 0, s * .62, 1.50, .25)
    b.turned((-.30, .755, .02), [(.09, 0), (.13, .09), (.06, .19), (0, .23)], 'skin', 7, tint(0x6fa8a8), caps=False); bar(b, (-.18, .84, .02), (-.06, .93, .02), .03, tint(0x6fa8a8), strip='skin')
    for x, z in ((.12, .16), (-.02, -.18), (.52, -.14)): b.turned((x, .755, z), [(.04, 0), (.055, .07)], 'skin', 6, CREAM, caps=False)
    b.turned((.42, .755, .10), [(.10, 0), (.17, .05)], 'skin', 7, CLAY, caps=False); [orb(b, (.42 + dx, .82, .10 + dz), .062, c) for dx, dz, c in ((-.05, .03, APPLE[0]), (.06, .02, PEAR[0]), (0, -.06, ORANGE[0]))]
    r = b.rng
    for i in range(38):  # leaves over the slats, thick at the corner the vine climbs
        x = -1.45 + 2.9 * r.random() ** 1.35; z = r.uniform(-1.05, 1.05); leaf(b, (x, 2.50 + r.uniform(-.06, .12), z), r.uniform(.24, .36), vary(b, LEAF if i % 3 else LEAF2, .14), (-1.25 + b.j(.45), r.uniform(0, 6.3), b.j(.5)))
    for i in range(9): y = .25 + i * .25; a = i * 1.9; leaf(b, (-1.26 + math.cos(a) * .10, y, .80 + math.sin(a) * .10), .19, vary(b, LEAF, .14), (b.j(.4), math.pi / 2 - a, b.j(.6)))
    for i in range(12): leaf(b, (r.uniform(-1.5, 1.45), 2.33 + b.j(.10), 1.08 if i % 2 else -1.08), .22, vary(b, LEAF2, .14), (b.j(.4), b.j(.6) + (0 if i % 2 else math.pi), b.j(.6)))
    for x, z in ((-.95, .45), (-.55, -.40), (.10, .55), (.85, -.2)): b.turned((x, 2.38, z), [(.03, -.30), (.10, -.12), (.07, 0)], 'skin', 5, WINE, caps=False)
    lantern(b, (.25, 2.02, 0), .24)

# --- Stalls ------------------------------------------------------------------------
def hem(x, span):
    """Canvas pulled taut at the two end spars, with slack between them."""
    t = 1 - (x / span) ** 2
    return -.081 * t + .018 * math.sin(x * 7) * t


def scallops(b, x0, x1, n, y, z, paints, drop=.24):
    def edge(x):
        return y + hem(x, abs(x0))
    for i in range(n):
        a, c = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        m = (a + c) * .5
        length = drop * (.98 + .09 * math.cos(i * 1.45))
        pts = [(a, edge(a), z), (a, edge(a) - drop * .57, z + .025),
               (m + .019, edge(m) - length, z + .062 + .022 * math.sin(i * 4)),
               (c, edge(c) - drop * .57, z + .025), (c, edge(c), z)]
        for way in (1, -1):
            b.face([(x, v, w + .005 * way) for x, v, w in pts],
                   [b.uv('cloth', x, .87 - (y - v) * 2.1) for x, v, _ in pts],
                   dull(paints[(i + 1) % len(paints)], 1 if way > 0 else .7), out=(0, 0, way))

def grocer(b):
    """Everything ripe this week, heaped on a sloping counter under a striped awning."""
    for sx in (-1, 1):
        for sz, top in ((-.82, 2.72), (.86, 2.42)):
            b.beam((sx * 1.36, FOOT, sz), (sx * 1.36, top, sz), .11, .11, 'oak2', PALE,
                   chamfer=.02 if sz > 0 else 0, up=(0, 0, 1), ends=False)
        bar(b, (sx * 1.36, 2.66, -.95), (sx * 1.36, 2.38, 1.0), .08); quad(b, [(sx * 1.40, FOOT, .90), (sx * 1.40, FOOT, -.10), (sx * 1.40, 1.13, -.10), (sx * 1.40, .74, .90)], 'plank', HONEY, (sx, 0, 0), ((0, 0), (1, 0), (1, 1), (0, .75)))
    b.panel((-1.40, FOOT, .90), (2.8, 0, 0), (0, .88, 0), 'plank', HONEY, (0, 0, 1), cell=1.0); b.panel((1.40, FOOT, -.10), (-2.8, 0, 0), (0, 1.26, 0), 'plank', DARK, (0, 0, -1), cell=1.5)
    with b.frame((0, .935, .40), (.372, 0, 0)):
        from harvest import display, bulb
        b.panel((-1.42, .0, .56), (2.84, 0, 0), (0, 0, -1.12), 'plank', dull(DARK, .54), (0, 1, 0), cell=.68)
        for z in (-.54, 0, .56): b.box((0, .055, z), (2.88, .13, .035), 'plank', PALE, skip=('-y',))
        for i in range(5): b.box((-1.42 + i * .71, .05, .01), (.035, .11, 1.08), 'plank', PALE, skip=('-y', '-z', '+z'))
        display(b)
    n = 7
    xs = [1.56 - 3.12 * i / n for i in range(n + 1)]
    b.cloth([[(x, y + hem(x, 1.56), z) for x in xs]
             for y, z in ((2.80, -1.06), (2.80, -.30), (2.66, .50), (2.38, 1.20))], [RED, CREAM])
    scallops(b, 1.56, -1.56, n, 2.385, 1.20, [CREAM, RED])
    scallops(b, 1.56, -1.56, n, 2.80, -1.06, [CREAM, RED], .16)
    for x, count, garlic in ((-1.10, 3, False), (-.91, 3, True), (1.12, 2, False)):
        first = 1.67 + (3 - count) * .12 - (.08 if garlic else 0)
        bar(b, (x, first, .92), (x, 2.40, .92), .018, HONEY, strip='cloth')
        for i in range(count):
            bulb(b, (x + .026 * (-1) ** i, first + i * .126, .92 + b.j(.02)),
                 .068 if garlic else .079, vary(b, tint(0xf0e2cc if garlic else 0xd98d42)),
                 'garlic' if garlic else 'onion', tilt=.24)
    bar(b, (.62, 2.0, .92), (.62, 2.40, .92), .02, strip='iron', colour=WHITE); b.turned((.62, 1.80, .92), [(.03, 0), (.15, .06), (.16, .08)], 'brass', 8, caps=False); [bar(b, (.62 + dx, 1.87, .92 + dz), (.62, 2.06, .92), .012, strip='brass', colour=WHITE) for dx, dz in ((-.14, 0), (.14, 0), (0, .14))]
    sack(b, (-.95, SOIL, -.48), .22, .52, sides=6)
    sack(b, (-.50, SOIL, -.56), .20, .44, sides=6)
    b.box((.75, .22, -.50), (.62, .60, .46), 'plank', PALE, skip=('-y',))
    bulb(b, (.75, .61, -.50), .19, tint(0xe8812e), 'squash')

def wheel(b, at, r=.52, turn=(math.pi / 2, 0, 0), colour=PALE):
    with b.frame(at, turn):
        b.turned((0, 0, 0), [(r - .09, -.04), (r, -.04), (r, .04), (r - .09, .04), (r - .09, -.04)], 'oak2', 12, colour, caps=False); b.turned((0, 0, 0), [(.10, -.09), (.10, .09)], 'oak', 6, colour)
        for i in range(8): a = math.tau * i / 8; b.beam((math.cos(a) * .07, 0, math.sin(a) * .07), (math.cos(a) * (r - .06), 0, math.sin(a) * (r - .06)), .055, .045, 'oak', HONEY if colour is PALE else colour, chamfer=0, ends=False)

HOOP = [(-.70, .92), (-.76, 1.62), (-.52, 2.28), (.0, 2.62), (.50, 2.44), (.74, 2.10)]
def pottery(b, x, glaze, height, width, belly):
    """Slip-trailed decoration on a turned clay body. Share each ring's normals,
    and paint a dark mouth so the shelf never shows through the jug."""
    with b.frame((x, 1.066, .85 + b.j(.045)), (0, b.j(.52), 0)):
        n = 7
        def ring(rad, level, ny, colour):
            points = []
            for i in range(n):
                c, s = math.cos(i * math.tau / n), math.sin(i * math.tau / n)
                p = (rad * width * c, level * height, rad * width * s)
                b.paint_point(p, colour, (c, ny, s))
                points.append(p)
            return points
        foot = ring(.064, 0, -.58, (.54, .47, .40))
        bottom = ring(.135, belly, -.18, WHITE)
        top = ring(.131, belly + .085, .24, WHITE)
        neck = ring(.057, .83, .6, (.76, .69, .64))
        lip = ring(.079, 1., .36, (1.18, 1.08, .91))
        for a, d, paint in ((foot, bottom, glaze), (bottom, top, CREAM),
                            (top, neck, glaze), (neck, lip, glaze)):
            for i in range(n):
                j = (i + 1) % n
                pts = [a[i], a[j], d[j], d[i]]
                b.face(pts, [b.uv('skin', .4 + point[0], .07 + .86 * point[1] / height) for point in pts],
                       paint, True, ('from', (0, height * .33, 0)) if a != neck else (a[i][0], -.04, a[i][2]))
        b.face(lip, [b.uv('skin', x, .5 + z) for x, y, z in lip], dull(glaze, .14), out=(0, 1, 0))


def trader(b):
    """A wagon that opens into a shop: pots along the counter, cloth on the rail, a lamp for late buyers."""
    b.box((0, .72, -.05), (2.72, .16, 1.30), 'plank', HONEY); upright(b, -1.36, 1.36, .80, 1.12, -.70, TEAL, out=-1); upright(b, -1.36, 1.36, .80, 1.12, -.66, dull(TEAL, .7), out=1)
    b.box((0, .60, -.05), (2.5, .12, .16), 'oak', PALE, skip=('+y',)); bar(b, (-.30, .44, -.80), (-.30, .44, .72), .10)
    for z in (-.80, .70): wheel(b, (-.30, SOIL + .52, z))
    for x in (-1.18, 1.18): [bar(b, (x, SOIL, z), (x, .66, z * .9), .08) for z in (-.55, .48)]
    for z in (-.42, .34): b.beam((1.30, .66, z), (1.50, .10, z), .07, .08, 'oak', PALE, chamfer=0)
    b.box((0, 1.04, .82), (2.80, .06, .46), 'plank', PALE); upright(b, -1.36, 1.36, .78, 1.02, .62, TEAL)
    for x in (-1.2, 0, 1.2): b.beam((x, .74, .60), (x, 1.0, .96), .05, .06, 'oak', PALE, chamfer=0, ends=False)
    n = 7
    xs = [1.42 - 2.84 * i / n for i in range(n + 1)]
    b.cloth([[(x, y + hem(x, 1.42) * .65, z) for x in xs] for z, y in HOOP], [TEAL, CREAM])
    b.cloth([[(x, 2.10 + hem(x, 1.42) * .65, .74) for x in xs],
             [(x * 1.03, 2.16 + hem(x, 1.42), 1.34) for x in xs]], [TEAL, CREAM])
    scallops(b, 1.463, -1.463, n, 2.16, 1.34, [CREAM, TEAL], .22)
    for x in (-1.40, 1.40):
        for (z0, y0), (z1, y1) in zip([(-.68, .74)] + HOOP, HOOP): b.beam((x, y0, z0), (x, y1, z1), .055, .055, 'oak', HONEY, chamfer=0, ends=False)
        bar(b, (x, 1.06, .98), (x * 1.02, 2.14, 1.30), .045, HONEY); bar(b, (x, .80, .62), (x, 2.12, .73), .07)
    pots = [(-1.12, CLAY, .30, .8), (-.72, tint(0x4f8fa0), .22, 1.), (-.34, tint(0xe6c27a), .34, .72), (.10, CLAY, .20, 1.1), (.46, tint(0x7da06a), .28, .85)]
    for i, (x, colour, h, k) in enumerate(pots):
        pottery(b, x, vary(b, colour), h, k, (.21, .39, .28, .55, .26)[i])
    rolls = [tint(0xc64f46), tint(0xe6b04a), tint(0x4b7fae), tint(0x7c5596), tint(0x5a9a68), tint(0xe08a58)]
    for i in range(6):
        b.turned((-1.15 + (i % 5 if i < 5 else 1.5) * .40, .92 if i < 5 else 1.12, -.36),
                 [(.10, -.0), (.10, .52)], 'cloth', 5, vary(b, rolls[i]), (math.pi / 2 - .05, 0, 0))
    # Hang the weft over the lip of the cart, preserving all three stripes.
    for i, (x, w, a) in enumerate(((.78, .36, 0), (1.16, .34, 3))):
        edge = [(x - w/2 + w*k/3, .62 + .065*i + .032*math.sin(k*3+i), 1.09 + .026*math.sin(k*2+i)) for k in range(4)]
        for k in range(3):
            c = rolls[(a + k * 2) % 6]
            l, r = edge[k], edge[k+1]
            quad(b, [l, r, (r[0], 1.085, 1.06), (l[0], 1.085, 1.06)], 'cloth', c, (0, 0, 1))
            quad(b, [(l[0], 1.085, 1.06), (r[0], 1.085, 1.06),
                     (r[0], 1.085, .66), (l[0], 1.085, .66)], 'cloth', c, (0, 1, 0))
    for s, a in ((-1, 1), (1, 3)):  # a rug hung at each end
        for k in range(4): z0, z1 = -.42 + k * .21, -.21 + k * .21; c = rolls[(a + k % 2 * 2) % 6]; [quad(b, [(s * (1.46 + .004 * way), 1.10, z0), (s * (1.46 + .004 * way), 1.10, z1), (s * (1.45 + .004 * way), 2.06, z1), (s * (1.45 + .004 * way), 2.06, z0)], 'cloth', dull(c, 1 if way > 0 else .7), (s * way, 0, 0)) for way in (1, -1)]
        bar(b, (s * 1.45, 2.08, -.52), (s * 1.45, 2.08, .50), .04, HONEY, ends=True)
    lantern(b, (.95, 1.82, 1.10), .14); b.box((.98, .12, -.98 + .50), (.60, .40, .40), 'plank', HONEY, skip=('-y',))

# --- From across town ------------------------------------------------------------
def hut(b, x0, x1, z0, z1, H, paint, foot):
    for at, turn, w in ((((x0 + x1) / 2, z1), 0, x1 - x0), (((x0 + x1) / 2, z0), math.pi, x1 - x0), ((x1, (z0 + z1) / 2), math.pi / 2, z1 - z0), ((x0, (z0 + z1) / 2), -math.pi / 2, z1 - z0)):
        with b.frame((at[0], 0, at[1]), (0, turn, 0)): b.panel((-w / 2, foot, 0), (w, 0, 0), (0, H - foot, 0), 'plaster', paint, cell=9); quad(b, [(-w / 2, FOOT, .05), (w / 2, FOOT, .05), (w / 2, foot, .05), (-w / 2, foot, .05)], 'stone', WHITE, (0, 0, 1), ((0, 0), (w, 0), (w, .72), (0, .72)))
def pane(b, x, y, w, h, z, strip='glass', colour=WHITE): b.panel((x - w / 2, y, z), (w, 0, 0), (0, h, 0), strip, colour, (0, 0, 1), cell=9)
def shell_roof(b, y, reach, z0, z1, strip, colour, rows=2):
    for s in (-1, 1):
        for r in range(rows): a, c = reach * (rows - r) / rows, reach * (rows - r - 1) / rows; quad(b, [(s * a, y(a) + .05, z0), (s * a, y(a) + .05, z1), (s * c, y(c) + .05, z1), (s * c, y(c) + .05, z0)], strip, colour, (s, 1, 0), ((0, 0), (z1 - z0, 0), (z1 - z0, 1), (0, 1)))
        for z, way in ((z0, -1), (z1, 1)): b.face([(0, y(0) + .05, z), (s * reach, y(reach) + .05, z), (s * reach, y(reach) - .15, z), (0, y(0) - .2, z)], [b.uv(strip, v, .4) for v in (0, 1, 1, 0)], dull(colour, .7), out=(0, 0, way))
def far_homes():
    b = Build(63)
    with lot(b, HOMES, BAKER):
        hut(b, BX0, BX1, -BZ, BZ, BH, OCHRE, .46); at = len(b.pieces[-1].faces)
        with b.frame(**slope()): shell_roof(b, thatch_y, BE, -BX1 - .2, -BX0 + .24, 'thatch', STRAW, 3)
        for x, way in ((BX0, -1), (BX1, 1)): b.face([(x, BH, -BZ), (x, BH, BZ), (x, thatch_y(0) - .1, 0)], [b.uv('plaster', v, .5) for v in (0, 2, 1)], OCHRE, out=(way, 0, 0))
        pane(b, -.22, 0, .84, 1.80, BZ + .03, 'plank', GREEN)
        for x in (-1.26, .82): pane(b, x, .98, .56, .78, BZ + .03); pane(b, x, .72, .72, .20, BZ + .12, 'skin', LEAF)
        pillar(b, (BX1 + .25, -.15), .50, .9, FOOT, 2.2); pillar(b, (BX1 + .25, -.15), .50, .54, 2.2, 5.2)
    with lot(b, HOMES, FISHER):
        front = FZ + FJ; hut(b, -FX, FX, -FZ, FZ, FH, CREAM, .62); shell_roof(b, slate_y, FE, -FZ - .26, front + .26, 'slate', SLATE)
        for z, way in ((front, 1), (-FZ, -1)): b.face([(-FX, FH, z), (FX, FH, z), (0, slate_y(0), z)], [b.uv('plank', v, u) for v, u in ((0, .1), (0, .9), (2, .5))], tint(0x9cc3d8), out=(0, 0, way))
        pane(b, .52, 0, .82, 1.72, FZ + .03, 'plank', BLUE); pane(b, -.80, 1.02, .92, .72, FZ + .03); pane(b, 0, 2.88, .5, .5, front + .03); pillar(b, (-.95, -.75), .52, .52, 2.9, 5.2)
    with lot(b, HOMES, TAVERN):
        parasol(b, 2.24, 1.46, (RED, CREAM), plain=True); bar(b, (0, SOIL, 0), (0, 2.8, 0), .10, HONEY); b.turned((0, .78, 0), [(.74, 0), (.74, .06)], 'plank', 6, HONEY)
        for s in (-1, 1): b.box((s * 1.12, .22, 0), (.30, .42, 1.3), 'plank', HONEY, skip=('-y',))
    return b
def far_stalls():
    b = Build(64)
    with lot(b, STALLS, GROCER):
        n = 7; xs = [1.56 - 3.12 * i / n for i in range(n + 1)]
        for i, (x0, x1) in enumerate(zip(xs, xs[1:])):
            for (y0, z0), (y1, z1) in zip(((2.80, -1.06), (2.66, .50)), ((2.66, .50), (2.38, 1.20))): quad(b, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)], 'cloth', (RED, CREAM)[i % 2], (0, 1, .2))
            quad(b, [(x0, 2.38, 1.2), (x1, 2.38, 1.2), (x1, 2.20, 1.2), (x0, 2.20, 1.2)], 'cloth', (CREAM, RED)[i % 2], (0, 0, 1))
        for sx in (-1, 1): [bar(b, (sx * 1.36, FOOT, z), (sx * 1.36, 2.5, z), .11) for z in (-.82, .86)]
        b.box((0, .38, .40), (2.8, 1.04, 1.0), 'plank', HONEY, skip=('-y', '+y'))
        for i, c in enumerate((PLUM, CABBAGE, APPLE, ORANGE)): x = -1.4 + i * .7; quad(b, [(x, .88, .9), (x + .7, .88, .9), (x + .7, 1.18, -.1), (x, 1.18, -.1)], 'skin', c[0], (0, 1, 0))
    with lot(b, STALLS, TRADER):
        n = 7; xs = [1.42 - 2.84 * i / n for i in range(n + 1)]; line = [(-.70, .92), (-.60, 2.1), (0, 2.62), (.74, 2.10), (1.34, 2.16)]
        for i, (x0, x1) in enumerate(zip(xs, xs[1:])):
            for (z0, y0), (z1, y1) in zip(line, line[1:]): quad(b, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)], 'cloth', (TEAL, CREAM)[i % 2], (0, y0 + y1 - 2, z0 + z1 - .2))
        b.box((0, .86, .08), (2.76, .42, 1.6), 'plank', HONEY); b.turned((-.30, SOIL + .52, .70), [(.52, -.04), (.52, .04)], 'oak2', 8, PALE, (math.pi / 2, 0, 0))
        for x in (-1.36, 1.36): bar(b, (x, SOIL, .3), (x, 2.1, .6), .08)
    with lot(b, STALLS, ARBOUR):
        for sx in (-1, 1): [bar(b, (sx * 1.26, FOOT, z), (sx * 1.26, 2.4, z), .12) for z in (-.8, .8)]
        b.box((0, 2.48, 0), (2.9, .16, 2.1), 'skin', LEAF); b.box((0, .52, 0), (1.62, .46, .62), 'plank', HONEY)
        for s in (-1, 1): b.box((0, .22, s * .62), (1.5, .42, .25), 'plank', HONEY, skip=('-y',))
    return b

# --- After the fall ------------------------------------------------------------------
COLD, BURNT = tint(0xaaa498), tint(0x72594a)
def stub(b, x0, x1, z0, z1, heights, foot=.46, n=6, paint=tint(0xb7a88d)):
    """What the fire left of four walls; `heights` gives each wall's line, front, back, +x and -x."""
    T = .22
    for (at, turn, w), rise in zip(((((x0 + x1) / 2, z1), 0, x1 - x0), (((x0 + x1) / 2, z0), math.pi, x1 - x0), ((x1, (z0 + z1) / 2), math.pi / 2, z1 - z0), ((x0, (z0 + z1) / 2), -math.pi / 2, z1 - z0)), heights):
        with b.frame((at[0], 0, at[1]), (0, turn, 0)):
            xs = [-w / 2 + w * i / n for i in range(n + 1)]; ys = [max(.12, rise(x / w) + (b.j(.10) if n > 4 else 0)) for x in xs]
            for a, c, h0, h1 in zip(xs, xs[1:], ys, ys[1:]):
                f0, f1 = min(h0, foot), min(h1, foot); quad(b, [(a, FOOT, .06), (c, FOOT, .06), (c, f1, .06), (a, f0, .06)], 'stone', COLD, (0, 0, 1), ((a + 3, 0), (c + 3, 0), (c + 3, (f1 - FOOT) / .83), (a + 3, (f0 - FOOT) / .83)))
                if max(h0, h1) > foot: quad(b, [(a, f0, 0), (c, f1, 0), (c, h1, 0), (a, h0, 0)], 'plaster', paint, (0, 0, 1), ((a + 3, f0 * .8), (c + 3, f1 * .8), (c + 3, min(1, h1 * .8)), (a + 3, min(1, h0 * .8))))
                quad(b, [(a, .05, -T), (c, .05, -T), (c, h1, -T), (a, h0, -T)], 'stone', dull(COLD, .8), (0, 0, -1), ((a + 1, 0), (c + 1, 0), (c + 1, min(1, h1 / .83)), (a + 1, min(1, h0 / .83)))); quad(b, [(a, h0, .06 if h0 <= foot else 0), (c, h1, .06 if h1 <= foot else 0), (c, h1, -T), (a, h0, -T)], 'stone', ASH, (0, 1, 0), ((a, .7), (c, .7), (c, .95), (a, .95)))
            for x, h, s in ((xs[0] + .015, ys[0], -1), (xs[-1] - .015, ys[-1], 1)): quad(b, [(x, 0, 0), (x, 0, -T), (x, h, -T), (x, h, 0)], 'stone', COLD, (s, 0, 0), ((0, 0), (.22, 0), (.22, min(1, h)), (0, min(1, h))))
def hill(*peaks): return lambda t: max(h - abs(t - c) * k for c, h, k in peaks)
def rubble(b, spots, big=.30):
    for x, z in spots: s = big * b.rng.uniform(.7, 1.3); b.stone((x, SOIL + s * .24, z), (s, s * .62, s * .8), (b.j(.2), b.j(3), b.j(.2)), COLD, .03)
def heap(b, x, z, r, h, colour, strip='thatch', sides=9):
    """A burnt roof come down in one soft mound."""
    ring = [[(x + math.cos(math.tau * i / sides) * r * k * (1 + b.j(.10)), y + b.j(.04), z + math.sin(math.tau * i / sides) * r * k * (1 + b.j(.10))) for i in range(sides)] for k, y in ((1, .04), (.62, h * .7))]; top = (x + b.j(.1), h, z + b.j(.1))
    for i in range(sides):
        k = (i + 1) % sides; b.face([ring[0][i], ring[0][k], ring[1][k], ring[1][i]], [b.uv(strip, i * .5 + u, v) for u, v in ((0, 0), (.6, 0), (.5, .9), (.1, .9))], vary(b, colour), True, ('from', (x, -.5, z))); b.face([ring[1][i], ring[1][k], top], [b.uv(strip, i * .5 + u, v) for u, v in ((0, .1), (.5, .1), (.25, .95))], vary(b, colour), True, ('from', (x, -.5, z)))
def spar(b, p, q, w=.13): b.beam(p, q, w, w, 'oak2', BURNT, chamfer=0)
def bed(b, x0, x1, z0, z1, y=.06): quad(b, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], 'plank', SOOT, (0, 1, 0), ((0, 0), (3, 0), (3, 1), (0, 1)))
def rag(b, pts, colour): [b.face([(p[0], p[1] + .006 * w, p[2]) for p in pts], [b.uv('cloth', p[0], .5) for p in pts], dull(colour, .6 if w > 0 else .4), out=(0, w, .1 * w)) for w in (1, -1)]

def ruin_homes(plain=False):
    b = Build(65); n = 3 if plain else 7
    with lot(b, HOMES, BAKER):
        stub(b, BX0, BX1, -BZ, BZ, (hill((-.5, 1.5, 3), (.5, .7, 2), (.1, .35, 0)), hill((.4, 1.2, 2), (-.3, .6, .5)), hill((0, 2.0, 1.6)), hill((-.4, .9, 1.4), (.5, 1.6, 3))), n=n); bed(b, BX0 + .1, BX1 - .1, -BZ + .1, BZ - .1); oven(b, COLD, 3.35, False)
        heap(b, -.45, -.35, 1.25, .74, tint(0x6e5f42), sides=6 if plain else 9)
        spar(b, (-1.5, .3, -1.2), (.7, 1.55, .3)); spar(b, (.9, .2, 1.1), (-.8, 1.25, -.5)); spar(b, (BX0 + .1, .1, BZ - .1), (BX0 + .12, 2.15, BZ - .12), .16)
        if not plain:
            spar(b, (.3, .25, -1.4), (-1.0, .95, .7), .10); quad(b, [(-.62, .0, BZ + .30), (.22, .0, BZ + .34), (.18, 1.15, BZ + .02), (-.66, 1.12, BZ - .02)], 'plank', dull(GREEN, .5), (0, .3, 1), ((0, .02), (0, .98), (1.1, .98), (1.1, .02))); rubble(b, ((-1.5, 2.05), (.7, 2.0), (1.2, 1.95), (-1.9, -1.9), (1.0, -2.0), (-1.98, .3)))
    with lot(b, HOMES, FISHER):
        stub(b, -FX, FX, -FZ, FZ, (hill((-.5, .9, 1), (.5, .8, 2)), hill((.5, 1.5, 2.2), (-.5, .7, .4)), hill((.5, 1.3, 1.5)), hill((.5, 1.4, 1.2), (-.5, .7, 1))), .62, n); bed(b, -FX + .1, FX - .1, -FZ + .1, FZ - .1)
        for s in (-1, 1): spar(b, (s * (FX - .02), FOOT, FZ - .02), (s * (FX - .06), 2.2, FZ + .02), .17); spar(b, (s * (FX + .15), 2.05, FZ), (s * .04, 4.30 if s < 0 else 4.22, FZ + .06), .13)
        spar(b, (-FX - .1, 2.2, FZ + .02), (FX + .1, 2.16, FZ + .02), .17); spar(b, (0, 4.2, FZ), (-.3, 1.1, -1.3), .13); pillar(b, (-.95, -.75), .56, .56, 0, 2.6, COLD)
        with b.frame((.75, .36, -.45), (.10, .4, -.32)): b.box((0, 0, 0), (1.5, .07, 1.4), 'plank', SOOT, skip=('-y',)); [quad(b, [(-.75, .05 + .02 * r, .7 - r * .45), (.75, .05 + .02 * r, .7 - r * .45), (.75, .045, .22 - r * .45), (-.75, .045, .22 - r * .45)], 'slate', dull(SLATE, .62), (0, 1, 0), ((0, 0), (1.5, 0), (1.5, 1), (0, 1))) for r in range(3)]
        if not plain: heap(b, -.7, .6, .75, .40, tint(0x5a6b7e), 'slate', 7); rubble(b, ((-1.2, 2.0), (1.5, 2.05), (.2, 2.02), (-2.0, -.6), (2.0, -1.2), (1.98, .7)))
    with lot(b, HOMES, TAVERN):
        b.turned((.25, .25, .05), [(.70, 0), (.70, .06)], 'plank', 6 if plain else 9, BURNT, (.95, .5, 0)); b.turned((-.15, SOIL, -.1), [(.26, 0), (.32, .34), (.30, .52)], 'plank', 6 if plain else 8, BURNT, caps=False); spar(b, (-.15, .1, -.1), (-.55, 1.85, .1), .06)
        b.box((-1.12, .36, .05), (.30, .06, 1.2), 'plank', BURNT, (.12, 0, .1)); b.box((1.1, .0, .1), (.30, .06, 1.3), 'plank', BURNT, (0, .4, 0))
        if not plain: rag(b, [(-.55, 1.80, .1), (.35, .95, .45), (.15, .50, .75), (-.55, .75, .60)], RED); rag(b, [(-.55, 1.80, .1), (-.55, .75, .60), (-1.05, .85, .25)], CREAM); rubble(b, ((.9, -.7), (-.8, .8)), .24)
    return b

def ruin_stalls(plain=False):
    b = Build(66)
    with lot(b, STALLS, GROCER):
        for x, z, h, lean in ((-1.36, -.82, 2.5, .10), (1.36, -.82, 1.5, -.1), (-1.36, .86, 1.2, -.05), (1.36, .86, 2.1, .22)): spar(b, (x, FOOT, z), (x + lean, h, z + b.j(.05)), .11)
        b.panel((-1.40, FOOT, .88), (1.7, 0, 0), (0, .74, 0), 'plank', BURNT, (0, 0, 1), cell=1); b.panel((.30, FOOT, .84), (-1.7, 0, 0), (0, .74, 0), 'plank', SOOT, (0, 0, -1), cell=2)
        with b.frame((-.45, .62, .35), (.30, 0, -.16)): b.box((0, 0, 0), (1.9, .06, 1.0), 'plank', BURNT)
        with b.frame((.95, .18, .30), (.15, .3, .22)): b.box((0, 0, 0), (1.1, .06, .9), 'plank', BURNT)
        rag(b, [(-1.26, 2.44, -.8), (-.3, 1.75, -.55), (-.5, 1.30, .10), (-1.30, 1.55, .15)], RED); rag(b, [(-.3, 1.75, -.55), (.35, 1.05, -.45), (-.05, .85, .05), (-.5, 1.30, .10)], CREAM)
        if not plain: [orb(b, (x, SOIL + r * .5, z), r, dull(c, .6), .8) for x, z, r, c in ((.6, 1.02, .16, tint(0xe8812e)), (1.3, 1.1, .11, CABBAGE[0]), (-.2, 1.08, .10, APPLE[0]), (.2, -.9, .10, APPLE[1]))]; rubble(b, ((-1.1, -.4), (.4, -.6)), .22)
    with lot(b, STALLS, TRADER):
        with b.frame((.05, .40, -.05), (0, 0, -.28)):  # the wagon, down on one corner
            b.box((0, 0, 0), (2.7, .15, 1.28), 'plank', BURNT); upright(b, -1.35, .5, .07, .40, -.64, dull(TEAL, .5), out=-1); upright(b, -1.35, .5, .07, .40, -.60, dull(TEAL, .4), out=1)
            for x, k in ((-1.32, 5), (0, 3), (1.32, 2)):
                for (z0, y0), (z1, y1) in list(zip(HOOP, HOOP[1:]))[:k]: spar(b, (x, y0 - .85, z0), (x, y1 - .85, z1), .055)
            rag(b, [(-1.32, 1.76, 0), (-.05, 1.72, -.02), (-.25, 1.25, .45), (-1.32, 1.5, .55)], TEAL)
        if plain: b.turned((-.45, .44, .74), [(.50, -.04), (.50, .04)], 'oak2', 7, BURNT, (math.pi / 2, 0, 0))
        else: wheel(b, (-.45, .44, .76), colour=BURNT); wheel(b, (1.05, .02, .80), turn=(.12, 0, -.08), colour=BURNT); [b.turned((x, SOIL, z), [(.08, 0), (.13, .10), (.12, .15)], 'skin', 6, dull(CLAY, .6), (b.j(.5), 0, b.j(.5)), caps=False) for x, z in ((.3, 1.05), (-1.2, .95))]
    with lot(b, STALLS, ARBOUR):
        for x, z, h, lean in ((-1.26, -.8, 2.3, .06), (1.26, -.8, 2.2, -.12), (-1.26, .8, 1.0, .05), (1.26, .8, .6, 0)): spar(b, (x, FOOT, z), (x + lean, h, z), .12)
        spar(b, (-1.4, 2.32, -.8), (1.35, 2.18, -.8), .12); spar(b, (-.9, 2.3, -.8), (-.5, .1, .7), .08); spar(b, (.3, 2.25, -.8), (.7, .05, .55), .08); spar(b, (-1.2, .02, .95), (1.2, .06, .75), .11)
        with b.frame((.1, .38, .0), (.0, .2, .30)): b.box((0, 0, 0), (1.5, .07, .60), 'plank', BURNT)
        if not plain: [leaf(b, (-1.24 + b.j(.10), .5 + i * .22, -.72 + b.j(.10)), .11, tint(0x6b5a38), (b.j(.5), b.rng.uniform(0, 6), b.j(.6))) for i in range(9)]; b.box((0, .30, .74), (1.4, .06, .25), 'plank', BURNT, (0, .1, .12)); rubble(b, ((-.7, -.4), (.9, .3)), .22)
    return b

def whole_homes():
    b = Build(61)
    for place, make in ((BAKER, baker), (FISHER, fisher), (TAVERN, tavern_table)):
        with lot(b, HOMES, place): make(b)
    return b
def whole_stalls():
    b = Build(62)
    b.ambient_floor = .33
    for place, make in ((GROCER, grocer), (TRADER, trader), (ARBOUR, arbour)):
        with lot(b, STALLS, place): make(b)
    return b

only = os.environ.get('ONLY')
char = lambda p, n: burnt(p, n, .8, 4.2)
make = {'homes': (whole_homes, 56, 1.3, weather), 'homes-far': (far_homes, 40, 1.6, weather), 'homes-ruin': (ruin_homes, 56, 1.2, char), 'homes-ruin-far': (lambda: ruin_homes(True), 40, 1.4, char),
        'stalls': (whole_stalls, 56, 1.1, weather), 'stalls-far': (far_stalls, 40, 1.4, weather), 'stalls-ruin': (ruin_stalls, 56, 1.1, char), 'stalls-ruin-far': (lambda: ruin_stalls(True), 40, 1.3, char)}
if not only:
    from street_shade import bake_street_shade
    bake_street_shade([('homes', HOMES, (BAKER, FISHER, TAVERN), whole_homes(), ruin_homes()),
                       ('stalls', STALLS, (GROCER, TRADER, ARBOUR), whole_stalls(), ruin_stalls())])
if '--shade-only' not in sys.argv:
    export('street', [mesh_of(name, row[0](), *row[1:]) for name, row in make.items() if not only or name in only.split(',')])
