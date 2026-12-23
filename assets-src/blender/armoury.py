"""Builds the Elaris Armoury, Garrick's strong-house: thick battered walls, buttresses and
battlements, with a turret that wears a knight's helm. An empty suit of armour keeps the door
and the town's shields hang where a customer can try their weight. Parts as in market.py.

    blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/armoury.py -- tmp/armoury
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *

bpy.ops.wm.read_factory_settings(use_empty=True)
W, D, H = 6.1, 4.9, 3.188          # shell width and depth, wall height
X, Z = W / 2, D / 2
DOOR = -.5                         # the doorway's centre
SILL, HEAD = 1.06, 2.26            # windows
EDGE, WALK, CROWN = OUT + .20, 3.80, 4.22  # the parapet: how far it leans out, its gaps and its teeth
HELM = (0, 5.10, .42)              # where the great helm sits, at its chin
STONE, TRIM = tint(0xe9eef2), tint(0xe6ebf0)
STEEL, DULL, BLACK, GOLD = tint(0xc9d6e0), tint(0x93a2ae), tint(0x24262a), tint(0xffd98a)
BLUE, RED, CREAM, GREEN = tint(0x4f86b0), tint(0xc8463a), tint(0xf6ecd6), tint(0x5f9468)
PLUME, BOARD = tint(0xff5c4a), tint(0x5b88ab)
FRONT = [(DOOR, HALF * 2, 0, TALL), (1.52, 1.12, SILL, HEAD)]
BACK = [(-1.35, .95, SILL, HEAD)]
EAST = [(-1.10, .90, SILL, HEAD)]  # racks of armour take the backs of both side walls
WEST = [(1.10, .90, SILL, HEAD)]
WALLS = [((0, 0, Z), 0, W, FRONT), ((0, 0, -Z), math.pi, W, BACK), ((X, 0, 0), math.pi / 2, D, EAST), ((-X, 0, 0), -math.pi / 2, D, WEST)]

def quad(b, pts, strip, colour, out, spots=((0, 0), (1, 0), (1, 1), (0, 1)), smooth=False): b.face(pts, [b.uv(strip, u, v) for u, v in spots], colour, smooth, out)

# --- The helm ----------------------------------------------------------------
SKULL = [(1.30, .0), (1.22, .42), (1.25, .80), (1.25, 1.06), (1.19, 1.45), (1.00, 1.84), (.64, 2.13), (0, 2.27)]
def on_helm(a, r, y):
    """A point of the helm: a little narrow, long front to back, its chin thrust forward."""
    return (math.sin(a) * r * .95, y, math.cos(a) * r * 1.05 + max(0, math.cos(a)) * max(0, 1.1 - y) * .13)

def helm(b, at, turn=(0, 0, 0), k=1., n=20, lit=True, hollow=False, steel=STEEL, trim=WHITE, gorget=2, crest=PLUME, torn=0., holes=True, plain=False):
    """A great helm facing +z. Eye slits lie either side of a brass nasal."""
    with b.frame(at, turn):
        b.stack[-1] = b.stack[-1] @ Matrix.Scale(k, 4); step = math.tau / n; half = step / 2; eyes = range(1, 2 if plain else max(2, round(n / 8)) + 1); sunk = .03 if plain else .16
        for row, ((r0, y0), (r1, y1)) in enumerate(zip(SKULL, SKULL[1:])):
            for i in range(n):
                a, c = i * step - half, i * step + half; s = i if i <= n / 2 else i - n; mid = i * step; out = (math.sin(mid), .35 if row > 3 else 0, math.cos(mid)); u = i * .31
                if row == 2 and abs(s) in eyes:
                    glow = lambda r: [on_helm(a, r, y0), on_helm(c, r, y0), on_helm(c, r, y1), on_helm(a, r, y1)]
                    quad(b, glow(r0 - sunk), 'lamp' if lit else 'iron', WHITE if lit else BLACK, out, ((u, .2), (u + .3, .2), (u + .3, .8), (u, .8)))
                    for e, last in () if plain else ((a, 1 if s > 0 else max(eyes)), (c, max(eyes) if s > 0 else 1)):
                        if abs(s) == last: quad(b, [on_helm(e, r0, y0), on_helm(e, r0 - .16, y0), on_helm(e, r0 - .16, y1), on_helm(e, r0, y1)], 'iron', BLACK, (math.cos(e) * (1 if e == a else -1), 0, -math.sin(e) * (1 if e == a else -1)))
                    if not plain:
                        for y, way in ((y0, 1), (y1, -1)): quad(b, [on_helm(a, r0, y), on_helm(c, r0, y), on_helm(c, r0 - .16, y), on_helm(a, r0 - .16, y)], 'skin', DULL, (0, way, 0))
                    continue
                pts = [on_helm(a, r0, y0), on_helm(c, r0, y0), on_helm(c, r1, y1), on_helm(a, r1, y1)]; uvs = [b.uv('skin', u + v, h) for v, h in ((0, .1), (.31, .1), (.31, .9), (0, .9))]
                if r1 == 0: pts, uvs = pts[:3], uvs[:3]
                b.face(pts, uvs, tuple(v * (1 if row > 2 else .90) for v in steel), True, out)
        def band(r0, y0, r1, y1, colour, strip='brass', way=0., spread=range(n)):
            for i in spread: a, c = i * step - half, i * step + half; quad(b, [on_helm(a, r0, y0), on_helm(c, r0, y0), on_helm(c, r1, y1), on_helm(a, r1, y1)], strip, colour, (math.sin(i * step), way, math.cos(i * step)), ((i * .3, .15), (i * .3 + .3, .15), (i * .3 + .3, .85), (i * .3, .85)), True)
        band(1.29, 1.04, 1.27, 1.20, trim)
        if not plain: band(1.27, 1.20, 1.22, 1.20, trim, way=9); band(1.34, -.02, 1.27, .12, trim)
        # The nasal, from chin to crest.
        line = [(1.36, -.03), (1.28, .42), (1.31, .80), (1.31, 1.06), (1.25, 1.45)]; w = .13
        for (r0, y0), (r1, y1) in zip(line, line[1:]):
            p, q = on_helm(0, r0, y0), on_helm(0, r1, y1); quad(b, [(-w, y0, p[2]), (w, y0, p[2]), (w, y1, q[2]), (-w, y1, q[2])], 'brass', trim, (0, 0, 1), ((y0, .1), (y0, .9), (y1, .9), (y1, .1)))
            if not plain:
                for s in (-1, 1): quad(b, [(s * w, y0, p[2]), (s * w, y0, p[2] - .16), (s * w, y1, q[2] - .16), (s * w, y1, q[2])], 'brass', trim, (s, 0, 0), ((y0, .1), (y0, .4), (y1, .4), (y1, .1)))
        if holes:  # breath holes
            for s in (-1, 1):
                for row, y in enumerate((.60, .40, .20)):
                    for i in range(3 - row): a = s * (.36 + i * .22 + row * .08); e = .035; r = 1.275 + (.05 if y < .3 else .0) ; quad(b, [on_helm(a - e, r, y), on_helm(a, r, y - .06), on_helm(a + e, r, y), on_helm(a, r, y + .06)], 'iron', BLACK, (math.sin(a), 0, math.cos(a)))
            for i in range(-6, 7):
                if i: a = i * .25; b.turned(on_helm(a, 1.29, 1.12), [(.035, 0), (0, .035)], 'brass', 4, GOLD, (math.pi / 2, a, 0), caps=False)
        for i in range(gorget):
            r, y = 1.32 + .13 * i, -.02 - .25 * i; band(r + .15, y - .30, r, y, tuple(v * (.86 - .10 * i) for v in steel), 'skin', .5)
        if hollow:  # nothing inside but the dark
            ring = [on_helm(i * step - half, 1.24, .22) for i in range(n)]; b.face(ring, [b.uv('iron', p[0], .5) for p in ring], BLACK, out=(0, -1, 0))
        if hollow and gorget and not plain:
            for i in range(n): a, c = i * step - half, i * step + half; quad(b, [on_helm(a, 1.46, -.32), on_helm(c, 1.46, -.32), on_helm(c, 1.24, .22), on_helm(a, 1.24, .22)], 'iron', DULL, (-math.sin(i * step), -.3, -math.cos(i * step)))
        elif gorget and not hollow: r, y = 1.32 + .13 * gorget + .02, -.07 - .25 * gorget; band(r, y, 1.10, y + .06, tint(0x7d8a95), 'skin', -9)
        if crest:  # a brush of red horsehair, thickest over the crown and falling behind
            m = 4 if plain else 6 if n < 12 else 11; path = []
            for i in range(m + 1):
                t = i / m; a = math.radians(48 + 168 * t); base = Vector((0, 1.05 + math.sin(a) * 1.12, math.cos(a) * 1.16)); tall = (.24 + .62 * math.sin(math.pi * min(1, t * .85 + .10)) ** .8) * (1 - torn * (.5 + .5 * math.sin(i * 2.7))); lean = Vector((0, math.sin(a), math.cos(a) - .22 * t)); path.append((base, base + lean.normalized() * tall, .11, .05))
            for i, ((p0, p1, w0, w1), (q0, q1, v0, v1)) in enumerate(zip(path, path[1:])):
                for s in (-1, 1): quad(b, [p0 + Vector((s * w0, 0, 0)), q0 + Vector((s * v0, 0, 0)), q1 + Vector((s * v1, 0, 0)), p1 + Vector((s * w1, 0, 0))], 'thatch', crest, (s, 0, 0), ((i * .4, .95), (i * .4 + .4, .95), (i * .4 + .4, .16), (i * .4, .16)))
                quad(b, [p1 + Vector((-w1, 0, 0)), p1 + Vector((w1, 0, 0)), q1 + Vector((v1, 0, 0)), q1 + Vector((-v1, 0, 0))], 'thatch', crest, p1 - p0, ((i * .4, .3), (i * .4, .5), (i * .4 + .4, .5), (i * .4 + .4, .3)))
            for p, way in ((path[0], 1), (path[-1], -1)): p0, p1, w0, w1 = p; quad(b, [p0 + Vector((-w0, 0, 0)), p0 + Vector((w0, 0, 0)), p1 + Vector((w1, 0, 0)), p1 + Vector((-w1, 0, 0))], 'thatch', crest, (0, -.5, way), ((0, .9), (.2, .9), (.2, .3), (0, .3)))

def turret(b, plain=False):
    x, y, z = HELM; b.turned((x, 0, z), [(1.12, 3.5), (1.12, y - .45 if not plain else y + .12)], 'stone', 6 if plain else 14, STONE, caps=False); helm(b, HELM, n=10 if plain else 24, holes=not plain, plain=plain, gorget=0 if plain else 2)

# --- Shields and arms --------------------------------------------------------
KINDS = {'heater': [(-.5, .5), (0, .54), (.5, .5), (.5, .05), (.34, -.30), (0, -.60), (-.34, -.30), (-.5, .05)],
         'round': [(.5 * math.cos(math.tau * i / 12), .5 * math.sin(math.tau * i / 12)) for i in range(12)],
         'kite': [(-.42, .36), (-.22, .52), (.22, .52), (.42, .36), (.36, .02), (0, -.62), (-.36, .02)]}
def shield(b, at, kind, w, h, paints, turn=(0, 0, 0), rim=WHITE, cross=False, plain=False, deep=.10):
    """Boards bowed over a boss; `paints` alternate by quarter."""
    ring = [(x * w, y * h) for x, y in KINDS[kind]]; spin = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(ring, ring[1:] + ring[:1])); ring = ring if spin > 0 else ring[::-1]; d = deep * w
    with b.frame(at, turn):
        for p, q in zip(ring, ring[1:] + ring[:1]):
            m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); paint = paints[(m[0] > 1e-6) ^ (m[1] > 0)]
            b.face([(0, 0, d), (*p, .02), (*q, .02)], [b.uv('plank', 1 + v[1], .5 + v[0] * .6) for v in ((0, 0), p, q)], paint, out=(0, 0, 1))
            if not plain:
                e = 1 + .07 / max(w, .6); o = [(v[0] * e, v[1] * e) for v in (p, q)]; quad(b, [(*p, .045), (*q, .045), (*o[1], .035), (*o[0], .035)], 'brass', rim, (0, 0, 1), ((0, .2), (.3, .2), (.3, .8), (0, .8))); quad(b, [(*o[0], .035), (*o[1], .035), (*o[1], -.03), (*o[0], -.03)], 'brass', rim, (q[1] - p[1], p[0] - q[0], 0))
        if cross:
            t = .055 * w
            for y in (.5 * h, -.56 * h): quad(b, [(-t, 0, d + .015), (t, 0, d + .015), (t * .8, y, .045), (-t * .8, y, .045)], 'brass', rim, (0, 0, 1), ((0, .1), (0, .9), (.5, .9), (.5, .1)))
            for x in (-.48 * w, .48 * w): quad(b, [(0, -t, d + .015), (0, t, d + .015), (x, t * .8, .045), (x, -t * .8, .045)], 'brass', rim, (0, 0, 1), ((0, .1), (0, .9), (.5, .9), (.5, .1)))
        if not plain: b.turned((0, 0, d - .01), [(.15 * w, 0), (.11 * w, .07 * w), (0, .10 * w)], 'skin', 8, STEEL, (math.pi / 2, 0, 0), caps=False)

def halberd(b, at, long, turn=(0, 0, 0), s=1, colour=STEEL):
    with b.frame(at, turn):
        b.beam((0, 0, 0), (0, long, 0), .045, .045, 'oak', HONEY, chamfer=0); y = long - .12
        for way in (1, -1):
            blade = [(0, y + .02), (s * .10, y + .02), (s * .27, y + .17), (s * .31, y - .06), (s * .25, y - .27), (s * .10, y - .12), (0, y - .12)]; b.face([(px, py, way * .014) for px, py in blade], [b.uv('skin', px, .5) for px, _ in blade], colour, out=(0, 0, way))
            hook = [(0, y), (-s * .20, y - .10), (0, y - .10)]; b.face([(px, py, way * .014) for px, py in hook], [b.uv('skin', px, .5) for px, _ in hook], colour, out=(0, 0, way))
        b.turned((0, long, 0), [(.035, 0), (.045, .08), (0, .34)], 'skin', 4, colour, caps=False)

def suit(b, at, turn=(0, 0, 0)):
    """An empty suit of armour, standing as if someone were in it."""
    with b.frame(at, turn):
        def lathe(p, profile, sides, squash=1., paint=STEEL, strip='skin', lean=(0, 0, 0)):
            with b.frame(p, lean): b.stack[-1] = b.stack[-1] @ Matrix.Diagonal((1, 1, squash, 1)); b.turned((0, 0, 0), profile, strip, sides, paint, caps=False)
        for s in (-1, 1):
            b.box((s * .12, .05, .06), (.12, .10, .27), 'skin', DULL, skip=('-y',)); lathe((s * .12, 0, 0), [(.065, .06), (.088, .27), (.062, .44)], 7); lathe((s * .12, .47, .01), [(.07, -.05), (.10, 0), (.07, .05)], 6, 1, WHITE, 'brass'); lathe((s * .12, 0, 0), [(.075, .50), (.115, .80)], 7, 1, DULL)
            lathe((s * .275, 1.37, 0), [(.155, -.09), (.145, .03), (.08, .10), (0, .12)], 8, .95, lean=(0, 0, s * -.28)); lathe((s * .29, 1.36, 0), [(.165, -.10), (.158, -.07)], 8, .95, WHITE, 'brass', (0, 0, s * -.28))
        for p, q, w in (((-.31, 1.30, 0), (-.36, 1.06, .02), .105), ((-.36, 1.06, .02), (-.35, 1.10, .24), .09), ((.31, 1.30, 0), (.36, 1.04, .02), .105), ((.36, 1.04, .02), (.26, .86, .17), .09)): b.beam(p, q, w, w, 'skin', DULL, chamfer=.03)
        for x, y, z in ((-.35, 1.11, .27), (.24, .84, .19)): b.box((x, y, z), (.11, .11, .12), 'skin', STEEL)
        lathe((0, 0, 0), [(.25, .68), (.235, .80), (.18, .95)], 10, .78, DULL); lathe((0, 0, 0), [(.175, .93), (.245, 1.16), (.24, 1.34), (.13, 1.47)], 12, .80); lathe((0, 0, 0), [(.188, .93), (.188, .975)], 10, .82, WHITE, 'brass')
        for s, x0, x1 in ((-1, -.15, 0), (1, 0, .15)):
            rows = [(1.38, .165), (1.14, .222), (.94, .180), (.60, .250)]; paint = BLUE if s < 0 else CREAM
            for (y0, z0), (y1, z1) in zip(rows, rows[1:]): quad(b, [(x0, y1, z1 + (0 if s < 0 else .012)), (x1, y1, z1 + (.012 if s < 0 else 0)), (x1, y0, z0 + (.012 if s < 0 else 0)), (x0, y0, z0 + (0 if s < 0 else .012))], 'cloth', paint, (0, 0, 1), ((0, .2), (.15, .2), (.15, .8), (0, .8)), True)
        helm(b, (0, 1.485, .01), k=.128, n=10, lit=False, gorget=1, holes=False)
        halberd(b, (-.37, .0, .30), 1.95, s=-1)

# --- Stone -------------------------------------------------------------------
def buttress(b, x0, x1, plain=False, top=1., colour=STONE, cap=TRIM):
    """Two stages of masonry, each shedding rain on a sloping cap."""
    steps = [(FOOT, .50), (1.02, .50), (1.30, .30), (2.38, .30), (2.74, OUT)]; steps = steps if top >= 1 else [(FOOT, .50), (1.02, .50), (1.30, .30), (top_of(top), .30)]
    for (y0, z0), (y1, z1) in zip(steps, steps[1:]):
        flat = z0 == z1
        if flat: masonry(b, x0, x1, y0, y1, z0, x0, 3 if plain else .85, colour)
        else: quad(b, [(x0 - .03, y0, z0 + .03), (x1 + .03, y0, z0 + .03), (x1 + .03, y1, z1), (x0 - .03, y1, z1)], 'ashlar', cap, (0, .5, 1), ((0, .1), (.6, .1), (.6, .9), (0, .9)))
        if not flat and not plain: quad(b, [(x0 - .03, y0 - .06, z0 + .03), (x1 + .03, y0 - .06, z0 + .03), (x1 + .03, y0, z0 + .03), (x0 - .03, y0, z0 + .03)], 'ashlar', cap, (0, 0, 1), ((0, .4), (.6, .4), (.6, .5), (0, .5)))
        for x, way in ((x0, -1), (x1, 1)):
            cuts = sorted({y0, y1} | {v for v in (FOOT + .83, FOOT + 1.66, FOOT + 2.49) if y0 < v < y1})
            for low, high in zip(cuts, cuts[1:]):
                at = lambda y: z0 + (z1 - z0) * (y - y0) / (y1 - y0); base = FOOT + math.floor((low - FOOT) / .83 + 1e-6) * .83; quad(b, [(x, low, OUT - .02), (x, low, at(low)), (x, high, at(high)), (x, high, OUT - .02)], 'stone', colour, (way, 0, 0), ((.2, (low - base) / .83), (.6, (low - base) / .83), (.6, (high - base) / .83), (.2, (high - base) / .83)))
def pier(b, x0, x1, top=2.7, colour=STONE):
    """A buttress from across town: its stages run into one slope."""
    grey = tuple(v * .47 for v in colour); quad(b, [(x0, FOOT, .5), (x1, FOOT, .5), (x1, 1.1, .48), (x0, 1.1, .48)], 'stone', colour, (0, 0, 1), ((0, 0), (.5, 0), (.5, 1), (0, 1))); quad(b, [(x0, 1.1, .48), (x1, 1.1, .48), (x1, top, .16), (x0, top, .16)], 'skin', grey, (0, .3, 1))
    x, way = (x1, 1) if x0 < 0 else (x0, -1); b.face([(x, FOOT, OUT), (x, FOOT, .5), (x, 1.1, .48), (x, top, .16), (x, top, OUT)], [b.uv('skin', u, .5) for u in range(5)], grey, out=(way, 0, 0))

def top_of(k): return 1.30 + 1.08 * k

def batter(b, length, openings):
    """The foot of the wall splays out, and a string course caps the splay."""
    half = length / 2 - .4; cuts = [-half] + [v for c, w, foot, _ in openings if not foot for v in (c - w / 2 - .20, c + w / 2 + .20)] + [half]
    for a, c in zip(cuts[::2], cuts[1::2]):
        n = max(1, round((c - a) / 1.)); y = .66
        for i in range(n): p, q = a + (c - a) * i / n, a + (c - a) * (i + 1) / n; quad(b, [(p, FOOT, OUT + .17), (q, FOOT, OUT + .17), (q, y, OUT + .02), (p, y, OUT + .02)], 'stone', STONE, (0, .2, 1), ((p, 0), (q, 0), (q, .97), (p, .97)))
        b.box(((a + c) / 2, y + .03, OUT + .02), (c - a, .09, .10), 'ashlar', TRIM, skip=('-z', '-x', '+x')); [quad(b, [(x, FOOT, OUT), (x, FOOT, OUT + .17), (x, y, OUT + .02), (x, y, OUT)], 'stone', STONE, (s, 0, 0)) for x, s in ((a, -1), (c, 1))]

def loop(b, x, y=1.80):
    """A blind arrow loop in a dressed frame."""
    b.box((x, y, OUT + .01), (.40, 1.12, .07), 'ashlar', TRIM, skip=('-z',))
    for w, h, dy in ((.075, .86, 0), (.24, .075, .10)): quad(b, [(x - w / 2, y + dy - h / 2, OUT + .05), (x + w / 2, y + dy - h / 2, OUT + .05), (x + w / 2, y + dy + h / 2, OUT + .05), (x - w / 2, y + dy + h / 2, OUT + .05)], 'iron', BLACK, (0, 0, 1))

def teeth(length, corners): half = length / 2 + EDGE; n = round((half * 2 - .62) / 1.); xs = [-half + .31 + (half * 2 - .62) * i / n for i in range(n + 1)]; return xs if corners else xs[1:-1]

def parapet(b, length, front, corners, plain=False):
    half = length / 2 + EDGE; back = EDGE - .30
    b.panel((-half, 3.40 if not plain else 3.2, EDGE), (half * 2, 0, 0), (0, WALK - (3.40 if not plain else 3.2), 0), 'ashlar', TRIM, cell=1.1 if not plain else 9); b.panel((-half, WALK, back), (half * 2, 0, 0), (0, 0, .30), 'ashlar', TRIM, (0, 1, 0), cell=9)
    b.panel((-half, 3.2 if plain else 3.292, OUT - .02), (half * 2, 0, 0), (0, 0, EDGE - OUT + .02), 'ashlar', tint(0x9a9a94), (0, -1, 0), cell=1.1 if not plain else 9)
    if not plain:
        b.panel((half, 3.5, back), (-half * 2, 0, 0), (0, WALK - 3.5, 0), 'ashlar', TRIM, (0, 0, -1), cell=9); b.box((0, 3.345, EDGE - .06), (half * 2 + .08, .11, .20), 'ashlar', TRIM, skip=('-z', '-x', '+x'))
        n = round(length / .47)
        for i in range(n):  # corbels
            x = -length / 2 + length * (i + .5) / n; b.box((x, 3.16, OUT + .07), (.17, .27, .16), 'ashlar', TRIM, skip=('-z', '+y')) if not front or abs(x - DOOR) > .62 else None
    for x in teeth(length, corners):
        if front and abs(x - DOOR) < .7: continue
        b.box((x, (WALK + CROWN) / 2, EDGE - .15), (.62, CROWN - WALK, .30), 'ashlar', TRIM, skip=('-y',) if not plain else ('-y', '+y', '-z'))
        if not plain: b.box((x, CROWN + .035, EDGE - .15), (.70, .08, .39), 'ashlar', CREAM)

def crest(b, plain=False):
    """The town's shield over the door, on a taller tooth, before two crossed halberds."""
    z = EDGE - .15; b.box((DOOR, (WALK + 4.66) / 2, z), (1.52, 4.66 - WALK, .34), 'ashlar', TRIM, skip=('-y',))
    if not plain:
        b.box((DOOR, 4.71, z), (1.64, .10, .46), 'ashlar', CREAM); b.box((DOOR, 4.83, z), (.74, .16, .34), 'ashlar', TRIM, skip=('-y',)); b.box((DOOR, 4.94, z), (.84, .08, .44), 'ashlar', CREAM)
        for s in (-1, 1): halberd(b, (DOOR - s * .98, 3.02, EDGE + .06 + (.03 if s > 0 else 0)), 2.75, (0, 0, -s * .74), s)
    shield(b, (DOOR, 3.90, EDGE + .10), 'heater', 1.12, 1.36, (BLUE, CREAM), cross=not plain, plain=plain)

