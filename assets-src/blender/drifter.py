"""Builds the Drifter: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/drifter.py

A gaunt, stooped wanderer with arms to its shins and a bundle of sticks on its
back. The first thing that fights back, so every move is slow and easy to read.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from raider_kit import *

BONES = {
    'hips': (None, (0, .74, -.04)), 'chest': ('hips', (0, .90, -.04)), 'head': ('chest', (0, 1.23, .04)), 'jaw': ('head', (0, 1.295, .10)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['thigh' + side] = ('hips', (s * .10, .72, -.03)); BONES['shin' + side] = ('thigh' + side, (s * .125, .42, .045))
    BONES['foot' + side] = ('shin' + side, (s * .115, .095, -.045))
    BONES['arm' + side] = ('chest', (s * .215, 1.16, -.02)); BONES['fore' + side] = ('arm' + side, (s * .27, .84, -.055))
    BONES['hand' + side] = ('fore' + side, (s * .275, .55, .015))
# The skull is drawn upright below, then carried big, low and forward of the hump.
SKULL = 1.34
def skull(p): return tuple(c + (v - o) * SKULL for v, o, c in zip(p, (0, 1.25, .04), (0, 1.185, .115)))
def grown(r): return tuple(v * SKULL for v in r)
def head_tube(bone, material, points, radii, sides=6): tube(bone, material, [skull(p) for p in points], grown(radii), sides)
def head_ball(bone, material, at, radii, *rest): ball(bone, material, skull(at), grown(radii), *rest)
for bone in ('head', 'jaw'): BONES[bone] = (BONES[bone][0], skull(BONES[bone][1]))
begin('drifter', BONES)
out = splay(('armR', 'foreR', 'handR'), (.215, 1.16, -.02), (0, 0, .65))
HIDE, PLATE, IVORY, LEATHER, BRONZE, COAL, WOOD, EYE = range(8)

RIBS = ((0, 1.03, -.02), (.190, .165, .145))
flesh(HIDE, [
    ((0, .76, -.04), (.146, .105, .118)), ((0, .89, -.035), (.128, .11, .100)), RIBS, ((.080, 1.085, .070), (.085, .062, .050)),
    ((.195, 1.150, -.02), (.100, .088, .100)), ((0, 1.150, -.105), (.180, .110, .110)), ((0, 1.180, .060), (.095, .100, .105)),
    (skull((0, 1.365, .095)), grown((.094, .090, .112))), (skull((.054, 1.325, .125)), grown((.044, .050, .060))), (skull((0, 1.315, .195)), grown((.052, .044, .072))),
    (out((.275, .490, .030)), (.058, .064, .058)),
], [
    ([(.185, 1.150, -.02)] + [out(p) for p in ((.25, 1.01, -.04), (.27, .84, -.055), (.278, .71, -.018), (.275, .55, .015))], [.096, .078, .056, .076, .044]),
    ([(.085, .765, -.04), (.120, .60, .008), (.125, .42, .045), (.122, .285, -.012), (.115, .11, -.045)], [.112, .098, .062, .068, .042]),
    ([(.115, .044, -.078), (.118, .050, .015), (.124, .038, .105)], [.044, .056, .044]),
], {
    'hips': ((0, .74, -.05), (0, .82, -.04), .14), 'chest': ((0, .97, -.03), (0, 1.13, -.07), .185), 'head': (skull((0, 1.35, .07)), skull((0, 1.33, .20)), .125),
    'armR': (out((.24, 1.09, -.03)), out((.266, .87, -.05)), .064), 'foreR': (out((.272, .80, -.045)), out((.276, .59, .01)), .052), 'handR': (out((.275, .51, .02)), out((.275, .46, .04)), .044),
    'thighR': ((.105, .68, -.03), (.123, .46, .035), .085), 'shinR': ((.125, .38, .03), (.117, .14, -.038), .052), 'footR': ((.115, .045, -.05), (.122, .034, .09), .042),
}, 1040, voxel=.013, soften=4)

# Bare ribs, a crusted spine, and spines swept back off the shoulders.
for s in (-1, 1):
    for i in range(4):
        y = 1.055 - i * .042; at, r = RIBS
        arc = [(x, y + .10 * (x - .02) , at[2] + r[2] * math.sqrt(max(.03, 1 - (x / r[0]) ** 2 - ((y - at[1]) / r[1]) ** 2)) + .001) for x in (.022, .075, .120, .150)]
        tube('chest', PLATE, [(s * x, y_, z) for x, y_, z in arc], [.006, .011, .011, .005], 4)
for bone, y, z, turn, w, d in (('hips', .775, -.158, -1.60, .090, .062), ('chest', .885, -.142, -1.75, .096, .070), ('chest', .995, -.182, -1.70, .124, .076),
        ('chest', 1.110, -.214, -1.35, .148, .082), ('chest', 1.215, -.160, -.70, .140, .086)):
    ball(bone, PLATE, (0, y, z), (w, .050, d), (turn, 0, 0), 8, 3, .55)
for y, z, dy, dz in ((1.015, -.225, .035, -.095), (1.135, -.255, .085, -.095), (1.250, -.185, .125, -.080)):
    tube('chest', IVORY, [(0, y, z), (0, y + dy, z + dz)], [.026, 0], 5)
# A long skull: heavy brow, sunken eyes, bared teeth and a drooping crest.
head_ball('head', PLATE, (0, 1.405, .070), (.100, .058, .120), (-.05, 0, 0), 10, 4, .55)
head_ball('head', PLATE, (0, 1.365, .195), (.026, .018, .058), (.62, 0, 0), 6, 4, .55)
for s in (-1, 1):
    head_tube('head', PLATE, [(s * .010, 1.392, .205), (s * .054, 1.412, .192), (s * .096, 1.402, .125)], [.012, .018, .010], 5)
    head_ball('head', COAL, (s * .050, 1.372, .182), (.033, .028, .022), (0, 0, s * .22), 7, 3)
    head_ball('head', EYE, (s * .051, 1.372, .198), (.020, .013, .012), (0, s * .3, s * .28), 7, 3)
    head_tube('head', PLATE, [(s * .040, 1.450, .080), (s * .070, 1.515, .000), (s * .082, 1.555, -.110)], [.030, .020, 0], 6)
    head_tube('head', IVORY, [(s * .078, 1.425, .060), (s * .130, 1.470, -.020), (s * .150, 1.475, -.120)], [.026, .017, 0], 6)
    head_tube('head', PLATE, [(s * .088, 1.365, .060), (s * .140, 1.355, -.010), (s * .160, 1.300, -.085)], [.028, .018, 0], 5)
    head_tube('head', PLATE, [(s * .080, 1.340, .110), (s * .066, 1.300, .180), (s * .030, 1.285, .232)], [.020, .017, .010], 5)
    for x, z, n in ((.012, .240, .040), (.032, .230, .046), (.050, .208, .034)): head_tube('head', IVORY, [(s * x, 1.300, z), (s * x * 1.04, 1.300 - n, z + .002)], [.0090, 0], 4)
    for x, z in ((.022, .236), (.043, .216)): head_tube('jaw', IVORY, [(s * x, 1.262, z - .006), (s * x * 1.05, 1.300, z + .006)], [.0080, 0], 4)
head_ball('head', COAL, (0, 1.287, .165), (.044, .020, .066), (0, 0, 0), 7, 3)
head_ball('jaw', HIDE, (0, 1.254, .160), (.052, .022, .076), (-.05, 0, 0), 8, 4)
# What it picked up along the way: straps, a torn apron, sticks for a fire.
for s in (-1, 1): tube('chest', LEATHER, [(s * .010, .905, .072), (s * .085, 1.02, .124), (s * .145, 1.15, .078), (s * .135, 1.245, -.03)], [.013, .015, .016, .014], 4)
drum('hips', LEATHER, (0, .795, -.04), .148, .038, 10, 'y', .142)
drum('hips', BRONZE, (0, .797, .102), .030, .018, 7, 'z')
for x, drop, w in ((-.088, .20, .050), (-.036, .29, .052), (.020, .24, .052), (.074, .27, .050)):
    block('hips', LEATHER, (x, .785 - drop / 2, .102 - abs(x) * .42), (w, drop, .010), (1.2, 1), 0, turn=(-.07, x * 5, x * .5))
for x, drop in ((-.05, .24), (.05, .19)): block('hips', LEATHER, (x, .785 - drop / 2, -.176), (.085, drop, .010), (1.1, 1), 0, turn=(.06, 0, 0))
for y, z, n, lean, r in ((.895, -.232, .46, .06, .020), (.935, -.222, .40, -.05, .017), (.905, -.270, .42, -.02, .018), (.945, -.260, .36, .09, .014)):
    tube('chest', WOOD, [(-n / 2, y - lean * n / 2, z), (.02, y + .006, z - .004), (n / 2, y + lean * n / 2, z)], [r * .8, r, r * .7], 5)
for x in (-.085, .085): drum('chest', LEATHER, (x, .920, -.244), .050, .022, 7, 'x')
# Right side; bake_model() mirrors it.
ball('armR', PLATE, (.232, 1.195, -.025), (.108, .064, .110), (-.12, 0, -.50), 8, 3, .55)
ball('armR', PLATE, (.284, 1.095, -.035), (.074, .046, .084), (-.12, 0, -1.10), 7, 3, .55)
for x, y, z in ((.220, 1.245, -.055), (.285, 1.200, -.060)): tube('armR', IVORY, [(x, y, z), (x + .045, y + .085, z - .085)], [.024, 0], 5)
ball('foreR', PLATE, (.270, .850, -.106), (.046, .026, .056), (-1.5, 0, 0), 7, 3, .6)
drum('foreR', LEATHER, (.277, .680, -.012), .074, .085, 7, 'y', .078)
drum('foreR', BRONZE, (.276, .605, .004), .060, .024, 7, 'y')
for i in (-1, 0, 1):
    x = .275 + i * .038
    tube('handR', HIDE, [(x, .470, .038), (x + i * .008, .405, .070)], [.024, .020], 5)
    tube('handR', IVORY, [(x + i * .008, .415, .068), (x + i * .014, .335, .086), (x + i * .012, .255, .056)], [.0200, .0145, 0], 5)
tube('handR', IVORY, [(.226, .505, .056), (.214, .435, .104), (.224, .385, .112)], [.0185, .0135, 0], 5)
ball('thighR', PLATE, (.127, .440, .100), (.056, .028, .064), (1.35, 0, -.05), 7, 3, .6)
drum('shinR', LEATHER, (.117, .150, -.036), .052, .050, 7, 'y', .058)
for i in (-1, 0, 1): tube('footR', IVORY, [(.122 + i * .027, .030, .118), (.122 + i * .032, .022, .152), (.122 + i * .034, .004, .176)], [.0135, .0100, 0], 4)

bake_model((surface('hide', 0x6b5a42, 0x8d7b5e, 0x2a221a, 0xa89a7c, .55, scale=1.5, under=0x958466, scales=.16),
            surface('plate', 0x8a8166, 0xb5ab8c, 0x3a3428, 0xd8cfae, .8, scale=1.6),
            surface('ivory', 0xc9bd98, 0xe6dcbc, 0x756243, 0xf8f1d8, .3, scale=2),
            surface('leather', 0x4b271c, 0x6b3b2a, 0x1e100c, 0x8f583e, .6, scale=2),
            surface('bronze', 0x7d5b2a, 0xa98243, 0x2f3a30, 0xe6c27c, .4, scale=2),
            surface('coal', 0x1d1718, 0x2b2222, 0x0f0c0d, 0x3a2e2c, .2, scale=2),
            surface('wood', 0x5b4128, 0x7d5d3b, 0x271a10, 0xa8875c, .8, scale=2.4),
            surface('eye', 0xb8402a, 0, 0, 0, 0, glow=True)), 3400, 840, map_size=384, ground=('footL', 'footR'), uv_angle=66)

# --- Motion: positive x pitches forward and down; a hanging arm swings forward on negative. ---
HANG = {**both(arm=(-.34, 0, .04), fore=(-.26, 0, 0), hand=(.12, 0, 0), thigh=(-.34, 0, .05), shin=(.52, 0, 0), foot=(-.22, 0, 0)),
    'hips': (.10, 0, 0), 'chest': (.22, 0, 0), 'head': (-.24, 0, 0), 'jaw': (.05, 0, 0), 'move': (0, 0, 0)}
RAISED = {**HANG, **both(arm=(-2.15, 0, -.62), fore=(-.80, 0, 0), hand=(.65, 0, 0), thigh=(-.20, 0, .10), shin=(.34, 0, 0), foot=(-.02, 0, 0)),
    'hips': (-.12, 0, 0), 'chest': (-.28, 0, 0), 'head': (.30, 0, 0), 'jaw': (.42, 0, 0), 'move': (0, 0, -.08)}
PEAK = {**RAISED, **both(arm=(-2.38, 0, -.70), fore=(-.95, 0, 0), hand=(.80, 0, 0), thigh=(-.16, 0, .10), shin=(.26, 0, 0), foot=(.02, 0, 0)), 'chest': (-.36, 0, 0)}
STRUCK = {**HANG, **both(arm=(-1.22, 0, -.05), fore=(-.10, 0, 0), hand=(.12, 0, 0), thigh=(-.80, 0, .10), shin=(.86, 0, 0), foot=(-.42, 0, 0)),
    'hips': (.36, 0, 0), 'chest': (.56, 0, 0), 'head': (-.42, 0, 0), 'jaw': (.12, 0, 0), 'move': (0, 0, .10)}

def idle(t):
    # Swaying on its feet, half asleep, until something makes it look up.
    w = t * math.tau; breath = math.sin(3 * w)
    look = keys(t, (0, {'head': (0, 0, 0)}), (.18, {'head': (.16, .10, .10)}), (.34, {'head': (.18, .06, .08)}), (.42, {'head': (-.12, .46, .02)}),
        (.60, {'head': (-.10, .38, .02)}), (.72, {'head': (.04, -.34, -.10)}), (.86, {'head': (.08, -.28, -.10)}), (1, {'head': (0, 0, 0)}))['head']
    p = {**HANG, 'hips': (.10, 0, .025 * math.sin(w)), 'chest': (.22 + .028 * breath, .07 * math.sin(w), .035 * math.sin(w - .5)),
        'head': (-.24 + look[0] - .02 * breath, look[1], look[2]), 'jaw': (.07 + .03 * breath, 0, 0)}
    for side, s in (('L', -1), ('R', 1)):
        p['arm' + side] = (-.34 + .05 * math.sin(w - .8 + s * .4), 0, s * (.04 + .015 * breath)); p['fore' + side] = (-.26 + .05 * math.sin(w - 1.4 + s * .4), 0, 0)
        p['thigh' + side] = (-.34, 0, s * .05 - .025 * math.sin(w))
    return p

def walk(t):
    # A shamble: the arms swing late and loose, and the head hangs.
    w = t * math.tau; p = {**HANG, 'jaw': (.09, 0, 0)}
    for side, turn in (('L', 0), ('R', .5)):
        u = (t + turn) * math.tau; swing, lift = math.sin(u), max(0, math.cos(u)); s = 1 if side == 'R' else -1
        p['thigh' + side] = (-.32 - .50 * swing, 0, s * .04); p['shin' + side] = (.48 + .60 * lift, 0, 0); p['foot' + side] = (-.18 + .22 * swing + .15 * lift, 0, 0)
        late = math.sin(u - .7)
        p['arm' + side] = (-.42 + .40 * late, 0, s * .07); p['fore' + side] = (-.32 + .20 * math.sin(u - 1.5), 0, 0); p['hand' + side] = (.14 + .16 * math.sin(u - 2.1), 0, 0)
    p['hips'] = (.08, .12 * math.sin(w), .05 * math.sin(w)); p['chest'] = (.32 + .04 * math.cos(2 * w), -.22 * math.sin(w - .2), -.09 * math.sin(w))
    p['head'] = (-.30 + .06 * math.cos(2 * w - .8), .10 * math.sin(w), .07 * math.sin(w - .5)); p['hop'] = (.012 * abs(math.sin(w)),)
    return p

def windup(t):
    # The claws arrive exactly at t = 1, when the simulation lands the hit.
    if t <= .80: return keys(t, (0, HANG), (.55, RAISED), (.80, PEAK))
    k = ((t - .80) / .20) ** 1.6
    return {b: tuple(x + (y - x) * k for x, y in zip(PEAK[b], STRUCK[b])) for b in PEAK}

def opened(t):
    # Doubled over and winded, heaving at claws stuck in the dirt: the long counter window.
    slump = {**STRUCK, 'chest': (.60, 0, .03), 'head': (-.02, 0, .10), 'jaw': (.26, 0, 0)}
    tug = {**STRUCK, 'chest': (.44, .14, .06), 'head': (-.20, .16, .10), 'jaw': (.34, 0, 0), 'move': (0, 0, .05)}
    other = {**tug, 'chest': (.44, -.14, -.06), 'head': (-.20, -.16, -.10)}
    return keys(t, (0, STRUCK), (.16, slump), (.30, tug), (.42, slump), (.56, other), (.68, slump), (.80, tug), (1, {**slump, 'head': (-.02, 0, -.08)}))

def stagger(t):
    knocked = {**HANG, **both(arm=(-.45, 0, 1.15), fore=(-.45, 0, 0), hand=(-.10, 0, 0), thigh=(-.38, 0, .14), shin=(.50, 0, 0), foot=(0, 0, 0)),
        'hips': (-.18, .12, .06), 'chest': (-.36, .22, .14), 'head': (-.36, .28, .22), 'jaw': (.48, 0, 0), 'move': (0, 0, -.18)}
    reel = {**knocked, **both(arm=(-.20, 0, .55), fore=(-.40, 0, 0), hand=(0, 0, 0), thigh=(-.30, 0, .12), shin=(.44, 0, 0), foot=(-.04, 0, 0)),
        'hips': (-.04, -.10, -.06), 'chest': (.10, -.20, -.14), 'head': (.20, -.22, -.22), 'jaw': (.22, 0, 0), 'move': (0, 0, -.14)}
    return keys(t, (0, HANG), (.22, knocked), (.60, reel), (1, {**reel, 'chest': (.16, .06, .05), 'head': (.14, .10, .08), 'move': (0, 0, -.09)}))

def attack(t):
    # Left, right: slow alternating rakes.
    w = t * math.tau
    p = {**HANG, **both(thigh=(-.28, 0, .07), shin=(.38, 0, 0), foot=(-.10, 0, 0)), 'hips': (.08, .06 * math.sin(w), 0),
        'chest': (.24, .32 * math.sin(w), .06 * math.sin(w)), 'head': (-.18, -.24 * math.sin(w), 0), 'jaw': (.26 + .12 * math.sin(2 * w), 0, 0)}
    for side, offset in (('L', 0), ('R', .5)):
        s = 1 if side == 'R' else -1
        a = keys((t + offset) % 1, (0, {'a': (-1.2, -.7, .16)}), (.30, {'a': (-2.1, -.8, -.22)}), (.50, {'a': (-.85, -.12, -.16)}), (1, {'a': (-1.2, -.7, .16)}))['a']
        p['arm' + side] = (a[0], 0, s * a[2]); p['fore' + side] = (a[1], 0, 0); p['hand' + side] = (.2, 0, 0)
    return p

clip('idle', 150, idle); clip('walk', 16, walk); clip('windup', 24, windup)
clip('open', 37, opened); clip('stagger', 15, stagger); clip('attack', 18, attack)
for name, frame in (('idle', 0), ('walk', 0), ('walk', 4), ('walk', 12), ('windup', 19), ('windup', 24), ('open', 6), ('open', 11), ('stagger', 4)):
    print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in ('handL', 'footL', 'footR', 'head')})
export()
