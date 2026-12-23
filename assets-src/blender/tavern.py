"""Builds the Elaris Tavern, Bram's inn: a stone taproom under an overhanging timber
storey with lit windows, its ridge along the street and the great chimney standing
on the wall where the room has its hearth. Parts as in market.py.

    blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/tavern.py -- tmp/tavern
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *

bpy.ops.wm.read_factory_settings(use_empty=True)
W, D, H = 6.1, 4.9, 3.188          # shell width and depth, wall height
X, Z = W / 2, D / 2
DOOR, HALF, TALL = .5, .75, 2.2    # doorway centre, half width, height
IN, OUT = .17, .075                # wall faces, in and out from the shell line
SILL, HEAD = .98, 2.26             # the taproom's windows
JET = .45                          # how far the upper storey overhangs the street
LIP, MID, RUN = Z + JET, JET / 2, (D + JET) / 2  # its front, and the roof's middle and half depth
FLOOR, EAVE = H, 4.95        # the upper storey's foot and head
OVER, VERGE, PEAK = .42, .38, 2.25
EX, EZ = X + VERGE, RUN + OVER     # half the roof, along the ridge and down the slope
BAY, BAY_HALF, BAY_OUT, BAY_EAVE, BAY_PEAK = DOOR, 1.02, .24, 5.10, 6.52  # the gabled bay over the door
HEARTH, STACK = .6, 7.75           # the chimney along its wall, and its top
CLAY, RED, CREAM, INFILL = tint(0xd0604a), tint(0xb04a44), tint(0xfff3d8), tint(0xfff4de)
POT = tint(0xd98a5c)
FRONT = [(-1.78, 1.46, SILL, HEAD), (DOOR, HALF * 2, 0, TALL), (2.27, .86, SILL, HEAD)]
BACK = [(-1.65, .95, SILL + .06, HEAD), (1.45, .95, SILL + .06, HEAD)]
WEST = [(-1.42, .80, SILL + .06, HEAD)]   # the hearth takes the rest of this wall
EAST = [(-1.05, 1.0, SILL + .06, HEAD)]   # the notice board hangs inside the rest of this one
WALLS = [((0, 0, Z), 0, W, FRONT), ((0, 0, -Z), math.pi, W, BACK), ((X, 0, 0), math.pi / 2, D, WEST), ((-X, 0, 0), -math.pi / 2, D, EAST)]
ARM = 4.46                         # the tankard's bracket, high enough that mug and bracket are built together
UP, DOWN = FLOOR + .62, FLOOR + 1.42      # the lit windows upstairs

def roof_y(d):
    """The roof's line by distance from the ridge: steep, easing out over the eaves."""
    t = min(1.2, abs(d) / EZ); return EAVE - .15 + PEAK * (1 - t) + .30 * t * t - .30 * t + .02
def reach(y):
    """How far from the ridge the roof comes down to height `y`."""
    lo, hi = 0., EZ
    for _ in range(30): m = (lo + hi) / 2; lo, hi = (m, hi) if roof_y(m) > y else (lo, m)
    return lo
def sway(b):
    """An old ridge sags between its gables."""
    def drop(p): k = max(0, (p.y - EAVE - .2) / PEAK) * max(0, 1 - (p.x / X) ** 2); return Vector((p.x, p.y - .15 * k, p.z))
    for piece in b.pieces: piece.faces = [([drop(p) for p in pts], uvs, c, s) for pts, uvs, c, s in piece.faces]
def slope(): return dict(at=(0, 0, MID), turn=(0, -math.pi / 2, 0))  # tiles() runs its courses along z; here +x is the street side

# --- Whole -------------------------------------------------------------------
def wall(b, length, openings, plain=False):
    """One side of the taproom: squared stone outside, limewash within."""
    half = length / 2; u = length * 1.7; edges = sorted({-half, half} | {v for c, w, _, _ in openings for v in (c - w / 2, c + w / 2)}); cell = 3 if plain else .85
    for a, c in zip(edges, edges[1:]):
        hole = next((o for o in openings if abs((a + c) / 2 - o[0]) < o[1] / 2), None)
        for low, high in (((FOOT, H),) if not hole else ((FOOT, hole[2]), (hole[3], H))):
            if high - low > .02 and not (hole and hole[2] == 0 and low < 0): masonry(b, a - (OUT if plain and a == -half else 0), c + (OUT if plain and c == half else 0), low, high, OUT, u, cell)
        for low, high in (((0, H),) if not hole else ((0, hole[2]), (hole[3], H))):
            if high - low > .02 and not plain: b.panel((c, low, -IN), (a - c, 0, 0), (0, high - low, 0), 'plaster', LIME, cell=.8)
    for c, w, foot, head in openings:
        for s in (-1, 1): b.panel((c + s * w / 2, foot, -IN), (0, 0, IN + OUT), (0, head - foot, 0), 'stone', PALE_STONE, (-s, 0, 0), cell=1)
        b.panel((c - w / 2, head, -IN), (w, 0, 0), (0, 0, IN + OUT), 'plank', DARK, (0, -1, 0), cell=2)
        if foot: b.panel((c - w / 2, foot, -IN), (w, 0, 0), (0, 0, IN + OUT), 'plank', PALE, (0, 1, 0), cell=2)
PALE_STONE = tint(0xf2ead8)

def fittings(b, length, openings):
    """Lintels, sills and glazing bars, and the door's frame and step."""
    for c, w, foot, head in openings:
        if foot:
            b.beam((c - w / 2 - .20, head + .10, OUT - .02), (c + w / 2 + .20, head + .10, OUT - .02), .16, .22, chamfer=.025)
            b.box((c, foot - .05, OUT + .02), (w + .30, .13, .22), 'ashlar', PALE_STONE, skip=('-z',))
            n = 2 if w < 1.2 else 4
            for i in range(1, n): b.beam((c - w / 2 + w * i / n, foot, -.02), (c - w / 2 + w * i / n, head, -.02), .06, .07, chamfer=0, ends=False)
            b.beam((c - w / 2, head - .42, -.02), (c + w / 2, head - .42, -.02), .05, .06, chamfer=0, ends=False)
        else:
            for s in (-1, 1): b.beam((c + s * (HALF + .10), FOOT, .08), (c + s * (HALF + .10), TALL + .04, .08), .20, .26, up=(0, 0, 1), chamfer=.03, skip=('-u',), ends=False)
            b.beam((c - HALF - .34, TALL + .14, .09), (c + HALF + .34, TALL + .14, .09), .30, .22, chamfer=.035)
            b.box((c, -.03, .20), (HALF * 2 + .1, .19, .50), 'stone', skip=('-y', '-z'))