def hung(b, length, side):
    """Every company that ever armed here left its shield on the battlements."""
    looks = [('round', RED, CREAM), ('heater', GREEN, GOLD), ('round', BLUE, GOLD), ('heater', RED, GOLD), ('kite', CREAM, BLUE), ('round', GREEN, CREAM), ('heater', BLUE, CREAM)]
    for i, x in enumerate(x for x in teeth(length, side == 0) if side or abs(x - DOOR) >= .7):
        if side == 0 and i in (0, 4): brazier(b, x)
        kind, one, two = looks[(i * 2 + side) % 7]; shield(b, (x, 3.86 + b.j(.02), EDGE + .02), kind, .54, .56, (one, two), (0, 0, b.j(.06)), (WHITE, STEEL)[i % 2])

def brazier(b, x):
    """A fire basket on a corner tooth, to light the walk after dark."""
    with b.frame((x, CROWN + .07, EDGE - .15)):
        for i in range(3): a = math.tau * i / 3; b.beam((math.cos(a) * .15, 0, math.sin(a) * .15), (math.cos(a) * .04, .20, math.sin(a) * .04), .03, .03, 'iron', chamfer=0, ends=False)
        b.turned((0, 0, 0), [(.05, .18), (.19, .26), (.22, .42)], 'iron', 8, DULL, caps=False); b.turned((0, 0, 0), [(.20, .38), (.15, .52), (.02, .86)], 'lamp', 7, caps=False); [b.turned((x, .40, z), [(.07, 0), (.075, .12), (0, .34)], 'lamp', 5, GOLD, (0, 0, -x * 2), caps=False) for x, z in ((-.12, .08), (.13, .03), (.0, -.13))]
        for i in range(8): a = math.tau * (i + .5) / 8; b.beam((math.cos(a) * .20, .38, math.sin(a) * .20), (math.cos(a) * .23, .54, math.sin(a) * .23), .025, .025, 'iron', chamfer=0, ends=False)

