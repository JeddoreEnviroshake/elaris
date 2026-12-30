"""Builds the Quillfinch: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/quillfinch.py

A plump gold songbird, teal above, that fires quills from its wings. It walks
and hops; its wings fold along its sides and open for the run and the throw.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from creature_kit import *

BONES = {
    'body': (None, (0, .5, 0)), 'chest': ('body', (0, .54, .04)), 'head': ('chest', (0, .80, .16)), 'jaw': ('head', (0, .880, .36)), 'eyes': ('head', (0, .93, .32)), 'crest': ('head', (0, 1.06, .18)),
    'tail': ('body', (0, .52, -.26)), 'tail2': ('tail', (0, .50, -.52)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['wing' + side] = ('chest', (s * .235, .70, .10)); BONES['flight' + side] = ('wing' + side, (s * .300, .600, -.120))
    BONES['thigh' + side] = ('body', (s * .110, .42, -.02)); BONES['shin' + side] = ('thigh' + side, (s * .125, .260, .045)); BONES['foot' + side] = ('shin' + side, (s * .125, .085, -.045))
begin('quillfinch', BONES)
DOWN, FEATHER, BARB, BEAK, SHANK, COAL, IRIS, GLINT = range(8)

flesh(DOWN, [
    ((0, .580, .06), (.290, .285, .290)), ((0, .550, -.13), (.240, .225, .225)), ((0, .900, .200), (.225, .205, .215)), ((.085, .865, .265), (.100, .090, .100)),
], [
    ([(0, .66, .10), (0, .82, .17)], [.240, .205]), ([(0, .54, -.18), (0, .520, -.34)], [.165, .085]),
    ([(.095, .45, -.01), (.120, .340, .030)], [.105, .070]),
], {
    'body': ((0, .54, -.18), (0, .54, -.02), .21), 'chest': ((0, .56, .06), (0, .68, .11), .25), 'head': ((0, .88, .19), (0, .93, .24), .20), 'tail': ((0, .525, -.30), (0, .52, -.36), .09), 'thighR': ((.105, .42, 0), (.122, .31, .035), .075),
}, 740, voxel=.0140, soften=4)

# Beak, face and crest.
tube('head', BEAK, [(0, .900, .355), (0, .892, .440), (0, .850, .530)], [.062, .046, 0], 7)
tube('jaw', BEAK, [(0, .866, .355), (0, .856, .430), (0, .842, .485)], [.044, .030, 0], 6)
eye((.140, .935, .340), .038, .78, COAL, IRIS, GLINT, slit=.62)
def feather(bone, material, root, tip, width, side, cup=.010, tone=None):
    """A long leaf with a raised quill down the middle; `tone` paints the last stretch."""
    a, b = Vector(root), Vector(tip); up = (b - a).normalized(); across = Vector(side); across = (across - up * across.dot(up)).normalized(); out_ = across.cross(up)
    if out_.y < 0 and abs(out_.x) < .5: out_ = -out_
    rows = []
    for t, w in ((0, .35), (.35, 1.), (.72, .86), (1, .05)):
        c = a + (b - a) * t + out_ * cup * math.sin(math.pi * t); rows.append([c - across * w * width, c + out_ * .010 * (w > .1), c + across * w * width])
    sheet(bone, material, rows[:3], .006); sheet(bone, tone if tone is not None else material, rows[2:], .006)
for x, l, z in ((0, .30, .0), (-.045, .24, .03), (.045, .24, .03), (-.02, .20, .07), (.02, .20, .07)): feather('crest', FEATHER, (x, 1.055, .175 + z), (x * 2.2, 1.055 + l * .80, .175 + z - l * .62), .034, (1, 0, 0), .02, BARB)
for s in (-1, 1): tube('head', FEATHER, [(s * .045, .992, .360), (s * .105, 1.003, .325), (s * .165, .975, .255)], [.012, .018, .006], 5)

# Wings: a shoulder of short coverts, then long quills folded back along the side. `flight` carries the long ones.
for i in range(5):
    t = i / 4; feather('wingR', FEATHER, (.238 + .015 * t, .745 - .055 * i, .150 - .020 * i), (.300 - .01 * t, .660 - .070 * i, -.110 - .025 * i), .056, (-.35, .85, .1), .018, BARB if i % 2 else None)
for i in range(6):
    t = i / 5; feather('flightR', FEATHER, (.285 - .006 * i, .665 - .042 * i, -.060), (.245 - .034 * i, .590 - .052 * i, -.500 + .035 * i), .044, (-.30, .90, .1), .014, BARB)
ball('wingR', FEATHER, (.268, .700, .050), (.036, .085, .150), (.25, -.12, .12), 9, 6)
for i in range(3): feather('wingR', FEATHER, (.285 + .004 * i, .770 - .048 * i, .150 - .012 * i), (.305 + .004 * i, .715 - .056 * i, .010 - .015 * i), .046, (-.35, .85, .1), .016)
# Tail fan.
for x in (-.10, -.05, 0, .05, .10): feather('tail2' if abs(x) < .08 else 'tail', FEATHER, (x * .45, .535 - abs(x) * .1, -.34), (x * 1.9, .470 - abs(x) * .3, -.80 + abs(x) * .9), .046, (1, 0, 0), .012, BARB)
for s in (-1, 1):
    for d in (-.05, .03): tuft('thighR', DOWN, (.120 + d * .5, .350, .020 + d), (.128 + d * .7, .265, .025 + d * 1.2), .040)
# Shanks and toes.
tube('shinR', SHANK, [(.124, .300, .040), (.125, .085, -.045)], [.024, .018], 6)
ball('footR', SHANK, (.125, .055, -.040), (.024, .034, .026), (0, 0, 0), 6, 4)
for a, l in ((-.45, .105), (0, .125), (.45, .105), (pi, .075)):
    d = Vector((math.sin(a), 0, math.cos(a))); p = Vector((.125, .026, -.035)); tube('footR', SHANK, [p, p + d * l * .6 + Vector((0, -.002, 0)), p + d * l + Vector((0, -.022, 0))], [.017, .014, 0], 5)

GOLD, TEAL, CREAM = 0xc98a28, 0x24596a, 0xf0dca4
bake_model((surface('down', GOLD, 0xe6b04a, 0x7a4a12, 0xf6cf78, .4, scale=2, fur=.7, marks=(
                (CREAM, (0, .520, .26), (.19, .24, .17), .4), (0x146a88, (0, 1.055, .17), (.26, .105, .27), .12), (CREAM, (.150, .985, .33), (.085, .016, .10), .2), (TEAL, (0, .76, -.14), (.22, .20, .20), .4), (CREAM, (.115, .870, .345), (.062, .040, .060), .4), (0x2c2a26, (.128, .930, .325), (.062, .046, .05), .35))),
            surface('feather', TEAL, 0x3c8494, 0x10303a, 0x6fb0b4, .5, scale=2, fur=.5), surface('barb', 0xd7b45c, 0xf2d88c, 0x8a6424, 0xfff0bc, .4, scale=2, fur=.4), surface('beak', 0x8a6a3a, 0xb08e54, 0x4a3518, 0xd8b87c, .3, scale=2),
            surface('shank', 0x9a7c4a, 0xc0a068, 0x57421f, 0xdcc08c, .4, scale=2.4), surface('coal', 0x121312, 0x1e211e, 0x080908, 0x353935, .2, scale=2), surface('iris', 0xc8702a, 0, 0, 0, 0, glow=.9), surface('glint', 0xffffff, 0, 0, 0, 0, glow=True)),
           4200, 860, map_size=384, roughness=.84, ground=('footL', 'footR'), uv_angle=66)

# --- Motion ----------------------------------------------------------------
def leg(forward=0., up=0., tilt=0.): return reach(*HIND, forward, up, tilt)
def stand(l=(0, 0, 0), r=(0, 0, 0)): return {**{b + 'L': v for b, v in leg(*l).items()}, **{b + 'R': v for b, v in leg(*r).items()}}
REST = {**{b: (0, 0, 0) for b in kit.names if b != 'eyes'}, **stand(), 'move': (0, 0, 0)}
def wings(up, fold=0., flick=0.):
    """`up` 1 holds both wings straight out; negative beats below. Folded is 0."""
    return both(wing=(.10 * up, -.95 * up if fold == 0 else -.95 * fold, 1.35 * max(0, up) + .5 * min(0, up)), flight=(0, -.55 * abs(up), .30 * flick))
def out(up, flick=0.): return both(wing=(0, -1.15, .95 + .85 * up), flight=(0, -.35, .35 * flick))

def idle(t):
    # Sharp looks, a peck at the ground, a shuffle of the wings.
    w = t * math.tau; look = keys(t, (0, {'n': (0, 0, 0)}), (.08, {'n': (0, 0, 0)}), (.10, {'n': (0, .55, .10)}), (.22, {'n': (0, .55, .10)}), (.24, {'n': (-.05, -.50, -.16)}), (.36, {'n': (-.05, -.50, -.16)}), (.39, {'n': (0, 0, 0)}), (1, {'n': (0, 0, 0)}))['n']
    peck = keys(t, (0, {'n': (0, 0, 0)}), (.52, {'n': (0, 0, 0)}), (.55, {'n': (1, 0, 0)}), (.565, {'n': (.7, 0, 0)}), (.58, {'n': (1, 0, 0)}), (.62, {'n': (0, 0, 0)}), (1, {'n': (0, 0, 0)}))['n'][0]
    ruffle = max(0, math.sin((t - .78) / .08 * pi)) if .78 < t < .86 else 0; s = math.sin(t * math.tau * 40)
    return {**REST, 'body': (.45 * peck, 0, 0), 'chest': (.30 * peck + .012 * math.sin(6 * w), 0, 0), 'head': (look[0] + .35 * peck, look[1], look[2]), 'jaw': (.25 * peck, 0, 0), 'crest': (-.25 * ruffle - .10 * peck, 0, 0), 'tail': (-.25 * peck + .05 * math.sin(2 * w), 0, 0), 'tail2': (-.15 * peck, .06 * math.sin(3 * w), 0),
        **both(wing=(0, -.10 * ruffle, (.18 + .10 * s) * ruffle)), **stand((0, .02 * peck, 0), (0, .02 * peck, 0))}
def walk(t):
    # A bird's walk: the head holds still, then catches up, twice a stride.
    w = t * math.tau; nod = math.sin(2 * w)
    return {**REST, **stand(step(t, .50, .35, .07), step(t + .5, .50, .35, .07)), 'body': (.05, .06 * math.sin(w), .05 * math.sin(w)), 'chest': (.03 * nod, 0, -.03 * math.sin(w)), 'head': (-.06 - .14 * nod, -.05 * math.sin(w), 0), 'crest': (.06 * nod, 0, 0), 'tail': (.05 * nod, .08 * math.sin(w), 0), 'hop': (.006 * abs(math.sin(w)),)}
def run(t):
    # Bounding hops on both feet, wings beating twice a bound.
    w = t * math.tau; a = step(t, .22, 1.2, .10); b = step(t + .04, .22, 1.2, .10); beat = math.sin(2 * w + .4); air = max(0, math.sin(pi * (t - .24) / .74)) if .24 < t < .98 else 0
    return {**REST, **stand(a, b), 'body': (.22 - .10 * air, 0, 0), 'chest': (.06, 0, 0), 'head': (-.24 + .06 * air, 0, 0), 'crest': (-.25, 0, 0), 'tail': (-.10 + .10 * beat, 0, 0), 'tail2': (.08 * beat, 0, 0), **out(.55 * beat, -math.cos(2 * w + .4)), 'hop': (.13 * air,)}
PUFF = {**REST, **stand((0, .03, 0), (0, .03, 0)), 'body': (.10, 0, 0), 'chest': (.06, 0, 0), 'head': (-.06, 0, 0), 'crest': (.30, 0, 0), 'jaw': (.14, 0, 0), 'tail': (.14, 0, 0), **both(wing=(0, -.25, .28), flight=(0, -.1, .1))}
def alert(t):
    w = t * math.tau; s = math.sin(4 * w); return {**PUFF, 'head': (-.06 + .03 * s, .16 * math.sin(w), .06 * math.sin(w)), 'jaw': (.12 + .10 * max(0, s), 0, 0), 'tail2': (.05 * s, 0, 0), **both(wing=(0, -.25, .28 + .03 * s), flight=(0, -.1, .1))}
def attack(t):
    # Wings snap open, sweep forward, and the quills go at the end of the sweep.
    open_ = {**PUFF, **stand((0, .05, 0), (0, .05, 0)), 'body': (-.22, 0, 0), 'chest': (-.10, 0, 0), 'head': (.12, 0, 0), 'crest': (.45, 0, 0), **both(wing=(0, -1.45, 1.55), flight=(0, -.5, .30)), 'move': (0, 0, -.06)}
    fling = {**PUFF, **stand((.02, .03, 0), (.02, .03, 0)), 'body': (.24, 0, 0), 'chest': (.12, 0, 0), 'head': (-.24, 0, 0), 'jaw': (.40, 0, 0), 'crest': (.20, 0, 0), **both(wing=(0, -2.15, .75), flight=(0, -.9, -.20)), 'move': (0, 0, .07)}
    return keys(t, (0, PUFF), (.24, open_), (.40, fling), (.55, {**fling, **both(wing=(0, -1.75, .60), flight=(0, -.7, -.1))}), (1, PUFF))
def hit(t):
    f = {**REST, **stand((-.03, .03, 0), (.02, .04, 0)), 'body': (-.18, .16, .10), 'chest': (-.08, .10, .06), 'head': (-.10, .30, .20), 'jaw': (.45, 0, 0), 'crest': (.4, 0, 0), **both(wing=(0, -.8, .80), flight=(0, -.3, .3)), 'move': (0, 0, -.09), 'hop': (.03,)}
    return keys(t, (0, REST), (.20, f), (.55, {**REST, 'head': (0, .10, .06), **both(wing=(0, -.2, .25))}), (1, REST))
def assist(t):
    # Throws its head back and sings.
    n = {**REST, 'body': (-.16, 0, 0), 'head': (-.40, 0, 0), 'jaw': (.55, 0, 0), 'crest': (.35, 0, 0), 'tail': (.18, 0, 0), **both(wing=(0, -.2, .30))}
    return keys(t, (0, REST), (.24, n), (.36, {**n, 'jaw': (.15, 0, 0)}), (.48, n), (.60, {**n, 'jaw': (.15, 0, 0)}), (.70, n), (1, REST))
for name, count, make in (('idle', 210, idle), ('walk', 20, walk), ('run', 20, run), ('alert', 66, alert), ('attack', 20, attack), ('hit', 12, hit), ('assist', 26, assist)): clip(name, count, make)
for name, frame in (('idle', 0), ('walk', 6), ('run', 4), ('run', 12), ('attack', 8)): print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in ('footL', 'footR')})
export('elaris-wildlife')