def quoins(b):
    for sx in (-1, 1):
        for sz in (-1, 1):
            y = FOOT
            for i in range(9):
                h = .36 + (.02 if i % 2 else -.02); k = .46 if i % 2 else .30; b.stone((sx * (X - k / 2 + .10), y + h / 2, sz * (Z - (.76 - k) / 2 + .10)), (k, h - .012, .76 - k), course=i % 3, rough=.007, colour=PALE_STONE); y += h

def storey(b, length, windows, studs=(), top=EAVE, low=FLOOR):
    """The timbered upper wall: limed panels in close-set oak, with lit windows."""
    half = length / 2; edges = sorted({-half, half} | {v for c, w, _ in windows for v in (c - w / 2, c + w / 2)})
    for a, c in zip(edges, edges[1:]):
        hole = next((o for o in windows if abs((a + c) / 2 - o[0]) < o[1] / 2), None)
        for y0, y1 in (((low, top),) if not hole else ((low, UP), (DOWN, top))): b.panel((a, y0, 0), (c - a, 0, 0), (0, y1 - y0, 0), 'plaster', INFILL, cell=.8)
    b.beam((-half, low + .11, .03), (half, low + .11, .03), .20, .22, chamfer=.03, skip=('-w',), ends=False); b.beam((-half, top - .08, .03), (half, top - .08, .03), .14, .17, skip=('-w',), ends=False)
    for a, c in zip([-half] + [c + w / 2 for c, w, _ in windows], [c - w / 2 for c, w, _ in windows] + [half]):
        if c - a > .25: b.beam((a, UP - .02, .025), (c, UP - .02, .025), .09, .12, 'oak', skip=('-w',), ends=False)
    for x in studs: b.beam((x, low + .2, .01), (x, top - .15, .01), .115, .10, up=(0, 0, 1), skip=('-u',), ends=False)
    for c, w, lights in windows: lit_window(b, c, w, UP, DOWN, lights, 0)

def lit_window(b, c, w, foot, head, lights, z):
    """Leaded lights with the lamps lit behind them, between oak mullions."""
    k = 96 / PER_TILE / (head - foot)
    for i in range(lights):
        a, e = c - w / 2 + w * i / lights, c - w / 2 + w * (i + 1) / lights; u = b.rng.randrange(20) * .1; dim = b.rng.uniform(.80, 1.)
        b.face([(a, foot, z - .03), (e, foot, z - .03), (e, head, z - .03), (a, head, z - .03)], [b.uv('glass', u, .02), b.uv('glass', u + (e - a) * k, .02), b.uv('glass', u + (e - a) * k, .98), b.uv('glass', u, .98)], (dim, dim, dim), out=(0, 0, 1))
    for i in range(lights + 1): x = c - w / 2 + w * i / lights; end = i in (0, lights); b.beam((x, foot, z + .02), (x, head, z + .02), .12 if end else .065, .13, up=(0, 0, 1), skip=('-u',), chamfer=.012, ends=False)
    b.beam((c - w / 2 - .08, head + .04, z + .045), (c + w / 2 + .08, head + .04, z + .045), .15, .11); b.beam((c - w / 2 - .12, foot - .03, z + .07), (c + w / 2 + .12, foot - .03, z + .07), .22, .07, 'oak', HONEY)

def brace(b, x, y, s, wide, tall, z=.004):
    """A curved foot brace springing from a post."""
    pts = [(x, y + tall), (x + s * wide * .28, y + tall * .42), (x + s * wide, y)]
    for p, q in zip(pts, pts[1:]): b.beam((*p, z), (*q, z), .10, .09, up=(0, 0, 1), skip=('-u',), ends=False)

def flower_box(b, c, w, y, z):
    b.box((c, y, z), (w, .17, .20), 'plank', RED, skip=('-z',))
    for i in range(round(w / .17)): x = c - w / 2 + .09 + i * .17; b.fruit((x + b.j(.02), y + .11 + b.j(.02), z + b.j(.03)), .085, tint(b.rng.choice((0x5f8a45, 0x6f9b50)))); b.fruit((x + b.j(.06), y + .19 + b.j(.03), z + .05 + b.j(.05)), .048, tint(b.rng.choice((0xf0ead8, 0xe25a48, 0xf2c14e))))

def gablet(b, x, back, front, half, eave, peak, over, courses, bays):
    """A small roof running out toward the street from the great one."""
    y = lambda d: peak - (peak - eave) * abs(d) / half; ex = half + over
    with b.frame((x, 0, 0)):
        for s in (-1, 1):
            tiles(b, 0, ex, back, front, s, courses, bays, .008, colour=CLAY, y=y)
            b.panel((0, peak - .05, back), (0, 0, front - back), (s * ex, y(ex) - peak + .02, 0), 'plank', DARK, (-s * .2, -1, 0), cell=1.5)
            b.beam((0, peak - .06, front - .02), (s * (ex + .02), y(ex) - .04, front - .02), .07, .20, 'oak', HONEY, chamfer=.014, ends=False)
        ridge(b, back, front - .02, max(2, round((front - back) / .5)), peak + .02, .10, CLAY)
        b.beam((0, peak - .30, front + .03), (0, peak + .24, front + .03), .11, .06, chamfer=.015, up=(0, 0, 1)); b.turned((0, peak + .24, front + .03), [(0, 0), (.045, .05), (.025, .10), (0, .15)], 'brass', 6, caps=False)

