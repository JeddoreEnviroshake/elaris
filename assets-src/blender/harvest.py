"""Tiny still lifes for Elaris. The tops, shoulders and underpaint are specified
per point. The curved normals come from the surface before simplification.
Any cut-open bases must sit in the tray. Suspended produce is closed.
"""
import math
from town_kit import tint, WHITE


def _mix(a, b, t):
    return tuple(u + (v - u) * t for u, v in zip(a, b))


def _scale(c, k):
    return tuple(v * k for v in c)


def _skin(b, points, radius, height, shift):
    uv = [b.uv('skin', shift + (p[0] + p[2] * .4) * 1.4,
               max(.04, min(.96, .50 + p[1] / (height * radius) * .42))) for p in points]
    b.face(points, uv, WHITE, True, ('from', (0, 0, 0)))


def _leaf(b, at, length, width, direction, rise, hue, curl=False):
    """One creased leaf with a pale central vein, visible from above."""
    x, y, z = at
    c, s = math.cos(direction), math.sin(direction)
    def point(u, v, h):
        return (x + c * u * length - s * v * width, y + h * length, z + s * u * length + c * v * width)
    base, tip = point(0, 0, 0), point(1, 0, rise)
    if curl: b.paint_point(base, _scale(hue, .51))
    b.paint_point(tip, _mix(hue, tint(0xe2d16c), .28))
    for side in (-1, 1):
        edge = point(.46, side, rise * .60 + (.31 if curl else .10))
        b.paint_point(edge, _scale(hue, 1.21 if side < 0 else .79))
        b.face([base, edge, tip], [b.uv('skin', u, v) for u, v in ((0, .5), (.1, .5 + side * .4), (.2, .5))],
               out=(0, 1, 0))


def bulb(b, at, r, hue, kind, leaf=False, tilt=.14):
    """Two staggered rings plus the crown. Smallest roots get four segments."""
    # height, shoulder, crown height, crown radius, base radius, radial count
    ht, sy, top, shoulder, foot, count = {
        'plum':    (1.1, .46, .98, .87, .88, 5),
        'apple':   (.97, .49, .90, .92, .87, 7),
        'pear':    (1.25, .26, 1.10, .75, .96, 6),
        'lemon':   (1.10, .49, 1.06, .83, .92, 5),
        'orange':  (1.00, .43, .98, .91, .90, 6),
        'tomato':  (.82, .50, .87, .89, .88, 6),
        'cabbage': (1.02, .42, 1.01, .93, .92, 8),
        'squash':  (.83, .49, .81, .98, .89, 12),
        'onion':   (1.18, .24, 1.20, .92, .78, 4),
        'garlic':  (1.13, .27, 1.32, .89, .93, 4),
    }[kind]
    hung = kind in ('garlic', 'onion')
    spin = b.rng.uniform(0, math.tau)
    with b.frame(at, (b.j(tilt), spin, b.j(tilt))):
        shift = b.rng.uniform(.3, 4.2)
        def ring(level, radius, offset):
            points = []
            for i in range(count):
                a = math.tau * (i + offset) / count
                c, s = math.cos(a), math.sin(a)
                rib = 1 - (.17 if kind == 'squash' and i % 2 else 0)
                p = (c * radius * r * rib, level * r * ht, s * radius * r * rib)
                # A blushed cheek and darker contact edge, independent of sun direction.
                k = (.50 if not hung else .78) if level < 0 else 1.04
                shade = _scale(hue, k * rib ** 4.8 * (1 + .11 * c))
                if kind == 'apple' and level > 0:
                    shade = _mix(shade, tint(0xffab37), .34 * max(c, 0))
                if kind == 'cabbage':
                    shade = _mix(shade, tint(0xb9d47a), .12 if level < 0 else .33 + .18 * (i % 2))
                if kind == 'pear':
                    shade = _mix(shade, tint(0xf6993c), .17 * max(s, 0))
                lean = .58 if kind == 'squash' and i % 2 else 0
                b.paint_point(p, shade, (c - s * lean, level / ht + (.16 if kind == 'pear' else 0), s + c * lean))
                points.append(p)
            return points
        lo = ring(-.55, foot, 0)
        hi = ring(sy, shoulder, .5 if kind != 'squash' else .08)
        apex = (0, ht * r * top, 0)
        bottom = (0, -ht * r * .87, 0)
        crown = _scale(hue, .34 if kind in ('apple', 'squash', 'tomato') else 1.14)
        if kind == 'cabbage': crown = tint(0xc1da87)
        b.paint_point(apex, crown, (0, 1, 0))
        if hung: b.paint_point(bottom, _scale(hue, .38), (0, -1, 0))
        for i in range(count):
            j = (i + 1) % count
            _skin(b, [lo[i], lo[j], hi[i]], r, ht, shift)
            _skin(b, [lo[j], hi[j], hi[i]], r, ht, shift)
            _skin(b, [hi[i], hi[j], apex], r, ht, shift)
            if hung: _skin(b, [lo[i], lo[j], bottom], r, ht, shift)
        if kind == 'cabbage':
            for i in (0, 3, 6):
                a = i * math.tau / count + .46
                outer = (math.cos(a) * r * 1.01, r * .18, math.sin(a) * r * 1.01)
                _leaf(b, outer, r * .94, r * .44, a + math.pi - .64, .84, tint(0x376d32), True)
        if kind == 'squash' or (kind == 'pear' and leaf):
            b.turned((0, apex[1] - r * .08, 0), [(.14 * r, 0), (.08 * r, .45 * r)],
                     'skin', 3, tint(0x6a7330), (.28, 0, .21), caps=False)
        if leaf:
            for i in range(3 if kind == 'tomato' else 1):
                _leaf(b, apex, r * (.73 if kind == 'tomato' else 1.13), r * .29,
                      .58 + i * 2.09, .12 if kind == 'tomato' else .35, tint(0x598539))


