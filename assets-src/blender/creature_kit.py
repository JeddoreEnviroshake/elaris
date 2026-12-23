"""Shared fur and four-legged motion for the creatures, on top of raider_kit.

Skeletons name the front leg arm/fore/hand and the hind leg thigh/shin/foot, and
keep the root, `body`, at (0, .5, 0): the game reads a rider's height from it.
"""
import raider_kit as kit
from raider_kit import *

pi = math.pi
FRONT, HIND = ('arm', 'fore', 'hand'), ('thigh', 'shin', 'foot')
SOLE_BONES = ('handL', 'handR', 'footL', 'footR')

def tuft(bone, material, root, tip, width):
    """A lock of fur: thickest just off the skin, then a point."""
    tube(bone, material, [root, tuple(a + (b - a) * .4 for a, b in zip(root, tip)), tip], [width * .8, width, 0], 3)

def fringe(bone, material, centre, radii, count, start, end, lean, length, width, turn=0):
    """Tufts round part of a ring in the x-y plane (0 is up), leaning by `lean` (y, z)."""
    for i in range(count):
        a = start + (end - start) * (i + .5) / count; x, y = math.sin(a), math.cos(a); k = 1 + .22 * math.sin(i * 2.4 + turn)
        root = (centre[0] + x * radii[0], centre[1] + y * radii[1], centre[2])
        tuft(bone, material, root, (root[0] + x * length * .45 * k, root[1] + (y * .45 + lean[0]) * length * k, root[2] + lean[1] * length * k), width)

def eye(at, size, turn, coal, iris, glint, bone='eyes', slit=.34):
    """Both eyes: rim, iris, pupil and a catch-light. `at` is the right one; `turn` faces it outward."""
    for s in (-1, 1):
        x, y, z = at; ox, oz = math.sin(turn) * size, math.cos(turn) * size; p = lambda k, up=0: (s * (x + ox * k), y + up, z + oz * k)
        ball(bone, coal, p(0), (size * 1.25, size * 1.05, size * .75), (0, s * turn, 0), 8, 4)
        ball(bone, iris, p(.26), (size * .95, size * .86, size * .66), (0, s * turn, 0), 8, 4)
        ball(bone, coal, p(.62), (size * slit, size * .66, size * .40), (0, s * turn, 0), 6, 4)
        ball(bone, glint, (s * (x + ox * .98 - size * .20), y + size * .32, z + oz * .98), (size * .20, size * .20, size * .14), (0, 0, 0), 4, 3)

def four(front=(0, 0, 0), hind=(0, 0, 0)):
    """Both front and both hind ankles at the same (forward, up, tilt)."""
    return {**both(**reach(*FRONT, *front)), **both(**reach(*HIND, *hind))}
def legs(at):
    """`at(name)` gives (forward, up, tilt) for armL, armR, thighL, thighR."""
    out = {}
    for bones in (FRONT, HIND):
        for side in 'LR': out |= {b + side: v for b, v in reach(*bones, *at(bones[0] + side)).items()}
    return out

TROT = {'armL': 0, 'thighR': .02, 'armR': .5, 'thighL': .52}
AMBLE = {'thighL': 0, 'armL': -.25, 'thighR': .5, 'armR': .25}
GALLOP = {'armL': 0, 'armR': .08, 'thighL': .50, 'thighR': .57}

