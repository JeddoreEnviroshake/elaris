"""Tamsin's Feed Barn. Run Blender with --python verdant-feed-barn.py -- tmp/verdant-feed-barn.

Same footprint and offset door as Orin's farm. The fourth civic stage adds
the wooden roof. Lettering, door leaf and furnishings belong to the game.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town_kit import *
from farm import X, Z, H, OAT, CREAM, bar, wall

bpy.ops.wm.read_factory_settings(use_empty=True)
SPRUCE, CEDAR, GOLD = tint(0x54a7a1), tint(0xffbd84), tint(0xffcb50)
PEAK, KNEE, EAVE = (0,6.31), (2.07,5.18), (3.43,2.80)
END = 2.96


def gambrel(b, far):
    """Two pitches on each side, with a continuous boarded underside."""
    for s in (-1,1):
        for (x0,y0),(x1,y1) in ((PEAK,KNEE),(KNEE,EAVE)):
            def height(x):
                return y0 + (y1-y0)*(x-x0)/(x1-x0)
            if not far:
                # tiles() ends the top course at local zero. Stop precisely
                # at the bend so lower shingles cannot stick through the top.
                with b.frame((s*x0,0,0)):
                    tiles(b,0,x1-x0,-END,END,s,5,7,.007,CEDAR,lambda x: height(x+x0),strip='shingle')
            for way in (-1,1):
                if not far and way == 1:
                    continue
                for i in range(1 if far else 4):
                    a = x0+(x1-x0)*i/4
                    c = x1 if far else a+(x1-x0)/4
                    delta = -.14 if way < 0 else 0
                    quad(b, [(s*x,height(x)+delta,z) for x,z in ((c,-END),(c,END),(a,END),(a,-END))],
                         'plank' if way < 0 else 'shingle', HONEY if way < 0 else CEDAR,
                         (way*s,way,0), [(0,0),(6,0),(6,1),(0,1)])
            for z in (-END,END):
                bar(b, (s*x0,y0-.06,z), (s*x1,y1-.06,z), .21, PALE)
            if not far:
                for z in (-Z,-1.22,0,1.22,Z):
                    bar(b, (s*x0,y0-.22,z), (s*x1,y1-.22,z), .15)
        for x,y in (KNEE,EAVE):
            bar(b, (s*x,y-.03,-END), (s*x,y-.03,END), .19, HONEY)
        b.box((s*X,3.31,0), (.18,.35,2*Z), 'oak', DARK)
    bar(b, (0,6.32,-3.09), (0,6.32,3.09), .20, HONEY)
    if not far:
        for z in (-Z,0,Z):
            bar(b, (-2.11,4.91,z), (2.11,4.91,z), .17)
            bar(b, (0,4.92,z), (0,6.08,z), .14)
            for s in (-1,1):
                bar(b, (s*2.99,3.14,z), (s*1.14,4.94,z), .14)


def wheat(b, far):
    """Three wheat ears bound with a red ribbon on the loft doors."""
    for s in (-1,0,1):
        with b.frame((0,3.97,.177), (0,0,-s*.48)):
            bar(b, (0,-.41,0), (0,1.18,0), .063, GOLD, 'brass')
            if far:
                b.box((0,.86,.02), (.22,.64,.06), 'skin', GOLD)
                continue
            for i in range(4):
                for side in (-1,1):
                    y = .48+i*.176
                    b.turned((side*.05,y,.044), [(.02,0),(.087,.11),(0,.29)],
                             'skin', 5, GOLD if i%2 else OAT, (0,0,-side*.46), caps=False)
            b.turned((0,1.13,.04), [(0,0),(.083,.12),(0,.31)], 'skin', 6, GOLD, caps=False)
    b.box((0,3.97,.224), (.36,.145,.09), 'cloth', tint(0xeb6640))


def gable(b, front, far):
    profile = [(-X,3.15),(X,3.15),(X,3.37),(2.04,5.11),(0,6.22),(-2.04,5.11),(-X,3.37)]
    for d in ([1] if far else [-1,1]):
        b.face([(x,y,.065*d) for x,y in profile],
               [b.uv('plank',y,(x+X)/(2*X)) for x,y in profile],
               SPRUCE if d == 1 else PALE, out=(0,0,d))
    if not far:
        for x in (-1.52,0,1.52):
            bar(b,(x,H,-.085),(x,6.1 if x==0 else 5.3,-.085),.13)
    for s in (-1,1):
        bar(b, (s*X,FOOT,0), (s*X,H+.25,0), .24)
        bar(b, (s*.98,H,.13), (s*.98,5.56,.13), .13, CREAM)
        if not far:
            bar(b, (s*2.78,3.18,.11), (s*1.03,4.96,.11), .12, CREAM)
            bar(b, (s*1.02,3.18,.11), (s*2.13,4.29,.11), .10, CREAM)
            if front:
                for y in (3.56,5.17):
                    b.box((s*.79,y,.18), (.43,.075,.05), 'iron')
    bar(b, (-1.31,5.53,.11), (1.31,5.53,.11), .14, CREAM)
    if front:
        b.box((0,4.36,.102), (1.84,2.20,.077), 'plank', tint(0x4f8689))
        bar(b, (0,3.24,.145), (0,5.49,.145), .06, DARK)
        wheat(b,far)
    else:
        b.panel((-.73,3.56,.09),(1.46,0,0),(0,1.51,0),'glass',cell=2)
        if not far:
            b.panel((.73,3.56,-.17),(-1.46,0,0),(0,1.51,0),'glass',cell=2)
            for x in (-.75,0,.75):
                bar(b, (x,3.52,-.20), (x,5.11,-.20), .09)
            for y in (3.53,4.31,5.1):
                bar(b, (-.82,y,.13), (.82,y,.13), .09)
                bar(b, (-.82,y,-.20), (.82,y,-.20), .09)
            for x in (-.75,0,.75):
                bar(b, (x,3.52,.13), (x,5.11,.13), .09)


def supplies(b):
    lamp(b, (-1.65,1.88,.37))
    # A snare rack with bent willow loops and brass sliding collars.
    bar(b, (.70,1.32,.22), (1.94,1.32,.22), .10)
    for i,x in enumerate((.89,1.33,1.77)):
        bar(b, (x,1.3,.05), (x,1.3,.39), .05)
        with b.frame((x,.985,.33),(0,0,.07*(i-1))):
            def loop(t):
                return (.18*math.sin(t)*(1-.29*math.cos(t)),.30*math.cos(t),0)
            for k in range(12):
                b.beam(loop(math.tau*k/12), loop(math.tau*(k+1)/12),
                       .028,.028,'cloth',OAT,chamfer=0,ends=False)
            b.turned((0,.25,0), [(.05,0),(.05,.09)], 'brass', 6)
    for x,z,r,h in [(.93,.39,.23,.58),(1.44,.36,.27,.66),(1.95,.36,.22,.51),(1.29,.72,.20,.44)]:
        sack(b,(x,SOIL,z),r,h)
        b.turned((x,SOIL+h*.86,z), [(r*.34,0),(r*.40,.035)], 'cloth', 8, SPRUCE, caps=False)
    # Open grain tub with a scoop resting in the mound.
    barrel(b,(-2.24,SOIL,.49),.39,.89)
    b.turned((-2.24,.82,.49), [(.32,0),(.22,.095),(0,.14)], 'skin', 12, OAT, caps=False)
    bar(b,(-2.29,.91,.47),(-2.57,1.24,.49),.073,HONEY)
    sack(b,(-1.67,SOIL,.44),.19,.49)


def barn(far):
    b = Build(727)
    for s in (-1,1):
        with b.frame((s*X,0,0),(0,s*math.pi/2,0)):
            wall(b,Z,False,far)
            if not far:
                for x in (-1.25,1.25):
                    bar(b,(x-.54,.86,.22),(x+.54,.86,.22),.14)
                    for y in (.28,.60):
                        bar(b,(x-.55,y,.22),(x+.55,y,.22),.10)
                    for u in (-.48,.48):
                        bar(b,(x+u,FOOT,.22),(x+u,.89,.22),.12)
                    bar(b,(x-.44,.22,.29),(x+.44,.83,.29),.074)
        with b.frame((0,0,s*Z),(0,0 if s==1 else math.pi,0)):
            wall(b,X,s==1,far)
            gable(b,s==1,far)
            if s==1 and not far:
                supplies(b)
    gambrel(b,far)
    return b


export('verdant-feed-barn', [mesh_of('whole',barn(False),56,1.5,weather),
                             mesh_of('far',barn(True),32,1.5,weather)])
