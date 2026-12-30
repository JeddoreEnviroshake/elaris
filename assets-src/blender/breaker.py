"""Builds the Breaker: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/breaker.py

A hunched giant with rock grown over its back and one fist gone to stone. The
Lieutenant and the Southwatch Breaker use the same file. `fist` has no side, so
it is not mirrored: only the right arm carries it.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from raider_kit import *

BONES = {
    'hips': (None, (0, 1.42, -.08)), 'chest': ('hips', (0, 1.74, -.08)), 'head': ('chest', (0, 2.62, .40)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['thigh' + side] = ('hips', (s * .34, 1.34, -.04)); BONES['shin' + side] = ('thigh' + side, (s * .45, .76, .12))
    BONES['foot' + side] = ('shin' + side, (s * .44, .20, -.06))
    BONES['arm' + side] = ('chest', (s * .74, 2.52, .06)); BONES['fore' + side] = ('arm' + side, (s * 1.04, 1.76, -.06))
    BONES['hand' + side] = ('fore' + side, (s * 1.08, 1.10, .14))
BONES['fist'] = ('foreR', (1.08, 1.10, .14))
begin('breaker', BONES)
HIDE, ROCK, IRON, LEATHER, IVORY, COAL, EYE = range(7)

flesh(HIDE, [
    ((0, 1.44, -.06), (.47, .34, .40)), ((0, 1.78, .02), (.52, .40, .47)), ((0, 2.22, .0), (.72, .50, .52)), ((.30, 2.24, .30), (.33, .27, .24)),
    ((.70, 2.52, .05), (.35, .32, .34)), ((0, 2.56, -.20), (.60, .40, .40)), ((0, 2.64, .30), (.30, .30, .32)),
    ((0, 2.72, .56), (.27, .28, .30)), ((0, 2.56, .70), (.21, .15, .22)), ((1.09, .95, .20), (.19, .22, .21)),
], [
    ([(.70, 2.52, .05), (.93, 2.16, -.02), (1.04, 1.76, -.06), (1.08, 1.46, .02), (1.08, 1.10, .14)], [.34, .27, .20, .26, .16]),
    ([(.30, 1.44, -.06), (.41, 1.08, .06), (.45, .76, .12), (.46, .50, .02), (.44, .22, -.06)], [.37, .31, .21, .23, .16]),
    ([(.44, .13, -.16), (.45, .14, .10), (.47, .10, .38)], [.14, .19, .13]),
], {
    'hips': ((0, 1.36, -.08), (0, 1.58, -.06), .50), 'chest': ((0, 1.98, .0), (0, 2.42, -.04), .66), 'head': ((0, 2.68, .50), (0, 2.58, .74), .30),
    'armR': ((.80, 2.42, .03), (1.02, 1.86, -.05), .27), 'foreR': ((1.05, 1.64, -.03), (1.08, 1.22, .10), .23), 'handR': ((1.08, 1.00, .17), (1.10, .86, .22), .19),
    'thighR': ((.36, 1.24, .0), (.44, .86, .10), .32), 'shinR': ((.45, .66, .08), (.44, .30, -.04), .21), 'footR': ((.44, .13, -.08), (.46, .10, .32), .17),
}, 1080, voxel=.030, soften=4)

# Rock grown through the back and one shoulder, heaviest at the hump.
for at, size, turn in (((-.36, 2.86, -.30), (.62, .40, .56), (-.35, .2, .34)), ((.30, 2.98, -.28), (.72, .50, .62), (-.30, -.2, -.22)),
        ((-.06, 3.20, -.26), (.52, .46, .50), (-.22, .5, .08)), ((.02, 2.62, -.62), (.86, .42, .36), (-.75, 0, .05)), ((-.30, 2.26, -.60), (.50, .40, .30), (-1.0, 0, .2)),
        ((.34, 2.22, -.60), (.54, .44, .30), (-1.0, 0, -.16)), ((.12, 3.34, -.36), (.30, .42, .30), (-.30, .3, -.20))):
    block('chest', ROCK, at, size, top=(.62, .60), bevel=.05, turn=turn)
# An iron band riveted round the skull, a jaw set with tusks.
drum('head', IRON, (0, 2.80, .55), .305, .17, 10, 'y', .285)
block('head', IRON, (0, 2.70, .845), (.10, .30, .05), top=(1.2, 1), bevel=.012, turn=(-.10, 0, 0))
for x, z in ((-.22, .775), (.22, .775), (-.295, .60), (.295, .60)): ball('head', LEATHER, (x, 2.80, z), (.032, .032, .032), (0, 0, 0), 5, 3)
for s in (-1, 1):
    ball('head', COAL, (s * .130, 2.665, .795), (.100, .072, .058), (0, 0, s * .2), 7, 3)
    ball('head', EYE, (s * .130, 2.660, .840), (.068, .038, .028), (0, s * .3, s * .22), 7, 3)
    tube('head', IVORY, [(s * .105, 2.50, .84), (s * .155, 2.52, .93), (s * .175, 2.66, .965)], [.045, .036, 0], 6)
    tube('head', IVORY, [(s * .27, 2.86, .50), (s * .43, 2.92, .52), (s * .50, 3.08, .60)], [.075, .055, 0], 7)
for x in (-.05, .05): tube('head', IVORY, [(x, 2.47, .895), (x, 2.55, .925)], [.024, 0], 4)
# Harness and belt, with a broken chain.
tube('chest', LEATHER, [(-.62, 2.70, .22), (-.32, 2.40, .54), (.10, 2.06, .555), (.44, 1.76, .38)], [.062, .066, .066, .060], 5)
drum('chest', IRON, (-.10, 2.22, .60), .115, .06, 8, 'z')
drum('hips', LEATHER, (0, 1.50, -.04), .515, .15, 12, 'y', .50)
block('hips', IRON, (0, 1.50, .475), (.27, .21, .06), top=(.9, 1), bevel=.025)
for x, d, w in ((-.24, .46, .22), (.02, .36, .20), (.27, .50, .23)): block('hips', LEATHER, (x, 1.46 - d / 2, .43 - abs(x) * .3), (w, d, .035), (1.18, 1), .0, turn=(-.10, x * 1.2, x * .25))
for i in range(4): drum('chest', IRON, (.40 + i * .012, 1.80 - i * .085, .455 + i * .01), .048, .024, 6, 'x' if i % 2 else 'z')
# Right side; bake_model() mirrors it.
ball('armR', ROCK, (.84, 2.64, .04), (.40, .26, .38), (-.08, 0, -.55), 8, 3, .55)
drum('foreR', IRON, (1.075, 1.36, .05), .270, .11, 9, 'y', .275)
drum('foreR', IRON, (1.060, 1.60, -.01), .272, .09, 9, 'y', .265)
for i in range(3): tube('handR', HIDE, [(1.20 - i * .02, .94 - i * .075, .20 + i * .03), (1.17, .90 - i * .075, .37 + i * .02), (1.01, .89 - i * .075, .36 + i * .02)], [.066, .064, .046], 5)
ball('thighR', ROCK, (.46, .82, .27), (.17, .10, .20), (1.25, 0, -.05), 7, 3, .6)
drum('shinR', LEATHER, (.45, .42, .0), .205, .22, 8, 'y', .235)
drum('shinR', IRON, (.45, .43, .0), .238, .05, 8, 'y', .240)
for i in (-1, 0, 1): tube('footR', IVORY, [(.47 + i * .105, .085, .44), (.47 + i * .12, .07, .56), (.47 + i * .125, .012, .62)], [.052, .040, 0], 5)
# The fist: boulders fused over the hand, iron driven through them.
def big(p): return tuple(o + (v - o) * 1.36 for v, o in zip(p, (1.04, 1.06, .14)))
for at, size, turn in (((1.09, .90, .20), (.66, .60, .68), (.12, .2, .06)), ((1.24, .72, .30), (.44, .42, .46), (-.2, .5, .2)), ((.93, .72, .36), (.42, .40, .42), (.2, -.4, -.2)),
        ((1.06, .66, .06), (.46, .36, .42), (.1, .2, .1)), ((1.24, 1.08, .04), (.36, .34, .40), (.2, .3, -.3))):
    block('fist', ROCK, big(at), tuple(v * 1.36 for v in size), top=(.80, .80), bevel=.10, turn=turn)
drum('fist', IRON, big((1.09, .94, .19)), .505, .13, 9, 'y')
for x, z in ((.90, .50), (1.10, .545), (1.29, .46)): tube('fist', IRON, [big((x, .78, z)), big((x, .77, z + .15))], [.075, 0], 5)

bake_model((surface('hide', 0x4b3638, 0x6f5350, 0x1e1516, 0x97796f, .6, scale=.8, under=0x87645a, scales=.16),
            surface('rock', 0x5f6062, 0x86857f, 0x2b2b2d, 0xaeaba0, .9, scale=.8),
            surface('iron', 0x3f4145, 0x5d5c5c, 0x3a2318, 0x9a9690, .45, scale=.9),
            surface('leather', 0x4b2f22, 0x6b4632, 0x1d120c, 0x92694a, .6, scale=.9),
            surface('ivory', 0xc9bd98, 0xe6dcbc, 0x756243, 0xf8f1d8, .3, scale=.9),
            surface('coal', 0x15100f, 0x211918, 0x0b0808, 0x2b2220, .2),
            surface('eye', 0xd0622a, 0, 0, 0, 0, glow=True)), 3400, 840, map_size=384, ground=('footL', 'footR'), uv_angle=60)

# --- Motion: positive x pitches forward and down; a hanging arm swings forward on negative. ---
HANG = {**both(thigh=(-.20, 0, .03), shin=(.34, 0, 0), foot=(-.16, 0, 0)), 'armL': (-.14, 0, -.02), 'foreL': (-.34, 0, 0), 'handL': (-.05, 0, 0),
    'armR': (-.26, 0, .02), 'foreR': (-.40, 0, 0), 'handR': (0, 0, 0), 'fist': (0, 0, 0), 'hips': (.03, 0, 0), 'chest': (.08, 0, 0), 'head': (-.10, 0, 0), 'move': (0, 0, 0)}
RAISED = {**HANG, 'armR': (-2.55, 0, -.16), 'foreR': (-.75, 0, 0), 'fist': (-.20, 0, 0), 'armL': (-.70, 0, -.20), 'foreL': (-.70, 0, 0),
    'hips': (-.10, -.12, 0), 'chest': (-.26, -.30, -.10), 'head': (.18, .30, .06), 'thighR': (-.02, 0, .05), 'shinR': (.30, 0, 0), 'footR': (-.28, 0, 0), 'move': (0, 0, -.14)}
PEAK = {**RAISED, 'armR': (-2.80, 0, -.20), 'foreR': (-.95, 0, 0), 'chest': (-.36, -.36, -.12), 'move': (0, 0, -.18)}
# It drops into a crouch rather than leaning: a body this tall would put its head through the player.
SLAM = {**HANG, 'armR': (-.74, 0, -.12), 'foreR': (-.12, 0, 0), 'fist': (.10, 0, 0), 'armL': (.25, 0, -.42), 'foreL': (-.55, 0, 0),
    'hips': (.10, .12, 0), 'chest': (.34, .24, .12), 'head': (-.16, -.26, 0), 'thighL': (-1.24, 0, -.12), 'shinL': (1.42, 0, 0), 'footL': (-.28, 0, 0),
    'thighR': (-.72, 0, .14), 'shinR': (1.44, 0, 0), 'footR': (-.78, 0, 0), 'move': (0, 0, -.42)}

def idle(t):
    # Slow bellows breathing, the stone fist dragging its shoulder down.
    w = t * math.tau; breath = math.sin(2 * w)
    p = {**HANG, 'hips': (.03, 0, .015 * math.sin(w)), 'chest': (.08 + .035 * breath, .05 * math.sin(w), -.05 + .015 * math.sin(w)), 'head': (-.10 - .05 * breath, .24 * math.sin(w - .5), .05)}
    p['armL'] = (-.14 + .04 * breath, 0, -.02 - .03 * breath); p['foreL'] = (-.34 - .05 * breath, 0, 0)
    p['armR'] = (-.26 + .03 * breath, 0, .02 + .02 * breath); p['fist'] = (.05 * math.sin(w), 0, 0)
    return p

def walk(t):
    w = t * math.tau; p = {**HANG}
    for side, offset in (('L', 0), ('R', .5)):
        u = (t + offset) % 1; s = 1 if side == 'R' else -1
        if u < .58: hip, knee = -.52 + .90 * u / .58, .26
        else:
            k = (u - .58) / .42; hip = .38 - .90 * ease(k); knee = .26 + .72 * math.sin(math.pi * k) ** 1.3
        p['thigh' + side] = (hip - knee * .3, 0, s * .03); p['shin' + side] = (knee, 0, 0); p['foot' + side] = (-hip * .45 - knee * .55, 0, 0)
        p['arm' + side] = (-.18 + .30 * math.cos((u - .06) * math.tau) * (1 if side == 'L' else .55), 0, s * .02)
    p['foreL'] = (-.42, 0, 0); p['foreR'] = (-.52, 0, 0); p['fist'] = (.06 * math.sin(2 * w), 0, 0)
    p['hips'] = (.06, .08 * math.cos(w), .05 * math.sin(w)); p['chest'] = (.16 + .04 * math.cos(2 * w - .6), -.15 * math.cos(w), -.09 * math.sin(w)); p['head'] = (-.22 - .03 * math.cos(2 * w - .6), .10 * math.cos(w), .03 * math.sin(w))
    return p

def windup(t):
    # The fist is in the ground exactly at t = 1, when the simulation lands the hit.
    if t <= .84: return keys(t, (0, HANG), (.56, RAISED), (.84, PEAK))
    k = ((t - .84) / .16) ** 1.7
    return {b: tuple(x + (y - x) * k for x, y in zip(PEAK[b], SLAM[b])) for b in PEAK}

def opened(t):
    # Fist buried: it heaves twice to pull it loose.
    jolt = {**SLAM, 'chest': (.28, .20, .10), 'head': (-.08, -.20, 0)}
    heave = {**SLAM, 'chest': (.24, .06, .04), 'head': (-.02, .04, .08), 'armL': (.05, 0, -.50), 'armR': (-.86, 0, -.12)}
    return keys(t, (0, SLAM), (.08, jolt), (.18, SLAM), (.42, SLAM), (.56, heave), (.70, SLAM), (.86, heave), (1, SLAM))

def stagger(t):
    back = {**HANG, 'armL': (-.55, 0, -.75), 'foreL': (-.60, 0, 0), 'armR': (.20, 0, .38), 'foreR': (-.45, 0, 0), 'hips': (-.12, .12, .05), 'chest': (-.32, .24, .12), 'head': (-.20, .24, .16),
        'thighL': (-.46, 0, -.08), 'shinL': (.40, 0, 0), 'footL': (0, 0, 0), 'thighR': (.06, 0, .10), 'shinR': (.36, 0, 0), 'footR': (-.30, 0, 0), 'move': (0, 0, -.22)}
    sway = {**back, 'armL': (-.35, 0, -.35), 'armR': (-.10, 0, .12), 'chest': (-.02, -.16, -.12), 'head': (.12, -.20, -.14), 'move': (0, 0, -.18)}
    return keys(t, (0, HANG), (.24, back), (.64, sway), (1, {**back, 'armL': (-.25, 0, -.18), 'armR': (-.20, 0, .06), 'chest': (.02, .04, .03), 'head': (-.04, .06, .06), 'move': (0, 0, -.12)}))

def attack(t):
    # Against a wall: haul up, hammer, haul up.
    wall = {**SLAM, 'armR': (-1.42, 0, -.08), 'foreR': (-.20, 0, 0), 'hips': (.14, .10, 0), 'chest': (.34, .24, .06), 'head': (-.34, -.22, 0),
        'thighL': (-.50, 0, -.06), 'shinL': (.50, 0, 0), 'footL': (-.14, 0, 0), 'thighR': (-.10, 0, .08), 'shinR': (.44, 0, 0), 'footR': (-.36, 0, 0)}
    if .52 < t <= .62:
        k = ((t - .52) / .10) ** 1.5; return {b: tuple(x + (y - x) * k for x, y in zip(PEAK[b], wall[b])) for b in PEAK}
    return keys(t, (0, RAISED), (.52, PEAK)) if t <= .52 else keys(t, (.62, wall), (.74, wall), (1, RAISED))

clip('idle', 150, idle); clip('walk', 36, walk); clip('windup', 27, windup)
clip('open', 36, opened); clip('stagger', 18, stagger); clip('attack', 40, attack)
for name, frame in (('idle', 0), ('walk', 8), ('walk', 26), ('windup', 22), ('windup', 27), ('open', 20), ('stagger', 4)):
    print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in ('fist', 'handL', 'footL', 'footR')})
export()
