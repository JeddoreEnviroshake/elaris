"""Builds the Snarlfox: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/snarlfox.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from raider_kit import *

# Creatures keep their root at (0, .5, 0): a rider's height is read from it.
BONES = {
    'body': (None, (0, .5, 0)), 'chest': ('body', (0, .66, .08)), 'neck': ('chest', (0, .74, .40)), 'head': ('neck', (0, .92, .54)), 'jaw': ('head', (0, .845, .64)), 'eyes': ('head', (0, .925, .72)),
    'tail': ('body', (0, .66, -.46)), 'tail2': ('tail', (0, .66, -.76)), 'tail3': ('tail2', (0, .76, -1.06)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['ear' + side] = ('head', (s * .115, 1.05, .52))
    BONES['arm' + side] = ('chest', (s * .150, .56, .30)); BONES['fore' + side] = ('arm' + side, (s * .160, .345, .245)); BONES['hand' + side] = ('fore' + side, (s * .160, .095, .305))
    BONES['thigh' + side] = ('body', (s * .150, .58, -.30)); BONES['shin' + side] = ('thigh' + side, (s * .175, .355, -.215)); BONES['foot' + side] = ('shin' + side, (s * .165, .195, -.415))
begin('snarlfox', BONES)
COAT, CREAM, COAL, IRIS, GLINT, IVORY = range(6)

HEAD = 1.24  # a big head reads as an animal with a face, not a statue
def h(p): return tuple(c + (v - o) * HEAD for v, o, c in zip(p, (0, .92, .56), (0, .945, .575)))
def g(r): return tuple(v * HEAD for v in r)

flesh(COAT, [
    ((0, .665, .24), (.215, .225, .215)), ((0, .615, .40), (.165, .190, .130)), ((0, .660, -.30), (.190, .190, .190)),
    (h((0, .945, .565)), g((.150, .130, .140))), (h((.085, .900, .600)), g((.090, .078, .090))), (h((0, .885, .74)), g((.066, .052, .120))), (h((0, .880, .84)), g((.042, .037, .048))),
], [
    ([(0, .670, .26), (0, .665, .06), (0, .665, -.14), (0, .665, -.32)], [.215, .200, .188, .180]),
    ([(0, .70, .26), (0, .80, .42), (0, .92, .54)], [.205, .185, .160]),
    ([(.115, .62, .27), (.150, .50, .285), (.160, .345, .245), (.160, .21, .268), (.160, .095, .305)], [.130, .092, .058, .049, .046]),
    ([(.160, .050, .300), (.160, .042, .385)], [.050, .050]),
    ([(.095, .64, -.29), (.158, .49, -.26), (.175, .355, -.215), (.170, .27, -.33), (.165, .195, -.415), (.165, .10, -.400)], [.165, .138, .082, .054, .045, .042]),
    ([(.165, .050, -.395), (.165, .042, -.305)], [.048, .050]),
    ([(0, .67, -.42), (0, .64, -.58), (0, .665, -.78), (0, .77, -.99), (0, .91, -1.17), (0, 1.03, -1.27)], [.085, .125, .195, .220, .160, .04]),
], {
    'body': ((0, .66, -.36), (0, .66, -.06), .19), 'chest': ((0, .66, .10), (0, .64, .36), .215), 'neck': ((0, .78, .40), (0, .86, .48), .155), 'head': (h((0, .94, .56)), h((0, .885, .82)), .165),
    'tail': ((0, .655, -.52), (0, .655, -.72), .15), 'tail2': ((0, .69, -.82), (0, .75, -1.0), .20), 'tail3': ((0, .84, -1.10), (0, 1.02, -1.24), .14),
    'armR': ((.135, .56, .28), (.158, .38, .255), .092), 'foreR': ((.160, .32, .248), (.160, .13, .295), .052), 'handR': ((.160, .065, .305), (.160, .042, .385), .048),
    'thighR': ((.125, .60, -.30), (.172, .39, -.225), .130), 'shinR': ((.174, .335, -.24), (.166, .22, -.395), .060), 'footR': ((.165, .16, -.41), (.165, .045, -.330), .046),
}, 1300, voxel=.0135, soften=4)

# Ears cupped forward, brow, nose and eyes; the jaw hangs on its own bone so it can snarl.
def ear(points, material, thick): sheet('earR', material, [[h(p) for p in row] for row in points], thick)
ear([[(.040, 1.045, .560), (.105, 1.055, .505), (.172, 1.000, .540)], [(.062, 1.150, .560), (.128, 1.170, .505), (.196, 1.110, .545)], [(.118, 1.262, .540), (.142, 1.275, .515), (.172, 1.250, .535)], [(.147, 1.322, .522), (.152, 1.325, .519), (.158, 1.321, .522)]], COAT, .012)
ear([[(.058, 1.050, .572), (.108, 1.060, .530), (.158, 1.018, .554)], [(.076, 1.146, .571), (.130, 1.162, .529), (.184, 1.112, .556)], [(.126, 1.238, .549), (.143, 1.246, .533), (.164, 1.230, .545)]], CREAM, .003)
ball('jaw', CREAM, h((0, .838, .735)), g((.044, .025, .112)), (.05, 0, 0), 8, 4)
ball('head', COAL, h((0, .905, .888)), g((.027, .022, .021)), (0, 0, 0), 7, 4)
for s in (-1, 1):
    ball('eyes', COAL, h((s * .084, .957, .682)), g((.044, .033, .026)), (0, s * .55, s * .30), 9, 4)
    ball('eyes', IRIS, h((s * .087, .957, .691)), g((.033, .027, .024)), (0, s * .55, s * .30), 9, 4)
    ball('eyes', COAL, h((s * .091, .957, .705)), g((.011, .023, .014)), (0, s * .55, s * .12), 6, 4)
    ball('eyes', GLINT, h((s * .084, .967, .716)), g((.0075, .0075, .005)), (0, 0, 0), 4, 3)
    tube('head', COAT, [h((s * .032, .976, .700)), h((s * .080, .997, .690)), h((s * .132, .985, .630))], g((.014, .018, .006)), 4)
    tube('head', IVORY, [h((s * .032, .868, .832)), h((s * .035, .828, .842))], (.0105, 0), 4)
# Fine tufts in rows, lying along the coat, break the outline where a fox is fluffiest.
def tuft(bone, material, root, tip, width): tube(bone, material, [root, tuple(a + (b - a) * .4 for a, b in zip(root, tip)), tip], [width * .8, width, 0], 3)
def fringe(bone, material, centre, radii, count, start, end, lean, length, width, turn=0):
    """Tufts round part of a ring in the x-y plane, leaning by `lean` (y, z)."""
    for i in range(count):
        a = start + (end - start) * (i + .5) / count; x, y = math.sin(a), math.cos(a); k = 1 + .22 * math.sin(i * 2.4 + turn)
        root = (centre[0] + x * radii[0], centre[1] + y * radii[1], centre[2]); tuft(bone, material, root, (root[0] + x * length * .45 * k, root[1] + (y * .45 + lean[0]) * length * k, root[2] + lean[1] * length * k), width)
pi = math.pi
fringe('head', COAT, h((0, .925, .535)), g((.140, .115)), 6, .35 * pi, .62 * pi, (-.35, -.75), .15, .034); fringe('head', COAT, h((0, .925, .535)), g((.140, .115)), 6, -.62 * pi, -.35 * pi, (-.35, -.75), .15, .034)
fringe('head', CREAM, h((0, .895, .590)), g((.135, .085)), 7, .52 * pi, .88 * pi, (-.45, -.55), .14, .032); fringe('head', CREAM, h((0, .895, .590)), g((.135, .085)), 7, -.88 * pi, -.52 * pi, (-.45, -.55), .14, .032)
fringe('neck', CREAM, (0, .755, .475), (.130, .125), 8, .60 * pi, 1.40 * pi, (-.80, .10), .13, .032)
fringe('chest', CREAM, (0, .635, .455), (.120, .115), 8, .58 * pi, 1.42 * pi, (-.85, .02), .13, .032, 1)
fringe('chest', CREAM, (0, .600, .30), (.150, .155), 7, .72 * pi, 1.28 * pi, (-.55, -.55), .10, .030, 2)
fringe('neck', COAT, (0, .815, .400), (.150, .140), 9, -.42 * pi, .42 * pi, (.05, -.95), .14, .032)
# Tail tufts start inside the brush and lie almost flat, so only their tips show.
for z, y, r, l in ((-.86, .70, .165, .22), (-1.02, .79, .165, .22)): fringe('tail2', COAT, (0, y, z), (r, r), 7, 0, 2 * pi, (.42, -.95), l, .060, z)
fringe('tail3', CREAM, (0, .90, -1.13), (.110, .105), 7, 0, 2 * pi, (.62, -.72), .21, .056); fringe('tail3', CREAM, (0, .985, -1.21), (.040, .040), 5, 0, 2 * pi, (.80, -.62), .19, .046)
for y, z in ((.56, -.40), (.47, -.375), (.40, -.32)): tuft('thighR', COAT, (.195, y, z), (.225, y - .085, z - .09), .030)
for y, z in ((.53, .19), (.45, .20)): tuft('armR', COAT, (.195, y, z), (.215, y - .08, z - .06), .026)

RUSSET, DEEP, PALE, SOCK = 0xa8481c, 0x6e2a12, 0xe2cda4, 0x2a1d19
bake_model((surface('coat', RUSSET, 0xc8642a, DEEP, 0xf0a866, .6, scale=2, fur=1., legs=.42, marks=(
                (0x6f2b12, (0, .90, -.12), (.105, .12, .66), .45), (PALE, (0, .44, .10), (.150, .125, .50), .25), (PALE, (0, .62, .53), (.135, .25, .150), .25),
                (PALE, h((0, .842, .79)), g((.090, .046, .24)), .22), (PALE, h((.105, .858, .615)), g((.080, .058, .100)), .25), (PALE, h((.050, .992, .690)), g((.024, .017, .03)), .4),
                (SOCK, (.160, .10, .32), (.12, .18, .16), .25), (SOCK, (.165, .10, -.37), (.12, .20, .17), .25), (PALE, (0, 1.02, -1.25), (.26, .19, .17), .2), (SOCK, h((.150, 1.31, .52)), (.13, .165, .13), .25))),
            surface('cream', PALE, 0xf2e4c4, 0xa88a62, 0xfff6df, .5, scale=2, fur=.8),
            surface('coal', 0x161110, 0x241c19, 0x0b0808, 0x3a302b, .3, scale=2),
            surface('iris', 0xe08a1e, 0, 0, 0, 0, glow=True), surface('glint', 0xfffaf0, 0, 0, 0, 0, glow=True),
            surface('ivory', 0xe9dfc2, 0xf8f1dc, 0x9a8a66, 0xffffff, .2, scale=2)), 3600, 860, map_size=384, roughness=.86, ground=('handL', 'handR', 'footL', 'footR'), uv_angle=66)

# --- Motion ----------------------------------------------------------------
FRONT, HIND = ('arm', 'fore', 'hand'), ('thigh', 'shin', 'foot')
def four(front=(0, 0, 0), hind=(0, 0, 0)):
    """Both front and both hind ankles at the same (forward, up, tilt)."""
    return {**both(**reach(*FRONT, *front)), **both(**reach(*HIND, *hind))}
def legs(at):
    """`at(name)` gives (forward, up, tilt) for armL, armR, thighL, thighR."""
    out = {}
    for bones in (FRONT, HIND):
        for side in 'LR': out |= {b + side: v for b, v in reach(*bones, *at(bones[0] + side)).items()}
    return out
REST = {**four(), 'chest': (0, 0, 0), 'neck': (0, 0, 0), 'head': (0, 0, 0), 'jaw': (0, 0, 0), 'body': (0, 0, 0), 'tail': (0, 0, 0), 'tail2': (0, 0, 0), 'tail3': (0, 0, 0), **both(ear=(0, 0, 0)), 'move': (0, 0, 0)}

def idle(t):
    w = t * math.tau; breath = math.sin(4 * w)
    sniff = keys(t, (0, {'a': (0, 0, 0)}), (.34, {'a': (0, 0, 0)}), (.42, {'a': (.34, .20, .10)}), (.56, {'a': (.38, -.18, -.08)}), (.66, {'a': (0, 0, 0)}), (1, {'a': (0, 0, 0)}))['a']
    twitch = lambda at: max(0, 1 - abs(t - at) / .018)
    return {**REST, 'chest': (.012 * breath, 0, 0), 'neck': (sniff[0] * .6 + .012 * breath, sniff[1] * .5 + .05 * math.sin(w), 0), 'head': (sniff[0] * .5 - .014 * breath, sniff[1] + .07 * math.sin(w), sniff[2] + .03 * math.sin(w)),
        'tail': (.05 * math.sin(2 * w), .16 * math.sin(2 * w), 0), 'tail2': (.05 * math.sin(2 * w - .7), .18 * math.sin(2 * w - .8), 0), 'tail3': (.05, .22 * math.sin(2 * w - 1.6), 0),
        'earL': (0, .5 * twitch(.22), .2 * twitch(.22)), 'earR': (0, -.5 * twitch(.78), -.2 * twitch(.78))}

def walk(t):
    # A fox's trot: diagonal pairs, back level, tail streaming.
    w = t * math.tau; phase = {'armL': 0, 'thighR': .02, 'armR': .5, 'thighL': .52}
    p = {**REST, **legs(lambda n: step(t + phase[n], .55, .50, .085))}
    p |= {'body': (0, .035 * math.sin(w), .02 * math.sin(w)), 'chest': (.015 * math.cos(2 * w), -.06 * math.sin(w), -.02 * math.sin(w)), 'neck': (.06 + .03 * math.cos(2 * w - .5), .03 * math.sin(w), 0), 'head': (-.04 - .035 * math.cos(2 * w - .5), .03 * math.sin(w), 0),
        'tail': (.10 + .04 * math.cos(2 * w), .13 * math.sin(w - .6), 0), 'tail2': (.04 * math.cos(2 * w - .8), .16 * math.sin(w - 1.3), 0), 'tail3': (-.12, .18 * math.sin(w - 2), 0), 'hop': (.010 * abs(math.sin(w)),)}
    return p

def run(t):
    # Bounding gallop: hinds drive together, back bows and stretches, all four clear the ground.
    w = t * math.tau; phase = {'armL': 0, 'armR': .08, 'thighL': .50, 'thighR': .57}
    def at(n): f, u, tilt = step(t + phase[n], .24, 2.0, .16); return f, u, tilt * 1.6
    p = {**REST, **legs(at)}; bow = math.cos(w - .9)
    p |= {'body': (-.10 * bow, 0, 0), 'chest': (.20 * bow, 0, 0), 'neck': (.20 - .10 * bow, 0, 0), 'head': (-.16 - .02 * bow, 0, 0), 'tail': (.34 + .16 * math.cos(w - 1.4), .04 * math.sin(w), 0), 'tail2': (.02 + .14 * math.cos(w - 2.1), .05 * math.sin(w - 1), 0), 'tail3': (-.24 + .12 * math.cos(w - 2.8), 0, 0),
        **both(ear=(-.45, 0, .15)), 'hop': (.075 * max(0, -math.sin(2 * w + .57) - .25),)}
    return p

LOW = {**REST, **four((.05, .075, 0), (-.03, .055, 0)), 'chest': (.10, 0, 0), 'neck': (.22, 0, 0), 'head': (-.24, 0, 0), 'jaw': (.20, 0, 0), 'tail': (-.10, 0, 0), 'tail2': (-.05, 0, 0), 'tail3': (.10, 0, 0), **both(ear=(-.42, 0, .22))}
def alert(t):
    # Low, ears flat, teeth showing.
    w = t * math.tau; growl = .5 + .5 * math.sin(2 * w)
    return {**LOW, 'chest': (.10 + .012 * math.sin(2 * w), 0, 0), 'head': (-.24 - .02 * growl, .04 * math.sin(w), .05 * math.sin(w)), 'jaw': (.16 + .10 * growl, 0, 0), 'tail': (-.10, .22 * math.sin(w), 0), 'tail2': (-.05, .24 * math.sin(w - .7), 0), 'tail3': (.10, .22 * math.sin(w - 1.4), 0)}

def attack(t):
    # Gather, spring and snap; the bite closes at .40.
    coil = {**LOW, **four((-.02, .10, 0), (.04, .12, 0)), 'chest': (-.06, .10, 0), 'neck': (-.14, .10, 0), 'head': (.04, .05, 0), 'jaw': (.30, 0, 0), 'move': (0, 0, -.09)}
    leap = {**LOW, **four((.20, .16, -.4), (-.13, .01, .2)), 'chest': (-.18, 0, 0), 'neck': (.10, 0, 0), 'head': (-.10, 0, 0), 'jaw': (.75, 0, 0), 'move': (0, 0, .18), 'tail': (.30, 0, 0)}
    bite = {**LOW, **four((.10, .05, 0), (-.10, .03, 0)), 'chest': (.14, 0, 0), 'neck': (.34, 0, .10), 'head': (-.10, 0, .20), 'jaw': (.02, 0, 0), 'move': (0, 0, .20)}
    shake = {**bite, 'neck': (.26, .16, -.12), 'head': (-.12, .18, -.22), 'move': (0, 0, .12)}
    return keys(t, (0, LOW), (.18, coil), (.33, leap), (.41, bite), (.56, shake), (1, LOW))

def hit(t):
    flinch = {**REST, **four((-.05, .07, 0), (.02, .09, 0)), 'chest': (-.10, .22, .08), 'neck': (-.20, .28, .12), 'head': (.16, .34, .26), 'jaw': (.34, 0, 0), 'move': (0, 0, -.11), 'tail': (-.35, -.2, 0), 'tail2': (-.2, -.2, 0), **both(ear=(-.6, 0, .3))}
    return keys(t, (0, REST), (.20, flinch), (.55, {**flinch, 'neck': (-.02, .08, .04), 'head': (.05, .10, .08), 'jaw': (.10, 0, 0), 'move': (0, 0, -.06)}), (1, REST))

def assist(t):
    # A sharp yip with the head thrown up.
    yip = {**REST, 'chest': (-.10, 0, 0), 'neck': (-.26, 0, 0), 'head': (-.22, 0, 0), 'jaw': (.50, 0, 0), 'tail': (-.20, 0, 0), 'tail2': (-.15, 0, 0), **both(ear=(-.15, 0, 0))}
    return keys(t, (0, REST), (.28, yip), (.40, {**yip, 'jaw': (.12, 0, 0)}), (.54, yip), (1, REST))

clip('idle', 210, idle); clip('walk', 20, walk); clip('run', 16, run); clip('alert', 66, alert); clip('attack', 20, attack); clip('hit', 12, hit); clip('assist', 24, assist)
for name, frame in (('idle', 0), ('idle', 95), ('walk', 5), ('walk', 15), ('run', 4), ('run', 12), ('attack', 8), ('hit', 3)):
    print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in ('handL', 'handR', 'footL', 'footR', 'jaw')})
export('elaris-wildlife')