def bay(b):
    """The gabled bay over the door, where Bram keeps his best room."""
    front = LIP + BAY_OUT; y = lambda d: BAY_PEAK - (BAY_PEAK - BAY_EAVE) * abs(d) / BAY_HALF
    with b.frame((BAY, 0, front)):
        storey(b, BAY_HALF * 2, [(0, 1.32, 3)], (-.86, .86), BAY_EAVE)
        for s in (-1, 1):
            b.panel((s * BAY_HALF, FLOOR, -BAY_OUT - .5), (0, 0, BAY_OUT + .5), (0, BAY_EAVE - FLOOR, 0), 'plaster', INFILL, (s, 0, 0), cell=.8)
            b.beam((s * (BAY_HALF - .03), FLOOR, -.02), (s * (BAY_HALF - .03), BAY_EAVE + .02, -.02), .17, .17, up=(0, 0, 1), chamfer=.025, ends=False)
        # The gable's own timbers, with a little round light.
        pts = [(-BAY_HALF, BAY_EAVE - .02, 0), (BAY_HALF, BAY_EAVE - .02, 0), (0, BAY_PEAK - .06, 0)]; b.face(pts, [b.uv('plaster', p[0] + 2, (p[1] - BAY_EAVE) / 1.5) for p in pts], INFILL, out=(0, 0, 1))
        b.beam((-BAY_HALF - .06, BAY_EAVE + .02, .05), (BAY_HALF + .06, BAY_EAVE + .02, .05), .17, .18, chamfer=.025); b.beam((0, BAY_EAVE + .1, .025), (0, BAY_PEAK - .1, .025), .11, .10, up=(0, 0, 1), ends=False, skip=('-u',))
        for s in (-1, 1): b.beam((s * .78, BAY_EAVE + .1, .02), (s * .10, y(.10) - .42, .02), .10, .09, up=(0, 0, 1), ends=False, skip=('-u',)); b.beam((s * .40, BAY_EAVE + .1, .02), (s * .40, y(.40) - .08, .02), .09, .09, up=(0, 0, 1), ends=False, skip=('-u',))
        with b.frame((0, BAY_EAVE + .46, .07), (math.pi / 2, 0, 0)): b.turned((0, 0, 0), [(.21, -.05), (.21, .03), (.15, .05), (.15, .01)], 'oak', 10, HONEY, caps=False)
        ring = [(math.cos(math.tau * i / 10) * .155, BAY_EAVE + .46 + math.sin(math.tau * i / 10) * .155, .09) for i in range(10)]; b.face(ring, [b.uv('glass', p[0] + 1, .5 + (p[1] - BAY_EAVE - .46) * 2.4) for p in ring], out=(0, 0, 1))
        for x in (-.62, 0, .62): b.beam((x, H - .09, -BAY_OUT - .1), (x, H - .09, .10), .12, .15, chamfer=.02)
    b.panel((BAY - BAY_HALF, H - .01, LIP), (BAY_HALF * 2, 0, 0), (0, 0, BAY_OUT), 'plank', DARK, (0, -1, 0), cell=1.5)
    gablet(b, BAY, MID + reach(BAY_PEAK) - .25, front + .26, BAY_HALF, BAY_EAVE, BAY_PEAK, .24, 5, 2)

def dormer(b, x, d, half=.46, tall=.62):
    """A sleeper's window in the slope of the roof."""
    z = MID + d; low = roof_y(d) - .05; eave = low + tall + .14; peak = eave + .55; k = 96 / PER_TILE / tall
    with b.frame((x, 0, z)):
        for s in (-1, 1):
            back = reach(eave) - d; pts = [(s * half, low - .1, 0), (s * half, eave, 0), (s * half, eave, back)]; b.face(pts, [b.uv('shingle', p[2] + 1, (p[1] - low) * .8) for p in pts], PALE, out=(s, 0, 0))
            b.face([(0 if s > 0 else -half, low + .10, .0), (half if s > 0 else 0, low + .10, .0), (half if s > 0 else 0, low + .10 + tall, .0), (0 if s > 0 else -half, low + .10 + tall, .0)], [b.uv('glass', s + 2, .02), b.uv('glass', s + 2 + half * k, .02), b.uv('glass', s + 2 + half * k, .98), b.uv('glass', s + 2, .98)], (.92,) * 3, out=(0, 0, 1))
            b.beam((s * half, low - .05, .02), (s * half, eave, .02), .11, .11, up=(0, 0, 1), chamfer=.015, ends=False)
        b.beam((0, low + .08, .02), (0, eave, .02), .055, .06, up=(0, 0, 1), chamfer=0, ends=False); b.beam((-half - .10, low + .06, .05), (half + .10, low + .06, .05), .16, .09, 'oak', HONEY); b.beam((-half - .05, eave, .03), (half + .05, eave, .03), .11, .12)
        pts = [(-half, eave, 0), (half, eave, 0), (0, peak - .05, 0)]; b.face(pts, [b.uv('plank', p[1] * 1.1, .05 + (p[0] + half) / (half * 2) * .9) for p in pts], RED, out=(0, 0, 1))
    gablet(b, x, MID + reach(peak) - .12, z + .20, half, eave, peak, .17, 3, 1)

def jetty(b):
    """The overhang: joist ends, a moulded beam along the lip, and brackets under it."""
    for i in range(14): x = -X + .12 + i * (W - .24) / 13; b.beam((x, H - .09, Z - .05), (x, H - .09, LIP + .09), .12, .15, chamfer=.02)
    b.panel((-X, H - .01, Z), (W, 0, 0), (0, 0, JET), 'plank', DARK, (0, -1, 0), cell=1.2)
    for x in (-X + .10, -.46, 1.46, X - .10):
        pts = [(2.18, OUT + .03), (2.62, OUT + .10), (3.03, JET - .01)]
        for p, q in zip(pts, pts[1:]): b.beam((x, p[0], Z + p[1]), (x, q[0], Z + q[1]), .13, .13, chamfer=.02, ends=False, up=(1, 0, 0))
        b.stone((x, 2.10, Z + OUT + .06), (.20, .17, .20), rough=.004, course=0, colour=PALE_STONE)

def upper(b):
    with b.frame((0, 0, LIP)):
        storey(b, W, [(-1.78, 1.30, 3), (2.30, .82, 2)], (-2.72, -.86, 1.62))
        brace(b, -X + .12, FLOOR + .2, 1, .32, .42); brace(b, X - .12, FLOOR + .2, -1, .30, .42)
        flower_box(b, -1.78, 1.34, UP - .17, .19); flower_box(b, 2.30, .84, UP - .17, .19)
        for x, s in ((-2.49, -1), (-1.07, 1), (2.78, 1), (1.82, -1)): shutter(b, x, UP, DOWN, .24 if x < 2 and x > 0 or x > 2.5 else .30, s, .12, RED)
    with b.frame((0, 0, -Z), (0, math.pi, 0)): storey(b, W, [(-1.5, .82, 2), (1.3, .82, 2)], (-2.55, -.45, .30, 2.3)); brace(b, -X + .12, FLOOR + .2, 1, .5, .55); brace(b, X - .12, FLOOR + .2, -1, .5, .55)
    long = D + JET
    with b.frame((-X, 0, MID), (0, -math.pi / 2, 0)): storey(b, long, [(.1, 1.24, 3)], (-1.95, -1.2, 1.35, 2.05)); brace(b, -long / 2 + .12, FLOOR + .2, 1, .55, .55); brace(b, long / 2 - .12, FLOOR + .2, -1, .55, .55)
    with b.frame((X, 0, MID), (0, math.pi / 2, 0)): storey(b, long, [], (-1.9, -1.15, -.45, 1.85)); brace(b, -long / 2 + .12, FLOOR + .2, 1, .55, .55)
    for sx in (-1, 1):
        for z in (LIP - .06, -Z + .06): b.beam((sx * (X - .06), FLOOR, z), (sx * (X - .06), EAVE, z), .25, .25, up=(0, 0, 1), chamfer=.03)
    # The gable ends are hung with oak shakes above the timbering.
    for sx in (-1, 1):
        with b.frame((sx * (X + .015), 0, MID), (0, sx * math.pi / 2, 0)):
            n = 7; rise = (roof_y(0) - EAVE - .02) / n
            for r in range(n):
                y0, y1 = EAVE - .05 + r * rise, EAVE - .05 + (r + 1.25) * rise; w0, w1 = min(RUN, reach(y0 + .08)), reach(min(y1, roof_y(0) - .10) + .08); cells = max(1, round(w0 / .7)); shift = b.rng.uniform(0, 4)
                for i in range(cells):
                    a, c = -1 + 2 * i / cells, -1 + 2 * (i + 1) / cells; pts = [(a * w0, y0, .045), (c * w0, y0, .045), (c * w1, y1, .0), (a * w1, y1, .0)]; b.face(pts, [b.uv('shingle', shift + p[0], v) for p, v in zip(pts, (0, 0, 1, 1))], PALE, out=(0, 0, 1))
            b.beam((-RUN - .02, EAVE - .05, .06), (RUN + .02, EAVE - .05, .06), .17, .19, chamfer=.03, ends=False)
            if sx < 0: b.box((0, EAVE + .74, .06), (.62, .72, .05), 'plank', RED, skip=('-z',)); b.beam((-.36, EAVE + 1.13, .08), (.36, EAVE + 1.13, .08), .10, .09); b.beam((-.36, EAVE + .36, .08), (.36, EAVE + .36, .08), .12, .07, 'oak', HONEY); [b.box((0, EAVE + v, .092), (.54, .055, .02), 'iron', skip=('-z',)) for v in (.55, .94)]