def motions(walk, run, coil, leap, strike, after, flinch, call, low, tail=(), idle=None, weight=1., gait=TROT, bound=GALLOP,
            hop=.05, crouch=.03, sink=0., toe=1., ears=True, gallop_head=.18, carry=0., frames=(210, 24, 16, 66, 20, 12, 24), strike_at=.41):
    """All seven clips. `walk` and `run` are (stride, contact, lift); strides must match
    CREATURE_GAITS and RUN_STRIDES in creatureAnimation.ts. `low` is the angry stance;
    `coil`, `leap`, `strike`, `after` the attack; each pose lists only what it changes.
    `sink` and `crouch` lower the body in the walk and the run, so short legs can reach;
    `toe` is how far a lifted foot points down, less for long flat feet."""
    bones = [b for b in kit.names if b != 'eyes']; REST = {**{b: (0, 0, 0) for b in bones}, **four(), 'move': (0, 0, 0), **{b + '~': (1.,) for b in kit.SWELLS}}
    pose = lambda *layers: {k: v for layer in (REST, *layers) for k, v in layer.items()}
    def plus(p, q): return {**p, **{b: tuple(x + y for x, y in zip(p.get(b, (0, 0, 0)), v)) for b, v in q.items()}}
    def wag(w, side, lift=0., lag=.7): return {b: (carry * (i == 0) + lift * math.sin(2 * w - lag * i), side * (1 + .15 * i) * math.sin(w - lag * i), 0) for i, b in enumerate(tail)}
    has = lambda b: b in kit.names

    def idle_(t):
        w = t * math.tau; breath = math.sin(4 * w); twitch = lambda at: max(0, 1 - abs(t - at) / .018)
        p = plus(pose({'chest': (.012 * breath, 0, 0), 'head': (-.014 * breath, .09 * math.sin(w), .03 * math.sin(w))}), wag(2 * w, .14))
        if ears: p = plus(p, {'earL': (0, .5 * twitch(.22), .2 * twitch(.22)), 'earR': (0, -.5 * twitch(.78), -.2 * twitch(.78))})
        return plus(p, idle(t)) if idle else p
    def walk_(t):
        w = t * math.tau; stride, contact, lift = walk; roll = .02 * weight
        p = pose(legs(lambda n: (lambda f, u, a: (f, u + sink, a * toe))(*step(t + gait[n], contact, stride, lift))), {'body': (0, .035 * math.sin(w), roll * math.sin(w)), 'chest': (.015 * math.cos(2 * w), -.06 * math.sin(w), -roll * math.sin(w)),
            'head': (.02 - .04 * weight * math.cos(2 * w - .5), .03 * math.sin(w), 0), 'hop': (.008 * abs(math.sin(w)),)})
        return plus(p, wag(w - .6, .13, .04))
    def run_(t):
        w = t * math.tau; stride, contact, lift = run
        def at(n): f, u, tilt = step(t + bound[n], contact, stride, lift); return f, u + crouch, tilt * 1.6 * toe
        mid = lambda a, b: contact / 2 - (bound[a] + bound[b]) / 2
        rise = (mid('armL', 'armR') + (mid('thighL', 'thighR') % 1)) / 2; half = (.5 - contact - abs(bound['armL'] - bound['armR'])) / 2
        edge = math.cos(4 * pi * max(0, half)); air = max(0, math.cos(4 * pi * (t - rise)) - edge) / max(.2, 1 - edge) if half > 0 else 0
        bow = math.cos(w - .9)
        p = pose(legs(at), {'body': (-.09 * bow, 0, 0), 'chest': (.17 * bow, 0, 0), 'head': (gallop_head - .10 * bow, 0, 0), 'hop': (hop * air,)})
        if has('neck'): p['neck'] = (.10 - .08 * bow, 0, 0)
        if ears: p |= both(ear=(-.45, 0, .15))
        for i, b in enumerate(tail): p[b] = (carry + .22 * (i == 0) - .10 * (i == len(tail) - 1) + .14 * math.cos(w - 1.4 - .7 * i), .05 * math.sin(w - i), 0)
        return p
    LOW = pose(low)
    def alert_(t):
        w = t * math.tau; growl = .5 + .5 * math.sin(2 * w)
        p = plus(LOW, {'chest': (.012 * math.sin(2 * w), 0, 0), 'head': (-.02 * growl, .04 * math.sin(w), .05 * math.sin(w))})
        if has('jaw'): p = plus(p, {'jaw': (.10 * growl, 0, 0)})
        return plus(p, wag(w, .2))
    def attack_(t):
        a, b, c, d = (pose(low, x) for x in (coil, leap, strike, after))
        return keys(t, (0, LOW), (strike_at * .45, a), (strike_at * .8, b), (strike_at, c), (min(.8, strike_at + .16), d), (1, LOW))
    def hit_(t):
        f = pose(flinch); half = {k: tuple(v * .35 for v in x) if k in ('chest', 'neck', 'head', 'jaw', 'move', *tail) else x for k, x in f.items()}
        return keys(t, (0, REST), (.20, f), (.55, half), (1, REST))
    def assist_(t):
        c = pose(call); again = plus(c, {'jaw': (-.35, 0, 0)}) if has('jaw') else {**c, 'head': tuple(v * .5 for v in c['head'])}
        return keys(t, (0, REST), (.28, c), (.40, again), (.54, c), (1, REST))
    for (name, make), count in zip((('idle', idle_), ('walk', walk_), ('run', run_), ('alert', alert_), ('attack', attack_), ('hit', hit_), ('assist', assist_)), frames): clip(name, count, make)
    for name, frame in (('idle', 0), ('walk', 6), ('run', 4), ('attack', 8), ('hit', 3)):
        print('LOWEST', name, frame, {b: lowest(name, frame, b) for b in SOLE_BONES if has(b)})