def flask(b, x, y, z, k, paint):
    b.turned((x, y, z), [(.06 * k, 0), (.085 * k, .05 * k), (.07 * k, .12 * k), (.028 * k, .16 * k), (.028 * k, .21 * k)], 'skin', 7, paint, caps=False); b.turned((x, y + .20 * k, z), [(.034 * k, 0), (.028 * k, .05 * k)], 'end', 5, HONEY)

def deck(b, plain=False):
    x, z = X + EDGE - .3, Z + EDGE - .3
    for pts, out in (([(-x, 3.5, z), (x, 3.5, z), (1, 3.72, 1.2), (-1, 3.72, 1.2)], (0, 1, .2)), ([(x, 3.5, -z), (-x, 3.5, -z), (-1, 3.72, -.5), (1, 3.72, -.5)], (0, 1, -.2)), ([(x, 3.5, z), (x, 3.5, -z), (1, 3.72, -.5), (1, 3.72, 1.2)], (.2, 1, 0)), ([(-x, 3.5, -z), (-x, 3.5, z), (-1, 3.72, 1.2), (-1, 3.72, -.5)], (-.2, 1, 0))):
        quad(b, pts, 'sheet', DULL, out, ((0, 0), (5, 0), (4, 1), (1, 1)))

def flag(b, plain=False):
    x, z = 2.62, -2.0; b.turned((x, 0, z), [(.05, 3.5), (.032, 7.35)], 'oak', 5, HONEY, caps=False)
    rows = 6 if not plain else 1; at = lambda t: x + .05 + 1.62 * t; wave = lambda t: z + math.sin(t * 5.2) * .16 * (.3 + t); drop = lambda t: -.16 * t * t
    if not plain: b.turned((x, 7.35, z), [(.04, 0), (.085, .08), (0, .20)], 'brass', 6, GOLD, caps=False)
    for i in range(rows):
        t, u = i / rows, (i + 1) / rows
        for y0, y1, paint in ((6.42, 6.55, GOLD), (6.55, 7.10, BLUE), (7.10, 7.23, GOLD)):
            pts = [(at(t), y0 + drop(t), wave(t)), (at(u), y0 + drop(u), wave(u)), (at(u), y1 + drop(u), wave(u)), (at(t), y1 + drop(t), wave(t))]
            for way in (1, -1): quad(b, [(px, py, pz + way * .006) for px, py, pz in pts], 'cloth', tuple(v * (1 if way > 0 else .8) for v in paint), (0, 0, way), ((t, .1), (u, .1), (u, .9), (t, .9)), True)