def roof(b):
    split = [(-EX, -(BAY + BAY_HALF + .06)), (-(BAY - BAY_HALF - .06), EX)]  # clear of the bay; tile runs are measured the other way along x
    with b.frame(**slope()):
        tiles(b, 0, EZ, -EX, EX, -1, 9, 4, colour=CLAY, y=roof_y); tiles(b, 0, EZ * 6 / 9, -EX, EX, 1, 6, 4, colour=CLAY, y=roof_y)
        for a, c in split: tiles(b, EZ * 6 / 9, EZ, a, c, 1, 3, 1 if c - a < 2 else 2, colour=CLAY, y=roof_y)
        ridge(b, -EX + .02, EX - .02, 8, roof_y(0) + .02, .13, CLAY)
        for s, runs in ((-1, [(-EX, EX)]), (1, split)):
            for a, c in runs:
                b.panel((s * (RUN - .05), roof_y(RUN) - .10, a), (0, 0, c - a), (s * (OVER + .02), roof_y(EZ) - roof_y(RUN) + .06, 0), 'plank', DARK, (0, -1, 0), cell=1.2)
                for i in range(max(2, round((c - a) / .62))): z = a + .28 + i * (c - a - .5) / max(1, round((c - a) / .62) - 1); b.beam((s * (RUN - .05), roof_y(RUN) - .15, z), (s * (EZ - .03), roof_y(EZ) - .08, z), .10, .12, chamfer=0, skip=('+u',))
            for sz in (-1, 1):  # barge boards and the soffit over each gable end
                pts = [(0, roof_y(0) - .10), (s * EZ * .34, roof_y(EZ * .34) - .10), (s * EZ * .68, roof_y(EZ * .68) - .10), (s * (EZ + .02), roof_y(EZ) - .06)]
                for p, q in zip(pts, pts[1:]):
                    b.beam((*p, sz * (EX - .02)), (*q, sz * (EX - .02)), .075, .25, 'oak', HONEY, chamfer=.014, up=(0, 1, 0), ends=False)
                    b.panel((p[0], p[1] + .02, sz * (X - .05)), (0, 0, sz * (VERGE + .02)), (q[0] - p[0], q[1] - p[1], 0), 'plank', DARK, (0, -1, 0), cell=3)
        b.beam((0, roof_y(0) - .36, EX + .035), (0, roof_y(0) + .30, EX + .035), .15, .07, chamfer=.02, up=(0, 0, 1))

def chimney(b, top=STACK, ragged=0., colour=WHITE):
    """The great stack behind the taproom's hearth, shouldered in as it climbs."""
    wide, slim, out, back, sh0, sh1 = .78, .47, .50, -.13, 3.30, 4.02
    with b.frame((X, 0, 0), (0, math.pi / 2, 0)), b.frame((HEARTH, 0, 0)):
        def side(s, half, z0, z1, y0, y1):
            with b.frame((s * half, 0, 0), (0, s * math.pi / 2, 0)): masonry(b, *sorted((-s * z0, -s * z1)), y0, y1, 0, 2.2 + s, .9, colour)
        masonry(b, -wide, wide, FOOT, sh0, out, .4, .8, colour); masonry(b, -slim, slim, sh0, top, out, .4, 1, colour)
        for s in (-1, 1):
            side(s, wide, OUT, out, FOOT, sh0); side(s, slim, back, out, sh0, top)
            pts = [(s * wide, sh0, out), (s * slim, sh0, out), (s * slim, sh1, out)]; b.face(pts, [b.uv('stone', p[0] + 1, (p[1] - sh0) * 1.2) for p in pts], colour, out=(0, 0, 1))
            if ragged: b.face([(p[0], p[1], OUT - .1) for p in pts], [b.uv('stone', p[0] + 1, (p[1] - sh0) * 1.2) for p in pts], colour, out=(0, 0, -1))
            b.panel((s * wide, sh0, OUT - .1), (0, 0, out - OUT + .1), (s * (slim - wide), sh1 - sh0, 0), 'stone', colour, (s, .6, 0), cell=.8)
        with b.frame((0, 0, back), (0, math.pi, 0)): masonry(b, -slim, slim, 2.9 if ragged else EAVE - .4, top, 0, 1.1, 1, colour)
        if ragged: return
        b.box((0, FOOT + .20, out + .03), (wide * 2 + .14, .42, .16), 'stone', PALE_STONE, skip=('-y', '-z'))
        mid = (out + back) / 2; deep = out - back
        for y, k, h in ((top - .30, .09, .10), (top - .04, .16, .16), (top + .10, .06, .12)): b.box((0, y, mid), (slim * 2 + k * 2, h, deep + k * 2), 'stone', PALE_STONE)
        for x in (-.22, .22): b.turned((x, top + .15, mid), [(.13, 0), (.105, .30), (.14, .34), (.14, .40), (.09, .40), (.08, .15)], 'skin', 8, POT, caps=False)

