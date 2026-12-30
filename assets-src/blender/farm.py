"""Orin's Farm, Verdant Reach. Run in Blender with --python farm.py -- tmp/farm.

The permanent farm has no ruined or mended state. The game supplies the door,
sign, floor and furniture. Coordinates are tiles, with the street toward +z.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
X, Z, H, DOOR = 3.05, 2.45, 3.188, -.5
RED, SAGE, STRAW = tint(0xd57755), tint(0x68ac89), tint(0xffdf97)
OAT, CREAM = tint(0xffcb70), tint(0xfff5d5)


def bar(b, a, c, w=.12, paint=PALE, strip='oak2'):
    b.beam(a, c, w, w, strip, paint, chamfer=0)


def wall(b, half, front, far, siding=None):
    # The sign occupies the right bay of the front. Leave the board beneath it clear.
    lights = [-2.21, 2.51] if front else [-half * .51, half * .51]
    windows = [(x, .60 if front else 1.04, 1.13, 2.21) for x in lights]
    holes = windows + ([(DOOR, 1.5, 0, TALL)] if front else [])
    left = -half
    for x, w, foot, head in sorted(holes) + [(half, 0, 0, H)]:
        a, c = x - w / 2, x + w / 2
        for lo, hi, low, high in [(left, a, FOOT, H), (a, c, FOOT, foot), (a, c, head, H)]:
            if hi <= lo or high <= 0 or low >= high:
                continue
            if low < .82:
                masonry(b, lo, hi, low, .82, OUT, cell=5 if far else .72)
            y = max(low, .82)
            if siding:
                siding(b, lo, hi, y, high, far)
            else:
                b.panel((lo, y, OUT), (hi-lo, 0, 0), (0, high-y, 0), 'plaster', CREAM, cell=6 if far else .73)
            if not far:
                b.panel((hi, low, -IN), (lo-hi, 0, 0), (0, high-low, 0), 'plaster', CREAM, cell=.75)
                if low < 0:
                    bar(b, (lo, .84, .10), (hi, .84, .10), .14)
        left = c
    for x, w, foot, head in windows:
        for side in ([1] if far else [-1, 1]):
            b.panel((x-w/2, foot, side*.012), (w, 0, 0), (0, head-foot, 0), 'glass', out=(0, 0, side), cell=3)
        if not far:
            for s in (-1, 1):
                u = x+s*w/2
                b.box((u, 1.67, -.015), (.09, 1.12, .32), 'oak2')
                if not front:
                    with b.frame((0, 0, .06)):
                        shutter(b, u+s*.07, foot, head, .34, s, .22, SAGE)
    if far:
        bar(b, (-half,3.08,.08), (half,3.08,.08), .22)
        return
    fittings(b, holes)
    for x in ([-1.68, 2.08] if front else [0]):
        bar(b, (x, .8, .10), (x, H, .10), .13)
    bar(b, (-half, 3.08, .08), (half, 3.08, .08), .22)
    bar(b, (-half, 3.08, -.18), (half, 3.08, -.18), .18)
    for s in (-1, 1):
        bar(b, (s*half, 2.23, .11), (s*(half-.85), 3.07, .11), .105)
        for i in range(3):
            b.stone((s*(half-.19), .013+i*.31, .06), (.51 if i != 1 else .34, .30, .23), rough=.013)


def roof(b, far, bays=18, courses=8):
    # The long ridge sinks between the gables. The cut fringe follows the same curve.
    n, rows = (4, 3) if far else (bays, courses)
    def point(s, i, j, lift=0):
        z = 3.03*(2*j/n-1)
        t = i/rows
        y = 5.87 - 2.74*t - .19*math.sin(math.pi*t) + .23*(z/3)**2
        return (s*3.62*t, y + lift + .032*math.sin(z*4+t*3), z)
    for s in (-1, 1):
        for i in range(rows):
            for j in range(n):
                p, q, r, t = [point(s, u, v) for u,v in ((i+1,j),(i+1,j+1),(i,j+1),(i,j))]
                uv = [(v[2]+i*.73, k) for v,k in zip((p,q,r,t),(0,0,1,1))]
                quad(b, [p,q,r,t], 'thatch', STRAW, (s,1,0), uv, True)
                quad(b, [(x,y-.32,z) for x,y,z in (p,q,r,t)], 'plank', HONEY, (-s,-1,0), uv)
                if i == rows-1:
                    fringe = lambda v: (v[0], v[1]-.32+.045*math.sin(9*v[2]), v[2])
                    quad(b, [fringe(p),fringe(q),q,p], 'thatch', OAT, (s,0,0), uv)
            for j, end in ((0,-1),(n,1)):
                p, q = point(s,i,j), point(s,i+1,j)
                quad(b, [point(s,i,j,-.32),point(s,i+1,j,-.32),q,p], 'thatch', OAT, (0,0,end))
                if not far:
                    bar(b, point(s,i,j,-.31), point(s,i+1,j,-.31), .135)
        for j in range(n):
            quad(b, [point(s,rows*.085,j,.05),point(s,rows*.085,j+1,.05),
                     point(s,0,j+1,.13),point(s,0,j,.13)], 'thatch', OAT, (s,1,0))
    if not far:
        for z in [-2.68,-1.4,0,1.4,2.68]:
            for s in (-1,1):
                bar(b, (s*.51,5.56+.23*(z/3)**2,z), (-s*.15,6.13+.23*(z/3)**2,z), .065, DARK)
                bar(b, (s*3.22,3.06,z), (0,5.46,z), .15)
            bar(b, (-3.23,3.14,z), (3.23,3.14,z), .18)


def bale(b, x, y, z):
    b.box((x,y,z), (.85,.45,.44), 'thatch', OAT, chamfer=.05)
    for s in (-1,1):
        b.box((x+s*.26,y,z), (.04,.46,.45), 'cloth', DARK)


def wheel(b):
    """A spare cart wheel propped against the stone foot of the barn."""
    with b.frame((-2.23,SOIL+.50,.36), (-.21,0,.16)):
        rim = [(.43,-.05),(.50,-.05),(.50,.05),(.43,.05),(.43,-.05)]
        b.turned((0,0,0), rim, 'oak', 16, HONEY, (math.pi/2,0,0), False, False)
        b.turned((0,0,0), [(.51,-.044),(.51,.044)], 'iron', 16, turn=(math.pi/2,0,0), caps=False)
        b.turned((0,0,0), [(.12,-.10),(.11,.10),(.07,.14)], 'oak2', 8, turn=(math.pi/2,0,0))
        for i in range(5):
            a = i*math.pi/5
            x, y = .45*math.cos(a), .45*math.sin(a)
            bar(b, (-x,-y,0), (x,y,0), .049)


def loft(b, far):
    # A pair of green shutters opened flat against the oxblood gable.
    b.box((0,4.06,.13), (1.22,1.42,.12), 'plank', CHAR)
    for s in (-1,1):
        b.box((s*.96,4.05,.17), (.59,1.39,.10), 'plank', SAGE)
        if not far:
            for y in (3.51,4.59):
                bar(b, (s*.69,y,.24), (s*1.24,y,.24), .075, CREAM)
            bar(b, (s*.7,3.53,.24), (s*1.23,4.58,.24), .075, CREAM)
    bar(b, (-.86,3.31,.23), (.86,3.31,.23), .19)
    bar(b, (0,5.15,-.18), (0,5.15,1.36), .19)
    if far:
        bar(b, (0,5.15,1.2), (0,4,1.2), .055, OAT)
        b.box((0,3.8,1.2), (.85,.45,.44), 'thatch', OAT)
        return
    for s in (-1,1):
        bar(b, (s*.61,3.27,.16), (s*.61,4.87,.16), .11)
        bar(b, (s*.6,4.73,.16), (0,5.13,.93), .09)
    bale(b, -.11,3.63,.34)
    # Pulley sheaves, return line, and the rope sling carrying another bale.
    for x in (-.10,.10):
        b.turned((x,4.97,1.11), [(.19,-.04),(.19,.04)], 'iron', 12, turn=(0,0,math.pi/2))
    bar(b, (0,4.97,.95), (0,4.11,.17), .035, OAT, 'cloth')
    bar(b, (0,4.97,1.27), (0,4.24,1.27), .039, OAT, 'cloth')
    with b.frame((0,4.24,1.27), (0,.15,-.10)):
        for s in (-1,1):
            bar(b, (0,0,0), (s*.26,-.32,0), .04, HONEY, 'cloth')
        bale(b, 0,-.54,0)


def farm(far=False):
    b = Build(208)
    for s in (-1,1):
        with b.frame((s*X,0,0),(0,s*math.pi/2,0)):
            wall(b, Z, False, far)
        with b.frame((0,0,s*Z),(0,0 if s==1 else math.pi,0)):
            wall(b, X, s==1, far)
            for direction in ([1] if far else [-1,1]):
                z = .065*direction
                b.face([(-X,H,z),(X,H,z),(0,5.74,z)],
                       [b.uv('plank',u,v) for u,v in ((0,0),(6.1,0),(3.05,1))], RED, out=(0,0,direction))
            if s == 1:
                loft(b, far)
                if not far:
                    lamp(b, (-1.57,1.86,.38))
                    wheel(b)
                    bale(b, 1.19,.15,.36)
                    sack(b, (1.94,SOIL,.31), .24,.63)
                    sack(b, (2.31,SOIL,.34))
            for side in (-1,1):
                bar(b, (side*X,FOOT,0), (side*X,H,0), .25)
                bar(b, (side*2.8,H,.11), (0,5.54,.11), .14)
    roof(b, far)
    return b


if __name__ == '__main__':
    export('farm', [mesh_of('whole', farm(), 56, 1.5, weather),
                    mesh_of('far', farm(True), 32, 1.5, weather)])
