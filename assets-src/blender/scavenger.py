"""Builds the Scavenger: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/scavenger.py

A knee-high armoured digger. One soft skin under overlapping back plates, with
claws as long as its feet. It scurries on all fours and rears up to strike.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from raider_kit import *

BONES = {
    'hips': (None, (0, .27, -.06)), 'chest': ('hips', (0, .35, -.06)), 'head': ('chest', (0, .51, .07)), 'jaw': ('head', (0, .485, .14)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['thigh' + side] = ('hips', (s * .10, .26, -.05)); BONES['shin' + side] = ('thigh' + side, (s * .13, .155, .03))
    BONES['foot' + side] = ('shin' + side, (s * .125, .055, -.03))
    BONES['arm' + side] = ('chest', (s * .185, .46, .0)); BONES['fore' + side] = ('arm' + side, (s * .25, .30, -.03))
    BONES['hand' + side] = ('fore' + side, (s * .255, .155, .05))
begin('scavenger', BONES)
out = splay(('armR', 'foreR', 'handR'), (.185, .46, 0), (0, 0, .85))
HIDE, PLATE, IVORY, LEATHER, BRONZE, COAL, EYE = range(7)

flesh(HIDE, [
    ((0, .30, -.06), (.135, .11, .12)), ((0, .42, -.03), (.17, .13, .14)), ((.075, .43, .055), (.075, .06, .06)),
    ((.155, .465, -.01), (.075, .072, .08)), ((0, .50, .06), (.095, .085, .10)),
    ((0, .545, .15), (.108, .080, .11)), ((.062, .515, .165), (.055, .05, .075)), ((0, .515, .26), (.058, .042, .085)),
    (out((.255, .14, .07)), (.050, .046, .056)),
], [
    ([(.165, .465, 0)] + [out(p) for p in ((.225, .39, -.03), (.25, .30, -.03), (.257, .23, .01), (.255, .15, .055))], [.072, .064, .044, .056, .036]),
    ([(.085, .285, -.06), (.125, .215, -.01), (.13, .155, .025), (.127, .10, -.01), (.125, .05, -.03)], [.090, .080, .054, .046, .034]),
    ([(.125, .036, -.045), (.127, .034, .03), (.13, .028, .095)], [.034, .042, .034]),
], {
    'hips': ((0, .27, -.08), (0, .32, -.06), .13), 'chest': ((0, .40, -.05), (0, .47, -.02), .155), 'head': ((0, .54, .13), (0, .515, .28), .095),
    'armR': (out((.21, .43, -.01)), out((.245, .32, -.03)), .066), 'foreR': (out((.253, .275, -.02)), out((.256, .19, .035)), .052), 'handR': (out((.255, .145, .06)), out((.255, .13, .10)), .046),
    'thighR': ((.105, .25, -.045), (.128, .18, .012), .078), 'shinR': ((.13, .135, .015), (.126, .08, -.022), .045), 'footR': ((.125, .038, -.03), (.13, .03, .09), .038),
}, 1040, voxel=.0085, soften=4)

# Overlapping bands down the back, each tucked under the one above.
for bone, y, z, turn, w, h, d in (('hips', .295, -.165, -1.75, .125, .042, .070), ('chest', .375, -.175, -1.40, .150, .046, .072),
        ('chest', .455, -.145, -1.00, .165, .050, .078), ('chest', .520, -.080, -.55, .155, .050, .082)):
    ball(bone, PLATE, (0, y, z), (w, h, d), (turn, 0, 0), 10, 4, .55)
for y, z, dy, dz in ((.335, -.205, .0, -.055), (.42, -.205, .025, -.065), (.50, -.165, .055, -.060), (.565, -.095, .075, -.045)):
    tube('chest' if y > .35 else 'hips', IVORY, [(0, y, z), (0, y + dy, z + dz)], [.020, 0], 5)
# Hooded skull, swept horns and a heavy brow over lit eyes.
ball('head', PLATE, (0, .580, .105), (.122, .052, .125), (.10, 0, 0), 10, 4, .55)
ball('head', PLATE, (0, .568, .235), (.036, .020, .075), (.22, 0, 0), 6, 4, .55)
for s in (-1, 1):
    tube('head', PLATE, [(s * .012, .572, .262), (s * .062, .590, .238), (s * .112, .575, .165)], [.013, .019, .010], 5)
    ball('head', COAL, (s * .060, .556, .226), (.034, .025, .024), (0, 0, s * .25), 7, 4)
    ball('head', EYE, (s * .061, .556, .243), (.022, .014, .013), (0, s * .3, s * .30), 7, 4)
    tube('head', IVORY, [(s * .075, .605, .09), (s * .118, .660, .02), (s * .125, .690, -.075)], [.026, .018, 0], 6)
    tube('head', PLATE, [(s * .105, .555, .09), (s * .150, .575, .02), (s * .165, .570, -.055)], [.026, .017, 0], 5)
    for x, z in ((.018, .325), (.040, .298)): tube('head', IVORY, [(s * x, .497, z), (s * x * 1.05, .466, z + .004)], [.0085, 0], 4)
    tube('jaw', IVORY, [(s * .042, .470, .262), (s * .066, .488, .300), (s * .064, .532, .312)], [.013, .011, 0], 5)
    tube('jaw', IVORY, [(s * .016, .476, .305), (s * .016, .498, .312)], [.007, 0], 4)
ball('head', COAL, (0, .528, .338), (.020, .015, .014), (0, 0, 0), 6, 4)
ball('head', COAL, (0, .487, .235), (.046, .016, .080), (0, 0, 0), 7, 4)
ball('jaw', HIDE, (0, .463, .225), (.056, .024, .092), (-.08, 0, 0), 8, 4)
# Scavenged harness: straps, a buckle and a ragged apron.
for s in (-1, 1): tube('chest', LEATHER, [(s * .010, .330, .092), (s * .080, .415, .128), (s * .128, .500, .086), (s * .110, .552, -.01)], [.014, .016, .016, .014], 4)
drum('hips', LEATHER, (0, .285, -.055), .142, .034, 10, 'y', .146)
drum('hips', BRONZE, (0, .287, .088), .030, .018, 7, 'z')
for x, drop in ((-.062, .10), (0, .135), (.062, .09)):
    block('hips', LEATHER, (x, .275 - drop / 2, .080 - abs(x) * .35), (.052, drop, .010), (1.15, 1), 0, turn=(-.10, x * 5, 0))
drum('hips', BRONZE, (-.118, .235, .040), .026, .050, 6, 'y', .020)  # a looted cup
# Right side; bake_model() mirrors it.
ball('armR', PLATE, (.200, .485, -.012), (.082, .050, .088), (-.12, 0, -.62), 8, 4, .55)
ball('armR', PLATE, (.238, .425, -.028), (.060, .040, .066), (-.15, 0, -1.05), 8, 4, .55)
tube('armR', IVORY, [(.215, .520, -.03), (.265, .565, -.075)], [.018, 0], 5)
drum('foreR', LEATHER, (.256, .215, .020), .061, .040, 8, 'y', .063)
ball('foreR', PLATE, (.254, .305, -.062), (.040, .024, .044), (-1.45, 0, 0), 7, 4, .6)
ball('handR', PLATE, (.256, .155, .078), (.054, .026, .058), (.35, 0, 0), 8, 4, .55)
for i in (-1, 0, 1):
    x = .256 + i * .035
    tube('handR', IVORY, [(x, .138, .108), (x + i * .006, .108, .168), (x + i * .010, .045, .196), (x + i * .010, .012, .190)], [.0165, .0150, .0085, 0], 5)
ball('thighR', PLATE, (.138, .175, .058), (.046, .024, .050), (1.15, 0, -.15), 7, 4, .6)
drum('shinR', LEATHER, (.126, .078, -.018), .043, .026, 7, 'y')
for i in (-1, 0, 1): tube('footR', IVORY, [(.130 + i * .026, .028, .112), (.130 + i * .031, .020, .142), (.130 + i * .033, .004, .162)], [.0125, .0095, 0], 4)

bake_model((surface('hide', 0x8a5638, 0xb07a52, 0x3b2019, 0xc89a72, .55, scale=2.6, under=0xb88a68, scales=.30),
            surface('plate', 0x8d7549, 0xc0a670, 0x3f3122, 0xe2cf9c, .8, scale=2.6),
            surface('ivory', 0xcfc29a, 0xe8dfc0, 0x7a6644, 0xfaf4dc, .3, scale=3),
            surface('leather', 0x4a2c20, 0x6d4530, 0x1d1310, 0x946548, .6, scale=3),
            surface('bronze', 0x7d5b2a, 0xa98243, 0x2f3a30, 0xe6c27c, .4, scale=3),
            surface('coal', 0x1d1718, 0x2b2222, 0x0f0c0d, 0x3a2e2c, .2, scale=3),
            surface('eye', 0xb8402a, 0, 0, 0, 0, glow=True)), 3200, 800, map_size=384, ground=('footL', 'footR'), uv_angle=66)

# --- Motion: positive x pitches forward and down; a hanging arm swings forward on negative. ---
HANG = {**both(arm=(-.10, 0, .06), fore=(-.20, 0, 0), hand=(.10, 0, 0), thigh=(-.10, 0, .04), shin=(.18, 0, 0), foot=(-.08, 0, 0)),
    'hips': (0, 0, 0), 'chest': (0, 0, 0), 'head': (0, 0, 0), 'jaw': (.04, 0, 0), 'move': (0, 0, 0)}
RAISED = {**HANG, **both(arm=(-2.45, 0, -.42), fore=(-.30, 0, 0), hand=(.40, 0, 0), thigh=(-.02, 0, .10), shin=(.10, 0, 0), foot=(.10, 0, 0)),
    'hips': (-.22, 0, 0), 'chest': (-.40, 0, 0), 'head': (.38, 0, 0), 'jaw': (.42, 0, 0), 'move': (0, 0, -.05)}
STRUCK = {**HANG, **both(arm=(-1.18, 0, -.10), fore=(-.12, 0, 0), hand=(.25, 0, 0), thigh=(-.62, 0, .14), shin=(.80, 0, 0), foot=(-.40, 0, 0)),
    'hips': (.22, 0, 0), 'chest': (.52, 0, 0), 'head': (-.45, 0, 0), 'jaw': (.12, 0, 0), 'move': (0, 0, .07)}

def idle(t):
    w = t * math.tau; breath = math.sin(3 * w); sniff = max(0, math.sin(w * 1)) * math.sin(14 * w)
    look = keys(t, (0, {'head': (0, 0, 0)}), (.14, {'head': (.02, .42, .06)}), (.38, {'head': (-.04, .36, .04)}), (.52, {'head': (.16, -.10, 0)}),
        (.66, {'head': (.02, -.46, -.08)}), (.86, {'head': (-.05, -.38, -.05)}), (1, {'head': (0, 0, 0)}))['head']
    return {**HANG, 'chest': (.035 * breath, .10 * math.sin(w), 0), 'head': (look[0] - .035 * breath + .03 * sniff, look[1], look[2]),
        'jaw': (.06 + .04 * breath, 0, 0), **both(arm=(-.10 - .03 * breath, 0, .06 + .025 * breath), fore=(-.20 - .05 * breath, 0, 0), hand=(.10, 0, 0))}

def walk(t):
    # A low scurry: diagonal limbs move together and the claws nearly rake the ground.
    p = {**HANG, 'jaw': (.10, 0, 0)}
    for side, turn in (('L', 0), ('R', .5)):
        u = (t + turn) * math.tau; swing, lift = math.sin(u), max(0, math.cos(u))
        s = 1 if side == 'R' else -1
        p['thigh' + side] = (-.22 - .62 * swing, 0, s * .06); p['shin' + side] = (.34 + .75 * lift, 0, 0); p['foot' + side] = (-.12 + .34 * swing + .25 * lift, 0, 0)
        p['arm' + side] = (-.42 + .52 * swing, 0, s * .10); p['fore' + side] = (-.22 - .45 * max(0, -math.cos(u)), 0, 0); p['hand' + side] = (.30, 0, 0)
    w = t * math.tau
    p['hips'] = (.16, .10 * math.sin(w), .06 * math.sin(w)); p['chest'] = (.20 + .05 * math.cos(2 * w), -.22 * math.sin(w), -.09 * math.sin(w))
    p['head'] = (-.32 - .05 * math.cos(2 * w), .12 * math.sin(w), .03 * math.sin(w)); p['hop'] = (.016 * abs(math.sin(w)),)
    return p

def windup(t):
    # The claws arrive exactly at t = 1, when the simulation lands the hit.
    peak = {**RAISED, **both(arm=(-2.65, 0, -.50), fore=(-.42, 0, 0), hand=(.50, 0, 0), thigh=(0, 0, .10), shin=(.06, 0, 0), foot=(.12, 0, 0)), 'chest': (-.46, 0, 0)}
    if t <= .80: return keys(t, (0, HANG), (.55, RAISED), (.80, peak))
    k = ((t - .80) / .20) ** 1.6
    return {b: tuple(x + (y - x) * k for x, y in zip(peak[b], STRUCK[b])) for b in peak}

def opened(t):
    # Claws stuck in the dirt, tugging: the counter window.
    tug = {**STRUCK, 'chest': (.40, .16, .07), 'head': (-.22, .20, .10), 'jaw': (.30, 0, 0), 'move': (0, 0, .03)}
    slump = {**STRUCK, 'chest': (.55, 0, 0), 'head': (-.10, 0, 0), 'jaw': (.22, 0, 0)}
    return keys(t, (0, STRUCK), (.22, slump), (.40, tug), (.56, slump), (.74, {**tug, 'chest': (.40, -.16, -.07), 'head': (-.22, -.20, -.10)}), (1, slump))

def stagger(t):
    knocked = {**HANG, **both(arm=(-.35, 0, 1.25), fore=(-.25, 0, 0), hand=(-.10, 0, 0), thigh=(-.42, 0, .20), shin=(.52, 0, 0), foot=(.02, 0, 0)),
        'hips': (-.24, .12, .08), 'chest': (-.42, .20, .14), 'head': (-.42, .30, .22), 'jaw': (.50, 0, 0), 'move': (0, 0, -.12)}
    reel = {**knocked, **both(arm=(-.35, 0, .55), fore=(-.40, 0, 0), hand=(0, 0, 0), thigh=(-.30, 0, .16), shin=(.44, 0, 0), foot=(-.04, 0, 0)),
        'hips': (-.08, -.10, -.08), 'chest': (.06, -.18, -.14), 'head': (.18, -.24, -.20), 'jaw': (.20, 0, 0), 'move': (0, 0, -.09)}
    return keys(t, (0, HANG), (.22, knocked), (.60, reel), (1, {**reel, 'chest': (.10, .06, .05), 'head': (.12, .10, .08), 'move': (0, 0, -.06)}))

def attack(t):
    # Left, right: quick alternating rakes.
    w = t * math.tau
    p = {**HANG, **both(thigh=(-.34, 0, .10), shin=(.46, 0, 0), foot=(-.14, 0, 0)), 'hips': (.10, .06 * math.sin(w), 0),
        'chest': (.22, .34 * math.sin(w), .06 * math.sin(w)), 'head': (-.26, -.26 * math.sin(w), 0), 'jaw': (.26 + .14 * math.sin(2 * w), 0, 0)}
    for side, offset in (('L', 0), ('R', .5)):
        s = 1 if side == 'R' else -1
        a = keys((t + offset) % 1, (0, {'a': (-1.2, -.7, .22)}), (.30, {'a': (-2.15, -.7, -.25)}), (.50, {'a': (-.85, -.12, -.22)}), (1, {'a': (-1.2, -.7, .22)}))['a']
        p['arm' + side] = (a[0], 0, s * a[2]); p['fore' + side] = (a[1], 0, 0); p['hand' + side] = (.1, 0, 0)
    return p

clip('idle', 126, idle); clip('walk', 12, walk); clip('windup', 24, windup)
clip('open', 22, opened); clip('stagger', 15, stagger); clip('attack', 14, attack)
for name, frame in (('idle', 0), ('walk', 0), ('walk', 3), ('walk', 9), ('windup', 19), ('windup', 24), ('open', 12), ('stagger', 4)):
    print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in ('handL', 'footL', 'footR', 'head')})
export()