def tankard(b, at, k=1., turn=(0, 0, 0), foam=True):
    with b.frame(at, turn):
        b.turned((0, 0, 0), [(.185 * k, 0), (.165 * k, .40 * k)], 'plank', 10, HONEY)
        for y in (.03, .33): b.turned((0, y * k, 0), [(.196 * k, 0), (.190 * k, .045 * k)], 'brass', 10, caps=False)
        pts = [(.16, .33), (.33, .31), (.35, .15), (.17, .08)]
        for p, q in zip(pts, pts[1:]): b.beam((p[0] * k, p[1] * k, 0), (q[0] * k, q[1] * k, 0), .06 * k, .055 * k, 'oak2', chamfer=0)
        if foam:
            for i in range(6): a = i * math.tau / 5; r = 0 if i == 5 else .10 * k; b.fruit((math.cos(a) * r, (.43 if i < 5 else .48) * k, math.sin(a) * r), .085 * k, CREAM)

def cask(b, at, turn=(0, 0, 0), r=.29, h=.72): barrel(b, at, r, h, turn)

def dressing(b):
    with b.frame((0, 0, Z)):
        lamp(b, (-.66, 1.74, .33)); lamp(b, (1.64, 1.74, .33))
        for x, s in ((-2.53, -1), (-1.03, 1), (1.82, -1), (2.72, 1)): shutter(b, x, SILL, HEAD, .30 if x < 0 else .22, s, .14, RED)
        # A settle under the window; the town's own flower trough stands beyond it.
        for z in (.24, .37, .50): b.box((-1.80, .44, z), (1.70, .05, .12), 'plank', HONEY)
        for x in (-2.48, -1.12): b.beam((x, SOIL, .25), (x, .42, .25), .09, .09, chamfer=0, ends=False); b.beam((x, SOIL, .48), (x, .42, .48), .09, .09, chamfer=0, ends=False); b.beam((x, .36, .20), (x, .36, .54), .07, .08, chamfer=0)
        # A cask for a table, two mugs on it and a stool drawn up.
        cask(b, (2.42, SOIL, .62), r=.30, h=.80); b.turned((2.42, .72, .62), [(.38, 0), (.38, .05)], 'end', 12, HONEY)
        tankard(b, (2.30, .77, .72), .42, (0, .8, 0)); tankard(b, (2.56, .77, .52), .42, (0, 2.6, 0))
        b.turned((1.82, .38, .86), [(.17, 0), (.18, .05)], 'end', 8, HONEY)
        for i in range(3): a = i * math.tau / 3 + .4; b.beam((1.82 + math.cos(a) * .16, SOIL, .86 + math.sin(a) * .16), (1.82 + math.cos(a) * .10, .39, .86 + math.sin(a) * .10), .05, .05, chamfer=0, ends=False)
    # The tankard that names the place from across the square.
    with b.frame((X - .12, 0, LIP)):
        b.beam((0, ARM, .05), (0, ARM, 1.02), .05, .06, 'iron', chamfer=0); b.beam((0, ARM + .42, .05), (0, ARM + .04, .72), .035, .035, 'iron', chamfer=0, ends=False)
        b.turned((0, ARM, 1.02), [(0, -.05), (.05, 0), (0, .05)], 'brass', 6, caps=False)
        for z in (.44, .80): b.beam((0, ARM - .38, z), (0, ARM - .01, z), .018, .018, 'iron', chamfer=0, ends=False)
        tankard(b, (0, ARM - .90, .62), 1.28, (0, -math.pi / 2, 0))
    # New casks on their cradle by the street corner, and the back yard's firewood.
    with b.frame((-X - .46, SOIL, 1.35)):
        for z in (-.24, .24): b.box((0, .06, z), (.70, .12, .10), 'oak2')
        for x, y in ((-.27, .37), (.31, .37), (.02, .85)): cask(b, (x, y, -.38), (math.pi / 2, 0, 0), .27, .76)
        for x, y in ((-.27, .37), (.31, .37)): b.beam((x, y - .1, .38), (x, y - .1, .50), .05, .05, 'brass', chamfer=0)
    with b.frame((0, 0, -Z), (0, math.pi, 0)):
        for r, n in enumerate((6, 5, 4)):
            for i in range(n): b.turned((-.55 + (i - n / 2) * .205 + b.j(.01), SOIL + .10 + r * .175, .12), [(.10, 0), (.10, .52 + b.j(.04))], 'oak2', 6, turn=(math.pi / 2, b.j(1), 0))
        # Cellar doors, laid against the wall.
        with b.frame((1.45, .22, .42), (.42, 0, 0)):
            for s in (-1, 1): b.box((s * .31, 0, 0), (.60, .05, .92), 'plank', RED); [b.box((s * .31, .035, z), (.50, .02, .06), 'iron') for z in (-.28, .28)]
        for s in (-1, 1): b.box((1.45 + s * .70, .06, .42), (.16, .46, .90), 'ashlar', PALE_STONE, skip=('-y',))

def ceiling(b):
    for i in range(6): z = -Z + D * i / 6; b.panel((-X, H - .06, z), (W, 0, 0), (0, 0, D / 6), 'plank', tint(0xc9a274), (0, -1, 0), cell=1.35)
    b.beam((-X, H - .19, .15), (X, H - .19, .15), .28, .26, chamfer=.04, skip=('+u',), ends=False)
    for i in range(6): x = -X + W * (i + .5) / 6; b.beam((x, H - .13, -Z), (x, H - .13, Z), .15, .15, chamfer=.022, skip=('+u',), ends=False)

def whole():
    b = Build(41)
    for at, turn, length, openings in WALLS:
        with b.frame(at, (0, turn, 0)): wall(b, length, openings); fittings(b, length, openings)
    quoins(b); ceiling(b); jetty(b); upper(b); bay(b); roof(b); dormer(b, -1.78, 1.55); chimney(b); dressing(b)
    for at, turn, length, openings in WALLS[1:]:
        with b.frame(at, (0, turn, 0)):
            for c, w, foot, head in openings:
                for s in (-1, 1): shutter(b, c + s * (w / 2 + .04), foot, head, .32, s, .16, RED)
    sway(b); return b

