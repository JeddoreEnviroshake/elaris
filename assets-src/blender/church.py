"""Builds the Elaris Church, Elowen's chapel: pale buttressed stone under steep blue slate,
stained glass in pointed windows and a rose over the door, and the bell tower on the
street corner with its shingled spire. Its ridge stands over the door, not the middle, so
the tower has the other half of the front. Parts as in market.py.

    blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/church.py -- tmp/church
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *

bpy.ops.wm.read_factory_settings(use_empty=True)
W, D, H = 6.1, 4.9, 3.188          # shell width and depth, wall height
X, Z = W / 2, D / 2
DOOR = -.5                         # the doorway's centre
RIDGE, PEAK, EAVE, OVER = DOOR, 6.35, H + .03, .34
REACH = {-1: X + RIDGE, 1: X - RIDGE}  # from the ridge out to each long wall
TX, TZ, TH = 2.35, 1.83, .90       # the tower's middle and half width
STAGE, BELFRY, CROWN, TIP = 3.36, 5.55, 7.12, 10.15  # its string courses, and the top of the spire
FRONT_T = TZ + TH                  # the tower's street face
SILL, HEAD, LIGHT = 1.02, 2.72, .62    # the pointed windows: foot, point and width
ROSE_Y, ROSE, RING = 4.70, .58, .78
CEIL, FLAT = 4.36, 1.30            # the painted ceiling's flat part: height and half width
STONE, TRIM, SLATE, SHINGLE = tint(0xfff6e4), tint(0xfffaec), tint(0x7fa6cf), tint(0x86a9d2)
BLUE, NIGHT, GOLD, PURPLE, BRONZE, BLACK = tint(0x4f78ab), tint(0x5f8bc6), tint(0xffe2a0), tint(0x9a7fc0), tint(0xd8b070), tint(0x2a2623)
AZURE, DEEP, RUBY, AMBER, LEAF = tint(0x5b9cf0), tint(0x3d6fd8), tint(0xe8485a), tint(0xffc757), tint(0x5fc48a)
FRONT = [(-2.12, .56, SILL, HEAD - .06), (DOOR, HALF * 2, 0, TALL + .04), (TX, .46, 1.22, 2.62)]
BACK = [(1.9, LIGHT, SILL, HEAD), (-1.9, LIGHT, SILL, HEAD)]   # the altar's own window hangs inside between them
EAST = [(.45, LIGHT, SILL, HEAD), (1.75, LIGHT, SILL, HEAD)]    # the tower takes the street end
WEST = [(-1.15, LIGHT, SILL, HEAD), (1.15, LIGHT, SILL, HEAD)]
WALLS = [((0, 0, Z), 0, W, FRONT), ((0, 0, -Z), math.pi, W, BACK), ((X, 0, 0), math.pi / 2, D, EAST), ((-X, 0, 0), -math.pi / 2, D, WEST)]

def fall(s): return (PEAK - EAVE) / REACH[s]
def roof_y(x): return PEAK - fall(1 if x > RIDGE else -1) * abs(x - RIDGE)
def ceil_y(x): return CEIL if abs(x) < FLAT else H + (CEIL - H) * (X - IN - abs(x)) / (X - IN - FLAT)

# --- Stone shapes --------------------------------------------------------------
def pointed(w, foot, head, n=4):
    """A pointed arch's outline from its left foot over the point to its right foot, about x = 0."""
    spring = head - w * .86; r = w * 1.06; arc = []
    for i in range(n + 1): x = -w / 2 + w / 2 * i / n; arc.append((x, spring + (head - spring) * math.sqrt(max(0, 1 - ((r - (x + w / 2)) / r) ** 2)) / math.sqrt(1 - ((r - w / 2) / r) ** 2)))
    return [(-w / 2, foot)] + arc + [(-x, y) for x, y in arc[-2::-1]] + [(w / 2, foot)]

def flat_arch(w, side, top, n=6): return [(-w / 2 + w * i / n, side + (top - side) * (1 - (2 * i / n - 1) ** 2)) for i in range(n + 1)]

def spandrels(b, c, arc, top, z, way, colour, strip='stone'):
    """The wall left between an arch and the square opening it stands in."""
    for (x0, y0), (x1, y1) in zip(arc, arc[1:]):
        pts = [(c + x0, y0, z), (c + x1, y1, z), (c + x1, top, z), (c + x0, top, z)]
        if max(top - y0, top - y1) > .004: b.face(pts, [b.uv(strip, c + p[0], max(0, min(1, ((p[1] - FOOT) % .83) / .83 if strip == 'stone' else p[1] / 3.2))) for p in pts], colour, out=(0, 0, way))

def soffit(b, c, arc, z0, z1, colour=PALE_STONE):
    for (x0, y0), (x1, y1) in zip(arc, arc[1:]): b.face([(c + x0, y0, z0), (c + x1, y1, z0), (c + x1, y1, z1), (c + x0, y0, z1)], [b.uv('ashlar', x0 + v, h) for v, h in ((0, 0), (.1, 0), (.1, .5), (0, .5))], colour, True, ('from', (c, max(y0, y1) + 5, (z0 + z1) / 2)))

def clipped(b, pts, y0, y1, line, z, strip, uv, colour, way=1):
    """A wall panel between two heights, cut off along a sloping `line`."""
    out = []
    for p, q in zip(pts, pts[1:] + pts[:1]):
        dp, dq = line(p[0]) - p[1], line(q[0]) - q[1]
        if dp >= 0: out.append(p)
        if dp * dq < 0: t = dp / (dp - dq); out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    if len(out) > 2: b.face([(x, y, z) for x, y in out], [uv(x, y) for x, y in out], colour, out=(0, 0, way))

def gable_wall(b, flip, plain=False):
    """Stone above the eaves, its courses running on from the wall below. `flip` for the back, seen the other way round."""
    line = lambda x: roof_y(-x if flip else x) + .05; mid = -RIDGE if flip else RIDGE; edges = [-X + (mid + X) * i / 4 for i in range(5)] + [mid + (X - mid) * i / 5 for i in range(1, 6)]
    if plain: edges = [-X, mid, X]
    for a, c in zip(edges, edges[1:]):
        for k in range(4, 9):
            base = FOOT + k * .83; low = max(H, base); shift = W * 1.7 + (k * 1.7) % 4.6
            if low < max(line(a), line(c)): clipped(b, [(a, low), (c, low), (c, base + .83), (a, base + .83)], low, base + .83, line, OUT, 'stone', lambda x, y: b.uv('stone', shift + x, max(0, (y - base) / .83)), STONE)

def beam_box(b, a, c, w, d, colour=TRIM, skip=()): b.beam(a, c, w, d, 'ashlar', colour, chamfer=0, skip=skip)

