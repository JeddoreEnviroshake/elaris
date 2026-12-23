"""Builds the Sentinel: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/sentinel.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from raider_kit import *

BONES = {
    'hips': (None, (0, 1.10, 0)), 'torso': ('hips', (0, 1.27, 0)), 'head': ('torso', (0, 2.06, .06)),
    'key': ('torso', (0, 1.66, -.42)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['arm' + side] = ('torso', (s * .76, 1.86, 0))
    BONES['fore' + side] = ('arm' + side, (s * .84, 1.34, 0))
    BONES['leg' + side] = ('hips', (s * .28, 1.04, 0))
    BONES['shin' + side] = ('leg' + side, (s * .30, .58, .02))

begin('sentinel', BONES)
STONE, DARK, BRASS, CORE = range(4)

# Trunk: a keystone chest, wide at the shoulder and narrow at the waist.
block('hips', DARK, (0, 1.09, 0), (.62, .26, .46), top=(.86, .9), bevel=.05, edges='upright')
drum('torso', BRASS, (0, 1.27, 0), .25, .16, 10, 'y')
block('torso', STONE, (0, 1.64, 0), (.80, .66, .56), top=(1.42, 1.16), bevel=.09)
block('torso', DARK, (0, 2.01, -.03), (.62, .12, .50), top=(.8, .8), bevel=.03, edges='upright')
cog('torso', (0, 1.66, .295), .155, .265, 9, .075, BRASS)
dome('torso', CORE, (0, 1.66, .30), .16, 9, .085)
# Head: sunk between the shoulders, a heavy brow over one lit slot.
block('head', DARK, (0, 2.17, .08), (.44, .28, .44), top=(.94, .94), bevel=.06, edges='upright')
block('head', STONE, (0, 2.34, .09), (.56, .17, .56), top=(.66, .66), bevel=.05, edges='upright')
block('head', STONE, (0, 2.09, .17), (.40, .11, .40), top=(1.12, 1.06), bevel=.05, edges='upright')
block('head', CORE, (0, 2.205, .30), (.31, .06, .03), bevel=0)
# The winding key in its back, still turning.
drum('torso', BRASS, (0, 1.66, -.33), .17, .12, 8, 'z')
drum('key', BRASS, (0, 1.66, -.50), .045, .24, 5, 'z')
for s in (-1, 1): drum('key', BRASS, (s * .16, 1.66, -.64), .17, .05, 7, 'z')
# One side only: it is mirrored after baking, so both halves share the maps.
block('armR', STONE, (.78, 1.98, 0), (.46, .30, .58), top=(.7, .8), bevel=.07, turn=(0, 0, -.16))
block('armR', BRASS, (.80, 1.83, 0), (.47, .06, .60), bevel=.05, edges='upright', turn=(0, 0, -.16))
block('armR', DARK, (.80, 1.59, 0), (.23, .46, .25), top=(1.1, 1.1), bevel=.05, edges='upright')
drum('foreR', BRASS, (.84, 1.34, 0), .145, .30, 8, 'x')
block('foreR', STONE, (.85, 1.10, 0), (.36, .36, .38), top=(.72, .72), bevel=.05, edges='upright')
block('foreR', STONE, (.85, .76, 0), (.50, .40, .54), top=(.94, .94), bevel=.065)
block('foreR', BRASS, (.85, .94, 0), (.52, .07, .56), bevel=.06, edges='upright')
block('foreR', CORE, (.85, .75, .268), (.07, .20, .03), bevel=0)
block('legR', DARK, (.29, .82, 0), (.30, .46, .34), top=(.92, .94), bevel=.05, edges='upright')
drum('shinR', BRASS, (.30, .58, .02), .15, .34, 8, 'x')
block('shinR', STONE, (.31, .34, 0), (.30, .42, .32), top=(1.38, 1.40), bevel=.06, edges='upright')
block('shinR', STONE, (.32, .09, .07), (.44, .18, .66), top=(.80, .62), bevel=.05, edges='upright', shift=(0, -.08))

# The code-built Sentinel drew 1,252 triangles.
bake_model((surface('stone', 0x696459, 0x938c7c, 0x302c2a, 0xb9b09a, .75, .9),
            surface('dark', 0x3d3831, 0x575045, 0x1b1815, 0x857c6b, .6),
            surface('brass', 0x8a6527, 0xbd9348, 0x35403a, 0xf0cf86, .3),
            surface('core', 0x3f7f9c, 0, 0, 0, 0, glow=True)), 1252, 560, ground=('shinL', 'shinR'))

def both(up, out, fore): return {'armL': (up, 0, -out), 'armR': (up, 0, out), 'foreL': (fore, 0, 0), 'foreR': (fore, 0, 0)}

STAND = {**both(-.06, .04, -.16), 'head': (0, 0, 0)}
RAISED = {**both(-2.75, .10, -.5), 'torso': (-.20, 0, 0), 'head': (.12, 0, 0), 'legL': (-.24, 0, 0), 'shinL': (.24, 0, 0),
    'legR': (-.10, 0, 0), 'shinR': (.10, 0, 0), 'move': (0, 0, -.05)}
SLAM = {**both(-1.22, -.06, -.02), 'torso': (1.02, 0, 0), 'head': (-.62, 0, 0), 'legL': (-.98, 0, 0), 'shinL': (.80, 0, 0),
    'legR': (-.86, 0, 0), 'shinR': (.68, 0, 0), 'hips': (.18, 0, 0), 'move': (0, 0, -.16)}

def idle(t):
    # Built, not grown: it never breathes. The head ticks round like a clock hand.
    look = keys(t, (0, {'head': (0, 0, 0)}), (.22, {'head': (0, 0, 0)}), (.28, {'head': (0, .34, 0)}), (.5, {'head': (0, .34, 0)}),
        (.58, {'head': (0, -.30, 0)}), (.84, {'head': (0, -.30, 0)}), (.92, {'head': (0, 0, 0)}), (1, {'head': (0, 0, 0)}))
    return {**STAND, **look, 'key': (0, 0, t * math.tau)}

def walk(t):
    out = {**STAND, 'key': (0, 0, t * math.tau)}
    for side, offset in (('L', 0), ('R', .5)):
        u = (t + offset) % 1
        if u < .56: hip, knee = -.46 + .92 * u / .56, .10  # planted: the body moves over it at a steady rate
        else:
            s = (u - .56) / .44; hip = .46 - .92 * ease(s); knee = .10 + .85 * math.sin(math.pi * s) ** 1.4
        out['leg' + side] = (hip - knee * .35, 0, 0); out['shin' + side] = (knee, 0, 0)
        out['arm' + side] = (-.06 + .30 * math.cos((u - .06) * math.tau), 0, -.05 if side == 'L' else .05)
        out['fore' + side] = (-.26, 0, 0)
    beat = math.cos((t * 2 - .10) * math.tau)
    out['torso'] = (.08 + .025 * beat, -.10 * math.cos(t * math.tau), .035 * math.sin(t * math.tau))
    out['head'] = (-.06, .08 * math.cos(t * math.tau), 0)
    return out

def windup(t):
    # The hammers are down exactly at t = 1, when the simulation lands the hit.
    p = keys(t, (0, STAND), (.60, RAISED), (.88, {**RAISED, **both(-2.95, .12, -.62), 'torso': (-.27, 0, 0)}))
    if t > .88:
        k = ((t - .88) / .12) ** 1.7; a = {**RAISED, **both(-2.95, .12, -.62), 'torso': (-.27, 0, 0)}
        p = {b: tuple(x + (y - x) * k for x, y in zip(a.get(b, (0,) * len(SLAM.get(b, a.get(b)))), SLAM.get(b, (0,) * len(a.get(b, ())))))
             for b in set(a) | set(SLAM)}
    p['key'] = (0, 0, -t * t * math.tau * 2)
    return p

def opened(t):
    # Rebound, hammers stuck, two heaves to free them. The counter window.
    jolt = {**SLAM, 'torso': (.92, 0, 0)}
    heave = {**SLAM, 'torso': (.90, .10, 0), 'head': (-.30, .12, 0)}
    other = {**SLAM, 'torso': (.88, -.12, 0), 'head': (-.30, -.14, 0)}
    return keys(t, (0, SLAM), (.07, jolt), (.16, SLAM), (.40, SLAM), (.52, heave), (.64, SLAM), (.78, other), (1, SLAM))

def stagger(t):
    back = {'armL': (-.55, 0, -.50), 'armR': (-.15, 0, .62), 'foreL': (-.5, 0, 0), 'foreR': (-.8, 0, 0), 'torso': (-.42, .22, .08),
        'head': (.30, -.25, .10), 'legL': (.20, 0, 0), 'shinL': (0, 0, 0), 'legR': (-.40, 0, 0), 'shinR': (.34, 0, 0), 'move': (0, 0, -.14)}
    sway = {**back, 'torso': (-.26, -.10, -.06), 'head': (.10, .12, -.06), 'armL': (-.3, 0, -.5), 'armR': (-.2, 0, .6)}
    return keys(t, (0, STAND), (.22, back), (.62, sway), (1, {**back, 'torso': (-.20, .05, .02), 'armL': (-.2, 0, -.35), 'armR': (-.1, 0, .4)}))

def attack(t): return {**windup(t / .72), 'key': (0, 0, t * math.tau)} if t < .72 else {**keys((t - .72) / .28, (0, SLAM), (.35, SLAM), (1, STAND)), 'key': (0, 0, t * math.tau)}

clip('idle', 240, idle); clip('walk', 27, walk); clip('windup', 27, windup)
clip('open', 30, opened); clip('stagger', 15, stagger); clip('attack', 42, attack)

for name, frame in (('walk', 7), ('windup', 24), ('windup', 27), ('open', 15), ('stagger', 9)):
    print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in ('shinL', 'shinR', 'foreL', 'foreR')})
export()
