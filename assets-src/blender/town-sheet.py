"""Paints the one sheet of materials every Elaris building shares.

    blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/town-sheet.py -- tmp/town-sheet

Each material is a horizontal strip that repeats sideways without a seam, so a
wall of any length stays sharp up close. Strips are near white where buildings
tint them (paint, roof tiles, cloth). The layout lives in town_kit.STRIPS.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from town_kit import STRIPS, SHEET, TALLNESS, ROOT, WORK

rng = np.random.default_rng(7341)
colour = np.zeros((TALLNESS, SHEET, 3)); height = np.zeros((TALLNESS, SHEET))

def noise(h, fx, fy, power=1.6):
    """Smooth random 0..1 that repeats sideways; `fx`, `fy` are its busiest frequencies."""
    H = 1 << int(np.ceil(np.log2(max(h * 1.5, 64))))
    kx = np.fft.rfftfreq(SHEET, 1 / SHEET)[None, :]; ky = np.fft.fftfreq(H, 1 / H)[:, None] * SHEET / H
    f = np.fft.rfft2(rng.standard_normal((H, SHEET))) / (1 + (kx / fx) ** 2 + (ky / fy) ** 2) ** power
    f[0, 0] = 0; n = np.fft.irfft2(f, (H, SHEET))[:h]
    return np.clip(.5 + n / (n.std() * 5), 0, 1)

def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def srgb(hex_): return np.array([(hex_ >> s & 255) / 255 for s in (16, 8, 0)])
def mix(a, b, t): return a + (b - a) * np.asarray(t)[..., None]
def grid(h): return np.meshgrid(np.arange(SHEET), np.arange(h))
def lay(name, c, z):
    top, h = STRIPS[name]; colour[top:top + h] = c; height[top:top + h] = z
def blur(z, r):
    for axis in (0, 1):
        for _ in range(2):
            z = sum(np.roll(z, k, axis) if axis else z[np.clip(np.arange(z.shape[0]) + k, 0, z.shape[0] - 1)] for k in range(-r, r + 1)) / (2 * r + 1)
    return z

# Lime plaster: trowel sweeps, hairline cracks, weeping stains and bald patches.
h = STRIPS['plaster'][1]; sweep, fine, broad, streak = noise(h, 14, 20), noise(h, 150, 150, 1.1), noise(h, 4, 5), noise(h, 46, 5)
crack = 1 - step(.0, .010, np.abs(noise(h, 13, 13, 1.35) - .5)); crack *= step(.52, .64, noise(h, 7, 7))
bald = step(.80, .85, noise(h, 11, 13, 1.25) * .75 + noise(h, 40, 40) * .25 + .06)
c = mix(srgb(0xc9b48c), srgb(0xe9dbb9), sweep * .65 + broad * .35); c = mix(c, srgb(0xa68c62), step(.52, .85, streak) * .38); c = mix(c, srgb(0xf3e9cf), step(.55, .8, fine) * .25)
c = mix(c, mix(srgb(0xb79a70), srgb(0x9c7f58), noise(h, 60, 60)), bald * .75); c = mix(c, srgb(0x5b4732), crack * .7)
lay('plaster', c, sweep * 5 + fine * 1.6 - bald * 3.2 - crack * 2.4)

# Limestone in three uneven courses, each block dressed and chipped.
h = STRIPS['stone'][1]; X, Y = grid(h); z = np.zeros((h, SHEET)); c = np.tile(srgb(0x4c463b), (h, SHEET, 1)); wob = (noise(h, 26, 26) - .5) * 9; chips = noise(h, 60, 60, 1.2); grain = noise(h, 190, 190, 1.)
rows = [0, 58, 122, h]
for r in range(3):
    cuts = [int(rng.integers(0, 90))]
    while cuts[-1] < cuts[0] + SHEET - 100: cuts.append(cuts[-1] + int(rng.integers(82, 168)))
    if cuts[0] + SHEET - cuts[-1] < 70: cuts.pop()
    for a, b in zip(cuts, cuts[1:] + [cuts[0] + SHEET]):
        x = (X - a) % SHEET; w = b - a; y = Y - rows[r]; t = rows[r + 1] - rows[r]
        d = np.minimum(np.minimum(x, w - x), np.minimum(y, t - y)) + wob * .5 - 2.6 - step(.62, .85, chips) * 3; d = np.where((x < w) & (y >= 0) & (y < t), d, -9)
        on = step(0, 2.4, d); tone = rng.random(); base = mix(srgb(0x8f8a78), srgb(0xb9ad92), np.full((h, SHEET), tone)); base = mix(base, srgb(0x7b8078), np.full((h, SHEET), .5 * (rng.random() < .3)))
        base = mix(base, srgb(0xd8ceb3), step(9, 2, d) * .42); base = base * (.90 + .18 * chips + .10 * (grain - .5))[..., None]
        c = mix(c, base, on); z += on * (5 + 9 * step(0, 9, d) + rng.random() * 3 + chips * 5 + grain * 1.5)
moss = step(.60, .74, noise(h, 15, 13)) * step(24, 3, z); c = mix(c, srgb(0x5d6b3a), moss * .7)
lay('stone', c, z)

# One course of round-ended clay tiles, pale so each roof can pick its glaze.
h = STRIPS['tile'][1]; X, Y = grid(h); n = 16; w = SHEET // n; i = X // w; x = (X % w - w / 2 + .5) / (w / 2)
tone, drop, tilt = (rng.random(n)[i] for _ in range(3)); end = h - 5 - 25 * np.abs(x) ** 2.6 - drop * 7
d = np.minimum((end - Y), (1 - np.abs(x)) * w / 2 - 1.1); on = step(0, 2.5, d); chips = noise(h, 44, 44, 1.2); grain = noise(h, 150, 60, 1.1); lichen = step(.66, .74, noise(h, 24, 24, 1.2))
c = mix(srgb(0xa9a9a4), srgb(0xeceae2), tone); c = c * (.82 + .20 * chips + .12 * grain)[..., None]; c = mix(c, srgb(0xffffff), step(7, 1.5, end - Y) * .42 * step(.35, .6, chips)); c = mix(c, srgb(0xc9c79a), lichen * .55)
c = c * (1 - .55 * step(46, 0, Y))[..., None]; c = mix(np.tile(srgb(0x3b3a38), (h, SHEET, 1)), c, on)
lay('tile', c, on * (10 + 9 * np.sqrt(np.clip(1 - x * x, 0, 1)) + 5 * Y / h + (tilt - .5) * 4 * x + chips * 2.5 + grain * 1.2))

# Hand-hewn oak, two beams: long grain, splits, knots, pale worn arrises.
for name, dark, pale in (('oak', 0x845432, 0xbf8752), ('oak2', 0x6f4a2f, 0xa77a50)):
    h = STRIPS[name][1]; X, Y = grid(h); bend = (noise(h, 6, 10) - .5) * 26; knots = np.zeros((h, SHEET))
    for _ in range(6):
        kx, ky, r = rng.integers(0, SHEET), rng.uniform(12, h - 12), rng.uniform(4, 8); dx = (X - kx + SHEET / 2) % SHEET - SHEET / 2
        q = np.hypot(dx / 2.1, Y - ky) / r; bend += np.sign(Y - ky) * 7 * np.exp(-q * q * .35); knots = np.maximum(knots, step(1.25, .6, q))
    long = noise(h * 2, 4, 150, 1.0); yy = np.clip(np.round(Y + h / 2 + bend), 0, h * 2 - 1).astype(int); g = long[yy, X]; fibre = noise(h, 11, 300, .9)
    split = step(.33, .27, g) * step(.45, .6, noise(h, 5, 9)); edge = step(8, 1, np.minimum(Y, h - 1 - Y) + (noise(h, 30, 30) - .5) * 9); adze = np.abs(((X + 40 * noise(h, 6, 6)) / 74) % 1 - .5) * 2
    c = mix(srgb(dark), srgb(pale), np.clip(g * 1.35 - .2 + (fibre - .5) * .5, 0, 1)); c = mix(c, srgb(0x432716), np.clip(split * .72 + knots * .55, 0, 1)); c = mix(c, srgb(0xd7ae7a), edge * .55); c = c * (.90 + .16 * adze)[..., None]
    lay(name, c, g * 6 + fibre * 2.4 - split * 7 - knots * 2 + adze * 2.4 - step(5, 0, np.minimum(Y, h - 1 - Y)) * 5)

# Four sawn boards, pale so they can be painted; nails and dark gaps.
h = STRIPS['plank'][1]; X, Y = grid(h); n = 4; w = h // n; i = np.minimum(Y // w, n - 1); y = Y - i * w; joint = (rng.integers(0, SHEET, n))[i]; dx = np.abs((X - joint + SHEET / 2) % SHEET - SHEET / 2)
second = (dx + 0 * X > 0) & (((X - joint) % SHEET) > SHEET * .53); dx = np.minimum(dx, np.abs((X - joint - SHEET * .53 + SHEET / 2) % SHEET - SHEET / 2)); d = np.minimum(np.minimum(y, w - 1 - y), dx * .8) + (noise(h, 30, 30) - .5) * 2.4
tone = rng.random((2, n))[second.astype(int), i]; long, fibre, worn = noise(h, 5, 130, 1.0), noise(h, 12, 330, .9), noise(h, 22, 30, 1.2); on = step(.2, 2.4, d)
c = mix(srgb(0xa2917a), srgb(0xe2d3b7), np.clip(long * 1.1 - .1 + (tone - .5) * .55 + (fibre - .5) * .35, 0, 1)); c = mix(c, srgb(0x6c5a45), step(.60, .8, worn) * .32); c = mix(c, srgb(0xf6ecd4), step(5.5, 2, d) * .35)
nail = np.zeros((h, SHEET))
for r in (0.27, .73): nail = np.maximum(nail, step(2.9, 1.7, np.hypot(np.minimum(np.abs(dx - 9), 99), y - w * r)))
c = mix(c, srgb(0x2c2622), nail * .9); c = mix(np.tile(srgb(0x1d1611), (h, SHEET, 1)), c, on)
lay('plank', c, on * (11 + tone * 4 + long * 4 + fibre * 2) + nail * 3)

# Cloth, iron, brass, fruit skin, sawn ends and lamp glass.
h = STRIPS['cloth'][1]; X, Y = grid(h); weave = .5 + .25 * (np.sin(X * np.pi / 2) + np.sin(Y * np.pi / 2)); fold, soil = noise(h, 24, 3), noise(h, 9, 9)
lay('cloth', mix(srgb(0xcfc7b4), srgb(0xfbf7ea), fold * .6 + soil * .4) * (.92 + .10 * weave)[..., None], fold * 5 + weave * 1.4)
h = STRIPS['iron'][1]; a, b = noise(h, 30, 30, 1.2), noise(h, 90, 90); lay('iron', mix(mix(srgb(0x34353a), srgb(0x6b6c70), a), srgb(0x7a4a2c), step(.6, .78, b) * .45), a * 6 + b * 2)
h = STRIPS['brass'][1]; a, b = noise(h, 26, 26, 1.2), noise(h, 90, 90); lay('brass', mix(mix(srgb(0xa87a34), srgb(0xecc877), a), srgb(0x5d6b4c), step(.62, .8, b) * .4), a * 4 + b)
h = STRIPS['skin'][1]; a, b = noise(h, 20, 12), noise(h, 160, 160); lay('skin', mix(srgb(0xcdc7ba), srgb(0xffffff), a * .7 + b * .3), a * 2 + b)
h = STRIPS['end'][1]; X, Y = grid(h); r = np.hypot((X % h) - h / 2, Y - h / 2) + (noise(h, 40, 40) - .5) * 5; ring = .5 + .5 * np.sin(r * 1.9); check = step(1.6, .4, np.abs(((X % h) - h / 2) - (Y - h / 2) * .4)) * step(1, 5, r)
lay('end', mix(mix(srgb(0x6d4a2c), srgb(0xa87d50), ring), srgb(0x2a1b10), np.clip(check * .8 + step(h * .42, h * .52, r) * .5, 0, 1)), ring * 2 - check * 5)
h = STRIPS['lamp'][1]; a = noise(h, 24, 10); lay('lamp', mix(srgb(0xe89a3c), srgb(0xffe3a0), a), a)

# Leaded glass with lamplight behind it: small diamonds, no two quite the same.
h = STRIPS['glass'][1]; X, Y = grid(h); p, q = X * 40 / SHEET + Y / 38, X * 40 / SHEET - Y / 38; tones = rng.random((40, 40)); tone = tones[np.floor(p).astype(int) % 40, np.floor(q).astype(int) % 40]
fp, fq = p % 1, q % 1; d = np.minimum(np.minimum(fp, 1 - fp), np.minimum(fq, 1 - fq)) * 21; lead = step(1.9, 1.0, d); light = np.clip(.30 + .42 * noise(h, 7, 5) + .34 * (Y / h) + (tone - .5) * .36, 0, 1)
c = mix(mix(srgb(0xb9672a), srgb(0xf2ad4c), np.clip(light * 2, 0, 1)), srgb(0xffe9b4), np.clip(light * 2 - 1, 0, 1)); c = mix(c, srgb(0x27221f), lead)
clear = slice(812, 1022); grey = c[:, clear].mean(axis=2, keepdims=True); c[:, clear] = np.clip(grey * 1.34, 0, 1) * np.array([.97, 1., 1.])  # clear panes, for stained glass of any colour: town_kit.PANES
lay('glass', c, lead * 7 + (tone - .5) * 2.5 + (fp + fq) * 1.2)

def course(h, low, high, ragged, seed_gap):
    """Uneven butted pieces in one row: their index, distance to an edge, and the row's ragged foot."""
    X, Y = grid(h); cuts = [int(rng.integers(0, 30))]
    while cuts[-1] < cuts[0] + SHEET - high: cuts.append(cuts[-1] + int(rng.integers(low, high)))
    at = np.zeros((h, SHEET), int); side = np.zeros((h, SHEET)); ends = cuts[1:] + [cuts[0] + SHEET]
    for n, (a, b) in enumerate(zip(cuts, ends)):
        x = (X - a) % SHEET; inside = x < b - a; at[inside] = n; side = np.where(inside, np.minimum(x, b - a - x), side)
    foot = h - 4 - rng.random(len(cuts))[at] * ragged; return at, np.minimum(side - seed_gap, foot - Y), foot - Y, len(cuts), Y

