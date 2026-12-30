"""Public smithing bench, a separate mesh in the forge file.

A tool survives the fall even when its shop does not. Origin at ground level
in the middle of the two-by-one interaction space, horn to the east.
"""
import math
from town_kit import Build, HONEY, SOIL, WHITE, tint

FACE = .941
SCALE = tint(0x58595c)
WORN = tint(0xb9c3c7)


def anvil(b):
    # Follow the sweep of the waist, then a short flat under the projecting
    # heel and the little bevel worn bright by repeated blows.
    rows = [(.444, -.32, .205, .193), (.509, -.32, .205, .193),
            (.553, -.251, .145, .149), (.646, -.177, .085, .104),
            (.707, -.177, .098, .104), (.790, -.293, .212, .143),
            (.817, -.465, .212, .143), (.917, -.465, .212, .143),
            (FACE, -.451, .205, .131)]
    colours = [0x4e555e, 0x87929c, 0x616775, 0x59606b,
               0x515964, 0x535861, 0x798995, 0xcad1d6]
    def rim(row):
        y, left, right, w = row
        return [(left, y, w), (right, y, w), (right, y, -w), (left, y, -w)]
    for low, high, paint in zip(rows, rows[1:], colours):
        a, c = rim(low), rim(high)
        for i in range(4):
            j = (i+1) % 4
            ps = [a[i], a[j], c[j], c[i]]
            b.face(ps, [b.uv('skin', 1.9+x+z, (y-.44)*1.93) for x, y, z in ps],
                   tint(paint), out=('from', (-.06, (low[0]+high[0])/2, 0)))
    # The square hardy hole is open at the face with the bottom in shadow.
    def flat(x1, x2, z1, z2, y=FACE, tone=WORN):
        ps = [(x1, y, z1), (x1, y, z2), (x2, y, z2), (x2, y, z1)]
        b.face(ps, [b.uv('skin', 2+x, .5 + z*3) for x, _, z in ps], tone, out=(0, 1, 0))
    left, right, w = -.405, -.34, .032
    flat(-.451, left, -.131, .131)
    flat(right, .205, -.131, .131)
    flat(left, right, -.131, -w)
    flat(left, right, w, .131)
    flat(left, right, -w, w, FACE-.027, tint(0x232528))
    edge = [(left, w), (right, w), (right, -w), (left, -w)]
    for p, q in zip(edge, edge[1:] + edge[:1]):
        b.face([(x, FACE-h, z) for (x,z),h in [(p,0), (q,0), (q,.027), (p,.027)]],
               [b.uv('iron', .45, .2)]*4, SCALE, out=(-p[0]-q[0]+left+right, 0, -p[1]-q[1]))
    # An elliptical horn. Its upper edge is nearly level, the belly
    # curves away from the steel face.
    def station(x, y, w, h):
        return [(x, y + h*math.cos(i*math.pi/3), w*math.sin(i*math.pi/3)) for i in range(6)]
    a, c = station(.20, .850, .14, .071), station(.371, .869, .086, .052)
    for i in range(6):
        j = (i+1) % 6
        for ps in ([a[i], a[j], c[j], c[i]], [c[i], c[j], (.583, .91, 0)]):
            b.face(ps, [b.uv('skin', 3+x, (y-.77)*5.5) for x, y, _ in ps],
                   tint(0x9caab1), True, out=('from', (.21, .85, 0)))


def cross_peen(b):
    # The head sits flat and the ash handle falls toward the horn.
    with b.frame((-.182, FACE+.054, -.02), (0, -.26, 0)):
        b.beam((-.061, 0, 0), (.436, -.036, 0), .043, .045,
               'oak', HONEY, chamfer=0, taper=1.16)
        with b.frame(turn=(math.pi/2, 0, 0)):
            # Forged, square striking face and a narrowed cross peen.
            b.turned((0, 0, 0), [(.036, -.143), (.075, -.042), (.075, .093),
                                  (.065, .116)], 'skin', 4, tint(0x6c7880),
                     smooth=False, start=math.pi/4)


def public_bench():
    b = Build(416)
    b.ambient_floor = .31
    for s in (-1, 1):
        for d in (-1, 1):
            b.beam((s*.493, SOIL, d*.263), (s*.431, .342, d*.211),
                   .139, .145, 'oak2', HONEY, chamfer=0, ends=False)
        b.beam((s*.451, .182, -.25), (s*.451, .182, .25),
               .112, .082, 'oak', chamfer=0, ends=False)
        # Chamfered split slab, the gap between boards shows even at dusk.
        b.beam((-.647, .385, s*.186), (.647, .385, s*.186), .365, .128,
               'oak', HONEY if s < 0 else WHITE, chamfer=.013)
        for d in (-1, 1):
            b.box((s*.451, .385, d*.373), (.094, .101, .015), 'iron',
                  skip=('-z' if d > 0 else '+z', '-y', '+y'))
            b.turned((s*.451, .392, d*.379), [(.019, 0), (0, .012)], 'brass', 5,
                     turn=(d*math.pi/2, 0, 0), caps=False)
    b.beam((-.47, .178, 0), (.47, .178, 0), .112, .088, 'oak2', chamfer=0, ends=False)
    anvil(b)
    cross_peen(b)
    return b