def buttress(b, x, tall=2.85, w=.38, deep=.40):
    """A stepped prop against the wall, each set-off sloped to shed the rain."""
    steps = [(FOOT, 1.30, deep), (1.30 + .22, tall, deep * .55)]; ends = [(1.30, deep, 1.52, deep * .55), (tall, deep * .55, tall + .30, .0)]
    for y0, y1, d in steps:
        masonry(b, x - w / 2, x + w / 2, y0, y1, OUT + d, x * 1.3, 3, STONE)
        for s in (-1, 1):
            with b.frame((x + s * w / 2, 0, OUT + d / 2), (0, s * math.pi / 2, 0)): masonry(b, -d / 2, d / 2, y0, y1, 0, x + s, 3, STONE)
    for y0, d0, y1, d1 in ends:
        k = .035; q = [(x - w / 2 - k, y0 - .02, OUT + d0 + k), (x + w / 2 + k, y0 - .02, OUT + d0 + k), (x + w / 2 + k, y1, OUT + d1), (x - w / 2 - k, y1, OUT + d1)]; b.face(q, [b.uv('ashlar', u, v) for u, v in ((.1, .1), (.5, .1), (.5, .9), (.1, .9))], TRIM, out=(0, 1, .4))
        b.face([(x - w / 2 - k, y0 - .09, OUT + d0 + k), (x + w / 2 + k, y0 - .09, OUT + d0 + k), q[1], q[0]], [b.uv('ashlar', u, v) for u, v in ((.1, .1), (.5, .1), (.5, .3), (.1, .3))], TRIM, out=(0, 0, 1))
        for s, p in ((-1, q[0]), (1, q[1])): b.face([(p[0], y0 - .09, OUT), (p[0], y0 - .09, p[2]), p, (p[0], y1, OUT + d1), (p[0], y1 - .01, OUT)][:4 if d1 < .01 else 5], [b.uv('ashlar', .2 + v, h) for v, h in ((0, .1), (.3, .1), (.3, .3), (.1, .9), (0, .9))][:4 if d1 < .01 else 5], TRIM, out=(s, 0, 0))

# --- Glass ---------------------------------------------------------------------
def pane(b, pts, z, colour, way):
    """A piece of coloured glass, cut from the clear stretch of the leaded strip."""
    u0, tall = PANES[0] + .02, (STRIPS['glass'][1] - 5) / PER_TILE; lo = min(p[0] for p in pts); foot = min(p[1] for p in pts); high = max(p[1] for p in pts) - foot; k = min(1.9, .98 * tall / max(high, .01)); shift = b.rng.uniform(0, max(0, PANES[1] - PANES[0] - .06 - (max(p[0] for p in pts) - lo) * k))
    b.face([(x, y, z) for x, y in pts], [b.uv('glass', u0 + shift + (x - lo) * k, .01 + (y - foot) * k / tall) for x, y in pts], colour, out=(0, 0, way))

def stained(b, c, w, foot, head, z=-.05, both=True, paints=(AZURE, DEEP, RUBY, AMBER)):
    """Blue lights with ruby and gold lozenges down the middle, seen from both sides."""
    arc = [(c + x, y) for x, y in pointed(w, foot, head)]; tip = len(arc) // 2; spring = arc[1][1]; rows = max(2, round((spring - foot) / .42)); cuts = [foot + (spring - foot) * i / rows for i in range(rows + 1)]; one, two, red, gold = paints
    for way in ((1, -1) if both else (1,)):
        for s in (-1, 1):
            for r, (y0, y1) in enumerate(zip(cuts, cuts[1:])): pane(b, [(c, y0), (c + s * w / 2, y0), (c + s * w / 2, y1), (c, y1)], z, one if (r + (s > 0)) % 2 else two, way)
            side = arc[1:tip + 1] if s < 0 else arc[tip:-1]; pane(b, [(c, spring)] + side, z, two if s < 0 else one, way)
        for r in range(1, rows + 1): y, k = cuts[r] - (.0 if r < rows else -.05), .17 if r < rows else .13; pane(b, [(c, y - k * 1.25), (c + k, y), (c, y + k * 1.25), (c - k, y)], z + way * .006, (red, gold)[r % 2], way)
    b.beam((c - w / 2, spring - .02, z), (c + w / 2, spring - .02, z), .035, .05, 'iron', chamfer=0, ends=False)
    if rows > 2: b.beam((c - w / 2, cuts[1], z), (c + w / 2, cuts[1], z), .03, .04, 'iron', chamfer=0, ends=False)

def lancet(b, c, w, foot, head, out=OUT):
    """What turns the wall's square opening into a pointed window, with its sill and hood."""
    arc = pointed(w, foot, head); top = arc[1:-1]
    spandrels(b, c, top, head, out, 1, STONE); spandrels(b, c, top, head, -IN, -1, LIME, 'plaster'); soffit(b, c, top, -IN, out)
    if out > OUT:
        for s in (-1, 1): b.panel((c + s * w / 2, foot, OUT), (0, 0, out - OUT), (0, head - foot, 0), 'ashlar', PALE_STONE, (-s, 0, 0), cell=2)
    stained(b, c, w, foot, head, out - .125); b.box((c, foot - .06, out + .03), (w + .26, .13, .20), 'ashlar', TRIM, skip=('-z',))
    b.panel((c - w / 2, foot + .004, -IN), (w, 0, 0), (0, 0, IN + out), 'ashlar', PALE_STONE, (0, 1, 0), cell=2)
    rim = [(x * (1 + .15 / w), y + .075) for x, y in pointed(w, foot, head, 3)[1:-1]]  # the hood mould
    for (x0, y0), (x1, y1) in zip(rim, rim[1:]): b.beam((c + x0, y0, out + .02), (c + x1, y1, out + .02), .11, .10, 'ashlar', TRIM, chamfer=0, up=(0, 0, 1), ends=False, skip=('-u',))
    for s in (-1, 1): b.box((c + s * (w / 2 + .075), rim[0][1] - .03, out + .035), (.15, .10, .12), 'ashlar', TRIM, skip=('-z',))

def rose(b):
    """The round window over the door: eight petals about a golden sun."""
    n = 16; at = lambda r, i, z: (math.cos(math.tau * i / n) * r, ROSE_Y + math.sin(math.tau * i / n) * r, z); front = OUT + .15
    with b.frame((RIDGE, 0, 0)):
        for i in range(n):
            u = i * .24
            for r0, z0, r1, z1, out, k in ((RING, OUT, RING, front, 'side', .8), (RING, front, ROSE + .07, front, (0, 0, 1), 1.), (ROSE + .07, front, ROSE, front - .05, (0, 0, 1), .95), (ROSE, front - .05, ROSE, OUT + .02, 'in', .75)):
                a = math.tau * (i + .5) / n; way = (math.cos(a), math.sin(a), 0) if out == 'side' else (-math.cos(a), -math.sin(a), 0) if out == 'in' else out
                b.face([at(r0, i, z0), at(r0, i + 1, z0), at(r1, i + 1, z1), at(r1, i, z1)], [b.uv('ashlar', u + v, h) for v, h in ((0, .1), (.24, .1), (.24, .9), (0, .9))], tuple(v * k for v in TRIM), out=way)
        z = OUT + .03
        for i in range(8):
            a0, a1 = 2 * i - 1, 2 * i + 1; paint = (AZURE, RUBY, DEEP, AMBER)[i % 4]; ring = lambda r, k: at(r, k, z)[:2]
            pane(b, [ring(.17, a0), ring(.17, a1), ring(.40, a1), ring(.40, a0)], z, (AMBER, AZURE)[i % 2], 1); pane(b, [ring(.40, a0), ring(.40, a1), ring(ROSE, a1), ring(ROSE, 2 * i), ring(ROSE, a0)], z, paint, 1)
            p, q = at(.15, a0, z + .03), at(ROSE + .01, a0, z + .03); b.beam(p, q, .055, .07, 'ashlar', TRIM, chamfer=0, up=(0, 0, 1), ends=False, skip=('-u',))
        for i in range(8): p, q = at(.40, 2 * i - 1, z + .02), at(.40, 2 * i + 1, z + .02); b.beam(p, q, .04, .05, 'ashlar', TRIM, chamfer=0, up=(0, 0, 1), ends=False, skip=('-u',))
        pane(b, [at(.17, i, 0)[:2] for i in range(0, n, 2)], z + .02, AMBER, 1)

