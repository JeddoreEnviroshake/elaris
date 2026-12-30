"""Builds the Stalker: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/stalker.py

The fast hunter. It stands on its toes like a hound, runs low with its claws
folded, and lunges with one leg thrown forward.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from raider_kit import *

BONES = {
    'hips': (None, (0, .92, -.08)), 'chest': ('hips', (0, 1.06, -.05)), 'head': ('chest', (0, 1.44, .09)), 'jaw': ('head', (0, 1.505, .16)),
    'tail': ('hips', (0, .94, -.17)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['thigh' + side] = ('hips', (s * .10, .90, -.07)); BONES['shin' + side] = ('thigh' + side, (s * .135, .60, .08))
    BONES['foot' + side] = ('shin' + side, (s * .125, .28, -.13))
    BONES['arm' + side] = ('chest', (s * .205, 1.335, .02)); BONES['fore' + side] = ('arm' + side, (s * .275, .99, -.06))
    BONES['hand' + side] = ('fore' + side, (s * .28, .68, .035))
# The skull is drawn at body scale below, then enlarged about the neck.
SKULL = 1.24
def skull(p): return tuple(c + (v - o) * SKULL for v, o, c in zip(p, (0, 1.44, .09), (0, 1.435, .11)))
def grown(r): return tuple(v * SKULL for v in r)
def head_tube(bone, material, points, radii, sides=6): tube(bone, material, [skull(p) for p in points], grown(radii), sides)
def head_ball(bone, material, at, radii, *rest): ball(bone, material, skull(at), grown(radii), *rest)
for bone in ('head', 'jaw'): BONES[bone] = (BONES[bone][0], skull(BONES[bone][1]))
begin('stalker', BONES)
out = splay(('armR', 'foreR', 'handR'), (.205, 1.335, .02), (0, 0, .60))
HIDE, PLATE, IVORY, LEATHER, BRONZE, COAL, EYE = range(7)

RIBS = ((0, 1.225, .005), (.170, .180, .150))
flesh(HIDE, [
    ((0, .925, -.08), (.128, .100, .120)), ((0, 1.05, -.045), (.100, .12, .088)), RIBS, ((.070, 1.275, .095), (.075, .060, .050)),
    ((.180, 1.340, .015), (.086, .078, .088)), ((0, 1.345, -.055), (.155, .092, .100)), ((0, 1.440, .075), (.078, .095, .090)),
    (skull((0, 1.555, .140)), grown((.086, .080, .112))), (skull((.046, 1.520, .165)), grown((.040, .046, .066))), (skull((0, 1.522, .255)), grown((.046, .038, .095))),
    (out((.28, .630, .050)), (.046, .056, .050)),
], [
    ([(.180, 1.340, .015)] + [out(p) for p in ((.248, 1.18, -.02), (.275, .99, -.06), (.283, .86, -.015), (.28, .68, .035))], [.084, .068, .046, .060, .034]),
    ([(.085, .935, -.08), (.128, .77, .015), (.135, .60, .080), (.131, .46, -.005), (.125, .28, -.130)], [.120, .102, .058, .060, .033]),
    ([(.125, .285, -.130), (.127, .160, -.070), (.130, .052, .000), (.132, .036, .085)], [.035, .032, .040, .036]),
], {
    'hips': ((0, .90, -.09), (0, .98, -.07), .135), 'chest': ((0, 1.14, -.02), (0, 1.32, -.03), .175), 'head': (skull((0, 1.53, .10)), skull((0, 1.52, .28)), .115),
    'armR': (out((.232, 1.26, .0)), out((.27, 1.03, -.05)), .068), 'foreR': (out((.277, .945, -.045)), out((.281, .72, .025)), .053), 'handR': (out((.28, .645, .045)), out((.28, .59, .06)), .046),
    'thighR': ((.108, .85, -.04), (.133, .65, .06), .098), 'shinR': ((.134, .55, .05), (.127, .33, -.10), .052), 'footR': ((.125, .25, -.115), (.131, .04, .06), .040),
}, 1040, voxel=.014, soften=4)

# Bare ribs, a narrow run of back plates and a mane of quills.
for s in (-1, 1):
    for i in range(4):
        y = 1.225 - i * .046; at, r = RIBS
        arc = [(x, y + .12 * (x - .02), at[2] + r[2] * math.sqrt(max(.03, 1 - (x / r[0]) ** 2 - ((y - at[1]) / r[1]) ** 2)) + .001) for x in (.022, .070, .112, .140)]
        tube('chest', PLATE, [(s * x, y_, z) for x, y_, z in arc], [.006, .011, .011, .005], 4)
for bone, y, z, turn, w, d in (('hips', .955, -.190, -1.35, .076, .064), ('chest', 1.075, -.130, -1.62, .076, .072), ('chest', 1.200, -.142, -1.62, .094, .078),
        ('chest', 1.315, -.148, -1.30, .110, .080), ('chest', 1.410, -.085, -.70, .098, .080)):
    ball(bone, PLATE, (0, y, z), (w, .042, d), (turn, 0, 0), 8, 3, .55)
for x, y, z, dx, dy, dz, r in ((0, 1.225, -.170, 0, .060, -.115, .020), (0, 1.335, -.180, 0, .115, -.125, .022), (0, 1.430, -.120, 0, .165, -.110, .022),
        (.055, 1.385, -.120, .045, .130, -.125, .019), (-.055, 1.385, -.120, -.045, .130, -.125, .019)):
    tube('chest', PLATE if x else IVORY, [(x, y, z), (x + dx, y + dy, z + dz)], [r, 0], 5)
# A narrow hound's skull under tall swept horns.
head_ball('head', PLATE, (0, 1.590, .115), (.090, .052, .120), (.08, 0, 0), 10, 4, .55)
head_ball('head', PLATE, (0, 1.552, .265), (.030, .020, .088), (.16, 0, 0), 6, 4, .55)
for s in (-1, 1):
    head_tube('head', PLATE, [(s * .012, 1.578, .235), (s * .054, 1.602, .205), (s * .094, 1.608, .125)], [.011, .017, .009], 5)
    head_ball('head', COAL, (s * .055, 1.565, .205), (.036, .029, .024), (0, s * .5, s * .30), 7, 3)
    head_ball('head', EYE, (s * .060, 1.566, .222), (.026, .0165, .014), (0, s * .5, s * .36), 7, 3)
    head_tube('head', PLATE, [(s * .046, 1.620, .090), (s * .078, 1.735, .030), (s * .092, 1.880, -.075)], [.034, .024, 0], 6)
    head_tube('head', IVORY, [(s * .076, 1.600, .070), (s * .128, 1.685, -.010), (s * .140, 1.775, -.115)], [.026, .017, 0], 6)
    head_tube('head', PLATE, [(s * .078, 1.545, .090), (s * .128, 1.545, .010), (s * .145, 1.500, -.070)], [.026, .017, 0], 5)
    for x, z, n in ((.014, .338, .046), (.030, .305, .034), (.036, .260, .028)): head_tube('head', IVORY, [(s * x, 1.505, z), (s * x * 1.05, 1.505 - n, z + .004)], [.0090, 0], 4)
    head_tube('jaw', IVORY, [(s * .026, 1.480, .300), (s * .036, 1.515, .328), (s * .034, 1.548, .330)], [.0100, .0080, 0], 4)
    head_tube('jaw', IVORY, [(s * .034, 1.480, .245), (s * .037, 1.512, .252)], [.0080, 0], 4)
head_ball('head', COAL, (0, 1.532, .346), (.017, .014, .012), (0, 0, 0), 6, 3)
head_ball('head', COAL, (0, 1.498, .240), (.036, .014, .088), (0, 0, 0), 7, 3)
head_ball('jaw', HIDE, (0, 1.474, .232), (.040, .019, .096), (-.04, 0, 0), 8, 4)
# A bony tail for balance.
tube('tail', HIDE, [(0, .945, -.150), (0, .890, -.285), (0, .885, -.410), (0, .945, -.530)], [.052, .036, .022, 0], 6)
for y, z, r in ((.925, -.255, .017), (.912, -.340, .015), (.915, -.425, .012)): tube('tail', PLATE, [(0, y, z), (0, y + .055, z - .050)], [r, 0], 4)
# Straps and rags.
for s in (-1, 1): tube('chest', LEATHER, [(s * .010, 1.075, .050), (s * .070, 1.19, .135), (s * .118, 1.32, .100), (s * .115, 1.415, .0)], [.013, .015, .016, .014], 4)
drum('hips', LEATHER, (0, .985, -.065), .118, .034, 10, 'y', .112)
drum('hips', BRONZE, (0, .987, .046), .026, .018, 7, 'z')
for x, drop, w in ((-.058, .25, .050), (0, .33, .054), (.058, .22, .050)):
    block('hips', LEATHER, (x, .975 - drop / 2, .052 - abs(x) * .40), (w, drop, .010), (1.2, 1), 0, turn=(-.05, x * 5, x * .5))
# Right side; bake_model() mirrors it.
ball('armR', PLATE, (.222, 1.375, .015), (.094, .056, .098), (-.10, 0, -.52), 8, 3, .55)
ball('armR', PLATE, (.268, 1.285, .000), (.064, .040, .074), (-.10, 0, -1.12), 7, 3, .55)
for x, y, z in ((.215, 1.420, -.020), (.268, 1.375, -.025)): tube('armR', IVORY, [(x, y, z), (x + .045, y + .095, z - .095)], [.021, 0], 5)
tube('foreR', PLATE, [(.276, 1.000, -.095), (.280, 1.030, -.160), (.282, 1.095, -.215)], [.026, .017, 0], 5)  # elbow spur
drum('foreR', LEATHER, (.283, .830, -.004), .063, .095, 7, 'y', .066)
drum('foreR', BRONZE, (.281, .745, .020), .049, .022, 7, 'y')
ball('handR', PLATE, (.281, .650, .085), (.044, .022, .054), (.95, 0, 0), 7, 3, .55)
for i in (-1, 0, 1):
    x = .280 + i * .034
    tube('handR', HIDE, [(x, .600, .062), (x + i * .008, .540, .088)], [.021, .018], 5)
    tube('handR', IVORY, [(x + i * .008, .552, .084), (x + i * .016, .430, .112), (x + i * .018, .315, .098), (x + i * .012, .215, .050)], [.0185, .0165, .0110, 0], 5)
tube('handR', IVORY, [(.238, .625, .070), (.224, .555, .115), (.232, .500, .125)], [.0165, .0120, 0], 5)
ball('thighR', PLATE, (.139, .625, .128), (.048, .024, .062), (1.25, 0, -.05), 7, 3, .6)
tube('shinR', PLATE, [(.126, .300, -.150), (.127, .335, -.215)], [.024, 0], 5)  # heel spur
drum('footR', LEATHER, (.1255, .205, -.092), .042, .045, 7, 'y', .046)
for i in (-1, 0, 1): tube('footR', IVORY, [(.132 + i * .028, .032, .102), (.132 + i * .034, .028, .142), (.132 + i * .037, .004, .172)], [.0150, .0115, 0], 4)

bake_model((surface('hide', 0x4d4e54, 0x6f7076, 0x1f2024, 0x93949a, .55, scale=1.4, under=0x7e7d80, scales=.14),
            surface('plate', 0x6e7072, 0x9d9f9e, 0x2d2e31, 0xc9cbc6, .8, scale=1.5),
            surface('ivory', 0xcdbf97, 0xe8dcb8, 0x756243, 0xf8f1d8, .3, scale=2),
            surface('leather', 0x3b2420, 0x573731, 0x17100f, 0x7d5a4c, .6, scale=2),
            surface('bronze', 0x7d5b2a, 0xa98243, 0x2f3a30, 0xe6c27c, .4, scale=2),
            surface('coal', 0x15171d, 0x222630, 0x0b0c10, 0x323845, .2, scale=2),
            surface('eye', 0x5a9fc8, 0, 0, 0, 0, glow=True)), 3400, 840, map_size=384, ground=('footL', 'footR'), uv_angle=66)

# --- Motion: positive x pitches forward and down; a hanging arm swings forward on negative. ---
HANG = {**both(arm=(-.52, 0, .06), fore=(-.42, 0, 0), hand=(.22, 0, 0), thigh=(-.20, 0, .06), shin=(.22, 0, 0), foot=(-.10, 0, 0)),
    'hips': (.08, 0, 0), 'chest': (.18, 0, 0), 'head': (-.24, 0, 0), 'jaw': (.04, 0, 0), 'tail': (-.10, 0, 0), 'move': (0, 0, 0)}
# Coiled low with its claws thrown wide, then a lunge onto the left leg.
COILED = {**HANG, **both(arm=(-2.05, 0, -.85), fore=(-.72, 0, 0), hand=(.55, 0, 0), thigh=(-.74, 0, .14), shin=(.86, 0, 0), foot=(-.40, 0, 0)),
    'hips': (.02, 0, 0), 'chest': (-.24, 0, 0), 'head': (.10, 0, 0), 'jaw': (.46, 0, 0), 'tail': (.35, 0, 0), 'move': (0, 0, -.16)}
PEAK = {**COILED, **both(arm=(-2.25, 0, -.95), fore=(-.86, 0, 0), hand=(.66, 0, 0), thigh=(-.84, 0, .15), shin=(.98, 0, 0), foot=(-.44, 0, 0)), 'chest': (-.30, 0, 0), 'move': (0, 0, -.20)}
STRUCK = {**HANG, **both(arm=(-1.24, 0, -.16), fore=(-.26, 0, 0), hand=(.10, 0, 0)),
    'thighL': (-1.20, 0, -.10), 'shinL': (.86, 0, 0), 'footL': (-.30, 0, 0), 'thighR': (.10, 0, .10), 'shinR': (.62, 0, 0), 'footR': (-.30, 0, 0),
    'hips': (.42, .10, 0), 'chest': (.44, -.06, 0), 'head': (-.62, 0, 0), 'jaw': (.14, 0, 0), 'tail': (-.55, 0, 0), 'move': (0, 0, .22)}

def idle(t):
    # Never still: weight shifting, head snapping from one sound to the next.
    w = t * math.tau; breath = math.sin(4 * w)
    look = keys(t, (0, {'a': (0, 0, 0)}), (.10, {'a': (0, 0, 0)}), (.14, {'a': (-.06, .55, .05)}), (.34, {'a': (-.04, .48, .16)}), (.39, {'a': (.12, .05, 0)}),
        (.52, {'a': (.14, 0, 0)}), (.56, {'a': (-.08, -.60, -.05)}), (.78, {'a': (-.05, -.52, -.16)}), (.84, {'a': (0, 0, 0)}), (1, {'a': (0, 0, 0)}))['a']
    p = {**HANG, 'hips': (.08, .06 * math.sin(w), .03 * math.sin(w)), 'chest': (.18 + .03 * breath, .08 * math.sin(w), 0),
        'head': (-.24 + look[0] - .02 * breath, look[1], look[2]), 'jaw': (.07 + .05 * breath, 0, 0), 'tail': (-.10 + .06 * math.sin(2 * w), .32 * math.sin(w - .6), 0)}
    for side, s in (('L', -1), ('R', 1)):
        curl = max(0, math.sin(3 * w + s))
        p['arm' + side] = (-.52 + .04 * breath, 0, s * (.06 + .02 * breath)); p['hand' + side] = (.22 - .20 * curl, 0, 0)
        p['thigh' + side] = (-.20, 0, s * .06 - .03 * math.sin(w))
    return p

def walk(t):
    # A low lope: body level, claws folded clear of the ground, tail streaming.
    w = t * math.tau; p = {**HANG, 'jaw': (.16, 0, 0)}
    for side, turn in (('L', 0), ('R', .5)):
        u = (t + turn) * math.tau; swing, lift = math.sin(u), max(0, math.cos(u)); s = 1 if side == 'R' else -1
        p['thigh' + side] = (-.62 - .72 * swing, 0, s * .05); p['shin' + side] = (.46 + .70 * lift, 0, 0); p['foot' + side] = (-.18 + .34 * swing + .30 * lift, 0, 0)
        p['arm' + side] = (-.78 + .74 * swing, 0, s * .12); p['fore' + side] = (-.82 - .30 * max(0, -math.cos(u)), 0, 0); p['hand' + side] = (.05, 0, 0)
    p['hips'] = (.46 + .05 * math.cos(2 * w), .10 * math.sin(w), .04 * math.sin(w)); p['chest'] = (.34 - .06 * math.cos(2 * w), -.20 * math.sin(w), -.07 * math.sin(w))
    p['head'] = (-.72 + .05 * math.cos(2 * w - .6), .10 * math.sin(w), .03 * math.sin(w)); p['tail'] = (-.40 + .12 * math.sin(2 * w - 1), .14 * math.sin(w - 1), 0)
    p['hop'] = (.030 * abs(math.sin(w)),)
    return p

def windup(t):
    # The claws arrive exactly at t = 1, when the simulation lands the hit.
    if t <= .80: return keys(t, (0, HANG), (.50, COILED), (.80, PEAK))
    k = ((t - .80) / .20) ** 1.6
    return {b: tuple(x + (y - x) * k for x, y in zip(PEAK[b], STRUCK[b])) for b in PEAK}

def opened(t):
    # Overstretched on one leg, claws caught, wrenching to get free.
    slump = {**STRUCK, 'chest': (.46, 0, .04), 'head': (-.34, .10, .10), 'jaw': (.30, 0, 0), 'tail': (-.30, .20, 0)}
    tug = {**STRUCK, 'hips': (.36, .16, 0), 'chest': (.32, .16, .06), 'head': (-.40, -.24, -.08), 'jaw': (.42, 0, 0), 'tail': (-.30, -.30, 0), 'move': (0, 0, .15)}
    other = {**tug, 'chest': (.32, -.18, -.06), 'head': (-.40, .26, .08), 'tail': (-.30, .32, 0)}
    return keys(t, (0, STRUCK), (.24, slump), (.46, tug), (.60, slump), (.80, other), (1, slump))

def stagger(t):
    knocked = {**HANG, **both(arm=(-.55, 0, 1.10), fore=(-.70, 0, 0), hand=(-.10, 0, 0)),
        'thighL': (-.80, 0, -.14), 'shinL': (.62, 0, 0), 'footL': (-.10, 0, 0), 'thighR': (-.10, 0, .16), 'shinR': (.62, 0, 0), 'footR': (-.36, 0, 0),
        'hips': (-.16, .16, .08), 'chest': (-.36, .26, .16), 'head': (-.40, .34, .26), 'jaw': (.52, 0, 0), 'tail': (.45, .30, 0), 'move': (0, 0, -.22)}
    reel = {**knocked, **both(arm=(-.40, 0, .50), fore=(-.55, 0, 0), hand=(.10, 0, 0), thigh=(-.46, 0, .14), shin=(.56, 0, 0), foot=(-.26, 0, 0)),
        'hips': (.06, -.12, -.08), 'chest': (.14, -.24, -.16), 'head': (.10, -.26, -.24), 'jaw': (.24, 0, 0), 'tail': (.05, -.35, 0), 'move': (0, 0, -.17)}
    return keys(t, (0, HANG), (.22, knocked), (.60, reel), (1, {**reel, 'chest': (.20, .06, .05), 'head': (-.06, .10, .08), 'tail': (-.05, .10, 0), 'move': (0, 0, -.10)}))

def attack(t):
    # Left, right: fast crossing slashes.
    w = t * math.tau
    p = {**HANG, **both(thigh=(-.52, 0, .10), shin=(.60, 0, 0), foot=(-.30, 0, 0)), 'hips': (.18, .10 * math.sin(w), 0), 'tail': (-.20, -.30 * math.sin(w), 0),
        'chest': (.26, .38 * math.sin(w), .06 * math.sin(w)), 'head': (-.36, -.34 * math.sin(w), 0), 'jaw': (.28 + .14 * math.sin(2 * w), 0, 0)}
    for side, offset in (('L', 0), ('R', .5)):
        s = 1 if side == 'R' else -1
        a = keys((t + offset) % 1, (0, {'a': (-1.15, -.9, .20)}), (.30, {'a': (-1.95, -1.0, -.45)}), (.50, {'a': (-.95, -.25, -.30)}), (1, {'a': (-1.15, -.9, .20)}))['a']
        p['arm' + side] = (a[0], 0, s * a[2]); p['fore' + side] = (a[1], 0, 0); p['hand' + side] = (.15, 0, 0)
    return p

clip('idle', 120, idle); clip('walk', 10, walk); clip('windup', 24, windup)
clip('open', 18, opened); clip('stagger', 15, stagger); clip('attack', 12, attack)
for name, frame in (('idle', 0), ('walk', 0), ('walk', 2), ('walk', 5), ('walk', 8), ('windup', 19), ('windup', 24), ('open', 4), ('open', 8), ('stagger', 4)):
    print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in ('handL', 'handR', 'footL', 'footR', 'head')})
export()
