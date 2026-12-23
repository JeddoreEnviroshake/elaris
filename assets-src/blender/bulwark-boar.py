"""Builds the Bulwark Boar: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/bulwark-boar.py

A hump-shouldered boar with bark grown over its flanks. It is ridden, and the
Ironback boss wears armour on it, so the back stays clear and about 1.05 high.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from creature_kit import *

BONES = {
    'body': (None, (0, .5, 0)), 'chest': ('body', (0, .72, .06)), 'neck': ('chest', (0, .82, .46)), 'head': ('neck', (0, .78, .64)), 'jaw': ('head', (0, .625, .78)), 'eyes': ('head', (0, .82, .86)),
    'tail': ('body', (0, .78, -.62)), 'tail2': ('tail', (0, .70, -.76)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['ear' + side] = ('head', (s * .15, .93, .66))
    BONES['arm' + side] = ('chest', (s * .215, .62, .32)); BONES['fore' + side] = ('arm' + side, (s * .245, .365, .265)); BONES['hand' + side] = ('fore' + side, (s * .245, .120, .315))
    BONES['thigh' + side] = ('body', (s * .200, .64, -.36)); BONES['shin' + side] = ('thigh' + side, (s * .235, .390, -.275)); BONES['foot' + side] = ('shin' + side, (s * .230, .185, -.440))
begin('bulwark-boar', BONES)
HIDE, BARK, BRISTLE, IVORY, HOOF, SNOUT, COAL, IRIS, GLINT = range(9)

flesh(HIDE, [
    ((0, .800, .26), (.330, .370, .310)), ((0, .640, .02), (.325, .310, .400)), ((0, .715, -.38), (.295, .310, .270)),
    ((0, .775, .70), (.205, .205, .220)), ((.115, .690, .745), (.110, .110, .140)),
], [
    ([(0, .770, .30), (0, .725, .04), (0, .720, -.18), (0, .720, -.38)], [.350, .325, .315, .295]),
    ([(0, .830, .36), (0, .790, .62)], [.300, .225]),
    ([(0, .755, .80), (0, .690, .965), (0, .658, 1.10), (0, .650, 1.19)], [.165, .124, .112, .104]),
    ([(.170, .64, .31), (.225, .50, .285), (.245, .365, .265), (.245, .24, .285), (.245, .120, .318), (.245, .045, .325)], [.190, .130, .080, .062, .066, .060]),
    ([(.150, .68, -.36), (.220, .52, -.31), (.235, .390, -.275), (.232, .28, -.365), (.230, .185, -.440), (.230, .110, -.425), (.230, .045, -.415)], [.215, .175, .098, .064, .058, .062, .058]),
], {
    'body': ((0, .70, -.44), (0, .68, -.06), .31), 'chest': ((0, .72, .10), (0, .76, .38), .34), 'neck': ((0, .82, .46), (0, .80, .58), .25), 'head': ((0, .78, .70), (0, .67, 1.08), .19),
    'armR': ((.195, .60, .30), (.242, .40, .270), .13), 'foreR': ((.245, .34, .268), (.245, .16, .305), .072), 'handR': ((.245, .100, .315), (.245, .04, .330), .062),
    'thighR': ((.170, .66, -.36), (.232, .43, -.285), .17), 'shinR': ((.235, .37, -.29), (.231, .21, -.42), .078), 'footR': ((.230, .150, -.435), (.230, .04, -.410), .060),
}, 1150, voxel=.0165, soften=4)

# Cloven hooves.
for bone, z in (('handR', .335), ('footR', -.405)):
    x = .245 if bone == 'handR' else .230
    for s in (-1, 1): block(bone, HOOF, (x + s * .034, .042, z), (.062, .084, .125), (.84, .70), .012, turn=(0, s * .12, 0), shift=(0, -.012))
# Snout disc and nostrils, jaw, tusks, brow, ears.
ball('head', SNOUT, (0, .658, 1.172), (.116, .096, .036), (-.22, 0, 0), 12, 5)
for s in (-1, 1):
    ball('head', COAL, (s * .040, .664, 1.208), (.019, .026, .012), (-.22, 0, 0), 6, 4)
    tube('head', IVORY, [(s * .095, .640, .985), (s * .172, .612, 1.040), (s * .218, .690, 1.085), (s * .196, .815, 1.080)], [.036, .036, .025, 0], 7)
    tube('head', IVORY, [(s * .105, .660, .925), (s * .160, .655, .955), (s * .178, .715, .965)], [.024, .021, 0], 5)
    tube('head', HIDE, [(s * .050, .868, .880), (s * .115, .878, .850), (s * .185, .830, .775)], [.026, .036, .014], 5)
ball('jaw', HIDE, (0, .600, .925), (.082, .042, .165), (.10, 0, 0), 9, 5)
sheet('earR', HIDE, [[(.095, .930, .690), (.150, .955, .650), (.205, .905, .660)], [(.135, 1.035, .705), (.205, 1.055, .660), (.265, .985, .665)], [(.245, 1.110, .690), (.262, 1.112, .682), (.280, 1.095, .682)]], .014)
sheet('earR', SNOUT, [[(.112, .940, .698), (.152, .955, .676), (.190, .918, .677)], [(.150, 1.028, .710), (.203, 1.042, .682), (.248, .985, .679)], [(.232, 1.080, .698), (.248, 1.083, .692), (.262, 1.071, .690)]], .003)
eye((.132, .826, .855), .033, .85, COAL, IRIS, GLINT)

# Bark plates shingle over the shoulders and flanks; the middle of the back stays clear.
def plate(bone, x, y, z, w, l, roll, pitch=.12, twist=.1):
    """A torn slab of bark: narrow at the back, lifted at its trailing edge."""
    for s in (-1, 1):
        m = Euler((pitch + .10, s * twist, -s * roll)).to_matrix(); at = Vector((s * x, y, z)); part = kit.bmesh.new(); rows = []
        outline = ((-.46, .42), (.02, .56), (.50, .38), (.44, -.18), (.16, -.40), (.02, -.72), (-.18, -.44), (-.50, -.24))
        for h, k in ((-.05, 1.), (.030, .92), (.052, .58)): rows.append([part.verts.new(at + m @ Vector((s * u * w * k, h, v * l * k))) for u, v in outline])
        n = len(outline)
        for a, b in zip(rows, rows[1:]):
            for q in range(n): part.faces.new((a[q], a[(q + 1) % n], b[(q + 1) % n], b[q]))
        part.faces.new(rows[-1]); kit.commit(part, bone, BARK)
plate('chest', .225, 1.075, .410, .29, .27, .62, -.10, .25); plate('chest', .345, .900, .360, .27, .30, 1.12, .0, -.08)
plate('chest', .245, 1.040, .190, .25, .29, .66, .08, -.12); plate('chest', .360, .850, .130, .29, .27, 1.18, .05, .18)
plate('body', .262, .990, -.040, .22, .26, .80, .08, .14); plate('body', .350, .800, -.110, .25, .31, 1.22, .05, -.15)
plate('body', .225, .990, -.265, .26, .27, .72, .14, -.06); plate('body', .330, .780, -.340, .27, .27, 1.18, .12, .12)
plate('body', .160, .930, -.480, .22, .25, .60, .50, .18)
# Bristle mane from brow to hump, broken round the saddle, then down the rump.
for i in range(9):
    t = i / 8; z = .76 - .52 * t; y = .955 + .205 * math.sin(min(1, t * 1.25) * pi / 2); k = 1 + .3 * math.sin(i * 2.6)
    for s in ((0,) if i % 2 else (-1, 1)): tuft('head' if z > .66 else 'neck' if z > .48 else 'chest', BRISTLE, (s * .038, y - .02, z), (s * .075, y + .125 * k, z - .115), .036)
for i in range(3): tuft('body', BRISTLE, (0, 1.000 - .035 * i, -.42 - .075 * i), (0, 1.075 - .045 * i, -.54 - .085 * i), .034)
fringe('head', BRISTLE, (0, .700, .765), (.170, .130), 6, .55 * pi, .86 * pi, (-.65, -.45), .12, .032); fringe('head', BRISTLE, (0, .700, .765), (.170, .130), 6, -.86 * pi, -.55 * pi, (-.65, -.45), .12, .032)
fringe('chest', BRISTLE, (0, .640, .36), (.20, .225), 7, .70 * pi, 1.30 * pi, (-.75, -.15), .11, .034)
tube('tail', HIDE, [(0, .79, -.62), (0, .765, -.70), (0, .70, -.76)], [.032, .024, .018], 5); tube('tail2', HIDE, [(0, .705, -.755), (.012, .62, -.785)], [.018, .015], 5)
for a in (-.5, .5): tuft('tail2', BRISTLE, (.012, .635, -.783), (.012 + math.sin(a) * .05, .515, -.80), .024)

UMBER, MOSS = 0x6a4329, 0x66743a
bake_model((surface('hide', UMBER, 0x8a5c38, 0x2f1b10, 0xb0824f, .6, scale=1.7, fur=.95, legs=.45, marks=(
                (0xa57e55, (0, .66, 1.00), (.150, .110, .17), .4), (0x4a2f20, (.24, .13, .32), (.12, .20, .15), .35), (0x4a2f20, (.23, .14, -.42), (.12, .22, .15), .35), (0xa07c56, (0, .36, .02), (.30, .14, .55), .4))),
            surface('bark', 0x6b5a42, 0x8a7758, 0x2e2418, 0xb09a72, 1.1, scale=1.5, scales=.5, marks=tuple((MOSS, (s * x, y, z), (.12, .08, .12), .7) for s in (-1, 1) for x, y, z in ((.21, 1.13, .37), (.22, 1.09, .17), (.21, 1.05, -.26), (.36, .93, .10)))),
            surface('bristle', 0x33221a, 0x5a3d2a, 0x140c08, 0x7d5a3c, .5, scale=1.7), surface('ivory', 0xe0d3ae, 0xf5ecd0, 0x8d7850, 0xffffff, .3, scale=1.7),
            surface('hoof', 0x2c241f, 0x453a31, 0x120e0b, 0x6d5f4f, .4, scale=1.7), surface('snout', 0x9c6656, 0xb98070, 0x5b342b, 0xcf9c8a, .4, scale=1.7), surface('coal', 0x120d0b, 0x1c1512, 0x080605, 0x352a24, .3, scale=2),
            surface('iris', 0xd98a1f, 0, 0, 0, 0, glow=True), surface('glint', 0xfffaf0, 0, 0, 0, 0, glow=True)), 4000, 880, map_size=384, roughness=.88, ground=SOLE_BONES, uv_angle=66)

LOW = {**four((.03, .05, 0), (-.02, .02, 0)), 'chest': (.08, 0, 0), 'neck': (.14, 0, 0), 'head': (.12, 0, 0), 'jaw': (.10, 0, 0), **both(ear=(-.35, 0, .2))}
def root(t):
    # Snuffles at the ground, then chews.
    p = keys(t, (0, {'n': (0, 0, 0)}), (.30, {'n': (0, 0, 0)}), (.38, {'n': (.24, .10, 0)}), (.50, {'n': (.27, -.12, 0)}), (.60, {'n': (.22, .06, 0)}), (.68, {'n': (0, 0, 0)}), (1, {'n': (0, 0, 0)}))['n']
    chew = max(0, math.sin((t - .68) / .3 * pi)) if t > .68 else 0
    return {'neck': (p[0], p[1], 0), 'head': (p[0] * .8, p[1] * .6, 0), 'jaw': (.12 * chew * (.5 + .5 * math.sin(t * math.tau * 24)), 0, 0)}
motions(walk=(.38, .71, .055), run=(2.6, .18, .12), low=LOW, tail=('tail', 'tail2'), idle=root, weight=1.5, gait=AMBLE, hop=.05, crouch=.045, gallop_head=.16, strike_at=.41,
    # Drops its head, drives in low, and rips upward with both tusks.
    coil={**four((-.05, .06, 0), (.05, .08, 0)), 'chest': (.05, 0, 0), 'neck': (.26, 0, 0), 'head': (.30, 0, 0), 'move': (0, 0, -.12)},
    leap={**four((.13, .09, -.3), (-.13, .0, .2)), 'chest': (.10, 0, 0), 'neck': (.30, 0, 0), 'head': (.34, 0, 0), 'move': (0, 0, .13)},
    strike={**four((.07, .0, 0), (-.10, .05, 0)), 'chest': (-.14, 0, 0), 'neck': (-.26, .06, .08), 'head': (-.34, .10, .16), 'jaw': (.20, 0, 0), 'move': (0, 0, .17)},
    after={**four((.05, .02, 0), (-.06, .04, 0)), 'chest': (-.05, 0, 0), 'neck': (-.08, -.10, -.08), 'head': (-.10, -.12, -.10), 'move': (0, 0, .09)},
    flinch={**four((-.03, .03, 0), (.02, .06, 0)), 'chest': (-.06, .12, .05), 'neck': (-.10, .18, .08), 'head': (-.12, .22, .16), 'jaw': (.26, 0, 0), 'move': (0, 0, -.07), **both(ear=(-.5, 0, .25))},
    call={'chest': (-.05, 0, 0), 'neck': (-.16, 0, 0), 'head': (-.24, 0, 0), 'jaw': (.40, 0, 0), 'tail': (-.4, 0, 0)})
export('elaris-wildlife')
