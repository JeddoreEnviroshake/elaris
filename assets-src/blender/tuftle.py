"""Builds the Tuftle: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/tuftle.py

A small green fellow under a mound of cotton-grass, with two big leaf ears. The
first creature most players tame, so it must look kind.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from creature_kit import *

BONES = {
    'body': (None, (0, .5, 0)), 'chest': ('body', (0, .46, .08)), 'head': ('chest', (0, .68, .28)), 'jaw': ('head', (0, .600, .42)), 'eyes': ('head', (0, .76, .50)),
    'tail': ('body', (0, .54, -.42)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['ear' + side] = ('head', (s * .13, .90, .28)); BONES['tip' + side] = ('ear' + side, (s * .235, 1.13, .26))
    BONES['arm' + side] = ('chest', (s * .185, .36, .18)); BONES['fore' + side] = ('arm' + side, (s * .215, .220, .150)); BONES['hand' + side] = ('fore' + side, (s * .215, .080, .195))
    BONES['thigh' + side] = ('body', (s * .195, .37, -.22)); BONES['shin' + side] = ('thigh' + side, (s * .240, .230, -.150)); BONES['foot' + side] = ('shin' + side, (s * .230, .085, -.250))
begin('tuftle', BONES)
SKIN, COTTON, LEAF, BLUSH, COAL, IRIS, GLINT, SEED = range(8)

flesh(SKIN, [
    ((0, .440, .06), (.270, .235, .260)), ((0, .435, -.20), (.265, .235, .230)),
    ((0, .740, .335), (.270, .240, .235)), ((.120, .665, .420), (.110, .092, .105)), ((0, .660, .500), (.105, .070, .085)),
], [
    ([(0, .50, .14), (0, .66, .28)], [.225, .215]),
    ([(.150, .38, .18), (.205, .290, .160), (.215, .220, .150), (.215, .140, .172), (.215, .080, .195)], [.120, .092, .078, .070, .070]),
    ([(.215, .072, .190), (.218, .072, .245)], [.074, .078]),
    ([(.150, .39, -.21), (.220, .300, -.175), (.240, .230, -.150), (.236, .150, -.205), (.230, .085, -.250)], [.145, .110, .088, .072, .070]),
    ([(.230, .072, -.250), (.236, .072, -.185)], [.074, .078]),
], {
    'body': ((0, .44, -.26), (0, .44, -.02), .25), 'chest': ((0, .45, .06), (0, .52, .16), .24), 'head': ((0, .74, .32), (0, .70, .44), .23),
    'armR': ((.170, .36, .18), (.213, .24, .152), .095), 'foreR': ((.215, .205, .154), (.215, .110, .186), .074), 'handR': ((.215, .060, .195), (.218, .052, .245), .074),
    'thighR': ((.170, .38, -.215), (.236, .25, -.158), .120), 'shinR': ((.239, .210, -.162), (.232, .115, -.232), .078), 'footR': ((.230, .058, -.250), (.236, .052, -.190), .074),
}, 1000, voxel=.0150, soften=4)

# Face: large bright eyes, a small smile, blush and freckles.
eye((.132, .760, .528), .062, .45, COAL, IRIS, GLINT, slit=.60)
for s in (-1, 1):
    ball('head', BLUSH, (s * .205, .685, .468), (.044, .028, .020), (0, s * .75, 0), 7, 4)
    tube('head', SKIN, [(s * .070, .842, .515), (s * .130, .856, .495), (s * .190, .832, .445)], [.012, .018, .008], 5)
ball('head', SEED, (0, .712, .582), (.028, .020, .016), (0, 0, 0), 7, 4)
ball('jaw', BLUSH, (0, .628, .505), (.078, .024, .075), (.05, 0, 0), 9, 4)
for x, bone, y, z in ((.217, 'handR', .026, .300), (.236, 'footR', .026, -.130)):
    for d in (-.036, 0, .036): ball(bone, SEED, (x + d, y, z - abs(d) * .4), (.021, .022, .030), (0, 0, 0), 6, 4)

# Leaf ears: broad, veined and cupped, bending at a second joint so they flop.
def leaf(bone, bone2, root, tip, width, cup, side=(1, 0, 0), material=LEAF, n=5):
    a, b = Vector(root), Vector(tip); up = (b - a).normalized(); across = Vector(side) - up * Vector(side).dot(up); across.normalize(); out_ = across.cross(up); rows = []
    for i in range(n + 1):
        t = i / n; w = width * (math.sin(math.pi * min(1, t * .92 + .08)) ** .75) if i < n else .004; c = a + (b - a) * t + out_ * cup * math.sin(math.pi * t)
        rows.append([c + across * w * k - out_ * abs(k) * w * -.35 for k in (-1, -.45, 0, .45, 1)])
    # One sheet, weighted like skin, so it folds without splitting.
    before = set(kit.bm.verts); sheet(bone, material, rows, .012); soft = kit.bm.verts.layers.int['flesh']
    for v in set(kit.bm.verts) - before: v[soft] = 1
    m = a + (b - a) * .42
    for name, p, q in ((bone, a, a + (b - a) * .34), (bone2, a + (b - a) * .50, b)):
        kit.SKIN[name] = (p, q, .06); kit.SKIN[name[:-1] + 'L'] = (Vector((-p.x, p.y, p.z)), Vector((-q.x, q.y, q.z)), .06)
leaf('earR', 'tipR', (.120, .905, .285), (.330, 1.420, .235), .125, .03)
for s in (-1, 1): ball('head', SEED, (s * .125, .915, .290), (.040, .032, .036), (0, 0, 0), 7, 4)

# Cotton-grass mound: puffs of down over the back, seeds and small leaves between.
def puff(bone, at, r, turn, k=4):
    r *= 1.14; ball(bone, COTTON, at, (r, r * .90, r), (0, turn, 0), 9, 6)
    for i in range(k):
        a = turn + i * math.tau / k; e = .35 + .5 * (i % 2); d = Vector((math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))); p = Vector(at)
        tuft(bone, COTTON, p + d * r * .78, p + d * r * 1.16 + Vector((0, -.020, -.035)), r * .52)
for bone, x, y, z, r in (('chest', 0, .690, .055, .125), ('chest', .165, .610, .055, .120), ('chest', -.165, .610, .055, .120), ('body', .095, .700, -.095, .125), ('body', -.095, .700, -.095, .125), ('body', .220, .570, -.105, .115), ('body', -.220, .570, -.105, .115),
        ('body', 0, .680, -.245, .125), ('body', .165, .600, -.260, .118), ('body', -.165, .600, -.260, .118), ('body', 0, .560, -.375, .115)): puff(bone, (x, y, z), r, x * 9 + z * 5)
for s in (-1, 1):
    sheet('chest', LEAF, [[(s * .245, .545, .140), (s * .275, .520, .125)], [(s * .300, .600, .175), (s * .350, .540, .130)], [(s * .395, .625, .150), (s * .400, .615, .145)]], .010)
    sheet('body', LEAF, [[(s * .210, .520, -.330), (s * .230, .500, -.300)], [(s * .250, .580, -.390), (s * .320, .520, -.340)], [(s * .345, .610, -.440), (s * .350, .600, -.435)]], .010)
# Leaf-bud tail.
tube('tail', SKIN, [(0, .54, -.44), (0, .585, -.52)], [.030, .022], 5)
for a in (-.9, 0, .9): sheet('tail', LEAF, [[(math.sin(a) * .02 - .012, .580, -.515), (math.sin(a) * .02 + .012, .580, -.515)], [(math.sin(a) * .07 - .040, .665 - abs(a) * .02, -.575), (math.sin(a) * .07 + .040, .665 - abs(a) * .02, -.575)], [(math.sin(a) * .11 - .003, .760 - abs(a) * .05, -.590), (math.sin(a) * .11 + .003, .760 - abs(a) * .05, -.590)]], .009)

GREEN, CREAM = 0x6da070, 0xe6e4bc
bake_model((surface('skin', GREEN, 0x7db37e, 0x2e5238, 0xa4cf96, .35, scale=2, under=0xc4d49c, marks=(
                (CREAM, (0, .640, .53), (.135, .070, .11), .4), (CREAM, (0, .330, .03), (.20, .13, .34), .4), (0x9fce78, (0, .955, .36), (.15, .09, .16), .5), (0x3f7350, (.235, .30, -.16), (.10, .09, .12), .6))),
            surface('cotton', 0xe6e2cc, 0xfaf7e8, 0xa6a883, 0xffffff, .5, scale=2, fur=.35), surface('leaf', 0x5f8f35, 0x86b648, 0x2f5420, 0xb8d46e, .5, scale=2.2, fur=.3), surface('blush', 0xc98a78, 0xe0a592, 0x8a5548, 0xf2c4b2, .2, scale=2),
            surface('coal', 0x17201a, 0x222e26, 0x0b100d, 0x3a463e, .2, scale=2), surface('iris', 0x7fa63c, 0, 0, 0, 0, glow=.9), surface('glint', 0xffffff, 0, 0, 0, 0, glow=True), surface('seed', 0x7a5c3a, 0x9a7a52, 0x3e2c1a, 0xbf9f74, .4, scale=2)),
           3900, 880, map_size=384, roughness=.86, ground=SOLE_BONES, uv_angle=66)

LOW = {**four((.02, .03, 0), (-.01, .02, 0)), 'chest': (.05, 0, 0), 'head': (.06, 0, 0), **both(ear=(-.45, 0, .25), tip=(-.30, 0, .1))}
def dream(t):
    # Looks about, ears swaying a beat behind, then shakes its fluff.
    w = t * math.tau; shake = max(0, math.sin((t - .60) / .10 * pi)) if .60 < t < .70 else 0; s = math.sin(t * math.tau * 42)
    return {'body': (0, 0, .05 * shake * s), 'head': (.03 * math.sin(2 * w), .16 * math.sin(w) + .10 * shake * s, .06 * math.sin(2 * w) - .05 * shake * s), **{b + side: (.05 * math.sin(3 * w - lag), 0, (.05 * math.sin(2 * w - lag) - .22 * shake * math.sin(t * math.tau * 42 - lag)) * sign) for b, lag in (('ear', .5), ('tip', 1.2)) for side, sign in (('L', 1), ('R', 1))}}
motions(walk=(.52, .55, .07), run=(1.4, .22, .11), low=LOW, tail=('tail',), idle=dream, weight=1.1, gait=TROT, hop=.09, crouch=.03, toe=0., gallop_head=.02, strike_at=.41,
    # Hops up and butts with its forehead.
    coil={**four((-.02, .05, 0), (.03, .05, 0)), 'chest': (-.08, 0, 0), 'head': (-.18, 0, 0), 'move': (0, 0, -.10)},
    leap={**four((.07, .06, -.3), (-.08, .0, .3)), 'chest': (.05, 0, 0), 'head': (.12, 0, 0), 'move': (0, 0, .12), 'hop': (.09,)},
    strike={**four((.05, .02, 0), (-.07, .02, 0)), 'chest': (.20, 0, 0), 'head': (.36, 0, 0), 'move': (0, 0, .17), **both(ear=(-.7, 0, .2), tip=(-.5, 0, 0))},
    after={**four((.03, .02, 0), (-.04, .02, 0)), 'chest': (.06, .05, 0), 'head': (.02, .12, .10), 'move': (0, 0, .09), **both(ear=(.25, 0, 0), tip=(.35, 0, 0))},
    flinch={**four((-.03, .02, 0), (.02, .03, 0)), 'chest': (-.08, .12, .06), 'head': (-.12, .20, .16), 'jaw': (.30, 0, 0), 'move': (0, 0, -.08), **both(ear=(.35, 0, .3), tip=(.4, 0, .1))},
    call={'chest': (-.06, 0, 0), 'head': (-.24, 0, 0), 'jaw': (.40, 0, 0), **both(ear=(.15, 0, -.12), tip=(.2, 0, -.1)), 'hop': (.05,)})
export('elaris-wildlife')
