"""Builds the Slingtail: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/slingtail.py

A masked climber that keeps a stone in the curl of its ringed tail and throws it
overhead. The `stone` bone shrinks away as the throw lets go, then grows back.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from creature_kit import *

BONES = {
    'body': (None, (0, .5, 0)), 'chest': ('body', (0, .52, .06)), 'neck': ('chest', (0, .60, .32)), 'head': ('neck', (0, .72, .40)), 'jaw': ('head', (0, .655, .50)), 'eyes': ('head', (0, .77, .58)),
    'tail': ('body', (0, .55, -.40)), 'tail2': ('tail', (0, .66, -.72)), 'tail3': ('tail2', (0, 1.00, -1.00)), 'tail4': ('tail3', (0, 1.36, -.98)), 'stone': ('tail4', (0, 1.44, -.70)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['ear' + side] = ('head', (s * .150, .87, .40))
    BONES['arm' + side] = ('chest', (s * .150, .46, .26)); BONES['fore' + side] = ('arm' + side, (s * .190, .285, .205)); BONES['hand' + side] = ('fore' + side, (s * .185, .085, .275))
    BONES['thigh' + side] = ('body', (s * .155, .47, -.26)); BONES['shin' + side] = ('thigh' + side, (s * .215, .290, -.170)); BONES['foot' + side] = ('shin' + side, (s * .200, .130, -.340))
begin('slingtail', BONES)
kit.SWELLS.add('stone')
FUR, CREAM, DARK, STONE, COAL, IRIS, GLINT = range(7)

flesh(FUR, [
    ((0, .525, .20), (.225, .220, .230)), ((0, .520, -.22), (.230, .220, .230)),
    ((0, .765, .450), (.215, .185, .190)), ((.090, .705, .520), (.085, .070, .085)),
], [
    ([(0, .530, .24), (0, .525, .02), (0, .525, -.24)], [.220, .210, .215]),
    ([(0, .570, .28), (0, .700, .41)], [.165, .150]),
    ([(0, .735, .560), (0, .705, .670), (0, .695, .735)], [.095, .058, .040]),
    ([(.115, .48, .26), (.175, .380, .220), (.190, .285, .205), (.186, .180, .240), (.185, .085, .275)], [.115, .082, .058, .046, .048]),
    ([(.185, .060, .272), (.188, .060, .350)], [.052, .058]),
    ([(.115, .49, -.26), (.190, .390, -.210), (.215, .290, -.170), (.208, .200, -.260), (.200, .130, -.340), (.200, .080, -.335)], [.150, .115, .068, .050, .046, .044]),
    ([(.200, .060, -.330), (.204, .058, -.235)], [.050, .056]),
    ([(0, .555, -.38), (0, .575, -.56), (0, .690, -.76), (0, .850, -.93), (0, 1.050, -1.03), (0, 1.250, -1.03), (0, 1.400, -.94), (0, 1.470, -.80), (0, 1.440, -.68)], [.090, .100, .125, .140, .145, .140, .125, .100, .055]),
], {
    'body': ((0, .52, -.30), (0, .52, -.04), .195), 'chest': ((0, .52, .06), (0, .54, .26), .20), 'neck': ((0, .62, .33), (0, .69, .39), .15), 'head': ((0, .76, .44), (0, .71, .66), .16),
    'tail': ((0, .565, -.45), (0, .64, -.68), .11), 'tail2': ((0, .72, -.79), (0, .94, -.98), .14), 'tail3': ((0, 1.06, -1.03), (0, 1.31, -1.01), .145), 'tail4': ((0, 1.40, -.94), (0, 1.45, -.69), .12),
    'armR': ((.135, .47, .26), (.187, .31, .208), .085), 'foreR': ((.190, .265, .212), (.185, .115, .265), .052), 'handR': ((.185, .055, .275), (.188, .042, .350), .050),
    'thighR': ((.135, .48, -.26), (.212, .31, -.178), .115), 'shinR': ((.213, .270, -.188), (.202, .155, -.315), .054), 'footR': ((.200, .100, -.338), (.204, .042, -.240), .048),
}, 1240, voxel=.0140, soften=4)

# The stone it is about to throw.
part = kit.bmesh.new(); kit.bmesh.ops.create_icosphere(part, subdivisions=1, radius=.098)
for i, v in enumerate(part.verts): v.co = v.co * (1 + .13 * math.sin(i * 12.9)) + Vector((0, 1.335, -.745))
kit.commit(part, 'stone', STONE)

ball('head', COAL, (0, .706, .778), (.032, .024, .022), (0, 0, 0), 7, 4)
ball('jaw', CREAM, (0, .652, .600), (.055, .026, .095), (.05, 0, 0), 8, 4)
eye((.100, .776, .598), .037, .60, COAL, IRIS, GLINT, slit=.42)
for s in (-1, 1):
    tube('head', CREAM, [(s * .040, .826, .610), (s * .095, .842, .592), (s * .150, .815, .540)], [.012, .017, .008], 5)
sheet('earR', FUR, [[(.080, .895, .420), (.140, .895, .385), (.185, .835, .395)], [(.140, 1.000, .425), (.205, .990, .385), (.245, .915, .395)], [(.215, 1.060, .410), (.240, 1.050, .398), (.255, 1.020, .398)]], .012)
sheet('earR', CREAM, [[(.095, .898, .424), (.140, .897, .401), (.172, .852, .407)], [(.146, .985, .430), (.198, .977, .401), (.230, .917, .407)], [(.210, 1.032, .417), (.228, 1.026, .410), (.238, 1.004, .410)]], .003)
ball('handR', DARK, (.188, .040, .335), (.062, .040, .082), (0, 0, 0), 9, 5); ball('footR', DARK, (.204, .040, -.245), (.062, .040, .085), (0, 0, 0), 9, 5)
for x, bone, z in ((.188, 'handR', .390), (.204, 'footR', -.190)):
    for d in (-.034, 0, .034): tube(bone, COAL, [(x + d, .046, z), (x + d * 1.3, .034, z + .042), (x + d * 1.4, .001, z + .055)], [.014, .012, 0], 4)
# Ear tufts, cheek ruff, bib, and a bottle-brush tail.
for a in (-.3, .1, .5): tuft('earR', CREAM, (.225, 1.030, .400), (.250 + math.sin(a) * .07, 1.030 + math.cos(a) * .10, .375), .016)
fringe('head', CREAM, (0, .740, .440), (.165, .130), 7, .45 * pi, .84 * pi, (-.35, -.65), .12, .028); fringe('head', CREAM, (0, .740, .440), (.165, .130), 7, -.84 * pi, -.45 * pi, (-.35, -.65), .12, .028)
fringe('chest', CREAM, (0, .560, .355), (.105, .120), 7, .62 * pi, 1.38 * pi, (-.85, .02), .11, .028)
def brush(bone, at, along, r, k, material, turn):
    along = Vector(along).normalized(); side = Vector((1, 0, 0)); up = along.cross(side)
    for i in range(k):
        a = turn + i * math.tau / k; d = side * math.cos(a) + up * math.sin(a); p = Vector(at) + d * r * .78; tuft(bone, material, p, p + d * .055 + along * .120, .034)
for bone, at, along, r, m, turn in (('tail', (0, .655, -.70), (0, .5, -.8), .108, CREAM, 0), ('tail2', (0, .815, -.89), (0, .7, -.7), .132, CREAM, .5), ('tail2', (0, 1.00, -1.005), (0, .9, -.4), .138, CREAM, 0),
        ('tail3', (0, 1.200, -1.030), (0, 1, 0), .140, CREAM, .5), ('tail3', (0, 1.360, -.970), (0, .8, .6), .125, CREAM, 0), ('tail4', (0, 1.450, -.850), (0, .5, .9), .100, DARK, .5)): brush(bone, at, along, r, 7, m, turn)

UMBER, SOOT, PALE = 0x86683e, 0x2c2a26, 0xe4d4a6
def rings():
    # Dark bands across the tail: each is a short row of balls square to its run.
    bands = []
    for y, z, dy, dz in ((.590, -.61, .35, -.94), (.720, -.79, .70, -.71), (.890, -.955, .82, -.57), (1.090, -1.030, 1, -.1), (1.280, -1.015, .93, .37), (1.430, -.890, .55, .84)):
        bands += [(SOOT, (0, y - dz * k, z + dy * k), (.26, .050, .050), .15) for k in (-.14, -.08, -.027, .027, .08, .14)]
    return ((PALE, (0, 1.05, -1.02), (.30, .58, .44), .12),) + tuple(bands)
bake_model((surface('fur', UMBER, 0xa98852, 0x43301c, 0xcbaa70, .5, scale=2, fur=.95, legs=.36, marks=rings() + (
                (PALE, (0, .350, .02), (.13, .10, .42), .4), (PALE, (0, .680, .66), (.110, .070, .16), .35), (SOOT, (.105, .775, .575), (.082, .052, .070), .3), (SOOT, (.187, .06, .31), (.08, .11, .12), .4), (SOOT, (.202, .07, -.29), (.08, .13, .14), .4), (PALE, (0, .860, .57), (.045, .10, .09), .4))),
            surface('cream', PALE, 0xf4e8c6, 0x9c8758, 0xfff6de, .45, scale=2, fur=.7), surface('dark', SOOT, 0x46423a, 0x131210, 0x5f594d, .45, scale=2, fur=.7), surface('stone', 0x807d72, 0xa5a294, 0x3a3831, 0xcac6b6, 1., scale=1.8),
            surface('coal', 0x121110, 0x1e1c1a, 0x080807, 0x353230, .3, scale=2), surface('iris', 0xd0a43a, 0, 0, 0, 0, glow=True), surface('glint', 0xfffaf0, 0, 0, 0, 0, glow=True)), 3700, 860, map_size=384, roughness=.86, ground=SOLE_BONES, uv_angle=66)

LOW = {**four((.03, .05, 0), (-.01, .04, 0)), 'chest': (.05, 0, 0), 'neck': (.08, 0, 0), 'head': (-.04, 0, 0), 'jaw': (.10, 0, 0), 'tail': (.12, 0, 0), 'tail2': (.10, 0, 0), 'tail3': (.12, 0, 0), 'tail4': (.10, 0, 0), **both(ear=(-.35, 0, .2))}
def perch(t):
    # Quick head turns, like a squirrel; the tail tosses and catches its stone.
    look = keys(t, (0, {'n': (0, 0, 0)}), (.12, {'n': (0, 0, 0)}), (.14, {'n': (0, .45, .12)}), (.30, {'n': (0, .45, .12)}), (.32, {'n': (-.08, -.40, -.15)}), (.46, {'n': (-.08, -.40, -.15)}), (.49, {'n': (0, 0, 0)}), (1, {'n': (0, 0, 0)}))['n']
    w = t * math.tau * 3; return {'head': look, 'tail3': (.06 * math.sin(w), 0, 0), 'tail4': (.10 * math.sin(w - .8), 0, 0)}
motions(walk=(.40, .56, .06), run=(1.6, .24, .13), low=LOW, tail=('tail', 'tail2', 'tail3', 'tail4'), idle=perch, weight=.8, gait=TROT, hop=.06, crouch=.04, sink=.02, toe=.2, gallop_head=.06, strike_at=.41,
    # Draws the tail back, then whips it overhead; the stone leaves at the top.
    coil={**four((.05, .06, 0), (.02, .06, 0)), 'chest': (-.05, 0, 0), 'neck': (-.05, 0, 0), 'head': (.02, 0, 0), 'move': (0, 0, -.06), 'tail': (-.45, 0, 0), 'tail2': (-.35, 0, 0), 'tail3': (-.30, 0, 0), 'tail4': (-.25, 0, 0)},
    leap={**four((.03, .03, 0), (.02, .02, 0)), 'chest': (.05, 0, 0), 'neck': (.05, 0, 0), 'move': (0, 0, .02), 'tail': (.35, 0, 0), 'tail2': (.30, 0, 0), 'tail3': (.20, 0, 0), 'tail4': (-.10, 0, 0), 'stone~': (1,)},
    strike={**four((-.02, .06, 0), (-.05, .0, 0)), 'chest': (.16, 0, 0), 'neck': (.12, 0, 0), 'head': (-.10, 0, 0), 'jaw': (.30, 0, 0), 'move': (0, 0, .10), 'tail': (.62, 0, 0), 'tail2': (.55, 0, 0), 'tail3': (.50, 0, 0), 'tail4': (.30, 0, 0), 'stone~': (.02,)},
    after={**four((0, .04, 0), (-.03, .02, 0)), 'chest': (.08, 0, 0), 'neck': (.06, 0, 0), 'move': (0, 0, .05), 'tail': (.30, 0, 0), 'tail2': (.35, 0, 0), 'tail3': (.42, 0, 0), 'tail4': (.40, 0, 0), 'stone~': (.02,)},
    flinch={**four((-.04, .05, 0), (.02, .06, 0)), 'chest': (-.08, .16, .06), 'neck': (-.14, .16, .08), 'head': (.02, .26, .16), 'jaw': (.32, 0, 0), 'move': (0, 0, -.09), 'tail': (-.25, .2, 0), 'tail2': (-.2, .2, 0), **both(ear=(-.5, 0, .3))},
    call={'chest': (-.10, 0, 0), 'neck': (-.18, 0, 0), 'head': (-.18, 0, 0), 'jaw': (.45, 0, 0), 'tail3': (.12, 0, 0), 'tail4': (.2, 0, 0)})
export('elaris-wildlife')
