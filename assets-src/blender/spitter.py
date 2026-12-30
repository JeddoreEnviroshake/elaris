"""Builds the Spitter: model, baked maps, skeleton and motion clips.

    blender --background --factory-startup --python assets-src/blender/spitter.py

A squat, armoured toad of a thing. Its throat fills with light before it spits,
and `mouth` (an empty bone) sits where the shard leaves at the end of `windup`.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raider_kit as kit
from raider_kit import *

BONES = {
    'hips': (None, (0, .50, -.26)), 'chest': ('hips', (0, .54, .04)), 'head': ('chest', (0, .66, .32)), 'jaw': ('head', (0, .60, .36)),
    'throat': ('chest', (0, .52, .34)), 'mouth': ('head', (0, .655, .74)),
}
for side, s in (('L', -1), ('R', 1)):
    BONES['arm' + side] = ('chest', (s * .29, .56, .14)); BONES['fore' + side] = ('arm' + side, (s * .55, .46, .16)); BONES['hand' + side] = ('fore' + side, (s * .53, .10, .28))
    BONES['thigh' + side] = ('hips', (s * .24, .50, -.30)); BONES['shin' + side] = ('thigh' + side, (s * .57, .52, -.10)); BONES['foot' + side] = ('shin' + side, (s * .52, .12, -.38))
begin('spitter', BONES)
SWELLS.add('throat')
HIDE, SHELL, SAC, IVORY, COAL, EYE = range(6)

flesh(HIDE, [
    ((0, .52, -.28), (.36, .28, .32)), ((0, .56, .02), (.40, .30, .34)), ((0, .64, .30), (.32, .20, .24)), ((0, .71, .50), (.30, .135, .24)), ((.17, .83, .42), (.115, .10, .12)),
    ((.53, .07, .34), (.085, .05, .10)),
], [
    ([(.26, .58, .12), (.44, .58, .13), (.55, .46, .16), (.555, .28, .20), (.53, .10, .28)], [.15, .125, .098, .090, .064]),
    ([(.22, .52, -.30), (.42, .60, -.22), (.57, .52, -.10), (.58, .32, -.24), (.52, .12, -.38)], [.20, .175, .110, .100, .064]),
    ([(.52, .065, -.40), (.55, .055, -.24), (.58, .045, -.08)], [.062, .066, .054]),
], {
    'hips': ((0, .50, -.40), (0, .52, -.14), .33), 'chest': ((0, .55, .0), (0, .60, .20), .34), 'head': ((0, .72, .38), (0, .70, .64), .23),
    'armR': ((.32, .57, .13), (.50, .52, .15), .12), 'foreR': ((.555, .40, .17), (.535, .17, .25), .088), 'handR': ((.53, .07, .28), (.53, .06, .40), .068),
    'thighR': ((.30, .54, -.28), (.50, .56, -.16), .165), 'shinR': ((.575, .44, -.16), (.54, .20, -.32), .095), 'footR': ((.52, .065, -.38), (.57, .05, -.12), .060),
}, 1000, voxel=.017, soften=4)

# The lower jaw, a wide scoop that drops open; the sac hangs behind it.
ball('jaw', HIDE, (0, .600, .50), (.275, .085, .245), (.04, 0, 0), 11, 5)
ball('throat', SAC, (0, .455, .37), (.235, .185, .205), (.25, 0, 0), 11, 7)
for a in (-.55, 0, .55): tube('throat', EYE, [(.222 * math.sin(a), .545, .372 + .200 * math.cos(a)), (.246 * math.sin(a), .455, .374 + .220 * math.cos(a)), (.200 * math.sin(a), .345, .345 + .180 * math.cos(a))], [.008, .013, .006], 4)
ball('head', COAL, (0, .665, .52), (.245, .045, .215), (.03, 0, 0), 10, 3)
for s in (-1, 1):
    ball('head', COAL, (s * .205, .850, .475), (.080, .062, .070), (0, 0, s * -.3), 8, 4)
    ball('head', EYE, (s * .236, .856, .522), (.058, .042, .046), (0, 0, s * -.3), 8, 4)
    ball('head', SHELL, (s * .185, .905, .435), (.115, .065, .120), (.20, 0, s * -.42), 8, 3, .55)
    tube('head', SHELL, [(s * .19, .93, .40), (s * .235, 1.03, .33), (s * .245, 1.10, .21)], [.046, .032, 0], 6)
    for i in range(3): tube('head', IVORY, [(s * (.07 + i * .075), .668, .705 - i * i * .026), (s * (.075 + i * .078), .585, .725 - i * i * .026)], [.019 - i * .002, 0], 4)
    tube('jaw', IVORY, [(s * .155, .625, .665), (s * .175, .705, .705), (s * .165, .775, .700)], [.030, .022, 0], 5)
# Plates down the back, each with a broken spine.
for z, y, w, up in ((.20, .80, .33, .17), (-.03, .79, .385, .27), (-.26, .74, .36, .24), (-.46, .62, .27, .15)):
    ball('chest' if z > -.1 else 'hips', SHELL, (0, y - .04, z), (w, .125, .175), ((-.10 - z) * .95 - .06, 0, 0), 10, 3, .55)
    for x, k in ((0, 1), (-.17, .66), (.17, .66)):
        tube('chest' if z > -.1 else 'hips', SHELL, [(x, y + .035 - abs(x) * .22, z), (x * 1.25, y + .06 + up * k * .55, z - .035), (x * 1.38, y + .055 + up * k, z - .115)], [.052 * k + .01, .034 * k + .006, 0], 5)
# Right side; bake_model() mirrors it.
ball('armR', SHELL, (.45, .645, .135), (.165, .080, .140), (0, 0, -.42), 8, 3, .55)
ball('thighR', SHELL, (.46, .675, -.200), (.185, .090, .160), (.05, .3, -.30), 8, 3, .55)
ball('foreR', SHELL, (.612, .345, .215), (.056, .118, .074), (-.20, 0, .05), 7, 3)
for i in (-1, 0, 1):
    tube('handR', IVORY, [(.53 + i * .050, .060, .400), (.53 + i * .066, .055, .462), (.53 + i * .070, .006, .500)], [.022, .017, 0], 4)
    tube('footR', IVORY, [(.58 + i * .040, .045, -.060), (.585 + i * .054, .042, .000), (.585 + i * .058, .005, .036)], [.020, .015, 0], 4)

bake_model((surface('hide', 0x59623c, 0x7e8557, 0x20251a, 0xa0a37a, .55, scale=1.4, under=0x8c9a78, scales=.18),
            surface('shell', 0x40423c, 0x616257, 0x181917, 0x9c9a86, .8, scale=1.4),
            surface('sac', 0x3b8f72, 0x79c79c, 0x174436, 0xa9e2bd, .4, glow=.13, scale=1.6),
            surface('ivory', 0xc9bd98, 0xe6dcbc, 0x756243, 0xf8f1d8, .3, scale=1.6),
            surface('coal', 0x121614, 0x1c211f, 0x080a09, 0x262c29, .2, scale=2),
            surface('eye', 0x4fd79a, 0, 0, 0, 0, glow=True)), 3400, 840, map_size=384, ground=('handL', 'handR', 'footL', 'footR'), uv_angle=66)

# --- Motion: positive x pitches forward and down. ---
SIT = {**both(arm=(0, 0, 0), fore=(0, 0, 0), hand=(0, 0, 0), thigh=(0, 0, 0), shin=(0, 0, 0), foot=(0, 0, 0)),
    'hips': (0, 0, 0), 'chest': (0, 0, 0), 'head': (0, 0, 0), 'jaw': (0, 0, 0), 'throat': (0, 0, 0), 'throat~': (1.,), 'move': (0, 0, 0)}
# Rocked back on its haunches, throat full, jaw forced open.
FULL = {**SIT, **both(arm=(-.10, 0, -.10), fore=(.28, 0, 0), hand=(-.02, 0, 0)), 'hips': (-.10, 0, 0), 'chest': (-.24, 0, 0), 'head': (-.16, 0, 0), 'jaw': (.30, 0, 0), 'throat~': (1.62,), 'move': (0, 0, -.10)}
BRIM = {**FULL, 'chest': (-.30, 0, 0), 'head': (-.26, 0, 0), 'jaw': (.42, 0, 0), 'throat~': (1.78,), 'move': (0, 0, -.14)}
SPAT = {**SIT, **both(arm=(.14, 0, 0), fore=(-.10, 0, 0), hand=(-.04, 0, 0)), 'hips': (-.06, 0, 0), 'chest': (-.14, 0, 0), 'head': (-.10, 0, 0), 'jaw': (.72, 0, 0), 'throat~': (.92,), 'move': (0, 0, .10)}

def idle(t):
    w = t * math.tau; gulp = max(0, math.sin(4 * w)) ** 2
    return {**SIT, 'hips': (.012 * math.sin(2 * w), 0, 0), 'chest': (.02 * math.sin(2 * w), .03 * math.sin(w), 0), 'head': (-.03 * math.sin(2 * w), .16 * math.sin(w - .4), .03 * math.sin(w)),
        'jaw': (.05 * gulp, 0, 0), 'throat~': (1 + .13 * gulp,)}

def walk(t):
    # A low diagonal waddle, belly swinging.
    w = t * math.tau; p = {**SIT}
    for bone, low, end, turn in (('arm', 'fore', 'hand', 0), ('thigh', 'shin', 'foot', .5)):
        for side in 'LR':
            u = (t + turn + (.5 if side == 'R' else 0)) % 1; s = 1 if side == 'R' else -1
            if u < .6: swing, lift = 1 - 2 * u / .6, 0
            else: k = (u - .6) / .4; swing, lift = -1 + 2 * ease(k), math.sin(math.pi * k)
            p[bone + side] = (-.10 * lift, -s * .34 * swing, s * .30 * lift); p[low + side] = (-.24 * swing, 0, -s * .16 * lift); p[end + side] = (.24 * swing + .2 * lift, 0, 0)
    p['hips'] = (0, .10 * math.sin(w), .05 * math.sin(w)); p['chest'] = (.02, -.18 * math.sin(w), -.06 * math.sin(w)); p['head'] = (.02 * math.cos(2 * w), .12 * math.sin(w), .02 * math.sin(w))
    p['throat~'] = (1 + .06 * math.sin(2 * w),); p['hop'] = (.006,)
    return p

def windup(t):
    # The shard leaves the mouth exactly at t = 1.
    if t <= .90: return keys(t, (0, SIT), (.66, FULL), (.90, BRIM))
    k = ((t - .90) / .10) ** 1.5
    return {b: tuple(x + (y - x) * k for x, y in zip(BRIM[b], SPAT[b])) for b in BRIM}

def opened(t):
    # Empty: it sags and pants. The counter window.
    sag = {**SIT, 'hips': (.03, 0, 0), 'chest': (.16, .03, .03), 'head': (.18, .05, .05), 'jaw': (.40, 0, 0), 'throat~': (.80,), 'move': (0, 0, .04)}
    pant = {**sag, 'chest': (.11, .02, .02), 'head': (.12, .03, .03), 'jaw': (.26, 0, 0), 'throat~': (.94,)}
    return keys(t, (0, SPAT), (.20, sag), (.40, pant), (.60, sag), (.80, pant), (1, sag))

def stagger(t):
    hit = {**SIT, **both(arm=(-.10, 0, .30), fore=(.10, 0, 0)), 'hips': (-.10, .10, .10), 'chest': (-.22, .20, .14), 'head': (-.30, .26, .20), 'jaw': (.55, 0, 0), 'throat~': (1.12,), 'move': (0, 0, -.14)}
    roll = {**SIT, 'hips': (.02, -.06, -.07), 'chest': (.06, -.14, -.10), 'head': (.12, -.20, -.14), 'jaw': (.20, 0, 0), 'throat~': (.94,), 'move': (0, 0, -.10)}
    return keys(t, (0, SIT), (.22, hit), (.60, roll), (1, {**SIT, 'chest': (.03, .03, .02), 'head': (.05, .06, .04), 'jaw': (.10, 0, 0), 'move': (0, 0, -.05)}))

def attack(t):
    snap = {**SIT, 'chest': (.05, 0, 0), 'head': (.06, 0, 0), 'move': (0, 0, .10)}
    gape = {**SIT, 'chest': (-.10, 0, 0), 'head': (-.18, 0, 0), 'jaw': (.60, 0, 0), 'move': (0, 0, -.04)}
    return keys(t, (0, SIT), (.45, gape), (.62, snap), (1, SIT))

clip('idle', 150, idle); clip('walk', 26, walk); clip('windup', 27, windup)
clip('open', 40, opened); clip('stagger', 15, stagger); clip('attack', 24, attack)
kit.rig.animation_data.action = bpy.data.actions['windup']; kit.scene.frame_set(27); at = (kit.rig.pose.bones['mouth'].head)
print('LOWEST mouth at spit: up', round(at.z, 3), 'forward', round(-at.y, 3))
for name, frame in (('idle', 0), ('walk', 4), ('windup', 24), ('windup', 27), ('open', 8)):
    print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in ('handL', 'handR', 'footL', 'footR')})
export()
