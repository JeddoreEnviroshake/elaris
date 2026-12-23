"""Builds the Watcher: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/watcher.py

A hovering clockwork eye. Its two stone lids are the tell: they narrow at rest,
fly open as it draws back, and squeeze shut when it is hurt.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from raider_kit import *

C = (0, 1.28, 0)  # the simulation aims at this height
BONES = {
    'body': (None, C), 'lidU': ('body', C), 'lidD': ('body', C), 'ring': ('body', C),
    'key': ('body', (0, 1.60, 0)), 'tail': ('body', (0, .98, 0)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['arm' + side] = ('body', (s * .27, 1.12, .02))
    BONES['blade' + side] = ('arm' + side, (s * .40, .86, -.12))
begin('watcher', BONES)
STONE, DARK, BRASS, STEEL, CORE = range(5)

def globe(bone, material, at, radius, sides, rows):
    """A full ball with its poles on the x axis, where the lids hinge."""
    part = bmesh.new(); at = Vector(at)
    def p(b, a): return part.verts.new(at + radius * Vector((math.sin(b), math.cos(b) * math.sin(a), math.cos(b) * math.cos(a))))
    rings = [[p(-math.pi / 2 + math.pi * r / rows, i / sides * math.tau) for i in range(sides)] for r in range(1, rows)]
    for a, b in zip(rings, rings[1:]):
        for i in range(sides): part.faces.new((a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]))
    for ring, s in ((rings[0], -1), (rings[-1], 1)):
        tip = part.verts.new(at + Vector((s * radius, 0, 0)))
        for i in range(sides): part.faces.new((ring[i], ring[(i + 1) % sides], tip))
    commit(part, bone, material, True)

def lid(bone, front, back, radius, thick, cols=8, rows=5):
    """A curved plate round the x hinge, from angle `front` to `back` (0 = straight
    ahead, up positive). The row beside the opening is brass."""
    at, half = Vector(C), math.radians(78)
    def p(part, b, a, r): return part.verts.new(at + r * Vector((math.sin(b), math.cos(b) * math.sin(a), math.cos(b) * math.cos(a))))
    trim = front + math.copysign(math.radians(13), back - front)
    for material, a0, a1, n, r in ((BRASS, front, trim, 1, radius + .012), (STONE, trim, back, rows - 1, radius)):
        part = bmesh.new()
        outer = [[p(part, -half + 2 * half * c / cols, a0 + (a1 - a0) * k / n, r) for c in range(cols + 1)] for k in range(n + 1)]
        for u, v in zip(outer, outer[1:]):
            for c in range(cols): part.faces.new((u[c], u[c + 1], v[c + 1], v[c]))
        if material == BRASS:  # the plate's thickness, seen through the opening
            inner = [p(part, -half + 2 * half * c / cols, a0, radius - thick) for c in range(cols + 1)]
            for c in range(cols): part.faces.new((outer[0][c], inner[c], inner[c + 1], outer[0][c + 1]))
        # An open sheet has no inside, so turn it outward by hand.
        part.normal_update()
        if sum((f.calc_center_median() - at).dot(f.normal) for f in part.faces) < 0: bmesh.ops.reverse_faces(part, faces=part.faces)
        commit(part, bone, material, material == STONE, recalc=False)

def blade(bone, material, sections):
    """A pointed blade: (centre, across, width, thickness) per section, then a tip."""
    part = bmesh.new(); rows = []
    for at, across, w, t in sections[:-1]:
        at, across = Vector(at), Vector(across).normalized()
        rows.append([part.verts.new(at + o) for o in (across * w, Vector((t, 0, 0)), -across * w * .55, Vector((-t, 0, 0)))])
    tip = part.verts.new(Vector(sections[-1]))
    for u, v in zip(rows, rows[1:]):
        for i in range(4): part.faces.new((u[i], u[(i + 1) % 4], v[(i + 1) % 4], v[i]))
    for i in range(4): part.faces.new((rows[-1][i], rows[-1][(i + 1) % 4], tip))
    part.faces.new(rows[0])
    commit(part, bone, material)

# The eye: a dark ball, a lit lens in a toothed bezel, and two hinged lids.
globe('body', DARK, C, .285, 12, 6)
cog('body', (0, 1.28, .225), .165, .225, 9, .055, BRASS)
dome('body', CORE, (0, 1.28, .235), .17, 10, .085)
dome('body', DARK, (0, 1.28, .300), .068, 8, .032)  # a pupil, so its gaze can be read
lid('lidU', math.radians(24), math.radians(158), .345, .05)
lid('lidD', math.radians(-24), math.radians(-128), .345, .05)
for s in (-1, 1): drum('body', BRASS, (s * .335, 1.28, 0), .085, .075, 8, 'x')
# A gear hoop that never stops turning, and the key that winds it.
cog('ring', C, .435, .505, 14, .05, BRASS, back=True, turn=(-math.pi / 2, 0, 0))
drum('body', BRASS, (0, 1.60, 0), .075, .10, 8, 'y', .055)
drum('key', BRASS, (0, 1.665, 0), .022, .08, 5, 'y')
drum('key', BRASS, (0, 1.70, 0), .024, .20, 6, 'x')
for s in (-1, 1): drum('key', BRASS, (s * .105, 1.70, 0), .038, .035, 7, 'x')
# A plumb weight hangs beneath it.
drum('tail', BRASS, (0, .95, 0), .10, .07, 8, 'y', .13)
drum('tail', DARK, (0, .85, 0), .055, .15, 6, 'y')
drum('tail', STONE, (0, .74, 0), .075, .10, 7, 'y', .10)
drum('tail', BRASS, (0, .58, 0), .008, .22, 7, 'y', .075)
# One folded scythe arm; bake_model() mirrors it.
drum('armR', BRASS, (.27, 1.12, .02), .07, .10, 7, 'x')
blade('armR', DARK, [((.29, 1.12, .02), (0, .4, 1), .045, .035), ((.36, .98, -.06), (0, .5, 1), .05, .04), (.41, .82, -.15)])
drum('bladeR', BRASS, (.40, .86, -.12), .055, .085, 7, 'x')
blade('bladeR', STEEL, [((.40, .88, -.13), (0, -.3, 1), .045, .018), ((.40, .74, -.13), (0, -.1, 1), .085, .02), ((.39, .58, -.07), (0, .35, 1), .075, .016),
    ((.375, .44, .04), (0, .8, 1), .05, .011), (.355, .36, .19)])

# The code-built Watcher drew 1,592 triangles.
bake_model((surface('stone', 0x696459, 0x938c7c, 0x302c2a, 0xb9b09a, .75),
            surface('dark', 0x3d3831, 0x575045, 0x1b1815, 0x857c6b, .6),
            surface('brass', 0x8a6527, 0xbd9348, 0x35403a, 0xf0cf86, .3),
            surface('steel', 0x8f9896, 0xb9c2bf, 0x4a4a48, 0xf2f6f2, .25),
            surface('core', 0x3f7f9c, 0, 0, 0, 0, glow=True)), 1592, 640, map_size=256)

# --- Motion: positive x pitches forward and down. ---------------------------
def lids(open_): return {'lidU': (-open_, 0, 0), 'lidD': (open_, 0, 0)}
def arms(up, out, fold): return {'armL': (up, 0, -out), 'armR': (up, 0, out), 'bladeL': (fold, 0, 0), 'bladeR': (fold, 0, 0)}
TEETH = math.tau / 14
def turning(t, teeth, tilt=.20, roll=.10): return {'ring': (tilt, -TEETH * teeth * t, roll), 'key': (0, math.tau * max(1, round(teeth / 7)) * t, 0)}

HANG = {**arms(.12, .06, .12), **lids(0)}
DRAWN = {**arms(-2.0, .30, -.75), **lids(.42), 'body': (-.50, 0, 0), 'tail': (.75, 0, 0), 'move': (0, .20, -.20)}
STRUCK = {**arms(-1.02, -.10, .30), **lids(.30), 'body': (.62, 0, 0), 'tail': (.55, 0, 0), 'move': (0, -.40, .34)}

def idle(t):
    w = t * math.tau
    look = keys(t, (0, {'body': (0, 0, 0)}), (.20, {'body': (0, 0, 0)}), (.27, {'body': (.05, .42, 0)}), (.45, {'body': (.05, .42, 0)}),
        (.54, {'body': (-.06, -.38, 0)}), (.74, {'body': (-.06, -.38, 0)}), (.84, {'body': (0, 0, 0)}), (1, {'body': (0, 0, 0)}))
    blink = max(0, 1 - abs(t - .50) / .018, 1 - abs(t - .885) / .018)
    return {**HANG, **look, **turning(t, 14), **lids(-.34 * blink), 'tail': (.10 * math.sin(2 * w - .9), 0, .07 * math.sin(w)),
        'move': (0, .045 * math.sin(2 * w), 0)}

def walk(t):
    w = t * math.tau; flap = .12 * math.sin(w - .6)
    return {**arms(.62 + flap, .10, .35), **lids(.06), **turning(t, 7, .34), 'body': (.26 + .03 * math.sin(w), 0, .05 * math.sin(w)),
        'tail': (.36 + .10 * math.sin(w - 1), 0, 0), 'move': (0, .035 * math.sin(w), 0)}

def windup(t):
    # The blades arrive exactly at t = 1, when the simulation lands the hit.
    p = keys(t, (0, HANG), (.55, DRAWN), (.80, {**DRAWN, **arms(-2.2, .34, -.85), 'move': (0, .22, -.24)}))
    if t > .80:
        a = {**DRAWN, **arms(-2.2, .34, -.85), 'move': (0, .22, -.24)}; k = ((t - .80) / .20) ** 1.6
        p = {b: tuple(x + (y - x) * k for x, y in zip(a[b], STRUCK[b])) for b in a}
    # The hoop swings down off the lens, so nothing hides the tell.
    return {**p, **turning(t * t, 21, .20 + .65 * ease(t / .5))}

def opened(t):
    # Blades stuck, eye wide, the hoop grinding to a stop: the counter window.
    tug = {**STRUCK, **lids(.10), 'body': (.44, .16, .08), 'move': (0, -.35, .28)}
    slump = {**STRUCK, **lids(-.10), 'body': (.52, -.10, -.06), 'move': (0, -.38, .30)}
    return {**keys(t, (0, STRUCK), (.30, slump), (.48, tug), (.62, slump), (.80, {**tug, 'body': (.44, -.16, -.08)}), (1, slump)), **turning(ease(min(1, t * 2)), 2, .85)}

def stagger(t):
    knocked = {**arms(-.7, .75, -.6), **lids(-.36), 'body': (-.62, .30, .34), 'tail': (.9, 0, -.4), 'move': (0, .05, -.26)}
    swing = {**arms(-.2, .45, -.3), **lids(-.30), 'body': (-.22, -.24, -.30), 'tail': (-.3, 0, .35), 'move': (0, -.06, -.20)}
    return {**keys(t, (0, HANG), (.22, knocked), (.62, swing), (1, {**swing, **lids(-.14), 'body': (-.26, .08, .12), 'tail': (.2, 0, -.1)})), **turning(t, 4, .5, .5)}

def attack(t):
    # Left, right: quick alternating jabs.
    p = {**HANG, **lids(.12), **turning(t, 7, .3), 'body': (.20, .12 * math.sin(t * math.tau), 0)}
    for side, offset in (('L', 0), ('R', .5)):
        u = (t + offset) % 1; jab = keys(u, (0, {'a': (-.9, -.5)}), (.30, {'a': (-1.5, -.9)}), (.46, {'a': (-.75, .35)}), (1, {'a': (-.9, -.5)}))['a']
        p['arm' + side] = (jab[0], 0, 0); p['blade' + side] = (jab[1], 0, 0)
    return p

clip('idle', 126, idle); clip('walk', 24, walk); clip('windup', 24, windup)
clip('open', 17, opened); clip('stagger', 15, stagger); clip('attack', 18, attack)
for name, frame in (('idle', 0), ('walk', 6), ('windup', 19), ('windup', 24), ('open', 9), ('stagger', 4)):
    print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in ('bladeL', 'tail', 'body')})
export()