# --- Street and yard ----------------------------------------------------------
def niche(b, x, plain=False):
    """Where the empty suit stands: a shallow arched recess."""
    w, top = .43, 1.78; masonry(b, x - w, x + w, FOOT, top + .34, OUT + .012, .3, 3, tint(0x6d767e))
    for s in (-1, 1): b.box((x + s * (w + .04), top / 2, OUT + .06), (.15, top + .2, .20), 'ashlar', TRIM, skip=('-y', '-z'))
    if plain: return
    n = 7
    for i in range(n): a = math.pi * (i + .5) / n; b.stone((x + math.cos(a) * (w + .05), top + .02 + math.sin(a) * .36, OUT + .07), (.21, .20, .22), (0, 0, a - math.pi / 2), TRIM, .005, i % 3)
    b.box((x, .02, .27), (.94, .20, .46), 'ashlar', CREAM, skip=('-y', '-z'))

def target(b, at, turn):
    """A straw butt with its painted rings, and the morning's arrows."""
    with b.frame(at, turn):
        b.turned((0, 0, 0), [(.56, -.09), (.60, 0), (.56, .09)], 'thatch', 14, HONEY, (math.pi / 2, 0, 0), caps=False)
        for i, (r, paint) in enumerate(((.56, CREAM), (.43, BLUE), (.29, RED), (.14, GOLD))): z = .092 + i * .004; ring = [(math.cos(math.tau * k / 12) * r, math.sin(math.tau * k / 12) * r, z) for k in range(12)]; b.face(ring, [b.uv('cloth', p[0], .5 + p[1] * .7) for p in ring], paint, out=(0, 0, 1))
        for x, y, a in ((.05, .06, .1), (-.20, .16, -.12), (.24, -.22, .16)):
            b.beam((x, y, .08), (x + a, y + .12, .58), .016, .016, 'oak', HONEY, chamfer=0, ends=False); b.box((x + a * .92, y + .11, .54), (.055, .055, .11), 'cloth', RED)
        for s in (-1, 1): b.beam((s * .42, -.96, .18), (s * .20, .74, -.12), .07, .07, chamfer=0, ends=False)