# --- The door ------------------------------------------------------------------
def doorway(b, plain=False):
    """A deep stone porch; the shop's sign hangs in its gable (elarisTownArt.ts)."""
    with b.frame((DOOR, 0, 0)):
        arc = flat_arch(HALF * 2, 2.03, 2.235); front, half, foot, top = .40, 1.20, 2.34, 3.74
        if plain: spandrels(b, 0, arc[::3], TALL + .04, OUT, 1, STONE)
        else:
            spandrels(b, 0, arc, TALL + .04, OUT, 1, STONE); spandrels(b, 0, arc, TALL + .04, -IN, -1, LIME, 'plaster'); soffit(b, 0, arc, -IN, OUT)
            for i in range(7): t = -1 + 2 * (i + .5) / 7; b.stone((t * .84, 2.235 + .10 - .19 * t * t, OUT + .03), (1.72 / 7, .25, .10), (0, 0, -t * .30), PALE_STONE, .005, i % 3)
        for s in (-1, 1):
            x = s * .985
            for y0, y1, w, d in ((FOOT, .34, .40, .50), (.34, foot - .16, .28, .38), (foot - .16, foot, .42, .52)): b.box((x, (y0 + y1) / 2, OUT + d / 2 - .02), (w, y1 - y0, d), 'ashlar', TRIM, skip=('-z', '-y') if y0 < 0 else ('-z',))
        y = lambda x: top - (top - foot) * abs(x) / half; arch = flat_arch(1.56, foot + .0, foot + .10, 4)
        for s in (-1, 1): pts = [(0, foot + .02), (s * half, foot + .02), (0, top - .02)]; b.face([(px, py, front) for px, py in pts], [b.uv('stone', px + 1.4, (py - foot) / 1.5) for px, py in pts], STONE, out=(0, 0, 1))
        b.panel((-half, foot + .02, OUT), (half * 2, 0, 0), (0, 0, front - OUT), 'ashlar', PALE_STONE, (0, -1, 0), cell=1.2)
        for s in (-1, 1):
            up = Vector((s * (top - foot), half, 0)).normalized(); p, q = Vector((0, top, 0)), Vector((s * (half + .10), y(half + .10), 0)); u = b.rng.uniform(0, 4)
            for r in range(4 if not plain else 1):  # little slates between the wall and the coping
                n = 4 if not plain else 1; a, c = q.lerp(p, r / n), q.lerp(p, min(1, (r + 1.2) / n)); b.face([a + up * .06 + Vector((0, 0, OUT)), a + up * .06 + Vector((0, 0, front)), c + up * .03 + Vector((0, 0, front)), c + up * .03 + Vector((0, 0, OUT))], [b.uv('slate', u + v, h) for v, h in ((0, 0), (.35, 0), (.35, 1), (0, 1))], SLATE, out=up)
            beam_box(b, tuple(p + up * .02 + Vector((s * -.05, 0, front + .02))), tuple(q + up * .02 + Vector((0, 0, front + .02))), .17, .16)
        b.box((0, top + .07, front + .02), (.25, .25, .20), 'ashlar', TRIM, (0, 0, math.pi / 4) if not plain else (0, 0, 0))
        b.box((0, -.03, .24), (1.66, .19, .62), 'ashlar', PALE_STONE, skip=('-y', '-z'))

def finial(b, at, k=1.):
    """A brass sun, the church's sign, on a short stem."""
    x, y, z = at; b.beam((x, y - .05, z), (x, y + .34 * k, z), .05 * k, .05 * k, 'brass', BRONZE, chamfer=0); r = .15 * k; c = y + .34 * k + r
    b.turned((x, c, z - .03 * k), [(r * .60, 0), (r, 0), (r, .06 * k), (r * .60, .06 * k), (r * .60, 0)], 'brass', 10, BRONZE, (math.pi / 2, 0, 0), smooth=False, caps=False)
    for i in range(8): a = i * math.pi / 4; b.beam((x + math.cos(a) * r * .9, c + math.sin(a) * r * .9, z), (x + math.cos(a) * r * 1.8, c + math.sin(a) * r * 1.8, z), .05 * k, .04 * k, 'brass', BRONZE, chamfer=0, taper=.35, up=(0, 0, 1))

# --- Roof ------------------------------------------------------------------------
def roof(b):
    back, front, behind = -Z + .02, Z - .02, TZ - TH + .02; split = TX - TH - RIDGE
    with b.frame((RIDGE, 0, 0)):
        for s in (-1, 1):
            y = lambda d, s=s: PEAK - fall(s) * d; edge = REACH[s] + OVER
            if s < 0: tiles(b, 0, edge, back, front, s, 13, 6, .010, SLATE, y, strip='slate')
            else:
                tiles(b, split, edge, back, behind, s, 6, 4, .010, SLATE, y, strip='slate'); tiles(b, 0, split, back, front, s, 7, 6, .010, SLATE, y, strip='slate')
            z1 = front if s < 0 else behind
            b.panel((s * (REACH[s] - .02), y(REACH[s]) - .05, back), (0, 0, z1 - back), (s * (OVER + .02), -fall(s) * OVER, 0), 'plank', DARK, (0, -1, 0), cell=1.4)
            for i in range(7 if s < 0 else 5): z = back + .32 + i * (z1 - back - .6) / (6 if s < 0 else 4); b.box((s * (REACH[s] + .15), y(REACH[s] + .23) - .13, z), (.16, .15, .13), 'ashlar', TRIM, skip=('+y', '-x' if s > 0 else '+x'))
        ridge(b, back, front, 9, PEAK + .02, .11, SLATE)
    for flip, z in ((False, Z), (True, -Z)):  # copings along both gables, kneelers at their feet
        for s in (-1, 1):
            end = X * s if not (s > 0 and not flip) else TX - TH; lift = .10
            a, c = (RIDGE, PEAK + lift + .02, z - .02 * (1 if z > 0 else -1)), (end + (.10 * s if end * s == X else .02), roof_y(end + (.10 * s if end * s == X else 0)) + lift, z - .02 * (1 if z > 0 else -1)); b.beam(a, c, .36, .13, 'ashlar', TRIM, chamfer=0, segments=2, ends=False)
            if end * s == X: b.box((s * (X + .06), H + .02, z), (.40, .34, .40), 'ashlar', TRIM)
        b.box((RIDGE, PEAK + .20, z), (.30, .34, .34), 'ashlar', TRIM, skip=('-y',))
    b.turned((RIDGE, PEAK + .37, Z), [(.15, 0), (.10, .12), (.13, .24), (0, .42)], 'ashlar', 6, TRIM, caps=False)