def far():
    """The same outline and colours, none of the joinery."""
    b = Build(42)
    def flat(length, windows, top=EAVE):
        half = length / 2; b.panel((-half, FLOOR, 0), (length, 0, 0), (0, top - FLOOR, 0), 'plaster', INFILL, cell=9)
        for y in (FLOOR, top - .16): b.panel((-half, y, .02), (length, 0, 0), (0, .20, 0), 'oak', cell=9)
        n = max(3, round(length / .75))
        for i in range(n + 1): b.panel((-half + (length - .12) * i / n, FLOOR + .2, .015), (.12, 0, 0), (0, top - FLOOR - .36, 0), 'oak', cell=9)
        for c, w, _ in windows: b.panel((c - w / 2 - .06, UP - .06, .03), (w + .12, 0, 0), (0, DOWN - UP + .12, 0), 'oak', cell=9); b.panel((c - w / 2, UP, .05), (w, 0, 0), (0, DOWN - UP, 0), 'glass', cell=9)
    for at, turn, length, openings in WALLS:
        with b.frame(at, (0, turn, 0)):
            wall(b, length, openings, True)
            for c, w, foot, head in openings:
                if foot:
                    for s in (-1, 1): b.panel((c + s * (w / 2 + .16) - .13, foot, OUT + .02), (.26, 0, 0), (0, head - foot, 0), 'plank', RED, cell=9)
    with b.frame((0, 0, LIP)): flat(W, [(-1.78, 1.3, 3), (2.3, .82, 2)]); b.box((-1.78, UP - .1, .15), (1.34, .22, .2), 'skin', tint(0x7d8a45), skip=('-z',)); b.box((2.3, UP - .1, .15), (.84, .22, .2), 'skin', tint(0x7d8a45), skip=('-z',))
    b.panel((-X, H, Z), (W, 0, 0), (0, 0, JET), 'plank', DARK, (0, -1, 0), cell=9)
    with b.frame((0, 0, -Z), (0, math.pi, 0)): flat(W, [(-1.5, .82, 2), (1.3, .82, 2)])
    for sx in (-1, 1):
        with b.frame((sx * X, 0, MID), (0, sx * math.pi / 2, 0)):
            flat(D + JET, [(.1, 1.24, 3)] if sx < 0 else [])
            for i in range(4): a, c = -RUN + RUN * i / 2, -RUN + RUN * (i + 1) / 2; pts = [(a, EAVE, 0), (c, EAVE, 0), (c, roof_y(c) - .05, 0), (a, roof_y(a) - .05, 0)]; b.face(pts, [b.uv('shingle', p[0], min(1, (p[1] - EAVE) / 2.2)) for p in pts], PALE, out=(0, 0, 1))
            for s in (-1, 1): b.beam((0, roof_y(0) - .1, VERGE), (s * EZ, roof_y(EZ) - .06, VERGE), .07, .26, 'oak', HONEY, chamfer=0, ends=False)
    def slates(s, a, c, z0, z1, y): pts = [(s * a, y(a) + .05, z0), (s * a, y(a) + .05, z1), (s * c, y(c) + .05, z1), (s * c, y(c) + .05, z0)]; b.face(pts, [b.uv('tile', z0, 0), b.uv('tile', z1, 0), b.uv('tile', z1, 1), b.uv('tile', z0, 1)], CLAY, out=(0, 1, 0))
    with b.frame(**slope()):
        for s in (-1, 1):
            for r in range(5): slates(s, EZ * (1 - r / 5), EZ * (1 - (r + 1) / 5), -EX, EX, roof_y)
            b.panel((s * (RUN - .05), roof_y(RUN) - .10, -EX), (0, 0, EX * 2), (s * OVER, -.1, 0), 'plank', DARK, (0, -1, 0), cell=9)
    with b.frame((BAY, 0, LIP + BAY_OUT)):
        flat(BAY_HALF * 2, [(0, 1.32, 3)], BAY_EAVE)
        for s in (-1, 1): b.panel((s * BAY_HALF, FLOOR, -.5), (0, 0, .5), (0, BAY_EAVE - FLOOR, 0), 'plaster', INFILL, (s, 0, 0), cell=9)
        b.face([(-BAY_HALF, BAY_EAVE, 0), (BAY_HALF, BAY_EAVE, 0), (0, BAY_PEAK, 0)], [b.uv('plaster', 0, 0), b.uv('plaster', 2, 0), b.uv('plaster', 1, 1)], INFILL, out=(0, 0, 1))
    def lid(x, back, front, half, eave, peak, over):
        y = lambda d: peak - (peak - eave) * d / half
        with b.frame((x, 0, 0)):
            for s in (-1, 1):
                for r in range(2): slates(s, (half + over) * (1 - r / 2), (half + over) * (.5 - r / 2), back, front, y)
                b.beam((0, peak - .05, front), (s * (half + over), y(half + over) - .04, front), .07, .2, 'oak', HONEY, chamfer=0, ends=False)
    lid(BAY, MID + reach(BAY_PEAK) - .25, LIP + BAY_OUT + .26, BAY_HALF, BAY_EAVE, BAY_PEAK, .24)
    low = roof_y(1.55) - .05; eave, peak = low + .76, low + 1.31; lid(-1.78, MID + reach(peak) - .12, MID + 1.75, .46, eave, peak, .17)
    with b.frame((-1.78, 0, MID + 1.55)): b.panel((-.46, low, 0), (.92, 0, 0), (0, .76, 0), 'glass', cell=9); b.face([(-.46, eave, 0), (.46, eave, 0), (0, peak, 0)], [b.uv('plank', 0, 0), b.uv('plank', 1, 0), b.uv('plank', .5, 1)], RED, out=(0, 0, 1))
    with b.frame((X, 0, -HEARTH)):
        b.box((.21, 1.6, 0), (.58, 3.5, 1.56), 'stone', skip=('-x', '-y')); b.box((.19, (STACK + 3.3) / 2, 0), (.63, STACK - 3.3, .94), 'stone'); b.box((.19, STACK, 0), (.93, .3, 1.24), 'stone', PALE_STONE); b.box((.19, STACK + .32, 0), (.25, .36, .70), 'skin', POT)
    b.turned((X - .12, ARM - .90, LIP + .62), [(.23, 0), (.21, .52)], 'plank', 6, HONEY); b.turned((X - .12, ARM - .38, LIP + .62), [(.22, 0), (0, .16)], 'skin', 6, CREAM, caps=False); b.beam((X - .12, ARM, LIP), (X - .12, ARM, LIP + 1), .06, .06, 'iron', chamfer=0)
    b.box((-X - .46, .35, 1.35), (.95, .85, .74), 'plank', HONEY, skip=('-y',)); b.turned((2.42, SOIL, Z + .62), [(.30, 0), (.36, .84)], 'plank', 6, HONEY)
    sway(b); return b

# --- Ruin --------------------------------------------------------------------
DULL, UNDER, SCORCH = tint(0x9a5a4c), tint(0x5f4038), tint(0xcfc6b8)
HILLS = [((-2.95, .30, 3.0), (-.60, .22, 2.5), (1.55, .16, 2.35), (3.0, .22, 3.1)), ((-2.9, .5, 3.1), (-.2, .4, 1.5), (2.9, .3, 2.2)), ((.6, .95, 3.1), (-2.3, .2, 2.6)), ((-2.4, .35, 1.7), (.7, .5, 1.25), (2.35, .3, 2.7))]