# Split oak shakes, silvered and curling.
h = STRIPS['shingle'][1]; at, d, foot, n, Y = course(h, 34, 74, 15, 1.2); tone, tilt = rng.random(n)[at], rng.random(n)[at]; long = noise(h, 170, 5, 1.0); chips = noise(h, 40, 40, 1.2); d = d + (noise(h, 40, 30) - .5) * 5; on = step(0, 2.4, d); split = step(.30, .22, long) * step(.4, .7, chips)
c = mix(srgb(0x8d7d69), srgb(0xd9ccb4), np.clip(long * .9 + (tone - .5) * .6, 0, 1)); c = mix(c, srgb(0x4a3b2c), split * .6); c = mix(c, srgb(0xf0e6cf), step(6, 1.5, foot) * .35); c = c * (1 - .55 * step(40, 0, Y))[..., None]
lay('shingle', mix(np.tile(srgb(0x231b14), (h, SHEET, 1)), c, on), on * (9 + tone * 6 + long * 4 + 5 * Y / h) - split * 4)

# Combed straw, its cut ends showing along the foot.
h = STRIPS['thatch'][1]; X, Y = grid(h); straw, fine, bundle = noise(h, 230, 7, .9), noise(h, 330, 24, .8), noise(h, 30, 5); foot = h - 3 - noise(h, 120, 2, 1.)[:1] * 14 - Y; on = step(0, 3, foot)
c = mix(srgb(0x8b6c3c), srgb(0xe3c988), np.clip(straw * 1.1 + (fine - .5) * .5 - .05, 0, 1)); c = mix(c, srgb(0x6b5230), step(.60, .85, bundle) * .4); c = mix(c, srgb(0xf4e3ad), step(12, 3, foot) * step(.45, .6, fine) * .5); c = c * (1 - .45 * step(34, 0, Y))[..., None]
lay('thatch', mix(np.tile(srgb(0x2c2114), (h, SHEET, 1)), c, on), on * (6 + straw * 7 + fine * 5 + bundle * 5))