def ceiling(b):
    """Blue boards set with stars, over oak ribs: canted, and centred on the altar rather than the ridge."""
    line = [(-X + IN, H), (-FLAT, CEIL), (FLAT, CEIL), (X - IN, H)]; z = Z - IN
    for (x0, y0), (x1, y1) in zip(line, line[1:]): b.panel((x0, y0, -z), (0, 0, z * 2), (x1 - x0, y1 - y0, 0), 'plank', NIGHT, (0, -1, 0), cell=1.1, fit=False if abs(x1 - x0) < 2 else True)
    for at in (-1.62, -.02, 1.58):
        for (x0, y0), (x1, y1) in zip(line, line[1:]): b.beam((x0, y0 - .05, at), (x1, y1 - .05, at), .13, .15, 'oak', HONEY, chamfer=0, ends=False, skip=('+u',))
        for s in (-1, 1): b.box((s * (X - IN - .07), H - .16, at), (.16, .30, .16), 'ashlar', TRIM, skip=('+y',))
    for s in (-1, 1): b.beam((s * (X - IN - .02), H, -z), (s * (X - IN - .02), H, z), .10, .16, 'oak', HONEY, chamfer=0, ends=False)
    for i in range(16):
        x, at = -1.9 + (i % 4) * 1.26 + b.j(.2), -1.86 + (i // 4) * 1.22 + b.j(.2) + (.25 if i % 2 else 0); r = b.rng.uniform(.09, .15); y = ceil_y(x) - .012; k = (ceil_y(x + .01) - ceil_y(x - .01)) / .02
        for q, star in enumerate((((r, 0), (0, r * .26), (-r, 0), (0, -r * .26)), ((0, r), (r * .26, 0), (0, -r), (-r * .26, 0)))): b.face([(x + u, y + u * k - q * .003, at + v) for u, v in star], [b.uv('lamp', .5 + u, .5 + v) for u, v in star], GOLD, out=(0, -1, 0))
    for way in (1, -1):  # the end walls between the lining and the boards
        pts = [(-X + IN, H - .02), (X - IN, H - .02), (FLAT, CEIL), (-FLAT, CEIL)]; b.face([(x, y, way * z) for x, y in pts], [b.uv('plaster', x + 4, (y - H) / 1.3) for x, y in pts], LIME, out=(0, 0, -way))

# --- The tower -------------------------------------------------------------------
def spire(b, plain=False):
    """Eight shingled sides, belled out at the foot, four little pinnacles where the square shows."""
    rows = [(1.02, CROWN + .16), (.84, CROWN + .46), (0, TIP)]; n = 8
    y_at = lambda t: rows[0][1] + (rows[1][1] - rows[0][1]) * t / .13 if t < .13 else rows[1][1] + (TIP - rows[1][1]) * (t - .13) / .87; r_at = lambda t: 1.02 - .18 * t / .13 if t < .13 else .84 * (1 - (t - .13) / .87)
    count = 9 if not plain else 2; cuts = [0, .13] + [.13 + .87 * i / (count - 1) for i in range(1, count)]
    for r, (t0, t1) in enumerate(zip(cuts, cuts[1:])):
        r0, r1, y0, y1 = r_at(t0), r_at(t1), y_at(t0), y_at(t1); lift = 0 if plain else .035; shift = b.rng.uniform(0, 4)
        for i in range(n):
            a0, a1 = math.tau * (i - .5) / n, math.tau * (i + .5) / n; p = lambda q, a, y: (math.cos(a) * q / math.cos(math.pi / n), y, math.sin(a) * q / math.cos(math.pi / n)); k = 1 + b.j(.08); paint = tuple(min(1, v * k) for v in (SLATE if plain else SHINGLE)); w = r0 * .83; m = (r0 - r1) * .41
            pts = [p(r0 + lift, a0, y0), p(r0 + lift, a1, y0), p(r1, a1, y1), p(r1, a0, y1)]; uvs = [b.uv('slate' if plain else 'shingle', shift + i + v, h) for v, h in ((0, 0), (w, 0), (w - m, 1), (m, 1))]
            if r1 < .01: pts, uvs = pts[:3], uvs[:3]
            b.face(pts, uvs, paint, out=(math.cos((a0 + a1) / 2), .5, math.sin((a0 + a1) / 2)))
            if not plain: b.face([p(r0 - .02, a0, y0 - .01), p(r0 - .02, a1, y0 - .01), pts[1], pts[0]], [b.uv('shingle', shift + v, .06) for v in (0, w, w, 0)], tuple(v * .5 for v in paint), out=(math.cos((a0 + a1) / 2), -1, math.sin((a0 + a1) / 2)))
    if plain: return
    for sx in (-1, 1):
        for sz in (-1, 1): b.turned((sx * (TH - .06), CROWN + .10, sz * (TH - .06)), [(.13, 0), (.13, .28), (.17, .30), (0, .74)], 'ashlar', 4, TRIM, (0, math.pi / 4, 0), smooth=False, caps=False)

def bell(b, at, k=1., turn=(0, 0, 0), colour=BRONZE):
    with b.frame(at, turn):
        b.turned((0, 0, 0), [(.40 * k, 0), (.42 * k, .05 * k), (.33 * k, .17 * k), (.33 * k, .21 * k), (.29 * k, .22 * k), (.25 * k, .47 * k), (.21 * k, .59 * k), (.08 * k, .66 * k), (.08 * k, .76 * k)], 'skin', 12, colour, caps=False)
        b.turned((0, .01 * k, 0), [(.38 * k, 0), (.22 * k, .40 * k), (0, .5 * k)], 'skin', 8, tuple(v * .22 for v in colour), caps=False)
        b.beam((0, .30 * k, 0), (0, -.08 * k, 0), .05 * k, .05 * k, 'iron', chamfer=0, ends=False); b.fruit((0, -.07 * k, 0), .075 * k, BLACK)

def tower_faces():
    """Each face as (frame, whether it stands clear of the nave from the ground up)."""
    return [((TX, 0, FRONT_T), 0), ((TX, 0, TZ - TH), math.pi), ((TX + TH, 0, TZ), math.pi / 2), ((TX - TH, 0, TZ), -math.pi / 2)]

def tower(b, plain=False):
    proud, side = FRONT_T - Z, TX + TH - X; cell = 3 if plain else .9; face = -OUT  # masonry() faces sit at z = 0 here, already in front of the shell
    for n, (at, turn) in enumerate(tower_faces()):
        with b.frame(at, (0, turn, 0)):
            u = n * 1.8
            if n == 0:
                w, foot, head = FRONT[2][1:]
                for a, c, low, high in ((-TH, -w / 2, FOOT, STAGE), (w / 2, TH, FOOT, STAGE), (-w / 2, w / 2, FOOT, foot), (-w / 2, w / 2, head, STAGE)): masonry(b, a, c, low, high, 0, u, cell, STONE)
            elif n == 2: masonry(b, -TH, TH, FOOT, STAGE, 0, u, cell, STONE)
            elif n == 1: masonry(b, -TH, -TH + side, FOOT, H, 0, u, 3, STONE); masonry(b, -TH, TH, H, STAGE, 0, u, 3, STONE)
            else: masonry(b, TH - proud, TH, FOOT, H, 0, u, 3, STONE); masonry(b, -TH, TH, H, STAGE, 0, u, 3, STONE)
            masonry(b, -TH + .05, TH - .05, STAGE, BELFRY, -.05, u + .4, cell, STONE)
            # The belfry: a pointed opening in each face, its louvres long gone so the bell can speak.
            w, foot, head = .94, BELFRY + .30, CROWN - .16; z, back = -.05, -.32
            for a, c, low, high in ((-TH + .05, -w / 2, BELFRY, CROWN), (w / 2, TH - .05, BELFRY, CROWN), (-w / 2, w / 2, BELFRY, foot), (-w / 2, w / 2, head, CROWN)): masonry(b, a, c, low, high, z, u + .4, 3, STONE)
            arc = pointed(w, foot, head, 3 if not plain else 1)
            spandrels(b, 0, arc[1:-1], head, z, 1, STONE)
            if plain: b.face([(x, y, z - .02) for x, y in arc], [b.uv('iron', x, .5) for x, _ in arc], BLACK, out=(0, 0, 1)); continue
            soffit(b, 0, arc[1:-1], back, z)
            for s in (-1, 1): b.panel((s * w / 2, foot, back), (0, 0, z - back), (0, arc[1][1] - foot, 0), 'ashlar', PALE_STONE, (-s, 0, 0), cell=2); b.panel((s * w / 2, foot, back), (s * (TH + back - w / 2), 0, 0), (0, head - foot, 0), 'stone', ASH, (0, 0, -1), cell=2)
            b.box((0, foot - .03, z), (w + .20, .11, .24), 'ashlar', TRIM, skip=('-z',))
            rim = [(x * 1.14, y + .07) for x, y in pointed(w, foot, head, 2)[1:-1]]
            for (x0, y0), (x1, y1) in zip(rim, rim[1:]): b.beam((x0, y0, z + .02), (x1, y1, z + .02), .11, .10, 'ashlar', TRIM, chamfer=0, up=(0, 0, 1), ends=False, skip=('-u',))
    with b.frame((TX, 0, TZ)):
        for y, k, h in ((STAGE, .07, .13), (BELFRY, .04, .13), (CROWN, .12, .20)): b.box((0, y, 0), ((TH + k) * 2, h, (TH + k) * 2), 'ashlar', TRIM, skip=() if y == CROWN else ())
        if not plain:
            b.panel((-TH + .3, BELFRY + .30, -TH + .3), (TH * 2 - .6, 0, 0), (0, 0, TH * 2 - .6), 'plank', DARK, (0, 1, 0), cell=2)
            for sx in (-1, 1):
                for sz in (-1, 1): b.box((sx * (TH - .02), (FOOT + STAGE) / 2 if sz > 0 else (H + STAGE) / 2, sz * (TH - .02)), (.30, STAGE - FOOT if sz > 0 else STAGE - H, .30), 'ashlar', TRIM, skip=('-y', '+y')) if (sx, sz) != (-1, -1) else None; b.box((sx * (TH - .09), (STAGE + CROWN) / 2, sz * (TH - .09)), (.24, CROWN - STAGE, .24), 'ashlar', TRIM, skip=('-y', '+y'))
            b.beam((-TH + .2, CROWN - .30, 0), (TH - .2, CROWN - .30, 0), .16, .18, chamfer=0); bell(b, (0, BELFRY + .46, 0), .92)
        spire(b, plain)
        if not plain: finial(b, (0, TIP - .06, 0), 1.25)
    if plain: return
    with b.frame((TX, 0, 0)): lancet_at_tower(b)
    for n, (at, turn) in enumerate(tower_faces()):  # a slit of light on the stair, street side and square side
        if n in (1, 3): continue
        with b.frame(at, (0, turn, 0)): slit(b, 0, 4.0, 4.86)

def slit(b, c, foot, head, w=.24):
    z = -.05; arc = [(c + x, y) for x, y in pointed(w, foot, head, 2)]; pane(b, arc, z + .012, AMBER, 1)
    for s in (-1, 1): b.box((c + s * (w / 2 + .06), (foot + head) / 2 - .08, z + .03), (.12, head - foot - .10, .10), 'ashlar', TRIM, skip=('-z',))
    b.box((c, foot - .05, z + .05), (w + .30, .11, .14), 'ashlar', TRIM, skip=('-z',))
    for s in (-1, 1): b.beam((c + s * (w / 2 + .08), head - .16, z + .035), (c, head + .09, z + .035), .12, .11, 'ashlar', TRIM, chamfer=0, up=(0, 0, 1), ends=False, skip=('-u',))

def lancet_at_tower(b):
    with b.frame((0, 0, Z)): lancet(b, 0, *FRONT[2][1:], out=FRONT_T - Z)

# --- What stands about -------------------------------------------------------------
def lavender(b, at, size, turn=(0, 0, 0), n=11):
    """A stone trough of lavender."""
    w, d = size
    with b.frame(at, turn):
        b.box((0, .17, 0), (w, .34, d), 'ashlar', TRIM, skip=('-y',)); b.panel((-w / 2 + .04, .345, -d / 2 + .04), (w - .08, 0, 0), (0, 0, d - .08), 'stone', tint(0x5a4a38), (0, 1, 0), cell=2)
        for i in range(n):
            x, z = -w / 2 + .09 + (w - .18) * i / (n - 1), b.j(d * .28); lean = (x * .25 + b.j(.08), b.j(.10)); h = b.rng.uniform(.26, .40)
            b.turned((x, .30, z), [(.055, 0), (.075, h * .5), (.02, h * .62)], 'cloth', 4, tint(b.rng.choice((0x6f9468, 0x7ea277))), (lean[1], b.j(1), -lean[0]), caps=False)
            for q in range(2): b.turned((x + b.j(.05) + lean[0] * .3, .30 + h * .5, z + b.j(.05)), [(.012, 0), (.034, .05), (0, .20)], 'cloth', 3, tint(b.rng.choice((0x9b7fd0, 0x8468bd, 0xb79be0))), (b.j(.2), b.j(1), -lean[0]), caps=False)

def bench(b, at, turn=(0, 0, 0)):
    with b.frame(at, turn):
        for s in (-1, 1): b.box((s * .33, .20, 0), (.14, .40, .34), 'ashlar', PALE_STONE, skip=('-y',))
        b.box((0, .43, 0), (.92, .08, .40), 'ashlar', TRIM)

def votive(b, x, y, z):
    b.turned((x, y, z), [(.030, 0), (.038, .05)], 'brass', 5, BRONZE, caps=False); b.turned((x, y + .03, z), [(.022, 0), (.024, .05), (0, .09)], 'lamp', 5, caps=False)

def dressing(b):
    with b.frame((0, 0, Z)):
        lamp(b, (.92, 1.86, .30)); bench(b, (-2.18, SOIL, .40)); lavender(b, (.98, SOIL, .40), (.62, .30), n=6); lavender(b, (TX, SOIL, FRONT_T - Z + .24), (1.05, .30), n=10)
    with b.frame((-X, 0, 0), (0, -math.pi / 2, 0)):
        for x in (-1.15, 1.15): lavender(b, (x, SOIL, .30), (.95, .30), n=9)
    with b.frame((X, 0, 0), (0, math.pi / 2, 0)):  # stones for the households that never came home, a light on each
        for i, x in enumerate((.52, 1.12, 1.78)):
            h = (.52, .62, .48)[i]
            with b.frame((x, SOIL, .82), (-.05 + b.j(.03), b.j(.10), b.j(.04))):
                b.box((0, h / 2, 0), (.38, h, .11), 'ashlar', PALE_STONE, skip=('-y',)); b.turned((0, h, -.055), [(.19, 0), (.19, .11)], 'ashlar', 10, PALE_STONE, (math.pi / 2, 0, 0), caps=True)
                b.box((0, .03, .20), (.40, .10, .26), 'ashlar', TRIM, skip=('-y',)); votive(b, 0, .08, .20)
    # Inside, shelves of small lights beside the way in: one for every name in Elowen's book.
    with b.frame((0, 0, Z - IN), (0, math.pi, 0)):
        for y in (1.18, 1.54):
            b.box((-1.05, y, .07), (1.12, .045, .13), 'oak', HONEY, skip=('-z',))
            for i in range(7): votive(b, -1.52 + i * .157 + b.j(.015), y + .022, .075 + b.j(.015))
    # A crown of candles over the aisle.
    b.beam((0, CEIL - .02, .45), (0, 3.28, .45), .03, .03, 'iron', chamfer=0, ends=False); b.turned((0, 2.92, .45), [(.50, 0), (.50, .06), (.46, .06), (.46, 0), (.50, 0)], 'iron', 12, smooth=False, caps=False)
    for i in range(4): a = math.tau * i / 4; b.beam((0, 3.30, .45), (math.cos(a) * .48, 2.97, .45 + math.sin(a) * .48), .02, .02, 'iron', chamfer=0, ends=False)
    for i in range(8): a = math.tau * (i + .5) / 8; votive(b, math.cos(a) * .48, 2.98, .45 + math.sin(a) * .48)

def whole():
    b = Build(51)
    for (at, turn, length, openings) in WALLS:
        with b.frame(at, (0, turn, 0)):
            stone_wall(b, length, openings, H, colour=STONE, lining=LIME); front = turn == 0
            for c, w, foot, head in openings:
                if foot and not (front and c == TX): lancet(b, c, w, foot, head)
            if front: rose(b); buttress(b, -X + .20)
            elif at[0]: [buttress(b, x) for x in ((-2.22, 0, 2.22) if at[0] < 0 else (1.10, 2.22))]
            else: [buttress(b, x) for x in (-X + .20, 0, X - .20)]
            b.beam((-X, .62, OUT + .01), (DOOR - 1.2 if front else X if not at[0] else Z, .62, OUT + .01), .10, .10, 'ashlar', TRIM, chamfer=0, ends=False, skip=('-w',)) if not at[0] or at[0] < 0 else None
    for at, turn in (((0, 0, Z), 0), ((0, 0, -Z), math.pi)):
        with b.frame(at, (0, turn, 0)): gable_wall(b, bool(turn))
    for sx in (-1, 1):  # what closes the corners between the walls' faces
        for sz in (-1, 1): b.box((sx * (X + .02), (FOOT + H) / 2, sz * (Z + .02)), (.16, H - FOOT, .16), 'ashlar', TRIM, skip=('-y', '+y'))
    with b.frame((0, 0, Z)): doorway(b)
    roof(b); ceiling(b); tower(b); dressing(b)
    return b

def far():
    """The same outline and colours, none of the carving."""
    b = Build(52)
    for at, turn, length, openings in WALLS:
        with b.frame(at, (0, turn, 0)):
            stone_wall(b, length, [o for o in openings if o[2] == 0], H, True, STONE)
            for c, w, foot, head in openings:
                if foot: z = FRONT_T - Z + .02 if turn == 0 and c == TX else OUT + .02; pane(b, [(c + x, y) for x, y in pointed(w, foot, head, 1)], z, DEEP, 1); y = (foot + head) / 2 - .1; pane(b, [(c, y - .34), (c + .22, y), (c, y + .34), (c - .22, y)], z + .02, RUBY, 1)
            xs = (-X + .2,) if turn == 0 else ((-X + .2, 0, X - .2) if not at[0] else (-2.22, 0, 2.22) if at[0] < 0 else (1.1, 2.22))
            for x in xs: b.box((x, 1.4, OUT + .14), (.38, 3.0, .28), 'stone', STONE, skip=('-z', '-y', '+y'))
    for at, turn in (((0, 0, Z), 0), ((0, 0, -Z), math.pi)):
        with b.frame(at, (0, turn, 0)):
            gable_wall(b, bool(turn), True)
            for s in (-1, 1): m = -RIDGE if turn else RIDGE; b.beam((m, PEAK + .10, -.02), (s * X, roof_y(-s * X if turn else s * X) + .10, -.02), .36, .13, 'ashlar', TRIM, chamfer=0, ends=False)
    with b.frame((RIDGE, 0, 0)):
        for s in (-1, 1):
            y = lambda d: PEAK - fall(s) * d; n = 4
            for r in range(n):
                a, c = (REACH[s] + OVER) * (1 - r / n), (REACH[s] + OVER) * (1 - (r + 1) / n); b.face([(s * a, y(a) + .04, -Z), (s * a, y(a) + .04, Z), (s * c, y(c) + .02, Z), (s * c, y(c) + .02, -Z)], [b.uv('slate', v, h) for v, h in ((0, 0), (4, 0), (4, 1), (0, 1))], SLATE, out=(0, 1, 0))
            b.panel((s * (REACH[s] - .1), y(REACH[s]) - .02, -Z), (0, 0, Z * 2), (s * (OVER + .1), -fall(s) * OVER - .02, 0), 'plank', DARK, (0, -1, 0), cell=9)
        ring = [(math.cos(math.tau * i / 8), math.sin(math.tau * i / 8)) for i in range(8)]
        b.face([(x * RING, ROSE_Y + y * RING, Z + OUT + .02) for x, y in ring], [b.uv('ashlar', x + 1, .5 + y * .4) for x, y in ring], TRIM, out=(0, 0, 1)); pane(b, [(x * ROSE, ROSE_Y + y * ROSE) for x, y in ring], Z + OUT + .04, DEEP, 1); pane(b, [(x * .25, ROSE_Y + y * .25) for x, y in ring], Z + OUT + .06, AMBER, 1)
    with b.frame((0, 0, Z)): doorway(b, True)
    tower(b, True)
    return b

# --- Ruin ----------------------------------------------------------------------------
GRIEF = tint(0xb9b2a4)
HAZE = tint(0x98937f)                # the same stone from across town, laid over plain plaster
HILLS = [((-2.75, .35, 2.75), (-1.55, .12, 2.3), (.62, .22, 2.7)), ((2.8, .5, 3.0), (.4, .5, 1.5), (-2.8, .5, 2.6)), ((2.2, .5, 3.0), (-.4, .4, 1.3)), ((-2.2, .5, 2.7), (.2, .3, 1.3), (2.35, .4, 2.6))]
STUMP = [((TX, 0, FRONT_T - .035), 0, 1.8, lambda x: 3.5 + .75 * x + .35 * math.sin(x * 9)), ((TX + TH - .035, 0, TZ), math.pi / 2, 1.8, lambda x: 4.2 - .95 * x + .30 * math.sin(x * 8 + 1))]

def arch_standing(b, plain=False):
    """The porch outlived the door: both piers and half of the gable."""
    dim = GRIEF
    with b.frame((DOOR, 0, Z)):
        for s in (-1, 1):
            x = s * .985
            for y0, y1, w, d in ((FOOT, .34, .40, .50), (.34, 2.18, .28, .38), (2.18, 2.34, .42, .52)): b.box((x, (y0 + y1) / 2, OUT + d / 2 - .02), (w, y1 - y0, d), 'ashlar', dim, skip=('-y',) if y0 < 0 else ())
        pts = [(-1.20, 2.36), (1.20, 2.36), (1.02, 2.62), (.55, 2.80), (.30, 3.16), (.02, 3.44), (-.12, 3.62)]
        for z, way in ((.40, 1), (OUT, -1)): b.face([(x, y, z) for x, y in pts], [b.uv('stone', x + 1.4, (y - 2.34) / 1.5) for x, y in pts], dim, out=(0, 0, way))
        for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]): b.face([(x0, y0, OUT), (x1, y1, OUT), (x1, y1, .40), (x0, y0, .40)], [b.uv('stone', v, h) for v, h in ((0, .1), (.4, .1), (.4, .3), (0, .3))], dim, out=('from', (0, 2.7, .2)))
        if not plain: beam_box(b, (-.10, 3.70, .42), (-1.30, 2.30, .42), .17, .16, dim); b.box((0, -.03, .24), (1.66, .19, .62), 'ashlar', dim, skip=('-y', '-z'))

