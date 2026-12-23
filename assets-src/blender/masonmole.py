"""Builds the Masonmole: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/masonmole.py

A barrel of dark velvet with trowel hands and stone chips stuck in its coat. The
Glassback boss wears crystals on it, so the back stays about .8 high.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from creature_kit import *

BONES = {
    'body': (None, (0, .5, 0)), 'chest': ('body', (0, .47, .06)), 'head': ('chest', (0, .55, .36)), 'jaw': ('head', (0, .450, .50)), 'nose': ('head', (0, .50, .66)), 'eyes': ('head', (0, .60, .52)),
    'tail': ('body', (0, .42, -.50)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['arm' + side] = ('chest', (s * .250, .43, .25)); BONES['fore' + side] = ('arm' + side, (s * .385, .285, .195)); BONES['hand' + side] = ('fore' + side, (s * .365, .115, .300))
    BONES['thigh' + side] = ('body', (s * .200, .40, -.26)); BONES['shin' + side] = ('thigh' + side, (s * .285, .260, -.150)); BONES['foot' + side] = ('shin' + side, (s * .270, .095, -.310))
begin('masonmole', BONES)
FUR, PINK, CLAW, STONE, COAL, IRIS, GLINT, CREAM = range(8)

flesh(FUR, [
    ((0, .480, .14), (.350, .315, .330)), ((0, .470, -.24), (.325, .300, .290)),
    ((0, .560, .400), (.235, .205, .220)), ((.110, .515, .480), (.105, .095, .110)),
], [
    ([(0, .490, .22), (0, .490, -.02), (0, .475, -.28)], [.330, .335, .305]),
    ([(0, .540, .50), (0, .510, .640), (0, .495, .760)], [.150, .088, .060]),
    ([(.190, .45, .25), (.330, .385, .210), (.385, .285, .195), (.378, .180, .255), (.365, .125, .300)], [.165, .135, .108, .096, .090]),
    ([(.360, .098, .300), (.372, .096, .380)], [.080, .080]),
    ([(.155, .43, -.26), (.250, .350, -.190), (.285, .260, -.150), (.280, .160, -.250), (.270, .095, -.310)], [.180, .140, .098, .068, .058]),
    ([(.270, .066, -.315), (.280, .064, -.200)], [.054, .056]),
], {
    'body': ((0, .47, -.34), (0, .48, -.04), .30), 'chest': ((0, .48, .06), (0, .48, .30), .31), 'head': ((0, .56, .38), (0, .51, .62), .19), 'nose': ((0, .50, .70), (0, .495, .76), .06),
    'armR': ((.225, .43, .245), (.375, .31, .200), .130), 'foreR': ((.385, .260, .205), (.367, .145, .285), .098), 'handR': ((.362, .078, .305), (.372, .072, .390), .088),
    'thighR': ((.175, .42, -.26), (.278, .28, -.160), .150), 'shinR': ((.284, .230, -.170), (.272, .125, -.285), .072), 'footR': ((.270, .055, -.310), (.280, .045, -.200), .056),
}, 1060, voxel=.0165, soften=4)

# Trowel hands: five broad flat claws, fanned and turned out for digging.
ball('handR', PINK, (.374, .054, .385), (.128, .054, .115), (0, .08, 0), 10, 6); ball('footR', PINK, (.278, .044, -.215), (.076, .044, .105), (0, .06, 0), 9, 5)
for i, x in enumerate((-.096, -.050, 0, .050, .094)):
    l = .165 - .034 * abs(i - 2); a = Vector((.376 + x, .062, .435 - .022 * abs(i - 2))); b = a + Vector((x * .30 + .006, .006, l * .55)); c = a + Vector((x * .55 + .012, -.061, l))
    tube('handR', CLAW, [a, b, c], [.032, .029, 0], 6)
for x in (-.042, 0, .042): tube('footR', CLAW, [(.280 + x, .046, -.150), (.280 + x * 1.3, .040, -.090), (.280 + x * 1.5, .001, -.052)], [.021, .018, 0], 5)
# Pink nose with feelers, jaw, tiny eyes under heavy brows.
ball('nose', PINK, (0, .492, .800), (.056, .046, .046), (0, 0, 0), 9, 5)
for i in range(7):
    a = (i - 3) * .52; d = Vector((math.sin(a) * .062, math.cos(a) * .054, .030)); tube('nose', PINK, [Vector((0, .490, .806)) + d * .55, Vector((0, .490, .806)) + d * 1.35], [.013, 0], 4)
for s in (-1, 1):
    ball('nose', COAL, (s * .020, .492, .842), (.010, .012, .008), (0, 0, 0), 5, 3)
    for y, l in ((.530, .15), (.505, .17), (.480, .14)): tube('head', CREAM, [(s * .055, y, .690), (s * (.055 + l * .6), y + .012, .685), (s * (.055 + l), y - .014, .645)], [.0045, .0035, 0], 3)
ball('jaw', PINK, (0, .446, .600), (.070, .026, .115), (.06, 0, 0), 9, 4)
for s in (-1, 1): block('head', CREAM, (s * .019, .438, .735), (.030, .048, .014), (.9, .8), .004)
eye((.142, .612, .530), .030, .70, COAL, IRIS, GLINT, slit=.55)
for s in (-1, 1): tube('head', FUR, [(s * .070, .652, .565), (s * .135, .668, .545), (s * .195, .632, .490)], [.018, .026, .010], 5)
# Velvet cheek ruff and a stub of a tail.
fringe('head', FUR, (0, .550, .360), (.215, .190), 6, .38 * pi, .72 * pi, (-.20, -.80), .13, .040); fringe('head', FUR, (0, .550, .360), (.215, .190), 6, -.72 * pi, -.38 * pi, (-.20, -.80), .13, .040)
fringe('chest', FUR, (0, .470, .10), (.325, .300), 5, .40 * pi, .66 * pi, (-.35, -.85), .12, .042); fringe('chest', FUR, (0, .470, .10), (.325, .300), 5, -.66 * pi, -.40 * pi, (-.35, -.85), .12, .042)
fringe('body', FUR, (0, .465, -.24), (.300, .285), 5, .34 * pi, .66 * pi, (-.30, -.85), .13, .042, 1); fringe('body', FUR, (0, .465, -.24), (.300, .285), 5, -.66 * pi, -.34 * pi, (-.30, -.85), .13, .042, 1)
tube('tail', PINK, [(0, .43, -.50), (0, .41, -.60), (0, .45, -.69)], [.036, .026, .006], 6)
# Stone chips it has built into its coat, thickest over the shoulders.
for x, y, z, r, t in ((.0, .800, .20, .085, .3), (.150, .770, .13, .075, 1.1), (-.160, .765, .16, .070, 2.0), (.095, .785, -.03, .070, .7), (-.080, .790, .00, .080, 1.7), (.215, .700, -.02, .070, 2.6), (-.225, .695, -.04, .072, .2), (.05, .755, -.24, .068, 1.4), (-.140, .725, -.22, .060, 2.2), (.180, .690, -.24, .056, .5)):
    block('chest' if z > .05 else 'body', STONE, (x, y, z), (r * 1.9, r * .75, r * 1.5), (.66, .62), .012, turn=(-.35 * (z < -.1) , t, -x * 2.4))

VELVET, MASK = 0x453a3c, 0xd8be92
bake_model((surface('fur', VELVET, 0x6d5f66, 0x1d171b, 0x8c7b80, .5, scale=1.6, fur=.8, legs=.30, marks=(
                (MASK, (0, .560, .60), (.115, .135, .20), .35), (0x2a2227, (.150, .610, .52), (.062, .050, .075), .35), (0x8d7f74, (0, .235, .0), (.26, .12, .45), .4), (0x8a6a60, (.372, .06, .38), (.13, .07, .12), .4), (0x8a6a60, (.280, .04, -.25), (.10, .06, .13), .4))),
            surface('pink', 0xb8766c, 0xd49488, 0x70403a, 0xe8b4a6, .3, scale=2), surface('claw', 0xcdbb92, 0xe6d8b4, 0x7a6846, 0xfff4d4, .5, scale=1.8), surface('stone', 0x7c7a70, 0xa09d90, 0x37352f, 0xc6c2b2, 1., scale=1.8),
            surface('coal', 0x121012, 0x1c191c, 0x080708, 0x332e33, .3, scale=2), surface('iris', 0x9a6230, 0, 0, 0, 0, glow=.6), surface('glint', 0xfffaf0, 0, 0, 0, 0, glow=True), surface('cream', 0xe6dabc, 0xf6eed6, 0x9a8a66, 0xffffff, .2, scale=2)),
           3900, 860, map_size=384, roughness=.9, ground=SOLE_BONES, uv_angle=66)

LOW = {**four((.02, .03, 0), (0, .02, 0)), 'chest': (.06, 0, 0), 'head': (.10, 0, 0), 'jaw': (.12, 0, 0)}
def sniff(t):
    # Always smelling; now and then it scrapes at the dirt.
    dig = keys(t, (0, {'n': (0, 0, 0)}), (.48, {'n': (0, 0, 0)}), (.53, {'n': (1, 0, 0)}), (.68, {'n': (1, 0, 0)}), (.74, {'n': (0, 0, 0)}), (1, {'n': (0, 0, 0)}))['n'][0]; s = math.sin(t * math.tau * 14)
    return {'nose': (.12 * math.sin(t * math.tau * 9), .14 * math.sin(t * math.tau * 7), 0), 'chest': (.06 * dig, .05 * dig * s, 0), 'head': (.20 * dig, 0, 0), 'armR': (-.35 * dig * max(0, s), 0, 0), 'armL': (-.35 * dig * max(0, -s), 0, 0), 'foreR': (.28 * dig * max(0, s), 0, 0), 'foreL': (.28 * dig * max(0, -s), 0, 0)}
motions(walk=(.36, .73, .05), run=(.80, .42, .07), low=LOW, tail=('tail',), idle=sniff, weight=1.6, gait=AMBLE, bound={'armL': 0, 'thighR': .03, 'armR': .5, 'thighL': .53}, hop=.0, crouch=.05, sink=.06, toe=-.15, ears=False, gallop_head=.02, strike_at=.41,
    # Rears with one trowel high, then rakes it down.
    coil={**four((-.02, .02, 0), (.03, .05, 0)), **reach(*FRONT, -.02, .16, -.5), 'chest': (-.22, .12, .05), 'head': (.06, .05, 0), 'move': (0, 0, -.08)},
    leap={**four((.04, .06, 0), (-.03, .0, .1)), 'armR': (-1.25, 0, .2), 'foreR': (-.35, 0, 0), 'handR': (-.4, 0, 0), 'chest': (-.26, .24, .08), 'head': (.10, -.05, 0), 'jaw': (.30, 0, 0), 'move': (0, 0, .06)},
    strike={**four((.05, .02, 0), (-.08, .02, 0)), 'armR': (-.35, 0, -.1), 'foreR': (.10, 0, 0), 'handR': (.3, 0, 0), 'chest': (.14, -.22, -.06), 'head': (-.02, .10, 0), 'jaw': (.22, 0, 0), 'move': (0, 0, .15)},
    after={**four((.03, .02, 0), (-.05, .02, 0)), 'chest': (.10, -.12, -.03), 'head': (.02, .06, 0), 'move': (0, 0, .09)},
    flinch={**four((-.03, .02, 0), (.02, .03, 0)), 'chest': (-.10, .14, .06), 'head': (-.14, .18, .12), 'jaw': (.36, 0, 0), 'move': (0, 0, -.07), 'nose': (-.3, 0, 0)},
    call={'chest': (-.12, 0, 0), 'head': (-.20, 0, 0), 'jaw': (.40, 0, 0), 'nose': (-.2, 0, 0)})
export('elaris-wildlife')
