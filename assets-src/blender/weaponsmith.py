"""Builds the Elaris Weaponsmith, Mara's forge: heavy stone under a rust-red iron roof
with a smoke vent along its ridge, and the great stack on the street with its hearth
open toward the town's workbench. The game lights the coals (townEntrance.ts), so the
hearth here is cold. Parts as in market.py.

    blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/weaponsmith.py -- tmp/weaponsmith
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *
from smith_bench import public_bench

bpy.ops.wm.read_factory_settings(use_empty=True)
W, D, H = 6.1, 4.9, 3.188          # shell width and depth, wall height
X, Z = W / 2, D / 2
DOOR = .5                          # the doorway's centre
SILL, HEAD = 1.06, 2.26            # windows
PEAK, PITCH, OVER, VERGE = 5.62, .765, .42, .36  # the roof: ridge height, slope, eaves and gable overhangs
EX, EZ = X + OVER, Z + VERGE
VENT, VENT_FROM, VENT_TO, VENT_TOP, VENT_PEAK = .50, -1.55, 1.0, 5.98, 6.40  # the smoke vent astride the ridge
STACK_X, STACK_TOP, OUTER = -2.03, 7.25, .50     # the street hearth and its stack
MOUTH, HEARTH, ARCH = .47, .60, 1.34             # the fire's opening: half width, bed and head
PIPE = (1.55, -1.55)               # the flue of the hearth inside
ARM = 3.06                         # the bracket that holds the iron anvil
RUST, STONE, SOOTY = tint(0xe58f74), tint(0xf0e2d0), tint(0xb3a596)
BOARD, STEEL, COPPER, BLACK = tint(0xa9574a), tint(0xc3ccd2), tint(0xb07a5e), tint(0x2a2523)
FRONT = [(DOOR, HALF * 2, 0, TALL), (2.24, .92, SILL, HEAD)]
BACK = [(1.25, .95, SILL, HEAD)]
EAST = [(-.70, 1.0, SILL, HEAD)]   # the hearth inside takes the back of this wall
WEST = [(1.05, .90, SILL, HEAD)]   # and the tool rack the back of this one
WALLS = [((0, 0, Z), 0, W, FRONT), ((0, 0, -Z), math.pi, W, BACK), ((X, 0, 0), math.pi / 2, D, EAST), ((-X, 0, 0), -math.pi / 2, D, WEST)]
SEAM = 128 / PER_TILE              # the painted seams of the iron sheets

def roof_y(d): return PEAK - PITCH * abs(d)

def iron_slope(b, s, x0, x1, z0, z1, courses, y, colour=RUST, ribs=True, gone=()):
    """Overlapping iron sheets toward `s`, their seams capped with ribs."""
    n = max(1, round((z1 - z0) / SEAM)); step = (z1 - z0) / n
    for r in range(courses):
        a, c = x1 + (x0 - x1) * r / courses, max(0, x1 + (x0 - x1) * (r + 1.12) / courses)
        for i in range(0, n, 2):
            if (r, i // 2) in gone: continue
            p, q = z0 + i * step, z0 + min(n, i + 2) * step; k = 1 + b.j(.09); paint = tuple(min(1, v * k) for v in colour); lift = .035 + b.j(.006); u = SEAM * (b.rng.randrange(8)); w = SEAM * min(2, n - i)
            pts = [(s * a, y(a) + lift, p), (s * a, y(a) + lift, q), (s * c, y(c) + .008, q), (s * c, y(c) + .008, p)]; b.face(pts, [b.uv('sheet', u, 0), b.uv('sheet', u + w, 0), b.uv('sheet', u + w, 1), b.uv('sheet', u, 1)], paint, out=(s * .3, 1, 0))
            b.face([(s * a, y(a) + lift - .035, p), (s * a, y(a) + lift - .035, q), (s * a, y(a) + lift, q), (s * a, y(a) + lift, p)], [b.uv('iron', u + v, h) for v, h in ((0, 0), (w, 0), (w, .5), (0, .5))], tuple(v * .6 for v in paint), out=(s, 0, 0))
    if ribs:
        for i in range(n + 1): z = z0 + i * step; b.beam((s * (x1 + .01), y(x1) + .045, z), (s * x0, y(x0) + .045, z), .055, .05, 'iron', colour, chamfer=0, ends=False, skip=('-u',))

# --- The stack ---------------------------------------------------------------
def stack_at(y):
    """Half width and front of the stack by height: broad, shouldered in, then leaning back as it climbs."""
    if y < 3.0: return .80, OUTER
    if y < 3.85: t = (y - 3.0) / .85; return .80 - .28 * t, OUTER - .05 * t
    t = (y - 3.85) / 3.4; return .52 - .09 * t, OUTER - .05 - .06 * t

def tower(b, y0, y1, back, colour, front=True, rear=None):
    """The stack's faces between two heights; courses run round it."""
    cuts = sorted({y0, y1} | {v for v in [FOOT + .415 * k for k in range(20)] + [3.0, 3.85] if y0 < v < y1})
    for low, high in zip(cuts, cuts[1:]):
        band = math.floor((low - FOOT) / .83 + 1e-6); base = FOOT + band * .83; u = (band * 1.7) % 4.6
        (w0, z0), (w1, z1) = stack_at(low), stack_at(high - 1e-6); v = lambda y: (y - base) / .83
        k = max(.42, 1 - max(0, high - 4.6) / 5.5); paint = tuple(c * k for c in colour)
        if front: b.face([(-w0, low, z0), (w0, low, z0), (w1, high, z1), (-w1, high, z1)], [b.uv('stone', u + x, v(y)) for x, y in ((-w0, low), (w0, low), (w1, high), (-w1, high))], paint, out=(0, 0, 1))
        if rear is not None and high > rear: b.face([(-w0, low, back), (w0, low, back), (w1, high, back), (-w1, high, back)], [b.uv('stone', u + 2 + x, v(y)) for x, y in ((-w0, low), (w0, low), (w1, high), (-w1, high))], paint, out=(0, 0, -1))
        for s in (-1, 1): b.face([(s * w0, low, back), (s * w0, low, z0), (s * w1, high, z1), (s * w1, high, back)], [b.uv('stone', u + 1 + s * .3 + z, v(y)) for z, y in ((back, low), (z0, low), (z1, high), (back, high))], paint, out=(s, .1, 0))

def coal(b, at, r, colour):
    """Chipped clinker, with a low bed and an off-axis crown. Keep the same
    two random draws per lump so the surrounding masonry stays registered."""
    spin, tilt = b.j(math.pi), b.j(.32)
    with b.frame(at, (tilt, spin, 0)):
        ring = []
        for i in range(5):
            a = i * math.tau / 5
            ring.append((math.cos(a) * r * 1.08, .07 * r * (-1)**i, math.sin(a) * r))
        tips = [(-.26*r, .84*r, .15*r), (.33*r, -.85*r, .16*r)]
        for point in ring + tips:
            b.paint_point(point, WHITE, point)
        for i, p in enumerate(ring):
            q = ring[(i+1) % 5]
            for tip in tips:
                b.face([p, q, tip], [b.uv('skin', 2+x, .5 + y*2) for x, y, z in (p, q, tip)],
                       colour, True, out=('from', (0, 0, 0)))