def standing(b, plain=False):
    """What the fire could not bring down: the stack, a corner of the upper floor and the door's frame."""
    chimney(b, 6.15, 1., SCORCH); k = 0 if plain else .025
    if not plain:  # its broken crown
        with b.frame((X, 0, 0), (0, math.pi / 2, 0)), b.frame((HEARTH, 0, .185)):
            for x, h, w in ((-.31, .34, .30), (.02, .16, .34), (.33, .52, .27)): b.stone((x, 6.15 + h / 2 - .03, 0), (w, h, .58), (0, 0, b.j(.05)), SCORCH, .03)
    b.panel((X - .02, 6.14, -HEARTH - .47), (.50, 0, 0), (0, 0, .94), 'stone', tint(0x3a332c), (0, 1, 0), cell=9)
    for s in (-1, 1): b.beam((DOOR + s * .85, FOOT, Z + .08), (DOOR + s * .85 + .03 * s, TALL + (.10 if s < 0 else -.02), Z + .08), .20, .26, 'oak2', tint(0x7d6250), up=(0, 0, 1), chamfer=k, ends=False)
    b.beam((DOOR - 1.09, TALL + .22, Z + .09), (DOOR + 1.05, TALL + .07, Z + .09), .30, .20, 'oak2', tint(0x7d6250), chamfer=k)
    # The west end of the upper floor still hangs between the stack and its corner posts.
    b.beam((X - .06, H - .1, LIP - .06), (X - .06, EAVE + .1, LIP - .06), .24, .24, 'oak2', CHAR, up=(0, 0, 1), chamfer=k); b.beam((X - .06, H, -Z + .06), (X - .06, EAVE - .5, -Z + .06), .24, .24, 'oak2', CHAR, up=(0, 0, 1), chamfer=k)
    b.beam((X - .02, FLOOR + .11, -Z), (X - .02, FLOOR + .11, LIP + .05), .20, .22, 'oak2', CHAR, chamfer=k); b.beam((X, FLOOR + .11, LIP), (.95, FLOOR + .02, LIP), .20, .22, 'oak2', CHAR, chamfer=k); b.beam((X - .02, EAVE - .05, LIP), (X - .02, EAVE - .22, -.16), .16, .17, 'oak2', CHAR, chamfer=k)
    b.beam((X - .06, EAVE + .02, LIP - .06), (X + .02, roof_y(1.1) - .1, MID + 1.1), .13, .16, 'oak2', CHAR, chamfer=0)

def ruin():
    b = Build(53)
    for (at, turn, length, openings), hills in zip(WALLS, HILLS):
        with b.frame(at, (0, turn, 0)): broken(b, length, openings, lambda x, k=hills: bump(x, *k), lambda x: 0, courses=True)
    standing(b)
    for sx, sz, top in ((-1, 1, 2.75), (1, 1, 2.9), (1, -1, 2.9), (-1, -1, 1.5)):
        y, i = FOOT, 0
        while y < top: h = .36 + (.02 if i % 2 else -.02); k = .46 if i % 2 else .30; b.stone((sx * (X - k / 2 + .10), y + h / 2, sz * (Z - (.76 - k) / 2 + .10)), (k, h - .012, .76 - k), course=i % 3, rough=.016, colour=ASH); y += h; i += 1
    for i, (x, z0) in enumerate(((X - .55, -1.2), (X - 1.0, .2), (X - 1.45, 1.1))): b.beam((x, H - .09, z0), (x + b.j(.05), H - .09 - .02 * i, LIP + .10), .12, .15, 'oak2', CHAR, chamfer=.02)
    for i in range(4): b.box((X - .55 - b.rng.random() * .25, H + .02, .55 + i * .56), (1.1 - .18 * (i % 2), .04, .50), 'plank', SOOT, (0, b.j(.05), 0))
    with b.frame((0, 0, LIP)):  # one panel of the street wall, its glass gone
        b.panel((1.95, FLOOR + .2, 0), (.95, 0, 0), (0, .42, 0), 'plaster', tint(0xb7a88e), cell=.6)
        b.panel((2.9, FLOOR + .2, -.05), (-.95, 0, 0), (0, .42, 0), 'plaster', tint(0x8d8272), cell=.9)
        for x, h in ((1.93, 1.0), (2.42, .62)): b.beam((x, FLOOR + .2, .01), (x + .03, FLOOR + .2 + h, .01), .11, .11, 'oak2', CHAR, up=(0, 0, 1), chamfer=.015)
        b.beam((1.85, UP + .02, .02), (3.0, UP + .06, .02), .10, .12, 'oak2', CHAR)
        # The arm still holds one chain of the great tankard.
        b.beam((X - .12, ARM, .05), (X - .10, ARM - .14, 1.0), .05, .06, 'iron', chamfer=0)
        b.beam((X - .11, ARM - .44, .80), (X - .11, ARM - .11, .80), .018, .018, 'iron', chamfer=0, ends=False)
        with b.frame((X - .11, ARM - .44, .80), (.85, -math.pi / 2, 0)): b.turned((0, -.46, 0), [(.236, 0), (.21, .51)], 'plank', 10, SOOT); b.turned((0, -.05, 0), [(.25, 0), (.24, .055)], 'brass', 10, SCORCH, caps=False)
    solid = [b.pieces[0]]; r = b.rng; pieces = []
    def drop(make, name='loose'): pieces.append(b.piece(name)); make()
    for i in range(28):
        side = i % 4; along = r.uniform(-.8, .8); at = {0: (-X + .48 + r.random() * .25, r.uniform(.7, 1.9), along * (Z - .6)), 1: (X - .48 - r.random() * .25, r.uniform(.7, 1.6), along * (Z - .6)), 2: (along * (X - .6), r.uniform(.6, 1.6), -Z + .46 + r.random() * .25), 3: (r.choice((-1, 1)) * r.uniform(1.7, X - .6), r.uniform(.6, 1.6), Z - .55)}[side]
        drop(lambda: b.stone(at, (r.uniform(.24, .46), r.uniform(.18, .27), r.uniform(.20, .30)), (b.j(1), b.j(3), b.j(1)), ASH, .03))
    for i in range(12):
        side = i % 3; at = {0: (r.choice((r.uniform(-2.9, -2.4), r.uniform(1.9, 2.9))), .9, Z + .46), 1: (-X - .38, .9, b.j(1.9)), 2: (b.j(2.6), .9, -Z - .40)}[side]
        drop(lambda: b.stone(at, (r.uniform(.22, .42), r.uniform(.16, .26), r.uniform(.18, .28)), (b.j(1), b.j(3), b.j(1)), ASH, .03))
    for a, c, k in (((-2.6, 1.4, -1.5), (-2.2, 2.6, 1.5), .20), ((-2.5, 2.5, 1.6), (-2.1, 2.2, -1.7), .15), ((-1.7, 1.2, -2.0), (1.3, 1.8, -1.8), .20), ((.4, 2.5, -1.9), (2.4, 2.1, -1.7), .14), ((-2.3, 3.0, -.8), (-2.4, 3.2, 1.2), .13), ((2.35, 1.2, .9), (2.5, 1.6, -1.6), .15), ((-X - .5, 1.2, -1.8), (-X - .4, 1.6, .7), .15), ((-2.7, 1.0, Z + .55), (-.75, 1.3, Z + .75), .13)):
        drop(lambda: b.beam(a, c, k, k * 1.05, 'oak2', CHAR, chamfer=.02, taper=.93), 'beam')
    for at, turn in (((-2.35, 1.9, -.6), (.2, .3, .5)), ((-2.3, 2.7, 1.2), (.1, -.4, .4)), ((1.0, 2.6, -1.85), (-.5, .2, .1)), ((-1.0, 3.2, -1.9), (-.4, .9, .1))): drop(lambda: slab(b, at, turn, DULL, UNDER), 'slab')
    for i in range(22):
        at = (r.choice((-1, 1)) * r.uniform(1.9, 2.6), r.uniform(1.4, 2.6), b.j(1.9)) if i < 11 else (r.uniform(-2.9, 2.9), 1.2, r.choice((-1, 1)) * (Z + .55))
        drop(lambda: lost_tile(b, at, DULL, UNDER), 'tile')
    drop(lambda: cask(b, (-X - .55, .5, 1.4), (.3, .4, 1.4)), 'cask'); drop(lambda: cask(b, (2.35, .6, Z + .75), (1.3, .5, .2)), 'cask'); drop(lambda: cask(b, (-2.1, .8, .6), (.2, .1, 1.3)), 'cask')
    drop(lambda: (b.box((-2.2, .7, Z + .42), (1.2, .05, .34), 'plank', SOOT, (.2, .1, .3)), b.beam((-2.6, .3, Z + .40), (-2.58, .7, Z + .42), .08, .08, 'oak2', CHAR, chamfer=0)), 'settle')
    drop(lambda: [b.turned((1.75, .9, Z + .75), [(.13, 0), (.105, .30), (.14, .34), (.14, .40)], 'skin', 8, tint(0xa86f50), (1.2, .4, .3))], 'pot')
    # The way in, the middle of the room and the place the fallen sign lies stay clear.
    clear = [((0, -.1, 0), (W, .2, D)), ((0, 1.5, .1), (3.5, 3, 2.5)), ((DOOR, 1.5, 2.2), (2.0, 3, 2.7)), ((-1.22, .6, Z + .5), (1.95, 1.2, .8))]
    settle(pieces, solid, SOIL, clear)
    b.pieces = [p for p in b.pieces if p.faces and (p is solid[0] or grounded(p, clear)) and all(v.y > -.4 and abs(v.x) < 4.5 and abs(v.z) < 4.0 for f in p.faces for v in f[0])]; print('KEPT', len(b.pieces) - 1, 'of', len(pieces), 'fallen pieces')
    return b

