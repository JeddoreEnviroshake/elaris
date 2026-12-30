"""Builds the Poacher: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/poacher.py

A hooded hunter that picks the fight. It wears what it drops: a cloth mask and a
quiver of arrows. It fights with two hooked knives and never shoots, so no bow.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from raider_kit import *

BONES = {
    'hips': (None, (0, .78, -.04)), 'chest': ('hips', (0, .92, -.03)), 'head': ('chest', (0, 1.235, .045)), 'cloak': ('chest', (0, 1.20, -.10)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['thigh' + side] = ('hips', (s * .095, .76, -.03)); BONES['shin' + side] = ('thigh' + side, (s * .12, .44, .06))
    BONES['foot' + side] = ('shin' + side, (s * .112, .10, -.05))
    BONES['arm' + side] = ('chest', (s * .190, 1.150, .0)); BONES['fore' + side] = ('arm' + side, (s * .250, .88, -.045))
    BONES['hand' + side] = ('fore' + side, (s * .258, .635, .04))
SKULL = 1.22
def skull(p): return tuple(c + (v - o) * SKULL for v, o, c in zip(p, (0, 1.25, .04), (0, 1.215, .075)))
def grown(r): return tuple(v * SKULL for v in r)
def head_tube(bone, material, points, radii, sides=6): tube(bone, material, [skull(p) for p in points], grown(radii), sides)
def head_ball(bone, material, at, radii, *rest): ball(bone, material, skull(at), grown(radii), *rest)
begin('poacher', BONES)
out = splay(('armR', 'foreR', 'handR'), (.190, 1.150, .0), (0, 0, .65))
HIDE, CLOTH, RUST, LEATHER, IVORY, STEEL, BRONZE, COAL, EYE = range(9)

flesh(HIDE, [
    ((0, .79, -.04), (.122, .095, .108)), ((0, .92, -.025), (.102, .10, .084)), ((0, 1.055, -.005), (.155, .150, .124)), ((.065, 1.095, .070), (.070, .055, .045)),
    ((.165, 1.155, .0), (.080, .070, .080)), ((0, 1.160, -.055), (.140, .080, .085)), ((0, 1.215, .045), (.074, .085, .080)),
    (skull((0, 1.35, .09)), grown((.084, .084, .104))), (skull((0, 1.315, .185)), grown((.046, .040, .078))),
    (out((.258, .590, .055)), (.044, .050, .048)),
], [
    ([(.165, 1.155, .0)] + [out(p) for p in ((.232, 1.02, -.025), (.250, .88, -.045), (.259, .775, -.005), (.258, .635, .04))], [.080, .064, .045, .057, .034]),
    ([(.080, .795, -.04), (.115, .62, .02), (.120, .44, .060), (.118, .30, .005), (.112, .11, -.05)], [.110, .092, .054, .058, .036]),
    ([(.112, .042, -.080), (.115, .048, .01), (.120, .036, .10)], [.040, .050, .038]),
], {
    'hips': ((0, .77, -.05), (0, .85, -.04), .13), 'chest': ((0, .99, -.02), (0, 1.14, -.02), .165), 'head': (skull((0, 1.33, .06)), skull((0, 1.32, .20)), .11),
    'armR': (out((.215, 1.09, -.01)), out((.247, .91, -.04)), .064), 'foreR': (out((.252, .84, -.03)), out((.258, .67, .03)), .052), 'handR': (out((.258, .60, .05)), out((.258, .56, .06)), .044),
    'thighR': ((.100, .72, -.02), (.119, .48, .045), .090), 'shinR': ((.119, .40, .045), (.113, .14, -.04), .052), 'footR': ((.113, .050, -.05), (.119, .036, .09), .044),
}, 980, voxel=.013, soften=4)

# A peaked hood over lit eyes, horn tips worn through the cloth, and the mask.
head_ball('head', CLOTH, (0, 1.365, .062), (.118, .128, .126), (-.72, 0, 0), 11, 6, .62)
head_tube('head', CLOTH, [(0, 1.455, -.010), (0, 1.450, -.105), (0, 1.385, -.175)], [.070, .042, 0], 7)
head_tube('head', CLOTH, [(-.098, 1.300, .100), (-.086, 1.395, .150), (0, 1.446, .172), (.086, 1.395, .150), (.098, 1.300, .100)], [.020, .024, .026, .024, .020], 5)
head_ball('head', RUST, (0, 1.306, .165), (.076, .058, .108), (.10, 0, 0), 9, 5)
head_ball('head', RUST, (0, 1.258, .135), (.062, .050, .078), (.55, 0, 0), 8, 4)
for y, z, w in ((1.334, .262, .062), (1.292, .272, .064)):  # stitched straps, so it reads as cloth
    head_tube('head', LEATHER, [(-w * 1.22, y + .004, z - .110), (-w * .72, y, z - .022), (0, y - .004, z + .006), (w * .72, y, z - .022), (w * 1.22, y + .004, z - .110)], [.007, .009, .010, .009, .007], 4)
head_tube('head', RUST, [(-.092, 1.330, .075), (-.062, 1.322, .165), (0, 1.338, .205), (.062, 1.322, .165), (.092, 1.330, .075)], [.018, .020, .018, .020, .018], 5)
for s in (-1, 1):
    head_ball('head', COAL, (s * .048, 1.372, .160), (.036, .028, .030), (0, 0, s * .2), 7, 3)
    head_ball('head', EYE, (s * .048, 1.371, .183), (.023, .0135, .013), (0, s * .3, s * .26), 7, 3)
    head_tube('head', IVORY, [(s * .066, 1.430, .080), (s * .104, 1.500, .030), (s * .118, 1.545, -.050)], [.024, .016, 0], 6)
    head_tube('head', IVORY, [(s * .046, 1.290, .215), (s * .072, 1.282, .245), (s * .078, 1.318, .272)], [.012, .010, 0], 5)

# Cowl, ragged cloak, and the quiver slung over it.
tube('chest', CLOTH, [(0, 1.095, .005), (0, 1.165, .005), (0, 1.245, .035)], [.232, .205, .105], 11)
rows = []
for r, (y, half, back) in enumerate(((1.205, .150, .115), (1.06, .195, .165), (.90, .225, .190), (.74, .245, .205), (.60, .255, .215))):
    row = []
    for c in range(7):
        a = (c / 6 - .5) * 2; fold = .014 * (-1) ** c * (r / 4)
        ragged = (0, .075, -.02, .055, -.045, .065, .01)[c] if r == 4 else 0
        row.append((half * math.sin(a * 1.25), y + ragged, -.02 - back * math.cos(a * 1.25) + fold))
    rows.append(row)
sheet('cloak', CLOTH, rows)
tube('chest', LEATHER, [(-.085, .885, -.236), (.165, 1.235, -.190)], [.048, .062], 8, False)
for t in (.12, .82): tube('chest', BRONZE, [(-.085 + .25 * (t + d), .885 + .35 * (t + d), -.236 + .046 * (t + d)) for d in (0, .06)], [.054 + .012 * t] * 2, 8, False)
for x, z, up in ((.158, -.210, .205), (.196, -.190, .170), (.142, -.172, .165), (.182, -.226, .140)):
    top = (x + .58 * up, 1.215 + .81 * up, z + .01)
    tube('chest', IVORY, [(x, 1.205, z), top], [.0065, .0065], 4)
    for turn in (0, math.pi / 2): block('chest', RUST, (top[0] - .012, top[1] - .020, top[2]), (.036, .062, .004), (.6, 1), 0, turn=(0, turn, -.62))
tube('chest', LEATHER, [(-.150, .955, .070), (-.050, 1.045, .134), (.075, 1.125, .124), (.165, 1.215, .045)], [.017, .018, .018, .017], 4)
drum('chest', BRONZE, (.012, 1.088, .138), .024, .018, 7, 'z')
# Belt, pouches and a split kilt.
drum('hips', LEATHER, (0, .845, -.035), .128, .042, 10, 'y', .122)
drum('hips', BRONZE, (0, .847, .087), .027, .018, 7, 'z')
for x, z, w in ((-.105, .058, .050), (.108, .055, .056)): block('hips', LEATHER, (x, .800, z), (w, .072, .045), (.85, .85), .008, turn=(0, x * 6, 0))
for x, drop, w in ((-.066, .26, .066), (.006, .20, .060), (.072, .28, .062)):
    block('hips', RUST if abs(x) < .02 else CLOTH, (x, .832 - drop / 2, .088 - abs(x) * .40), (w, drop, .010), (1.15, 1), 0, turn=(-.06, x * 5, x * .5))
# Right side; bake_model() mirrors it.
ball('armR', LEATHER, (.212, 1.168, .002), (.084, .056, .088), (-.08, 0, -.62), 8, 3, .55)
drum('foreR', LEATHER, (.258, .765, -.004), .061, .110, 7, 'y', .064)
for y in (.725, .800): drum('foreR', BRONZE, (.258, y, .002 - (y - .725) * .12), .067, .014, 7, 'y')
for i in range(3): tube('handR', HIDE, [(.292, .612 - i * .026, .052 + i * .008), (.286, .604 - i * .026, .104 + i * .006), (.240, .602 - i * .026, .102 + i * .006)], [.0165, .0165, .0125], 5)
tube('handR', LEATHER, [(.262, .655, .066), (.262, .520, .092)], [.0165, .0185], 6)
drum('handR', BRONZE, (.262, .512, .094), .032, .018, 6, 'y')
blade('handR', STEEL, [((.262, .505, .095), (0, .2, 1), .026, .010), ((.262, .420, .112), (0, .1, 1), .034, .011), ((.262, .330, .142), (0, .35, 1), .036, .010),
    ((.262, .268, .196), (0, .85, 1), .028, .007), (.262, .262, .272)])
ball('thighR', LEATHER, (.122, .458, .108), (.050, .024, .060), (1.30, 0, -.05), 7, 3, .6)
drum('shinR', LEATHER, (.115, .215, -.018), .056, .150, 7, 'y', .064)
for y, z in ((.165, -.034), (.265, .000)): drum('shinR', RUST, (.115, y, z), .064, .018, 7, 'y')
for i in (-1, 0, 1): tube('footR', IVORY, [(.120 + i * .026, .032, .112), (.120 + i * .031, .026, .146), (.120 + i * .033, .004, .168)], [.0135, .0100, 0], 4)

bake_model((surface('hide', 0x6b6640, 0x918a5c, 0x28241a, 0xb0a87c, .55, scale=1.5, under=0x9c946a, scales=.18),
            surface('cloth', 0x574430, 0x78614a, 0x221a12, 0x9b8465, .7, scale=2),
            surface('rust', 0x54382a, 0x71503c, 0x20140e, 0x96755a, .7, scale=2.2),
            surface('leather', 0x46301f, 0x674a31, 0x1c130c, 0x8d6c4a, .6, scale=2),
            surface('ivory', 0xc9bd98, 0xe6dcbc, 0x756243, 0xf8f1d8, .3, scale=2),
            surface('steel', 0x858c8a, 0xaeb5b1, 0x40413c, 0xeef2ec, .3, scale=2),
            surface('bronze', 0x7d5b2a, 0xa98243, 0x2f3a30, 0xe6c27c, .4, scale=2),
            surface('coal', 0x15140f, 0x201f18, 0x0b0a08, 0x2b2a20, .2, scale=2),
            surface('eye', 0xc98a2c, 0, 0, 0, 0, glow=True)), 3400, 840, map_size=384, ground=('footL', 'footR'), uv_angle=66)

# --- Motion: positive x pitches forward and down; a hanging arm swings forward on negative. ---
HANG = {**both(arm=(-.30, 0, .10), fore=(-.55, 0, 0), hand=(.10, 0, 0), thigh=(-.28, 0, .06), shin=(.42, 0, 0), foot=(-.18, 0, 0)),
    'hips': (.06, 0, 0), 'chest': (.16, 0, 0), 'head': (-.18, 0, 0), 'cloak': (.02, 0, 0), 'move': (0, 0, 0)}
# Both knives crossed back over the shoulders, then ripped down and out.
DRAWN = {**HANG, **both(arm=(-2.05, 0, -.40), fore=(-1.05, 0, 0), hand=(-.25, 0, 0), thigh=(-.34, 0, .10), shin=(.52, 0, 0), foot=(-.16, 0, 0)),
    'hips': (-.08, 0, 0), 'chest': (-.20, 0, 0), 'head': (.18, 0, 0), 'cloak': (.10, 0, 0), 'move': (0, 0, -.10)}
PEAK = {**DRAWN, **both(arm=(-2.25, 0, -.46), fore=(-1.25, 0, 0), hand=(-.35, 0, 0), thigh=(-.38, 0, .10), shin=(.58, 0, 0), foot=(-.18, 0, 0)), 'chest': (-.27, 0, 0), 'move': (0, 0, -.12)}
STRUCK = {**HANG, **both(arm=(-.82, 0, .16), fore=(-.22, 0, 0), hand=(.12, 0, 0)),
    'thighL': (-.86, 0, -.08), 'shinL': (.72, 0, 0), 'footL': (-.16, 0, 0), 'thighR': (.06, 0, .09), 'shinR': (.50, 0, 0), 'footR': (-.30, 0, 0),
    'hips': (.24, .08, 0), 'chest': (.40, 0, 0), 'head': (-.40, 0, 0), 'cloak': (.42, 0, 0), 'move': (0, 0, .16)}

def idle(t):
    # Reading the ground: a slow sweep of the head, a knife turned over in the hand.
    w = t * math.tau; breath = math.sin(3 * w)
    look = keys(t, (0, {'a': (0, 0, 0)}), (.16, {'a': (-.04, .50, .04)}), (.36, {'a': (-.02, .44, .04)}), (.50, {'a': (.22, .06, 0)}), (.60, {'a': (.24, 0, .08)}),
        (.72, {'a': (-.06, -.48, -.04)}), (.90, {'a': (-.03, -.42, -.04)}), (1, {'a': (0, 0, 0)}))['a']
    p = {**HANG, 'hips': (.06, .04 * math.sin(w), .02 * math.sin(w)), 'chest': (.16 + .025 * breath, .10 * math.sin(w), 0), 'head': (-.18 + look[0] - .02 * breath, look[1], look[2]),
        'cloak': (.03 + .03 * math.sin(2 * w), 0, .025 * math.sin(w - .8))}
    for side, s in (('L', -1), ('R', 1)):
        flick = max(0, math.sin(2 * w + s)) ** 3
        p['arm' + side] = (-.30 + .03 * breath, 0, s * (.10 + .015 * breath)); p['fore' + side] = (-.55 - .22 * flick, 0, 0); p['hand' + side] = (.10 - .45 * flick, 0, 0)
        p['thigh' + side] = (-.28, 0, s * .06 - .02 * math.sin(w))
    return p

def walk(t):
    # A hunter's run: knives held back and still, cloak streaming.
    w = t * math.tau; p = {**HANG}
    for side, turn in (('L', 0), ('R', .5)):
        u = (t + turn) * math.tau; swing, lift = math.sin(u), max(0, math.cos(u)); s = 1 if side == 'R' else -1
        p['thigh' + side] = (-.40 - .66 * swing, 0, s * .04); p['shin' + side] = (.50 + .80 * lift, 0, 0); p['foot' + side] = (-.14 + .26 * swing + .22 * lift, 0, 0)
        p['arm' + side] = (.28 + .34 * swing, 0, s * .26); p['fore' + side] = (-.62 - .14 * math.sin(u - .6), 0, 0); p['hand' + side] = (.30, 0, 0)
    p['hips'] = (.20, .10 * math.sin(w), .04 * math.sin(w)); p['chest'] = (.34 + .04 * math.cos(2 * w), -.18 * math.sin(w), -.06 * math.sin(w))
    p['head'] = (-.44 - .03 * math.cos(2 * w), .08 * math.sin(w), .02 * math.sin(w)); p['cloak'] = (.62 + .13 * math.sin(2 * w - 1), .05 * math.sin(w), .07 * math.sin(w - 1))
    p['hop'] = (.022 * abs(math.sin(w)),)
    return p

def windup(t):
    # The knives arrive exactly at t = 1, when the simulation lands the hit.
    if t <= .78: return keys(t, (0, HANG), (.50, DRAWN), (.78, PEAK))
    k = ((t - .78) / .22) ** 1.6
    return {b: tuple(x + (y - x) * k for x, y in zip(PEAK[b], STRUCK[b])) for b in PEAK}

def opened(t):
    # Carried past the target, catching its balance.
    over = {**STRUCK, 'chest': (.54, .14, .05), 'head': (-.24, .10, .06), 'cloak': (.20, 0, 0), 'move': (0, 0, .19)}
    gather = {**STRUCK, 'chest': (.34, -.10, -.03), 'head': (-.34, -.12, 0), 'cloak': (.08, 0, 0), 'move': (0, 0, .12)}
    return keys(t, (0, STRUCK), (.35, over), (.70, gather), (1, over))

def stagger(t):
    knocked = {**HANG, **both(arm=(-.45, 0, 1.05), fore=(-.60, 0, 0), hand=(-.10, 0, 0)),
        'thighL': (-.70, 0, -.12), 'shinL': (.60, 0, 0), 'footL': (0, 0, 0), 'thighR': (0, 0, .14), 'shinR': (.56, 0, 0), 'footR': (-.30, 0, 0),
        'hips': (-.16, .16, .08), 'chest': (-.34, .24, .15), 'head': (-.36, .30, .24), 'cloak': (.70, 0, .10), 'move': (0, 0, -.18)}
    reel = {**knocked, **both(arm=(-.30, 0, .48), fore=(-.60, 0, 0), hand=(.05, 0, 0), thigh=(-.36, 0, .12), shin=(.52, 0, 0), foot=(-.18, 0, 0)),
        'hips': (0, -.12, -.07), 'chest': (.10, -.22, -.15), 'head': (.12, -.24, -.22), 'cloak': (.15, 0, -.12), 'move': (0, 0, -.14)}
    return keys(t, (0, HANG), (.22, knocked), (.60, reel), (1, {**reel, 'chest': (.16, .06, .05), 'head': (-.02, .10, .08), 'cloak': (.05, 0, .03), 'move': (0, 0, -.08)}))

def attack(t):
    # Left, right: quick alternating cuts.
    w = t * math.tau
    p = {**HANG, **both(thigh=(-.36, 0, .09), shin=(.50, 0, 0), foot=(-.18, 0, 0)), 'hips': (.10, .08 * math.sin(w), 0), 'cloak': (.14 + .08 * math.sin(2 * w), 0, .05 * math.sin(w)),
        'chest': (.20, .36 * math.sin(w), .05 * math.sin(w)), 'head': (-.22, -.32 * math.sin(w), 0)}
    for side, offset in (('L', 0), ('R', .5)):
        s = 1 if side == 'R' else -1
        a = keys((t + offset) % 1, (0, {'a': (-.95, -1.0, .10)}), (.30, {'a': (-1.90, -1.15, -.35)}), (.50, {'a': (-.80, -.25, -.12)}), (1, {'a': (-.95, -1.0, .10)}))['a']
        p['arm' + side] = (a[0], 0, s * a[2]); p['fore' + side] = (a[1], 0, 0); p['hand' + side] = (.05, 0, 0)
    return p

clip('idle', 140, idle); clip('walk', 11, walk); clip('windup', 24, windup)
clip('open', 18, opened); clip('stagger', 15, stagger); clip('attack', 13, attack)
for name, frame in (('idle', 0), ('walk', 3), ('walk', 8), ('windup', 18), ('windup', 24), ('open', 6), ('stagger', 4)):
    print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in ('handL', 'handR', 'footL', 'footR', 'cloak')})
export()