def hearth(b, colour, plain=False, back=OUT - .1):
    """The fire's mouth in the foot of the stack, its bed at the height of a smith's hands."""
    tower(b, FOOT, 1.66, back, colour, front=False, rear=FOOT if back < -.1 else None); top = 1.66
    for a, c, low, high in ((-.80, -MOUTH, FOOT, top), (MOUTH, .80, FOOT, top), (-MOUTH, MOUTH, FOOT, HEARTH), (-MOUTH, MOUTH, ARCH, top)): masonry(b, a, c, low, high, OUTER, .7, 3, colour)
    for s in (-1, 1): b.panel((s * MOUTH, HEARTH, .02), (0, 0, OUTER - .02), (0, ARCH - HEARTH, 0), 'stone', tint(0x6b5a50), (-s, 0, 0), cell=.4)
    b.panel((-MOUTH, HEARTH, .02), (MOUTH * 2, 0, 0), (0, ARCH - HEARTH, 0), 'stone', tint(0x54453e), (0, 0, 1), cell=.4)
    b.panel((-MOUTH, HEARTH, .02), (MOUTH * 2, 0, 0), (0, 0, OUTER), 'iron', BLACK, (0, 1, 0), cell=.5); b.panel((-MOUTH, ARCH, .02), (MOUTH * 2, 0, 0), (0, 0, OUTER), 'stone', BLACK, (0, -1, 0), cell=1)
    if plain: return
    for a, c in ((-.66, -.24), (-.24, .22), (.22, .66)): b.box(((a + c) / 2, HEARTH - .07, OUTER + .03), (c - a - .012, .14, .16), 'ashlar', PALE_STONE, skip=('-z',))
    n = 7  # voussoirs
    for i in range(n): t = -1 + 2 * (i + .5) / n; b.stone((t * .60, ARCH + .10 - .10 * t * t, OUTER + .03), (1.24 / n, .27, .14), (0, 0, -t * .20), PALE_STONE, .006, i % 3)
    for s in (-1, 1): b.stone((s * (MOUTH + .11), .97, OUTER + .015), (.21, .60, .09), colour=PALE_STONE, rough=.006, course=1)
    b.box((0, .24, OUTER + .01), (.42, .30, .04), 'iron', skip=('-z',)); b.beam((-.10, .24, OUTER + .05), (.10, .24, OUTER + .05), .03, .03, 'brass', chamfer=0)  # the ash door
    for i in range(12):
        p = (-.36 + (i % 4) * .24 + b.j(.05), HEARTH + .05 + b.j(.02) + (.06 if 4 <= i < 8 else 0),
             .16 + (i // 4) * .13 + b.j(.03))
        r, tone = .085 + b.j(.015), tint(b.rng.choice((0x3a3432, 0x2c2827, 0x4a413c)))
        if back < -.1: b.fruit(p, r, tone)
        else: coal(b, p, r, tone)

def hood(b, bent=0., paint=COPPER):
    """A copper hood drawing the smoke in."""
    z = OUTER; rows = [(1.52, .70, z + .32), (1.60, .70, z + .32), (1.95, .40, z + .16 + bent), (2.34, .27, z + .06 + bent)]
    for (y0, w0, z0), (y1, w1, z1) in zip(rows, rows[1:]):
        b.face([(-w0, y0, z0), (w0, y0, z0), (w1, y1, z1), (-w1, y1, z1)], [b.uv('brass', x + 1, .1 + .8 * h) for x, h in ((-w0, 0), (w0, 0), (w1, 1), (-w1, 1))], paint, True, (0, 0, 1))
        for s in (-1, 1): b.face([(s * w0, y0, z - .06), (s * w0, y0, z0), (s * w1, y1, z1), (s * w1, y1, z - .06)], [b.uv('brass', 2 + v, .1 + .8 * h) for v, h in ((0, 0), (.35, 0), (.2, 1), (0, 1))], paint, True, (s, .2, 0))
    b.beam((-.72, 1.53, z + .33), (.72, 1.53, z + .33), .05, .08, 'iron', chamfer=0)
    for s in (-1, 1): b.beam((s * .71, 1.53, z - .02), (s * .71, 1.53, z + .33), .05, .08, 'iron', chamfer=0)
    b.panel((-.68, 1.54, z - .02), (1.36, 0, 0), (0, 0, .33), 'iron', BLACK, (0, -1, 0), cell=2)

    if not bent:
        # Hammered metal darkens under the overhang. Seams converge at the flue.
        for y, w, depth in rows:
            for side in (-1, 1):
                b.paint_point((side*w, y, depth), tint(0xab9e91 if y < 1.62 else 0xe8c3aa))
        for s in (-1, 1):
            path = [(s*.4, 1.56, z+.33)] + [(s*w*.55, y, depth+.010) for y, w, depth in rows[1:]]
            for p, q in zip(path, path[1:]):
                b.beam(p, q, .022, .023, 'brass', tint(0xeeb788), chamfer=0,
                       up=(0, 0, 1), ends=False, skip=('-u',))
        for x in (-.635, -.385, -.138, .138, .385, .635):
            b.turned((x, 1.53, z + .352), [(.021, 0), (0, .014)], 'brass', 6,
                     turn=(math.pi/2, 0, 0), caps=False)

def stack(b, top=STACK_TOP, colour=STONE, ragged=False):
    with b.frame((STACK_X, 0, Z)):
        back = -.24 if ragged else OUT - .19; hearth(b, colour, back=back if ragged else OUT - .1); hood(b, -.05 if ragged else 0., tint(0x75604f) if ragged else COPPER); tower(b, 1.66, top, back, colour, rear=1.6 if ragged else H)
        if ragged: return
        for y in (4.55, 5.75):  # iron bands
            w, z = stack_at(y); mid = (z + OUT - .19) / 2; b.box((0, y, mid), (w * 2 + .05, .08, z - OUT + .19 + .05), 'iron', skip=('-y',))
        w, z = stack_at(top); back = OUT - .19; mid, deep = (z + back) / 2, z - back
        for y, k, h in ((top - .34, .07, .10), (top - .04, .13, .15)): b.box((0, y, mid), ((w + k) * 2, h, deep + k * 2), 'ashlar', SOOTY)
        b.panel((-w, top + .036, back), (w * 2, 0, 0), (0, 0, deep), 'iron', BLACK, (0, 1, 0), cell=2)
        for sx in (-1, 1):
            for sz in (-1, 1): b.stone((sx * (w - .03), top + .17, mid + sz * (deep / 2 - .03)), (.17, .28, .17), colour=SOOTY, rough=.006)
        b.box((0, top + .37, mid), (w * 2 + .30, .12, deep + .30), 'ashlar', SOOTY)

def canopy(b):
    """An iron lean-to over the bench, hung so that nothing stands in the way of a customer."""
    a, c, y0, y1, z1 = -3.02, -.66, 2.84, 2.44, 1.52; y = lambda z: y0 + (y1 - y0) * z / z1; n = 4; step = (c - a) / n
    for i in range(n):
        k = 1 + b.j(.08); p, q = a + i * step, a + (i + 1) * step; u = SEAM * b.rng.randrange(8)
        for z0, z2, lift in ((0, .95, 0), (.85, z1, .02)): b.face([(p, y(z2) + lift, z2), (q, y(z2) + lift, z2), (q, y(z0) + lift, z0), (p, y(z0) + lift, z0)], [b.uv('sheet', u, 0), b.uv('sheet', u + SEAM, 0), b.uv('sheet', u + SEAM, 1), b.uv('sheet', u, 1)], tuple(min(1, v * k) for v in RUST), out=(0, 1, 0))
    for i in range(n + 1): b.beam((a + i * step, y(z1) + .04, z1 + .01), (a + i * step, y(0) + .03, 0), .055, .05, 'iron', RUST, chamfer=0, ends=False, skip=('-u',))
    b.panel((a, y(0) - .03, 0), (c - a, 0, 0), (0, y1 - y0, z1), 'plank', DARK, (0, -1, 0), cell=.6)
    b.beam((a - .03, y1 - .05, z1 - .03), (c + .03, y1 - .05, z1 - .03), .11, .13, chamfer=.02)
    for x in (a + .10, -1.86, c - .08): b.beam((x, y(.1) - .09, .1), (x, y(z1) - .09, z1 - .06), .09, .11, chamfer=0, ends=False, skip=('+u',))
    for x in (a + .10, c - .08):  # wrought brackets
        pts = [(1.62, OUT + .02), (1.78, .30), (2.08, .66), (2.42, 1.10)]
        for p, q in zip(pts, pts[1:]): b.beam((x, *p), (x, *q), .055, .075, 'iron', chamfer=0, ends=False, up=(1, 0, 0))
        b.beam((x, 1.45, OUT + .02), (x, 2.76, OUT + .02), .07, .05, 'iron', chamfer=0, up=(0, 0, 1))
    for x in (-2.40, -1.66): b.beam((x, 3.72, OUTER - .06), (x, y1 + .05, z1 - .10), .028, .028, 'iron', chamfer=0, ends=False); b.turned((x, 3.72, OUTER - .06), [(.06, -.02), (.05, .04), (0, .06)], 'iron', 6, turn=(math.pi / 2, 0, 0), caps=False)

# --- Walls and roof ----------------------------------------------------------
def gable(b):
    """Red boards above the stone, framed in oak and strapped with iron."""
    n = 10
    for i in range(n):
        a, c = -X + W * i / n, -X + W * (i + 1) / n; k = 1 + b.j(.07); u = b.rng.uniform(0, 4); pts = [(a, H - .02, .06), (c, H - .02, .06), (c, roof_y(c) - .02, .06), (a, roof_y(a) - .02, .06)]
        b.face(pts, [b.uv('plank', u + p[1] - H, v) for p, v in zip(pts, (0, 1, 1, 0))], tuple(min(1, v * k) for v in BOARD), out=(0, 0, 1))
    b.beam((-X + .22, H + .06, .08), (X - .22, H + .06, .08), .22, .24, chamfer=.03); b.beam((-1.62, 4.30, .09), (1.62, 4.30, .09), .15, .16, chamfer=.02, ends=False)
    b.beam((0, H + .17, .085), (0, PEAK - .15, .085), .17, .15, up=(0, 0, 1), chamfer=.02, ends=False)
    for s in (-1, 1):
        b.beam((s * 2.0, H + .16, .075), (s * .10, 4.22, .075), .12, .13, up=(0, 0, 1), chamfer=.015, ends=False, skip=('-u',)); b.beam((s * 1.25, H + .16, .07), (s * 1.25, 4.24, .07), .12, .11, up=(0, 0, 1), chamfer=.015, ends=False, skip=('-u',))
        b.box((s * .42, H + .06, .205), (.44, .09, .02), 'iron', skip=('-z',)); b.box((s * (X - .50), H + .06, .205), (.44, .09, .02), 'iron', skip=('-z',))
    b.box((0, 4.30, .19), (.52, .075, .02), 'iron', skip=('-z',)); b.box((0, 4.34, .195), (.075, .56, .02), 'iron', skip=('-z',))

def loft_vent(b):
    for s in (-1, 1):
        with b.frame((s * .47, 4.66, .07)):
            b.panel((-.26, -.24, .01), (.52, 0, 0), (0, .48, 0), 'iron', BLACK, cell=1)
            for i in range(4): b.box((0, -.16 + i * .115, .05), (.50, .085, .02), 'plank', DARK, (-.6, 0, 0))
            for e in (-1, 1): b.beam((e * .27, -.27, .04), (e * .27, .27, .04), .07, .09, up=(0, 0, 1), chamfer=0, ends=False)

def smoke_vent(b):
    """The long louvred box astride the ridge that lets the forge breathe."""
    mid, long = (VENT_FROM + VENT_TO) / 2, VENT_TO - VENT_FROM; base = roof_y(VENT) - .05; top = lambda d: VENT_PEAK - (VENT_PEAK - VENT_TOP) * abs(d) / VENT
    for s in (-1, 1):
        with b.frame((s * VENT, 0, mid), (0, s * math.pi / 2, 0)):
            b.panel((-long / 2, base, -.05), (long, 0, 0), (0, VENT_TOP - base, 0), 'iron', BLACK, cell=3)
            for i in range(4): b.box((0, base + .12 + i * .165, .015), (long - .1, .13, .022), 'plank', DARK, (-.55, 0, 0), skip=('-x', '+x', '-z'))
            for x in (-long / 2 + .05, -long / 6, long / 6, long / 2 - .05): b.beam((x, base, .03), (x, VENT_TOP + .02, .03), .10, .12, up=(0, 0, 1), chamfer=0, ends=False, skip=('-u',))
            b.beam((-long / 2, VENT_TOP - .01, .04), (long / 2, VENT_TOP - .01, .04), .10, .11, chamfer=0)
        iron_slope(b, s, 0, VENT + .24, VENT_FROM - .20, VENT_TO + .20, 1, top); b.panel((s * (VENT + .24), top(VENT + .24) - .01, VENT_FROM - .2), (0, 0, long + .4), (-s * (VENT + .24), VENT_PEAK - top(VENT + .24), 0), 'plank', DARK, (-s * .2, -1, 0), cell=1.3)
    for z, way in ((VENT_FROM, -1), (VENT_TO, 1)):
        pts = [(-VENT, roof_y(VENT) - .05, z), (VENT, roof_y(VENT) - .05, z), (VENT, VENT_TOP, z), (0, VENT_PEAK - .03, z), (-VENT, VENT_TOP, z)]; b.face(pts, [b.uv('plank', p[1], .1 + (p[0] + VENT) * .8) for p in pts], BOARD, out=(0, 0, way))
        for s in (-1, 1): b.beam((0, VENT_PEAK - .05, z + way * .19), (s * (VENT + .25), top(VENT + .24) - .03, z + way * .19), .05, .13, 'oak', HONEY, chamfer=0, ends=False)
    b.beam((0, VENT_PEAK + .045, VENT_FROM - .22), (0, VENT_PEAK + .045, VENT_TO + .22), .20, .05, 'iron', RUST, chamfer=0)
    with b.frame((0, VENT_PEAK + .04, VENT_TO + .08)):  # a hammer turns in the wind above it
        b.beam((0, 0, 0), (0, .62, 0), .03, .03, 'iron', chamfer=0); b.beam((-.40, .62, 0), (.26, .62, 0), .045, .045, 'iron', chamfer=0); b.box((.30, .62, 0), (.15, .30, .13), 'iron'); b.turned((0, .22, 0), [(0, -.05), (.05, 0), (0, .05)], 'brass', 6, caps=False)

def roof(b):
    for s in (-1, 1):
        iron_slope(b, s, 0, EX, -EZ, EZ, 5, roof_y)
        # The room is open to the boards under the iron.
        b.panel((s * (X + .02), roof_y(X) - .05, -EZ + .03), (0, 0, EZ * 2 - .06), (-s * X, PITCH * X, 0), 'plank', tint(0xb08a63), (-s * .3, -1, 0), cell=1.0)
        b.panel((s * X, roof_y(X) - .05, -EZ + .03), (0, 0, EZ * 2 - .06), (s * OVER, -PITCH * OVER, 0), 'plank', DARK, (0, -1, 0), cell=1.2)
        for i in range(8): z = -EZ + .20 + i * (EZ * 2 - .4) / 7; b.beam((s * (X - .02), roof_y(X) - .11, z), (s * (EX - .04), roof_y(EX) - .08, z), .10, .12, chamfer=0, skip=('+u',))
        for z, way in ((EZ, 1), (-EZ, -1)): b.beam((0, PEAK - .07, z), (s * (EX + .03), roof_y(EX) - .06, z), .075, .25, 'oak', HONEY, chamfer=.014, ends=False)
    b.beam((0, PEAK + .05, VENT_TO), (0, PEAK + .05, EZ + .02), .26, .06, 'iron', RUST, chamfer=0); b.beam((0, PEAK + .05, -EZ - .02), (0, PEAK + .05, VENT_FROM), .26, .06, 'iron', RUST, chamfer=0)
    for z, way in ((EZ, 1), (-EZ, -1)): b.beam((0, PEAK - .45, z + way * .05), (0, PEAK + .20, z + way * .05), .13, .07, chamfer=.02, up=(0, 0, 1))
    for z, way in ((Z - IN, -1), (-Z + IN, 1)): pts = [(-X, H - .02, z), (X, H - .02, z), (X, roof_y(X) - .05, z), (0, PEAK - .05, z), (-X, roof_y(X) - .05, z)]; b.face(pts, [b.uv('plank', p[0], min(1, (p[1] - H) / 2.6)) for p in pts], tint(0xa07c5a), out=(0, 0, way))

def trusses(b):
    for z in (-1.05, .95):
        b.beam((-X + .1, H - .04, z), (X - .1, H - .04, z), .20, .24, chamfer=.03, ends=False); b.beam((0, H + .06, z), (0, PEAK - .06, z), .16, .16, up=(0, 0, 1), chamfer=.02, ends=False)
        for s in (-1, 1): b.beam((s * (X - .05), roof_y(X) - .14, z), (s * .05, PEAK - .15, z), .15, .16, chamfer=.02, ends=False, skip=('+u',)); b.beam((s * .06, H + .25, z), (s * 1.45, roof_y(1.45) - .18, z), .11, .12, chamfer=0, ends=False)
    for s in (-1, 1): b.beam((s * 1.55, roof_y(1.55) - .10, -Z), (s * 1.55, roof_y(1.55) - .10, Z), .13, .14, chamfer=0, ends=False, skip=('+u',)); b.beam((s * (X - .10), H, -Z), (s * (X - .10), H, Z), .18, .16, chamfer=0, ends=False)

def flue(b):
    """The inside hearth's own iron pipe, out through the roof."""
    x, z = PIPE; b.turned((x, 0, z), [(.17, 1.84), (.17, roof_y(x) + .95)], 'iron', 8, caps=False)
    for y in (2.4, roof_y(x) + .10, roof_y(x) + .82): b.turned((x, y, z), [(.20, -.03), (.20, .03)], 'iron', 8, RUST, caps=False)
    b.turned((x, roof_y(x) + .95, z), [(.30, .10), (.0, .30)], 'iron', 8, RUST); [b.beam((x + dx, roof_y(x) + .9, z), (x + dx, roof_y(x) + 1.06, z), .03, .03, 'iron', chamfer=0, ends=False) for dx in (-.15, .15)]

# --- What a smith leaves about -----------------------------------------------
def lost_sword(b, at, long=.86, turn=(0, 0, 0), colour=STEEL):
    """The simpler, corroded sword lying among fallen stones."""
    with b.frame(at, turn):
        b.box((0, long / 2 + .06, 0), (.085, long - .12, .018), 'skin', colour); b.face([(-.042, .12, 0), (.042, .12, 0), (0, 0, 0)], [b.uv('skin', 0, .5)] * 3, colour, out=(0, 0, 1))
        b.box((0, long + .02, 0), (.27, .045, .05), 'brass'); b.beam((0, long + .04, 0), (0, long + .22, 0), .04, .04, 'oak2', DARK, chamfer=0, ends=False); b.fruit((0, long + .25, 0), .038, tint(0xd9b25a))

def sword(b, at, style, long):
    """A shallow diamond grind with a separate bright cutting bevel. The long
    axis follows the grain of the sheet, so the grind runs from heel to tip."""
    wide, belly, point, sweep, grip, roll = (
        (.054, .87, .145, -.032, 0x9c4530, -.09),
        (.039, .62, .225,  .021, 0x433a39,  .11),
        (.048, 1.13, .16, -.019, 0x506272, -.12),
        (.050, .74, .195, .000, 0x733a2a,  .06),
    )[style]
    with b.frame(at, (-.135, roll, (.015, -.012, -.009, .016)[style])):
        section = [(-1, 0), (-.76, .011), (0, .021), (.76, .011),
                   (1, 0), (.72, -.012), (0, -.02), (-.72, -.012)]
        steel = (0xf5f6f5, 0x8d9fad, 0xcad7db, 0xf9faf7,
                 0xe4ebf1, 0xa5aeb5, 0x81919c, 0xd7e1e4)
        def ring(y, k):
            return [(x * wide * k, y, z * k) for x, z in section]
        lower, upper = ring(point, belly), ring(long + .004, 1.)
        for j, paint in enumerate(steel):
            k = (j + 1) % len(steel)
            def facet(pts):
                b.face(pts, [b.uv('skin', style * .95 + y, .5 + x * 7) for x, y, z in pts],
                       tint(paint), out=('from', (0, long / 2, 0)))
            facet([lower[j], lower[k], upper[k], upper[j]])
            facet([(0, 0, 0), lower[k], lower[j]])
        # Flared quillons stay clear of the neighbouring grip.
        with b.frame((0, long + .015, 0)):
            side = [(.034, -.025), (.102, sweep - .017), (.113, sweep + .017), (.032, .024)]
            plate(b, side + [(-x, y) for x, y in reversed(side)], .055, WHITE, 'brass')
            b.turned((0, 0, 0), [(.027, .021), (.021, .18)], 'oak2', 6,
                     tint(grip), caps=False, smooth=False)
            b.turned((0, 0, 0), [(.033, .018), (.032, .049)], 'brass', 6, caps=False)
            cap = (.043, .037, .039, .046)[style]
            b.turned((0, 0, 0), [(.019, .158), (cap, .194), (.026, .22), (0, .227)],
                     'brass', 6, caps=False, smooth=False)

def axe(b):
    """An ash haft, narrow poll and a flared beard with a honed bit."""
    with b.frame((2.715, .1, .523), (-.12, -.055, .008)):
        b.beam((0, 0, 0), (0, 1.103, 0), .045, .045, 'oak', HONEY, chamfer=.008)
        with b.frame((0, .90, 0)):
            plate(b, [(-.093, -.059), (.025, -.067), (.115, -.142), (.153, -.023),
                      (.132, .135), (.035, .084), (-.093, .065)], .060, tint(0x92a2ad), 'skin')
            inner, edge = [(.115, -.142), (.153, -.023), (.132, .135)], [(.141, -.166), (.189, -.023), (.161, .15)]
            for s in (-1, 1):
                for i in (0, 1):
                    a, c = inner[i:i+2]
                    p, q = edge[i:i+2]
                    b.face([(*a, s*.030), (*c, s*.030), (*q, 0), (*p, 0)],
                           [b.uv('skin', 1+y, .3 + x) for x, y in (a, c, q, p)], WHITE, out=(0, 0, s))
                a, p = inner[(s+1)], edge[(s+1)]
                b.face([(*a, -.030), (*a, .030), (*p, 0)], [b.uv('skin', .5, .5)]*3, STEEL, out=(0, s, 0))
            b.box((0, .009, 0), (.075, .185, .082), 'iron', skip=('-y',))
            b.turned((0, .009, .04), [(.019, 0), (0, .009)], 'brass', 6,
                     turn=(math.pi/2, 0, 0), caps=False)

def hammer(b, at, k=1., turn=(0, 0, 0)):
    with b.frame(at, turn): b.beam((0, 0, 0), (0, .44 * k, 0), .036 * k, .036 * k, 'oak', HONEY, chamfer=0); b.box((0, .46 * k, 0), (.24 * k, .10 * k, .10 * k), 'iron')

ANVIL = [(-.52, .30), (-.24, .20), (-.13, .10), (-.17, -.10), (-.30, -.20), (-.30, -.29), (.30, -.29), (.30, -.20), (.17, -.10), (.13, .10), (.30, .17), (.40, .17), (.40, .34), (-.24, .34)]
def plate(b, pts, thick, colour, strip='iron'):
    """A shape cut from iron, facing both ways along z."""
    spin = sum(ax * cy - cx * ay for (ax, ay), (cx, cy) in zip(pts, pts[1:] + pts[:1]))
    for z, way in ((thick / 2, 1), (-thick / 2, -1)): b.face([(x, y, z) for x, y in pts], [b.uv(strip, x + 1, .5 + y) for x, y in pts], colour, out=(0, 0, way))
    for (ax, ay), (cx, cy) in zip(pts, pts[1:] + pts[:1]): b.face([(ax, ay, -thick / 2), (cx, cy, -thick / 2), (cx, cy, thick / 2), (ax, ay, thick / 2)], [b.uv(strip, 0, v) for v in (.2, .4, .6, .4)], colour, out=(cy - ay, ax - cx, 0) if spin > 0 else (ay - cy, cx - ax, 0))

def anvil_sign(b, fallen=False):
    with b.frame((X - .14, 0, Z)):
        b.beam((0, ARM, .05), (0, ARM, 1.12), .05, .06, 'iron', chamfer=0); b.beam((0, ARM - .62, .08), (0, ARM - .04, .50), .035, .035, 'iron', chamfer=0, ends=False); b.turned((0, ARM, 1.12), [(0, -.05), (.05, 0), (0, .05)], 'brass', 6, caps=False)
        for z in ((.46, .90) if not fallen else (.90,)): b.beam((0, ARM - .22, z), (0, ARM - .02, z), .018, .018, 'iron', chamfer=0, ends=False)
        with b.frame((0, ARM - .56, .68), (0, -math.pi / 2, 0)): plate(b, ANVIL, .10, tint(0xd8dce0))

def rack(b):
    """Finished blades for sale, under the window."""
    for x in (1.60, 2.84): b.beam((x, SOIL, .46), (x, .98, .30), .08, .09, chamfer=.012, ends=False); b.beam((x, SOIL, .22), (x, .80, .32), .06, .07, chamfer=0, ends=False)
    b.beam((1.52, .86, .37), (2.92, .86, .37), .07, .10, 'oak', HONEY); b.beam((1.52, .10, .50), (2.92, .10, .50), .12, .07, 'oak', HONEY)
    for i, x in enumerate((1.75, 1.99, 2.23, 2.47)):
        sword(b, (x, .126, .535), i, (.842, .971, .797, .912)[i])
    axe(b)

def grindstone(b, at, turn):
    with b.frame(at, turn):
        for s in (-1, 1):
            for z in (-.30, .30): b.beam((s * .16, 0, z * 1.25), (s * .16, .62, z * .15), .07, .08, chamfer=0, ends=False)
            b.beam((s * .16, .60, -.12), (s * .16, .60, .12), .09, .08, chamfer=0)
        b.turned((-.065, .66, 0), [(.37, 0), (.39, .02), (.39, .11), (.37, .13)], 'ashlar', 14, tint(0xd8cdbb), (0, 0, -math.pi / 2)); b.beam((-.30, .66, 0), (.34, .66, 0), .04, .04, 'iron', chamfer=0)
        b.beam((.34, .66, 0), (.34, .47, .08), .03, .03, 'iron', chamfer=0); b.beam((.34, .47, .08), (.46, .47, .08), .035, .035, 'oak', HONEY, chamfer=0); b.box((0, .10, 0), (.24, .16, .62), 'plank', DARK, skip=('-y',))

def dressing(b):
    with b.frame((0, 0, Z)):
        rack(b); lamp(b, (1.58, 1.74, .33)); shutter(b, 2.74, SILL, HEAD, .28, 1, .14, BOARD)
        # Tongs and hammers within reach of the anvil, and the quenching tub.
        b.box((-.89, 1.52, OUT + .02), (.52, .44, .04), 'plank', DARK, skip=('-z',)); b.beam((-1.16, 1.70, OUT + .06), (-.62, 1.70, OUT + .06), .04, .05, 'iron', chamfer=0)
        for x in (-1.06, -.90): hammer(b, (x, 1.26, OUT + .09), .9)
        for s in (-1, 1): b.beam((-.72 + s * .03, 1.20, OUT + .08), (-.72 - s * .02, 1.70, OUT + .08), .018, .02, 'iron', chamfer=0, ends=False)
        barrel(b, (-.90, SOIL, .36), .23, .56); b.turned((-.90, .46, .36), [(.20, 0), (0, .002)], 'skin', 10, tint(0x3f5560), caps=False)
    anvil_sign(b)
    grindstone(b, (X + .56, SOIL, 1.62), (0, .25, 0))
    with b.frame((X, 0, 0), (0, math.pi / 2, 0)):  # bar iron leaning by the back corner
        for i in range(6): x = 1.05 + i * .13; b.beam((x + b.j(.03), SOIL, .42 + b.j(.05)), (x + b.j(.05), 1.75 + b.j(.18), .11), .045, .045, 'iron', RUST if i % 3 == 0 else WHITE, chamfer=0)
        for i in range(5): b.box((.25 + (i % 3) * .19 + (i // 3) * .10, SOIL + .06 + (i // 3) * .11, .36), (.16, .10, .42), 'iron', tint(0xb7bcc4))
    with b.frame((-X, 0, 0), (0, -math.pi / 2, 0)):  # the coal bunker, west
        for x in (-1.62, -.12): b.box((x, .26, .42), (.06, .70, .72), 'plank', DARK, skip=('-y',))
        b.box((-.87, .20, .78), (1.52, .54, .05), 'plank', DARK, skip=('-y',))
        for i in range(18): coal(b, (-1.44 + (i % 6) * .23 + b.j(.05), .36 + (.12 if 6 <= i < 12 else 0) + b.j(.04), .20 + (i // 6) * .22 + b.j(.04)), .15 + b.j(.03), tint(b.rng.choice((0x34302f, 0x282524, 0x413b39))))
    with b.frame((0, 0, -Z), (0, math.pi, 0)):
        for r, n in enumerate((6, 5, 4)):
            for i in range(n):
                # Only the cut ends facing the lane are exposed.
                off = -.75 + (i - n / 2) * .205 + b.j(.01)
                length, spin = .52 + b.j(.04), b.j(1)
                with b.frame((off, SOIL + .10 + r * .175, .12), (math.pi / 2, 0, 0)), b.frame(turn=(0, spin, 0)):
                    b.turned((0, 0, 0), [(.10, 0), (.10, length)], 'oak2', 6, caps=False)
                    rim = [(.1*math.cos(j*math.pi/3), length, .1*math.sin(j*math.pi/3)) for j in range(6)]
                    b.face(rim, [b.uv('end', .07 + x*.63, .5 + z*4.6) for x, _, z in rim], HONEY, out=(0, 1, 0))
        crate(b, (2.35, SOIL, .42), (.62, .44, .46)); barrel(b, (.45, SOIL, .40), .26, .70)

def whole():
    b = Build(71)
    b.ambient_floor = .39
    for at, turn, length, openings in WALLS:
        with b.frame(at, (0, turn, 0)): stone_wall(b, length, openings, H, colour=STONE, lining=tint(0xe2cdb2)); fittings(b, openings, 'iron')
    quoins(b, X, Z); roof(b); trusses(b); smoke_vent(b); flue(b)
    for at, turn in (((0, 0, Z), 0), ((0, 0, -Z), math.pi)):
        with b.frame(at, (0, turn, 0)): gable(b); loft_vent(b)
    stack(b)
    with b.frame((0, 0, Z)): canopy(b)
    dressing(b)
    for at, turn, length, openings in WALLS[1:]:
        with b.frame(at, (0, turn, 0)):
            for c, w, foot, head in openings:
                for s in (-1, 1): shutter(b, c + s * (w / 2 + .04), foot, head, .32, s, .16, BOARD)
    return b

def far():
    """The same outline and colours, none of the joinery."""
    b = Build(72)
    for at, turn, length, openings in WALLS:
        with b.frame(at, (0, turn, 0)):
            stone_wall(b, length, openings, H, True, STONE)
            for c, w, foot, head in openings:
                if foot:
                    for s in (-1, 1): b.panel((c + s * (w / 2 + .16) - .13, foot, OUT + .02), (.26, 0, 0), (0, head - foot, 0), 'plank', BOARD, cell=9)
    for at, turn in (((0, 0, Z), 0), ((0, 0, -Z), math.pi)):
        with b.frame(at, (0, turn, 0)):
            for a, c in ((-X, 0), (0, X)): pts = [(a, H, .06), (c, H, .06), (c, roof_y(c), .06), (a, roof_y(a), .06)]; b.face(pts, [b.uv('plank', p[1], v) for p, v in zip(pts, (0, 1, 1, 0))], BOARD, out=(0, 0, 1))
            for y, w in ((H + .06, X), (4.30, 1.62)): b.panel((-w, y - .1, .10), (w * 2, 0, 0), (0, .2, 0), 'oak', cell=9)
            b.panel((-.09, H, .11), (.18, 0, 0), (0, PEAK - H - .1, 0), 'oak', cell=9)
            for s in (-1, 1): b.beam((0, PEAK - .07, VERGE), (s * EX, roof_y(EX) - .06, VERGE), .07, .25, 'oak', HONEY, chamfer=0, ends=False)
    def sheets(s, a, c, z0, z1, y): pts = [(s * a, y(a) + .04, z0), (s * a, y(a) + .04, z1), (s * c, y(c) + .02, z1), (s * c, y(c) + .02, z0)]; b.face(pts, [b.uv('sheet', z0, 0), b.uv('sheet', z1, 0), b.uv('sheet', z1, 1), b.uv('sheet', z0, 1)], RUST, out=(0, 1, 0))
    top = lambda d: VENT_PEAK - (VENT_PEAK - VENT_TOP) * abs(d) / VENT; mid = (VENT_FROM + VENT_TO) / 2; low = roof_y(VENT) - .05
    for s in (-1, 1):
        for r in range(5): sheets(s, EX * (1 - r / 5), EX * (1 - (r + 1) / 5), -EZ, EZ, roof_y)
        b.panel((0, PEAK - .05, -EZ), (0, 0, EZ * 2), (s * EX, -PITCH * EX, 0), 'plank', DARK, (0, -1, 0), cell=9)
        sheets(s, VENT + .24, 0, VENT_FROM - .2, VENT_TO + .2, top); b.panel((s * VENT, low, VENT_FROM), (0, 0, VENT_TO - VENT_FROM), (0, VENT_TOP - low, 0), 'plank', tint(0x4a3a30), (s, 0, 0), cell=9)
    for z, way in ((VENT_FROM, -1), (VENT_TO, 1)): pts = [(-VENT, low, z), (VENT, low, z), (VENT, VENT_TOP, z), (0, VENT_PEAK, z), (-VENT, VENT_TOP, z)]; b.face(pts, [b.uv('plank', p[1], .1 + (p[0] + VENT) * .8) for p in pts], BOARD, out=(0, 0, way))
    with b.frame((STACK_X, 0, Z)):
        hearth(b, STONE, True); tower(b, 1.66, STACK_TOP, OUT - .19, STONE, rear=H); w, z = stack_at(STACK_TOP); m = (z + OUT - .19) / 2; b.box((0, STACK_TOP + .16, m), (w * 2 + .24, .52, z - OUT + .43), 'ashlar', SOOTY)
        b.panel((-.7, 1.52, OUTER + .3), (1.4, 0, 0), (0, .8, -.24), 'brass', COPPER, (0, 0, 1), cell=9)
    with b.frame((0, 0, Z)):
        for y, way, strip, paint in ((.02, 1, 'sheet', RUST), (-.05, -1, 'plank', DARK)): b.face([(-3.02, 2.84 + y, 0), (-.66, 2.84 + y, 0), (-.66, 2.44 + y, 1.52), (-3.02, 2.44 + y, 1.52)], [b.uv(strip, u, v) for u, v in ((0, 1), (2.36, 1), (2.36, 0), (0, 0))], paint, out=(0, way, 0))
        b.box((-1.84, 2.39, 1.49), (2.4, .13, .1), 'oak', skip=('-z',)); b.box((2.22, .5, .4), (1.2, .8, .06), 'skin', tint(0x8d8f8c), skip=('-y',))
    b.turned((PIPE[0], 0, PIPE[1]), [(.17, roof_y(PIPE[0]) - .1), (.17, roof_y(PIPE[0]) + .95), (.30, roof_y(PIPE[0]) + 1.05), (0, roof_y(PIPE[0]) + 1.25)], 'iron', 6, caps=False)
    with b.frame((X - .14, ARM - .56, Z + .68), (0, -math.pi / 2, 0)): plate(b, ANVIL, .10, tint(0xd8dce0))
    b.box((-X - .42, .20, -.87), (.76, .62, 1.52), 'plank', tint(0x4a3d34), skip=('-y', '+x')); b.box((X + .5, .32, 1.6), (.34, .8, .7), 'ashlar', tint(0xb9a98f), skip=('-y',))
    return b

# --- Ruin --------------------------------------------------------------------
BURNT_IRON, UNDER = tint(0x9b5c48), tint(0x4d3a33)
HILLS = [((-2.9, .9, 2.9), (1.45, .14, 2.45), (2.95, .22, 2.7)), ((2.8, .4, 2.8), (-.3, .6, 1.3), (-2.8, .4, 2.1)), ((1.5, .8, 2.7), (-2.2, .3, 2.4)), ((-2.2, .3, 1.9), (.1, .4, 1.1), (2.35, .3, 2.8))]
BROKEN = 5.35                      # what is left of the stack

def standing(b, plain=False):
    """The stack outlived the fire, as a hearth will; one truss hangs on beside it."""
    k = 0 if plain else .025
    if plain:
        with b.frame((STACK_X, 0, Z)): hearth(b, SOOTY, True, -.24); tower(b, 1.66, BROKEN, -.24, SOOTY, rear=1.6)
    else: stack(b, BROKEN, SOOTY, True)
    with b.frame((STACK_X, 0, Z)):
        w, z = stack_at(BROKEN); back = -.24; b.panel((-w, BROKEN - .01, back), (w * 2, 0, 0), (0, 0, z - back), 'stone', BLACK, (0, 1, 0), cell=9)
        if not plain:
            for x, h, wide in ((-.33, .42, .28), (-.02, .20, .30), (.31, .60, .26)): b.stone((x, BROKEN + h / 2 - .03, (z + back) / 2), (wide, h, z - back - .02), (0, 0, b.j(.05)), SOOTY, .03)
    for s in (-1, 1): b.beam((DOOR + s * .85, FOOT, Z + .08), (DOOR + s * .85 + .03 * s, TALL + (.04 if s < 0 else -.16), Z + .08), .20, .26, 'oak2', tint(0x7d6250), up=(0, 0, 1), chamfer=k, ends=False)
    b.beam((DOOR - 1.02, TALL + .20, Z + .09), (DOOR + 1.0, TALL - .02, Z + .12), .30, .20, 'oak2', tint(0x7d6250), chamfer=k)
    b.beam((-X + .05, H - .28, .95), (.75, H - .86, .92), .20, .24, 'oak2', CHAR, chamfer=k); b.beam((-X + .05, roof_y(X) - .32, .95), (-.95, roof_y(.95) - .75, .95), .15, .16, 'oak2', CHAR, chamfer=k); b.beam((-1.0, H - .66, .94), (-.98, roof_y(.95) - .72, .95), .14, .14, 'oak2', CHAR, up=(0, 0, 1), chamfer=0)
    b.beam((-1.95, roof_y(1.95) - .50, .95), (-1.90, roof_y(1.95) - .38, Z + .10), .13, .14, 'oak2', CHAR, chamfer=0)

def ruin():
    b = Build(83)
    for (at, turn, length, openings), hills in zip(WALLS, HILLS):
        with b.frame(at, (0, turn, 0)): broken(b, length, openings, lambda x, k=hills: bump(x, *k), lambda x: 0, courses=True)
    standing(b)
    for sx, sz, top in ((-1, 1, 2.6), (1, 1, 2.4), (1, -1, 2.2), (-1, -1, 2.4)):
        y, i = FOOT, 0
        while y < top: h = .36 + (.02 if i % 2 else -.02); k = .46 if i % 2 else .30; b.stone((sx * (X - k / 2 + .10), y + h / 2, sz * (Z - (.76 - k) / 2 + .10)), (k, h - .012, .76 - k), course=i % 3, rough=.016, colour=ASH); y += h; i += 1
    # Two sheets of the roof still cling to the hanging rafter, and one of the canopy to the stack.
    y = lambda d: roof_y(d) - .42; iron_slope(b, -1, 1.35, 2.75, .62, 1.78, 2, y, BURNT_IRON, False); b.panel((-2.75, y(2.75) - .02, .62), (0, 0, 1.16), (1.4, PITCH * 1.4, 0), 'iron', UNDER, (0, -1, 0), cell=2)
    with b.frame((-2.42, 2.78, Z + OUTER - .02), (1.12, .06, .10)):
        for out, z in ((1, .0), (-1, -.012)): b.face([(-.58, z, 0), (.58, z, 0), (.58, z, 1.25), (-.58, z, 1.25)], [b.uv('sheet', u, v) for u, v in ((0, 1), (1.16, 1), (1.16, 0), (0, 0))], BURNT_IRON if out > 0 else UNDER, out=(0, out, 0))
    solid = [b.pieces[0]]; r = b.rng; pieces = []
    def drop(make, name='loose'): pieces.append(b.piece(name)); make()
    for i in range(26):
        side = i % 4; along = r.uniform(-.8, .8); at = {0: (-X + .48 + r.random() * .25, r.uniform(.7, 1.9), along * (Z - .6)), 1: (X - .48 - r.random() * .25, r.uniform(.7, 1.6), along * (Z - .6)), 2: (along * (X - .6), r.uniform(.6, 1.6), -Z + .46 + r.random() * .25), 3: (r.choice((-1, 1)) * r.uniform(1.8, X - .6), r.uniform(.6, 1.6), Z - .55)}[side]
        drop(lambda: b.stone(at, (r.uniform(.24, .46), r.uniform(.18, .27), r.uniform(.20, .30)), (b.j(1), b.j(3), b.j(1)), ASH, .03))
    for i in range(12):
        side = i % 3; at = {0: (X + .42, .9, b.j(1.9)), 1: (-X - .38, .9, b.j(1.9)), 2: (b.j(2.6), .9, -Z - .40)}[side]
        drop(lambda: b.stone(at, (r.uniform(.22, .42), r.uniform(.16, .26), r.uniform(.18, .28)), (b.j(1), b.j(3), b.j(1)), ASH, .03))
    for a, c, k in (((2.3, 1.4, -1.7), (2.0, 2.4, 1.4), .20), ((-2.5, 1.5, -1.6), (-1.9, 1.2, .2), .15), ((-1.7, 1.2, -2.0), (1.3, 1.8, -1.8), .20), ((.2, 2.5, -1.9), (2.4, 2.1, -1.7), .15), ((2.5, 2.9, -1.0), (2.4, 3.2, 1.3), .13), ((X + .45, 1.2, -1.8), (X + .4, 1.6, .4), .15), ((-X - .5, 1.0, -.6), (-X - .45, 1.4, 1.7), .13)):
        drop(lambda: b.beam(a, c, k, k * 1.05, 'oak2', CHAR, chamfer=.02, taper=.93), 'beam')
    for at, turn, w, d in (((2.2, 2.6, -.3), (.2, .3, .3), 1.15, 1.5), ((1.0, 2.6, -1.85), (-.4, 1.4, .1), 1.15, 1.2), ((-1.6, 3.0, -1.8), (-.3, .2, .2), 1.15, 1.1), ((X + .55, 1.6, .9), (.2, .5, .9), 1.15, 1.2), ((-X - .6, 1.7, -1.3), (.1, .2, -.9), 1.15, 1.0), ((1.6, 2.2, Z + .9), (.5, .8, .1), .58, 1.0)):
        def sheet():
            with b.frame(at, turn):  # iron comes down in sheets, creased across the middle
                rows = [(-w / 2, .0), (0, .11 + b.j(.05)), (w / 2, -.02)]
                for way, dz, paint in ((1, .010, BURNT_IRON), (-1, -.010, UNDER)):
                    for (x0, y0), (x1, y1) in zip(rows, rows[1:]): b.face([(x0, y0 + dz, d / 2), (x1, y1 + dz, d / 2), (x1, y1 + dz, -d / 2), (x0, y0 + dz, -d / 2)], [b.uv('sheet', u, v) for u, v in ((x0 + 1, 0), (x1 + 1, 0), (x1 + 1, 1), (x0 + 1, 1))], paint, out=(0, way, 0))
        drop(sheet, 'sheet')
    drop(lambda: barrel(b, (2.35, .6, -1.0), .26, .66, (1.2, .5, .2)), 'cask'); drop(lambda: barrel(b, (-X - .55, .5, 1.75), .25, .62, (.3, .4, 1.4)), 'cask')
    drop(lambda: [b.box((2.35, 1.1, .2), (.50, .16, .22), 'iron'), b.box((2.35, .94, .2), (.22, .20, .18), 'iron'), b.box((2.35, .80, .2), (.44, .10, .28), 'iron')], 'anvil')
    drop(lambda: b.turned((X + .62, .8, 1.75), [(.37, -.065), (.39, -.045), (.39, .045), (.37, .065)], 'ashlar', 14, ASH, (.5, .2, .2)), 'grindstone')
    drop(lambda: lost_sword(b, (2.9, .9, Z + .75), .8, (1.3, .5, .2), tint(0x7d6f68)), 'sword')
    # The way in, the middle of the room, the town's bench and the place the fallen sign lies stay clear.
    clear = [((0, -.1, 0), (W, .2, D)), ((0, 1.5, .1), (3.5, 3, 2.5)), ((DOOR, 1.5, 2.2), (2.0, 3, 2.7)), ((2.25, .6, Z + .5), (1.95, 1.2, .8)), ((-1.5, .7, Z + 1.05), (2.4, 1.4, 1.3))]
    settle(pieces, solid, SOIL, clear)
    b.pieces = [p for p in b.pieces if p.faces and (p is solid[0] or grounded(p, clear)) and all(v.y > -.4 and abs(v.x) < 4.5 and abs(v.z) < 4.0 for f in p.faces for v in f[0])]; print('KEPT', len(b.pieces) - 1, 'of', len(pieces), 'fallen pieces')
    return b

def ruin_far():
    b = Build(83)
    for (at, turn, length, openings), hills in zip(WALLS, HILLS):
        with b.frame(at, (0, turn, 0)): broken_far(b, length, openings, lambda x, k=hills: bump(x, *k), skin=('stone', ASH))
    standing(b, True); b.panel((-2.75, roof_y(2.75) - .42, .62), (0, 0, 1.16), (1.4, PITCH * 1.4, 0), 'sheet', BURNT_IRON, (0, 1, 0), cell=9)
    for x, z in ((2.3, -.3), (.3, -1.95)): b.turned((x, -.02, z), [(.8, 0), (.45, .35), (0, .5)], 'stone', 6, SOOT, caps=False)
    return b

def mended():
    """Laid over the whole forge once the town has raised it again: bright iron, clean stone, flags."""
    b = Build(91); bright = tint(0xffb894)
    for s, r, i in ((1, 1, 1), (1, 3, 3), (1, 0, 4), (-1, 1, 0), (-1, 2, 2), (-1, 3, 1)):
        step = EZ * 2 / round(EZ * 2 / SEAM); a, c = EX * (1 - r / 5), EX * (1 - (r + 1.1) / 5); z0, z1 = -EZ + i * 2 * step + .03, -EZ + min(round(EZ * 2 / SEAM), i * 2 + 2) * step - .03
        b.face([(s * a, roof_y(a) + .056, z0), (s * a, roof_y(a) + .056, z1), (s * c, roof_y(c) + .028, z1), (s * c, roof_y(c) + .028, z0)], [b.uv('sheet', u, v) for u, v in ((0, 0), (z1 - z0, 0), (z1 - z0, 1), (0, 1))], bright, out=(0, 1, 0))
    for at, turn, spots in (((0, 0, Z), 0, ((1.52, .5, .30, .6), (2.93, 1.6, .24, .8))), ((0, 0, -Z), math.pi, ((-.6, 1.8, .9, .8),)), ((X, 0, 0), math.pi / 2, ((.5, 2.4, .9, .6),)), ((-X, 0, 0), -math.pi / 2, ((-.6, 1.8, .9, .8),))):
        with b.frame(at, (0, turn, 0)):
            for x, y, w, h in spots:
                n = max(2, round(h / .26))
                for i in range(n): k = w * b.rng.uniform(.8, 1.); b.stone((x + b.j(.05), y + (i - (n - 1) / 2) * .262, OUT + .005), (k, .245, .05), colour=tint(0xfff6e2), rough=.006, course=1)
    flags = [tint(v) for v in (0xd2573f, 0xf2c14e, 0x4f9276, 0x5b86b5, 0xf4ead0, 0x9a5c93)]; top = (0, PEAK + .16, EZ + .12)
    pennants(b, top, (X + .30, roof_y(EX) + .02, EZ + .12), 9, flags, .45); pennants(b, top, (STACK_X + .54, 4.62, Z + .55), 4, flags[3:] + flags[:3], .16)
    return b

only = os.environ.get('ONLY', 'whole,far,ruin,ruin-far,mended,bench').split(',')
def sooted(p, n):
    """Soot gathers over the street hearth and at the mouth of the stack."""
    k = weather(p, n); near = max(0, 1 - math.hypot(p.x - STACK_X, (p.y - 2.2) * .55, p.z - Z - .3) / 1.1); s = 1 - .42 * near; return tuple(v * s for v in k)
char = lambda p, n: burnt(p, n, 1.6, 6.5)
make = {'whole': (whole, 56, 1.5, sooted), 'far': (far, 40, 1.8, sooted), 'ruin': (ruin, 56, 1.4, char), 'ruin-far': (ruin_far, 40, 1.6, char), 'mended': (mended, 24, .6, None)}
make['bench'] = (public_bench, 96, .54, None)
built = {name: make[name][0]() for name in make if name in only}
if 'whole' in built and 'ruin' in built:
    from street_shade import bake_shop_shade
    bake_shop_shade('weaponsmith', built, north=False)
export('weaponsmith', [mesh_of(name, b, *make[name][1:]) for name, b in built.items()])
