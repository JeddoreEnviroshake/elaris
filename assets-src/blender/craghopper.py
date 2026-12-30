"""Builds the Craghopper: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/craghopper.py

A stone toad under a cracked boulder shell, with amber crystals growing through
it. It squats on huge folded hind legs and gets about in hops.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from creature_kit import *

BONES = {
    'body': (None, (0, .5, 0)), 'chest': ('body', (0, .50, .10)), 'head': ('chest', (0, .56, .36)), 'jaw': ('head', (0, .470, .40)), 'eyes': ('head', (0, .72, .52)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['arm' + side] = ('chest', (s * .285, .43, .27)); BONES['fore' + side] = ('arm' + side, (s * .375, .265, .235)); BONES['hand' + side] = ('fore' + side, (s * .345, .085, .325))
    BONES['thigh' + side] = ('body', (s * .285, .42, -.24)); BONES['shin' + side] = ('thigh' + side, (s * .420, .345, .040)); BONES['foot' + side] = ('shin' + side, (s * .425, .095, -.270))
begin('craghopper', BONES)
HIDE, SHELL, AMBER, CLAW, COAL, IRIS, GLINT, MAW = range(8)

flesh(HIDE, [
    ((0, .470, .06), (.330, .235, .390)), ((0, .455, -.22), (.300, .210, .260)),
    ((0, .560, .46), (.285, .165, .230)), ((0, .525, .600), (.225, .110, .130)), ((.150, .680, .490), (.098, .092, .100)), ((0, .400, .34), (.240, .130, .200)),
], [
    ([(.220, .45, .26), (.330, .375, .245), (.375, .265, .235), (.365, .160, .285), (.345, .085, .325)], [.140, .108, .082, .070, .060]),
    ([(.345, .066, .320), (.350, .062, .400)], [.066, .060]),
    ([(.215, .43, -.24), (.350, .420, -.120), (.420, .345, .040)], [.200, .180, .110]),
    ([(.420, .330, .045), (.440, .220, -.110), (.425, .095, -.270)], [.092, .080, .062]),
    ([(.425, .068, -.280), (.435, .070, -.120), (.440, .064, -.020)], [.062, .070, .062]),
], {
    'body': ((0, .47, -.32), (0, .48, -.02), .28), 'chest': ((0, .46, .08), (0, .45, .30), .29), 'head': ((0, .59, .42), (0, .54, .64), .21),
    'armR': ((.255, .43, .26), (.370, .290, .238), .100), 'foreR': ((.375, .245, .240), (.348, .115, .312), .074), 'handR': ((.345, .062, .325), (.350, .045, .400), .062),
    'thighR': ((.250, .43, -.22), (.405, .365, .010), .165), 'shinR': ((.425, .310, .020), (.427, .130, -.230), .085), 'footR': ((.426, .058, -.270), (.440, .045, -.030), .062),
}, 1080, voxel=.0165, soften=4)

# Toes, wide mouth, throat, heavy-lidded eyes.
for x in (-.052, 0, .052):
    tube('handR', CLAW, [(.350 + x, .050, .425), (.350 + x * 1.5, .040, .480), (.350 + x * 1.7, .006, .520)], [.026, .022, 0], 5)
    tube('footR', CLAW, [(.440 + x * 1.1, .050, .005), (.440 + x * 1.6, .040, .070), (.440 + x * 1.9, .006, .110)], [.028, .024, 0], 5)
ball('jaw', HIDE, (0, .452, .530), (.215, .055, .185), (.06, 0, 0), 12, 5); ball('jaw', MAW, (0, .482, .545), (.180, .030, .150), (.06, 0, 0), 10, 4)
eye((.176, .708, .560), .055, .62, COAL, IRIS, GLINT, slit=.40)
for s in (-1, 1):
    tube('head', HIDE, [(s * .085, .755, .570), (s * .170, .800, .545), (s * .262, .745, .470)], [.022, .034, .014], 6)
    ball('head', COAL, (s * .045, .598, .712), (.014, .011, .010), (0, 0, 0), 5, 3)

# The shell: cracked boulders round a domed back; the top stays low enough to sit on.
def rock(bone, at, size, turn, seed, material=SHELL):
    """A rough stone: a coarse ball with its corners knocked about."""
    part = kit.bmesh.new(); kit.bmesh.ops.create_icosphere(part, subdivisions=1, radius=1); m = Euler(turn).to_matrix()
    for i, v in enumerate(part.verts):
        k = 1 + .20 * math.sin(i * 12.9 + seed * 7.1); v.co = Vector(at) + m @ Vector((v.co.x * size[0] * k, v.co.y * size[1] * (2 - k), v.co.z * size[2] * k))
    kit.commit(part, bone, material)
rock('chest', (0, .690, .165), (.215, .185, .190), (-.15, .3, 0), 1); rock('body', (0, .690, -.115), (.225, .195, .200), (.10, 1.1, 0), 2); rock('body', (0, .600, -.375), (.210, .165, .165), (.55, .4, 0), 3)
for s in (-1, 1):
    rock('chest', (s * .235, .605, .175), (.180, .175, .175), (0, s * .5, -s * .5), 4 + s); rock('body', (s * .265, .605, -.085), (.180, .185, .185), (0, s * 1.4, -s * .55), 7 + s)
    rock('body', (s * .205, .555, -.325), (.165, .160, .165), (.4, s * .2, -s * .5), 10 + s); rock('chest', (s * .305, .480, .060), (.105, .105, .150), (0, s * .8, -s * .8), 13 + s)
# Amber grows out of the cracks in clusters.
def crystal(bone, at, tip, r):
    a, b = Vector(at), Vector(tip); mid = a + (b - a) * .72; tube(bone, AMBER, [a, mid, b], [r, r * .86, 0], 5, smooth=False)
for s in (-1, 1):
    for x, y, z, dx, dy, dz, r in ((.205, .690, .060, .13, .33, .02, .054), (.255, .680, .125, .19, .20, .06, .038), (.180, .700, -.020, .05, .22, -.04, .036), (.215, .660, -.235, .13, .26, -.08, .046), (.255, .620, -.300, .19, .13, -.10, .032), (.150, .670, -.290, .04, .19, -.10, .030)):
        crystal('chest' if z > 0 else 'body', (s * x, y, z), (s * (x + dx), y + dy, z + dz), r)
for i, (x, z) in enumerate(((.075, .500), (-.090, .470), (0, .420))): rock('head', (x, .705, z), (.060, .042, .058), (.2, i, 0), 20 + i)

SLATE, MOSS = 0x66705a, 0x667a30
bake_model((surface('hide', SLATE, 0x8f9583, 0x33372f, 0xb0b39c, .9, scale=1.7, scales=.8, under=0xb6b092, marks=((0x4a5148, (0, .66, .10), (.40, .13, .50), .5), (0x9c9a78, (.42, .06, .0), (.10, .07, .40), .4))),
            surface('shell', 0x51483d, 0x746856, 0x1e1914, 0xa1937a, 1.3, scale=1.5, scales=.35, marks=tuple((MOSS, at, r, .8) for at, r in (((0, .87, .15), (.20, .06, .14)), ((0, .88, -.12), (.17, .06, .15)), ((.27, .76, .16), (.12, .08, .12)), ((-.27, .76, .16), (.12, .08, .12)), ((.10, .73, -.42), (.15, .08, .10))))),
            surface('amber', 0xd9791a, 0xffb648, 0x8a3c08, 0xffd98a, .2, scale=1.5, glow=.42), surface('claw', 0x3b3a33, 0x5a574b, 0x161510, 0x878270, .4, scale=2), surface('coal', 0x121312, 0x1d1f1d, 0x080908, 0x343833, .3, scale=2),
            surface('iris', 0xe09a26, 0, 0, 0, 0, glow=True), surface('glint', 0xfffaf0, 0, 0, 0, 0, glow=True), surface('maw', 0x7a3a34, 0x95504a, 0x3a1614, 0xb06c64, .3, scale=2)), 3200, 760, map_size=384, roughness=.8, ground=SOLE_BONES, uv_angle=66)

LOW = {**four((.02, .02, 0), (.02, .0, 0)), 'chest': (.08, 0, 0), 'head': (.10, 0, 0), 'jaw': (.05, 0, 0)}
def croak(t):
    # The throat pumps; now and then it gapes.
    k = max(0, math.sin((t - .45) / .10 * pi)) if .45 < t < .55 else 0
    return {'jaw': (.03 + .03 * math.sin(t * math.tau * 14) + .38 * k, 0, 0), 'head': (-.16 * k, 0, 0)}
HOP = {'thighL': 0, 'thighR': .0, 'armL': -.30, 'armR': -.30}
motions(walk=(.86, .64, .10), run=(1.8, .22, .20), low=LOW, idle=croak, weight=1.4, gait=AMBLE, bound={'armL': 0, 'armR': .02, 'thighL': .50, 'thighR': .51}, hop=.17, crouch=.06, sink=.10, toe=-.15, ears=False, gallop_head=.02, strike_at=.41,
    # Squats right down, then rams with the brow stone.
    coil={**four((-.03, .10, 0), (.05, .09, 0)), 'chest': (-.10, 0, 0), 'head': (-.16, 0, 0), 'move': (0, 0, -.14)},
    leap={**four((.08, .10, -.3), (-.16, .0, .3)), 'chest': (-.06, 0, 0), 'head': (.04, 0, 0), 'jaw': (.30, 0, 0), 'move': (0, 0, .15), 'hop': (.10,)},
    strike={**four((.03, .06, 0), (-.14, .0, 0)), 'chest': (.18, 0, 0), 'head': (.28, 0, 0), 'move': (0, 0, .22)},
    after={**four((.02, .03, 0), (-.08, .0, 0)), 'chest': (.08, .05, 0), 'head': (.10, .06, .05), 'jaw': (.12, 0, 0), 'move': (0, 0, .12)},
    flinch={**four((-.03, .06, 0), (.02, .03, 0)), 'chest': (-.02, .10, .05), 'head': (-.14, .16, .10), 'jaw': (.40, 0, 0), 'move': (0, 0, -.08)},
    call={'chest': (-.08, 0, 0), 'head': (-.24, 0, 0), 'jaw': (.55, 0, 0)})
export('elaris-wildlife')
