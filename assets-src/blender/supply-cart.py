"""Builds the lost supply cart: `cart` stays, `cargo` goes once it has been emptied.

    blender --background --factory-startup --python assets-src/blender/supply-cart.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from prop_kit import *

begin('supply-cart', {'cart': (None, (0, 0, 0)), 'cargo': ('cart', (0, 0, 0))})
OAK, PALE, IRON, CANVAS, SACK, ROPE, STRAW = range(7)
at, lean = tilted((0, .335, 0), (-.31, .0, .05))

# One wheel still on, the other rolled flat; the bed has dropped to that side.
wheel('cart', OAK, IRON, (.05, .345, .505), (-.10, .0, .0))
wheel('cart', OAK, IRON, (.30, .055, -.640), (math.pi / 2 - .09, 0, .3), broken=(2, 5))
tube('cart', IRON, [at(.05, -.06, -.46), at(.05, -.06, .50)], [.024, .024], 6, smooth=False)
for x in (-.42, .46): block('cart', OAK, at(x, -.050, 0), (.075, .070, .80), bevel=.008, turn=lean)
for i, (x0, x1) in enumerate(((-.62, .62), (-.60, .63), (-.62, .30), (-.61, .62), (-.63, .60))):
    z = -.31 + i * .155; block('cart', PALE if i % 2 else OAK, at((x0 + x1) / 2, .004 * (i % 2), z), (x1 - x0, .036, .142), bevel=.007, turn=(lean[0], .008 * (i - 2), lean[2]))
# Side boards on posts; one has split and hangs.
for s in (-1, 1):
    for x in (-.55, 0, .55): block('cart', OAK, at(x, .150, s * .385), (.055, .36, .045), bevel=.007, turn=lean)
    block('cart', PALE, at(0, .110, s * .355), (1.20, .110, .026), bevel=.006, turn=lean)
    if s > 0: block('cart', OAK, at(0, .245, s * .355), (1.22, .105, .026), bevel=.006, turn=lean)
    else: block('cart', OAK, at(-.30, .240, s * .355), (.62, .105, .026), bevel=.006, turn=lean); block('cart', OAK, at(.33, .135, s * .420), (.56, .100, .024), bevel=.006, turn=(lean[0] - .25, .10, lean[2] - .38))
block('cart', PALE, at(.615, .155, 0), (.030, .260, .70), bevel=.006, turn=lean)
# Shafts dropped in the dirt, with a trailing trace.
for s in (-1, 1): tube('cart', OAK, [at(-.58, -.045, s * .22), (-.86, .185 + s * .035, s * .235), (-1.12, .035, s * .25)], [.036, .032, .024], 6, smooth=False)
tube('cart', OAK, [(-1.06, .070, -.25), (-1.06, .070, .25)], [.024, .024], 5, smooth=False)
tube('cart', ROPE, [(-1.06, .070, .10), (-1.02, .020, .20), (-.86, .012, .40), (-.66, .012, .47), (-.50, .012, .60)], [.013] * 4 + [0], 4)
# Two bent hoops and what is left of the cover.
def hoop(x, h, sag): return [at(x + sag * math.sin(k), .20 + h * math.sin(k), -math.cos(k) * .375) for k in (math.pi * i / 8 for i in range(9))]
for x, h, sag in ((.52, .50, .02), (.02, .46, -.06)): tube('cart', PALE, hoop(x, h, sag), [.016] * 9, 4, smooth=False)
a, b = hoop(.54, .515, .02), hoop(.0, .475, -.06); rows = []
for t in (0, .33, .66, 1):
    row = []
    for i, (p, q) in enumerate(zip(a[2:], b[2:])):
        c = Vector(p).lerp(Vector(q), t * (1 - .10 * (i % 2)) if t == 1 else t); c.y -= .055 * math.sin(math.pi * t); row.append(c)
    rows.append(row)
tail = []
for i, p in enumerate(rows[-1]): tail.append(Vector(p) + Vector((-.13 - .09 * (i % 3), -.11 - .05 * (i % 2), .02 * (i - 3))))
sheet('cart', CANVAS, rows + [tail], .010)

# What the player came for.
def crate(x, y, z, w, h, d, yaw):
    turn = (lean[0], yaw, lean[2]); c, _ = tilted(at(x, y + h / 2, z), turn); block('cargo', PALE, c(0, 0, 0), (w * .92, h * .92, d * .90), bevel=.004, turn=turn)
    for sx in (-1, 1):
        for sz in (-1, 1): block('cargo', OAK, c(sx * w * .46, 0, sz * d * .46), (.050, h, .050), bevel=.006, turn=turn)
    for sy in (-1, 1):
        for sz in (-1, 1): block('cargo', OAK, c(0, sy * h * .46, sz * d * .475), (w, .044, .030), bevel=.005, turn=turn)
crate(-.36, .02, .06, .40, .34, .40, .10); crate(-.34, .365, .05, .27, .21, .27, -.35)
for x, z, r, k in ((.06, .16, .150, .1), (.10, -.15, .140, .9), (.27, .05, .125, .4)):
    ball('cargo', SACK, at(x, r * .86, z), (r, r * .95, r * .90), (lean[0], k * 3, .1), 9, 6)
    c = at(x, r * 1.74, z); tube('cargo', SACK, [c, (c[0] + .02, c[1] + .055, c[2] - .01), (c[0] + .05, c[1] + .10, c[2] - .03)], [.034, .024, .052], 7); tube('cargo', ROPE, [(c[0] + .012, c[1] + .038, c[2] - .008), (c[0] + .022, c[1] + .060, c[2] - .012)], [.036, .036], 7, smooth=False)
tube('cargo', OAK, [at(.46, .03, -.10), at(.46, .10, -.10), at(.46, .19, -.10), at(.46, .30, -.10), at(.46, .36, -.10)], [.098, .118, .126, .116, .096], 10)
for y, r in ((.085, .121), (.285, .123)): tube('cargo', IRON, [at(.46, y - .014, -.10), at(.46, y + .014, -.10)], [r, r], 10, smooth=False)
for i in range(4): k = i * 1.7; tube('cargo', STRAW, [at(-.10 + .05 * math.sin(k), .03, .28 - .02 * i), at(-.13 + .10 * math.sin(k + 1), .06, .33 - .03 * i), at(-.16 + .16 * math.sin(k + 2), .025, .36 - .05 * i)], [.007, .006, 0], 3)

bake_model((surface('oak', 0x745840, 0x937557, 0x33241a, 0xa0835f, 1., scale=1.3, scales=0, fur=.55), surface('pale', 0xa98a62, 0xc6a67c, 0x4a3725, 0xc6a67c, .9, scale=1.3, fur=.55), surface('iron', 0x45433f, 0x615c55, 0x2a1a12, 0x8d877c, .9, scale=1.5),
            surface('canvas', 0xb3a27e, 0xcdbd98, 0x5c4d36, 0xe2d6b6, .6, scale=1.6), surface('sack', 0xae925f, 0xc9ac7c, 0x4a3822, 0xcdb48a, 1., scale=2.2), surface('rope', 0x9c8154, 0xbca072, 0x4f3d22, 0xd6be92, .8, scale=2.4), surface('straw', 0xc3a04e, 0xdcbf72, 0x7d6128, 0xf0dc9c, .3, scale=2)),
           3400, 900, map_size=384, roughness=.92, uv_angle=60)
export_parts()