# Riven slates, pale so each roof can choose its blue, green or violet.
h = STRIPS['slate'][1]; at, d, foot, n, Y = course(h, 44, 78, 7, 1.0); tone, tilt = rng.random(n)[at], rng.random(n)[at]; cleft, grain = noise(h, 18, 26, 1.3), noise(h, 120, 90, 1.); on = step(0, 2, d + (noise(h, 60, 60) - .5) * 3)
c = mix(srgb(0x8f959c), srgb(0xdfe2e3), np.clip(tone * .7 + cleft * .5 - .1, 0, 1)) * (.88 + .22 * grain)[..., None]; c = mix(c, srgb(0xffffff), step(4, 1, foot) * .35); c = mix(c, srgb(0xb9b48b), step(.70, .8, noise(h, 24, 24, 1.2)) * .45); c = c * (1 - .5 * step(34, 0, Y))[..., None]
lay('slate', mix(np.tile(srgb(0x26282b), (h, SHEET, 1)), c, on), on * (10 + tilt * 5 + np.round(cleft * 4) * 1.6 + grain * 1.2))

# Beaten iron roofing: lapped plates, rivets, rust running from the seams.
h = STRIPS['sheet'][1]; X, Y = grid(h); x = X % 128; seam = step(5, 2, np.minimum(x, 128 - x)); dent, rust = noise(h, 22, 22, 1.3), noise(h, 60, 9, 1.2); rivet = step(3.0, 1.8, np.hypot(np.abs(x - 64) - 54, (Y % 16) - 8))
c = mix(srgb(0x5a5e63), srgb(0x8b9095), dent); c = mix(c, srgb(0x8a5230), np.clip(step(.58, .80, rust) * .7 + seam * .25, 0, 1)); c = mix(c, srgb(0xa9adb0), rivet * .5) * (1 - .4 * step(10, 0, Y))[..., None]
lay('sheet', c, dent * 6 + seam * 7 + rivet * 4 + step(0, 6, h - Y) * 3)

