"""Hollis's stock barn. Blender --background --factory-startup --python
assets-src/blender/verdant-stockyards.py -- tmp/verdant-stockyards

The district starts as a marked lot. The game clips this mesh at each
construction stage, then adds the door, lettering and furnished room.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *
from farm import X, Z, H, SAGE, OAT, CREAM, bar, wall, roof

bpy.ops.wm.read_factory_settings(use_empty=True)
OXBLOOD, COPPER, PINE = tint(0xdc8265), tint(0x65b6a0), tint(0x60a486)
LEATHER, EDGE = tint(0xb05c32), tint(0x73361e)


def siding(b, left, right, low, high, far):
    """Keep board seams level across windows and the door lintel."""
    band = (H-.82) / (1 if far else 3)
    for i in range(1 if far else 3):
        base = .82+i*band
        y, top = max(low,base), min(high,base+band)
        if top-y < .001:
            continue
        u, v = (y-base)/band, (top-base)/band
        a, c = left+i*1.7, right+i*1.7
        quad(b, [(left,y,OUT),(right,y,OUT),(right,top,OUT),(left,top,OUT)],
             'plank', OXBLOOD, (0,0,1), [(a,u),(c,u),(c,v),(a,v)])


def cupola(b, far):
    """Louvred ridge vent under a flared, verdigris cap."""
    b.box((0,5.81,0), (1.13,.91,1.13), 'plank', PINE)
    b.box((0,6.51,0), (.88,.62,.88), 'oak', CHAR)
    if not far:
        b.box((0,6.21,0), (1.27,.12,1.27), 'oak', PALE)
        for k in range(4):
            with b.frame(turn=(0,k*math.pi/2,0)):
                bar(b, (.48,6.2,.48), (.48,6.9,.48), .13, CREAM)
                for y in (6.34,6.51,6.68):
                    b.box((0,y,.49), (.86,.055,.18), 'plank', HONEY, (.52,0,0))
    for k in range(4):
        with b.frame(turn=(0,k*math.pi/2,0)):
            for r,y,t,h in [(.78,6.79,.42,6.94),(.42,6.94,.055,7.44)]:
                quad(b, [(-r,y,r),(r,y,r),(t,h,t),(-t,h,t)], 'sheet', COPPER, (0,1,1))
            quad(b, [(-.78,6.79,.78),(.78,6.79,.78),(.43,6.79,.43),(-.43,6.79,.43)],
                 'oak2', DARK, (0,-1,0))
            if not far:
                bar(b, (-.78,6.79,.78), (.78,6.79,.78), .07, OAT, 'brass')
                bar(b, (.42,6.94,.42), (.055,7.44,.055), .033, PALE, 'brass')
    bar(b, (0,7.39,0), (0,8.01,0), .063, PALE, 'brass')
    # Forked drover's pennant, two wind-bent faces.
    for d in (-1,1):
        for i in range(2):
            pts = [(0,7.98,.01*d),(.48,7.89,.11+.01*d),(.48,7.59,.11+.01*d),(0,7.66,.01*d)] if not i else [
                (.48,7.89,.11+.01*d),(.94,7.97,.01*d),(.73,7.76,.05+.01*d),
                (.94,7.61,.01*d),(.48,7.59,.11+.01*d)]
            b.face(pts, [b.uv('cloth', x, (y-7.55)*2) for x,y,z in pts], tint(0xf36235), out=(0,0,d))


def shoe(b, far):
    """An open brass horseshoe against the green plank gable."""
    with b.frame((0,4.15,.064), (math.pi/2,0,0)):
        a = -.69
        profile = [(.51,0),(.70,0),(.70,.10),(.51,.10),(.51,0)]
        b.turned((0,0,0), profile, 'brass', 8 if far else 20, OAT,
                 smooth=False, caps=False, arc=math.pi-2*a, start=a)
        if not far:
            for side in (-1,1):
                b.box((side*.47,.05,-.385), (.26,.15,.13), 'brass', OAT, (0,-side*.66,0))
                for angle in (-.36,.03,.42,.81):
                    b.turned((side*.60*math.cos(angle),.10,.60*math.sin(angle)),
                             [(.038,0),(.031,.022)], 'iron', 6, DARK, caps=True)


def bag(b, x, paint):
    """Fold-over flap, leather straps, brass buckles and a rolled blanket."""
    with b.frame((x,.68,.56)):
        b.box((0,0,0), (.64,.56,.27), 'skin', paint, skip=('-z',))
        b.box((0,.15,.15), (.66,.28,.054), 'skin', LEATHER)
        for s in (-1,1):
            u = s*.19
            b.box((u,.02,.19), (.063,.46,.034), 'skin', EDGE)
            b.box((u,-.05,.21), (.102,.083,.025), 'brass', OAT)
            bar(b, (u,.24,.19), (u,.54,-.08), .052, EDGE, 'skin')
        b.turned((0,.348,.046), [(.10,-.37),(.12,-.31),(.12,.31),(.10,.37)],
                 'cloth', 8, SAGE, (0,0,math.pi/2))


def yard(b):
    # Racks stay against the facade so the road and the offset entrance remain clear.
    lamp(b, (-1.67,1.91,.37))
    for x in (.69,2.73):
        bar(b, (x,FOOT,.38), (x,1.32,.38), .16)
        b.box((x,1.24,.38), (.173,.08,.173), 'iron')
    for y in (.36,1.12):
        bar(b, (.56,y,.38), (2.86,y,.38), .15)
    bag(b, 1.26, EDGE)
    bag(b, 2.13, LEATHER)
    # Slatted hay manger under the left window.
    b.box((-2.26,.47,.34), (1.08,.43,.41), 'thatch', OAT)
    for i in range(7):
        x = -2.74+i*.16
        bar(b, (x,.21,.47), (x,.79,.69), .069)
    for y,z in ((.22,.47),(.77,.69)):
        bar(b, (-2.84,y,z), (-1.68,y,z), .094)
    for x in (-2.76,-1.76):
        bar(b, (x,FOOT,.36), (x,.76,.36), .11)
        bar(b, (x,.76,.14), (x,.76,.68), .09)
    for i in range(22):
        x = -2.72+i*.044
        b.beam((x,.63,.33), (x+b.j(.12),.87+b.j(.106),.41+b.j(.11)),
               .084,.06,'thatch',OAT,chamfer=0,taper=.12,ends=False)


def stockyards(far):
    b = Build(413)
    for s in (-1,1):
        with b.frame((s*X,0,0),(0,s*math.pi/2,0)):
            wall(b, Z, False, far, siding)
            if not far:
                # Cross-braced pen gates on the two long sides.
                for x in (-2.21,0,2.21):
                    bar(b, (x,FOOT,.34), (x,1.15,.34), .14)
                for y in (.23,.60,1.0):
                    bar(b, (-2.28,y,.34), (2.28,y,.34), .11)
                for side in (-1,1):
                    bar(b, (side*.09,.23,.42), (side*2.14,1,.42), .085)
        with b.frame((0,0,s*Z),(0,0 if s==1 else math.pi,0)):
            wall(b, X, s==1, far, siding)
            for d in ([1] if far else [-1,1]):
                z = .065*d
                b.face([(-X,H,z),(X,H,z),(0,5.74,z)],
                       [b.uv('plank',u,v) for u,v in ((0,0),(6.1,0),(3.05,1))],
                       PINE if d==1 else PALE, out=(0,0,d))
            for side in (-1,1):
                bar(b, (side*X,FOOT,0), (side*X,H,0), .25)
                bar(b, (side*2.8,H,.11), (0,5.54,.11), .14, CREAM)
                if not far:
                    bar(b, (side*.88,H,.11), (side*.88,4.79,.11), .12)
                    bar(b, (side*.88,H,.12), (side*1.84,3.98,.12), .1, CREAM)
            if s == 1:
                shoe(b, far)
                if not far:
                    yard(b)
    roof(b, far, bays=12, courses=6)
    cupola(b, far)
    return b


export('verdant-stockyards', [mesh_of('whole', stockyards(False), 56, 1.5, weather),
                             mesh_of('far', stockyards(True), 32, 1.5, weather)])