def stump(b, plain=False):
    """Two walls of the tower, torn open toward the nave."""
    for at, turn, length, height in STUMP:
        with b.frame(at, (0, turn, 0)):
            if plain: broken_far(b, length, [], height, skin=('plaster', HAZE))
            else: broken(b, length, [], height, lambda x: 0, courses=True)
    y = STAGE
    if not plain:
        b.box((TX + .45, STAGE, FRONT_T + .02), (.95, .13, .13), 'ashlar', GRIEF); b.box((TX + TH + .02, STAGE, TZ + .25), (.13, .13, 1.2), 'ashlar', GRIEF); b.box((TX + TH - .06, 2.0, FRONT_T - .06), (.30, 4.24, .30), 'ashlar', GRIEF, skip=('-y',))
    k = 0 if plain else .02; b.beam((TX + .75, 3.05, 1.2), (TX - .75, 2.86, 2.3), .18, .20, 'oak2', CHAR, chamfer=k)

def lost_spire(b, at, turn, plain=False):
    """The tip of the spire where it came down, hollow, its sun still on it."""
    with b.frame(at, turn):
        n = 8; L = 1.55; R = .56
        for r in range(1 if plain else 4):
            m = 1 if plain else 4; r0, r1, y0, y1 = R * (1 - r / m), R * (1 - (r + 1) / m), L * r / m, L * (r + 1) / m
            for i in range(n):
                if not plain and (r, i) in ((0, 2), (0, 5), (1, 5)): continue
                p = lambda q, a, y: (math.cos(a) * q, y, math.sin(a) * q); a0, a1 = math.tau * (i - .5) / n, math.tau * (i + .5) / n; w = r0 * .77; pts = [p(r0, a0, y0), p(r0, a1, y0), p(r1, a1, y1), p(r1, a0, y1)]; uvs = [b.uv('shingle', i + v, h) for v, h in ((0, 0), (w, 0), (w * .8, 1), (w * .2, 1))]
                if r1 < .01: pts, uvs = pts[:3], uvs[:3]
                out = Vector((math.cos((a0 + a1) / 2), .4, math.sin((a0 + a1) / 2))); b.face(pts, uvs, tint(0x5f7898), out=out)
                if not plain: b.face([q - out * .02 for q in map(Vector, pts)], uvs, SOOT, out=-out)
        if not plain: finial(b, (0, L - .05, 0), 1.1)

