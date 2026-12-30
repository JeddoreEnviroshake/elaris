"""Builds the Mistmoth: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/mistmoth.py

A furred moth that hovers on painted wings. The wing patterns are painted into
the bake as marks, so each wing is only a few triangles. It never lands.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from creature_kit import *

BONES = {
    'body': (None, (0, .5, 0)), 'chest': ('body', (0, .66, .02)), 'head': ('chest', (0, .72, .20)), 'eyes': ('head', (0, .76, .30)),
    'tail': ('body', (0, .60, -.12)), 'tail2': ('tail', (0, .52, -.32)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['feel' + side] = ('head', (s * .070, .86, .28)); BONES['feel2' + side] = ('feel' + side, (s * .160, 1.04, .33))
    BONES['wing' + side] = ('chest', (s * .110, .74, .05)); BONES['far' + side] = ('wing' + side, (s * .500, .86, .10))
    BONES['hind' + side] = ('chest', (s * .100, .71, -.05))
    BONES['leg' + side] = ('chest', (s * .080, .56, .08))
begin('mistmoth', BONES)
FUR, RUFF, FORE, REAR, STALK, COAL, IRIS, GLINT = range(8)

flesh(FUR, [
    ((0, .680, .04), (.165, .160, .170)), ((0, .770, .245), (.145, .135, .135)),
], [
    ([(0, .66, .0), (0, .600, -.16), (0, .520, -.32), (0, .450, -.44)], [.150, .125, .092, .020]),
    ([(0, .70, .08), (0, .76, .20)], [.150, .130]),
], {
    'chest': ((0, .68, -.02), (0, .69, .12), .16), 'head': ((0, .77, .23), (0, .77, .28), .135), 'tail': ((0, .585, -.16), (0, .54, -.28), .115), 'tail2': ((0, .50, -.35), (0, .45, -.43), .070),
}, 480, voxel=.0125, soften=4)

eye((.088, .785, .315), .046, .62, COAL, IRIS, GLINT, slit=.55)
# Feathered feelers: a rib with a plume of barbs either side, bending as one.
RIB = [(.066, .870, .285), (.115, .965, .330), (.180, 1.055, .325), (.255, 1.115, .275), (.315, 1.125, .205)]
def plume():
    rows = []
    for (x, y, z), w in zip(RIB, (.012, .050, .062, .046, .004)):
        out_ = Vector((.75, -.66, 0)); c = Vector((x, y, z)); rows.append([c - out_ * w + Vector((0, 0, -.014)), c, c + out_ * w + Vector((0, 0, -.014))])
    sheet('feelR', RUFF, rows, .005)
supple(plume, feelR=(RIB[0], RIB[1], .04), feel2R=(RIB[3], RIB[4], .04))
tube('feelR', STALK, RIB[:3], [.014, .011, .009], 5)
# Legs tucked under, and a deep soft collar.
for dz, dy in ((.05, 0), (-.03, -.02), (-.11, -.03)): tube('legR', STALK, [(.070, .575 + dy, .08 + dz), (.165, .490 + dy, .10 + dz), (.150, .375 + dy, .03 + dz), (.165, .335 + dy, .055 + dz)], [.018, .014, .010, 0], 5)
for y, z, r, k, l, w in ((.725, .165, .135, 11, .085, .062), (.690, .085, .160, 11, .090, .068)): fringe('chest', RUFF, (0, y, z), (r, r * .95), k, 0, 2 * pi, (-.62, -.80), l, w, z * 30)

# Wings: an outline swept into a shallow dish, thin at the edge, with a scalloped rim.
def wing(bone, material, outline, dish):
    """`outline` is (x, z) round the rim from the root; rings run from the root outward."""
    n = len(outline); rows = []
    for k in (.07, .36, .70, 1.):
        row = []
        for x, z in outline:
            rx, rz = outline[0][0], (outline[0][1] + outline[-1][1]) / 2; px, pz = rx + (x - rx) * k, rz + (z - rz) * k
            row.append((px, .740 + .30 * (px - .11) + dish * math.sin(px * 3.4) + (.012 if material == FORE else -.018), pz))
        rows.append(row)
    sheet(bone, material, rows, .007)
supple(lambda: wing('wingR', FORE, [(.110, .02), (.250, .20), (.440, .345), (.640, .415), (.830, .400), (.950, .315), (.925, .205), (.955, .115), (.880, .020), (.850, -.070), (.690, -.120), (.480, -.110), (.280, -.080), (.110, -.05)], .030), wingR=((.110, .75, .05), (.400, .85, .10), .08), farR=((.620, .92, .14), (.950, 1.0, .20), .08))
wing('hindR', REAR, [(.100, -.03), (.300, -.045), (.500, -.090), (.660, -.180), (.690, -.300), (.640, -.390), (.590, -.460), (.520, -.560), (.455, -.690), (.400, -.560), (.300, -.480), (.190, -.360), (.110, -.180)], .012)

MIST, LILAC, NIGHT, PEARL = 0x86b8b4, 0xa796d6, 0x2f3f60, 0xf0e6c4
def spot(x, z, r): return ((0x6f64a0, (x, .85, z), (r, .5, r), .06), (PEARL, (x, .85, z), (r * .74, .5, r * .74), .06), (NIGHT, (x, .85, z), (r * .50, .5, r * .50), .08), (0xcff2f2, (x - r * .12, .85, z + r * .14), (r * .16, .5, r * .16), .1))
rim = tuple((NIGHT, (x, .9, z), (.075, .5, .065), .35) for x, z in ((.44, .345), (.55, .39), (.66, .42), (.76, .42), (.86, .39), (.95, .315), (.94, .21), (.95, .115), (.88, .02), (.84, -.07)))
rimr = tuple((NIGHT, (x, .8, z), (.060, .5, .060), .35) for x, z in ((.66, -.17), (.70, -.29), (.64, -.39), (.59, -.47), (.52, -.57), (.455, -.68), (.40, -.57)))
veins = tuple((0x6c7fae, (x, .8, z), (r, .5, .010), .5) for x, z, r in ((.40, .05, .30), (.42, .13, .26)))
bake_model((surface('fur', MIST, 0xa4c8c6, 0x3f5f68, 0xd4ebe4, .4, scale=2, fur=.6, marks=((LILAC, (0, .84, .22), (.13, .09, .12), .5), (0x55707e, (0, .55, -.22), (.16, .20, .020), .5), (0x55707e, (0, .50, -.33), (.16, .20, .018), .5))),
            surface('ruff', 0xdcdcc6, 0xf6f4e2, 0x8fa09c, 0xffffff, .4, scale=2, fur=.5), surface('fore', LILAC, 0xb6aede, 0x5c5a92, 0xd6d0f0, .3, scale=3.5, marks=((MIST, (.24, .8, .05), (.20, .5, .19), .7),) + veins + rim + spot(.640, .170, .125)),
            surface('rear', 0x86b4ae, 0xa8d0c6, 0x4a7478, 0xd0eade, .3, scale=3.5, marks=((LILAC, (.20, .7, -.14), (.18, .5, .16), .7),) + rimr + spot(.470, -.290, .095)),
            surface('stalk', 0x4e4a68, 0x6d6890, 0x282538, 0x9a94bc, .3, scale=2.4), surface('coal', 0x14131c, 0x211f2e, 0x09080e, 0x3a3750, .2, scale=2), surface('iris', 0x8f78d8, 0, 0, 0, 0, glow=True), surface('glint', 0xffffff, 0, 0, 0, 0, glow=True)),
           3900, 860, map_size=384, roughness=.82, ground=(), uv_angle=66)

# --- Motion: it hangs in the air, so nothing is settled onto the ground. ------
REST = {**{b: (0, 0, 0) for b in kit.names if b != 'eyes'}, 'move': (0, 0, 0)}
def beat(up, lag=0.): return both(wing=(.05 * up, 0, .55 * up + .08), far=(0, 0, .28 * lag), hind=(0, 0, .48 * (up * .7 + lag * .3) + .05))
def sway(w, k=1.): return {**both(feel=(.08 * math.sin(w), 0, .05 * math.sin(w + 1)), feel2=(.12 * math.sin(w - .8), 0, .06 * math.sin(w)), leg=(.06 * math.sin(w - .5), 0, 0)), 'tail': (.07 * k * math.sin(w - .6), 0, 0), 'tail2': (.10 * k * math.sin(w - 1.3), 0, 0)}
def flap(t, beats, size=1.): w = t * math.tau * beats; return beat(size * math.sin(w), size * math.sin(w - 1.1)), math.cos(w)

def idle(t):
    w = t * math.tau; wings, push = flap(t, 7); return {**REST, **sway(3 * w), **wings, 'body': (.05 + .03 * math.sin(2 * w), .10 * math.sin(w), .04 * math.sin(2 * w)), 'head': (-.03, .16 * math.sin(w + .8), .05 * math.sin(2 * w)), 'move': (.03 * math.sin(w), .035 * math.sin(3 * w) + .015 * (1 - push), 0)}
def walk(t):
    w = t * math.tau; wings, push = flap(t, 1, 1.05); return {**REST, **sway(w), **wings, 'body': (.16, 0, .03 * math.sin(w)), 'head': (-.12, 0, 0), 'move': (0, .07 - .030 * push, 0)}
def run(t):
    w = t * math.tau; wings, push = flap(t, 2, 1.25); return {**REST, **sway(2 * w), **wings, 'body': (.34, 0, .04 * math.sin(w)), 'head': (-.26, 0, 0), 'tail': (.14 + .06 * math.sin(2 * w), 0, 0), 'tail2': (.10 + .08 * math.sin(2 * w - .8), 0, 0), **both(feel=(-.45, 0, 0), feel2=(-.35, 0, 0), leg=(.5, 0, 0)), 'move': (0, .08 - .035 * push, 0)}
FLARE = {**REST, 'body': (-.12, 0, 0), 'head': (.10, 0, 0), **beat(.75, .4), **both(feel=(.20, 0, -.1), feel2=(.15, 0, 0)), 'move': (0, .08, 0)}
def alert(t):
    # Holds its wings up and shows the eyespots, shivering.
    w = t * math.tau; s = math.sin(18 * w); return {**FLARE, **beat(.72 + .10 * s, .4 + .15 * s), 'head': (.10, .10 * math.sin(w), .05 * math.sin(w)), 'tail': (.06 * math.sin(2 * w), 0, 0), 'move': (0, .08 + .02 * math.sin(2 * w), 0)}
def attack(t):
    # One huge clap of the wings throws the mist.
    high = {**FLARE, 'body': (-.34, 0, 0), 'head': (.24, 0, 0), **beat(1.75, .9), 'tail': (.30, 0, 0), 'tail2': (.25, 0, 0), 'move': (0, .13, -.12)}
    clap = {**FLARE, 'body': (.30, 0, 0), 'head': (-.22, 0, 0), **both(wing=(-.25, -.55, -.75), far=(0, -.25, -.35), hind=(-.1, -.30, -.60)), 'tail': (-.25, 0, 0), 'tail2': (-.30, 0, 0), 'move': (0, .10, .13)}
    return keys(t, (0, FLARE), (.25, high), (.40, clap), (.58, {**clap, **beat(-.35, -.3), 'move': (0, .07, .05)}), (1, FLARE))
def hit(t):
    f = {**REST, 'body': (-.30, .20, .30), 'head': (-.10, .20, .15), **both(wing=(0, .35, 1.10), far=(0, 0, .3), hind=(0, .2, .85), feel=(-.5, 0, .2)), 'tail': (-.35, 0, 0), 'tail2': (-.4, 0, 0), 'move': (0, -.03, -.13)}
    return keys(t, (0, {**REST, 'move': (0, .06, 0)}), (.20, f), (.55, {**REST, **beat(.4, .2), 'body': (-.06, .06, .10), 'move': (0, .04, -.05)}), (1, {**REST, 'move': (0, .06, 0)}))
def assist(t):
    # Three quick beats and a rise.
    k = math.sin(pi * t); wings, push = flap(t, 3, 1.2); return {**REST, **sway(2 * t * math.tau), **wings, 'body': (-.18 * k, 0, 0), 'head': (-.10 * k, 0, 0), **both(feel=(.25 * k, 0, 0)), 'move': (0, .06 + .16 * k - .02 * push * k, 0)}
for name, count, make in (('idle', 210, idle), ('walk', 24, walk), ('run', 28, run), ('alert', 66, alert), ('attack', 20, attack), ('hit', 12, hit), ('assist', 26, assist)): clip(name, count, make)
export('elaris-wildlife')