def rail(b, x0, x1):
    """Shields to try, along the foot of the window."""
    for x in (x0 + .06, x1 - .06): b.beam((x, SOIL, .40), (x, .60, .34), .08, .09, chamfer=0)
    b.beam((x0, .52, .36), (x1, .52, .36), .07, .09, 'oak', HONEY); b.beam((x0, .02, .56), (x1, .02, .56), .13, .09, 'oak', HONEY)
    for i, (kind, w, h, paints) in enumerate((('round', .60, .60, (GREEN, CREAM)), ('heater', .54, .66, (RED, CREAM)), ('kite', .56, .72, (BLUE, GOLD)))): shield(b, (x0 + .32 + i * (x1 - x0 - .64) / 2, .43 + (.0, .02, .08)[i], .49), kind, w, h, paints, (-.20, 0, b.j(.04)), rim=(WHITE, STEEL, WHITE)[i])

def dressing(b):
    with b.frame((0, 0, Z)):
        niche(b, -2.06); suit(b, (-2.06, .12, .27)); rail(b, .70, 2.42)
        with b.frame((0, 0, .17)): lamp(b, (DOOR + .85, 1.72, .22))
        for i, k in enumerate((1.1, .9, 1.2)): flask(b, 1.16 + i * .2, SILL + .015, .10, k, tint((0xe04a48, 0xd23a4a, 0xf0685a)[i]))  # health potions
        for s in (-1, 1): shutter(b, 1.52 + s * .60, SILL, HEAD, .32, s, .16, BOARD)
    with b.frame((X, 0, 0), (0, math.pi / 2, 0)):
        loop(b, .15); loop(b, 1.30); target(b, (.72, .92, .52), (-.17, .08, 0))
    with b.frame((-X, 0, 0), (0, -math.pi / 2, 0)):
        loop(b, -.15); loop(b, -1.30); b.box((-.72, .42, .30), (1.25, .07, .22), 'oak', HONEY); b.box((-.72, 1.18, .14), (1.25, .08, .12), 'oak', HONEY)  # pikes in a rack
        for s in (-1, 1): b.beam((-.72 + s * .56, SOIL, .30), (-.72 + s * .56, 1.24, .15), .08, .09, chamfer=0)
        for i in range(4): x = -1.14 + i * .28; b.beam((x, SOIL, .42), (x + b.j(.03), 2.12 + b.j(.10), .13), .04, .04, 'oak', HONEY, chamfer=0, ends=False); b.turned((x, 2.10, .13), [(.03, 0), (.05, .08), (0, .36)], 'skin', 4, STEEL, (-.13, 0, 0), caps=False)
    with b.frame((0, 0, -Z), (0, math.pi, 0)):
        loop(b, .95); loop(b, 2.0); crate(b, (1.45, SOIL, .46), (.74, .46, .50)); crate(b, (1.50, .38, .44), (.58, .38, .42), (0, .22, 0)); barrel(b, (.62, SOIL, .40), .27, .72); barrel(b, (-.05, SOIL, .38), .24, .62)
        shield(b, (.60, .43, .72), 'round', .62, .62, (BLUE, RED), (-.26, .1, .3))
    for (at, turn, _, openings) in WALLS[1:]:
        with b.frame(at, (0, turn, 0)):
            for c, w, foot, head in openings:
                for s in (-1, 1): shutter(b, c + s * (w / 2 + .04), foot, head, .30, s, .16, BOARD)