def ruin():
    b = Build(64)
    for (at, turn, length, openings), hills in zip(WALLS, HILLS):
        with b.frame(at, (0, turn, 0)): broken(b, length, [o for o in openings if not (turn == 0 and o[0] == TX)], lambda x, k=hills, front=turn == 0: .34 if front and x > TX - TH else bump(x, *k), lambda x: 0, courses=True)
    arch_standing(b); stump(b)
    for x, z, turn in ((-X, -1.15, -math.pi / 2), (-X, 2.22, -math.pi / 2)):  # stubs of the buttresses
        with b.frame((-X, 0, 0), (0, turn, 0)): b.box((z, .55, OUT + .18), (.38, 1.38, .40), 'stone', ASH, skip=('-y', '-z'))
    # The bell lies where it fell, at the foot of its tower.
    bell(b, (TX - .62, .30, FRONT_T + .86), 1.0, (-1.30, .55, 0), tint(0xa89a62))
    lost_spire(b, (X + .62, .32, -1.35), (1.50, .5, .10))
    solid = [b.pieces[0]]; r = b.rng; pieces = []
    def drop(make, name='loose'): pieces.append(b.piece(name)); make()
    for i in range(26):
        side = i % 4; along = r.uniform(-.8, .8); at = {0: (-X + .48 + r.random() * .25, r.uniform(.7, 1.9), along * (Z - .6)), 1: (X - .48 - r.random() * .4, r.uniform(.7, 1.6), along * (Z - .6)), 2: (along * (X - .6), r.uniform(.6, 1.6), -Z + .46 + r.random() * .25), 3: (r.choice((-2.2, 1.9, 2.3)) + b.j(.3), r.uniform(.6, 1.6), Z - .60)}[side]
        drop(lambda: b.stone(at, (r.uniform(.24, .46), r.uniform(.18, .27), r.uniform(.20, .30)), (b.j(1), b.j(3), b.j(1)), GRIEF, .03))
    for i in range(12):
        side = i % 3; at = {0: (X + .42, .9, b.j(1.0) + .6), 1: (-X - .55, .9, b.j(1.9)), 2: (b.j(2.6), .9, -Z - .45)}[side]
        drop(lambda: b.stone(at, (r.uniform(.22, .42), r.uniform(.16, .26), r.uniform(.18, .28)), (b.j(1), b.j(3), b.j(1)), GRIEF, .03))
    for a, c, k in (((2.3, 1.4, -1.7), (2.0, 2.2, .6), .18), ((-2.5, 1.5, -1.6), (-2.1, 1.2, .6), .16), ((-1.7, 1.2, -2.0), (1.3, 1.8, -1.8), .18), ((.2, 2.5, -1.9), (2.4, 2.1, -1.7), .14), ((-X - .5, 1.0, -.6), (-X - .45, 1.4, 1.3), .13)):
        drop(lambda: b.beam(a, c, k, k * 1.05, 'oak2', CHAR, chamfer=.02, taper=.93), 'beam')
    for at, turn in (((2.3, 2.5, -.6), (.2, .3, .3)), ((-2.4, 2.3, -.9), (-.3, .2, .2)), ((.9, 2.2, -1.95), (-.2, 1.4, .1)), ((-X - .75, 1.6, -.4), (.1, .2, -.5))):
        drop(lambda: slab(b, at, turn, tint(0x647f9e), tint(0x36465a), 'slate'), 'slab')
    # Two broken arcs of the rose.
    for at, turn, arcs in (((-2.35, 1.1, .9), (.4, .5, 1.2), 4), ((1.95, 1.2, -1.3), (1.2, .4, .3), 3)):
        def arc():
            with b.frame(at, turn):
                for i in range(arcs):
                    q = [(math.cos(math.tau * k / 16) * rr, math.sin(math.tau * k / 16) * rr) for rr, k in ((RING, i), (RING, i + 1), (ROSE, i + 1), (ROSE, i))]
                    for z, way in ((.08, 1), (-.08, -1)): b.face([(x, y, z) for x, y in q], [b.uv('ashlar', i * .3 + v, h) for v, h in ((0, .1), (.3, .1), (.25, .6), (.05, .6))], GRIEF, out=(0, 0, way))
                    for e, f in ((0, 1), (2, 3)) + (((3, 0),) if i == 0 else ()) + (((1, 2),) if i == arcs - 1 else ()): (x0, y0), (x1, y1) = q[e], q[f]; m = Vector(((x0 + x1) / 2, (y0 + y1) / 2, 0)); core = Vector((math.cos(math.tau * (i + .5) / 16), math.sin(math.tau * (i + .5) / 16), 0)) * (RING + ROSE) / 2; b.face([(x0, y0, -.08), (x1, y1, -.08), (x1, y1, .08), (x0, y0, .08)], [b.uv('ashlar', v, h) for v, h in ((0, .1), (.3, .1), (.3, .5), (0, .5))], GRIEF, out=m - core)
        drop(arc, 'rose')
    # The way in, the middle of the room, the bell and the place the fallen sign lies stay clear.
    clear = [((0, -.1, 0), (W, .2, D)), ((0, 1.5, .1), (3.5, 3, 2.5)), ((DOOR, 1.5, 2.2), (2.0, 3, 2.7)), ((DOOR - 2.15, .6, Z + .5), (1.95, 1.2, .8))]
    settle(pieces, solid, SOIL, clear)
    b.pieces = [p for p in b.pieces if p.faces and (p is solid[0] or grounded(p, clear)) and all(v.y > -.4 and abs(v.x) < 4.6 and abs(v.z) < 4.0 for f in p.faces for v in f[0])]; print('KEPT', len(b.pieces) - 1, 'of', len(pieces), 'fallen pieces')
    return b