def carrot(b, at, length, angle):
    # Lay the root along the sloping tray, the leaves reaching over its back edge.
    with b.frame(at, (-math.pi / 2 + .19, angle, 0)):
        root, crown = (0, -.5 * length, 0), (0, .48 * length, 0)
        b.paint_point(root, tint(0xde5514), (0, -.3, 1))
        b.paint_point(crown, tint(0xe27621), (0, 1, 0))
        ring = []
        for i in range(5):
            a = i * math.tau / 5
            c, s = math.cos(a), math.sin(a)
            p = (.068 * c, .35 * length, .068 * s)
            b.paint_point(p, tint(0xff9325, 1 + .28 * s), (c, .06, s))
            ring.append(p)
        for i in range(5):
            for end in (root, crown):
                _skin(b, [end, ring[i], ring[(i + 1) % 5]], .13, 2, 1.78)
        for sign in (-1, 1):
            b.face([(-.02, .43 * length, 0), (.02, .43 * length, 0),
                    (sign * .045, .72 * length, .06)], [b.uv('skin', u, v) for u, v in ((0, .1), (.06, .1), (.08, .9))],
                   tint(0x659641 if sign > 0 else 0x477738), out=(0, 0, 1))


def display(b):
    """Eight bins, with space for a slat between them. Origins sit on the tray."""
    palette = {
        'plum': (0x692f63, 0x794779, 0x4f3165), 'apple': (0xda3824, 0xba231d, 0xe94b26),
        'cabbage': (0x497738, 0x608a3c), 'squash': (0xe96b1a, 0xf58b26),
        'lemon': (0xf7cb36, 0xebaf25), 'pear': (0xbace43, 0x9cb336),
        'tomato': (0xdf4121, 0xc9311a),
    }
    for k, (kind, r, h) in enumerate((
        ('plum', .113, .52), ('cabbage', .159, .5), ('apple', .122, .49), ('squash', .172, .40),
        ('carrot', .08, .5), ('lemon', .119, .56), ('pear', .128, .70), ('tomato', .132, .44))):
        x, z = -1.065 + (k % 4) * .71, .28 if k < 4 else -.27
        if kind == 'carrot':
            for i in range(5):
                carrot(b, (x + (i - 2) * .123, .063 + b.j(.004), z + .02 + b.j(.02)),
                       .41 + b.j(.03), b.j(.16))
            continue
        if kind in ('cabbage', 'squash'):
            offsets = [(-.157, .035), (.155, -.046)]
        elif kind in ('tomato', 'pear'):
            offsets = [(-.181, .115), (.075, .10), (-.093, -.109), (.193, -.091)]
        else:
            offsets = [(-.208, .11), (.00, .117), (.206, .082), (-.132, -.108), (.118, -.10)]
        for i, (dx, dz) in enumerate(offsets):
            radius = r * (1 + b.j(.06))
            colour = tint(palette[kind][i % len(palette[kind])], 1 + b.j(.10))
            leaf = kind in ('apple', 'tomato', 'pear', 'lemon') and i in (1, 3) or kind == 'apple' and i == 0
            bulb(b, (x + dx + b.j(.012), h * radius, z + dz + b.j(.012)), radius,
                 colour, kind, leaf, tilt=.11 if r > .16 else .18)