# --- Room --------------------------------------------------------------------
def room(b):
    b.panel((-X, H - .02, -Z), (W, 0, 0), (0, 0, D), 'plank', tint(0xc49c70), (0, -1, 0), cell=1.0)
    for z in (-1.75, -.72, .32, 1.38): b.beam((-X, H - .13, z), (X, H - .13, z), .19, .22, chamfer=.03, ends=False, skip=('+u',))
    b.beam((-.02, H - .30, -Z), (-.02, H - .30, Z), .22, .20, chamfer=.03, ends=False)
    for s in (-1, 1): b.beam((s * (X - .22), H - .16, -Z), (s * (X - .22), H - .16, Z), .14, .28, chamfer=0, ends=False, skip=('+u',))
    # An iron wheel of lamps, and the colours of four companies.
    x, z = -.02, .32
    for r, strip in ((.52, 'iron'), (.50, 'iron')): b.turned((x, 2.50, z), [(r, -.04), (r, .05)], strip, 12, DULL, caps=False) if r > .51 else [quad(b, [(x + math.cos(p) * r, y, z + math.sin(p) * r) for p, y in ((a, 2.46), (a + math.tau / 12, 2.46), (a + math.tau / 12, 2.55), (a, 2.55))], 'iron', DULL, (-math.cos(a + .26), 0, -math.sin(a + .26))) for a in (math.tau * i / 12 for i in range(12))]
    for i in range(4):
        a = math.tau * (i + .5) / 4; c, s = math.cos(a), math.sin(a); b.beam((x + c * .51, 2.54, z + s * .51), (x, H - .42, z), .018, .018, 'iron', chamfer=0, ends=False); b.beam((x, 2.50, z), (x + c * .51, 2.50, z + s * .51), .03, .03, 'iron', chamfer=0, ends=False)
        b.turned((x + c * .51, 2.55, z + s * .51), [(.055, 0), (.055, .15), (0, .22)], 'lamp', 6, caps=False)
    for x, z, one, two in ((-1.75, -.72, BLUE, CREAM), (1.75, -.72, RED, CREAM), (-1.75, 1.38, GREEN, GOLD), (1.75, 1.38, BLUE, GOLD)):
        b.beam((x - .33, 2.93, z + .12), (x + .33, 2.93, z + .12), .035, .035, 'brass', chamfer=0)
        for s in (-1, 1): b.cloth([[(x + min(0, s * .28), 2.92, z + .12), (x + max(0, s * .28), 2.92, z + .12)], [(x + min(0, s * .28), 2.60, z + .125), (x + max(0, s * .28), 2.60, z + .125)], [(x + min(0, s * .28), 2.30 + (.13 if s > 0 else 0), z + .12), (x + max(0, s * .28), 2.30 + (.13 if s < 0 else 0), z + .12)]], [one if s < 0 else two])