def ruin_far():
    b = Build(64)
    for (at, turn, length, openings), hills in zip(WALLS, HILLS):
        with b.frame(at, (0, turn, 0)): broken_far(b, length, [o for o in openings if o[2] == 0], lambda x, k=hills, front=turn == 0: .34 if front and x > TX - TH else bump(x, *k), skin=('plaster', HAZE))
    arch_standing(b, True); stump(b, True); lost_spire(b, (X + .62, .32, -1.35), (1.50, .5, .10), True)
    b.turned((TX - .62, .30, FRONT_T + .86), [(.41, 0), (.26, .4), (0, .66)], 'skin', 5, tint(0x8f8f6c), (-1.30, .55, 0), caps=False)
    for x, z in ((2.2, -.8),): b.turned((x, -.02, z), [(.8, 0), (0, .5)], 'stone', 6, SOOT, caps=False)
    return b

def mended():
    """Laid over the whole church once the town has raised it again: bright slates, clean stone, flags."""
    b = Build(91); bright = tint(0xb9dcff)
    with b.frame((RIDGE, 0, 0)):
        for s, d, z in ((-1, .9, .6), (-1, 1.9, -1.2), (-1, 2.5, 1.5), (1, .7, -.4), (1, 1.3, 1.5), (1, 2.6, -1.4)):
            for q in range(3):
                a = d - q * .26 + .13; c = a - .32; y = lambda v: PEAK - fall(s) * v + .075; z0 = z + (q % 2) * .16; b.face([(s * a, y(a) + .01, z0 - .34), (s * a, y(a) + .01, z0 + .34), (s * c, y(c), z0 + .34), (s * c, y(c), z0 - .34)], [b.uv('slate', u + s * d, v) for u, v in ((0, 0), (.68, 0), (.68, 1), (0, 1))], bright, out=(s * .3, 1, 0))
    for at, turn, spots in (((0, 0, Z), 0, ((-2.62, 2.55, .30, .7), (.62, 1.1, .34, .8))), ((0, 0, -Z), math.pi, ((.95, 1.9, .7, .8),)), ((-X, 0, 0), -math.pi / 2, ((-.55, 2.2, .5, .8), (1.72, 1.7, .4, .6))), ((X, 0, 0), math.pi / 2, ((1.10, 2.95, .5, .3),)), ((TX, 0, FRONT_T - OUT), 0, ((-.55, 2.3, .4, .8), (.5, 4.6, .4, .8)))):
        with b.frame(at, (0, turn, 0)):
            for x, y, w, h in spots:
                n = max(2, round(h / .26))
                for i in range(n): k = w * b.rng.uniform(.8, 1.); b.stone((x + b.j(.05), y + (i - (n - 1) / 2) * .262, OUT + .005), (k, .245, .05), colour=tint(0xffffff), rough=.006, course=1)
    flags = [tint(v) for v in (0xd2573f, 0xf2c14e, 0x4f9276, 0x5b86b5, 0xf4ead0, 0x9a5c93)]
    pennants(b, (TX - TH, BELFRY - .1, FRONT_T + .05), (-X + .1, H + .15, Z + .36), 12, flags, .55); pennants(b, (TX + TH, BELFRY - .1, FRONT_T - .1), (X + .30, H - .1, -Z + .1), 10, flags[3:] + flags[:3], .5)
    return b

only = os.environ.get('ONLY', 'whole,far,ruin,ruin-far,mended').split(',')
char = lambda p, n: burnt(p, n, 1.8, 7.5)
make = {'whole': (whole, 56, 1.5, weather), 'far': (far, 40, 1.8, weather), 'ruin': (ruin, 56, 1.4, char), 'ruin-far': (ruin_far, 40, 1.6, char), 'mended': (mended, 24, .6, None)}
built = {name: make[name][0]() for name in make if name in only}
export('church', [mesh_of(name, b, *make[name][1:]) for name, b in built.items()])
