"""Builds the Globe Key, in the parts the town raises one stage at a time.

    blender --background --factory-startup --python assets-src/blender/globe-key.py

Parts: `shaft` always; `ice` until the shaft is cleared; `collar`, `stem` and
`bow` as they are made. At most 4.2 tall and 2 wide, standing on y = 0.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from prop_kit import *

begin('globe-key', {'shaft': (None, (0, 0, 0)), 'ice': ('shaft', (0, 0, 0)), 'collar': ('shaft', (0, 0, 0)), 'stem': ('shaft', (0, 0, 0)), 'bow': ('shaft', (0, 0, 0))})
BRASS, WORN, STONE, ICE, SNOW, ENAMEL = range(6)
pi = math.pi
def turned(part, material, profile, sides=16, square=0.):
    """A lathe: (radius, height) pairs up the middle."""
    tube(part, material, [(0, y, 0) for _, y in profile], [r for r, _ in profile], sides, smooth=False)
def ring(part, material, y, r, n, make):
    for i in range(n): a = math.tau * i / n; make(a, (math.sin(a) * r, y, math.cos(a) * r))

# The shaft out of the music box: a fluted post in a toothed drive wheel.
turned('shaft', WORN, ((.40, .0), (.40, .10), (.34, .13), (.34, .20), (.30, .24)), 16)
ring('shaft', WORN, .055, .405, 14, lambda a, p: block('shaft', WORN, p, (.085, .105, .10), (.8, .75), .008, turn=(0, a, 0)))
turned('shaft', BRASS, ((.255, .22), (.255, .92), (.31, .95), (.31, 1.03), (.26, 1.06), (.20, 1.10), (.0, 1.11)), 12)
ring('shaft', BRASS, .58, .262, 8, lambda a, p: block('shaft', BRASS, p, (.070, .62, .050), (.9, .9), .010, turn=(0, a, 0)))
# Frozen in: a skirt of ice, icicle spurs and a drift against it.
for i in range(9):
    a = i * 2.4; r = .36 + .10 * math.sin(i * 1.9); h = .52 + .34 * abs(math.sin(i * 1.3)); d = Vector((math.sin(a), 0, math.cos(a)))
    tube('ice', ICE, [d * r, d * r * .96 + Vector((0, h * .62, 0)), d * r * .70 + Vector((0, h * 1.12, 0))], [.23, .17, 0], 6, smooth=False)
for i in range(7): a = i * .9 + .3; d = Vector((math.sin(a), 0, math.cos(a))); tube('ice', ICE, [d * .40 + Vector((0, .04, 0)), d * .86 + Vector((0, .26 + .12 * (i % 3), 0))], [.105, 0], 5, smooth=False)
for i in range(6): a = i * 1.05; ball('ice', SNOW, (math.sin(a) * .56, .0, math.cos(a) * .56), (.30, .15 + .05 * (i % 2), .28), (0, a, 0), 9, 5, cap=.5)
# The stone collar: two courses of wedge blocks with a brass-inlaid cap.
def course(part, y, h, r, d, n, shift):
    for i in range(n): a = math.tau * (i + shift) / n; block(part, STONE, (math.sin(a) * (r - d / 2), y + h / 2, math.cos(a) * (r - d / 2)), (2 * math.sin(pi / n) * r * .965, h * .97, d), (.94, .94), .022, turn=(0, a, 0), shift=(0, -.012))
course('collar', 0, .20, .97, .42, 12, 0); course('collar', .20, .17, .84, .36, 12, .5)
tube('collar', BRASS, [(math.sin(math.tau * i / 24) * .655, .375, math.cos(math.tau * i / 24) * .655) for i in range(25)], [.026] * 25, 4, smooth=False)
ring('collar', BRASS, .375, .655, 4, lambda a, p: ball('collar', ENAMEL, p, (.062, .034, .062), (0, a, 0), 8, 4))
# The stem: turned brass with a waist, a knuckle and four fins down to the shaft.
turned('stem', BRASS, ((.235, 1.05), (.235, 1.17), (.15, 1.26), (.125, 1.42), (.125, 1.72), (.20, 1.78), (.225, 1.86), (.20, 1.94), (.125, 2.00), (.115, 2.38), (.155, 2.46), (.155, 2.58), (.12, 2.62)), 14)
ring('stem', BRASS, 1.86, .225, 8, lambda a, p: ball('stem', ENAMEL, p, (.034, .040, .022), (0, a, 0), 6, 4))
for a in (0, pi / 2, pi, 1.5 * pi): block('stem', WORN, (math.sin(a) * .165, 1.54, math.cos(a) * .165), (.040, .40, .10), (1, .4), .008, turn=(0, a, 0))
# The bow: two pierced leaves, as on a clockwork toy, with an enamel boss between.
for s in (-1, 1):
    n = 20; path = []
    for i in range(n + 1):
        a = math.tau * i / n; path.append((s * (.10 + .43 * (1 - math.cos(a))), 3.05 + .56 * math.sin(a) * (1 + .10 * math.cos(a)), 0))
    tube('bow', BRASS, path, [.088] * (n + 1), 6); tube('bow', WORN, [(s * (x * s * .80 + .10), 3.05 + (y - 3.05) * .74, 0) for x, y, _ in path], [.030] * (n + 1), 4)
    ball('bow', BRASS, (s * .955, 3.05, 0), (.060, .105, .095), (0, 0, 0), 8, 5)
block('bow', BRASS, (0, 2.84, 0), (.30, .52, .17), (.72, .9), .030); ball('bow', BRASS, (0, 3.10, 0), (.205, .205, .125), (0, 0, 0), 12, 6)
for s in (-1, 1): ball('bow', ENAMEL, (0, 3.10, s * .095), (.120, .120, .055), (0, 0, 0), 10, 5)
tube('bow', BRASS, [(0, 3.26, 0), (0, 3.42, 0), (0, 3.52, 0), (0, 3.64, 0)], [.070, .046, .074, 0], 8)

bake_model((surface('brass', 0xb07c30, 0xd4a24a, 0x5a3512, 0xf6d488, .35, scale=1.1), surface('worn', 0x7d5a2a, 0x9d7a40, 0x33402c, 0xc9a25a, .7, scale=1.2), surface('stone', 0x827e74, 0xa19c8f, 0x3b3933, 0xc6c1b2, 1.2, scale=.9),
            surface('ice', 0x9cc4d6, 0xc8e4ee, 0x5e8ba6, 0xf4fdff, .4, scale=.9, glow=.10), surface('snow', 0xdfe9f0, 0xf6fafc, 0xa8bccb, 0xffffff, .4, scale=1), surface('enamel', 0x1f5a78, 0x3b8aa8, 0x0d2b3c, 0x8fd0e2, .2, scale=1.4)),
           6500, 1500, map_size=512, roughness=.55, uv_angle=60)
export_parts()