def whole():
    b = Build(101)
    for i, (at, turn, length, openings) in enumerate(WALLS):
        with b.frame(at, (0, turn, 0)):
            stone_wall(b, length, openings, H, colour=STONE, lining=tint(0xe9e2d4)); fittings(b, openings, 'iron'); batter(b, length, openings); parapet(b, length, i == 0, i < 2)
            half = length / 2 + OUT; buttress(b, -half, -half + .50); buttress(b, half - .50, half)
            for x0 in (-half, half - OUT): masonry(b, x0, x0 + OUT, 2.35, 3.30, OUT, .4, 3, STONE)
            masonry(b, -half, half, H, 3.30, OUT, length * 1.7, 1.2, STONE)
            if i != 1: hung(b, length, i)
    with b.frame((0, 0, Z)): crest(b)
    deck(b); turret(b); flag(b); room(b); dressing(b)
    return b

def far():
    """The same outline and colours, none of the joinery."""
    b = Build(102)
    for i, (at, turn, length, openings) in enumerate(WALLS):
        with b.frame(at, (0, turn, 0)):
            stone_wall(b, length, openings, 3.24, True, STONE); parapet(b, length, i == 0, i < 2, True); half = length / 2 + OUT
            for x0, x1 in ((-half, -half + .5), (half - .5, half)):
                pier(b, x0, x1)
            for c, w, foot, head in openings:
                if foot:
                    for s in (-1, 1): b.panel((c + s * (w / 2 + .18) - .14, foot, OUT + .02), (.28, 0, 0), (0, head - foot, 0), 'plank', BOARD, cell=9)
    with b.frame((0, 0, Z)):
        crest(b, True); niche(b, -2.06, True); b.box((-2.06, .75, .27), (.40, 1.5, .24), 'skin', DULL, skip=('-y', '-z')); b.box((-2.06, 1.68, .28), (.28, .34, .28), 'skin', STEEL, skip=('-y', '-z'))
        for x, paint in ((1.0, GREEN), (1.56, RED), (2.1, BLUE)): b.panel((x - .26, .1, .5), (.52, 0, 0), (0, .62, -.12), 'plank', paint, (0, 0, 1), cell=9)
    deck(b, True); turret(b, True); flag(b, True)
    with b.frame((X + .60, .92, -.72), (0, math.pi / 2, 0)): b.face([(math.cos(math.tau * i / 7) * .58, math.sin(math.tau * i / 7) * .58, 0) for i in range(7)], [b.uv('cloth', i * .2, .5) for i in range(7)], CREAM, out=(0, 0, 1))
    return b

# --- Ruin --------------------------------------------------------------------
COLD, TARNISH = tint(0xa9adb0), tint(0x8b8a85)
HILLS = [((-2.7, .5, 3.0), (-1.5, .1, 2.35), (.45, .1, 1.5)), ((2.5, .5, 2.5), (.2, .5, 1.9), (-2.6, .4, 3.1)), ((2.2, .3, 2.9), (.5, .6, 1.9), (-1.4, .1, .9)), ((-2.1, .4, 3.0), (0, .4, 1.4), (2.2, .3, 2.9))]
FALLEN = ((2.02, .86, 2.02), (-.34, .38, .30))  # the helm, come to rest on the corner it broke

def standing(b, plain=False):
    for i, ((at, turn, length, openings), tops) in enumerate(zip(WALLS, ((.8, None), (.6, .9), (None, .7), (.8, .8)))):
        with b.frame(at, (0, turn, 0)):
            half = length / 2 + OUT
            for x0, top in ((-half, tops[0]), (half - .5, tops[1])):
                if top is None: continue
                if plain: pier(b, x0, x0 + .5, top_of(top), COLD); continue
                buttress(b, x0, x0 + .5, plain, top, COLD, COLD); y = top_of(top); quad(b, [(x0, y, .30), (x0 + .5, y, .30), (x0 + .5, y + .10, -.1), (x0, y + .10, -.1)], 'stone', ASH, (0, 1, 0), ((0, .4), (.5, .4), (.5, .7), (0, .7)))
    helm(b, *FALLEN, n=10 if plain else 18, lit=False, hollow=True, steel=TARNISH, trim=tint(0xa08c6c), gorget=1, crest=tint(0xa8453a), torn=.75, holes=False, plain=plain)
    for s in (-1, 1): b.beam((DOOR + s * .85, FOOT, Z + .08), (DOOR + s * .85, TALL - (.02 if s < 0 else .95), Z + .08), .20, .26, 'oak2', tint(0x7d6250), up=(0, 0, 1), chamfer=0 if plain else .025, ends=False)
    if plain: return
    for sx, sz, top in ((1, 1, .80), (-1, -1, 2.2)):  # corners no buttress covers
        y, i = FOOT, 0
        while y < top: h = .36 + (.02 if i % 2 else -.02); k = .46 if i % 2 else .30; b.stone((sx * (X - k / 2 + .10), y + h / 2, sz * (Z - (.76 - k) / 2 + .10)), (k, h - .012, .76 - k), course=i % 3, rough=.016, colour=ASH); y += h; i += 1
    with b.frame((0, 0, Z)): niche_left(b)

def niche_left(b):
    x = -2.06; w = .43; masonry(b, x - w, x + w, FOOT, 2.0, .10, .3, 3, tint(0x5b6064))
    halberd(b, (x - .22, SOIL, .46), 1.75, (-.17, 0, -.10), -1, TARNISH)
    for s, tall in ((-1, 1.96), (1, 1.5)): b.box((x + s * (w + .04), tall / 2, OUT + .06), (.15, tall, .20), 'ashlar', ASH, skip=('-y', '-z'))