def ruin_far():
    b = Build(53)
    for (at, turn, length, openings), hills in zip(WALLS, HILLS):
        with b.frame(at, (0, turn, 0)): broken_far(b, length, openings, lambda x, k=hills: bump(x, *k), skin=('stone', ASH))
    standing(b, True); b.box((X - .6, H, 1.6), (1.2, .06, 2.4), 'plank', SOOT)
    for x, z in ((-2.3, 0), (.3, -1.95)): b.turned((x, -.02, z), [(.8, 0), (.45, .35), (0, .5)], 'stone', 6, SOOT, caps=False)
    return b

def mended():
    """Laid over the whole inn once the town has raised it again: fresh lime, new oak and tiles, flags."""
    b = Build(61); new, bright = tint(0xffe6b8), tint(0xf08a68)
    with b.frame(**slope()):
        for s, r, z, w in ((1, 1, -2.1, .87), (1, 4, 2.0, .58), (1, 5, -2.9, .87), (-1, 2, 1.2, .87), (-1, 5, -1.4, .58), (-1, 6, 1.8, .87)):
            a, c = EZ * (1 - r / 9), EZ * (1 - (r + 1.3) / 9); y0, y1 = roof_y(a) + .085, roof_y(c) + .032; pts = [(s * a, y0, z), (s * a, y0, z + w), (s * c, y1, z + w), (s * c, y1, z)]
            b.face(pts, [b.uv('tile', .0, 0), b.uv('tile', w, 0), b.uv('tile', w, 1), b.uv('tile', .0, 1)], bright, out=(0, 1, 0))
    for at, turn, spots in (((0, 0, Z), 0, ((-2.78, 1.5, .34, .9), (1.62, .45, .26, .5))), ((0, 0, -Z), math.pi, ((.1, 1.5, .9, .9),)), ((-X, 0, 0), -math.pi / 2, ((.75, 1.7, 1.0, .75),))):  # stones not yet weathered
        with b.frame(at, (0, turn, 0)):
            for x, y, w, h in spots:
                n = max(2, round(h / .26))
                for i in range(n): k = w * b.rng.uniform(.8, 1.); b.stone((x + b.j(.05), y + (i - (n - 1) / 2) * .262, OUT + .005), (k, .245, .05), colour=tint(0xfff6e2), rough=.006, course=1)
    flags = [tint(v) for v in (0xd2573f, 0xf2c14e, 0x4f9276, 0x5b86b5, 0xf4ead0, 0x9a5c93)]; top = (BAY, BAY_PEAK + .10, LIP + BAY_OUT + .33)
    pennants(b, top, (-X - .25, EAVE + .02, LIP + .46), 10, flags, .55); pennants(b, top, (X + .25, EAVE + .02, LIP + .46), 7, flags[3:] + flags[:3], .40)
    sway(b); return b

only = os.environ.get('ONLY', 'whole,far,ruin,ruin-far,mended').split(',')
char = lambda p, n: burnt(p, n, 1.6, 6.5)
make = {'whole': (whole, 56, 1.5, weather), 'far': (far, 40, 1.8, weather), 'ruin': (ruin, 56, 1.4, char), 'ruin-far': (ruin_far, 40, 1.6, char), 'mended': (mended, 24, .6, None)}
built = {name: make[name][0]() for name in make if name in only}
export('tavern', [mesh_of(name, b, *make[name][1:]) for name, b in built.items()])