# One course of finely cut stone, for the buildings that could afford it.
h = STRIPS['ashlar'][1]; at, d, foot, n, Y = course(h, 104, 176, 0, 1.0); d = np.minimum(d, Y + 1.) + (noise(h, 40, 40) - .5) * 1.4; tone = rng.random(n)[at]; pit, soft = noise(h, 140, 140, 1.), noise(h, 9, 9); on = step(0, 2, d)
c = mix(srgb(0xb7ab92), srgb(0xe6dcc4), np.clip(tone * .6 + soft * .5, 0, 1)) * (.93 + .12 * pit)[..., None]; c = mix(c, srgb(0xfaf3df), step(6, 2, d) * .3); c = mix(c, srgb(0x9b9176), step(.6, .85, noise(h, 40, 6)) * .3)
lay('ashlar', mix(np.tile(srgb(0x6d6350), (h, SHEET, 1)), c, on), on * (9 + step(0, 7, d) * 4) + pit * 1.4 - step(.80, .86, pit) * 2)

# Crevices darken and proud edges lift, from the relief itself.
near, wide = blur(height, 2), blur(height, 7); cavity = np.clip((height - near) * .035 + (height - wide) * .017, -.30, .16); colour = np.clip(colour * (1 + cavity)[..., None], 0, 1)
gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * .5; gy = np.gradient(height, axis=0)
for top, h in STRIPS.values(): gy[top] = gy[top + 1]; gy[top + h - 1] = gy[top + h - 2]
n = np.dstack((-gx * .30, gy * .30, np.ones_like(gx))); n /= np.linalg.norm(n, axis=2, keepdims=True)

def save(name, pixels, data, quality):
    image = bpy.data.images.new(name, SHEET, TALLNESS, alpha=False); image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    image.pixels.foreach_set(np.dstack((pixels, np.ones(pixels.shape[:2])))[::-1].astype(np.float32).ravel())
    out = os.path.join(ROOT, 'public', 'assets', '3d', 'elaris-town', name + '.webp'); os.makedirs(os.path.dirname(out), exist_ok=True)
    image.filepath_raw = out; image.file_format = 'WEBP'; image.save(quality=quality); print('WROTE', out, os.path.getsize(out))
    if WORK: os.makedirs(WORK, exist_ok=True); image.filepath_raw = os.path.join(WORK, name + '.png'); image.file_format = 'PNG'; image.save()
save('sheet-colour', colour, False, 86); save('sheet-normal', n * .5 + .5, True, 90)