def ruin():
    b = Build(113)
    for (at, turn, length, openings), hills in zip(WALLS, HILLS):
        with b.frame(at, (0, turn, 0)): broken(b, length, openings, lambda x, k=hills: bump(x, *k), lambda x: 0, courses=True)
    standing(b); solid = [b.pieces[0]]; r = b.rng; pieces = []
    def drop(make, name='loose'): pieces.append(b.piece(name)); make()
    for i in range(22):
        side = i % 4; along = r.uniform(-.8, .8); at = {0: (-X + .48 + r.random() * .25, r.uniform(.7, 1.9), along * (Z - .6)), 1: (X - .48 - r.random() * .25, r.uniform(.7, 1.6), -.3 + along * (Z - .8)), 2: (along * (X - .6), r.uniform(.6, 1.6), -Z + .46 + r.random() * .25), 3: (-X + .7 + r.random() * .5, r.uniform(.6, 1.6), Z - .55)}[side]
        drop(lambda: b.stone(at, (r.uniform(.26, .48), r.uniform(.19, .28), r.uniform(.22, .32)), (b.j(1), b.j(3), b.j(1)), COLD, .03))
    for i in range(10):
        side = i % 3; at = {0: (X + .75, .9, -.4 + b.j(1.5)), 1: (-X - .75, .9, b.j(1.8)), 2: (b.j(2.4), .9, -Z - .75)}[side]
        drop(lambda: b.stone(at, (r.uniform(.24, .44), r.uniform(.18, .28), r.uniform(.20, .30)), (b.j(1), b.j(3), b.j(1)), COLD, .03))
    for at in ((-X + .75, 2.2, -1.5), (X - .8, 1.9, -1.4), (1.2, 1.6, -Z + .7), (-X - .8, 1.2, .3), (X + .8, 1.1, .6)):  # battlement teeth, whole
        drop(lambda: [b.box(at, (.60, .40, .30), 'ashlar', ASH, turn := (b.j(.6), b.j(3), b.j(.6)))], 'tooth')
    for a, c, k in (((2.3, 1.4, -1.7), (2.0, 2.4, .5), .19), ((-2.5, 1.5, -1.6), (-2.0, 1.2, .2), .16), ((-1.7, 1.2, -2.0), (1.3, 1.8, -1.8), .20), ((.2, 2.5, -1.9), (2.4, 2.1, -1.7), .16)): drop(lambda: b.beam(a, c, k, k * 1.05, 'oak2', CHAR, chamfer=.02, taper=.93), 'beam')
    burnt_paint = lambda p: tuple(v * .55 for v in p)
    for at, turn, kind, w, h, paints in (((.95, .9, Z + .75), (-1.2, .3, .4), 'round', .60, .60, (GREEN, CREAM)), ((-2.0, 1.2, .6), (-1.4, .2, 1.), 'heater', .56, .68, (RED, CREAM)), ((X + .7, .8, 1.5), (-1.1, 1.2, .2), 'kite', .56, .72, (BLUE, GOLD)), ((-.5, 1.0, -1.75), (-1.3, .5, .2), 'heater', 1.0, 1.2, (BLUE, CREAM))):
        drop(lambda: shield(b, at, kind, w, h, tuple(burnt_paint(p) for p in paints), turn, tint(0x9b8a70), cross=w > .9), 'shield')
    drop(lambda: barrel(b, (2.3, .6, -1.0), .26, .66, (1.2, .5, .2)), 'cask'); drop(lambda: barrel(b, (-X - .7, .5, 1.6), .25, .62, (.3, .4, 1.4)), 'cask')
    drop(lambda: helm(b, (-2.35, .75, 1.1), (.5, .5, .4), k=.14, n=8, lit=False, steel=TARNISH, trim=tint(0xa08c6c), gorget=0, crest=None, holes=False, plain=True), 'helm')
    # The way in, the middle of the room and the place the fallen sign lies stay clear.
    clear = [((0, -.1, 0), (W, .2, D)), ((0, 1.5, .1), (3.5, 3, 2.5)), ((DOOR, 1.5, 2.2), (1.9, 3, 2.7)), ((-2.25, .7, Z + .52), (2.0, 1.4, 1.05))]
    settle(pieces, solid, SOIL, clear)
    b.pieces = [p for p in b.pieces if p.faces and (p is solid[0] or grounded(p, clear)) and all(v.y > -.4 and abs(v.x) < 4.5 and abs(v.z) < 4.0 for f in p.faces for v in f[0])]; print('KEPT', len(b.pieces) - 1, 'of', len(pieces), 'fallen pieces:', ' '.join(p.name for p in b.pieces[1:] if p.name != 'loose'))
    return b

def ruin_far():
    b = Build(113)
    for (at, turn, length, openings), hills in zip(WALLS, HILLS):
        with b.frame(at, (0, turn, 0)): broken_far(b, length, openings, lambda x, k=hills: bump(x, *k), skin=('stone', COLD))
    standing(b, True)
    for x, z in ((2.3, -1.2), (.3, -1.95)): b.turned((x, -.02, z), [(.8, 0), (.45, .35), (0, .5)], 'stone', 6, SOOT, caps=False)
    return b

def mended():
    """Laid over the whole strong-house once the town has raised it again: clean stone, bright teeth, flags."""
    b = Build(121)
    for i, (at, turn, length, openings) in enumerate(WALLS):
        with b.frame(at, (0, turn, 0)):
            for x in teeth(length, i < 2)[1::3]:
                if i == 0 and abs(x - DOOR) < .7: continue
                b.box((x, (WALK + CROWN) / 2, EDGE - .13), (.64, CROWN - WALK - .02, .30), 'ashlar', WHITE, skip=('-y', '+y', '-z'))
            for x, y, w, h in (((.72, 2.55, .6, .5), (-2.5, 2.95, .5, .3)), ((.2, 1.5, .8, .8),), ((.72, 2.6, .8, .5),), ((-.72, 2.6, .8, .5),))[i]:
                n = max(1, round(h / .26))
                for k in range(n): wide = w * b.rng.uniform(.8, 1.); b.stone((x + b.j(.05), y + (k - (n - 1) / 2) * .262, OUT + .005), (wide, .245, .05), colour=WHITE, rough=.006, course=1)
    flags = [tint(v) for v in (0xd2573f, 0xf2c14e, 0x4f9276, 0x5b86b5, 0xf4ead0, 0x9a5c93)]; z = Z + EDGE + .06
    pennants(b, (-X - EDGE + .1, 4.32, z), (DOOR - .84, 4.60, z), 5, flags, .22); pennants(b, (DOOR + .84, 4.60, z), (X + EDGE - .1, 4.32, z), 7, flags[2:] + flags[:2], .26)
    return b

only = os.environ.get('ONLY', 'whole,far,ruin,ruin-far,mended').split(',')
char = lambda p, n: burnt(p, n, 1.6, 6.5)
make = {'whole': (whole, 56, 1.5, weather), 'far': (far, 40, 1.8, weather), 'ruin': (ruin, 56, 1.4, char), 'ruin-far': (ruin_far, 40, 1.6, char), 'mended': (mended, 24, .6, None)}
built = {name: make[name][0]() for name in make if name in only}
export('armoury', [mesh_of(name, b, *make[name][1:]) for name, b in built.items()])
